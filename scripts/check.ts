/** Types, style and all tests at the same time. Shows only what failed. */
import { spawn } from 'node:child_process';
import { writeWrangler } from './config.ts';

const start = performance.now();
const run = (name: string, command: string, args: string[]): Promise<boolean> =>
  new Promise((done) => {
    const child = spawn(command, args, { env: { ...process.env, FORCE_COLOR: '1' } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const seconds = ((performance.now() - start) / 1000).toFixed(1);
      console.log(`${code === 0 ? '✓' : '✗'} ${name} ${seconds} s`);
      if (code !== 0) console.log(out);
      done(code === 0);
    });
  });
const bin = 'node_modules/.bin/';
writeWrangler();
const results = await Promise.all([
  run('types', `${bin}tsc`, ['--noEmit']),
  run('style', `${bin}biome`, ['check', '--error-on-warnings', '.']),
  run('tests', 'node', ['--test', '--test-reporter=dot', 'tests/money/*.test.ts', 'tests/data/*.test.ts', 'tests/server/*.test.ts', 'tests/setup/*.test.ts']),
]);
process.exit(results.every(Boolean) ? 0 : 1);
