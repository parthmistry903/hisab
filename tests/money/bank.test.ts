import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accFor, bookOf, friendFor, type Inbox, type Kind, type Kinds, msOf, type Rec, readMessage, twin } from '../../src/money/index.ts';

const NOW = msOf('2027-01-28', '18:00');
/** Invented payments in the style of each bank. Add a real one here, with changed numbers, whenever one is read wrongly. */
const GOOD: [string, string, object][] = [
  [
    'HDFC UPI',
    'Sent Rs.645.00\nFrom HDFC Bank A/C *4821\nTo RELIANCE SMART\nOn 28/01/27\nRef 702918273645\nNot You? Call 18002586161/SMS BLOCK UPI to 7308080808',
    { dir: 'out', paise: 645_00, day: '2027-01-28', who: 'Reliance Smart', last4: '4821', ref: '702918273645' },
  ],
  [
    'HDFC card',
    'Spent Rs.1299 On HDFC Bank Card 9034 At MYNTRA On 2027-01-27:15:04:11. Not You? To Block+Reissue Call 18002586161',
    { dir: 'out', paise: 1299_00, day: '2027-01-27', who: 'Myntra', last4: '9034' },
  ],
  [
    'SBI UPI',
    'Dear UPI user A/C X4821 debited by 520.0 on date 27Jan27 trf to CHAI POINT Refno 702712345678. If not u? call 1800111109. -SBI',
    { dir: 'out', paise: 520_00, day: '2027-01-27', who: 'Chai Point', last4: '4821', ref: '702712345678' },
  ],
  [
    'ICICI UPI',
    'ICICI Bank Acct XX482 debited for Rs 750.00 on 27-Jan-27; ZOMATO credited. UPI:702755512345. Call 18002662 for dispute. SMS BLOCK 482 to 9215676766.',
    { dir: 'out', paise: 750_00, day: '2027-01-27', who: 'Zomato', last4: '482', ref: '702755512345' },
  ],
  [
    'Axis UPI',
    'INR 899.00 debited\nA/c no. XX4821\n28-01-27, 10:32:11\nUPI/P2M/702812398765/DECATHLON SPORTS\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank',
    { dir: 'out', paise: 899_00, day: '2027-01-28', who: 'Decathlon Sports', last4: '4821', ref: '702812398765' },
  ],
  [
    'Kotak UPI',
    'Sent Rs.610.00 from Kotak Bank AC X4821 to ramesh.k@okaxis on 28-01-27.UPI Ref 702899911122. Not you, https://kotak.com/KBANKT/Fraud',
    { dir: 'out', paise: 610_00, day: '2027-01-28', who: 'ramesh.k', last4: '4821', ref: '702899911122' },
  ],
  [
    'Bank of Baroda',
    'Rs.560.00 Dr. from A/C XXXXXX4821 and Cr. to blinkit@ybl. Ref:702811122233. AvlBal:Rs18450.22(2027:01:28 17:20:11). Not you? Call 18005700/5000-BOB',
    { dir: 'out', paise: 560_00, day: '2027-01-28', who: 'blinkit', last4: '4821', ref: '702811122233' },
  ],
  [
    'Salary',
    'Update! INR 38,000.00 deposited in HDFC Bank A/c XX4821 on 28-JAN-27 for NEFT Cr-ICIC0000393-ACME LABS PVT LTD-SALARY. Avl bal INR 56,220.10. Cheque deposits in A/C are subject to clearing',
    { dir: 'in', paise: 38_000_00, day: '2027-01-28', last4: '4821' },
  ],
  [
    'UPI received',
    'Dear SBI User, your A/c X4821-credited by Rs.600 on 28Jan27 transfer from MEERA SHAH Ref No 702877766655 -SBI',
    { dir: 'in', paise: 600_00, day: '2027-01-28', who: 'Meera Shah', last4: '4821', ref: '702877766655' },
  ],
  [
    'UPI autopay',
    'Your A/c XX4821 is debited INR 199.00 on 27-01-27 towards Netflix Entertainment for UPI Mandate. UMN 9f2c. UPI Ref 702755500011 -Axis Bank',
    { dir: 'out', paise: 199_00, day: '2027-01-27', who: 'Netflix Entertainment', last4: '4821', ref: '702755500011' },
  ],
  [
    'HDFC autopay card',
    'AutoPay (E-mandate) Active! Rs.119.00 spent on HDFC Bank Card x9034 at SPOTIFY SI on 21-01-27. Manage: hdfcbk.io/x',
    { dir: 'out', paise: 119_00, day: '2027-01-21', who: 'Spotify Si', last4: '9034' },
  ],
  [
    'ICICI card',
    'INR 2,499.00 spent using ICICI Bank Card XX9034 on 25-Jan-27 on AMAZON PAY IN E. Avl Limit: INR 41,200.50. If not you, call 1800 2662/SMS BLOCK 9034 to 9215676766.',
    { dir: 'out', paise: 2_499_00, day: '2027-01-25', who: 'Amazon Pay In E', last4: '9034' },
  ],
  [
    'SBI card',
    'Rs.1,850.00 spent on your SBI Credit Card ending 9034 at BIGBASKET on 24/01/27. Trxn. not done by you? Report at https://sbicard.com/Dispute',
    { dir: 'out', paise: 1_850_00, day: '2027-01-24', who: 'Bigbasket', last4: '9034' },
  ],
  [
    'RuPay credit card on UPI',
    'Rs.540.00 spent via UPI on Kotak RuPay Credit Card XX9034 at HONEST PAV BHAJI on 27-01-27. UPI Ref 702733344455. Avl limit Rs.38,110',
    { dir: 'out', paise: 540_00, day: '2027-01-27', who: 'Honest Pav Bhaji', last4: '9034', ref: '702733344455' },
  ],
  [
    'Axis card',
    'Spent INR 780\nAxis Bank Card no. XX9034\n26-01-27 21:14:09 IST\nDECATHLON\nAvl Limit: INR 52,340.10\nNot you? SMS BLOCK 9034 to 919951860002',
    { dir: 'out', paise: 780_00, day: '2027-01-26', last4: '9034' },
  ],
  [
    'IMPS out',
    'IMPS: Rs 5,000.00 sent from HDFC Bank A/c XX4821 to DEV PATEL on 26-01-27. IMPS Ref No. 702611122233. Not you? Call 18002586161',
    { dir: 'out', paise: 5_000_00, day: '2027-01-26', who: 'Dev Patel', last4: '4821', ref: '702611122233' },
  ],
  [
    'IMPS in',
    'Your a/c no. XX4821 is credited by Rs. 2,500.00 on 28-01-27 by a/c linked to mobile 9XXXXXX210 (IMPS Ref no 702855566677) -Canara Bank',
    { dir: 'in', paise: 2_500_00, day: '2027-01-28', last4: '4821', ref: '702855566677' },
  ],
  [
    'NEFT in',
    'INR 12,000.00 credited to your A/c No XX4821 on 27/01/2027 through NEFT with UTR AXISCN0412345678 by STUDIO NINE, INFO: LOGO WORK -SBI',
    { dir: 'in', paise: 12_000_00, day: '2027-01-27', last4: '4821' },
  ],
  [
    'Refund on a card',
    'Refund of Rs.799.00 from MYNTRA has been credited to your HDFC Bank Credit Card ending 9034 on 25-01-27.',
    { dir: 'in', paise: 799_00, day: '2027-01-25', who: 'Myntra', last4: '9034' },
  ],
  [
    'HDFC UPI in',
    'Credit Alert!\nRs.300.00 credited to HDFC Bank A/c XX4821 on 28-01-27 from VPA ravi.k@okhdfcbank (UPI 702812121212)',
    { dir: 'in', paise: 300_00, day: '2027-01-28', who: 'ravi.k', last4: '4821', ref: '702812121212' },
  ],
  [
    'PNB UPI',
    'A/c XX4821 debited INR 65.00 Dt 28-01-27 09:12:44 thru UPI:702844455566. Bal INR 4,120.32 Not u?Fwd this SMS to 9264092640 to block UPI.PNB',
    { dir: 'out', paise: 65_00, day: '2027-01-28', last4: '4821', ref: '702844455566' },
  ],
  [
    'Union Bank',
    'A/c *4821 Debited for Rs:145.00 on 28-01-2027 11:32:10 by Mob Bk ref no 702899988877 Avl Bal Rs:9120.55.If not you, Call 1800222243 -Union Bank of India',
    { dir: 'out', paise: 145_00, day: '2027-01-28', last4: '4821', ref: '702899988877' },
  ],
  [
    'IDFC debit card',
    'Your IDFC FIRST Bank Debit Card ending 7712 was used for a purchase of INR 349.00 at PVR CINEMAS on 27 Jan 2027. Avl bal: INR 11,023.10',
    { dir: 'out', paise: 349_00, day: '2027-01-27', who: 'PVR Cinemas', last4: '7712' },
  ],
  [
    'E-mail of a bank',
    'Dear Customer,\n\nRs.620.00 has been debited from account 4821 to VPA sharmamedical@ybl SHARMA MEDICAL on 27-01-27.\nYour UPI transaction reference number is 702766600099.\n\nIf you did not authorize this transaction, please report it immediately.',
    { dir: 'out', paise: 620_00, day: '2027-01-27', who: 'sharmamedical', last4: '4821', ref: '702766600099' },
  ],
  ['ATM', 'Rs.2000 withdrawn from A/c XX4821 at HDFC ATM RAJKOT on 27-01-27. Avl bal Rs.16,220', { dir: 'out', paise: 2_000_00, day: '2027-01-27', last4: '4821', cash: true }],
  ['Lakhs', 'Your a/c no. XX4821 is debited for Rs.1,25,000.50 on 26-01-2027. Bal Rs. 2,10,000.00', { dir: 'out', paise: 1_25_000_50, day: '2027-01-26', last4: '4821' }],
];
for (const [name, text, want] of GOOD)
  test(`reads ${name}`, () => {
    const got = readMessage(text, NOW) as unknown as Record<string, unknown>;
    assert.ok(got, 'not seen as a payment');
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, k);
  });

