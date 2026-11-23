// MOTILAL OSWAL'S PORTAL TRANSACTION EXPORT — one client's trades, by asset class.
//
// The family's Motilal demat statements (`motilalDemat.mjs`) print HOLDINGS as a
// quantity with no cost (Stage 10cz). This export is the other half: every
// Equity, Bond and Mutual-Fund buy and sell since inception, with its ISIN, date
// and consideration. It is `holdingTrades.mjs`'s tape — the window is the file's
// own printed Period, and where that window accounts for every unit a holding
// shows, the FIFO it feeds dates the units and prices them (Stage 10fm). The
// family asked for exactly this: *"the dates are given in the statements and
// files, and we are not showing it in the dashboard."*
//
// ── WHAT PLACES EACH FILE ───────────────────────────────────────────────────
//
// A Mutual-Fund export prints the demat `Folio No` on every row — the account's
// own CDSL/NSDL Client ID (`1201090012539150`), the join key `motilalDemat.mjs`
// files its holdings under. An Equity or Bond export prints only the client's
// `H`-code (its UCC); `ACCOUNT_BY_HCODE` maps that to the one demat account that
// holds its listed shares, read off the matching `H<n>.pdf` holding statement in
// the same drop (each prints both its `Client ID:` and its `UCC Code:`). A
// Commodity export is NSE gold FUTURES with no ISIN and no holding to attach a
// cost to, so it is read to nothing.
import { makeTransaction } from "../lib/document.mjs";
import { parseNum } from "../lib/parseNum.mjs";
import { isinValid } from "../lib/isin.mjs";
import { MOTILAL_TAPE_KEYS } from "./motilalTapeKeys.mjs";

export const REPORT_TYPE = "transaction-statement";

/**
 * ONE reportType PER ASSET CLASS, so the docKey does not collide. A client's
 * Equity, Bonds, Mutual-Fund and Commodity exports all file under the same demat
 * account with the same end date, so a single reportType would make four files
 * one docKey and the last one written would overwrite the rest (Ajay's 1,205
 * equity trades lost under his 245 demat MF rows). The transactions union across
 * docKeys regardless, so splitting the key keeps every file's trades; equity
 * keeps the canonical `transaction-statement`.
 */
const reportTypeFor = (asset) => /mutual/i.test(asset) ? "transaction-statement-mf"
  : /bond/i.test(asset) ? "transaction-statement-bonds"
  : /commodity/i.test(asset) ? "transaction-statement-commodity"
  : "transaction-statement";

/**
 * H-CODE (the client's UCC) → the demat Client ID that holds its listed shares.
 * Each pair is read off that H-code's own `H<n>.pdf` holding statement in the
 * 18/20-Nov drop, which prints `Client ID:` and `UCC Code:` together. H19189
 * (Bharat) has two demats — 1201090037436848 is redeemed to nil, 1201090012838320
 * carries his holdings — so his equity trades file under the latter.
 */
const ACCOUNT_BY_HCODE = Object.freeze({
  H19119: "1201090012539150",  // Ajay
  H19189: "1201090012838320",  // Bharat (the demat that holds; …037436848 is nil)
  H19191: "1201090012838316",  // Ankita
  H46082: "1201090012838335",  // Aarti
  H46085: "1201090012838335",  // Aarti (her mutual-fund H-code; Folio also names it)
});

/**
 * THE FAMILY'S OWN MOTILAL CDSL DEMAT ACCOUNTS — the Client IDs this book carries.
 *
 * A Mutual-Fund export prints EVERY fund the client transacted, demat-held AND
 * AMC-folio, under one H-code. The demat-held rows carry one of these Client IDs
 * in `Folio No`; the AMC-folio rows carry the AMC's own folio number and are the
 * funds held directly at the AMC, read from the AMC's own statements (Bandhan,
 * Kotak, HDFC, ICICI Prudential, …), never from this tape. So an MF row is read
 * only when its Folio is one of these — the same account the holding statements
 * file under — and every other row is left for the AMC's reader, named in a note.
 */
const KNOWN_DEMAT = new Set([
  "1201090012539150", "1201090012838316", "1201090012838320", "1201090012838335",
  "1201090032387399", "1201090037359311", "1201090037436848",
]);

const num = (v) => { const s = String(v ?? "").trim(); return s === "" ? null : parseNum(s); };

/** Excel serial day → ISO. 25569 = days from 1899-12-30 to the Unix epoch. */
const serialToIso = (v) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;   // ~1954..2119, else not a date serial
  return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
};

const MONTHS = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
/** "20 Jan 2020" → "2020-01-20". */
const wordDateToIso = (s) => {
  const m = /(\d{1,2})\s*([A-Za-z]{3})[A-Za-z]*\s*(\d{4})/.exec(String(s ?? ""));
  if (!m) return null;
  const mm = MONTHS[m[2].toLowerCase()];
  return mm ? `${m[3]}-${mm}-${String(m[1]).padStart(2, "0")}` : null;
};

