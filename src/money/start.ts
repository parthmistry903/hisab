import type { Acc, Cat } from './types.ts';

/** What a new app starts with. A record with the same key replaces it. */
export const CATS: Record<string, Cat> = {
  food: { name: 'Food', icon: 'bowl', hue: 'coral', order: 1, for: 'out' },
  travel: { name: 'Travel', icon: 'route', hue: 'blue', order: 2, for: 'out' },
  home: { name: 'Home', icon: 'basket', hue: 'green', order: 3, for: 'out' },
  shopping: { name: 'Shopping', icon: 'bag', hue: 'violet', order: 4, for: 'out' },
  bills: { name: 'Bills', icon: 'bolt', hue: 'amber', order: 5, for: 'out' },
  fun: { name: 'Fun', icon: 'ticket', hue: 'pink', order: 6, for: 'out' },
  study: { name: 'Study', icon: 'book', hue: 'teal', order: 7, for: 'out' },
  health: { name: 'Health', icon: 'pulse', hue: 'lime', order: 8, for: 'out' },
  other: { name: 'Other', icon: 'dots', hue: 'grey', order: 99, for: 'out' },
  salary: { name: 'Salary', icon: 'work', hue: 'green', order: 1, for: 'in' },
  pocket: { name: 'Pocket money', icon: 'gift', hue: 'amber', order: 2, for: 'in' },
  extra: { name: 'Extra', icon: 'spark', hue: 'teal', order: 3, for: 'in' },
};
export const ACCS: Record<string, Pick<Acc, 'name' | 'type' | 'order'>> = {
  bank: { name: 'Bank', type: 'bank', order: 1 },
  cash: { name: 'Cash', type: 'cash', order: 2 },
};
/** Everything he pays counts, so one more is allowed than looks tidy. */
export const MOST_CATS = 14;
