// Cost recovery authorized 21 Oct 2026. The original holding remains the
// authority for quantity, valuation and date. Supplementary cash/unit rows can
// fill its cost only after an exact owner/ISIN/date/quantity reconciliation.
import fs from 'node:fs';
import path from 'node:path';
import { readSpreadsheet } from '../ingest/lib/sheet.mjs';
import { readTransactions, serialToIso, REVIEW_WORKBOOK, REVIEW_AS_OF } from './reviewPrivateRead.mjs';
import { fifoLedger, UNIT_TIE } from '../../shared/fifo.mjs';
import { ownerIdFor } from '../../shared/owners.mjs';
import { registerAllotment, registerRow, registerPayments, registerDate } from './registerRecords.mjs';
import { MOPWM_TRANSACTIONS, MOPWM_SECURITIES, MOTILAL_DEMAT, loadMopwmTransactions, mopwmRowsFor, replayMopwmRows, reportDate } from './mopwmTransactions.mjs';
import { costEvidenceIndex, costEvidenceFor, evidenceText, namesMatch, holdingNames, registerOwnerId } from './costEvidence.mjs';
import { COST_EVIDENCE_REVIEWED } from './costEvidenceReviewed.mjs';

// Identity aliases, not cost overrides. No amount, quantity or purchase date is
// maintained here; those must be read from the workbooks on every build.
export const REVIEW_EQUITIES = Object.freeze({
  INE647U01026: 'Clean Max Enviro Energy Solutions Ltd', INE212S01015: 'Fractal Analytics Limited',
  INE12E301017: 'M/S Grand Continent Hotels', INE0LGX01024: 'Insolation Energy Ltd',
  INE00YJ01010: 'Jaro Education', INE1H7V01011: 'Parth Electrical & Engineering',
  INE0NAZ01010: 'Smart Works', INE00GK01023: 'Yash High Voltage Ltd.',
  INE559A01017: 'IFB Inds.', INE943D01017: 'MPS', INE589A01014: 'NLC INDIA',
  INE531F01023: 'Nuvama Wealth Management Ltd', INE1CDF01017: 'Vedanta Aluminium Metal Ltd',
  INE365Y01019: 'Bharat Parenterals Ltd', INE0MRE01011: 'Infinium Pharmachem Ltd.',
  INE918Z01012: 'Kaynes Technology India ltd', INE07K301024: 'Zaggle Prepaid Ocean Services Ltd.',
  INE800A01015: 'Birla Cable Ltd.', INE013P01021: 'Onesource Specialty Pharma', INE457L01029: 'PG Electro.',
});
export const REVIEW_FUNDS = Object.freeze({
  INF740KA1RE3: 'DSP Silver ETF',
  INF740KA1SW3: 'DSP Gold ETF',
  INF109KC1RH9: 'ICICI Pru India Opportunities Fund',
  INF174KA1HV3: 'Kotak Multicap Fund-Direct Plan-Growth',
  INF179KB1HP9: 'HDFC Liquid Fund -Direct(G)',
  INF0R8701046: 'Helios Flexi Cap Fund Direct (G)',
  INF03VN01761: 'WhiteOak Capital Multi Asset Allocation Fund-Direct(G)',
  INF084M01AB8: 'Aditya Birla SL Balanced Advantage Fund(G)',
  INF205K01KR8: 'Invesco India Arbitrage Fund-Direct(G)',
  INF194K01V89: 'Bandhan Large & Mid Cap Fund - Direct Plan - Growth',
  INF109K01Q49: 'ICICI Pru Liquid Fund-Direct(G)',
  INF109K012B0: 'ICICI Pru Balanced Advantage Fund',
  INF174K01LF9: 'Kotak Large & Midcap Fund - Direct- Growth',
  INF247L01ED1: 'Motilal Oswal Arbitrage Fund Direct (G)',
  INF179K01830: 'HDFC Balanced Advantage Fund',
  INF179K01WA6: 'HDFC Balanced Advantage Fund',
  INF209K01VA3: 'Aditya Birla SL Liquid Fund-Direct (G)',
  INF174K01NH1: 'Kotak Liquid-Direct (DD)',
  INF732E01037: 'Nippon India ETF Nifty 1D Rate Liquid Bees-IDCW',
  INF109KA11J9: 'ICICI Prudential Equity Savings Fund - Direct Plan',
});
const r2 = (v) => Math.round(v * 100) / 100;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
export const REGISTER = 'source/august-2026-f/NEW INVESTMENT SHEET.xlsx';
/** The priced purchases and sales of a replay, with its dated income, oldest first. Noncash switches move no money. */
const cashRecordOf = (events, income = []) => [
  ...events.filter((e) => e.kind === 'buy' || e.kind === 'sell').map((e) => ({ date:e.date, side:e.kind, amount:r2(e.amount) })),
  ...income,
].sort((a,b) => a.date.localeCompare(b.date));

/**
 * THE UNITS HELD AFTER EACH DATED ROW, oldest first (Stage 10jo) — a split or
 * bonus included — so a year-to-date return can read what was held on
 * 1 January. One entry per date: the balance after that day's last row.
 */
const unitRecordOf = (steps) => [...new Map(steps.map((x) => [x.date, Math.round(x.units * 1e6) / 1e6])).entries()]
  .map(([date, units]) => ({ date, units }));

