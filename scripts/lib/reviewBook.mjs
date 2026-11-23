// THE FAMILY'S CONSOLIDATED REVIEW, AS THE SOURCE FOR PRIVATE-MARKET HOLDINGS.
//
// *"for private market data you can use the MOPWM as the source … it should also
// feed all the mornings CIO and other parts of the dashboard"* — the family,
// Stage 10dh. This reverses "the consolidated review workbook is not a source —
// by decision" for PRIVATE MARKET ONLY. Every listed figure is still the
// statements'.
//
// One function, pure: the review's lines and `shared/reviewHolders.mjs` in, book
// rows out. It REFUSES — throws, naming the line — rather than guess: a holder
// table entry matching no line or two, a split not adding to its line, a line no
// entry covers, a holder whose figures do not tie to the review's own
// Transactions tab, a superseded row that is not in the book exactly once.
// `build-book` splices the result in after the ring-fence and nowhere else.

import { loadReviewPrivate, readReviewPrivate, REVIEW_AS_OF } from "./reviewPrivateRead.mjs";
import { REVIEW_PRIVATE_JOIN, REFUSED, DISPLAY_NAME } from "../../shared/reviewPrivateJoin.mjs";
import {
  PRIVATE_INVESTMENT_HOLDERS, PRIVATE_INVESTMENT_ELSEWHERE, VALUED_HOLDERS, SUPERSEDED,
  FRESHER_STATEMENT, REVIEW_ACCOUNT_PREFIX, NOT_ATTRIBUTED, NOT_ATTRIBUTED_NAME,
} from "../../shared/reviewHolders.mjs";
import { securityKeyOf } from "../../shared/securityKey.mjs";
import { resolveSector, UNCLASSIFIED } from "../../shared/sectors.mjs";
import { fifoReturnPct, fifoLedger } from "../../shared/fifo.mjs";
import { ownerById } from "../../shared/owners.mjs";
import { readRegisterWorkbook, registerRedate, registerReviewFlows } from "./registerRecords.mjs";
import { loadMopwmTransactions } from "./mopwmTransactions.mjs";

// A date is a date, never an Excel serial (Stage 10dg): the review stores a
// single investment date as a serial number, so 45001 is shown as "16 Mar 2023".
// A cell no rule reads is shown as printed, never turned into a date it may not be.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (iso) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const monthText = (ym) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
function datesText(d) {
  if (!d || d.precision === null) return null;
  if (d.precision === "day") return dayText(d.from);
  if (d.precision === "month") return d.from === d.to ? monthText(d.from) : `${monthText(d.from)} – ${monthText(d.to)}`;
  return d.text ?? null;
}
// The line's investment dates as data (Stage 10ey): a day or a month at each
// end, as printed. A cell no rule reads carries none — never a guessed date.
function investedDatesOf(d) {
  if (!d || (d.precision !== "day" && d.precision !== "month")) return null;
  return { from: d.from, to: d.to, text: datesText(d) };
}

export const REVIEW_PROVIDER = "Consolidated review (MOPWM)";
const r2 = (x) => (x === null || x === undefined ? null : Math.round(x * 100) / 100);
const sum = (xs) => xs.reduce((s, x) => s + (x ?? 0), 0);
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
/** A reason opens a sentence of its own in a note, so its first letter is a capital. */
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fail = (msg) => { throw new Error(`reviewBook: ${msg}`); };

const displayName = (product) => DISPLAY_NAME.find((d) => d.line.test(product))?.name ?? product;
const ownerName = (id) => (id === NOT_ATTRIBUTED ? NOT_ATTRIBUTED_NAME : ownerById(id)?.displayName ?? fail(`no owner ${id}`));

/** The review's Transactions tab names a holder in words; this is the one map. */
const INVESTOR = {
  "Ajay Jaisinghani": "ajay-jaisinghani",
  "Bharat Jaisinghani": "bharat-jaisinghani",
  "Ankita Jaisinghani": "ankita-jaisinghani",
  "Bharat Jaisinghani Family Trust II": "bharat-jaisinghani-family-trust-2",
  "Bharat Jaisinghani Family Trust III": "bharat-jaisinghani-family-trust-3",
};