const BUY = /\b(BUY|PURCHASE|CORPUS\s*IN|ALLOT|CREDIT|SWITCH\s*IN|SIP)\b/i;
const SELL = /\b(SELL|REDE|CORPUS\s*OUT|EXTINGU|DEBIT|SWITCH\s*OUT)\b/i;

export function matches(text) {
  const t = text ?? "";
  return /TRANSACTION\s*--\s*(Bonds|Equity|Commodity|Mutual\s*Funds)/i.test(t) && /Client\s*Equity\s*Code/i.test(t);
}

export function extract({ grid, meta = {} }) {
  const warnings = [];
  const warn = (code, detail) => warnings.push({ code, detail });
  const source = meta.docKey ?? null;
  const rows = (grid?.sheets?.[0]?.rows ?? []).map((r) => (r ?? []).map((c) => (c == null ? "" : c)));
  const cellText = (r) => r.map((c) => String(c)).join(" ");
  const flat = rows.map(cellText).join("\n");

  const asset = (/TRANSACTION\s*--\s*(Bonds|Equity|Commodity|Mutual\s*Funds)/i.exec(flat) ?? [])[1] ?? null;
  if (!asset) return null;
  const assetClass = /mutual/i.test(asset) ? "Mutual Fund" : /bond/i.test(asset) ? "Debt" : "Equity";

  // H-code + period from the preamble.
  const hcode = (/\b(H\d{4,6})\b/i.exec((/Client\s*Equity\s*Code[^\n]*/i.exec(flat) ?? [""])[0]) ?? [])[1]?.toUpperCase() ?? null;
  const periodRow = rows.find((r) => r.some((c) => /Period/i.test(String(c))));
  const periodCell = periodRow ? String(periodRow.find((c) => /\bTo\b/i.test(String(c))) ?? "") : "";
  const printedPeriod = (() => {
    const m = /(.+?)\s+To\s+(.+?)\.?\s*$/i.exec(periodCell);
    const from = m ? wordDateToIso(m[1]) : null, to = m ? wordDateToIso(m[2]) : null;
    return from && to ? { from, to } : null;
  })();

  // COMMODITY: gold futures, no ISIN, no holding — read to nothing (not a gap, a fact).
  if (/commodity/i.test(asset)) {
    warn("commodity-futures-no-holding",
      "this export is NSE commodity FUTURES (gold), which carry no ISIN and attach to no demat holding, so no cost or trade is read from them. The positions are derivative contracts, not units this book holds.");
    return { reportType: reportTypeFor(asset), provider: "Motilal Oswal Financial Services (demat)", accountNo: hcode ? ACCOUNT_BY_HCODE[hcode] ?? null : null, asOf: printedPeriod?.to ?? null, periodFrom: printedPeriod?.from ?? null, periodTo: printedPeriod?.to ?? null, transactions: [], totals: { marketValue: 0 }, warnings };
  }

  // Header row + column positions (by header text, never index).
  const hi = rows.findIndex((r) => r.some((c) => /^Transaction\s*Date$/i.test(String(c).trim())));
  if (hi < 0) return null;
  const H = rows[hi].map((c) => String(c).trim());
  const col = (re) => H.findIndex((c) => re.test(c));
  const ci = {
    date: col(/^Transaction\s*Date$/i),
    name: col(/^(Scheme|Issuer|Scrip|Instrument)\s*Name$/i),
    folio: col(/^Folio\s*No$/i),
    type: col(/^Transaction\s*Type$/i),
    qty: col(/^(Quantity|Units)$/i),
    price: col(/^Transaction\s*Price$/i),
    value: col(/^Transaction\s*Value$/i),
    isin: col(/^ISIN$/i),
  };
  if ([ci.date, ci.type, ci.qty, ci.value, ci.isin].some((x) => x < 0)) {
    warn("header-not-matched", `the ${asset} export's header did not carry all of Transaction Date, Type, Quantity/Units, Transaction Value and ISIN (${H.filter(Boolean).join(" | ")}).`);
    return null;
  }

  // The account: the Folio (MF), else the H-code map.
  const accounts = new Set();
  const transactions = [];
  let dropped = 0, offAccount = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    if (/^total/i.test(String(r[0] ?? "").trim())) continue;
    const isin = String(r[ci.isin] ?? "").trim();
    if (!isinValid(isin)) continue;        // real ISINs only — includes IN9 partly-paid, check-digit verified (lib/isin.mjs)

    const folio = ci.folio >= 0 ? String(r[ci.folio] ?? "").trim() : null;
    // MF export: the Folio IS a depository Client ID — read only the book's own
    // demat accounts; the AMC-folio rows are funds held at the AMC. Equity/Bonds
    // export: no Folio column, so the whole file is the H-code's one demat account.
    const acct = folio
      ? (KNOWN_DEMAT.has(folio) ? folio : null)
      : (hcode ? ACCOUNT_BY_HCODE[hcode] ?? null : null);
    if (!acct) { if (folio) offAccount++; else dropped++; continue; }

    const date = serialToIso(r[ci.date]);
    const t = String(r[ci.type] ?? "");
    const side = BUY.test(t) ? "buy" : SELL.test(t) ? "sell" : null;
    const quantity = num(r[ci.qty]);
    const value = num(r[ci.value]);
    const price = ci.price >= 0 ? num(r[ci.price]) : null;
    if (!date || !side || !(quantity > 0) || !(value > 0)) { dropped++; continue; }
    accounts.add(acct);

    transactions.push(makeTransaction({
      date, settlementDate: null, side,
      security: String(r[ci.name] ?? "").trim() || isin,
      // Join by EXACT ISIN to the key the book already carries, so the tape's
      // abbreviated depository name does not file one ISIN under a second key
      // (SECURITY_SPLIT) — `motilalTapeKeys.mjs`. Undefined → the name's own slug.
      securityKey: MOTILAL_TAPE_KEYS[isin],
      isin, exchange: null, assetClass,
      description: `${t.trim()} — Motilal portal ${asset} tape${hcode ? ` (${hcode})` : ""}`,
      quantity, unitPrice: price ?? value / quantity,
      stt: ci.folio >= 0 ? num(r[col(/^STT$/i)] ?? null) : null,
      source, _accountNo: acct,
    }));
  }

  if (dropped) warn("rows-skipped", `${dropped} row(s) carried no ISIN, date, Buy/Sell type, quantity or value and were not read.`);
  if (offAccount) warn("amc-folio-rows", `${offAccount} mutual-fund row(s) name an AMC folio rather than one of the book's Motilal demat Client IDs — they are funds held directly at the AMC and are read from the AMC's own statement (Bandhan, Kotak, HDFC, ICICI Prudential, …), not from this demat tape.`);
  if (accounts.size === 0) {
    // Every row is an AMC folio (read from the AMC's own statements): this is a
    // Mutual-Fund export whose funds are all held directly at the AMC, none on
    // the demat. It is attributed to the H-code's demat account for provenance
    // (the archive shows the document) and carries NO transactions — nothing on
    // it is this demat's to read. `read-in-full-off-account` keeps it `ok` rather
    // than a read gap: the rows are read and attributed elsewhere, not missed.
    const acct = hcode ? ACCOUNT_BY_HCODE[hcode] ?? null : null;
    warn("read-in-full-off-account", `this ${asset} export holds no row on a Motilal demat account the book carries — every fund on it is held directly at the AMC and read from the AMC's own statement. It is archived for provenance and contributes no transaction here.`);
    // A MEASURED ZERO for this demat's mutual funds: the export was read in full
    // and holds no row on this demat account — every fund on it is held directly
    // at the AMC — so the demat's own mutual-fund position is nil, not absent
    // (`totals.marketValue: 0` clears the publication EMPTY_EXTRACTION check; the
    // account's real holdings come from its other statements and are untouched —
    // build-book reads `totals.totalMarketValue`, not this field).
    return { reportType: reportTypeFor(asset), provider: "Motilal Oswal Financial Services (demat)", accountNo: acct, asOf: printedPeriod?.to ?? null, periodFrom: printedPeriod?.from ?? null, periodTo: printedPeriod?.to ?? null, transactions: [], totals: { marketValue: 0 }, status: "ok", warnings };
  }
  if (accounts.size !== 1) {
    warn("one-document-one-account", `this export's trades name ${accounts.size} demat account(s) (${[...accounts].join(", ")}); a transaction tape is filed under ONE account, so it is held for splitting.`);
    return { reportType: reportTypeFor(asset), provider: "Motilal Oswal Financial Services (demat)", accountNo: null, asOf: printedPeriod?.to ?? null, periodFrom: printedPeriod?.from ?? null, periodTo: printedPeriod?.to ?? null, transactions: [], warnings };
  }
  const accountNo = [...accounts][0];
  return {
    provider: "Motilal Oswal Financial Services (demat)",
    accountNo,
    reportType: reportTypeFor(asset),
    asOf: printedPeriod?.to ?? (transactions.map((t) => t.date).sort().pop() ?? null),
    engagement: "Direct",
    periodFrom: printedPeriod?.from ?? null,
    periodTo: printedPeriod?.to ?? null,
    transactions,
    status: transactions.length ? "ok" : "partial",
    warnings,
  };
}