/** Replay already identified source rows; a shortfall never creates a free lot. */
export function replayReviewRows(rows, { isin, asOf, quantity, allowUnpricedSales = false }) {
  if (rows.some((r) => !r.date)) return { reason:'a source transaction has no acquisition/disposal date' };
  const selected = rows.filter((r) => r.date && r.date <= asOf)
    .sort((a,b) => a.date.localeCompare(b.date) || a.row - b.row);
  const events = [], notes = [], unpricedSales = [], incomeRows = [], steps = [];
  let balance = 0, income = 0, sawIncome = false;
  for (const r of selected) {
    if (r.txn === 'Closing') continue;
    if (r.txn === 'Div / Int') {
      if (!finite(r.value) || r.value < 0) return { reason: `income row ${r.row} has no valid receipt` };
      income += r.value; sawIncome = true; if (r.value > 0) incomeRows.push({ date:r.date, side:'income', amount:r2(r.value) }); continue;
    }
    if (!finite(r.qty) || r.qty <= 0) return { reason: `row ${r.row} has no positive unit count` };
    if (r.txn === 'Bonus / Split') {
      if (!(balance > 0)) return { reason: `row ${r.row} adjusts units without recorded original lots` };
      if (r.value !== 0) {
        // The review repeats Grand Continent's preceding purchase amount on
        // its noncash split row. Require the duplicate and the Closing cost
        // control; never turn the copied amount into a second purchase.
        const prior = selected.filter((x) => x.row < r.row && x.txn === 'Purchase').at(-1);
        const paid = -selected.filter((x) => x.txn === 'Purchase').reduce((s,x) => s+x.value,0);
        const closing = rows.find((x) => x.txn === 'Closing');
        if (!prior || r.value !== prior.value || !closing || Math.abs(closing.value-paid) > .01)
          return { reason: `noncash adjustment row ${r.row} carries an unexplained amount` };
        notes.push(`row ${r.row}: duplicated purchase amount excluded from the noncash split; Closing independently equals purchase cost`);
      }
      events.push({ date:r.date, kind:'switch', from:isin, to:isin, units:balance, unitsIn:balance+r.qty });
      balance += r.qty; steps.push({ date:r.date, units:balance }); continue;
    }
    const buy = r.txn === 'Purchase', sell = r.txn === 'Sale';
    const unpricedSale = sell && allowUnpricedSales && (!finite(r.value) || r.value <= 0);
    if ((!buy && !sell) || (!unpricedSale && (!finite(r.value) || (buy ? r.value >= 0 : r.value <= 0))))
      return { reason: `row ${r.row}: unsupported transaction or inconsistent cash sign (${r.txn})` };
    if (!unpricedSale && finite(r.rate) && Math.abs(Math.abs(r.value)-r.qty*r.rate) > Math.max(1, r.qty*.000001))
      return { reason: `row ${r.row}: quantity × rate does not tie to amount` };
    // Proceeds do not affect which lots a sale consumes. Zero is an internal
    // placeholder only: all realised gain and HPR are withheld below if a
    // sale's cash is unverified. Its remaining cost and cost sold are known.
    if (unpricedSale) unpricedSales.push(r.row);
    events.push({date:r.date,kind:buy?'buy':'sell',cls:isin,units:r.qty,amount:unpricedSale?0:Math.abs(r.value)});
    balance += buy ? r.qty : -r.qty;
    steps.push({ date:r.date, units:balance });
  }
  if (!events.length) return { reason:'no purchase lots in the saved record' };
  const ledger = fifoLedger(events);
  if (ledger.shortfalls.length) return { reason:'sale consumes units not covered by recorded purchases' };
  if (Math.abs(ledger.unitsHeld-quantity) > UNIT_TIE)
    return { reason:`FIFO holds ${ledger.unitsHeld} units; custodian records ${quantity}` };
  const closing = rows.filter((r) => r.txn === 'Closing' && r.date && r.date <= asOf).at(-1);
  if (closing && Math.abs(closing.qty-ledger.unitsHeld)>UNIT_TIE)
    return { reason:`review closing ${closing.qty} disagrees with the FIFO unit balance` };
  const held = ledger.lots.filter(l => l.units > UNIT_TIE);
  const heldDates = held.map(l => l.date).sort();
  return { costBasis:r2(ledger.costHeld), realizedPnL:unpricedSales.length?null:r2(ledger.realisedGain), costOfUnitsSold:r2(ledger.costSold),
    ...(heldDates.length ? {heldPurchases:{first:heldDates[0],last:heldDates.at(-1),lots:held.length}} : {}),
    // EVERY RUPEE ON ITS OWN DAY (Stage 10jf), which is what a money-weighted
    // return reads. Withheld where a sale's cash is unverified: that sale's
    // "zero" above is a placeholder, never money.
    ...(unpricedSales.length?{}:{cashRecord:cashRecordOf(events,incomeRows),unitRecord:unitRecordOf(steps)}),
    dividendReceived:sawIncome?r2(income):null, rows:selected.map((r)=>r.row), notes,
    ...(unpricedSales.length?{hprUnavailableReason:`Sale proceeds are unverified on review row(s) ${unpricedSales.join(', ')}; original lots establish remaining cost only`}:{}) };
}

/**
 * THE REVIEW'S DATED TRADES PAST A HOLDING STATEMENT (Stage 10hb). *"Review's
 * 116,462"* — the family, 22 Oct 2026, on Yash Highvoltage: the ICICI NSDL
 * statement of 31 Mar holds 138,462 and the review sells 22,000 in June. The
 * roll is published only where every later row is a dated buy or sale with
 * units and the review's own Closing after the last of them holds exactly what
 * they leave; FIFO over the whole record then gives the cost still held. A sale
 * whose cash is unverified leaves realised gain and HPR absent.
 */
export function rollReviewRows(rows, { isin, asOf, quantity }) {
  const later = rows.filter((r) => r.date && r.date > asOf && r.date <= REVIEW_AS_OF && !['Closing','Div / Int'].includes(r.txn));
  if (!later.length) return null;
  if (later.some((r) => !['Purchase','Sale'].includes(r.txn) || !finite(r.qty) || r.qty <= 0))
    return { reason:'a later review row is not a dated purchase or sale with units' };
  const units = quantity + later.reduce((s,r) => s + (r.txn === 'Purchase' ? r.qty : -r.qty), 0);
  const last = later.map((r) => r.date).sort().at(-1);
  const closing = rows.filter((r) => r.txn === 'Closing' && r.date && r.date >= last && r.date <= REVIEW_AS_OF).at(-1);
  if (!closing) return { reason:`no review Closing on or after ${last} witnesses the later trades` };
  if (Math.abs(closing.qty - units) > UNIT_TIE) return { reason:`review closing ${closing.qty} disagrees with ${units} left by the later trades` };
  const fifo = replayReviewRows(rows, { isin, asOf:closing.date, quantity:units, allowUnpricedSales:true });
  if (fifo.reason) return { reason:fifo.reason };
  return { through:closing.date, quantity:units, costBasis:fifo.costBasis, realizedPnL:fifo.realizedPnL,
    costOfUnitsSold:fifo.costOfUnitsSold, trades:later.length, source:'review',
    ...(fifo.hprUnavailableReason ? { hprUnavailableReason:fifo.hprUnavailableReason } : {}),
    rows:[...later.map((r) => r.row), closing.row].sort((a,b) => a-b) };
}

/** A Closing ends one folio block; matching names alone must not pool folios. */
export function replayReviewFundGroups(rows, args) {
  const groups = []; let current = [];
  for (const r of [...rows].sort((a,b)=>a.row-b.row)) {
    current.push(r);
    if(r.txn==='Closing') {groups.push(current);current=[];}
  }
  if(current.length) groups.push(current);
  const matches=groups.filter(g=>g.some(r=>r.txn==='Closing'&&r.date&&r.date<=args.asOf&&Math.abs(r.qty-args.quantity)<=UNIT_TIE));
  if(matches.length!==1) return {reason:`${matches.length} review folio blocks match ${args.quantity} units; recorded closings: ${groups.flatMap(g=>g.filter(r=>r.txn==='Closing').map(r=>r.qty)).join(', ')||'none'}`};
  return replayReviewRows(matches[0],{...args,allowUnpricedSales:true});
}

function registerEma(root, wb = readSpreadsheet(fs.readFileSync(path.join(root,REGISTER)))) {
  const sheet=wb.sheets.find((s)=>s.name.trim()==='AJAY SIR - AARTI');
  const header=sheet.rows.findIndex((r)=>r.includes('INVESTMENT NAME'));
  const cols=sheet.rows[header];
  const at=(r,label)=>r[cols.indexOf(label)];
  const matches=sheet.rows.map((r,i)=>({r,row:i+1})).filter(({r})=>String(at(r,'INVESTMENT NAME')).trim()==='EMA PARTNERS INDIA PVT LTD');
  if(matches.length!==1) throw new Error('cost recovery: EMA register identity is ambiguous');
  const {r,row}=matches[0];
  const q=/^([\d,]+)\s+EQUITY SHARES\b/.exec(String(at(r,'VALUATION AT THE TIME OF INVESTMENT')).trim());
  const amount=Number(at(r,'INVESTMENT AMOUNT'));
  if(at(r,'INVESTMENT DONE UNDER')!=='AJAY'||!q||!(amount>0)) throw new Error('cost recovery: EMA register owner/quantity/amount missing');
  return {ownerId:'ajay-jaisinghani',isin:'INE0ZOL01023',quantity:Number(q[1].replaceAll(',','')),costBasis:amount,
    date:serialToIso(at(r,'INVESTMENT DATE')),evidence:{path:REGISTER,sheet:sheet.name,rows:[row]}};
}

