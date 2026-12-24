/** Cards for Today. Each one shows nothing when there is nothing to say. */
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { backupAt, readBackupAt, saveBackup, wantsBackup } from '../data/backup.ts';
import { getMeta, setMeta } from '../data/db.ts';
import { book, settings } from '../data/store.ts';
import { now, time } from '../device/clock.ts';
import { Disc, Item, Pill } from '../kit/kit.tsx';
import { balances, checkDue, money, shownAs } from '../money/index.ts';
import { go } from '../router.tsx';
import { CheckSheet } from './check-sheet.tsx';
import { Waiting } from './inbox.tsx';

/** The newest bank message that waits, with one tap for the category. */
export const InboxCard = () => {
  const list = book.value.inbox;
  const [x] = list;
  return x ? <Waiting key={x.key} x={x} more={list.length - 1} onMore={() => go('/bank')} /> : null;
};

/** Only in the version without a server: his phone has the only copy, so a file is asked for from time to time. */
export const BackupCard = () => {
  const [later, setLater] = useState<number>();
  useEffect(() => {
    void readBackupAt();
    void getMeta<number>('backupLater').then((l) => setLater(l ?? 0));
  }, []);
  if (later === undefined || backupAt.value === undefined || !wantsBackup(time.value, settings.value.startedAt, backupAt.value, later)) return null;
  return (
    <section class="card ask">
      <Item lead={<Disc icon="download" />} title="Save a backup" sub="Your money is only on this phone" />
      <div class="line">
        <Pill inCard icon="check" onClick={() => void saveBackup()}>
          Save the file
        </Pill>
        <Pill
          inCard
          onClick={() => {
            setLater(now());
            void setMeta('backupLater', now());
          }}
        >
          Not now
        </Pill>
      </div>
    </section>
  );
};

/** When he said "Not now", for each account. Only on this phone. `null` until it is read, so the card never flashes. */
const later = signal<Record<string, number> | null>(null);
/** Once a week, does the balance still fit? */
export const CheckCard = () => {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!later.peek())
      void getMeta<Record<string, number>>('checkLater').then((l) => {
        later.value = l ?? {};
      });
  }, []);
  const b = book.value;
  const due = later.value ? checkDue(b, time.value, later.value) : undefined;
  const a = b.accs.get(open ?? due ?? '');
  if (!a) return null;
  return (
    <>
      {due && (
        <section class="card ask">
          <Item
            lead={<Disc icon="scale" />}
            title={a.type === 'cash' ? 'Does your cash still fit?' : 'Does your balance still fit?'}
            sub={`${a.name}, ${money(shownAs(a, balances(b).get(a.key) ?? 0))}`}
          />
          <div class="line">
            <Pill inCard icon="check" onClick={() => setOpen(a.key)}>
              Check, one minute
            </Pill>
            <Pill
              inCard
              onClick={() => {
                later.value = { ...later.value, [a.key]: now() };
                void setMeta('checkLater', later.value);
              }}
            >
              Not now
            </Pill>
          </div>
        </section>
      )}
      {open && <CheckSheet acc={open} onClose={() => setOpen(null)} />}
    </>
  );
};
