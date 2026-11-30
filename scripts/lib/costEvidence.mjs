// ── WHAT ON FILE NAMES A HOLDING THAT STILL SHOWS NO COST (Stage 10qo) ────────
//
//   *"make sure you fix the root cause so this never happens again that even
//    when we have data in workbook or somewhere we are still showing blanks to
//    the customer"* — the family, 30 Nov 2026.
//
// The blanks of 30 Nov had one cause: cost recovery looked for a holding's
// records only where a hand-kept table pointed it — `REVIEW_EQUITIES` and
// `MOPWM_SECURITIES` (an ISIN → name alias each) and the register entries in
// `registerRecords.mjs` — and a holding none of them named was reported as "No
// quantity-matched owner-specific acquisition record in the saved workbooks".
// For ESDS, Yash Highvoltage, EMA and Borosil that sentence was false: the
// register prints every one of their payments, and ICICI's own trade book
// prices every sale since.
//
// This index answers the question those tables cannot: WHICH ROWS, in every
// workbook the book reads, name this holding for its owner? It reads the
// register, the review's Transactions since inception and MOPWM's transaction
// report whole, and matches each row to a holding by OWNER and NAME (or ISIN),
// independent of any alias table. It values nothing and costs nothing: cost
// recovery still publishes only an exact reconciliation. What it does is make a
// gap answerable — every holding left without a cost while rows on file name it
// is listed with those rows, and `npm run check:costs` fails until each one is
// reconciled or reviewed with its reason (`costEvidenceReviewed.mjs`).
import { ownerIdFor } from "../../shared/owners.mjs";
import { readTransactions, REVIEW_WORKBOOK } from "./reviewPrivateRead.mjs";
import { REGISTER } from "./registerRecords.mjs";

/** Words that name no company: legal form, depository furniture, share-class text. */
const STOP = new Set(("the limited ltd pvt private co company corp corporation inc llp eq equity equities share shares new fv rs re "
  + "of and nse bse paid up partly fully each face value sub division after with dvr ord ordinary pref preference class series "
  + "direct regular plan growth option idcw dividend reinvestment payout fund restricted transferability fc").split(" "));
/**
 * An angel vehicle's name in front of the company it holds ("AL TRUST - Tamasha",
 * "LV Angel Fund - Lets Venture (HOOPR)"): the company is the name. Left in,
 * every AL Trust series matched every other — Tamasha's units were matched to
 * Karban Envirotech's register row and not to its own (Stage 10qo).
 */
const VEHICLE = /^\s*(?:AL\s+TRUST|ANGEL\s*LIST|LV\s+ANGEL\s+FUND)\s*[-–]\s*/i;
/**
 * A first word too common to name one company alone — "Indian" is Indian Bank
 * and Indian Energy Exchange, "HDFC" a bank, an AMC and a dozen funds. A holding
 * whose first word is one of these matches only on its first two words.
 */
const COMMON = new Set(("india indian state national city life tata hdfc icici axis kotak aditya birla motilal oswal bharat reliance "
  + "bajaj mahindra sbi nippon uti dsp bandhan mirae franklin sundaram power great first global union central punjab "
  + "bank capital finance financial housing home infra energy green blue new asset securities investment investments").split(" "));

/** The exchanges' own names: furniture after a company's name, the name itself in "BSE Ltd". */
const EXCHANGES = new Set(["nse", "bse"]);

/** The words that name a company, in order, lower-case. */
export function nameTokens(s) {
  const raw = String(s ?? "").replace(VEHICLE, "").toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/)
    .filter((t) => t && !/^\d+$/.test(t) && t.length > 1);
  const words = raw.filter((t) => !STOP.has(t));
  // A name that is nothing but an exchange's is that exchange (BSE Limited, Stage 10qo).
  return words.length ? words : raw.filter((t) => EXCHANGES.has(t)).slice(0, 1);
}

/** Every word and every pair of adjacent words run together ("high voltage" is "highvoltage"). */
const wordSet = (tokens) => new Set([...tokens, ...tokens.slice(1).map((t, i) => tokens[i] + t)]);