const NO_RECORD='No quantity-matched owner-specific acquisition record in the saved workbooks';
/** The gap reasons that say a record is MISSING — refuted by rows on file that name the holding (Stage 10qo). */
const CLAIMS_MISSING=/^No quantity-matched|need priced trade\/transfer evidence|no trade book, contract note or register payment/;
/** `NEGLIGIBLE_VALUE_FLOOR` in src/lib/analytics.ts: the dashboard drops a holding below it. */
const SPECK_FLOOR=1000;

/**
 * THE ADVISER'S TRANSACTION REPORT, where the review and the register leave a
 * holding unrecovered (Stage 10hu). Its rows run to 23 Oct 2026, past every
 * custody statement here, so they are replayed to the statement's OWN date and
 * must leave exactly its units; a later sale is counted, never applied. Null
 * where the report records nothing for this holding.
 *
 * A RESIDUE BELOW THE FLOOR TAKES NO COST (Stage 10hw). The floor drops it from
 * every table, and a dropped row that reports a cost leaves Capital invested
 * short by what it paid (`negligibleFloor.test.ts`). Bharat's 0.43 / 0.048 ICICI
 * index units and Ankita's 0.003 Mirae left ₹109, ₹3 and ₹0.15 of cost.
 */
function fromMopwm(report,t,a,prior=NO_RECORD,rows=mopwmRowsFor(report,{isin:t.isin,account:a}),byName=null) {
  if(!rows) return null;
  const replayed=replayMopwmRows(rows,{isin:t.isin,asOf:t.asOf,quantity:t.quantity});
  const m=replayed.reason||replayed.costBasis>=SPECK_FLOOR ? replayed
    : {reason:`its lots leave ₹${replayed.costBasis} of cost, a residue below the ₹1,000 holdings floor, which carries no cost`};
  if(m.reason) return {reason:prior===NO_RECORD?`MOPWM transaction report: ${m.reason}`:`${prior}; MOPWM transaction report: ${m.reason}`};
  return {record:{accountId:t.accountId,isin:t.isin,quantity:t.quantity,asOf:t.asOf,costBasis:m.costBasis,
    ...(m.heldPurchases?{heldPurchases:m.heldPurchases}:{}),
    ...(m.cashRecord?{cashRecord:m.cashRecord}:{}),
    ...(m.unitRecord?{unitRecord:m.unitRecord}:{}),
    realizedPnL:m.realizedPnL,costOfUnitsSold:m.costOfUnitsSold,dividendReceived:m.dividendReceived,
    ...(m.salesAfter?{salesAfter:m.salesAfter}:{}),
    evidence:[{path:MOPWM_TRANSACTIONS,sheet:rows[0].sheet,rows:m.rows}],
    notes:[`MOPWM transaction report: owner, account and every unit reconcile on ${t.asOf}; it reports no cash dividends`,
      ...(byName?[`matched by name, not by an alias: the report's "${byName}" is the one security of the owner's whose rows hold exactly these units (Stage 10qo)`]:[]),
      ...(prior===NO_RECORD?[]:[`the consolidated review does not: ${prior}`]),
      ...(m.salesAfter?[`${m.salesAfter} sale(s) after ${t.asOf} (rows ${m.salesAfterRows.join(', ')}); a newer holding balance is required`]:[])]}};
}

// ── A HOLDING NO ALIAS NAMES IS STILL LOOKED FOR, BY NAME (Stage 10qo) ────────
//
// `REVIEW_EQUITIES` and `MOPWM_SECURITIES` pin a workbook's name to an ISIN, and
// a holding neither pinned was never looked for in either workbook: Ajay's
// Motilal demat held Tatva Chintan, Kingfa, Deepak Fertilisers and Neuland, each
// "No quantity-matched owner-specific acquisition record", while MOPWM's report
// carried every one of their trades. So where no alias names an EQUITY, its owner's
// rows are searched by name (`namesMatch`), and a source is used only where
// EXACTLY ONE security name's rows replay to exactly the units held — the unit tie
// disambiguates ("Deepak Fertilisers" from "Deepak Nitrite"), never the spelling.
// These run only after the alias paths leave a holding unrecovered, so no
// established record changes. Funds keep their aliases: a scheme's plan and option
// are not in its first words.
function byName(t,candidates,replay) {
  const tied=candidates.map((c)=>({...c,res:replay(c.rows)})).filter((c)=>!c.res.reason);
  if(tied.length===1) return tied[0];
  if(tied.length>1) return {reason:`${tied.map((c)=>`"${c.name}"`).join(' and ')} each hold its ${t.quantity} units, so the name does not say which`};
  const first=candidates.map((c)=>replay(c.rows)).find((r)=>r.reason);
  return {reason:`${candidates.map((c)=>`"${c.name}"`).join(', ')}: ${first?.reason ?? 'no row ties'}`};
}
const groupBy=(rows,key)=>[...rows.reduce((m,r)=>m.set(key(r),[...(m.get(key(r))??[]),r]),new Map())].map(([name,rows])=>({name,rows}));
const isShare=(t)=>/^INE/.test(t.isin??'');
const namedBy=(t,name)=>holdingNames(t).some((n)=>namesMatch(n,name));

/** MOPWM's report, by name, where no alias pins the share: `{ record }`, `{ reason }` or null. */
function fromMopwmByName(report,t,a) {
  if(!isShare(t)||MOPWM_SECURITIES[t.isin]||a.provider!==MOTILAL_DEMAT||!a.ownerId) return null;
  const candidates=groupBy(report.rows.filter((r)=>r.ownerId===a.ownerId&&r.sheet==='Direct Equity'&&namedBy(t,r.security)),(r)=>r.security);
  if(!candidates.length) return null;
  const hit=byName(t,candidates,(rows)=>{
    const r=replayMopwmRows(rows,{isin:t.isin,asOf:t.asOf,quantity:t.quantity});
    return r.reason||r.costBasis>=SPECK_FLOOR?r:{reason:`its lots leave ₹${r.costBasis} of cost, below the ₹1,000 holdings floor`};
  });
  if(hit.reason) return {reason:`MOPWM transaction report, by name: ${hit.reason}`};
  return fromMopwm(report,t,a,NO_RECORD,hit.rows,hit.name);
}

