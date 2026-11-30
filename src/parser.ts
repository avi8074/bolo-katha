import { validAmount, type Customer, type Draft, type Language, type Source } from './ledger';

export type Parsed =
  | { type: 'error'; message: string }
  | { type: 'choose'; customers: Customer[] }
  | { type: 'command'; command: 'confirm' | 'cancel' | 'undo' }
  | { type: 'balance'; customerId: string }
  | { type: 'receipt'; customerId: string }
  | { type: 'draft'; draft: Draft };

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7,
  ఎనిమిది: 8, తొమ్మిది: 9, పది: 10, ఇరవై: 20, ముప్పై: 30, నలభై: 40,
  యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
  నూట: 100, నూరు: 100, వంద: 100, వందల: 100, వెయ్యి: 1000, వేల: 1000,
  లక్ష: 100000, వందలు: 100,
  'రెండువందల': 200, 'మూడువందల': 300, 'రెండు వందల': 200,
};
const CASH = /cash|paid|payment|received|collected|jama|నగదు|చెల్లిం|జమ|ఇచ్చారు|కట్టారు|కట్టా|చెల్లి/iu;
const PURCHASE = /purchase|bought|credit|add|udhaar|udhar|khata|ఖాతా|సరుకు|సామాను|సామాను|సామాన్లు|సామాను|సరుకులు|కొన్న|రాయి|రాయండి|అప్పు/iu;
const CORRECTION = /\b(?:no|sorry|nahi|nahin|kaadu|kadu|instead)\b|కాదు|కాదు|సారీ/iu;
const QUANTITY = /^\s*(?:kg\b|kilo|kilogram|litre|liter|l\b|grams?\b|కిలో|లీట|గ్రాము)/iu;

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[\u200b-\u200d]/g, '')
    .replace(/[౦-౯]/g, d => String(d.charCodeAt(0) - 0x0c66))
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
    .replace(/(?<=[\p{L}])-(?=[\p{L}])/gu, ' ').replace(/\s+/g, ' ').trim();
}
function phraseValue(tokens: string[]): number {
  const first = NUMBER_WORDS[tokens[0]];
  const second = NUMBER_WORDS[tokens[1]];
  if (tokens.length === 2 && first >= 1 && first <= 9 && second >= 20 && second <= 90) {
    return first * 100 + second;
  }
  let total = 0;
  let current = 0;
  for (const token of tokens) {
    if (token === 'and') continue;
    const value = NUMBER_WORDS[token] ?? ({ hundred: 100, thousand: 1000, lakh: 100000 }[token]);
    if (value === 100) current = Math.max(1, current) * value;
    else if (value >= 1000) { total += Math.max(1, current) * value; current = 0; }
    else current += value;
  }
  return total + current;
}
export function normalizeNumbers(text: string): string {
  const words = [...Object.keys(NUMBER_WORDS).filter(w => !w.includes(' ')), 'hundred', 'thousand', 'lakh'];
  const token = `(?:${words.sort((a, b) => b.length - a.length).join('|')})`;
  const re = new RegExp(`(?<![\\p{L}])${token}(?:\\s+(?:and\\s+)?${token})*(?![\\p{L}])`, 'giu');
  return text.replace(re, phrase => String(phraseValue(phrase.split(/\s+/))));
}
function hasAlias(text: string, alias: string): boolean {
  return new RegExp(`(?:^|[^\\p{L}])${normalize(alias)}(?=$|[^\\p{L}])`, 'u').test(text);
}
export function resolveCustomers(text: string, customers: Customer[]): Customer[] {
  const matches = customers.map(customer => ({
    customer, length: Math.max(0, ...customer.aliases.filter(a => hasAlias(text, a)).map(a => normalize(a).length)),
  })).filter(m => m.length > 0);
  const longest = Math.max(0, ...matches.map(m => m.length));
  // A full name wins over the shorter shared first name, never over a different named person.
  const strongest = matches.filter(m => m.length === longest);
  if (strongest.length === 1 && matches.length > 1) {
    const full = strongest[0].customer;
    if (matches.every(m => m.customer.id === full.id || m.customer.aliases.some(a =>
      full.aliases.some(f => f.startsWith(`${a} `)) && hasAlias(text, a)))) return [full];
  }
  return matches.map(m => m.customer);
}
export function parse(
  raw: string, customers: Customer[], language: Language, source: Source,
  confidence: number | null = null, chosenId?: string,
): Parsed {
  const text = normalize(raw);
  if (!text) return { type: 'error', message: 'Say a customer name and amount, or try a sample below.' };
  if (/^(undo|andu|తప్పు|తప్పైంది|వెనక్కి|రద్దు చేయి|galti ho gaya)[.!\s]*$/u.test(text)) return { type: 'command', command: 'undo' };
  if (/^(confirm|save|yes|అవును|సరే|నిర్ధారించు|సేవ్)[.!\s]*$/u.test(text)) return { type: 'command', command: 'confirm' };
  if (/(?:^|\s)(cancel|వద్దు|రద్దు)(?:$|\s|[.!])/u.test(text)) return { type: 'command', command: 'cancel' };
  const candidates = resolveCustomers(text, customers);
  const customer = chosenId ? candidates.find(c => c.id === chosenId) : candidates.length === 1 ? candidates[0] : undefined;
  if (!customer) {
    if (candidates.length > 1) return { type: 'choose', customers: candidates };
    return { type: 'error', message: 'Customer not found. Use the full name of a sample customer. Nothing was saved.' };
  }
  if (/whatsapp|వాట్సాప్|receipt|రసీదు|bill share/iu.test(text)) return { type: 'receipt', customerId: customer.id };
  if (/balance|how much|బాకీ ఎంత|ఎంత బాకీ|లెక్క ఎంత|ఎంత ఉంది|kitna/iu.test(text)) return { type: 'balance', customerId: customer.id };
  const numbered = normalizeNumbers(text);
  const found: { value: number; start: number; end: number }[] = [];
  for (const match of numbered.matchAll(/-?\d+(?:\.\d+)?/g)) {
    const start = match.index!;
    const end = start + match[0].length;
    if (QUANTITY.test(numbered.slice(end))) continue;
    if ((match[0].split('.')[1]?.length ?? 0) > 2) return { type: 'error', message: 'Use at most two decimal places for rupees.' };
    if (found.length && CORRECTION.test(numbered.slice(found.at(-1)!.end, start))) found.pop();
    found.push({ value: Math.round(Number(match[0]) * 100), start, end });
  }
  if (!found.length) return { type: 'error', message: 'Amount missing. Say the total in rupees; item quantities alone are not a price.' };
  if (found.some(a => !validAmount(a.value))) return { type: 'error', message: 'Each purchase or payment must be between ₹1 and ₹25,000, with at most two decimal places.' };
  const gross: number[] = [];
  const cash: number[] = [];
  for (let i = 0; i < found.length; i++) {
    const amount = found[i];
    const after = numbered.slice(amount.end, found[i + 1]?.start ?? numbered.length);
    const before = numbered.slice(found[i - 1]?.end ?? 0, amount.start);
    // Punctuation separates the cash clause from a preceding purchase clause.
    const localBefore = before.split(/[,;]|\band\b|\baur\b|మరియు/iu).at(-1) ?? '';
    const localAfter = after.split(/[,;]|\band\b|\baur\b|మరియు/iu)[0];
    const isCash = CASH.test(localAfter) || (CASH.test(localBefore) && !PURCHASE.test(localAfter));
    (isCash ? cash : gross).push(amount.value);
  }
  if (gross.length > 1 || cash.length > 1) return { type: 'error', message: 'More than one amount is unclear. Say one purchase total and one cash payment, separated by a pause.' };
  if (!PURCHASE.test(numbered) && !CASH.test(numbered)) return { type: 'error', message: 'Is this a purchase or a payment? Say “credit” / “ఖాతాలో” or “paid” / “నగదు”.' };
  const grossPaise = gross[0] ?? 0;
  const cashPaise = cash[0] ?? 0;
  const items = [...numbered.matchAll(/\d+(?:\.\d+)?\s*(?:kg|kilos?|liters?|litres?|కిలోలు?|లీటర్లు?)\s*[^,;₹\d]{0,24}/giu)]
    .map(m => m[0].trim());
  return { type: 'draft', draft: {
    customerId: customer.id, intent: grossPaise && cashPaise ? 'mixed' : cashPaise ? 'payment' : 'purchase',
    items, grossPaise, cashPaise, netPaise: grossPaise - cashPaise,
    language, transcript: raw, source, confidence,
  } };
}