const BAD = [
  '482913 is your OTP for Rs 1,299.00 at MYNTRA. Do not share it with anyone.',
  'Your credit card bill of Rs.4,210 is due on 02-02-27. Total due Rs 4,210',
  'You are eligible for a pre-approved loan of Rs 5,00,000. Apply now',
  'ZOMATO has requested money from you. On approving, INR 450 will be debited from your A/c',
  'Transaction of Rs 900 on your card 9034 at AMAZON was declined',
  'Your Netflix mandate: Rs.199 will be debited on 30-01-27 from A/c XX4821',
  'Avl bal in A/c XX4821 is Rs 18,220.00',
  'Your UPI Mandate for Netflix of Rs.199 is successfully created on A/c XX4821',
  'Your A/c XX4821 will be debited with Rs 119.00 on 30-01-27 towards Spotify',
  'Payment of Rs 540 to HONEST PAV BHAJI failed. Any amount debited will be refunded in 3 days',
  'Get cashback up to Rs 500 on groceries paid with your card. T&C apply',
  'Dear Customer, 100% limit increase offer on your credit card 9034. Limit up to Rs 1,00,000',
  'Rs 1,299 is due on your loan A/c XX1100 on 05-02-27. Pay now to avoid charges',
  'See you at 8, I paid for the tickets',
  '',
];
for (const text of BAD) test(`ignores "${text.slice(0, 40)}"`, () => assert.equal(readMessage(text, NOW), null));