// ── THE REGISTER'S PAYMENTS AND THE ACCOUNT'S OWN PRICED TRADES, EVERY UNIT
//    WITNESSED BY THE DEPOSITORY (Stage 10qo) ─────────────────────────────────
//
//   *"Why is HPR absolute still empty for a lot of direct equity holding !! i am
//    sure we have all the data for that"* — the family, 30 Nov 2026.
//
// Ajay's ICICI demat (49794950) carried ₹75.75 Cr of shares with no cost, each
// "No quantity-matched owner-specific acquisition record", because the paths
// above read the review, the register and MOPWM's report alone and ask each to
// hold the custodian's units BY ITSELF. Five of them are held by two records
// together: the register's payments for what was bought before the account's
// ICICI trade books begin, and those trade books' priced buys and sells after —
// ESDS (three payments), Yash Highvoltage (one purchase, 48,250 shares since sold
// on the trade book), EMA Partners (one purchase, 44,000 sold), Federal Bank (one
// trade-book buy) and Borosil Renewables (warrants converted into shares).
//
// The witness is the account's own NSDL transaction statement, which prints each
// holding's units at its window's start, every credit and debit inside it, and
// its close. A record is published only where:
//   • the register lots before the window are exactly its opening units;
//   • the lots dated inside it plus the priced buys are exactly its credits;
//   • the priced sells are exactly its debits, and no corporate action moves it;
//   • and its close is the holding statement's own units on the same day.
// The register rows are found by sheet and serial and must carry the name and
// holder written here (`registerRow`), or the build stops.
const AJAY_ICICI = 'icici-bank-nsdl-demat-49794950';
const ajayRow = (sr, name) => ({ sheet:'AJAY SIR - AARTI', sr, name, under:'AJAY' });
export const DEPOSITORY_LOTS = Object.freeze([
  // 1,38,462 shares for ₹1,00,00,120 in two escrow payments; the review's
  // Transactions since inception prints the same purchase (row 433).
  { accountId:AJAY_ICICI, isin:'INE00GK01023', security:'Yash Highvoltage',
    lots:[{ rows:[ajayRow('9a', /YASH HIGH VOLTAGE$/), ajayRow('9b', /YASH HIGH VOLTAGE$/)], units:/^TOTAL - ([\d,]+) EQUITY SHARES OF RS\. ([\d.]+)$/ }] },
  { accountId:AJAY_ICICI, isin:'INE0ZOL01023', security:'EMA Partners India',
    lots:[{ rows:[ajayRow('17', /^EMA PARTNERS INDIA PVT LTD$/)], units:/^([\d,]+) EQUITY SHARES OF RS\. ([\d.]+) EACH$/ }] },
  // 2,59,740 from ESDS Partners LLC at ₹154 (₹43,56,332 of it the TDS paid to the
  // government on the seller's behalf), 60,976 from the company at ₹164, and the
  // depository's 6 Feb 2025 private-placement credit of 10,182 at ₹225. The review
  // prints the first two only (₹5.00 Cr, Private Investments!D16).
  { accountId:AJAY_ICICI, isin:'INE0DRI01029', security:'ESDS Software Solution',
    lots:[
      { rows:[ajayRow('22a', /^ESDS PARTNERS LLC$/), ajayRow('22b', /^ESDS PARTNERS LLC$/)], units:/^([\d,]+) SHARES OF RS\. ([\d.]+) EACH$/ },
      { rows:[ajayRow('23a', /^ESDS SOFTWARE SOLUTION LIMITED$/)], units:/^EQUITY SHARES ([\d,]+) AT A PRICE OF RS\. ([\d.]+) EACH$/ },
      { rows:[ajayRow('23b', /^ESDS SOFTWARE SOLUTION LIMITED$/)], receipt:{ date:'2025-02-06', units:10182, kind:/Private Placement/i }, rate:225 },
    ] },
  // 2,83,018 warrants at ₹530, a quarter paid on subscription; the depository
  // credits 2,83,018 shares "By Conv of warrants into shares" on 2 Nov 2026, which
  // a warrant does only once its issue price is paid in full. No record dates
  // that balance, so the holding has a cost and no money-weighted return.
  { accountId:AJAY_ICICI, isin:'INE666D01022', security:'Borosil Renewables',
    lots:[{ rows:[ajayRow('32', /^BOROSIL RENEWABLE LTD$/)], units:/^([\d,]+) WARRANTS OF RS\. ([\d.]+) EACH$/, upfront:0.25,
      receipt:{ date:'2026-11-02', units:283018, kind:/Conv of warrants/i } }] },
]);

const inr = (v) => `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits:2 })}`;

/** One register lot, held to its own arithmetic and, where it names one, the depository's dated credit. */
function depositoryLot(wb, spec, credits) {
  const rows = spec.rows.map((x) => registerRow(wb, x));
  const paid = rows.reduce((s, r) => s + r.amount, 0);
  const head = rows[0];
  let units = null, rate = null;
  const m = spec.units?.exec(head.detail);
  if (spec.units && !m) return { reason:`register ${head.sheet} row ${head.row} no longer prints its units and rate ("${head.detail}")` };
  if (m) { units = Number(m[1].replaceAll(',', '')); rate = Number(m[2].replaceAll(',', '')); }
  const notes = [];
  if (spec.receipt) {
    const hit = credits.filter((x) => x.date === spec.receipt.date && Math.abs(x.quantity - spec.receipt.units) <= UNIT_TIE && spec.receipt.kind.test(x.description ?? ''));
    if (hit.length !== 1) return { reason:`the depository statement does not credit ${spec.receipt.units} units on ${spec.receipt.date}` };
    if (units == null) {
      units = spec.receipt.units; rate = spec.rate;
      notes.push(`register ${head.sheet} row ${head.row} pays ${inr(head.amount)} and describes it as "${head.detail}", which does not tie to its own amount; the depository's ${spec.receipt.date} credit of ${units.toLocaleString('en-IN')} shares at ${inr(rate)} does, to the rupee`);
    } else if (Math.abs(units - spec.receipt.units) > UNIT_TIE) return { reason:`the register's ${units} units are not the depository's ${spec.receipt.units} credited on ${spec.receipt.date}` };
  }
  const price = units * rate;
  if (spec.upfront) {
    if (Math.abs(price * spec.upfront - paid) > 1) return { reason:`register row ${head.row}: ${spec.upfront * 100}% of ${units} × ${rate} is not the ${inr(paid)} paid` };
    notes.push(`${units.toLocaleString('en-IN')} warrants at ${inr(rate)}: ${inr(paid)} (${spec.upfront * 100}%) paid on ${head.date}, the balance of ${inr(price - paid)} on conversion by ${spec.receipt.date}, a date no record prints`);
  } else if (Math.abs(price - paid) > 1) return { reason:`register row ${head.row}: ${units} × ${rate} is not the ${inr(paid)} paid` };
  return { date:head.date, unitsOn:spec.receipt?.date ?? head.date, units, cost:r2(spec.upfront ? price : paid),
    payments:spec.upfront ? null : rows.map((r) => ({ date:r.date, amount:r.amount })), evidence:{ sheet:head.sheet, rows:rows.map((r) => r.row) }, notes };
}

/**
 * A holding's cost from register lots and the account's own priced trades,
 * witnessed by the depository — `{ record }`, `{ reason }`, or null where the
 * account has neither for this ISIN.
 */
