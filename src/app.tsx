import type { ComponentType } from 'preact';
import { Tabs } from './kit/kit.tsx';
import { Toast } from './kit/toast.tsx';
import { parts } from './router.tsx';
import { Accounts, OneAccount } from './screens/accounts.tsx';
import { Add } from './screens/add.tsx';
import { Bank } from './screens/bank.tsx';
import { Bills, OneBill } from './screens/bills.tsx';
import { Charts } from './screens/charts.tsx';
import { Entries } from './screens/entries.tsx';
import { Friends, OneFriend } from './screens/friends.tsx';
import { Goals, OneGoal } from './screens/goals.tsx';
import { Limits } from './screens/limits.tsx';
import { Lock } from './screens/lock.tsx';
import { OneEntry } from './screens/one-entry.tsx';
import { Payday } from './screens/payday.tsx';
import { Plan } from './screens/plan.tsx';
import { Settings } from './screens/settings.tsx';
import { Start } from './screens/start.tsx';
import { Today } from './screens/today.tsx';
import { adding, openAdd } from './ui.ts';

/**
 * Every address of the app.
 * The second one is for `/name/<key>`. `new` as a key means a new one.
 */
const SCREENS: Record<string, readonly [ComponentType, ComponentType<{ id: string }>?]> = {
  '': [Today],
  entries: [Entries, OneEntry],
  charts: [Charts],
  plan: [Plan],
  bills: [Bills, OneBill],
  goals: [Goals, OneGoal],
  limits: [Limits],
  payday: [Payday],
  friends: [Friends, OneFriend],
  accounts: [Accounts, OneAccount],
  bank: [Bank],
  settings: [Settings],
  start: [Start],
};
const WITH_TABS = ['', 'entries', 'charts', 'plan'];

export const App = () => {
  const [name = '', id] = parts.value;
  const [List, One] = SCREENS[name] ?? [Today];
  return (
    <Lock>
      {id !== undefined && One ? <One key={id} id={decodeURIComponent(id)} /> : <List key={name} />}
      {WITH_TABS.includes(name) && id === undefined && <Tabs onAdd={() => openAdd()} />}
      {adding.value && <Add start={adding.value} />}
      <Toast />
    </Lock>
  );
};
