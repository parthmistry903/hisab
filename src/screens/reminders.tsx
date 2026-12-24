import { useEffect, useState } from 'preact/hooks';
import { patch, settings } from '../data/store.ts';
import { type Answer, isHere, test, turnOff, turnOn } from '../device/push.ts';
import { Act, Item, Stepper, Switch, Top } from '../kit/kit.tsx';
import { EVENING, type Settings } from '../money/index.ts';

type Remind = NonNullable<Settings['remind']>;
/** Why it did not work, and what he can do about it. */
const WHY: Record<Exclude<Answer, 'on'>, string> = {
  tab: 'Open Hisab from your Home Screen first. An iPhone allows reminders only there.',
  refused: 'This phone does not allow it. Turn it on in the Settings of the iPhone, under Notifications, Hisab.',
  offline: 'This needs internet once. Try it again later.',
  keys: 'The server has no keys for reminders yet. They come with npm run setup.',
  old: 'This browser cannot show reminders.',
};
/** Half hours from 18:00 to 23:30. The server looks every 15 minutes. */
const clock = (time: string, d: number): string | undefined => {
  const m = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + d * 30;
  return m < 18 * 60 || m > 23 * 60 + 30 ? undefined : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const Reminders = () => {
  const r = settings.value.remind ?? {};
  const [here, setHere] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');
  const [sent, setSent] = useState('');
  useEffect(() => {
    void isHere().then(setHere);
  }, [r.on]);
  const on = !!r.on && here !== false;
  const flip = async (want: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setWhy('');
    setSent('');
    if (want) {
      const answer = await turnOn();
      if (answer !== 'on') setWhy(WHY[answer]);
    } else await turnOff();
    setHere(await isHere());
    setBusy(false);
  };
  const set = (part: { [K in keyof Remind]?: Remind[K] | undefined }): void => {
    const next = Object.fromEntries(Object.entries({ ...r, ...part }).filter(([, v]) => v !== undefined)) as Remind;
    void patch('settings', 'me', { remind: next });
  };
  const step = (d: number): (() => void) | undefined => {
    const next = clock(r.evening ?? EVENING, d);
    return next ? () => set({ evening: next }) : undefined;
  };
  const row = (key: 'bills' | 'payday' | 'check' | 'bank', title: string, sub: string) => (
    <Item title={title} sub={sub} end={<Switch on={!!r[key]} label={title} onChange={(v) => set({ [key]: v ? true : undefined })} />} />
  );
  return (
    <main class="screen">
      <Top title="Reminders" home="/settings" />
      <section class="card list">
        <Item title="Reminders on this phone" sub="Never more than two a day" end={<Switch on={on} label="Reminders on this phone" onChange={(v) => void flip(v)} />} />
      </section>
      {why && (
        <p class="body careful why" role="alert">
          {why}
        </p>
      )}
      <section class={`card list which${on ? '' : ' off'}`} inert={!on}>
        {row('bills', 'Bills', '09:30, as early as each bill says')}
        {row('payday', 'Payday', '09:00, to plan the month')}
        {row('check', 'Weekly check', 'Sunday 11:00')}
        {row('bank', 'Bank message', 'When one waits for you')}
        <Item
          title="Evening"
          sub="Only if you added nothing that day"
          end={<Switch on={!!r.evening} label="Evening" onChange={(v) => set({ evening: v ? EVENING : undefined })} />}
        />
        {r.evening && (
          <div class="field evening">
            <span class="row grow">At</span>
            <Stepper label="time" less={step(-1)} more={step(1)}>
              {r.evening}
            </Stepper>
          </div>
        )}
      </section>
      <p class="label after">The words stay on this phone. The server only knows the times.</p>
      {on && (
        <div class="stack last-acts test-act">
          <Act
            kind="soft"
            onClick={async () => {
              setSent('Sending');
              setSent((await test()) ? 'Sent. It comes in a few seconds.' : 'It did not go out. Is there internet?');
            }}
          >
            Send a test
          </Act>
          <p class="label" role="status">
            {sent}
          </p>
        </div>
      )}
    </main>
  );
};