export function fromDepositoryWindow(t, a, { wb, docs, holdingTrades }) {
  const spec = DEPOSITORY_LOTS.find((s) => s.accountId === t.accountId && s.isin === t.isin);
  const trades = (holdingTrades[`${t.accountId}|${t.securityKey}`] ?? []).filter((x) => x.date <= t.asOf);
  const accountTrades = Object.keys(holdingTrades).some((k) => k.startsWith(`${t.accountId}|`));
  const windows = docs.filter((d) => d.reportType === 'demat-transactions' && d.provider === a.provider && d.accountNo === a.accountNo && d.periodFrom && d.periodTo === t.asOf);
  if (!spec && !trades.length && !accountTrades) return null;
  if (windows.length !== 1) return spec || trades.length ? { reason:`no single depository transaction statement of this account runs to the holding's own date, ${t.asOf}, to witness its units` } : null;
  const w = windows[0];
  const at = w.positionsAsOf?.find((p) => p.isin === t.isin);
  if (!at) return spec || trades.length ? { reason:`the depository statement to ${w.periodTo} carries no balance of this ISIN` } : null;
  const mv = at.movements ?? {};
  const credits = (w.transactions ?? []).filter((x) => x.isin === t.isin && x.side === 'receipt');
  const span = credits.map((x) => x.date).sort();
  const n = (v) => Number(v).toLocaleString('en-IN');
  if (!spec && !trades.length) {
    return { reason:`the depository statement credits ${n(mv.unitsIn ?? 0)} of its ${n(t.quantity)} units${span.length ? ` from ${span[0]} to ${span.at(-1)}` : ''}${at.opening ? ` and holds ${n(at.opening)} on ${w.periodFrom}` : ''}, and no trade book, contract note or register payment in this drop prices them` };
  }
  if (at.movementsReason || mv.unclassified || mv.corporateActionIn || mv.corporateActionOut) return { reason:`the depository statement's movements of it do not reconcile, or a corporate action moves it` };
  if (trades.some((x) => !(x.quantity > 0) || !Number.isFinite(x.amount))) return { reason:'a trade of it prints no units or no settled amount' };
  const lots = [];
  for (const l of spec?.lots ?? []) {
    const lot = depositoryLot(wb, l, credits);
    if (lot.reason) return { reason:lot.reason };
    lots.push(lot);
  }
  const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
  const buys = (from, to) => sum(trades.filter((x) => x.side === 'buy' && x.date >= from && x.date <= to), (x) => x.quantity);
  const sells = (from, to) => sum(trades.filter((x) => x.side === 'sell' && x.date >= from && x.date <= to), (x) => x.quantity);
  const before = r6(sum(lots.filter((l) => l.unitsOn < w.periodFrom), (l) => l.units));
  const tradesBefore = trades.filter((x) => x.date < w.periodFrom);
  if (tradesBefore.length) return { reason:`${tradesBefore.length} of its priced trades fall before the depository statement opens on ${w.periodFrom}` };
  const lotsIn = r6(sum(lots.filter((l) => l.unitsOn >= w.periodFrom && l.unitsOn <= w.periodTo), (l) => l.units));
  const boughtIn = r6(buys(w.periodFrom, w.periodTo)), soldIn = r6(sells(w.periodFrom, w.periodTo));
  if (Math.abs(before - at.opening) > UNIT_TIE) return { reason:`the depository holds ${n(at.opening)} units on ${w.periodFrom}; the dated payments before it bought ${n(before)}` };
  if (Math.abs(lotsIn + boughtIn - mv.unitsIn) > UNIT_TIE) return { reason:`the depository credits ${n(mv.unitsIn)} units from ${w.periodFrom} to ${w.periodTo}; the priced trades and payments in that window buy ${n(lotsIn + boughtIn)}, so ${n(r6(mv.unitsIn - lotsIn - boughtIn))} arrived on no priced record` };
  if (Math.abs(soldIn - mv.unitsOut) > UNIT_TIE) return { reason:`the depository debits ${n(mv.unitsOut)} units in its window; the priced trades sell ${n(soldIn)}` };
  if (Math.abs(at.quantity - t.quantity) > UNIT_TIE) return { reason:`the depository closes on ${n(at.quantity)} units; the holding statement holds ${n(t.quantity)}` };

  const events = [
    ...lots.map((l) => ({ date:l.date, kind:'buy', cls:t.isin, units:l.units, amount:l.cost })),
    ...trades.map((x) => ({ date:x.date, kind:x.side, cls:t.isin, units:x.quantity, amount:x.amount })),
  ];
  const ledger = fifoLedger(events);
  if (ledger.shortfalls.length) return { reason:'a sale takes units no earlier purchase holds' };
  if (Math.abs(ledger.unitsHeld - t.quantity) > UNIT_TIE) return { reason:`FIFO holds ${ledger.unitsHeld} units; custodian records ${t.quantity}` };
  const held = ledger.lots.filter((l) => l.units > UNIT_TIE);
  // A warrant's shares are held from the conversion that completed their payment.
  const lastOf = (d) => lots.find((l) => l.date === d && !l.payments)?.unitsOn ?? d;
  const heldDates = held.map((l) => l.date).sort();
  // EVERY RUPEE ON ITS OWN DAY — unless a payment is undated (Borosil's warrant
  // balance), when the holding has a cost and no money-weighted return.
  const dated = lots.every((l) => l.payments);
  const steps = [...lots.map((l) => ({ date:l.unitsOn, units:l.units })), ...trades.map((x) => ({ date:x.date, units:x.side === 'buy' ? x.quantity : -x.quantity }))]
    .sort((x, y) => x.date.localeCompare(y.date));
  let units = 0;
  const unitRecord = [...new Map(steps.map((s) => [s.date, r6(units += s.units)])).entries()].map(([date, u]) => ({ date, units:u }));
  const cashRecord = !dated ? null : [...lots.flatMap((l) => l.payments.map((p) => ({ date:p.date, side:'buy', amount:r2(p.amount) }))),
    ...trades.map((x) => ({ date:x.date, side:x.side, amount:r2(x.amount) }))].sort((x, y) => x.date.localeCompare(y.date));
  // EXACT POINTERS: the 1-based rows of each document's transactions that move this ISIN.
  const rowsOf = (d, keep) => (d.transactions ?? []).map((x, i) => (x.isin === t.isin && keep(x) ? i + 1 : 0)).filter(Boolean);
  const orderBooks = docs.filter((d) => d.reportType === 'transaction-statement' && d.provider === a.provider && d.accountNo === a.accountNo && rowsOf(d, () => true).length)
    .sort((x, y) => x.sourcePath.localeCompare(y.sourcePath));
  return { record:{ accountId:t.accountId, isin:t.isin, quantity:t.quantity, asOf:t.asOf, costBasis:r2(ledger.costHeld),
    ...(heldDates.length ? { heldPurchases:{ first:heldDates[0], last:lastOf(heldDates.at(-1)), lots:held.length } } : {}),
    ...(dated ? { cashRecord, unitRecord } : { undatedPayment:lots.filter((l) => !l.payments).flatMap((l) => l.notes).join('; ') }),
    realizedPnL:trades.some((x) => x.side === 'sell') ? r2(ledger.realisedGain) : 0, costOfUnitsSold:r2(ledger.costSold), dividendReceived:null,
    evidence:[...(lots.length ? [{ path:REGISTER, sheet:lots[0].evidence.sheet, rows:lots.flatMap((l) => l.evidence.rows) }] : []),
      { path:w.sourcePath, sheet:'depository transactions', rows:rowsOf(w, (x) => x.side === 'receipt' || x.side === 'delivery') },
      ...orderBooks.map((d) => ({ path:d.sourcePath, sheet:'order book', rows:rowsOf(d, () => true) }))],
    notes:[`${spec ? `the register's ${lots.length} dated purchase lot(s)` : 'no earlier purchase'}${trades.length ? ` and the account's ${trades.length} priced trade(s)` : ''} hold every unit the depository statement moves from ${w.periodFrom} (${n(at.opening)} held) to ${w.periodTo} (${n(at.quantity)})`,
      ...lots.flatMap((l) => l.notes), 'No dividend record is claimed'] } };
}

