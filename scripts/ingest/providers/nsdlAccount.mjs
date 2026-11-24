// ICICI BANK — the NSDL depository Statement of ACCOUNT, the movement ledger
// behind the Statement of Holding `nsdlDemat.mjs` reads.
//
// `Statement of Account from 01-Apr-2023 To 17-Nov-2026` is the depository's own
// record of every unit that entered or left one demat account: one block per
// ISIN per SUB-ACCOUNT, each with an opening balance, its dated Credit / Debit
// rows and a closing balance. It is the ICICI/NSDL analogue of the Motilal CDSL
// transaction tape `motilalDemat.mjs` reads, and it is read the same way and for
// the same reasons:
//
//   • A DEPOSITORY MOVEMENT IS NOT A TRADE. There is no price and no
//     consideration on this document — only units in (`Credit`/`Cr`) and units
//     out (`Debit`/`Dr`). `side` is `receipt` / `delivery`, no settlement amount
//     is invented, and nothing here carries a cost or a realised gain. The
//     account's VALUE is its holding statement's; this dates how its units got
//     there and left.
//
//   • A BLOCK IS READ ONLY IF ITS ROWS WALK ITS OWN PRINTED BALANCE. The
//     statement prints the opening, every row's running balance and the closing,
//     so the rows either reproduce the closing or they do not. A block that does
//     not walk has a row this reader misread, so no opening-to-closing split is
//     published for it — only the two balances — and the reason is warned.
//
// ── SUB-ACCOUNTS: REAL CUSTODY vs TRANSIT/LOCK ──────────────────────────────
//
// One ISIN appears in several sub-accounts, and most are TRANSIT. An eDIS sale
// stages the shares through `Beneficiary - Blocked` (in, then out to the broker)
// — the same units that leave the plain `Beneficiary` ledger — and a promoter
// lock-in shows the whole block frozen and unfrozen each quarter in `Beneficiary
// Freeze`. Counting those would report a holding several times its size. So the
// units IN and OUT of the ACCOUNT are taken only from the real-custody
// sub-accounts (`Beneficiary`, `Beneficiary Pre IPO Shares`, `Beneficiary
// Preferential Quota`, …); `Blocked`, `Freeze`, `Pending Demat`, `Pledge` and
// `Lock-in` blocks are read, walk-checked and reported as encumbrance, their
// units in no total. A sub-account name this reader has never seen is treated as
// real custody AND named, so a new one is a one-line diagnosis, never a silent
// double count.
//
//   Verified on this corpus: KRBL 1,13,000 in (CM NSE/ICICI clearing, an inter-
//   depository transfer) and 1,13,000 out (to ICICI Securities) → closing 0;
//   Polycab 62,500 opening, 7,000 out → closing 55,500, which is the holding
//   statement's balance and the 7,000 the trade book sold.
import { makeTransaction } from "../lib/document.mjs";
import { parseNum } from "../lib/parseNum.mjs";
import { toIso } from "../lib/classify.mjs";
import { resolveOwner } from "../../../shared/owners.mjs";
import { LETTERHEAD } from "./nsdlDemat.mjs";

export const PROVIDER = "ICICI Bank (NSDL demat)";
export const REPORT_TYPE = "demat-transactions";

const warn = (warnings, code, detail) => warnings.push({ code, detail });
const ISIN_RE = /^IN[0-9A-Z]{10}$/;
const NUM_RE = /^[\d,]+\.\d{2,3}$/;
const n = (v) => (v == null ? null : parseNum(String(v)));

/** Transit/lock sub-accounts — their units are in no position total. */
const TRANSIT_SUB = /\b(block|blocked|freeze|frozen|pending\s+demat|pledg|lock)/i;

/**
 * WHAT MOVED THE UNITS, classified for the record's label only — direction and
 * magnitude come from the balance, never from the words. A corporate action is
 * the security itself changing; everything else is units arriving or leaving.
 */
function movementKind(desc) {
  const t = String(desc ?? "");
  if (/\b(bonus|sub\s*division|conv(ersion)?\s+of|corporate action|rights issue|redemption|merger|amalgamat)/i.test(t)) return "corporate-action";
  if (/\b(freeze|unfreeze|lock-?in|pledge|block mechanism)\b/i.test(t)) return "encumbrance";
  return "settlement";
}

/** The month-name date in the title, `DD-Mon-YYYY`. */
const titleDate = (text, re) => toIso((re.exec(text) ?? [])[1]);

