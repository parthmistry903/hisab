import './styles/tokens.css';
import './styles/base.css';
import './styles/kit.css';
import './styles/today.css';
import './styles/add.css';
import './styles/entries.css';
import './styles/charts.css';
import './styles/plan.css';
import './styles/flow.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { App } from './app.tsx';
import { getMeta, setMeta } from './data/db.ts';
import { oldDraft } from './data/draft.ts';
import { startNudges } from './data/nudges.ts';
import { load, onTrouble, records, settings } from './data/store.ts';
import { onSynced, startSync, sync } from './data/sync.ts';
import { startClock } from './device/clock.ts';
import { keepForGood, startWorker } from './device/install.ts';
import { watchKeyboard } from './device/keyboard.ts';
import { chooseMode, countVisit, isFramed, LOCAL, mode } from './device/local.ts';
import { startLock } from './device/lock.ts';
import { startLook } from './device/look.ts';
import { refresh } from './device/push.ts';
import { say } from './kit/toast.tsx';
import { go, path, startRouter } from './router.tsx';
import { openAdd } from './ui.ts';

/** From here on there is room for a phone and words beside it. */
const WIDE = 960;
const root = document.getElementById('app') as HTMLElement;
/** The phone must never clean up the data of the app. */
const askOnce = async (): Promise<void> => {
  if (await getMeta('kept')) return;
  await setMeta('kept', true);
  await keepForGood();
};
const run = async (): Promise<void> => {
  if (__LOCAL__) {
    chooseMode();
    countVisit();
    if (isFramed()) document.documentElement.dataset.framed = '';
    else if (mode.value === 'try' && innerWidth >= WIDE) {
      const { Stage } = await import('./screens/stage.tsx');
      return render(<Stage />, root);
    }
  }
  const dev = import.meta.env.DEV ? await (await import('./device/dev.ts')).develop() : null;
  const online = !LOCAL && !dev?.sample;
  if (__LOCAL__ && mode.value === 'try') await (await import('./data/try.ts')).startTry();
  await Promise.all([load(), startLock()]);
  startClock();
  startRouter();
  watchKeyboard();
  effect(() => startLook(settings.value.look));
  onTrouble(() => say('Not saved on this phone. Is it full?'));
  if (online) {
    startNudges();
    onSynced(() => void askOnce());
    startSync();
    // A new phone has nothing yet. His money may be on the server, so wait for it before asking anything
    if (!records.value.size) await Promise.race([sync(), new Promise((done) => setTimeout(done, 5_000))]);
  }
  // Without a server this phone has the only copy, so it is asked to keep it as soon as there is something
  if (LOCAL && mode.value === 'own')
    effect(() => {
      if (settings.value.startedAt) void askOnce();
    });
  if (!settings.value.startedAt) go('/start', true);
  // His data can arrive while the questions of a new phone are open, and he answers them only once
  effect(() => {
    if (settings.value.startedAt && path.value === '/start') go('/', true);
  });
  // The app was closed while he was typing an amount
  const draft = settings.value.startedAt ? await oldDraft() : null;
  if (draft) openAdd({ draft });
  render(<App />, root);
  // A tap on a reminder while the app is open
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent<{ go?: string }>) => {
    if (e.data?.go) go(e.data.go);
  });
  if (import.meta.env.PROD) {
    void startWorker();
    if (settings.value.remind?.on) void refresh();
  }
};
await run();
