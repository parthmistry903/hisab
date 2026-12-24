/** Questions in the terminal. Several answers can arrive at once, so what comes too early waits for its question. */
const { stdin, stdout } = process;
let early = '';
export const ask = (question: string, hidden = false): Promise<string> =>
  new Promise((done) => {
    let typed = '';
    let open = true;
    // Before the question appears, so fast typing is never shown
    stdin.setRawMode?.(true);
    stdin.setEncoding('utf8');
    stdout.write(question);
    const end = (): void => {
      open = false;
      stdin.off('data', read);
      stdin.pause();
      stdin.setRawMode?.(false);
      stdout.write('\n');
      done(typed.trim());
    };
    const read = (chunk: string): void => {
      for (let i = 0; i < chunk.length; i++) {
        const c = chunk[i] as string;
        if (c === '\u0003') {
          stdin.setRawMode?.(false);
          process.exit(1);
        }
        if (c === '\r' || c === '\n') {
          early = chunk.slice(i + 1);
          end();
          return;
        }
        const erase = c === '\u007f' || c === '\b';
        if (!hidden && (!erase || typed)) stdout.write(erase ? '\b \b' : c);
        typed = erase ? typed.slice(0, -1) : typed + c;
      }
    };
    stdin.on('data', read);
    const waiting = early;
    early = '';
    if (waiting) read(waiting);
    if (open) stdin.resume();
  });

export const LEAST = 10;
export const askPassword = async (): Promise<string> => {
  console.log(`\nChoose a password for Hisab, at least ${LEAST} characters. You will type it once on your phone.\nNothing appears while you type.\n`);
  for (;;) {
    const password = await ask('Password: ', true);
    if (password.length < LEAST) console.log(`That has ${password.length} characters. Use at least ${LEAST}.\n`);
    else if (password !== (await ask('Again:    ', true))) console.log('They were not the same. Try again.\n');
    else return password;
  }
};