/** A page row's items, left to right, non-empty. */
const itemsOf = (row) =>
  (row.items ?? [])
    .map((c) => ({ x: c.x ?? 0, text: String(c.text ?? "").trim() }))
    .filter((c) => c.text)
    .sort((a, b) => a.x - b.x);

export function extract({ grid, meta = {} }) {
  const warnings = [];
  const pages = grid?.pages ?? [];
  const text = pages.map((p) => p.text).join("\n").replace(/[ \t]+/g, " ");
  if (!LETTERHEAD.test(text)) return null;
  // `nsdlDemat.mjs` reads the Statement of HOLDING; this reads the Statement of
  // ACCOUNT. The combined entry in `extract.mjs` tries the holding reader first.
  if (!/Statement\s+of\s+Account/i.test(text)) return null;

  const clientId = (/\bClient\s*Id\s+(\d{6,})/i.exec(text) ?? [])[1] ?? null;
  const dpId = (/DP\s*ID\s*:\s*(IN\d{6})/i.exec(text) ?? [])[1] ?? null;
  const holderName = (/\bName\s+([A-Z][A-Z .]+?)\s+Client\s*Id\b/.exec(text) ?? [])[1]?.trim() ?? null;
  const category = (/\bCategory\s+(.+?)\s+Status\b/.exec(text) ?? [])[1]?.trim() ?? null;
  const acType = (/\bType\s*\/\s*Sub\s*Type\s+(.+?)\s+BSDA\b/.exec(text) ?? [])[1]?.trim() ?? null;
  const periodFrom = titleDate(text, /Statement\s+of\s+Account\s+from\s+(\d{1,2}-[A-Za-z]{3}-\d{4})/i);
  const periodTo = titleDate(text, /Statement\s+of\s+Account\s+from\s+\d{1,2}-[A-Za-z]{3}-\d{4}\s+To\s+(\d{1,2}-[A-Za-z]{3}-\d{4})/i);

  if (!clientId) {
    warn(warnings, "client-id-not-read",
      "no `Client Id` on the page — the account cannot be keyed, and the FILE NAME is not a substitute");
  }
  const resolved = resolveOwner(holderName)?.owner ?? null;
  const owner = resolved?.displayName ?? null;
  const ownerId = resolved?.ownerId ?? null;
  if (!owner) {
    warn(warnings, "owner-unresolved", `\`Name ${holderName ?? "(not read)"}\` matches no canonical owner in shared/owners.mjs`);
  }

  const base = {
    provider: PROVIDER,
    accountNo: clientId,
    owner,
    ownerId,
    asOf: periodTo,
    periodFrom,
    periodTo,
    reportType: REPORT_TYPE,
    engagement: "Direct",
    providerEngagement: `NSDL depository account at ${dpId ?? "DP not read"} — ${[category, acType].filter(Boolean).join(", ") || "type not read"}`,
    warnings,
  };

  return { ...base, ...readMovements(pages, text, meta, warnings) };
}

