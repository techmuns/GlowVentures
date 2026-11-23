# Dashboard — where things stand

_A plain-English running status. Last updated: 23 November 2026._

## Bottom line

The Motilal transaction files you sent are now **fully integrated**, and they
unlocked a big gap: **~₹39 Cr of your Motilal demat holdings that were showing
blank are now valued**, and 13 of them now show their **cost and profit** too.
Every file is stored and traceable — click any number and it opens the source
statement in the Statement Library, exactly as before. Nothing was double-counted.

Dashboard total is now **₹1,131.78 Cr** (was ₹1,092.52 Cr).

## What changed (simply)

- **Your Motilal demat shares are now priced.** Ankita's, Bharat's and Aarti's
  Motilal demat statements (31 Oct) turned out to be *real valued statements* —
  City Union, Federal Bank, Indian Bank, IndusInd, Karur Vysya, RBL, Kaynes,
  Zaggle, Clean Max, DSP Silver and more. An old rule (correct for the July
  statements) had been throwing their prices away as stale; I proved the October
  prices are genuine marks (every line's price × shares ties to the printed value,
  and prices move with the market) and switched them on. **+₹39.26 Cr now visible.**
- **Cost and profit filled in.** Your Motilal portal transaction history (every
  buy and sell since 2020) now dates the cost for 13 of those holdings — e.g.
  Clean Max cost ₹9.39 Cr vs value ₹11.80 Cr, so the gain shows. The rest keep
  honest blanks where the trades don't fully cover them (nothing is invented).
- **Nothing lost, nothing double-counted.** The transaction files (Equity, Bonds,
  Mutual Funds, Commodity) are all stored and read into the Data Audit; the
  mutual-fund rows that belong to your AMC accounts (Bandhan, Kotak, HDFC, ICICI)
  are left to those statements, not counted twice. NSE and the private lines stay
  the review's; Polycab stays ring-fenced; your realized gains on shares you've
  since sold (₹4.17 Cr) are preserved.

## Still to do

- **Ajay's main Motilal demat (…539150)** stays on its existing valuation (via the
  live feed + trade rolls) because ~₹50 Cr of its funds moved to other AMC accounts
  on 1 Oct — switching it over cleanly needs those AMC statements first.
- **Trust's 21,50,100 Polycab** (ring-fenced): needs a reader fix for its scanned
  layout. No effect on your total either way.
- **Bandhan Aarti statement**: still password-locked — re-send without a password,
  or give me the password once and every Bandhan statement opens automatically.

## How updates work from here

Upload any new statement → it loads into the dashboard on its own, every number
traces to its source, and the change goes live (GitHub → Cloudflare, no manual step).
