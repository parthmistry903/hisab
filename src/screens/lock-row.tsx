import { useEffect, useState } from 'preact/hooks';
import { saveBackup } from '../data/backup.ts';
import { LOCAL } from '../device/local.ts';
import { canLock, lockIsOn, lockOff, lockOn } from '../device/lock.ts';
import { Act, Disc, Item, Switch } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';

const turnOn = async (): Promise<void> => {
  if (!(await lockOn())) say('Face ID did not answer');
};
/** The switch for Face ID. It belongs to this phone only. */
export const LockRow = () => {
  const [can, setCan] = useState<boolean>();
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    void canLock().then(setCan);
  }, []);
  const on = lockIsOn.value;
  return (
    <>
      <Item
        lead={<Disc icon="face" small />}
        title="Lock with Face ID"
        sub={can === false && !on ? 'This device has none' : 'Hides the app, does not encrypt it'}
        end={
          (can || on) && (
            <Switch
              on={on}
              label="Lock with Face ID"
              onChange={async (want) => {
                if (!want) await lockOff();
                else if (LOCAL) setAsking(true);
                else await turnOn();
              }}
            />
          )
        }
      />
      {asking && (
        <Sheet title="Save a backup first?" onClose={() => setAsking(false)}>
          <p class="body ink-2">There is no password behind this version. If Face ID ever stops working, the only way in is to delete everything here and read a backup file.</p>
          <div class="sheet-acts">
            <Act onClick={() => void saveBackup()}>Save a backup</Act>
            <Act
              kind="soft"
              onClick={() => {
                setAsking(false);
                void turnOn();
              }}
            >
              Turn the lock on
            </Act>
          </div>
        </Sheet>
      )}
    </>
  );
};