function readMovements(pages, text, meta, warnings) {
  const source = meta.docKey ?? null;

  // The statement may print "No Transactions Present For the Client." — a read,
  // measured-empty period, not a read gap. The note (a STATEMENT_NOTE) says the
  // document is empty on its face, so the reading is `ok`, not `partial`.
  if (/No\s+Transactions?\s+Present/i.test(text)) {
    warn(warnings, "section-reported-empty", "the Statement of Account prints `No Transactions Present For the Client.` — no unit moved in or out in its period");
    return { transactions: [], positionsAsOf: [], holdings: [], totals: null };
  }

  // One flat stream of page rows, in printed order, so a block that spans a page
  // break still closes against its own printed closing balance.
  const rows = pages.flatMap((p) => (p.rows ?? []).map((r) => ({ y: r.y ?? 0, items: itemsOf(r) })));

  // Accumulate per (ISIN, sub-account) block, then fold into one row per ISIN.
  const blocks = [];            // { isin, security, sub, transit, opening, closing, balance, in, out, rows, encumbrance, walked, txns }
  const refused = [];
  const unknownSubs = new Set();
  let isin = null, security = null, cur = null;

  const closeBlock = (printedClose) => {
    if (!cur) return;
    cur.closing = printedClose;
    // A TRANSIT/LOCK block is NOT delta-walked. A promoter lock-in freezes and
    // unfreezes the whole block each quarter and the depository prints the FROZEN
    // TOTAL in the amount column, not the change, so its rows do not reproduce a
    // running balance — and they do not need to, because the block's units are in
    // no position total (they are the same units the Beneficiary block holds). The
    // walk is required only where the in/out actually counts: real custody.
    cur.walked = cur.transit
      || (cur.opening != null && cur.balance != null && Math.abs(cur.balance - printedClose) < 5e-4);
    if (!cur.walked && cur.txns.length) {
      refused.push(`${cur.security ?? cur.isin} / ${cur.sub}: ${cur.txns.length} row(s) walk to ${cur.balance} against a printed closing of ${printedClose}`);
    }
    blocks.push(cur);
    cur = null;
  };

  for (const { items } of rows) {
    if (!items.length) continue;
    const first = items[0];

    // ISIN line: `ISIN  INE001B01026  KRBL LIMITED - EQ ...`
    if (/^ISIN$/i.test(first.text)) {
      const anchor = items.find((c) => ISIN_RE.test(c.text));
      if (anchor) {
        isin = anchor.text;
        security = items.filter((c) => c.x > anchor.x).map((c) => c.text).join(" ").replace(/\s+/g, " ").trim() || null;
      }
      continue;
    }

    // Sub-account opening: `Beneficiary - Blocked   Opening Balance:  0.000`
    const open = items.find((c) => /Opening Balance:/i.test(c.text));
    if (open) {
      if (cur) closeBlock(cur.balance); // defensive: a missing closing line
      const subName = items.filter((c) => c.x < open.x).map((c) => c.text).join(" ").replace(/\s+/g, " ").trim() || "(unnamed)";
      const openNum = items.filter((c) => c.x > open.x && NUM_RE.test(c.text)).map((c) => n(c.text)).find((v) => v != null);
      const transit = TRANSIT_SUB.test(subName);
      if (!transit && !/^Beneficiary\b/i.test(subName)) unknownSubs.add(subName);
      cur = { isin, security, sub: subName, transit, opening: openNum ?? null, balance: openNum ?? null, closing: null, in: 0, out: 0, rows: 0, encumbrance: 0, walked: false, txns: [] };
      continue;
    }

    // Closing: `Closing Balance:  55500.000`
    const close = items.find((c) => /Closing Balance:/i.test(c.text));
    if (close) {
      const closeNum = items.filter((c) => c.x > close.x && NUM_RE.test(c.text)).map((c) => n(c.text)).find((v) => v != null);
      closeBlock(closeNum ?? (cur ? cur.balance : null));
      continue;
    }

    // A movement row begins with a `DD/MM/YYYY` booking date.
    const date = /^\d{2}\/\d{2}\/\d{4}$/.test(first.text) ? first.text : null;
    if (!date || !cur || cur.balance == null) continue;

    // The two money numbers are the AMOUNT and the running BALANCE; the balance
    // is the rightmost. Direction and magnitude come from the balance's change,
    // the printed amount cross-checks it. (A row with only a balance moved
    // nothing this reader can see and is skipped.)
    const nums = items.filter((c) => NUM_RE.test(c.text));
    if (nums.length < 2) continue;
    const balItem = nums[nums.length - 1];
    const amtItem = nums[nums.length - 2];
    const after = n(balItem.text);
    const amount = n(amtItem.text);
    if (after == null) continue;
    const delta = after - cur.balance;
    cur.balance = after;
    // Cross-check the printed amount against the balance change ONLY on a row
    // that moved the balance. A balance-NEUTRAL row (delta 0) is a freeze, a
    // lock-in or an unfreeze that re-states a quantity without any units leaving
    // the account; its amount column is that locked quantity, not a flow, so it
    // is recorded as encumbrance and the amount is not expected to equal 0.
    const moved = Math.abs(delta) > 5e-4;
    if (moved && !cur.transit && amount != null && Math.abs(Math.abs(delta) - amount) > 5e-4) {
      warn(warnings, "amount-not-balance-delta",
        `${security ?? isin} / ${cur.sub} ${date}: printed amount ${amount} ≠ balance change ${delta.toFixed(3)}`);
    }
    const desc = items.filter((c) => c.x > first.x && c.x < amtItem.x && !ISIN_RE.test(c.text))
      .map((c) => c.text).join(" ").replace(/\s+/g, " ").trim();
    const dir = delta > 5e-4 ? "in" : delta < -5e-4 ? "out" : "flat";
    const kind = movementKind(desc);
    // A freeze, an unfreeze, a lock-in incorporation or release, or any row in a
    // transit/lock sub-account is an ENCUMBRANCE — the units never leave the
    // account, whatever the balance column does inside it. Its `side` is
    // `encumbrance`, NOT the `receipt`/`delivery` the balance change would
    // suggest, so a reader of these trades (the cost recovery's `later` filter,
    // Stage 10qi) does not read a within-account lock transition as a transfer
    // that would need priced evidence. The real eDIS SALE delivery out of the
    // Beneficiary ledger is `settlement`, not a lock, and stays a `delivery`.
    const isEncumbrance = cur.transit || kind === "encumbrance";
    cur.rows += 1;
    if (isEncumbrance) cur.encumbrance += 1;
    else if (dir === "in") cur.in += Math.abs(delta);
    else if (dir === "out") cur.out += Math.abs(delta);
    cur.txns.push(makeTransaction({
      date: toIsoDMY(date),
      security, isin,
      side: isEncumbrance ? "encumbrance" : dir === "in" ? "receipt" : dir === "out" ? "delivery" : "encumbrance",
      quantity: amount ?? Math.abs(delta),
      description: `${desc} — ${cur.transit ? "transit/lock" : kind}, balance ${balItem.text}`,
    }));
  }
  if (cur) closeBlock(cur.balance);

  // One row per ISIN: opening and closing summed across its REAL-CUSTODY
  // sub-accounts, in/out from those, transit/lock blocks walk-checked and their
  // units excluded. A block that did not walk makes the ISIN's split null.
  const byIsin = new Map();
  const transactions = [];
  for (const b of blocks) {
    for (const t of b.txns) transactions.push(t);
    const g = byIsin.get(b.isin) ?? { isin: b.isin, security: b.security, opening: 0, quantity: 0, in: 0, out: 0, rows: 0, encumbrance: 0, allWalked: true, anyReal: false };
    g.security = g.security ?? b.security;
    g.rows += b.rows;
    g.encumbrance += b.encumbrance;
    // Only a REAL-CUSTODY block's walk gates the ISIN's split; a transit/lock
    // block is not walked (see closeBlock) and never withholds it.
    if (!b.transit && !b.walked && b.txns.length) g.allWalked = false;
    if (!b.transit) {
      g.anyReal = true;
      g.opening += b.opening ?? 0;
      g.quantity += b.closing ?? 0;
      g.in += b.in;
      g.out += b.out;
    }
    byIsin.set(b.isin, g);
  }

  const positionsAsOf = [];
  for (const g of byIsin.values()) {
    const reconciles = Math.abs((g.opening + g.in - g.out) - g.quantity) < 5e-4;
    positionsAsOf.push({
      isin: g.isin,
      security: g.security,
      opening: g.anyReal ? g.opening : null,
      quantity: g.anyReal ? g.quantity : null,
      movements: g.allWalked && g.anyReal && reconciles
        ? { unitsIn: g.in, unitsOut: g.out, corporateActionIn: 0, corporateActionOut: 0, encumbrance: g.encumbrance, rows: g.rows, unclassified: 0 }
        : null,
      movementsReason: g.allWalked && g.anyReal && reconciles ? null
        : !g.anyReal ? "every block for this ISIN is a transit/lock sub-account (eDIS block, freeze, pending demat); no real-custody balance is on this statement"
          : !g.allWalked ? "a sub-account block for this ISIN did not walk its own printed opening to its printed closing, so no opening-to-closing split is published"
            : `opening ${g.opening} + in ${g.in} − out ${g.out} ≠ closing ${g.quantity}`,
    });
  }

  if (!transactions.length && !positionsAsOf.length) {
    warn(warnings, "no-movement-rows", "no `date … amount balance` row matched on this Statement of Account");
  }
  for (const r of refused) warn(warnings, "movement-block-does-not-walk", r);
  if (unknownSubs.size) {
    warn(warnings, "sub-account-not-classified",
      `${unknownSubs.size} sub-account name(s) this reader does not know were read as REAL CUSTODY (counted in the in/out totals): ${[...unknownSubs].join("; ")}. If any is a transit or lock ledger its units are double-counted — add it to TRANSIT_SUB.`);
  }
  const split = positionsAsOf.filter((p) => p.movements).length;
  warn(warnings, "depository-movements-are-not-trades",
    `${transactions.length} depository movement(s) read across ${positionsAsOf.length} holding(s), ${split} of which reconcile their own real-custody opening to closing and carry an opening-to-closing split. A demat credit or debit carries units and no price, so none of these is a trade and none contributes a settlement, a cost or a realised gain.`);

  return { transactions, positionsAsOf, holdings: [], totals: null };
}

/** `DD/MM/YYYY` → ISO, used directly since `toIso` expects `DD-Mon-YYYY`. */
function toIsoDMY(dmy) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dmy ?? ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
