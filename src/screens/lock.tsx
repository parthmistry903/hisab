import '../styles/lock.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { forgetPhone } from '../data/db.ts';
import { oldDraft } from '../data/draft.ts';
import { waiting } from '../data/store.ts';
import { sync } from '../data/sync.ts';
import { forgetWorker } from '../device/install.ts';
import { LOCAL } from '../device/local.ts';
import { isLocked, unlock } from '../device/lock.ts';
import { leave } from '../device/push.ts';
import { Act } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { adding } from '../ui.ts';
import { WipeSheet } from './wipe-sheet.tsx';

/** While it is locked the app is not on the page at all, not only hidden. */
export const Lock = ({ children }: { children: ComponentChildren }) => (isLocked.value ? <Locked /> : children);

const Locked = () => {
  const [failed, setFailed] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const open = async (): Promise<void> => {
    // An amount he was typing when it was locked is there again afterwards
    const draft = adding.peek() ? await oldDraft() : null;
    if (adding.peek()) adding.value = draft ? { draft } : null;
    if (!(await unlock())) setFailed((n) => n + 1);
  };
  return (
    <main class="flow lock">
      <section class="silk" data-mood="calm">
        <img src="/icons/mark.svg" alt="" width={76} height={76} />
      </section>
      <p class="body lock-says" role="status">
        {failed > 2
          ? LOCAL
            ? 'Face ID did not work three times.'
            : 'Face ID did not work three times. The password opens it too.'
          : failed
            ? 'That did not work. Try again.'
            : ' '}
      </p>
      <Act onClick={open}>Open</Act>
      <button type="button" class="more lock-out" onClick={() => setLeaving(true)}>
        {LOCAL ? 'Delete everything and start again' : 'Log in with the password instead'}
      </button>
      {leaving && (LOCAL ? <WipeSheet locked onClose={() => setLeaving(false)} /> : <WithPassword onClose={() => setLeaving(false)} />)}
    </main>
  );
};

/**
 * The way out when Face ID does not work. It takes everything off this phone first, or anybody could open the app this way.
 * After the password it all comes back from the server, so nothing may be missing there.
 */
const WithPassword = ({ onClose }: { onClose: () => void }) => {
  const [says, setSays] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (): Promise<void> => {
    setBusy(true);
    try {
      await sync();
      await sync();
      if (waiting.value.size) {
        setSays(`${waiting.value.size === 1 ? 'One change is' : `${waiting.value.size} changes are`} only on this phone and would be lost. Connect to the internet and try again.`);
        return;
      }
      await leave();
      // The server first. Without it the login would live on, and the phone would be empty for nothing
      if (!(await fetch('/logout', { method: 'POST' })).ok) throw new Error('logout');
      await Promise.all([forgetPhone(), forgetWorker()]);
      localStorage.clear();
      location.href = '/';
    } catch {
      setSays('This needs internet. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => void sync(), []);
  return (
    <Sheet title="Log in with the password?" onClose={onClose}>
      <p class="body ink-2">This empties Hisab on this phone. After the password everything comes back.</p>
      {says && <p class="body careful lock-why">{says}</p>}
      <div class="sheet-acts">
        <Act disabled={busy} onClick={go}>
          {busy ? 'One moment' : 'Go to the login'}
        </Act>
        <Act kind="soft" onClick={onClose}>
          Back
        </Act>
      </div>
    </Sheet>
  );
};