/**
 * WHAT A VALUED LINE'S OWN DATED ROWS MEASURE (Stage 10fz) — its income, and its
 * cost first-in, first-out. Pure: one holder's dated rows (`flowsOf(...).dated`)
 * and the date the line is valued on, in; `{ fifo, income, why }` out.
 *
 * INCOME. The review's Transactions tab dates every payout a fund made ("Div"
 * rows), and `BOOK_REVIEW_FLOWS` already carried them; the line itself carried
 * none, so FIFO's one return read 46.96% on 360 ONE Special Opportunities
 * Series 8 where its own rows hold ₹18,99,476 of income besides the gain. Each
 * payout is counted ONCE, from this one source: the same 18 May 2026 ₹7,15,619
 * is also on 360 ONE Alternates' distribution notices (folios 1000632/1000633,
 * which carry no position) and among 360 ONE Private Wealth's unkeyed
 * corporate-action rows, and neither reaches a position. Only payouts dated on
 * or before the valuation count — a later one is inside the value — and the
 * window opens on the holder's first dated row, where the review's record of
 * the holding starts (`Position.dividendFrom`).
 *
 * COST. The review's `cost` is purchases less sale PROCEEDS, which books a
 * sale's gain as a reduction of cost: 360 ONE's 5,751.296 units sold on 30 Apr
 * 2024 for ₹78,320 cost ₹57,512.96 first-in, first-out, so the line read a cost
 * of ₹99,21,180.02 and no realised gain. Where every purchase and sale row
 * prints its units, they run through the one lot engine and the line carries
 * FIFO's cost held, realised gain and cost of units sold. A row without units,
 * a row after the valuation, or a sale the purchases cannot cover leaves the
 * review's own figure standing (`fifo: null`, `why` says which). A line nothing
 * was sold from is left alone: FIFO's cost is then the purchases, which is the
 * review's figure already.
 */
export function measuredFromRows(dated, valuedOn) {
  const paid = dated.filter((x) => x.kind === "income" && x.date <= valuedOn);
  const lateIncome = dated.filter((x) => x.kind === "income" && x.date > valuedOn).length;
  const income = paid.length ? { amount: r2(sum(paid.map((x) => x.amount))), from: dated[0].date } : null;
  const unitRows = dated.filter((x) => x.kind !== "income");
  if (!unitRows.some((x) => x.kind === "sale")) return { fifo: null, income, lateIncome, why: null };
  if (!unitRows.every((x) => typeof x.units === "number" && x.units > 0 && x.date <= valuedOn)) {
    return { fifo: null, income, lateIncome, why: `a purchase or sale row prints no units, or is dated after the ${valuedOn} valuation` };
  }
  const led = fifoLedger(unitRows.map((x) => ({ date: x.date, kind: x.kind === "purchase" ? "buy" : "sell", units: x.units, amount: x.amount })));
  if (led.shortfalls.length) return { fifo: null, income, lateIncome, why: "a sale takes units no dated purchase holds" };
  return { fifo: { costHeld: r2(led.costHeld), realised: r2(led.realisedGain), costSold: r2(led.costSold) }, income, lateIncome, why: null };
}