// ── THE REGISTER'S PAYMENTS, WHERE THE UNITS THEY STATE ARE THE UNITS HELD ────
//    (Stage 10qo)
//
// The register prints, beside each payment, what it bought: "7500 EQUITY SHARES
// OF 1000 EACH", "NO OF UNITS 10000". Bharat's AL Trust units of Tamasha (7,500)
// and Forbidden Foods (5,000) sat in his HDFC demat with no cost while the
// register held one payment for each, at exactly those units — and nothing read
// it, because no path looked at an AIF line and the register entries in
// `registerRecords.mjs` are written by hand. A holding no path above has costed
// takes its owner's register payments that name it (`namesMatch`) only where:
//   • every one of them states its units, and together they are EXACTLY the
//     units held (a payment that states none, or a sum short or over, refuses);
//   • every one is dated, and the account has no priced trade of it (a sale
//     after the payments would leave fewer units than they bought).
// It values nothing: the cost is the money paid, dated as paid.
const STATED_UNITS = [
  /^(?:TOTAL\s*-\s*)?([\d,]+(?:\.\d+)?)\s+(?:EQUITY\s+SHARES|SHARES|UNITS|CCPS|CCDS?|OCPS|PREFERENCE\s+SHARES)\b/i,
  /\bNO\.?\s*OF\s*(?:UNITS|SHARES)\s*[:-]?\s*([\d,]+(?:\.\d+)?)\b/i,
];
export function statedUnits(detail) {
  for (const re of STATED_UNITS) {
    const m = re.exec(String(detail ?? '').trim());
    if (m) { const v = Number(m[1].replace(/,/g, '')); if (v > 0) return v; }
  }
  return null;
}
export function fromRegisterUnits(t, a, { wb, holdingTrades = {} }) {
  if (!a?.ownerId || !(t.quantity > 0)) return null;
  const rows = registerPayments(wb).filter((x) => registerOwnerId(x.under) === a.ownerId && holdingNames(t).some((n) => namesMatch(n, x.name)));
  if (!rows.length) return null;
  const at = (x) => `${x.sheet} row ${x.row}`;
  const unstated = rows.find((x) => statedUnits(x.detail) == null);
  if (unstated) return { reason: `the register's ${at(unstated)} ("${unstated.name}") states no units` };
  const undated = rows.find((x) => !registerDate(x));
  if (undated) return { reason: `the register's ${at(undated)} carries no date` };
  const units = rows.reduce((s, x) => s + statedUnits(x.detail), 0);
  if (Math.abs(units - t.quantity) > UNIT_TIE) return { reason: `the register's ${rows.length} payment(s) naming it state ${units} units; ${t.quantity} are held` };
  if ((holdingTrades[`${t.accountId}|${t.securityKey}`] ?? []).some((x) => x.side === 'buy' || x.side === 'sell'))
    return { reason: 'the account trades it, so the register\'s payments alone do not date every unit' };
  const buys = rows.map((x) => ({ ...x, date: registerDate(x), units: statedUnits(x.detail) })).sort((p, q) => p.date.localeCompare(q.date) || p.row - q.row);
  const sheets = [...new Set(buys.map((b) => b.sheet))];
  return { record: { accountId:t.accountId, isin:t.isin, quantity:t.quantity, asOf:t.asOf, costBasis:r2(buys.reduce((s, b) => s + b.amount, 0)),
    heldPurchases:{ first:buys[0].date, last:buys.at(-1).date, lots:buys.length },
    cashRecord:buys.map((b) => ({ date:b.date, side:'buy', amount:r2(b.amount) })),
    unitRecord:buys.reduce((acc, b) => { const u = r6((acc.at(-1)?.units ?? 0) + b.units); return acc.at(-1)?.date === b.date ? [...acc.slice(0, -1), { date:b.date, units:u }] : [...acc, { date:b.date, units:u }]; }, []),
    realizedPnL:null, costOfUnitsSold:null, dividendReceived:null,
    evidence:sheets.map((sheet) => ({ path:REGISTER, sheet, rows:buys.filter((b) => b.sheet === sheet).map((b) => b.row) })),
    notes:[`Investment register, by name and stated units: ${buys.map((b) => `"${b.name}", ${b.units.toLocaleString('en-IN')} units for ₹${b.amount.toLocaleString('en-IN')} on ${b.date} (${at(b)})`).join('; ')} — every unit held, no trade of it on the account (Stage 10qo)`,
      'No complete separate sales/income record is claimed'] } };
}

