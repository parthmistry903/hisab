/** The parts every screen is made of. The page `/kit` in the development build shows all of them. */
import type { ComponentChildren } from 'preact';
import { type Cat, press } from '../money/index.ts';
import { back, go, Link, parts } from '../router.tsx';
import { Icon } from './icon.tsx';

type Kids = { children?: ComponentChildren };

/** The round picture of a category, a goal or a thing. */
export const Disc = ({ icon, hue = 'grey', small }: { icon: string; hue?: Cat['hue']; small?: boolean }) => (
  <span class={`disc${small ? ' small' : ''}`} data-hue={hue} aria-hidden="true">
    <Icon name={icon} size={small ? 18 : 21} />
  </span>
);
const HUES: Cat['hue'][] = ['blue', 'coral', 'green', 'violet', 'amber', 'teal', 'pink', 'lime'];
/** A person: the first letter, always in the same colour. */
export const Face = ({ name, small }: { name: string; small?: boolean }) => (
  <span class={`disc face${small ? ' small' : ''}`} data-hue={HUES[[...name].reduce((s, c) => (s * 7 + c.charCodeAt(0)) % 997, 3) % HUES.length]} aria-hidden="true">
    {name.slice(0, 1).toUpperCase()}
  </span>
);
export const Round = ({ icon, label, onClick, dot, plain }: { icon: string; label: string; onClick?: () => void; dot?: boolean; plain?: boolean }) => (
  <button type="button" class={`round${plain ? ' plain' : ''}`} aria-label={label} onClick={onClick}>
    <Icon name={icon} />
    {dot && <span class="dot" />}
  </button>
);
/** Title of a screen. With `home` it has a way back. */
export const Top = ({ title, home, children }: Kids & { title: string; home?: string }) => (
  <header class="top">
    <div class="line grow">
      {home !== undefined && <Round icon="back" label="Back" onClick={() => back(home)} />}
      <h1 class={home === undefined ? 'title cut' : 'head cut'} style={home === undefined ? undefined : { paddingLeft: '6px' }}>
        {title}
      </h1>
    </div>
    <div class="line">{children}</div>
  </header>
);
export const Section = ({ title, more, to, onMore }: { title: string; more?: string; to?: string; onMore?: () => void }) => (
  <div class="section">
    <h2 class="head">{title}</h2>
    {more && (
      <button type="button" class="more" onClick={onMore ?? (() => to && go(to))}>
        {more}
      </button>
    )}
  </div>
);
/** A line of a list: a disc, two lines of words, something at the end. */
export const Item = ({
  lead,
  title,
  sub,
  end,
  onClick,
}: {
  lead?: ComponentChildren;
  title: ComponentChildren;
  sub?: ComponentChildren;
  end?: ComponentChildren;
  onClick?: () => void;
}) => {
  const inside = (
    <>
      {lead}
      <span class="grow">
        <span class="row cut">{title}</span>
        {sub && <span class="label cut">{sub}</span>}
      </span>
      {end}
    </>
  );
  return onClick ? (
    <button type="button" class="item" onClick={onClick}>
      {inside}
    </button>
  ) : (
    <div class="item">{inside}</div>
  );
};
/** A row of a form: what it is, what it says now, and a tap to change it. Inside `<section class="card fields">`. */
export const Field = ({ label, value, hint, onClick }: { label: string; value?: ComponentChildren; hint?: string; onClick?: () => void }) => {
  const inside = (
    <>
      <span class="label">{label}</span>
      <span class={`row grow cut${value ? '' : ' ink-2'}`}>{value || hint}</span>
      {onClick && (
        <span class="ink-2">
          <Icon name="next" size={17} />
        </span>
      )}
    </>
  );
  return onClick ? (
    <button type="button" class="field" onClick={onClick}>
      {inside}
    </button>
  ) : (
    <div class="field">{inside}</div>
  );
};
export const Act = ({
  children,
  onClick,
  kind,
  icon,
  disabled,
  short,
}: Kids & { onClick?: () => void; kind?: 'soft' | 'danger'; icon?: string; disabled?: boolean; short?: boolean }) => (
  <button type="button" class={`act${kind ? ` ${kind}` : ''}${short ? ' short' : ''}`} onClick={onClick} disabled={disabled}>
    {icon && <Icon name={icon} size={short ? 18 : 20} />}
    {children}
  </button>
);
export const Pill = ({ children, on, icon, onClick, inCard, end }: Kids & { on?: boolean; icon?: string; onClick?: () => void; inCard?: boolean; end?: string }) => (
  <button type="button" class={`pill${inCard ? ' in-card' : ''}`} aria-pressed={on === undefined ? undefined : on} onClick={onClick}>
    {icon && <Icon name={icon} size={17} />}
    {children}
    {end && <Icon name={end} size={15} />}
  </button>
);
/** One of two to four words. Arrow keys work too. */
export const Segment = <T extends string>({
  options,
  value,
  onChange,
  label,
  onPage,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange?: (v: T) => void;
  label: string;
  onPage?: boolean;
}) => {
  const at = Math.max(
    0,
    options.findIndex(([k]) => k === value),
  );
  const step = (e: KeyboardEvent): void => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const next = options[(at + d + options.length) % options.length];
    if (!d || !next) return;
    onChange?.(next[0]);
    ((e.currentTarget as HTMLElement).querySelectorAll('button')[options.indexOf(next)] as HTMLElement | undefined)?.focus();
  };
  return (
    <div class={`segment${onPage ? ' on-page' : ''}`} role="radiogroup" aria-label={label} onKeyDown={step} style={{ '--n': options.length, '--at': at }}>
      <i />
      {options.map(([k, name], i) => (
        // biome-ignore lint/a11y/useSemanticElements: a sliding choice, with the keys of a radio group
        <button type="button" key={k} role="radio" aria-checked={i === at} tabIndex={i === at ? 0 : -1} onClick={() => onChange?.(k)}>
          {name}
        </button>
      ))}
    </div>
  );
};
export const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange?: (on: boolean) => void }) => (
  <button type="button" class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange?.(!on)} />
);
/** A value with one step less and one step more. For small counts and round amounts, everything else is typed on the Pad. */
export const Stepper = ({ label, less, more, children }: Kids & { label: string; less?: (() => void) | undefined; more?: (() => void) | undefined }) => (
  // biome-ignore lint/a11y/useSemanticElements: two buttons and a value, not a form
  <div class="stepper" role="group" aria-label={label}>
    <button type="button" aria-label={`Less: ${label}`} disabled={!less} onClick={less}>
      <Icon name="minus" size={20} />
    </button>
    <span aria-live="polite">{children}</span>
    <button type="button" aria-label={`More: ${label}`} disabled={!more} onClick={more}>
      <Icon name="plus" size={20} />
    </button>
  </div>
);
/** How much of a limit is used. `today` from 0 to 1 is a small mark for where the month stands. */
export const Meter = ({ used, state = 'fine', today, label }: { used: number; state?: 'fine' | 'near' | 'over'; today?: number; label: string }) => (
  <div class={`meter ${state}`} role="img" aria-label={label}>
    {used > 0 && <i style={{ width: `${Math.min(100, used * 100)}%` }} />}
    {today !== undefined && <b style={{ left: `${today * 100}%` }} />}
  </div>
);
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
/**
 * The pad never opens the keyboard of the phone. `value` is text, see `press` and `typed` in money.
 * `quick` takes a digit when the finger comes down, so fast typing with two thumbs loses none. Only where nothing scrolls.
 */
