<div align="center">

# Hisab

**Open it in the morning and see one number: what is safe to spend today.**

[![CI](https://github.com/parthmistry903/hisab/actions/workflows/ci.yml/badge.svg)](https://github.com/parthmistry903/hisab/actions/workflows/ci.yml)

[**Try it**](https://hisab.parthmistry.me/?from=gh-hisab) with invented money · [**Use it**](#use-it-now) on your phone · [**Set up your own**](#set-up-your-own) with sync

![The same card in four colours: blue is on track, orange is go slower, red is too fast, green is payday](docs/four.webp)

</div>

I looked at the first 30 expense trackers that Google Play shows in India. [26 of them show ads or sell something inside the app.](#what-others-charge-for) Hisab does neither. Every feature is open, there is no sign-up, and you can change the code.

Hisab (હિસાબ) means keeping accounts. It is made for India: rupees, UPI, chai for ₹20, and a month that goes from payday to payday.

<div align="center">

![Adding ₹120 for food: plus, 1, 2, 0, Food. The number goes down by 120](docs/add.webp)

</div>

## What it does

**Tells you what is safe to spend.** Your money, minus the bills before payday, minus what you set aside, divided by the days that are left. Spend ₹50 and the number falls by ₹50. Tomorrow it is worked out again.

**Adds a spend in about three seconds.** Tap plus, type 120, tap Food. That saves it. Things you buy often stand on the first page and need one tap.

**Shows the month as a colour.** The card is blue when you are on track, orange when you should go slower and red when the money ends too early. You know before you read.

![Adding a spend, the first page, and the charts](docs/three.webp)

|                                    |                                                                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Charts**                         | Am I faster than last month? Where did it go? Which days cost most? What do small spends make in a year?                                     |
| **Bills and subscriptions**        | What is due, what it costs in a year, one tap when it is paid. It notices a payment that comes every month and asks if it is a subscription. |
| **Friends**                        | Split a dinner equally or by amount. It keeps who owes you what, and only your part counts as spending.                                      |
| **Goals and limits**               | Set money aside for a laptop and see what each week needs. Put a limit on Food.                                                              |
| **Payday**                         | Two minutes once a month: bills, goals, what you live on. Then each day has its number.                                                      |
| **Weekly check**                   | Type what your bank shows. If ₹142 is missing, one tap repairs it.                                                                           |
| **Works offline**                  | Everything is on your phone. No internet is needed after the first visit.                                                                    |
| **Your data leaves with you**      | Export for Excel, a backup file, and a lock with Face ID.                                                                                    |
| **Reminders, sync, bank messages** | Only with [your own server](#set-up-your-own), which is free too.                                                                            |

![Dark mode: the first page and the charts](docs/night.webp)

## Use it now

Nothing to install and no sign-up. Open **[hisab.parthmistry.me](https://hisab.parthmistry.me/?from=gh-hisab)**, look around with invented money, then tap **Start your own**.

|             | How it becomes an app                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------- |
| **iPhone**  | In Safari tap Share, then **Add to Home Screen**. Open it from there and answer four questions. |
| **Android** | In Chrome tap the three dots, then **Add to Home screen**, then **Install**.                    |
| **Laptop**  | Use it in the browser.                                                                          |

**Please read this once.** In this version your money is only on your phone. Nobody else has it, and that includes me. If you delete the icon or the website data, it is gone. If you use it in a browser tab without saving it to the Home Screen, Safari may clean it up after a week without a visit. The app asks you for a backup file after two weeks and then once a month. Say yes.

## What others charge for

Looked up on 24 December 2026 in the App Store India and on the makers' own pages. Prices change, so check before you decide.

| App                                                                   | Price                                | Ads      | What the free version limits                                                                     |
| --------------------------------------------------------------------- | ------------------------------------ | -------- | ------------------------------------------------------------------------------------------------ |
| [Money Manager](https://apps.apple.com/in/app/id560481810) (Realbyte) | Sync ₹219 a month or ₹1,799 a year   | Yes      | 10 accounts                                                                                      |
| [Money Lover](https://apps.apple.com/in/app/id486312413)              | ₹1,999 once                          | Yes      | [One wallet](https://note.moneylover.me/remaining-features-after-free-trial-expiration/)         |
| [Wallet](https://apps.apple.com/in/app/id1032467659) (BudgetBakers)   | ₹199 to ₹4,999, by length            | No label | [3 accounts](https://www.finder.com/uk/budgeting/wallet-budgetbakers-review)                     |
| [Spendee](https://apps.apple.com/in/app/id635861140)                  | From ₹249 a month                    | No label | [One cash wallet, one total budget](https://www.spendee.com/premium)                             |
| [Monefy](https://apps.apple.com/in/app/id1212024409)                  | ₹3,599 to ₹5,900                     | No label | Not stated on its page                                                                           |
| [YNAB](https://apps.apple.com/in/app/id1010865877)                    | ₹1,349 or ₹9,900                     | No label | [Paid after 34 days](https://www.ynab.com/pricing)                                               |
| [Cashew](https://github.com/jameskokoska/Cashew)                      | Free and open, Pro from ₹149 a month | No label | See its page                                                                                     |
| [Actual Budget](https://github.com/actualbudget/actual)               | Free and open                        | No       | Nothing. For sync you run a server or [rent one](https://actualbudget.org/docs/install/pikapods) |
| **Hisab**                                                             | **Free and open**                    | **No**   | **Nothing. For sync you run your own server**                                                    |

**Where Hisab is weaker.** It has no connection to your bank and is not in an app store. It knows only rupees and Indian time. One person makes it, and it is new. If you want automatic bank import, take Wallet or Spendee. If you like envelope budgeting on a laptop, Actual Budget is good and has many people behind it.

**About the 30.** I searched "expense tracker" on Google Play India on 24 December 2026 and read the labels Google puts under each name: 9 say "Contains ads", 24 say "In-app purchases", 26 have at least one. An in-app purchase can also be a friendly extra, as with Cashew.

## Set up your own

Your own server gives you sync between devices, reminders and bank messages. It runs on your free Cloudflare account, behind your password. In my test, from an empty folder with nothing cached, it took **about two minutes** of waiting. Plan ten if Cloudflare is new to you.

**You need** a computer (I set it up on macOS, the tests also run on Linux, and Windows with WSL should work), [Node 24 or newer](https://nodejs.org), [Git](https://git-scm.com), and a [free Cloudflare account](https://dash.cloudflare.com/sign-up) with a confirmed e-mail address. No credit card.

**1. Get the code**

```bash
git clone https://github.com/parthmistry903/hisab.git
```

```bash
cd hisab
```

```bash
npm install
```

This takes about a minute. Lines that begin with `npm warn` are fine.

**2. Put it online**

```bash
npm run setup
```

1. If you are not logged in, your browser opens. Log in to Cloudflare and tap **Allow**.
2. **Name:** type something like `asha-money`. It becomes your address.
3. **Password:** at least 10 characters. Nothing appears while you type, that is on purpose. Then once more.

After about a minute you should see this, with your own address:

```
Database … done
Project … done
Bell … done
Keys for reminders … done
Password and keys … done
Tables … done
App … done
Waiting for the address … done

Done. Your Hisab is on https://asha-money.pages.dev
```

If the name is taken by somebody else, Cloudflare adds a few letters. The last line always shows the real address. You can run `npm run setup` again at any time: it repairs what is missing and never makes a second database.

**3. Put it on your phone**

Open your address in Safari or Chrome, save it to the Home Screen, **open it from there** and log in. On an iPhone the saved app has its own login, so log in inside the app and not in the browser.

**4. Reminders** (if you like)

In the app: Settings, Reminders, turn them on, then **Send a test**. On an iPhone this works only in the app on your Home Screen.

**5. Bank messages** (iPhone, if you like)

Settings, Bank messages, **Make a key**. The app shows six steps for Apple's Shortcuts app, for iOS 26 and 27, with buttons that copy what you need. After that a payment message from your bank waits in Hisab for one tap. Many Indian banks stop sending messages for small payments from January 2027, so you still add those yourself.

### Later

| You want                               | Run or do this                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| The newest version                     | `npm run update` (makes a backup first, puts nothing online if a check fails)          |
| A backup of the server                 | `npm run backup`, the file lands in the folder `BACKUP` next to `hisab`                |
| Another password                       | `npm run password`, this logs out every device                                         |
| To move from the version on your phone | There: Settings, Backup. Here: open the app the first time and tap **I have a backup** |

**Your own domain.** Optional, and a domain costs money. In the [Cloudflare dashboard](https://dash.cloudflare.com) open Workers & Pages, your project, **Custom domains**, and add it. Then run this with your address:

```bash
npm run setup -- --domain money.example.com
```

Data on a phone belongs to one address, so save the app to the Home Screen again from the new one and log in.

**Removing everything.** Make a backup in the app first. Then, in the Cloudflare dashboard, delete three things: the project and the Worker that ends in `-bell` under Workers & Pages, and the database under Storage & Databases, D1. Delete the icon on your phone.

### If something goes wrong

| You see                                            | Do this                                                                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Hisab needs Node 24 or newer`                     | Install it from [nodejs.org](https://nodejs.org), open a new terminal, try again                                                   |
| `That did not work. Cloudflare says: …`            | Read the line below it. A new account has to confirm its e-mail first. Then run `npm run setup` again, it goes on where it stopped |
| `An unknown error` with the code 8000000           | Cloudflare had a bad moment. Setup already tries twice. Wait a minute and run it again                                             |
| `You need a workers.dev subdomain`                 | Open Workers & Pages in the dashboard once, it makes one for you                                                                   |
| `More than one account available`                  | Put `CLOUDFLARE_ACCOUNT_ID=` with the id of your account in front of the command                                                   |
| `Your account has another project with the name …` | Hisab never writes over something of yours. Choose another name                                                                    |
| The page does not open right after setup           | A new address can take a few minutes                                                                                               |
| `Too many wrong tries. Wait an hour.`              | Wait. Devices that are logged in go on working                                                                                     |

## Free, exactly

- **The version on your phone:** only files, no server. Free without a limit.
- **Your own server:** fits into Cloudflare's free plan as of 24 December 2026. It allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/) and a database with [100,000 written rows a day and 500 MB](https://developers.cloudflare.com/d1/platform/limits/). The reminder timer uses 96 requests a day, and a day of use some dozens more. An entry is one row.
- **Costs money:** only a domain of your own, if you want one.
- **What is the catch?** I built this for myself, and it stays useful to me if nobody else uses it. There is no paid version.

## Your data

|                 | On your phone only                   | Your own server                                                             |
| --------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| Where it is     | In the browser storage of your phone | The same, plus a copy in your Cloudflare database                           |
| Who can read it | Whoever holds your open phone        | Also whoever can open your Cloudflare account                               |
| Phone lost      | Gone, unless you have a backup file  | Log in on the new phone, everything comes back                              |
| Encrypted       | As your phone does it                | The way there with HTTPS, and Cloudflare's disks. Hisab adds nothing on top |

The app loads nothing from other websites. The browser enforces it: a [rule sent with each page](server/headers.ts) allows connections only to its own address. Bank messages go from your iPhone straight to your own server and are never written into a log. Problems with security: see [SECURITY.md](SECURITY.md).

## How it works

```mermaid
flowchart LR
  subgraph phone [Your phone]
    app[App] <--> idb[(IndexedDB)]
    sw[Service worker] --> app
  end
  subgraph cloud [Your Cloudflare, optional]
    fn[Pages function] <--> d1[(D1)]
    bell[Bell, every 15 minutes] --> d1
  end
  app <-- "changes, when there is internet" --> fn
  sms[Bank message, iPhone Shortcut] --> fn
  bell -- "wakes the phone, without content" --> sw
```

- **The phone is the truth.** Every tap is saved there first. The server is a copy, and the newest edit of a record wins.
- **The number:** `(accounts − open bills − set aside − do not touch) ÷ days until payday`, or your own limit if that is lower. The rules are in [`src/money/safe.ts`](src/money/safe.ts), without any screen in them.
- **Money is a whole number of paise,** so nothing is ever lost by rounding.
- **Reminders** carry no text. The server knows only times, and the words are on your phone.

**Built with** TypeScript, Preact, Vite, a service worker, IndexedDB, Cloudflare Pages, Workers and D1. Two libraries reach your phone: Preact and its signals.

```
src/money/     the rules: safe to spend, bills, friends, charts, bank messages
src/data/      records on the phone, sync, backup
src/screens/   one file for each screen
src/kit/       the parts all screens are made of
server/        login, sync, bank messages, reminders
bell/          the timer
scripts/       setup, update, backup, checks
```

| Command                                                      | Does                                                                                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                | The app on your computer. Add `?sample&at=2027-01-19T18:20` to the address to see it with invented money |
| `npm run check`                                              | Types, style and 165 tests, about 7 seconds                                                              |
| `npx playwright install chromium webkit`, then `npm run e2e` | 126 browser tests in the engines of Chrome and Safari, about a minute                                    |
| `npm run public`                                             | Builds the version without a server into `.public/dist`                                                  |

**Tested:** the engines of Safari and Chrome on a Mac, in phone and laptop sizes, with and without internet. The app has run on a real iPhone. It has not been tested on a real Android phone yet, so [tell me](https://github.com/parthmistry903/hisab/issues) how it goes.

## Change it

It is yours. Colours are in [`src/styles/tokens.css`](src/styles/tokens.css), the categories you start with in [`src/money/start.ts`](src/money/start.ts). Run `npm run check`, then `npm run deploy`. Keep your changes in commits, and `npm run update` puts them on top of the newest version.

## Licence and thanks

[MIT](LICENSE). The typeface is [Anek Latin](https://github.com/EkType/Anek) by Ek Type from Mumbai, the icons are from [Lucide](https://lucide.dev), full texts in [THIRD-PARTY.md](THIRD-PARTY.md). I built Hisab with AI coding tools (Claude Code). The decisions, and the mistakes, are mine.