test('a wrong date falls back to today', () => {
  assert.equal(readMessage('Rs 700 debited from A/c XX4821 on 31-12-29 to SHOP', NOW)?.day, '2027-01-28');
});

const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const accs = [
  rec('acc', 'bank', { name: 'Bank', type: 'bank', start: 0, since: '2027-01-01', last4: '4821', order: 1 }),
  rec('acc', 'card', { name: 'Card', type: 'card', start: 0, since: '2027-01-01', last4: '9034', order: 2 }),
  rec('acc', 'cash', { name: 'Cash', type: 'cash', start: 0, since: '2027-01-01', order: 3 }),
];
const inbox = (more: Partial<Inbox> = {}): Inbox => ({ paise: 645_00, dir: 'out', day: '2027-01-28', time: NOW, via: 'sms', ...more });
test('the account by its digits, also by three of them, and never cash', () => {
  const book = bookOf([rec('settings', 'me', { payday: 1, acc: 'cash' }), ...accs]);
  assert.equal(accFor(book, { last4: '9034' }), 'card');
  assert.equal(accFor(book, { last4: '482' }), 'bank');
  assert.equal(accFor(book, { last4: '1111' }), 'bank');
  assert.equal(accFor(book, {}), 'bank');
});
test('the same payment written down by hand', () => {
  const hand = (more: Partial<Kinds['entry']>) =>
    bookOf([rec('entry', 'a', { type: 'out', paise: 645_00, day: '2027-01-28', time: NOW - 5 * 3_600_000, cat: 'home', acc: 'bank', from: 'hand', ...more })]);
  assert.equal(twin(hand({}), inbox())?.key, 'a');
  assert.equal(twin(hand({ time: NOW - 7 * 3_600_000 }), inbox()), undefined);
  assert.equal(twin(hand({ paise: 644_00 }), inbox()), undefined);
  assert.equal(twin(hand({ from: 'bank' }), inbox()), undefined, 'two payments the bank told about are two');
  assert.equal(twin(hand({ ref: '1' }), inbox()), undefined);
  assert.equal(twin(hand({ type: 'in' }), inbox()), undefined);
  assert.equal(twin(hand({ type: 'got' }), inbox({ dir: 'in' }))?.key, 'a');
});
test('money from a friend', () => {
  const book = bookOf([rec('person', 'm', { name: 'Meera' }), rec('person', 'r', { name: 'Ravi Kumar' })]);
  assert.equal(friendFor(book, inbox({ who: 'Meera Shah' })), 'm');
  assert.equal(friendFor(book, inbox({ who: 'ravi' })), 'r');
  assert.equal(friendFor(book, inbox({ who: 'Meerabai Stores' })), undefined);
  assert.equal(friendFor(book, inbox()), undefined);
});