/**
 * Does `source` name the company `holding` names? Its first two words both, or —
 * where the first is distinctive (four letters or more, and not `COMMON`) — its
 * first word alone: "ESDS Partners LLC" is the ESDS a register paid for. A name
 * that is ONE word once its legal form is gone ("BSE Limited", "ITC Ltd") is
 * matched by a source that begins with that word: three letters are too few to
 * find anywhere in a name, and too many companies' only word to be skipped —
 * BSE's 40,000 shares were invisible to the first rule (Stage 10qo).
 */
export function namesMatch(holding, source) {
  const h = nameTokens(holding);
  if (!h.length) return false;
  const src = nameTokens(source), s = wordSet(src);
  if (h.length >= 2 && ((s.has(h[0]) && s.has(h[1])) || s.has(h[0] + h[1]))) return true;
  if (h.length === 1 && src[0] === h[0]) return true;
  return s.has(h[0]) && h[0].length >= 4 && !COMMON.has(h[0]);
}

/** Every name a holding goes by: as printed, its key, and its exchange symbol. */
export const holdingNames = (t) => [t.security, t.securityKey?.replace(/-/g, " "), t.symbol].filter(Boolean);

/** The register's holder words ("AJAY", "BHARAT JAISINGHANI FAMILY TRUST 2") as owner ids. */
export function registerOwnerId(under) {
  const u = String(under ?? "").trim();
  if (!u) return null;
  return ownerIdFor(u) ?? ownerIdFor(`${u} Jaisinghani`);
}

/** Every payment row of every register sheet, as an evidence row. */
function registerRows(wb) {
  const out = [];
  for (const s of wb?.sheets ?? []) {
    const h = s.rows.findIndex((r) => r.includes("INVESTMENT NAME"));
    if (h < 0) continue;
    const col = (label) => s.rows[h].indexOf(label);
    const name = col("INVESTMENT NAME"), under = col("INVESTMENT DONE UNDER"), detail = col("VALUATION AT THE TIME OF INVESTMENT"), amount = col("INVESTMENT AMOUNT");
    s.rows.forEach((r, i) => {
      if (i <= h || !String(r[name] ?? "").trim()) return;
      const ownerId = registerOwnerId(r[under]);
      if (!ownerId || !(Number(String(r[amount] ?? "").replace(/,/g, "")) > 0)) return;
      out.push({ source: "register", path: REGISTER, sheet: s.name.trim(), row: i + 1, ownerId, name: String(r[name]).trim(), text: `${r[name]} ${r[detail] ?? ""}` });
    });
  }
  return out;
}

/** The review's dated transactions — a purchase, a sale, a bonus or split, a closing balance. */
function reviewRows(wb) {
  if (!wb) return [];
  return readTransactions(wb).rows.filter((r) => /^(Purchase|Sale|Bonus \/ Split|Closing)$/.test(r.txn ?? "") && r.product)
    .map((r) => ({ source: "review", path: REVIEW_WORKBOOK, sheet: "Transactions since inception", row: r.row,
      ownerId: ownerIdFor(r.investor), name: r.product, text: r.product,
      units: r.txn === "Purchase" ? r.qty : r.txn === "Sale" ? -r.qty : null }))
    .filter((r) => r.ownerId);
}

/** MOPWM's transaction report: every row, under the holder its section names. */
function mopwmRows(report) {
  return (report?.rows ?? []).filter((r) => r.ownerId && r.security)
    .map((r) => ({ source: "mopwm", path: report.path, sheet: r.sheet, row: r.row, ownerId: r.ownerId, name: r.security, text: r.security, fund: r.sheet !== "Direct Equity",
      units: /^(PURCHASE|BUY)$/i.test(r.type) ? r.qty : /^(SELL|SALE)$/i.test(r.type) ? -r.qty : null }));
}

