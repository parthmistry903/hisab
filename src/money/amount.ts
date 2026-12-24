import type { Paise } from './types.ts';

const RUPEE = '₹';
export const MINUS = '−';
/** 123456 becomes 1,23,456. */
export const group = (n: number): string => {
  const s = String(Math.abs(Math.trunc(n)));
  if (s.length <= 3) return s;
  return `${s.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',')},${s.slice(-3)}`;
};
export interface Parts {
  sign: '' | '−' | '+';
  /** With ₹ and commas. */
  rupees: string;
  /** `.50`, or empty when there are none. */
  paise: string;
}
/** For amounts that are drawn in two sizes. */
export const partsOf = (p: Paise, plus = false): Parts => {
  const left = Math.abs(Math.round(p)) % 100;
  return { sign: p < 0 ? MINUS : plus && p > 0 ? '+' : '', rupees: RUPEE + group(Math.abs(Math.round(p)) / 100), paise: left ? `.${String(left).padStart(2, '0')}` : '' };
};
/** ₹1,23,456.50. Paise only when there are some. */
export const money = (p: Paise, plus = false): string => {
  const { sign, rupees, paise } = partsOf(p, plus);
  return sign + rupees + paise;
};
/** Whole rupees, for numbers that are worked out. Towards zero, so it never promises more than there is. */
export const whole = (p: Paise): string => money(Math.trunc(p / 100) * 100);
/** Short, for charts: 850, 1.2K, 45K, 1.2L, 3Cr. */
export const short = (p: Paise): string => {
  const r = Math.abs(p) / 100;
  const cut = (n: number): string => String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  const text = r < 1_000 ? String(Math.round(r)) : r < 99_500 ? `${cut(r / 1_000)}K` : r < 9_950_000 ? `${cut(r / 100_000)}L` : `${cut(r / 10_000_000)}Cr`;
  return (p < 0 ? MINUS : '') + RUPEE + text;
};

/** The number pad works on this text. At most 99,99,999 and two digits after the point. */
export const press = (text: string, key: string): string => {
  if (key === '⌫') return text.slice(0, -1);
  if (key === '.') return text.includes('.') ? text : `${text || '0'}.`;
  const next = text === '0' ? key : text + key;
  return /^\d{0,7}(\.\d{0,2})?$/.test(next) ? next : text;
};
/** What stands on the pad, in paise. */
export const typed = (text: string): Paise => Math.round(Number(text || 0) * 100);
