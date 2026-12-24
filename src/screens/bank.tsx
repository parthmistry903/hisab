import '../styles/inbox.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { book } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { LOCAL } from '../device/local.ts';
import { Amount } from '../kit/amount.tsx';
import { Act, Disc, Item, Pill, Section, Segment, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import { catFor, dayAt, nearDay, readMessage } from '../money/index.ts';
import { Waiting } from './inbox.tsx';

interface Key {
  made: number | null;
  /** The hour of the last message. */
  used: number | null;
}
type State = Key | 'wait' | 'offline';

/** Without a server nothing new can come. Only what a backup of the other version brought waits here. */
const OnlyWaiting = () => (
  <main class="screen">
    <Top title="Bank messages" home="/" />
    <div class="stack">
      {book.value.inbox.map((x) => (
        <Waiting key={x.key} x={x} />
      ))}
    </div>
    {!book.value.inbox.length && <p class="body ink-2 lead-words">Nothing waits.</p>}
  </main>
);
export const Bank = () => (LOCAL ? <OnlyWaiting /> : <Connected />);
const Connected = () => {
  const list = book.value.inbox;
  const [state, setState] = useState<State>('wait');
  /** Shown once, and gone when he leaves the page. */
  const [key, setKey] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const ask = async (method: 'GET' | 'POST' | 'DELETE'): Promise<Response | null> => {
    const r = await fetch('/api/hook', { method }).catch(() => null);
    if (r?.ok) return r;
    setState('offline');
    return null;
  };
  const look = async (): Promise<void> => {
    const r = await ask('GET');
    if (r) setState((await r.json()) as Key);
  };
  const make = async (): Promise<void> => {
    const r = await ask('POST');
    if (!r) return;
    const made = (await r.json()) as { key: string; made: number };
    setKey(made.key);
    setState({ made: made.made, used: null });
  };
  useEffect(() => void look(), []);
  const has = typeof state === 'object' && state.made !== null;
  return (
    <main class="screen">
      <Top title="Bank messages" home="/settings" />
      <p class="body ink-2 lead-words">Your iPhone can pass on messages from your bank. Since January 2027 most banks send none for small payments, so those you add yourself.</p>
      {list.length > 0 && (
        <>
          <Section title="Waiting for you" />
          <div class="stack">
            {list.map((x) => (
              <Waiting key={x.key} x={x} />
            ))}
          </div>
        </>
      )}
      <Section title="Connect your iPhone" />
      {state === 'offline' && (
        <section class="card">
          <p class="body">This needs internet and your login.</p>
          <div class="sheet-acts">
            <Act kind="soft" onClick={look}>
              Try again
            </Act>
          </div>
        </section>
      )}
      {typeof state === 'object' && !key && (
        <section class="card">
          <p class="row">{has ? 'A key is in use' : 'First make a key'}</p>
          <p class="label">
            {has
              ? `Made ${near(state.made ?? 0)}. ${state.used ? `The last message came ${near(state.used)}.` : 'No message came yet.'}`
              : 'It lets the Shortcuts app add a message here, and nothing else. It cannot read anything.'}
          </p>
          <div class="sheet-acts">
            <Act {...(has ? { kind: 'soft' as const } : {})} onClick={make}>
              {has ? 'Make a new key and see the steps' : 'Make a key'}
            </Act>
            {has && (
              <Act kind="danger" onClick={() => setEnding(true)}>
                Delete the key
              </Act>
            )}
          </div>
        </section>
      )}
      {key && <Steps secret={key} />}
      <Section title="Try it" />
      <TryIt />
      {ending && (
        <Sheet title="Delete the key?" onClose={() => setEnding(false)}>
          <p class="body ink-2">Then no message arrives any more. Your entries stay.</p>
          <div class="sheet-acts">
            <Act
              kind="danger"
              onClick={async () => {
                setEnding(false);
                if (!(await ask('DELETE'))) return;
                setKey(null);
                setState({ made: null, used: null });
                say('The key is deleted');
              }}
            >
              Delete it
            </Act>
            <Act kind="soft" onClick={() => setEnding(false)}>
              Keep it
            </Act>
          </div>
        </Sheet>
      )}
    </main>
  );
};
const near = (ms: number): string => {
  const name = nearDay(dayAt(ms), day.value);
  return /^(Today|Yesterday)$/.test(name) ? name.toLowerCase() : `on ${name}`;
};

const Copy = ({ what, children }: { what: string; children: string }) => (
  <Pill
    inCard
    icon="copy"
    onClick={() =>
      void navigator.clipboard.writeText(what).then(
        () => say('Copied'),
        () => say('Hold the text below to copy it'),
      )
    }
  >
    {children}
  </Pill>
);
const Step = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <li class="card">
    <p class="row">{title}</p>
    {children}
  </li>
);
/** Checked in December 2026 with Apple's guide for Shortcuts and two guides for iOS 27. The words are the ones on the iPhone. */
const Steps = ({ secret }: { secret: string }) => {
  const [ios, setIos] = useState<'27' | '26'>(/Version\/26\./.test(navigator.userAgent) ? '26' : '27');
  const address = `${location.origin}/api/in`;
  return (
    <>
      <p class="body lead-words">Six short steps in the app Shortcuts. This key is shown only now, so do it before you leave this page.</p>
      <div style={{ paddingTop: '12px' }}>
        <Segment
          label="Your iPhone"
          onPage
          value={ios}
          options={[
            ['27', 'iOS 27'],
            ['26', 'iOS 26'],
          ]}
          onChange={setIos}
        />
      </div>
      <ol class="steps">
        <Step title="Begin">
          {ios === '27' ? (
            <p class="body">
              Open Shortcuts and tap <b>+</b>. Tap <b>Automation</b>, then <b>Message</b>.
            </p>
          ) : (
            <p class="body">
              Open Shortcuts and tap <b>Automation</b> at the bottom. Tap <b>+</b>, then <b>Message</b>.
            </p>
          )}
        </Step>
        <Step title="Which messages">
          {ios === '27' ? (
            <p class="body">
              In the first line change <b>Sender</b> to <b>Message</b>. Behind <b>contains</b> write <b>debited</b>.
            </p>
          ) : (
            <p class="body">
              Tap <b>Message Contains</b> and write <b>debited</b>.
            </p>
          )}
        </Step>
        <Step title="Without asking">
          {ios === '27' ? (
            <p class="body">
              Tap the arrow in that line and switch <b>Confirm Before Run</b> off.
            </p>
          ) : (
            <p class="body">
              Choose <b>Run Immediately</b>, or switch <b>Ask Before Running</b> off. Tap <b>Next</b> and make a new, blank one.
            </p>
          )}
        </Step>
        <Step title="Where to">
          <p class="body">
            Add the action <b>Get Contents of URL</b>. Paste this address where it says URL.
          </p>
          <div class="wrap">
            <Copy what={address}>Copy address</Copy>
          </div>
        </Step>
        <Step title="The key">
          <p class="body">
            Open the arrow of the action. <b>Method</b>: <b>POST</b>. Under <b>Headers</b> tap <b>Add new header</b>. Left <b>Authorization</b>, right the key.
          </p>
          <div class="wrap">
            <Copy what="Authorization">Copy Authorization</Copy>
            <Copy what={`Bearer ${secret}`}>Copy key</Copy>
          </div>
          <p class="key-is">Bearer {secret}</p>
        </Step>
        <Step title="The message">
          <p class="body">
            <b>Request Body</b>: <b>JSON</b>. Tap <b>Add new field</b>, then <b>Text</b>. Left write <b>text</b>. Right choose <b>Select Variable</b>, then <b>Shortcut Input</b>.
            {ios === '27' && (
              <>
                {' '}
                At last tap <b>ⓘ</b>, <b>Privacy</b>, and switch <b>Allow Running When Locked</b> on.
              </>
            )}
          </p>
        </Step>
      </ol>
      <section class="card" style={{ marginTop: '12px' }}>
        <p class="row">Then once more for money that comes in</p>
        <p class="body ink-2">
          The same six steps, with the word <b>credited</b> instead of debited. If your bank writes e-mails, choose <b>Email</b> instead of Message.
        </p>
      </section>
    </>
  );
};

/** What the app reads in a message. It stays on the phone. */
const TryIt = () => {
  const [text, setText] = useState('');
  const b = book.value;
  const m = text.trim() ? readMessage(text, now()) : null;
  const c = b.cats.get((m?.who && catFor(b, m.who)) || '');
  return (
    <section class="card try">
      <textarea
        rows={4}
        maxLength={4000}
        aria-label="A message of your bank"
        placeholder="Paste a message of your bank. Nothing is sent."
        value={text}
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <div role="status">
        {m ? (
          <Item
            lead={<Disc icon={m.cash ? 'cash' : (c?.icon ?? 'message')} hue={c?.hue} />}
            title={m.who ?? (m.cash ? 'Cash machine' : 'No name in it')}
            sub={[m.dir === 'in' ? 'came in' : 'paid', nearDay(m.day, day.value), m.last4 && `account ${m.last4}`].filter(Boolean).join(' · ')}
            end={
              <span class={m.dir === 'in' ? 'in' : ''}>
                <Amount p={m.paise} plus={m.dir === 'in'} />
              </span>
            }
          />
        ) : (
          text.trim() && <p class="label in-none">This is not a payment, so nothing would be saved.</p>
        )}
      </div>
    </section>
  );
};
