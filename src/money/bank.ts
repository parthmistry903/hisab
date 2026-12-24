import { dayAt } from './days.ts';
import { plain } from './habits.ts';
import type { Book, Day, Entry, Inbox, Keyed, Paise } from './types.ts';

/**
 * Reads a message of an Indian bank, from an SMS or an e-mail. Banks change their words now and then,
 * so this looks for the few things every message has, not for the sentence of one bank.
 * The server and the tests use it. It never keeps a message that is not a payment.
 */
export interface BankMessage {
  dir: 'out' | 'in';
  paise: Paise;
  day: Day;
  who?: string;
  last4?: string;
  ref?: string;
  /** Cash from a machine. */
  cash?: true;
}

/** Codes, offers, requests and things that did not happen. */
const NOT_A_PAYMENT =
  /\botp\b|one.?time.?pass|verification code|do not share|has requested|collect request|will be (debited|deducted)|is due|due on|payment due|declined|failed|unsuccessful|reversed? shortly|pre-?approved|eligible|apply now|offer|cashback up ?to|e-?mandate.*(created|registered)/i;
const OUT = /\b(debited|debit|spent|sent|paid|withdrawn|purchase|dr\.?)\b/i;
const IN = /\b(credited|credit|received|deposited|refund(ed)?|cr\.?)\b/i;
const AMOUNT = /(?:\b(?:rs|inr)\b[.:]?|₹)\s*([\d,]+(?:\.\d{1,2})?)|\b(?:debited|credited) (?:by|with|for) ([\d,]+(?:\.\d{1,2})?)/gi;
/** Amounts that are not the payment. */
const NOT_THIS = /(bal(ance)?|limit|lmt|avl|avail\w*|outstanding|min(imum)? due|total due)[^\d₹]{0,24}$/i;
const LAST4 = /(?:a\/?c(?:count)?|acct|card|ending(?: with| in)?)\b[^\d*x]{0,14}[*xX.\s-]*(\d{3,6})\b/i;
const CASH = /\batm\b|cash (?:withdrawal|wdl)|\bwithdrawn\b|\b(?:nwd|atw|eaw)[-/]/i;
const REF = /\bUPI\/(?:P2[AM]|DR|CR)\/(\d{9,16})\b|\b(?:upi|ref(?:erence)?(?:\s?no)?|rrn|utr|txn|imps|neft)\b[^\d]{0,22}(\d{9,16})\b/i;
const MONTH = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const WHO: readonly RegExp[] = [
  /\b(?:to|from)\s+(?:vpa\s+)?([\w.-]{2,40})@[a-z]/i,
  /\bUPI\/(?:P2[AM]|DR|CR)\/\d+\/([^/\n.]{2,40})/i,
  /;\s*([^;.\n]{2,40}?)\s+credited\b/i,
  /\btrf to\s+(.+?)\s+ref/i,
  // ICICI cards: "on 25-Jan-27 on AMAZON"
  /\bon\s+\d{1,2}[-/]\w{2,3}[-/]\d{2,4}\s+(?:on|at)\s+([^.;\n]{2,40})/i,
  /\b(?:at|to|towards|from)\s+(?:vpa\s+)?(?!(?:your|you|a\/?c|ac\b|acct|account|bank|hdfc bank|sbi|icici bank|axis bank|kotak bank)\b)([A-Za-z0-9][^\n;]{1,48}?)(?=\s+(?:on|via|ref|upi|avl|if|not|dt|through|by|using|for|from|has|have|is|was)\b|[.;,(]|\s*\n|\s*$)/i,
  /\bInfo[:\s-]+(?:UPI[-/])?([^.\n]{2,40})/i,
];

const number = (s: string): Paise => Math.round(Number(s.replaceAll(',', '')) * 100);
const amountOf = (text: string): Paise | null => {
  for (const m of text.matchAll(AMOUNT)) {
    if (NOT_THIS.test(text.slice(0, m.index))) continue;
    const p = number(m[1] ?? m[2] ?? '');
    if (p > 0) return p;
  }
  return null;
};
/** 28-01-27, 28/01/2027, 28Jan27, 28-Jan-2027, 2027-01-28. A day in the future or long ago is a wrong guess. */
const dayOf = (text: string, now: number): Day => {
  const today = dayAt(now);
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(text);
  const num = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/.exec(text);
  const word = /\b(\d{1,2})[-\s]?([A-Za-z]{3})[a-z]*[-\s,]*(\d{4}|\d{2})\b/.exec(text);
  const make = (y: string, m: number, d: string): Day => `${y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`;
  const found = [
    iso ? make(iso[1] as string, Number(iso[2]), iso[3] as string) : '',
    num ? make(num[3] as string, Number(num[2]), num[1] as string) : '',
    word && MONTH.includes((word[2] as string).toLowerCase()) ? make(word[3] as string, MONTH.indexOf((word[2] as string).toLowerCase()) + 1, word[1] as string) : '',
  ].find((d) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d) && d <= today && d >= dayAt(now - 10 * 86_400_000));
  return found ?? today;
};
/** `CHAI POINT` becomes `Chai Point`, `ramesh.k@okaxis` becomes `ramesh.k`. */
const tidy = (raw: string): string | undefined => {
  const name = raw
    .replace(/@[\w.-]+/g, '')
    .replace(/^(?:mr|mrs|ms|m\/s)\.?\s+/i, '')
    .replace(/[*_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2 || /^[\d\sx*]+$/i.test(name)) return undefined;
  return name === name.toUpperCase() ? name.replace(/[A-Z]+/g, (w) => (/[AEIOUY]/.test(w) || w.length > 4 ? w[0] + w.slice(1).toLowerCase() : w)) : name;
};

/** Null when it is not a payment. */
export const readMessage = (raw: string, now: number): BankMessage | null => {
  const text = raw.replace(/ /g, ' ').slice(0, 4_000);
  if (NOT_A_PAYMENT.test(text)) return null;
  const paise = amountOf(text);
  if (!paise) return null;
  const [o, i] = [OUT.exec(text)?.index ?? Number.POSITIVE_INFINITY, IN.exec(text)?.index ?? Number.POSITIVE_INFINITY];
  if (o === i) return null;
  // "Acct XX1 debited for Rs 20; SHOP credited": the first word is about his account
  const dir = o < i ? 'out' : 'in';
  const last4 = LAST4.exec(text)?.[1]?.slice(-4);
  const found = REF.exec(text);
  const ref = found?.[1] ?? found?.[2];
  let who: string | undefined;
  for (const w of WHO) {
    who = tidy(w.exec(text)?.[1] ?? '');
    if (who) break;
  }
  return {
    dir,
    paise,
    day: dayOf(text, now),
    ...(who ? { who } : {}),
    ...(last4 ? { last4 } : {}),
    ...(ref ? { ref } : {}),
    ...(dir === 'out' && CASH.test(text) ? { cash: true as const } : {}),
  };
};

/** What the server stores. The words of the message are only kept when something is missing. */
export const toInbox = (m: BankMessage, raw: string, now: number, via: Inbox['via']): Inbox => ({ ...m, time: now, via, ...(m.who ? {} : { text: raw.slice(0, 300) }) });

/** The account a message is about. Banks show three to six digits, and ICICI the first ones of the last four. */
export const accFor = (book: Book, x: Pick<Inbox, 'last4'>): string | undefined => {
  const all = [...book.accs.values()];
  const by = x.last4 && all.find((a) => a.last4 && (a.last4 === x.last4 || a.last4.endsWith(x.last4 as string) || a.last4.startsWith(x.last4 as string)));
  if (by) return by.key;
  const usual = book.accs.get(book.settings.acc ?? '');
  return (usual && usual.type !== 'cash' ? usual : (all.find((a) => a.type === 'bank' && !a.hidden) ?? usual))?.key;
};
const SAME = 6 * 3_600_000;
/** The entry he probably wrote down himself for this payment: the same amount within six hours, and not from the bank. */
export const twin = (book: Book, x: Inbox): Keyed<Entry> | undefined =>
  book.entries.find((e) => {
    if (e.ref || e.from === 'bank' || e.from === 'check' || e.paise !== x.paise || Math.abs(e.time - x.time) > SAME) return false;
    return x.dir === 'out' ? e.type === 'out' || e.type === 'gave' || e.type === 'move' : e.type === 'in' || e.type === 'got';
  });
/** The friend a payment came from or went to: the name in the message starts with the name he uses. */
export const friendFor = (book: Book, x: Inbox): string | undefined => {
  const who = plain(x.who ?? '');
  return who ? [...book.people.values()].find((p) => who === plain(p.name) || who.startsWith(`${plain(p.name)} `) || plain(p.name).startsWith(`${who} `))?.key : undefined;
};
