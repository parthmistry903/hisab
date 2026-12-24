/**
 * A computer with 8 GB of memory cannot test two copies at once. Browser runs take turns: `node scripts/turn.ts <command …>` waits
 * until the other one is finished, then runs the command. A turn whose program is gone does not count.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const TURN = new URL('../../.turn/', import.meta.url).pathname;
const WHO = `${TURN}pid`;
const alive = (): boolean => {
  try {
    process.kill(Number(readFileSync(WHO, 'utf8')), 0);
    return true;
  } catch {
    return false;
  }
};
const take = (): boolean => {
  try {
    mkdirSync(TURN);
  } catch {
    if (alive()) return false;
    // Somebody may have made the folder a moment ago and not written the number yet
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    if (alive()) return false;
  }
  writeFileSync(WHO, String(process.pid));
  return true;
};
const from = Date.now();
while (!take()) {
  if (Date.now() - from > 8 * 60_000) {
    console.error('Another copy has been testing for 8 minutes. Look at .turn/pid.');
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 700));
}
if (Date.now() - from > 1_000) console.log(`waited ${Math.round((Date.now() - from) / 1000)} s for another copy`);
const free = (): void => rmSync(WHO, { force: true });
process.on('exit', () => {
  free();
  rmSync(TURN, { recursive: true, force: true });
});
const [command = '', ...args] = process.argv.slice(2);
const child = spawn(command, args, { stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => child.kill(s));
child.on('close', (code) => process.exit(code ?? 1));