export const Pad = ({ value, onChange, quick }: { value: string; onChange?: (v: string) => void; quick?: boolean }) => (
  <div class="pad">
    {KEYS.map((k) => (
      <button
        type="button"
        key={k}
        aria-label={k === '⌫' ? 'Delete' : k === '.' ? 'Point' : k}
        onPointerDown={quick ? (e) => e.button === 0 && onChange?.(press(value, k)) : undefined}
        // Without a finger or a mouse (keyboard, VoiceOver) there is only a click, and its detail is 0
        onClick={(e) => (!quick || e.detail === 0) && onChange?.(press(value, k))}
      >
        {k === '⌫' ? <Icon name="erase" size={25} /> : k}
      </button>
    ))}
  </div>
);
export const Empty = ({ icon, title, children }: Kids & { icon: string; title: string }) => (
  <div class="empty">
    <Disc icon={icon} />
    <p class="head">{title}</p>
    {children}
  </div>
);
const TABS = [
  ['/', 'Today', 'today'],
  ['/entries', 'Entries', 'list'],
  ['/charts', 'Charts', 'chart'],
  ['/plan', 'Plan', 'plan'],
] as const;
export const Tabs = ({ onAdd, on = parts.value[0] ? `/${parts.value[0]}` : '/' }: { onAdd: () => void; on?: string }) => (
  <>
    <div class="tabs-fade" />
    <nav class="tabs" aria-label="Main">
      {TABS.map(([to, name, icon], i) => (
        <>
          {i === 2 && (
            <button type="button" class="add" aria-label="Add" onClick={onAdd}>
              <Icon name="plus" size={27} />
            </button>
          )}
          <Link key={to} to={to} current={to === on} replace>
            <Icon name={icon} size={22} />
            {name}
          </Link>
        </>
      ))}
    </nav>
  </>
);
