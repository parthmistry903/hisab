import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import {
  bookOf,
  byCat,
  byMonth,
  byWeekday,
  catFor,
  find,
  group,
  heat,
  hiddenSubs,
  type Kinds,
  money,
  msOf,
  namesLike,
  ownOf,
  partsOf,
  periodOf,
  press,
  type Rec,
  rankCats,
  regulars,
  running,
  safeToSpend,
  short,
  smallSpends,
  spentIn,
  toCsv,
  topNames,
  typed,
  whole,
} from '../../src/money/index.ts';

const TODAY = '2027-01-19';
const book = bookOf(sample(TODAY));
const month = periodOf(TODAY, 1);

test('Indian numbers', () => {
  assert.deepEqual([0, 999, 1000, 99999, 100000, 1234567, 123456789].map(group), ['0', '999', '1,000', '99,999', '1,00,000', '12,34,567', '12,34,56,789']);
  assert.equal(money(-120_50), '−₹120.50');
  assert.equal(money(500_00, true), '+₹500');
  assert.equal(whole(199_99), '₹199');
  assert.deepEqual(partsOf(1_05), { sign: '', rupees: '₹1', paise: '.05' });
  assert.deepEqual([850_00, 1_240_00, 9_990_00, 45_300_00, 99_600_00, 1_20_000_00, 3_00_00_000_00].map(short), ['₹850', '₹1.2K', '₹10K', '₹45K', '₹1L', '₹1.2L', '₹3Cr']);
});
test('the number pad', () => {
  const type = (keys: string): string => [...keys].reduce(press, '');
  assert.equal(type('120'), '120');
  assert.equal(type('012'), '12');
  assert.equal(type('.5'), '0.5');
  assert.equal(type('1.2.345'), '1.23');
  assert.equal(type('123456789'), '1234567');
  assert.equal(type('12⌫⌫⌫'), '');
  assert.equal(typed('19.99'), 1999);
  assert.equal(typed(''), 0);
});
test('it knows his habits', () => {
  assert.equal(catFor(book, 'chai'), 'food');
  assert.equal(catFor(book, 'UBER INDIA'), 'travel');
  assert.equal(catFor(book, 'Something new'), undefined);
  assert.equal(rankCats(book, msOf(TODAY, '18:40'), TODAY, 30_00)[0], 'travel');
  assert.equal(rankCats(book, msOf(TODAY, '13:10'), TODAY, 90_00)[0], 'food');
  assert.equal(rankCats(book, msOf(TODAY), TODAY).length, 9);
  assert.equal(regulars(book, msOf(TODAY, '09:00'), TODAY)[0]?.name, 'Metro');
  assert.ok(regulars(book, msOf(TODAY, '11:30'), TODAY).some((r) => r.name === 'Chai' && r.paise === 20_00));
  assert.equal(namesLike(book, 'ch')[0], 'Chai');
});
test('it finds a subscription he did not write down, and not a habit', () => {
  const more = ['2026-11-12', '2026-12-12', '2027-01-11'].map(
    (day, i): Rec => ({
      id: `entry:n${i}`,
      kind: 'entry',
      key: `n${i}`,
      at: 1,
      data: { type: 'out', paise: 199_00, cat: 'fun', acc: 'card', name: 'Netflix', day, time: msOf(day), from: 'hand' } satisfies Kinds['entry'],
    }),
  );
  const found = hiddenSubs(bookOf([...sample(TODAY), ...more]), TODAY);
  assert.deepEqual(
    found.map((r) => [r.name, r.next]),
    [['Netflix', '2027-02-10']],
  );
});
test('all charts tell the same story', () => {
  const total = spentIn(book, month);
  assert.equal(
    byCat(book, month, TODAY, 1).reduce((s, c) => s + c.paise, 0),
    total,
  );
  assert.equal(byMonth(book, month, 1).at(-1)?.out, total);
  const r = running(book, month, TODAY, 1);
  assert.equal(r.now.length, 19);
  assert.equal(r.before.length, 31);
  assert.equal(
    heat(book, month, TODAY).reduce((s, d) => s + d.paise, 0),
    r.now.at(-1),
  );
  assert.equal(heat(book, month, TODAY).filter((d) => d.future).length, 12);
  assert.equal(byWeekday(book, TODAY).length, 7);
  const small = smallSpends(book, month);
  assert.equal(
    small.names.reduce((s, x) => s + x.paise, 0),
    small.paise,
  );
  // 19 of 31 days have passed, so a year is 365 times the average of 19 days
  assert.equal(smallSpends(book, month, TODAY).year, Math.round((small.paise / 19) * 365));
  assert.equal(smallSpends(book, month, '2027-03-01').year, small.year);
  assert.deepEqual(
    find(book, { from: month.from, to: month.to, most: 100_00, noChecks: true }).reduce((s, e) => s + ownOf(e), 0),
    small.paise,
  );
  assert.ok(topNames(book, month).length > 0);
});
test('search and export', () => {
  assert.ok(find(book, { text: 'chai' }).every((e) => e.name === 'Chai'));
  assert.ok(find(book, { text: 'ravi' }).length > 0);
  assert.ok(find(book, { text: '30' }).every((e) => e.paise === 30_00));
  assert.ok(find(book, { cats: ['fun'], from: month.from }).every((e) => e.cat === 'fun' && e.day >= month.from));
  const evil = bookOf([
    { id: 'entry:x', kind: 'entry', key: 'x', at: 1, data: { type: 'out', paise: 100, day: TODAY, time: 1, name: '=HYPERLINK("x")', note: 'a,b', from: 'hand' } },
  ]);
  const row = toCsv(evil).split('\r\n')[1];
  assert.equal(row, `${TODAY},out,"'=HYPERLINK(""x"")",,1,1,,,,"a,b"`);
});
test('the three moods of the sample are what they say', () => {
  for (const mood of ['calm', 'careful', 'over'] as const) {
    const s = safeToSpend(bookOf(sample(TODAY, mood)), TODAY);
    console.log(mood, { now: s.now / 100, today: s.today / 100, even: s.even / 100, free: s.free / 100, tomorrow: s.tomorrow / 100 });
    assert.equal(s.mood, mood);
  }
});