export function reviewBookLayer({ root = ".", positions, unvalued, reviewWorkbook, registerWorkbook }) {
  let registerWb = null, mopwm = null;
  const register = () => registerWb ??= registerWorkbook ?? readRegisterWorkbook(root);
  const mopwmReport = () => mopwm ??= loadMopwmTransactions(root);
  const listedNames = REVIEW_PRIVATE_JOIN.filter((j) => j.listed).map((j) => j.listed);
  const r = reviewWorkbook ? readReviewPrivate(reviewWorkbook, { listedNames }) : loadReviewPrivate(root, { listedNames });
  const notes = [];

  // ── 1. Which statement rows the review replaces ────────────────────────────
  // A window is named by its key, or by the ISIN its own tape prints — the second
  // for a window whose key is the depository's own spelling (`build-book` resolves
  // it, and refuses unless exactly one window on that account carries the ISIN).
  const removePositions = new Set(), removeUnvalued = new Set(), removeWindows = [];
  const isinOf = new Map();
  const superseded = [];
  const reviewLineFor = (key) => {
    const extra = { "bavf-series-20-class-c6": "Blue Ashva Varenya Account", "efpl-pref-18042043": "Everest Fleet Private Ltd" };
    if (extra[key]) return extra[key];
    if (/^zepto/.test(key)) return "Zepto";
    const j = REVIEW_PRIVATE_JOIN.find((x) => x.keys.includes(key));
    const holder = [...PRIVATE_INVESTMENT_HOLDERS, ...VALUED_HOLDERS].find((h) => h.key === key);
    const pattern = j?.line ?? holder?.line;
    if (!pattern) fail(`superseded key ${key} names no review line`);
    const line = [...r.privateInvestments.lines, ...r.peFunds.lines, ...r.unlisted.lines].find((l) => pattern.test(l.product));
    return displayName(line?.product ?? fail(`superseded key ${key}: its pattern ${pattern} matches no review line`));
  };
  for (const s of SUPERSEDED) {
    const id = `${s.accountId}|${s.securityKey}`;
    const reviewLine = reviewLineFor(s.line ?? s.securityKey);
    const base = { accountId: s.accountId, securityKey: s.securityKey ?? null, kind: s.kind, reviewLine };
    if (s.kind === "window") {
      const entry = { ...base, security: null, quantity: null, marketValue: null };
      removeWindows.push({ accountId: s.accountId, securityKey: s.securityKey ?? null, isin: s.isin ?? null, entry });
      superseded.push(entry);
      continue;
    }
    // A superseded holding is removed from WHEREVER it actually sits, not from
    // the pool its entry names. A row the review supersedes as `unvalued` may now
    // carry a MARK of its own — the 31 Oct Motilal CDSL statements value what the
    // 31 Jul ones left as units (Stage 10qc) — so it is found among `positions`
    // instead of `unvalued`. The review is still its source (a depository's mark
    // on a private pref at its face value, or Motilal's own mark on the unlisted
    // NSE, is not the review's independent valuation), so it is removed there and
    // the review's figure stands. Still exactly once across both pools, or fail.
    const inPositions = positions.filter((p) => p.accountId === s.accountId && p.securityKey === s.securityKey);
    const inUnvalued = unvalued.filter((p) => p.accountId === s.accountId && p.securityKey === s.securityKey);
    const hits = [...inPositions, ...inUnvalued];
    if (hits.length !== 1) fail(`superseded ${s.kind} ${id} is in the book ${hits.length} times, not once`);
    const h = hits[0];
    const foundInPositions = inPositions.length === 1;
    if (h.isin && !isinOf.has(h.securityKey)) isinOf.set(h.securityKey, h.isin);
    (foundInPositions ? removePositions : removeUnvalued).add(id);
    superseded.push({ ...base, security: h.security, quantity: h.quantity ?? null, marketValue: foundInPositions ? r2(h.marketValue) : null });
  }

  // ── 1b. The joins the family's documents refuse ─────────────────────────────
  // `REFUSED` names near misses a reader might join by eye — a different company,
  // or a different instrument of the same one. With the review now the book's
  // source, joining one would put the review's line on a statement row that is
  // not the same holding, and take that row out of the book as superseded. So a
  // refused pair may appear in no holder entry and no superseded entry, and a
  // refusal whose line the review no longer prints once is stale and refuses too.
  const reviewLines = [...r.privateInvestments.lines, ...r.peFunds.lines, ...r.unlisted.lines, ...r.credit.lines];
  for (const x of REFUSED) {
    const hits = reviewLines.filter((l) => x.line.test(l.product));
    if (hits.length !== 1) fail(`refused join ${x.line} matches ${hits.length} review lines, not one`);
    const product = hits[0].product;
    const joined = [...PRIVATE_INVESTMENT_HOLDERS, ...VALUED_HOLDERS].find((h) => h.key === x.key && h.line.test(product));
    if (joined) fail(`${displayName(product)}: the holder table joins it to ${x.key}, a join REFUSED names — ${x.why}`);
    const dropped = superseded.find((e) => e.securityKey === x.key && e.reviewLine === displayName(product));
    if (dropped) fail(`${displayName(product)}: ${x.key} on ${dropped.accountId} is superseded by it, a join REFUSED names — ${x.why}`);
  }

  // ── 2. The Transactions tab, per holder ────────────────────────────────────
  const tsi = r.transactions.rows;
  const flowsOf = (product, ownerId) => {
    const rows = tsi.filter((t) => t.product === product && INVESTOR[t.investor] === ownerId);
    const unknown = tsi.filter((t) => t.product === product && !INVESTOR[t.investor]);
    if (unknown.length) fail(`${product}: a Transactions row names a holder this table does not map (${unknown[0].investor})`);
    const closing = rows.filter((t) => t.txn === "Closing");
    const closingDate = closing.length ? closing.map((t) => t.date).sort().at(-1) : null;
    // THE DATED ROWS, AS THE REVIEW PRINTS THEM (Stage 10dh): every purchase,
    // sale and income payout, each on its own date, which is what a fund's
    // money-weighted return is struck on. A row type no rule here reads, a row
    // with no date or no amount, a sign the wrong way round, or a row dated
    // after the line's own closing REFUSES the build — a return over rows this
    // reader guessed at is a figure nobody could check.
    const dated = rows.filter((t) => t.txn !== "Closing").map((t) => {
      const kind = t.txn === "Purchase" ? "purchase" : t.txn === "Sale" ? "sale" : /^div/i.test(t.txn) ? "income"
        : fail(`${product}: ${ownerId}'s Transactions row ${t.row} is a "${t.txn}", which no rule here reads`);
      if (!t.date) fail(`${product}: Transactions row ${t.row} carries no date`);
      if (!Number.isFinite(t.value) || t.value === 0) fail(`${product}: Transactions row ${t.row} carries no amount`);
      if (kind === "purchase" ? t.value > 0 : t.value < 0) fail(`${product}: Transactions row ${t.row}, a ${t.txn}, has the wrong sign (${t.value})`);
      if (closingDate && t.date > closingDate) fail(`${product}: Transactions row ${t.row} is dated ${t.date}, after the line's own closing of ${closingDate}`);
      const units = kind === "income" || t.qty === null || t.qty === undefined ? null : Math.round(Number(t.qty) * 1000) / 1000;
      const rate = kind === "income" || t.rate === null || t.rate === undefined ? null : Number(t.rate);
      return { date: t.date, kind, amount: r2(Math.abs(t.value)), units, rate, reviewRow: t.row };
    }).sort((a, b) => a.date.localeCompare(b.date) || a.reviewRow - b.reviewRow);
    return {
      rows: rows.length,
      cost: r2(-sum(rows.filter((t) => t.txn === "Purchase" || t.txn === "Sale").map((t) => t.value))),
      paidIn: r2(-sum(rows.filter((t) => t.txn === "Purchase").map((t) => t.value))),
      closing: closing.length ? r2(sum(closing.map((t) => t.value))) : null,
      closingDate,
      dated,
    };
  };

  // ── 3. Rows ────────────────────────────────────────────────────────────────
  const out = [];
  /** The review's dated rows behind each valued line, per holder (BOOK_REVIEW_FLOWS). */
  const flows = [];
  const owners = new Set();
  const rowOwner = new Map();
  const fresherOf = (key, owner) => FRESHER_STATEMENT.filter((f) => f.key === key && f.owner === owner).map((f) => f.text);
  // A KEY IS ITS NAME'S, OR A STATEMENT ROW'S (CLAUDE.md §1). A key typed by hand
  // that is neither joins nothing: the review-gap reconciler, the search and every
  // page that finds a holding by its name miss it — which is how the K M Global
  // credit line stood on the gap list while the book carried it (Stage 10dh).
  const statementKeys = new Set([...positions, ...unvalued].map((p) => p.securityKey));
  // THE REVIEW'S OWN CLASSIFICATION OF EACH LINE (Stage 10dh). Its head tab
  // files the PE funds and the Private Equity block under Alternate, unlisted
  // shares under Equity and the K M Global loan under Debt; the basket is the
  // code each line carries — EG for the private book, SG for NSE's unlisted
  // shares, EG for Zepto's, TT for the credit line. Read by the family's two
  // axes (`familyTaxonomy.ts`) for a line their hand-checked map does not name.
  const REVIEW_TAXONOMY = {
    peFunds: { assetClass: "Alternate", basket: "Entrepreneurial Growth" },
    privateInvestments: { assetClass: "Alternate", basket: "Entrepreneurial Growth" },
    credit: { assetClass: "Debt", basket: "Thematic & Tactical" },
  };
  const UNLISTED_BASKET = { "national-stock-exchange-of-india": "Stable Growth", zepto: "Entrepreneurial Growth" };
  const taxonomyOf = (tab, key) => tab === "unlisted"
    ? { assetClass: "Equity", basket: UNLISTED_BASKET[key] ?? fail(`unlisted line ${key} carries no basket code here`) }
    : REVIEW_TAXONOMY[tab] ?? fail(`no review classification for tab ${tab}`);
  // WHICH CELL OF THE WORKBOOK A ROW CAME FROM (Stage 10dh), as data rather than
  // prose: the sheet, the block on it and the Excel row. The reconciler joins the
  // review's own lines to the book's on it, and the Investorwise tie below reads
  // it — a structural claim must not depend on the wording of `reviewNote`.
  const SHEET = { privateInvestments: ["Private Investments", "Private Investments"], peFunds: ["Alternate", "PE Funds"], unlisted: ["Equity", "Direct Equity - Unlisted"], credit: ["Debt", "Debt"] };
  const sourceOf = (tab, row) => {
    const [sheet, block] = SHEET[tab] ?? fail(`no workbook sheet for tab ${tab}`);
    if (!Number.isInteger(row)) fail(`${tab}: a review row carries no Excel row number`);
    return { sheet, block, row };
  };
  // A row's name against the review's own text for its line, for the two name
  // gates in section 5 — the override is a decision about the SCREEN and the
  // review's own words stay in the archive and in the report (Stage 10dh).
  // `overrides` is the at-cost lines alone: there a name DEFAULTS to the review's
  // text, so an entry's own `name` is an exception that has to earn its place. On
  // the valued tabs the entry always names the fund (the review clips `India SME`),
  // so there is nothing there for a staleness gate to measure.
  const reviewText = new Map(), overrides = new Set();
  const sectorOfListed = (listed, security) => {
    if (!listed?.providerSector) return UNCLASSIFIED;
    const r = resolveSector(listed.providerSector).sector;
    if (r === UNCLASSIFIED) fail(`${security}: listed sector label ${listed.providerSector} resolves to no GICS sector`);
    return r;
  };
  // `fifo` and `income` are what the review's own dated rows measure for a valued
  // line (`measuredFromRows`, Stage 10fz); absent, the line carries the review's
  // figures exactly as before.
  const push = ({ key, security, owner, account, assetClass, qty, cost, value, atCost, asOf, note, tab, row, listed, dates, fifo = null, income = null }) => {
    if (key !== securityKeyOf(security) && !statementKeys.has(key)) {
      fail(`${security}: key ${key} is neither its name's own (${securityKeyOf(security)}) nor a statement row's`);
    }
    const accountId = account ?? `${REVIEW_ACCOUNT_PREFIX}${owner}`;
    if (!account) owners.add(owner);
    const fresher = fresherOf(key, owner);
    rowOwner.set(out.length, owner);
    out.push({
      securityKey: key, security, symbol: null, isin: isinOf.get(key) ?? undefined, accountId, memberId: null,
      sector: sectorOfListed(listed, security), providerSector: listed?.providerSector ?? null, assetClass, marketSide: listed ? "listed" : "private",
      quantity: qty ?? null,
      // What one unit cost, wherever the review records units — held at cost or not:
      // a price paid is a cost, not a valuation (Stage 10dh).
      avgCost: !qty ? null : r2((fifo ? fifo.costHeld : cost) / qty),
      currentPrice: null, costBasis: r2(fifo ? fifo.costHeld : cost), costBasisSource: "review",
      // The review's own figure — purchases less sale proceeds — kept beside a
      // FIFO cost as the CHECK it is (rule 4), never as the source.
      printedCostBasis: fifo ? r2(cost) : undefined,
      marketValue: r2(atCost ? cost : value),
      unrealizedPnL: atCost ? null : r2(value - (fifo ? fifo.costHeld : cost)),
      realizedPnL: fifo ? fifo.realised : null, costOfUnitsSold: fifo ? fifo.costSold : null, realizedLotsAfter: undefined,
      returnPct: atCost ? null : r2(fifoReturnPct(value, fifo ? fifo.costHeld : cost, fifo?.realised ?? null, fifo?.costSold ?? null, income?.amount ?? null)),
      stCostBasis: null, ltCostBasis: null, daysToLT: null, heldSince: null,
      priceAsOf: asOf ?? REVIEW_AS_OF, accruedIncome: null, dividendReceived: income ? income.amount : null,
      ...(income ? { dividendFrom: income.from } : {}),
      positionIrrPct: null,
      dedupeGroup: undefined, alsoReportedUnder: undefined,
      review: true, valuedAtCost: atCost ? true : undefined, reviewTaxonomy: taxonomyOf(tab, key), reviewSource: sourceOf(tab, row),
      investedDates: investedDatesOf(dates),
      reviewNote: `${note}${listed ? ` Now a listed company: ${listed.why} (confirmed ${listed.since}).` : ""}${fresher.length ? ` A statement says otherwise: ${fresher.join("; ")}.` : ""}`,
    });
  };

  // Private Investments: every one of its 87 lines is held, named elsewhere, or written off.
  const pi = r.privateInvestments;
  if (pi.lines.length !== 87) fail(`Private Investments carries ${pi.lines.length} lines, not 87`);
  if (!near(sum(pi.lines.map((l) => l.cost)), pi.total.cost)) fail("Private Investments' lines do not add to its own Total");
  const covered = new Map();
  const claim = (entry, where) => {
    const hits = pi.lines.filter((l) => entry.line.test(l.product));
    if (hits.length !== 1) fail(`${where} ${entry.line} matches ${hits.length} Private Investments lines, not one`);
    if (covered.has(hits[0].row)) fail(`Private Investments row ${hits[0].row} is covered twice`);
    covered.set(hits[0].row, where);
    return hits[0];
  };
  const writtenOff = [];
  // Σ (ledger total − review line cost) for Private-Investments lines the LLP's own
  // capital ledgers complete (Stage 10px) — the book attributes this much more than
  // the review's member summary shows, so the Investorwise tie below adds it back.
  let ledgerOverride = 0;
  for (const l of pi.lines) {
    if (!/written off/i.test(l.remark ?? "")) continue;
    if (l.cost || l.value) fail(`written-off row ${l.row} carries a figure`);
    covered.set(l.row, "written off");
    writtenOff.push({ security: displayName(l.product), reviewRow: l.row, remark: l.remark, dates: datesText(l.dates) });
  }
  for (const e of PRIVATE_INVESTMENT_ELSEWHERE) { claim(e, "elsewhere"); }
  for (const e of PRIVATE_INVESTMENT_HOLDERS) {
    const l = claim(e, "held");
    const name = e.name ?? displayName(l.product);
    reviewText.set(name, displayName(l.product));
    if (e.name) overrides.add(name);
    const key = e.key ?? securityKeyOf(name);
    const bare = e.split.filter((s) => s.cost === undefined);
    if (bare.length > 1) fail(`${name}: more than one part takes the remainder`);
    const fixed = sum(e.split.map((s) => s.cost));
    // A line the LLP's own partner capital ledgers COMPLETE carries the ledger
    // total in place of the review's own figure, which undercounts it by a
    // funding round (Stage 10px): the split then adds to the ledger total, not
    // the workbook line, and a note records the review figure it supersedes.
    const lineCost = e.ledgerTotal ?? l.cost;
    const parts = e.split.map((s) => ({ ...s, cost: s.cost ?? lineCost - fixed }));
    if (!near(sum(parts.map((s) => s.cost)), lineCost)) fail(`${name}: the split adds to ${sum(parts.map((s) => s.cost))}, not the ${e.ledgerTotal ? "ledgers'" : "line's"} ${lineCost}`);
    if (e.ledgerTotal) { ledgerOverride += e.ledgerTotal - l.cost; notes.push(`review: ${name} — Private Investments row ${l.row} records ₹${l.cost.toLocaleString("en-IN")} (one funding round); the LLP's own capital ledgers record ₹${e.ledgerTotal.toLocaleString("en-IN")} paid in full, which the book carries.`); }
    for (const s of parts) {
      const where = e.ledgerTotal
        ? `Held at cost per the LLP's own partner capital ledgers as on 31 Oct 2026${parts.length > 1 ? ` — ${ownerName(s.owner)}'s ₹${s.cost.toLocaleString("en-IN")}` : ""}`
        : `Held at cost on the family's consolidated review (MOPWM, 30 Jun 2026), Private Investments row ${l.row}${parts.length > 1 ? ` — ${ownerName(s.owner)}'s ₹${s.cost.toLocaleString("en-IN")} of the line` : ""}`;
      push({ key, security: name, owner: s.owner, assetClass: e.assetClass, qty: null, cost: s.cost, atCost: true, tab: "privateInvestments", row: l.row, dates: l.dates,
        note: `${where}. ${cap(e.why)}.` });
    }
  }
  for (const l of pi.lines) if (!covered.has(l.row)) fail(`Private Investments row ${l.row} (${displayName(l.product)}) is covered by no entry`);

  // PE funds, unlisted shares and the credit line: valued where the review values them.
  const TAB = { peFunds: [r.peFunds, "PE Funds"], unlisted: [r.unlisted, "Direct Equity - Unlisted"], credit: [r.credit, "Debt"] };
  const byTab = {};
  for (const e of VALUED_HOLDERS) {
    const [block, tabName] = TAB[e.tab] ?? fail(`unknown tab ${e.tab}`);
    const hits = block.lines.filter((l) => e.line.test(l.product));
    if (hits.length !== 1) fail(`${e.line} matches ${hits.length} ${tabName} lines, not one`);
    const l = hits[0];
    reviewText.set(e.name, displayName(l.product));
    (byTab[e.tab] ??= new Set()).add(l.row);
    const parts = e.split;
    if (!e.atCost && !near(sum(parts.map((s) => s.value)), l.value)) fail(`${e.name}: the parts' value ${sum(parts.map((s) => s.value))} is not the line's ${l.value}`);
    if (l.cost > 1 && !near(sum(parts.map((s) => s.cost)), l.cost)) fail(`${e.name}: the parts' cost is not the line's ${l.cost}`);
    if (e.atCost && !near(sum(parts.map((s) => s.cost)), l.value)) fail(`${e.name}: held at cost, but the parts' cost is not the line's value ${l.value}`);
    const qtyPrinted = Number(String(l.qty ?? "").replace(/,/g, ""));
    if (qtyPrinted && parts.every((s) => s.qty !== undefined) && !near(sum(parts.map((s) => s.qty)), qtyPrinted, 0.01)
      && !/India SME/.test(e.name)) fail(`${e.name}: the parts' units are not the line's ${qtyPrinted}`);
    for (const s of parts) {
      if (s.owner === NOT_ATTRIBUTED) fail(`${e.name}: a valued line must name its holder`);
      const f = flowsOf(l.product, s.owner);
      /**
       * A LINE THE REVIEW DATES ONLY BY MONTHS, DATED BY THE FAMILY'S REGISTER
       * (Stage 10mv): its payments, held to the units the line holds and to the
       * cost the split gives this holder (`registerReviewFlows`).
       */
      const reg = f.rows ? null : registerReviewFlows(register(), { key: e.key, owner: s.owner, quantity: s.qty, mopwm: mopwmReport() });
      if (reg?.reason) fail(`${e.name}: ${ownerName(s.owner)}'s register record does not tie — ${reg.reason}`);
      if (reg && !near(reg.paid, s.cost)) fail(`${e.name}: ${ownerName(s.owner)}'s cost ${s.cost} is not the ${reg.paid} the register dates`);
      if (reg) { f.dated = reg.flows; notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s line is ${reg.note}`); }
      // …AND WHERE THE TWO RECORDS DATE ONE PAYMENT DIFFERENTLY, THE REGISTER'S
      // DAY (Stage 10ne, the family's decision): the amount and units stay the review's.
      const redate = registerRedate(register(), { key: e.key, owner: s.owner, flows: f.dated });
      if (redate) { f.dated = redate.flows; notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s ${redate.note}`); }
      if (f.rows) {
        if (!e.atCost && f.closing !== null && !near(f.closing, s.value)) fail(`${e.name}: ${s.owner}'s value ${s.value} is not the Transactions closing ${f.closing}`);
        const tieTo = l.cost > 1 ? f.cost : f.paidIn;
        if (!near(tieTo, s.cost)) fail(`${e.name}: ${s.owner}'s cost ${s.cost} is not the Transactions figure ${tieTo}`);
      } else if (!/National Stock Exchange/.test(e.name) && !s.account) {
        fail(`${e.name}: no Transactions row for ${s.owner}`);
      }
      const accountId = s.account ?? `${REVIEW_ACCOUNT_PREFIX}${s.owner}`;
      for (const x of f.dated) flows.push({ accountId, securityKey: e.key, security: e.name, ...x });
      // THE UNITS THE DATED ROWS WALK TO, where every one of them prints units:
      // a line whose closing holds a different count is NAMED, never reconciled
      // by a unit nobody dated (360 ONE's 3,769.026, Stage 10dh).
      const unitRows = f.dated.filter((x) => x.kind !== "income");
      if (s.qty && unitRows.length && unitRows.every((x) => x.units !== null)) {
        const walked = sum(unitRows.map((x) => (x.kind === "purchase" ? x.units : -x.units)));
        if (!near(walked, s.qty, 0.01)) {
          notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s Transactions rows walk to ${walked.toLocaleString("en-IN", { maximumFractionDigits: 3 })} units; the closing holds ${s.qty.toLocaleString("en-IN", { maximumFractionDigits: 3 })}, so ${(walked - s.qty).toLocaleString("en-IN", { maximumFractionDigits: 3 })} units are on no dated row`);
        }
      }
      const valuedOn = e.atCost ? REVIEW_AS_OF : f.closingDate ?? REVIEW_AS_OF;
      const measured = e.atCost ? { fifo: null, income: null } : measuredFromRows(f.dated, valuedOn);
      if (measured.lateIncome) notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s ${measured.lateIncome} income row(s) dated after the ${valuedOn} valuation are inside the value and are not counted as income`);
      if (measured.why) notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s cost stays the review's purchases less sale proceeds: ${measured.why}, so FIFO cannot run`);
      if (measured.fifo) {
        const inr = (x) => `₹${x.toLocaleString("en-IN")}`;
        notes.push(`review: ${e.name} — ${ownerName(s.owner)}'s cost is FIFO over the review's dated rows: ${inr(measured.fifo.costHeld)} held, `
          + `${inr(measured.fifo.costSold)} of cost sold for a realised ${inr(measured.fifo.realised)}; the review's purchases less sale proceeds `
          + `(${inr(r2(s.cost))}) is kept as the check`);
      }
      // Invested on reads the day the money went in; for a redated holder, the register's.
      const holderDates = redate && !f.dated.some((x) => x.kind === "purchase" && !x.register)
        ? { precision: "day", from: redate.date, to: redate.date, text: null } : l.dates;
      push({ key: e.key, security: e.name, owner: s.owner, account: s.account, assetClass: e.assetClass, qty: s.qty, tab: e.tab, row: l.row, listed: e.listed, dates: holderDates,
        cost: s.cost, value: s.value, atCost: !!e.atCost, asOf: valuedOn, fifo: measured.fifo, income: measured.income,
        note: `${e.atCost ? "Held at cost" : `Valued at ₹${s.value.toLocaleString("en-IN")}`} on the family's consolidated review (MOPWM, 30 Jun 2026), ${tabName} row ${l.row}${f.closingDate && !e.atCost ? `, its closing of ${dayText(f.closingDate)}` : ""}. ${cap(e.why)}.` });
    }
  }
  for (const [tab, [block, tabName]] of Object.entries(TAB)) {
    for (const l of block.lines) if (!byTab[tab]?.has(l.row)) fail(`${tabName} row ${l.row} (${l.product}) is covered by no entry`);
  }

  // ── 4. Every member ties to the review's own Investorwise summary ──────────
  // PE funds and unlisted shares tie member by member. Private Investments ties
  // as a whole: what no member is shown holding is exactly the not-attributed
  // rows, plus the two lines counted elsewhere (ESDS, and the K M Global loan).
  const tabOf = (p) => ({ "PE Funds": "peFunds", "Direct Equity - Unlisted": "unlisted", "Private Investments": "peAtCost" })[p.reviewSource.block] ?? null;
  const ownerOfRow = (p) => rowOwner.get(out.indexOf(p));
  const held = { peFunds: new Map(), unlisted: new Map(), peAtCost: new Map() };
  for (const p of out) { const t = tabOf(p); if (t) held[t].set(ownerOfRow(p), (held[t].get(ownerOfRow(p)) ?? 0) + p.marketValue); }
  for (const t of ["peFunds", "unlisted"]) {
    for (const [member, v] of Object.entries(r.members[t].byMember)) {
      const ownerId = INVESTOR[member];
      if (!ownerId) { if (v) fail(`Investorwise ${t}: ${member} holds ₹${v}, and no row here is theirs`); continue; }
      if (!near(held[t].get(ownerId) ?? 0, v)) fail(`Investorwise ${t}: ${member} ₹${v} against ₹${held[t].get(ownerId) ?? 0} here`);
    }
  }
  const elsewhereCost = sum(PRIVATE_INVESTMENT_ELSEWHERE.map((e) => pi.lines.find((l) => e.line.test(l.product)).cost));
  const gap = sum(Object.entries(r.members.peAtCost.byMember).map(([m, v]) => v - (held.peAtCost.get(INVESTOR[m]) ?? 0)));
  if (!near(gap + ledgerOverride, (held.peAtCost.get(NOT_ATTRIBUTED) ?? 0) + elsewhereCost, 2)) fail(`Investorwise Private Equity: members leave ₹${gap} (+₹${ledgerOverride} the ledgers complete), not the not-attributed rows and the lines counted elsewhere`);

  // ── 5. Keys unique per (account, security), and the name a reader reads ────
  const seen = new Set();
  for (const p of out) {
    const id = `${p.accountId}|${p.securityKey}`;
    if (seen.has(id)) fail(`two rows for ${id}`);
    seen.add(id);
    if (/Polycab|AVENDUS/i.test(JSON.stringify(p))) fail(`${p.security} carries a name this dashboard keeps off every page`);
  }

  // A NAME MUST NOT READ AS ANOTHER HOLDING, AND MUST NOT BE AN INSTRUMENT'S.
  // Both are struck on the BOOK the review layer leaves behind: every key a
  // statement still carries, plus the review's own.
  const bookKeys = new Set(out.map((p) => p.securityKey));
  for (const p of positions) if (!removePositions.has(`${p.accountId}|${p.securityKey}`)) bookKeys.add(p.securityKey);
  for (const u of unvalued) if (!removeUnvalued.has(`${u.accountId}|${u.securityKey}`)) bookKeys.add(u.securityKey);
  const collidesWith = (name, own) => { const k = securityKeyOf(name); return k !== own && bookKeys.has(k) ? k : null; };
  const namedByInstrument = (x) => /\d%|\(\d{1,2}\/\d{1,2}\/\d{2,4}\)|\bMAT\s*\d{6}|[*#^$@~]\s*$/.test(x);
  for (const p of out) {
    const own = reviewText.get(p.security) ?? fail(`${p.security}: no review text recorded for it`);
    // The review's own name would read as another holding in the book, so the
    // row takes the instrument its key names (Stage 10ak: a warrant is not the
    // equity). An override whose review text collides with nothing is stale.
    const was = collidesWith(own, p.securityKey);
    const now = collidesWith(p.security, p.securityKey);
    if (now) fail(`${p.security} normalises to ${now}, another holding in this book — name it by the instrument its key names`);
    if (overrides.has(p.security) && !was) fail(`${p.security}: the review's own \`${own}\` collides with nothing, so the override says nothing`);
    if (namedByInstrument(p.security)) fail(`${p.security} is named by an instrument — a coupon, a maturity or a filer's mark — not by its issuer`);
  }
  notes.push(`review: ${out.length} private-market rows from the consolidated review (MOPWM, 30 Jun 2026) — ${superseded.length} statement rows superseded, ${writtenOff.length} written-off lines named`);

  const accounts = [...owners].sort().map((ownerId) => ({
    accountId: `${REVIEW_ACCOUNT_PREFIX}${ownerId}`, provider: REVIEW_PROVIDER, accountNo: "MOPWM", ownerId, owner: ownerName(ownerId),
    strategy: null, engagement: "Direct",
    providerEngagement: "Private investments as the family's consolidated review records them (MOPWM, 30 June 2026)",
    members: [], asOf: REVIEW_AS_OF, inceptionDate: null, capitalRecordTo: null, custodian: REVIEW_PROVIDER, noPositionsReason: null,
    // A holder bucket, not a custodian account: its lines are separate
    // investments, so a dated record over it is struck per line (Stage 10dh).
    reviewHolder: true,
  }));
  flows.sort((a, b) => a.accountId.localeCompare(b.accountId) || a.securityKey.localeCompare(b.securityKey) || a.date.localeCompare(b.date) || a.reviewRow - b.reviewRow);
  notes.push(`review: ${flows.length} dated rows (purchases, sales, income) behind ${new Set(flows.map((x) => `${x.accountId}|${x.securityKey}`)).size} valued holdings`);
  return { positions: out, accounts, flows, removePositions, removeUnvalued, removeWindows, superseded, writtenOff, notes, members: r.members };
}