/** One index over every workbook the book reads: build once per book, ask per holding. */
export function costEvidenceIndex({ registerWorkbook, reviewWorkbook, mopwm }) {
  const rows = [...registerRows(registerWorkbook), ...reviewRows(reviewWorkbook), ...mopwmRows(mopwm)];
  const byOwner = new Map();
  for (const r of rows) byOwner.set(r.ownerId, [...(byOwner.get(r.ownerId) ?? []), r]);
  return { byOwner };
}

/**
 * The rows on file that name this holding for its owner, grouped by document
 * and sheet — and the account's own priced trades of it, and any account of the
 * same owner holding the same units with a cost. Empty where nothing on file
 * names it: the "no record" a gap may then honestly say.
 */
export function costEvidenceFor(t, { ownerId, index, holdingTrades = {}, positions = [], accountById = new Map() }) {
  const names = holdingNames(t);
  const fund = /^INF/.test(t.isin ?? "");
  const hits = (index.byOwner.get(ownerId) ?? []).filter((r) => (r.source !== "mopwm" || !!r.fund === fund)
    && ((t.isin && r.text.includes(t.isin)) || names.some((n) => namesMatch(n, r.name))));
  // A ROUND TRIP IS NOT A PURCHASE OF WHAT IS HELD: a security's rows that only
  // buy and sell, and come back to nil, bought none of the units held today
  // (Bharat's Finolex, Universal Cables and Vindhya on MOPWM's report, all sold).
  const net = new Map();
  for (const r of hits) {
    const k = `${r.source}|${r.sheet}|${r.name}`;
    const n = net.get(k) ?? { units: 0, plain: true };
    if (r.units == null || !Number.isFinite(r.units)) n.plain = false; else n.units += r.units;
    net.set(k, n);
  }
  const closed = (r) => { const n = net.get(`${r.source}|${r.sheet}|${r.name}`); return n.plain && Math.abs(n.units) <= 0.0005; };
  const groups = new Map();
  for (const r of hits.filter((x) => !closed(x))) {
    const k = `${r.source}|${r.path}|${r.sheet}`;
    groups.set(k, { source: r.source, path: r.path, sheet: r.sheet, rows: [...(groups.get(k)?.rows ?? []), r.row], names: new Set([...(groups.get(k)?.names ?? []), r.name]) });
  }
  const out = [...groups.values()].map((g) => ({ source: g.source, path: g.path, sheet: g.sheet, rows: g.rows.sort((a, b) => a - b), names: [...g.names].sort() }));
  const trades = holdingTrades[`${t.accountId}|${t.securityKey}`] ?? [];
  if (trades.some((x) => x.side === "buy" || x.side === "sell")) {
    out.push({ source: "trades", path: t.accountId, sheet: "the account's own priced trades", rows: [], names: [`${trades.length} trade(s)`] });
  }
  const twins = positions.filter((p) => p.accountId !== t.accountId && p.isin && p.isin === t.isin && p.costBasis != null
    && Math.abs((p.quantity ?? NaN) - t.quantity) <= 0.0005 && accountById.get(p.accountId)?.ownerId === ownerId);
  for (const p of twins) out.push({ source: "twin", path: p.accountId, sheet: "the same units, costed on another account of the owner", rows: [], names: [p.security] });
  return out.sort((a, b) => `${a.source}|${a.path}|${a.sheet}`.localeCompare(`${b.source}|${b.path}|${b.sheet}`));
}

/** A stable fingerprint of what was found: a reviewed gap goes stale when new rows name it. */
export const evidenceKey = (ev) => ev.map((e) => `${e.source}:${e.sheet}:${e.rows.length ? `${e.rows.length} rows ${e.rows[0]}–${e.rows.at(-1)}` : e.names.join(",")}`).join(" | ");

/** One line per document: what a reader opens to see the rows. */
export const evidenceText = (ev) => ev.map((e) => `${e.path}, ${e.sheet}${e.rows.length ? `, rows ${e.rows.length > 8 ? `${e.rows.slice(0, 8).join(", ")} … (${e.rows.length})` : e.rows.join(", ")}` : ""} [${e.names.join("; ")}]`).join("; ");
