import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scaleOf } from '../../src/money/index.ts';

const rupees = (...v: number[]) => scaleOf(v.map((x) => x * 100)).lines.map((x) => x / 100);
test('a chart has clean steps that hold every value', () => {
  assert.deepEqual(rupees(11_200, 8_438), [0, 6_000, 12_000]);
  assert.deepEqual(rupees(38_000), [0, 20_000, 40_000]);
  assert.deepEqual(rupees(0), [0, 50]);
  assert.deepEqual(rupees(2_400, -900), [-1_500, 0, 1_500, 3_000]);
  assert.deepEqual(rupees(-400), [-400, -200, 0, 200]);
  for (let v = 1; v < 9_000_000; v = Math.ceil(v * 1.37)) {
    const { to, lines } = scaleOf([v * 100]);
    assert.ok(to >= v * 100 && lines.length <= 3, String(v));
  }
});
