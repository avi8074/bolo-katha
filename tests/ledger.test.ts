import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balance, canAutoSave, commit, createLedger, dailyTotals, loadLedger, persistLedger, receipt, STORAGE_KEY, undo, type Draft, type StorageLike } from '../src/ledger.ts';
import { normalizeNumbers, parse } from '../src/parser.ts';

const ledger = createLedger();
function draft(text = 'Suresh credit 240, 100 cash'): Draft {
  const result = parse(text, ledger.customers, 'te-IN', 'typed');
  assert.equal(result.type, 'draft', JSON.stringify(result));
  if (result.type !== 'draft') throw new Error('Expected draft');
  return result.draft;
}
const now = Date.parse('2026-11-30T12:00:00Z');
test('mixed purchase and cash produces 1140 outstanding', () => {
  const item = draft();
  assert.equal(item.grossPaise, 24000);
  assert.equal(item.cashPaise, 10000);
  assert.equal(balance(commit(ledger, item, 'one', now), 'suresh'), 114000);
});
test('Telugu speech with native digits shares the same money pipeline', () => {
  const item = draft('సురేష్ ఖాతాలో ₹౨౪౦ రాయి, ₹౧౦౦ నగదు ఇచ్చారు');
  assert.equal(item.netPaise, 14000);
});
test('English and Telugu number words are normalized', () => {
  assert.equal(normalizeNumbers('two hundred and forty'), '240');
  assert.equal(normalizeNumbers('two forty'), '240');
  assert.equal(normalizeNumbers('రెండు వందల నలభై'), '240');
  assert.equal(normalizeNumbers('నూట యాభై'), '150');
  assert.equal(normalizeNumbers('one thousand'), '1000');
});
test('corrections replace purchase amount without discarding later cash', () => {
  const item = draft('Suresh khata 2 kilo atta, 1 liter tel, two sixty, nahi nahi two forty, hundred cash');
  assert.equal(item.grossPaise, 24000);
  assert.equal(item.cashPaise, 10000);
  assert.equal(item.items.length, 2);
});
test('Telugu correction keeps final amount', () => {
  assert.equal(draft('సురేష్ ఖాతాలో 260 కాదు 240 రాయి, 100 నగదు ఇచ్చారు').netPaise, 14000);
});
test('repayment reduces balance and overpayment remains a customer advance', () => {
  const next = commit(ledger, draft('Amina paid 300'), 'pay', now);
  assert.equal(balance(next, 'amina'), 15000);
  const over = commit(ledger, draft('Amina paid 500'), 'over', now);
  assert.equal(balance(over, 'amina'), -5000);
});
test('shared first name asks for a customer and full name resolves uniquely', () => {
  assert.equal(parse('Ramesh credit 100', ledger.customers, 'en-IN', 'typed').type, 'choose');
  assert.equal(draft('Ramesh Kumar credit 100').customerId, 'ramesh-k');
  assert.equal(draft('రమేష్ యాదవ్ ఖాతాలో 100 రాయి').customerId, 'ramesh-y');
});
test('two different customers never silently resolve to one', () => {
  assert.equal(parse('Suresh and Amina credit 100', ledger.customers, 'en-IN', 'typed').type, 'choose');
});
test('unknown name never creates a customer', () => {
  assert.equal(parse('Meena paid 300', ledger.customers, 'te-IN', 'typed').type, 'error');
});
for (const text of ['Suresh credit 0', 'Suresh credit -100', 'Suresh credit 25001', 'Suresh credit 0.50', 'Suresh credit 1.123', 'Suresh credit 100 and 200', 'Suresh 100', 'Suresh credit 2 kg atta']) {
  test(`blocks unclear or invalid amounts: ${text}`, () => {
    assert.equal(parse(text, ledger.customers, 'en-IN', 'typed').type, 'error');
  });
}
test('upper bound, Indian separators and paise work', () => {
  assert.equal(draft('Suresh credit 25,000').netPaise, 2500000);
  assert.equal(draft('Suresh credit 12.50').netPaise, 1250);
});
test('only high-confidence live speech is eligible for countdown', () => {
  const item = draft();
  assert.equal(canAutoSave(item), false);
  assert.equal(canAutoSave({ ...item, source: 'sample', confidence: 1 }), false);
  assert.equal(canAutoSave({ ...item, source: 'voice', confidence: null }), false);
  assert.equal(canAutoSave({ ...item, source: 'voice', confidence: 0.7 }), false);
  assert.equal(canAutoSave({ ...item, source: 'voice', confidence: 0.71 }), true);
});
test('save is idempotent for duplicate recognition events', () => {
  const once = commit(ledger, draft(), 'same', now);
  assert.equal(commit(once, draft(), 'same', now), once);
  assert.equal(once.transactions.length, 1);
});
test('undo records a reversal and restores totals and balance', () => {
  const once = commit(ledger, draft(), 'one', now);
  const next = undo(once, 'undo', now + 5000);
  assert.equal(balance(next, 'suresh'), 100000);
  assert.equal(next.transactions.length, 2);
  assert.equal(next.transactions[1].reverses, 'one');
  assert.deepEqual(dailyTotals(next, new Date(now)), { credit: 0, cash: 0 });
  assert.throws(() => undo(next, 'again', now + 6000));
});
test('undo expires after 15 seconds', () => {
  const once = commit(ledger, draft(), 'one', now);
  assert.throws(() => undo(once, 'undo', now + 15001));
});
test('query and receipt commands never create drafts', () => {
  assert.equal(parse('సురేష్ బాకీ ఎంత', ledger.customers, 'te-IN', 'voice').type, 'balance');
  assert.equal(parse('Suresh WhatsApp receipt', ledger.customers, 'en-IN', 'voice').type, 'receipt');
});
function memoryStorage(): StorageLike & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
}
test('persisted entries and reversals survive reload', () => {
  const storage = memoryStorage();
  const saved = undo(commit(ledger, draft(), 'one', now), 'undo', now + 1000);
  persistLedger(storage, saved);
  assert.deepEqual(loadLedger(storage).ledger, saved);
});
test('corrupt storage preserves a recovery copy before showing seeds', () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, '{broken');
  const loaded = loadLedger(storage);
  assert.equal(loaded.writable, true);
  assert.match(loaded.warning, /recovery/);
  assert.ok([...storage.values.keys()].some(key => key.includes('.recovery.')));
  assert.equal(storage.getItem(STORAGE_KEY), '{broken');
});
test('invalid stored money and duplicate transaction IDs are rejected', () => {
  const storage = memoryStorage();
  const saved = commit(ledger, draft(), 'one', now);
  saved.transactions.push(saved.transactions[0]);
  persistLedger(storage, saved);
  assert.match(loadLedger(storage).warning, /recovery/);
});
test('storage failures never claim a successful write', () => {
  const storage = { getItem: () => { throw new Error('disabled'); }, setItem: () => { throw new Error('quota'); } };
  assert.equal(loadLedger(storage).writable, false);
  assert.throws(() => persistLedger(storage, ledger));
});
test('receipt includes UPI only when configured and outstanding is positive', () => {
  assert.doesNotMatch(receipt(ledger, 'suresh'), /upi:\/\//);
  assert.match(receipt(ledger, 'suresh', 'shop@upi'), /upi:\/\/pay\?/);
  assert.match(receipt(ledger, 'suresh', 'shop@upi'), /Sharing does not confirm payment/);
  const advance = commit(ledger, draft('Amina paid 500'), 'pay', now);
  assert.doesNotMatch(receipt(advance, 'amina', 'shop@upi'), /upi:\/\//);
});
