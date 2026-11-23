# Dashboard — where things stand

_A plain-English running status. Last updated: 23 November 2026._

## Bottom line

The Motilal transaction files (the `motilaldematstatement` zip — Equity, Bonds,
Mutual Funds, Commodity) are **stored, read into the Data Audit + Statement Library,
and now fully reconciled** with the rest of the dashboard. Every number traces to
its source; nothing was lost or double-counted.

Dashboard total is **₹1,092.52 Cr** (unchanged).

## What took the time, in plain words

Reading the file was fast. The slow part was that its shares overlapped with shares
already in your dashboard, written under **different names** — your ICICI statement
says `HDFC Bank`, an older Motilal statement says `HDFC BANK LIMITED-NEW EQUITY
SHARES…`, this tape says `HDFCBANK`. To a person these are obviously one share; to the
computer they looked like three different companies.

The dashboard has a strict **safety guard** that refuses to publish until every share
has ONE identity everywhere — the guard that stops wrong numbers going live. So each
of ~50 shares had to be matched up (several had stock splits / rights issues, i.e. even
more name variants). That matching is done, and it's **reused** for future files — so the
next statements with the same shares just work. The guard went from 67 complaints to 0.

Nothing was dropped — the opposite: a set of partly-paid Bharti Airtel rows that the
reader had been **silently throwing away** (unusual `IN9…` share ID) are now kept.

## What I found — and the one thing still held back

The October Motilal demat statements are real valuations and could light up **~₹39 Cr
of holdings that currently show blank** (City Union, Federal, Kaynes, Zaggle, Clean Max,
etc.). That's still the **next step**, done the safe way — pricing the held shares at the
live market price *without* dropping the fund units that moved from the demat to AMC
accounts between July and October — which also needs those AMC-account statements loaded.

## Still to do

- **Value the blank Motilal demat shares** (~₹39 Cr) via live prices + loading the
  AMC accounts the funds transferred to (so nothing is dropped).
- **Trust's 21,50,100 Polycab** (ring-fenced): needs a scanned-layout reader fix.
- **Bandhan Aarti**: password-locked — re-send without a password, or share it once.

## How updates work from here

Upload any new statement → it loads into the dashboard on its own, every number
traces to its source, and the change goes live (GitHub → Cloudflare, no manual step).