export function recoverHoldingCosts({root,accounts,positions,unvalued,shareMovements,docs,archiveCount=docs.length,mopwm=loadMopwmTransactions(root),reviewWorkbook,registerWorkbook,holdingTrades={}}) {
  const workbook=reviewWorkbook ?? readSpreadsheet(fs.readFileSync(path.join(root,REVIEW_WORKBOOK)));
  const rows=readTransactions(workbook).rows;
  const registerWb=registerWorkbook ?? readSpreadsheet(fs.readFileSync(path.join(root,REGISTER)));
  const ema=registerEma(root,registerWb), accountById=new Map(accounts.map((a)=>[a.accountId,a]));
  // Every row on file that names a holding left without a cost (Stage 10qo): the
  // gap carries it, and `npm run check:costs` fails on one nobody has reviewed.
  const evidenceIndex=costEvidenceIndex({registerWorkbook:registerWb,reviewWorkbook:workbook,mopwm});
  const evidenceOf=(t,a)=>costEvidenceFor(t,{ownerId:a.ownerId,index:evidenceIndex,holdingTrades,positions,accountById});
  /** A record from the transaction report, or the holding left unresolved with the reason. */
  const settle=(t,a,prior)=>{
    const m=fromMopwm(mopwm,t,a,prior);
    if(m?.record) { records.push(m.record); return; }
    // Where no alias named it, MOPWM's report by name (Stage 10qo). Never the
    // review by name: its "Purchase" on its own as-of date is a valuation stub
    // for shares it carries without a history (1,850 Sterlite Tech at ₹614.15 on
    // 29 Jun 2026, closed the same day at the same value), which an alias path
    // has always left out — a cost read off it would be fabricated.
    const mn=fromMopwmByName(mopwm,t,a);
    if(mn?.record) { records.push(mn.record); return; }
    // The register's payments and the account's own priced trades (Stage 10qo).
    const d=fromDepositoryWindow(t,a,{wb:registerWb,docs,holdingTrades});
    if(d?.record) { records.push(d.record); return; }
    // The register's payments by name, where their stated units are every unit held (Stage 10qo).
    const ru=fromRegisterUnits(t,a,{wb:registerWb,holdingTrades});
    if(ru?.record) { records.push(ru.record); return; }
    const evidence=evidenceOf(t,a);
    const reason=d?.reason??mn?.reason??m?.reason??(ru?.reason&&prior===NO_RECORD?`${NO_RECORD}; ${ru.reason}`:prior);
    // A MISSING RECORD IS A CLAIM, AND IT IS CHECKED: where a gap says a record is
    // missing ("No quantity-matched…", "…need priced trade/transfer evidence…",
    // "no trade book… prices them") while rows on file name the holding, the gap
    // says so — and check:costs fails until the rows are reconciled or reviewed.
    const unread=evidence.length>0&&CLAIMS_MISSING.test(reason);
    unresolved.push({...t,owner:a.owner,evidence,...(unread?{unread:true}:{}),
      reason:!unread?reason:reason===NO_RECORD?'rows on file name it (listed beside) and no recovery path reads them'
        :`${reason}; yet rows on file name it (listed beside)`});
  };
  const targets=new Map();
  /** Why cost recovery does not read this holding, or null where it does. */
  const outside=(p,asOf,{aif=false}={})=>{
    const allowed=p.assetClass==='Equity'&&p.isin?.startsWith('INE')
      || ['Mutual Fund','ETF'].includes(p.assetClass)&&p.isin?.startsWith('INF')
      // An AIF's units counted in the book (Stage 10qo): AL Trust series held in a demat.
      || aif&&p.assetClass==='AIF'&&p.isin?.startsWith('INF');
    const duplicate=positions.some(x=>x.costBasis!=null&&x.isin===p.isin&&Math.abs(x.quantity-p.quantity)<=UNIT_TIE
      && accountById.get(x.accountId)?.ownerId===accountById.get(p.accountId)?.ownerId);
    if(!allowed) return `a ${p.assetClass ?? 'unclassed'} line ${p.isin?`(${p.isin})`:'with no ISIN'}, which no recovery path reads`;
    if(!(p.quantity>0)) return 'no units held';
    if(!asOf) return 'its account carries no statement date';
    if(p.sameUnitsReportedBy) return `its units are reported by ${p.sameUnitsReportedBy}`;
    if(duplicate) return 'the same units are costed on another of the owner\'s accounts';
    return null;
  };
  const add=(p,asOf,opts)=>{ if(!outside(p,asOf,opts)) targets.set(`${p.accountId}|${p.isin}`,{...p,asOf}); };
  for(const p of positions) if(p.costBasis==null&&!p.review) add(p,accountById.get(p.accountId)?.asOf,{aif:true});
  for(const p of unvalued) add(p,p.asOf);
  for(const m of Object.values(shareMovements)) if(accountById.get(m.accountId)?.transactionsOnly && !m.reason)
    add({...m,assetClass:m.isin?.startsWith('INE')?'Equity':'Mutual Fund',quantity:m.closing},m.periodTo);
  const records=[],unresolved=[];
  for(const t of [...targets.values()].sort((a,b)=>`${a.accountId}|${a.isin}`.localeCompare(`${b.accountId}|${b.isin}`))) {
    const a=accountById.get(t.accountId);
    if(!a) continue;
    const fund=t.isin.startsWith('INF'), name=REVIEW_EQUITIES[t.isin]??REVIEW_FUNDS[t.isin];
    const sourceRows=rows.filter((r)=>r.product===name&&ownerIdFor(r.investor)===a.ownerId
      && (t.isin==='INF179K01830'?/\breg\b/i.test(r.advisor):['INF179K01WA6','INF109K012B0'].includes(t.isin)?/\bdir\b/i.test(r.advisor):true));
    if(!name||!sourceRows.length) {
      // The register's dated purchases, through a recorded bonus (Stage 10mv).
      const allot=registerAllotment(registerWb,{isin:t.isin,ownerId:a.ownerId});
      if(allot&&t.asOf>=allot.unitRecord.at(-1).date&&Math.abs(t.quantity-allot.quantity)<=UNIT_TIE) {
        records.push({accountId:t.accountId,isin:t.isin,quantity:t.quantity,asOf:t.asOf,costBasis:r2(allot.costBasis),
          heldPurchases:{first:allot.buys[0].date,last:allot.buys.at(-1).date,lots:allot.buys.length},
          cashRecord:allot.buys.map((b)=>({date:b.date,side:'buy',amount:r2(b.amount)})),
          unitRecord:allot.unitRecord,
          realizedPnL:null,costOfUnitsSold:null,dividendReceived:null,
          evidence:[{path:REGISTER,sheet:allot.buys[0].sheet,rows:allot.buys.map((b)=>b.row)}],
          notes:[`Payment register: ${allot.buys.map((b)=>`${b.units.toLocaleString('en-IN')} shares at ₹${b.rate.toLocaleString('en-IN')} on ${b.date}`).join(' and ')}; with the ${allot.spec.bonus.per}:1 bonus of ${allot.spec.bonus.date} they are every unit held`,
            allot.spec.bonus.source,'No complete separate sales/income record is claimed']});
        continue;
      }
      if(allot) { settle(t,a,`the investment register's purchases and bonus make ${allot.quantity} units, not the ${t.quantity} held on ${t.asOf}`); continue; }
      if(t.isin===ema.isin&&a.ownerId===ema.ownerId&&t.asOf>=ema.date&&Math.abs(t.quantity-ema.quantity)<=UNIT_TIE) {
        records.push({accountId:t.accountId,isin:t.isin,quantity:t.quantity,asOf:t.asOf,costBasis:r2(ema.costBasis),
          heldPurchases:{first:ema.date,last:ema.date,lots:1},
          cashRecord:[{date:ema.date,side:'buy',amount:r2(ema.costBasis)}],
          unitRecord:[{date:ema.date,units:ema.quantity}],
          realizedPnL:null,costOfUnitsSold:null,dividendReceived:null,evidence:[ema.evidence],
          notes:['Payment register matches owner and every unit; no complete separate sales/income record is claimed']});
      } else settle(t,a,NO_RECORD);
      continue;
    }
    const cutoff=t.asOf<REVIEW_AS_OF?t.asOf:REVIEW_AS_OF;
    // A same final quantity is insufficient if later buys and sells could
    // have replaced lots. Pledge/unpledge rows are explicitly balance-neutral.
    const later=docs.filter((d)=>d.provider===a.provider&&d.accountNo===a.accountNo)
      .flatMap((d)=>d.transactions??[]).filter((r)=>r.isin===t.isin&&r.date>cutoff&&r.date<=t.asOf&&r.side!=='encumbrance');
    if(later.length||t.lastMovementDate>cutoff) {settle(t,a,`${later.length||1} later custodian movements need priced trade/transfer evidence after ${cutoff}`);continue;}
    const result=(fund?replayReviewFundGroups:replayReviewRows)(sourceRows,{isin:t.isin,asOf:cutoff,quantity:t.quantity});
    if(result.reason) {settle(t,a,result.reason);continue;}
    const roll=fund?null:rollReviewRows(sourceRows,{isin:t.isin,asOf:t.asOf,quantity:t.quantity});
    records.push({accountId:t.accountId,isin:t.isin,quantity:t.quantity,asOf:t.asOf,costBasis:result.costBasis,
      ...(result.heldPurchases?{heldPurchases:result.heldPurchases}:{}),
      ...(result.cashRecord?{cashRecord:result.cashRecord}:{}),
      ...(result.unitRecord?{unitRecord:result.unitRecord}:{}),
      realizedPnL:result.realizedPnL,costOfUnitsSold:result.costOfUnitsSold,dividendReceived:result.dividendReceived,
      ...(result.hprUnavailableReason?{hprUnavailableReason:result.hprUnavailableReason}:{}),
      ...(sourceRows.some((r)=>r.txn==='Sale'&&r.date>t.asOf)
        ? {salesAfter:sourceRows.filter((r)=>r.txn==='Sale'&&r.date>t.asOf).length} : {}),
      ...(roll?{reviewRoll:roll}:{}),
      evidence:[{path:REVIEW_WORKBOOK,sheet:'Transactions since inception',rows:result.rows}],notes:result.notes});
  }
  // OUT OF REACH (Stage 10qo): a holding counted in the book with no cost that no
  // recovery path reads — a review line, an unclassed or ISIN-less line, a copy —
  // while rows on file name it. check:costs fails on each until it is read or reviewed.
  const outOfReach=[];
  for(const p of positions) {
    if(p.costBasis!=null||!(p.quantity>0)||targets.has(`${p.accountId}|${p.isin}`)) continue;
    const a=accountById.get(p.accountId);
    if(!a) continue;
    const evidence=evidenceOf(p,a);
    if(!evidence.length) continue;
    outOfReach.push({accountId:p.accountId,isin:p.isin??null,security:p.security,securityKey:p.securityKey,quantity:p.quantity,owner:a.owner,evidence,
      reason:p.review?'a line of the consolidated review, costed by the review alone':outside(p,a.asOf,{aif:true})??'not read'});
  }
  return {records,unresolved,outOfReach,sourceAudit:{archived:archiveCount,documents:docs.length}};
}

