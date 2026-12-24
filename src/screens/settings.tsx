import '../styles/settings.css';
import { type ComponentChildren, Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { addBackup, backupAt, bringBack, type Found, foundWords, readBackup, readBackupAt, saveBackup } from '../data/backup.ts';
import { forgetPhone } from '../data/db.ts';
import { safe } from '../data/safe.ts';
import { agoWords, readSavedAt, savedAt, savedWords } from '../data/saved.ts';
import { book, patch, settings, waiting } from '../data/store.ts';
import { state, sync } from '../data/sync.ts';
import { now, time, today } from '../device/clock.ts';
import { forgetWorker } from '../device/install.ts';
import { LOCAL, mode, REPO } from '../device/local.ts';
import { leave } from '../device/push.ts';
import { giveFile } from '../device/share.ts';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Item, Segment, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import { clockAt, dayAt, type Kinds, longDay, money, shortDay, toCsv, whole } from '../money/index.ts';
import { go, parts } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { Categories, OneCategory } from './categories.tsx';
import { LockRow } from './lock-row.tsx';
import { Reminders } from './reminders.tsx';
import { WipeSheet } from './wipe-sheet.tsx';

declare const __BUILT__: string;
const built = Date.parse(`${__BUILT__}Z`);
type Asking = 'payday' | 'live' | 'keep' | 'small' | 'out' | { found: Found | null };

const Group = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <>
    <h2 class="head group-head">{title}</h2>
    <section class="card list">{children}</section>
  </>
);
/** A setting with its value on the right. */
const Value = ({ icon, title, sub, value, onClick }: { icon: string; title: string; sub?: string; value?: string | undefined; onClick: () => void }) => (
  <Item
    lead={<Disc icon={icon} small />}
    title={title}
    sub={sub}
    end={
      <span class="set-value">
        {value}
        <Icon name="next" size={17} />
      </span>
    }
    onClick={onClick}
  />
);
const nth = (n: number): string => (n === 31 ? 'Last day' : `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`);

