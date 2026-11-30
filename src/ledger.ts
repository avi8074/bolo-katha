export type Language = 'te-IN' | 'en-IN';
export type Source = 'voice' | 'typed' | 'sample';
export type Intent = 'purchase' | 'payment' | 'mixed';
export interface Customer {
  id: string;
  name: string;
  telugu: string;
  phone: string;
  aliases: string[];
  openingPaise: number;
  color: string;
}
export interface Draft {
  customerId: string;
  intent: Intent;
  items: string[];
  grossPaise: number;
  cashPaise: number;
  netPaise: number;
  language: Language;
  transcript: string;
  source: Source;
  confidence: number | null;
}
export interface Transaction extends Draft {
  id: string;
  timestamp: string;
  kind: 'entry' | 'reversal';
  reverses?: string;
}
export interface Ledger {
  version: 1;
  customers: Customer[];
  transactions: Transaction[];
}
export const STORAGE_KEY = 'bolo-katha.ledger.v1';
export const MAX_PAISE = 2_500_000;
export const SEED: Customer[] = [
  { id: 'suresh', name: 'Suresh', telugu: 'సురేష్', phone: '', aliases: ['suresh', 'shuresh', 'suresh bhai', 'సురేష్', 'సురేశ్', 'సురేశ'], openingPaise: 100000, color: 'sage' },
  { id: 'amina', name: 'Amina Patel', telugu: 'అమీనా పటేల్', phone: '', aliases: ['amina', 'ameena', 'amina patel', 'అమీనా', 'అమీనా పటేల్'], openingPaise: 45000, color: 'peach' },
  { id: 'karthik', name: 'Karthik Subramanyam', telugu: 'కార్తీక్ సుబ్రమణ్యం', phone: '', aliases: ['karthik', 'kartik', 'karthik subramanyam', 'కార్తీక్', 'కార్తిక్', 'కార్తీక్ సుబ్రమణ్యం'], openingPaise: 32000, color: 'lavender' },
  { id: 'priya', name: 'Priya Deshmukh', telugu: 'ప్రియ దేశ్‌ముఖ్', phone: '', aliases: ['priya', 'priya deshmukh', 'ప్రియ', 'ప్రియా', 'ప్రియ దేశ్ముఖ్'], openingPaise: 78000, color: 'rose' },
  { id: 'ramesh-k', name: 'Ramesh Kumar', telugu: 'రమేష్ కుమార్', phone: '', aliases: ['ramesh', 'ramesh kumar', 'రమేష్', 'రమేశ్', 'రమేష్ కుమార్'], openingPaise: 60000, color: 'sand' },
  { id: 'ramesh-y', name: 'Ramesh Yadav', telugu: 'రమేష్ యాదవ్', phone: '', aliases: ['ramesh', 'ramesh yadav', 'రమేష్', 'రమేశ్', 'రమేష్ యాదవ్'], openingPaise: 25000, color: 'blue' },
];
export function createLedger(): Ledger {
  return { version: 1, customers: structuredClone(SEED), transactions: [] };
}
export const money = (paise: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 ? 2 : 0,
}).format(paise / 100);
export function balance(ledger: Ledger, customerId: string): number {
  return (ledger.customers.find(c => c.id === customerId)?.openingPaise ?? 0)
    + ledger.transactions.filter(t => t.customerId === customerId).reduce((sum, t) => sum + t.netPaise, 0);
}
export function validAmount(paise: number): boolean {
  return Number.isSafeInteger(paise) && paise >= 100 && paise <= MAX_PAISE;
}
export function validDraft(draft: Draft): boolean {
  return [draft.grossPaise, draft.cashPaise].every(n => n === 0 || validAmount(n))
    && (draft.grossPaise > 0 || draft.cashPaise > 0)
    && draft.netPaise === draft.grossPaise - draft.cashPaise
    && draft.intent === (draft.grossPaise && draft.cashPaise ? 'mixed' : draft.cashPaise ? 'payment' : 'purchase');
}
export function canAutoSave(draft: Draft): boolean {
  return draft.source === 'voice' && draft.confidence !== null && Number.isFinite(draft.confidence)
    && draft.confidence > 0.70 && draft.confidence <= 1 && validDraft(draft);
}
export function commit(ledger: Ledger, draft: Draft, id: string, now = Date.now()): Ledger {
  if (ledger.transactions.some(t => t.id === id)) return ledger;
  if (!id || !ledger.customers.some(c => c.id === draft.customerId) || !validDraft(draft)) {
    throw new Error('Invalid ledger entry. Check customer and amounts.');
  }
  return { ...ledger, transactions: [...ledger.transactions, {
    ...draft, id, timestamp: new Date(now).toISOString(), kind: 'entry',
  }] };
}
export function undo(ledger: Ledger, id: string, now = Date.now()): Ledger {
  const last = ledger.transactions.at(-1);
  if (!last || last.kind !== 'entry' || now - Date.parse(last.timestamp) > 15000
      || now < Date.parse(last.timestamp) || ledger.transactions.some(t => t.id === id)) {
    throw new Error('Undo is available for 15 seconds after the last saved entry.');
  }
  return { ...ledger, transactions: [...ledger.transactions, {
    ...last, id, timestamp: new Date(now).toISOString(), kind: 'reversal', reverses: last.id,
    grossPaise: -last.grossPaise, cashPaise: -last.cashPaise, netPaise: -last.netPaise,
  }] };
}
export function dailyTotals(ledger: Ledger, now = new Date()): { credit: number; cash: number } {
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return ledger.transactions.filter(t => day(new Date(t.timestamp)) === day(now))
    .reduce((sum, t) => ({ credit: sum.credit + t.grossPaise, cash: sum.cash + t.cashPaise }), { credit: 0, cash: 0 });
}
function validateLedger(value: unknown): value is Ledger {
  if (!value || typeof value !== 'object') return false;
  const data = value as Ledger;
  if (data.version !== 1 || !Array.isArray(data.customers) || !Array.isArray(data.transactions)
      || data.customers.length !== SEED.length) return false;
  if (!SEED.every(seed => data.customers.some(c => c && c.id === seed.id
      && c.openingPaise === seed.openingPaise && c.name === seed.name
      && c.telugu === seed.telugu && c.phone === '' && Array.isArray(c.aliases)
      && JSON.stringify(c.aliases) === JSON.stringify(seed.aliases)))) return false;
  const seen = new Map<string, Transaction>();
  for (const t of data.transactions) {
    if (!t || typeof t.id !== 'string' || !t.id || seen.has(t.id)
        || !SEED.some(c => c.id === t.customerId) || !Number.isFinite(Date.parse(t.timestamp))
        || !['te-IN', 'en-IN'].includes(t.language) || !['voice', 'typed', 'sample'].includes(t.source)
        || typeof t.transcript !== 'string' || !Array.isArray(t.items) || !t.items.every(i => typeof i === 'string')
        || !(t.confidence === null || (Number.isFinite(t.confidence) && t.confidence >= 0 && t.confidence <= 1))) return false;
    if (t.kind === 'entry') {
      if (!validDraft(t) || t.reverses) return false;
    } else if (t.kind === 'reversal') {
      const original = seen.get(t.reverses ?? '');
      if (!original || original.kind !== 'entry' || original.customerId !== t.customerId
          || [...seen.values()].some(x => x.reverses === original.id)
          || t.netPaise !== -original.netPaise || t.cashPaise !== -original.cashPaise
          || t.grossPaise !== -original.grossPaise) return false;
    } else return false;
    seen.set(t.id, t);
  }
  return true;
}
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
export function loadLedger(storage: StorageLike): { ledger: Ledger; warning: string; writable: boolean } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ledger: createLedger(), warning: '', writable: true };
    const data: unknown = JSON.parse(raw);
    if (!validateLedger(data)) throw new Error('Invalid saved data');
    return { ledger: data, warning: '', writable: true };
  } catch {
    if (raw) {
      try {
        storage.setItem(`${STORAGE_KEY}.recovery.${Date.now()}`, raw);
        return { ledger: createLedger(), warning: 'Saved data could not be read. A recovery copy was preserved; showing sample accounts.', writable: true };
      } catch { /* Preserve the original if a recovery copy cannot be written. */ }
    }
    return { ledger: createLedger(), warning: 'Browser storage is unavailable. Sample accounts are read-only; enable storage before saving.', writable: false };
  }
}
export function persistLedger(storage: StorageLike, ledger: Ledger): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(ledger));
}
export function receipt(ledger: Ledger, customerId: string, upiId = ''): string {
  const customer = ledger.customers.find(c => c.id === customerId)!;
  const remaining = balance(ledger, customerId);
  const lines = ['Bolo Katha | Account statement', customer.name, 'Prototype - sample customer account'];
  const entries = ledger.transactions.filter(t => t.customerId === customerId);
  lines.push(`Opening balance: ${money(customer.openingPaise)}`);
  for (const t of entries) {
    lines.push(`${new Date(t.timestamp).toLocaleDateString('en-IN')}: ${t.kind === 'reversal' ? 'REVERSAL' : 'Entry'} | Purchase ${money(t.grossPaise)} | Paid ${money(t.cashPaise)}`);
    if (t.items.length) lines.push(`Items: ${t.items.join(', ')} (no individual prices inferred)`);
  }
  lines.push(remaining < 0 ? `Customer advance: ${money(-remaining)}` : `Outstanding: ${money(remaining)}`);
  if (upiId && remaining > 0) {
    const params = new URLSearchParams({ pa: upiId, pn: 'Shop', am: (remaining / 100).toFixed(2), cu: 'INR', tn: `Ledger ${customer.name}` });
    lines.push(`Pay the shop: upi://pay?${params.toString()}`);
  }
  lines.push('Please review with your shopkeeper. Sharing does not confirm payment.');
  return lines.join('\n');
}