export function recoveryReport({ records, unresolved, outOfReach = [], sourceAudit }, accounts) {
  const accountById=new Map(accounts.map((a)=>[a.accountId,a]));
  const lines=['# Recovered purchase costs and remaining source gaps','',
    'Generated by `npm run build-book`. Recovery is limited to the recorded holding date and quantity; source rows never replace a valuation or advance a holding date.','',
    `**${records.length}** security/account costs reconcile to exact recorded quantities (${records.filter(r=>r.isin.startsWith('INE')).length} equity, ${records.filter(r=>r.isin.startsWith('INF')).length} fund/ETF). The full FIFO engine carries original costs through splits and matches every sale against the oldest remaining lots. Scheme-level mutual-fund lots remain separate from external account capital.`, '',
    `Source coverage accounts for ${sourceAudit.archived} archived documents. The build reconciles ${sourceAudit.documents} nonduplicate usable archived records plus the three supplementary workbooks (the consolidated review, the family register and MOPWM's transaction report), statement holdings, transaction-only custody balances and unvalued statement rows. Failed/held-out documents are separately recorded in SOURCE-COVERAGE.md and the client request. Holding-only and transaction-only live fund overlays apply the same exact recovery records.`, '',
    `Full HPR is withheld on ${records.filter(r=>r.hprUnavailableReason).length} recovered-cost record(s) with unverified sale proceeds.`, '',
    '| Holder | Account | ISIN | Units | Cost held (INR) | Realised gain (INR) | Cost sold (INR) | Source |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | --- |'];
  const fmt=(v)=>v==null?'—':v.toLocaleString('en-IN',{maximumFractionDigits:2});
  for(const r of records){const a=accountById.get(r.accountId);lines.push(`| ${a?.owner} | ${a?.accountNo} | ${r.isin} | ${r.quantity} | ${fmt(r.costBasis)} | ${fmt(r.realizedPnL)} | ${fmt(r.costOfUnitsSold)} | ${r.evidence.map((e)=>`${e.path}, ${e.sheet}, rows ${e.rows.join(', ')}`).join('; ')} |`);}
  lines.push('', '## Not recovered', '',
    'Every row on file that names a holding is listed beside it (Stage 10qo, `scripts/lib/costEvidence.mjs`). `npm run check:costs` fails where a gap says a record is missing while such rows exist, until they are reconciled or a person records why they cannot cost it (`scripts/lib/costEvidenceReviewed.mjs`).', '',
    '| Holder | Account | Security | ISIN | Recorded units | Required evidence | Rows on file that name it |','| --- | --- | --- | --- | ---: | --- | --- |');
  for(const r of unresolved){
    const a=accountById.get(r.accountId);
    const reviewed=COST_EVIDENCE_REVIEWED.find((x)=>x.accountId===r.accountId&&x.isin===r.isin);
    const rows=r.evidence?.length?evidenceText(r.evidence):'none';
    lines.push(`| ${a?.owner} | ${a?.accountNo} | ${r.security} | ${r.isin} | ${r.quantity} | ${r.reason}${reviewed?` — **Reviewed:** ${reviewed.reason}`:''} | ${rows} |`);
  }
  if(outOfReach.length) {
    lines.push('', '## Out of recovery\'s reach', '',
      'Counted in the book with no cost, of a kind no recovery path reads, while rows on file name them (Stage 10qo). `npm run check:costs` fails on each until it is read or reviewed.', '',
      '| Holder | Account | Security | ISIN | Units | Why recovery does not read it | Rows on file that name it |','| --- | --- | --- | --- | ---: | --- | --- |');
    for(const r of outOfReach){
      const a=accountById.get(r.accountId);
      const reviewed=COST_EVIDENCE_REVIEWED.find((x)=>x.accountId===r.accountId&&(x.isin??null)===(r.isin??null)&&(x.isin||x.securityKey===r.securityKey));
      lines.push(`| ${a?.owner} | ${a?.accountNo} | ${r.security} | ${r.isin??'—'} | ${r.quantity} | ${r.reason}${reviewed?` — **Reviewed:** ${reviewed.reason}`:''} | ${evidenceText(r.evidence)} |`);
    }
  }
  lines.push('', '## Source qualifications', '',
    '- The March ICICI snapshot keeps its March quantity and mark on the statement basis. Yash has later June disposals whose cash signs conflict with their transaction type. At the family\'s choice (22 Oct 2026) the live layer rolls it forward on those dated units, which tie to the review\'s own 30 Jun closing; the proceeds stay unverified, so realised gain and HPR remain absent until sale confirmations arrive.',
    '- Grand Continent’s split row repeats a purchase amount. It is excluded from cash only because its duplicate and the independent closing-at-cost control agree; the split carries the original lots and their cost.',
    '- The EMA payment register establishes the matched holding’s purchase cost. Separate realised gains and dividends remain unreported; they are not written as measured zero.',
    '- A Closing row terminates one review folio block. A second folio of the same product and owner is never pooled with it; exactly one block must close at the recorded holding quantity.',
    '- ICICI Equity Savings: the original purchase and sold units reconcile, so remaining cost is recovered. The sale cash has the wrong sign; realised gain, HPR and pooled HPR remain absent until proceeds are verified.',
    '- Remaining differences include Motilal Arbitrage (0.066 units) and Hope India Trust Kotak Liquid (0.506 units between the dated summary/ledger and the available-unit balance). No rounding or proportional cost allocation closes those gaps.',
    `- MOPWM's transaction report (generated ${reportDate()}) is tried only where the review and register leave a holding unrecovered. Its rows are replayed to the statement's own date and must leave exactly the recorded units; a fund's rows must be in the folio that is the holding's account, a share's in the Motilal Oswal depository its trades settle in. A split that restates every lot at its own amount carries the lots through it; a bonus at a whole-number ratio of the units held restates them the same way, each lot keeping its cost and date (Stage 10qo, as Stage 10ly and the register's bonuses read one). A merger, demerger or transfer entry refuses the holding, because its original lots are not mapped. The report carries no cash dividends, so none are claimed.`,
    `- ${records.filter(r=>r.salesAfter&&r.evidence.some(e=>e.path===MOPWM_TRANSACTIONS)).length} holding(s) recovered from the transaction report were sold after their statement date. They stay at the statement's quantity, named as needing a newer holding balance; the report has no closing balance to witness a roll-forward.`,
    '- Existing statement costs take precedence; supplementary records never overwrite them.',
    '- Full HPR includes recorded realised gains and income. It does not claim income or transactions after the evidenced period.',
    '', 'Client request: [exact remaining records](client/PURCHASE-COST-RECORDS-NEEDED.md).','');
  return lines.join('\n');
}