const Main = () => {
  const [ask, setAsk] = useState<Asking | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const s = settings.value;
  const b = book.value;
  const from = safe.value.period.from;
  const live = b.plans.get(from)?.live ?? s.limit;
  const close = (): void => setAsk(null);
  const set = (part: { [K in keyof Kinds['settings']]?: Kinds['settings'][K] | undefined }): void => {
    void patch('settings', 'me', part as Partial<Kinds['settings']>);
    close();
  };
  /** The plan of this month counts before the setting, so both are changed. */
  const setLive = (limit: number | undefined): void => {
    if (b.plans.get(from)?.live !== undefined) void patch('plan', from, { live: limit } as Partial<Kinds['plan']>);
    set({ limit });
  };
  useEffect(() => {
    void readSavedAt();
    void readBackupAt();
  }, []);
  const cats = [...b.cats.values()].filter((c) => !c.hidden).length;
  return (
    <main class="screen settings">
      <Top title="Settings" home="/" />

      <Group title="Your month">
        <Value icon="calendar" title="Payday" sub="When your month starts" value={nth(s.payday)} onClick={() => setAsk('payday')} />
        <Value icon="wallet" title="To live on" sub="In one month, without bills" value={live === undefined ? 'What is there' : whole(live)} onClick={() => setAsk('live')} />
        <Value icon="shield" title="Do not touch" sub="Always stays in the bank" value={money(s.keep ?? 0)} onClick={() => setAsk('keep')} />
        <Value icon="coffee" title="Small spends" sub="What counts as small" value={`up to ${money(s.small ?? 100_00)}`} onClick={() => setAsk('small')} />
      </Group>

      <Group title="Your money">
        <Value icon="bank" title="Accounts" value={String([...b.accs.values()].filter((a) => !a.hidden).length)} onClick={() => go('/accounts')} />
        <Value icon="dots" title="Categories" value={String(cats)} onClick={() => go('/settings/categories')} />
        <Value icon="scale" title="Limits" onClick={() => go('/limits')} />
        {!LOCAL && <Value icon="message" title="Bank messages" onClick={() => go('/bank')} />}
      </Group>

      <Group title="This app">
        <div class="look-row">
          <span class="line">
            <Disc icon="moon" small />
            <span class="row">Look</span>
          </span>
          <Segment
            label="Look"
            value={s.look ?? 'phone'}
            options={[
              ['phone', 'Phone'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
            onChange={(v) => set({ look: v === 'phone' ? undefined : v })}
          />
        </div>
        {!LOCAL && <Value icon="bell" title="Reminders" value={s.remind?.on ? 'On' : 'Off'} onClick={() => go('/settings/reminders')} />}
        <LockRow />
      </Group>

      <Group title="Your data">
        {LOCAL ? <Item lead={<Disc icon="shield" hue="green" small />} title="Only on this phone" sub="Nobody else has it, so keep a backup" /> : <Online />}
        <Value icon="list" title="Export for Excel" sub="All entries as CSV" onClick={() => void giveFile(new File([toCsv(b)], `hisab-${today()}.csv`, { type: 'text/csv' }))} />
        <Value
          icon="download"
          title="Backup"
          sub={backupAt.value ? `The last one ${agoWords(now() - backupAt.value)}` : 'One file with everything'}
          onClick={() => void saveBackup()}
        />
        <Value icon="upload" title="Read a backup" sub="Adds only what is missing" onClick={() => file.current?.click()} />
        <input
          ref={file}
          class="sr"
          type="file"
          accept=".json,application/json"
          tabIndex={-1}
          aria-label="Backup file"
          onChange={async (e) => {
            const input = e.currentTarget;
            const chosen = input.files?.[0];
            if (chosen) setAsk({ found: readBackup(await chosen.text().catch(() => '')) });
            // The same file can be chosen again
            input.value = '';
          }}
        />
      </Group>

      {LOCAL && (
        <p class="label only-here">
          Deleting the icon, or the website data in your browser, deletes your money here too. Sync, reminders and bank messages need a server of your own.{' '}
          <a href={`${REPO}#set-up-your-own`}>How that works</a>
        </p>
      )}
      <div class="stack last-acts">
        {!(LOCAL && mode.value === 'try') && (
          <Act kind="soft" icon={LOCAL ? 'trash' : 'logout'} onClick={() => setAsk('out')}>
            {LOCAL ? 'Delete everything' : 'Log out'}
          </Act>
        )}
        <p class="label">{`Version of ${longDay(dayAt(built))}, ${clockAt(built)}`}</p>
      </div>

      {ask === 'payday' && (
        <Sheet title="When does your money come?" onClose={close}>
          <div class="month-days">
            {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
              <button type="button" key={d} aria-pressed={d === s.payday} onClick={() => set({ payday: d })}>
                {d}
              </button>
            ))}
          </div>
          <div class="sheet-acts">
            <Act kind={s.payday === 31 ? undefined : 'soft'} onClick={() => set({ payday: 31 })}>
              Last day of the month
            </Act>
            <p class="label center">No fixed day? Take the 1st.</p>
          </div>
        </Sheet>
      )}
      {ask === 'live' && (
        <AmountSheet
          title="To live on"
          start={live}
          line={(p) => (p ? `${whole(p / safe.value.period.days)} a day, without bills` : 'In one month, without bills')}
          onDone={setLive}
          onClose={close}
        >
          {live !== undefined && (
            <Act kind="soft" onClick={() => setLive(undefined)}>
              Whatever is there
            </Act>
          )}
        </AmountSheet>
      )}
      {ask === 'keep' && (
        <AmountSheet title="Do not touch" start={s.keep} zero line={() => 'Never counted as money to spend'} onDone={(keep) => set({ keep: keep || undefined })} onClose={close} />
      )}
      {ask === 'small' && (
        <AmountSheet title="What is a small spend?" start={s.small ?? 100_00} line={() => 'Charts add them up for you'} onDone={(small) => set({ small })} onClose={close} />
      )}
      {ask === 'out' && (LOCAL ? <WipeSheet onClose={close} /> : <LogOut onClose={close} />)}
      {ask && typeof ask === 'object' && <ReadIn found={ask.found} onClose={close} />}
    </main>
  );
};

/** How the copy on the server is doing. */
const Online = () => {
  const [title, line] = savedWords(state.value, waiting.value.size, savedAt.value, time.value);
  return (
    <Item
      lead={
        <Disc
          icon={state.value === 'offline' ? 'offline' : state.value === 'login' ? 'alert' : 'check'}
          hue={state.value === 'login' ? 'coral' : state.value === 'offline' ? 'grey' : 'green'}
          small
        />
      }
      title={title}
      sub={line}
      end={
        state.value === 'login' ? (
          <Act
            short
            onClick={() => {
              location.href = '/login';
            }}
          >
            Log in again
          </Act>
        ) : undefined
      }
    />
  );
};
/** What is in the file, before anything is added. */
const ReadIn = ({ found, onClose }: { found: Found | null; onClose: () => void }) => {
  const add = async (work: Promise<unknown>, words: string): Promise<void> => {
    await work.then(
      () => say(words),
      () => say('Not saved on this phone. Is it full?'),
    );
    onClose();
  };
  if (!found)
    return (
      <Sheet title="This is no backup" onClose={onClose}>
        <p class="body ink-2">Or the file is damaged. Nothing was changed.</p>
        <div class="sheet-acts">
          <Act onClick={onClose}>Close</Act>
        </div>
      </Sheet>
    );
  const n = found.news.length;
  const d = found.deleted.length;
  return (
    <Sheet title={`Backup of ${longDay(dayAt(found.at))}`} onClose={onClose}>
      <p class="body">{foundWords(found)}</p>
      <p class="body ink-2 read-in">
        {found.from && found.to ? `From ${shortDay(found.from, today())} to ${shortDay(found.to, today())}. ` : ''}
        {n ? `${n === 1 ? '1 thing is' : `${n} things are`} missing here or newer in the file.` : 'All of it is here already.'}
      </p>
      <div class="sheet-acts">
        {n > 0 ? <Act onClick={() => void add(addBackup(found), 'The backup is read in')}>Add what is missing</Act> : <Act onClick={onClose}>Close</Act>}
        {d > 0 && (
          <Act
            kind="soft"
            onClick={() =>
              void add(
                addBackup(found).then(() => bringBack(found)),
                'Everything from the file is back',
              )
            }
          >
            {d === 1 ? 'Also bring back the deleted one' : `Also bring back the ${d} deleted ones`}
          </Act>
        )}
      </div>
    </Sheet>
  );
};

const LogOut = ({ onClose }: { onClose: () => void }) => {
  const [step, setStep] = useState<'ask' | 'busy' | 'offline'>('ask');
  const n = waiting.value.size;
  const out = async (): Promise<void> => {
    setStep('busy');
    try {
      // The server first. Without it the login would live on, and the phone would be empty for nothing
      await leave();
      const answer = await fetch('/logout', { method: 'POST' });
      if (!answer.ok) throw new Error(String(answer.status));
    } catch {
      setStep('offline');
      return;
    }
    await Promise.all([forgetPhone(), forgetWorker()]);
    localStorage.clear();
    location.href = '/';
  };
  return (
    <Sheet title="Log out?" onClose={onClose}>
      {step === 'offline' ? (
        <p class="body careful">This needs internet. Nothing was changed.</p>
      ) : n ? (
        <p class="body careful">{`${n === 1 ? '1 change is' : `${n} changes are`} not saved online. ${n === 1 ? 'It' : 'They'} would be lost.`}</p>
      ) : (
        <p class="body ink-2">Your data stays online and comes back when you log in. It is taken off this phone.</p>
      )}
      <div class="sheet-acts">
        {n > 0 && <Act onClick={() => void sync()}>{state.value === 'busy' ? 'Saving' : 'Save online first'}</Act>}
        <Act kind="danger" disabled={step === 'busy'} onClick={() => void out()}>
          {n ? 'Log out and lose them' : 'Log out'}
        </Act>
      </div>
    </Sheet>
  );
};

/** The pages below Settings have addresses too, so the way back works: /settings/categories/food */
export const Settings = () => {
  const [, page, key] = parts.value;
  return (
    <Fragment key={`${page}/${key}`}>
      {page === 'categories' ? key ? <OneCategory id={decodeURIComponent(key)} /> : <Categories /> : page === 'reminders' && !LOCAL ? <Reminders /> : <Main />}
    </Fragment>
  );
};
