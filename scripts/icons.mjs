/** Makes src/kit/icons.ts from Lucide. Only needed for a new icon: `node scripts/icons.mjs <folder of lucide-static>`. */
import { readFileSync, writeFileSync } from 'node:fs';
const NAMES = {
  today: 'house', list: 'receipt-text', plus: 'plus', minus: 'minus', chart: 'chart-no-axes-column', plan: 'target', gear: 'settings-2', search: 'search',
  back: 'chevron-left', next: 'chevron-right', down: 'chevron-down', x: 'x', check: 'check', bell: 'bell', inbox: 'inbox', people: 'users', person: 'user',
  bank: 'landmark', cash: 'banknote', wallet: 'wallet', card: 'credit-card', save: 'vault', move: 'arrow-left-right', in: 'arrow-down-left', out: 'arrow-up-right',
  calendar: 'calendar', repeat: 'repeat', note: 'pencil-line', trash: 'trash-2', lock: 'lock', face: 'scan-face', download: 'download', upload: 'upload', share: 'share',
  sun: 'sun', moon: 'moon', erase: 'delete', alert: 'triangle-alert', clock: 'clock', flag: 'flag', message: 'message-square-text', mail: 'mail', undo: 'undo-2', more: 'ellipsis',
  filter: 'sliders-horizontal', spark: 'sparkles', scale: 'scale', copy: 'copy', offline: 'cloud-off', spread: 'unfold-horizontal', logout: 'log-out',
  bowl: 'utensils', route: 'train-front', basket: 'shopping-basket', bag: 'shopping-bag', bolt: 'zap', ticket: 'ticket', book: 'book-open', pulse: 'heart-pulse', dots: 'shapes',
  work: 'briefcase', gift: 'gift', coffee: 'coffee', car: 'car', bus: 'bus', bike: 'bike', fuel: 'fuel', plane: 'plane', shirt: 'shirt', phone: 'smartphone', wifi: 'wifi', tv: 'tv',
  film: 'clapperboard', music: 'music', game: 'gamepad-2', gym: 'dumbbell', pill: 'pill', study: 'graduation-cap', house: 'key-round', heart: 'heart', camera: 'camera', laptop: 'laptop',
  scissors: 'scissors', wrench: 'wrench', paw: 'paw-print', flower: 'flower-2', gem: 'gem', shield: 'shield', trophy: 'trophy',
};
const from = process.argv[2];
const inner = (n) => readFileSync(`${from}/icons/${n}.svg`, 'utf8').replace(/<!--.*?-->/gs, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').replace(/ ?\/>/g, '/>').trim();
const shape = (s) => [...s.matchAll(/<(\w+) ([^>]*?)\/>/g)].map(([, tag, attrs]) => [tag, Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]))]);
const body = Object.entries(NAMES).map(([k, n]) => `  ${k}: ${JSON.stringify(shape(inner(n)))},`).join('\n');
writeFileSync('src/kit/icons.ts', `/** Drawn by Lucide (lucide.dev), ISC licence. Made by scripts/icons.mjs, do not edit by hand. */\nexport const ICONS = {\n${body}\n} as const satisfies Record<string, readonly (readonly [string, Record<string, string>])[]>;\nexport type IconName = keyof typeof ICONS;\n`);
