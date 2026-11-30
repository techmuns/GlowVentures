import { acquisitionIdentity } from "../../../shared/fundUnitActions.mjs";
import assert from "node:assert/strict";
import { depositoryFundHoldings, unpricedStatementUnits, applyFundNavs, soldSinceStatement, rolledSinceStatement } from "../fundNavs";
import { fifoTotals, positionFifoReturn, realisedReason } from "../fifo";
import { bucketBy, isCostedForFifo, measuredReturn, holdingReturn } from "../analytics";
import { BOOK_ACCOUNTS, BOOK_ADVISED_BALANCES, BOOK_POSITIONS, BOOK_RECOVERED_COSTS, BOOK_UNVALUED_HOLDINGS } from "../../data/glowData";
import { shareCandidates, depositoryShareHoldings } from "../depositoryShares";
import { quoteSymbolFor, type QuoteFeed } from "../quotes";
import type { ActionFeed } from "../corporateActions";
import { fifoReturnPct } from "../../../shared/fifo.mjs";
import { investedOnOf } from "../investedOn";
import { investedSpanOf } from "../privateBook";

const near = (got: number | null | undefined, want: number) =>
  assert.ok(typeof got === "number" && Math.abs(got - want) < .02, `${got} != ${want}`);
// 45 from the review and register; MOPWM's transaction report (Stage 10hu) adds
// 17 more where both left a holding unrecovered — not the three residues below the
// ₹1,000 floor, which carry no cost (Stage 10hw).
// Less each demat balance whose exact units the same owner's AMC folio reports at
// a cost (Stage 10kb): the folio costs it, so it takes no recovered record. Ajay's
// and Aarti's Kotak Multi Cap units on their Motilal demats are the units Kotak
// folios 7111389 and 5372722 report once that delivery is in the book. Ankita's
// and Bharat's Helios units are the units Helios folios 10056154 and 10063876
// report from 3 Nov 2026, rematerialised from those demats (Stage 10ke). Ankita's
// Bandhan Large & Mid Cap units are the units her folio 8691267 reports (Stage 10kl).
const ownerOf = (id: string) => BOOK_ACCOUNTS.find(a => a.accountId === id)?.ownerId;
const FOLIO_COSTED_DEMATS = [["motilal-oswal-financial-services-demat-1201090012539150", "INF174KA1HV3", 4183009.836],
  ["motilal-oswal-financial-services-demat-1201090012838316", "INF194K01V89", 24406.691],
  ["motilal-oswal-financial-services-demat-1201090012838335", "INF174KA1HV3", 612631.862],
  ["motilal-oswal-financial-services-demat-1201090012838316", "INF0R8701046", 5100984.835],
  ["motilal-oswal-financial-services-demat-1201090012838320", "INF0R8701046", 2407981.455]] as const;
const costedAtFolio = FOLIO_COSTED_DEMATS.filter(([account, isin, units]) => BOOK_POSITIONS.some(p => p.accountId !== account
  && p.isin === isin && p.costBasis != null && p.quantity != null && Math.abs(p.quantity - units) <= .0005
  && ownerOf(p.accountId) === ownerOf(account)));
for (const [account, isin, units] of FOLIO_COSTED_DEMATS)
  assert.equal(BOOK_RECOVERED_COSTS.some(r => r.accountId === account && r.isin === isin && r.quantity === units),
    !costedAtFolio.some(([a, i]) => a === account && i === isin), `${account}: recovered only while no folio of the owner costs the same units`);
// Less four on Ajay's ICICI NSDL account whose 31 Mar counts its 31 Oct statement
// no longer holds (Stage 10kn): Smartworks and Insolation Energy sold to nil, Yash
// Highvoltage 1,38,462 → 1,04,462 and EMA Partners 44,643 → 643. Plus Sotefin
// Bharat, which the investment register dates through its bonus (Stage 10mv). Plus
// Nuvama on Ajay's Motilal demat, corrected to its 31 Oct count of 9,500 (Stage 10pz):
// the review dates 1,900 bought on 2024-06-26 and the 5:1 sub-division to 9,500 — an
// exact owner/ISIN/quantity match the stale 3,695 tape closing never made. Plus five
// on Ajay's ICICI demat (Stage 10qo) — ESDS, Yash Highvoltage, EMA Partners, Federal
// Bank and Borosil — whose register payments and the account's own priced trades
// hold every unit its NSDL transaction statement moves. Plus four on Ajay's Motilal
// demat — Tatva Chintan, Kingfa, Deepak Fertilisers and Neuland — whose MOPWM rows
// no alias named and which the report now matches by name, on the one security
// whose rows hold exactly the units (Stage 10qo).
// …and four more (Stage 10qo, the second pass): Manorama Industries through its
// 1:5 split and BSE through its 2:1 bonus, once MOPWM's replay read a split or a
// bonus as the share roll does and "BSE" was a name the matcher could see; and
// Bharat's AL Trust Tamasha and Forbidden Foods off the register's payments at
// exactly the units his demat holds.
assert.equal(BOOK_RECOVERED_COSTS.length, 73 - costedAtFolio.length, "only exact owner/ISIN/quantity matches are recoverable");
const MOPWM = "source/october-2026-e/ANKITA_JAISINGHANI_FAMILY_23Oct2026131535.xlsx";
assert.equal(BOOK_RECOVERED_COSTS.filter(r => r.evidence.some(e => e.path === MOPWM)).length, 23);
// Matched by name (Stage 10qo): each says so, and each ties every unit held.
const byName = BOOK_RECOVERED_COSTS.filter(r => r.notes.some(n => /matched by name, not by an alias/.test(n)));
assert.deepEqual(byName.map(r => [r.isin, r.quantity]).sort(), [["INE00VM01036", 73770], ["INE0GK401011", 21185], ["INE118H01025", 40000],
  ["INE473D01015", 17675], ["INE501A01019", 15000], ["INE794A01010", 4625]]);
const bse = BOOK_RECOVERED_COSTS.find(r => r.isin === "INE118H01025")!;
near(bse.costBasis, 43111685.16); near(bse.realizedPnL!, 57525028.16);
assert.deepEqual(bse.heldPurchases, { first: "2023-07-19", last: "2024-10-23", lots: 2 }, "the bonus restates the lots; each keeps its date");
// Bharat's scanned HDFC Bank NSDL statement (Stage 10gk) prints the 1,01,111
// Smartworks shares his saved purchase record bought — an exact match, and the
// only one the scan adds. The row stays quantity-only: a cost values nothing.
// His AL Trust units cost what the register paid for exactly those units.
const bharat = BOOK_RECOVERED_COSTS.filter(r => r.accountId === "hdfc-bank-nsdl-demat-22025655");
assert.deepEqual(bharat.map(r => [r.isin, r.quantity, r.costBasis]).sort(), [["INE0NAZ01010", 101111, 45499950], ["INF0RLL22CH4", 5000, 500000], ["INF0RLL22PC7", 7500, 765000]]);
const icici = BOOK_POSITIONS.filter(p => p.accountId === "icici-bank-nsdl-demat-49794950");
const recovered = icici.filter(p => p.recoveredCost);
assert.equal(recovered.length, 11);
const expected: Record<string, [number, number]> = {
  INE647U01026: [94967, 93857991], INE212S01015: [180185, 176878881],
  INE12E301017: [262125, 16277250],
  INE00YJ01010: [116979, 75000350], INE1H7V01011: [59000, 10030000],
  // Sotefin Bharat: the register's 11,364 at ₹1,100 and 46,875 at ₹160, through the 10:1 bonus (Stage 10mv).
  INE12Z301012: [171879, 20000400],
  // Stage 10qo — the register's lots and the ICICI trade book, every unit witnessed by
  // the NSDL statement: ESDS's three payments; Yash's 1,38,462 less 48,250 sold; EMA's
  // 44,643 less 44,000 sold; Federal Bank's one trade-book buy; Borosil's 2,83,018
  // warrants at ₹530, converted to shares on 2 Nov 2026.
  INE0DRI01029: [330898, 52290974], INE00GK01023: [90212, 6515367.58], INE0ZOL01023: [643, 66872],
  INE171A01029: [90361, 29968197.09], INE666D01022: [283018, 149999540],
};
for (const p of recovered) {
  const [units, cost] = expected[p.isin!];
  assert.equal(p.quantity, units); near(p.costBasis, cost); near(p.avgCost, cost / units);
  assert.equal(p.currentPrice, null, "the depository's value does not establish a per-share market quote");
  assert.ok(p.marketValue > 0);
  assert.equal(p.costBasisSource, "supplementary-record");
  assert.ok(p.recoveredCost!.evidence.every(e => e.rows.length > 0 && e.sheet && e.path.startsWith("source/")));
  near(p.returnPct, fifoReturnPct(p.marketValue, cost, p.realizedPnL, p.costOfUnitsSold, p.dividendReceived)!);
}
assert.equal(BOOK_ACCOUNTS.find(a => a.accountId === recovered[0].accountId)!.asOf, "2026-11-17");
// The 17 Nov statement holds fewer EMA Partners and Yash Highvoltage shares than
// the purchase records bought. They are costed only because the ICICI trade book
// prices every share sold in between (Stage 10qo) — FIFO over those sales, never
// the old record divided down to the new count — and their realised gain is struck.
for (const [isin, units, sold] of [["INE0ZOL01023", 643, 44000], ["INE00GK01023", 90212, 48250]] as const) {
  const p = icici.find(p => p.isin === isin)!;
  assert.equal(p.quantity, units);
  assert.equal(p.recoveredCost!.cashRecord!.filter(x => x.side === "sell").length > 0, true);
  assert.ok(p.recoveredCost!.evidence.some(e => e.sheet === "order book"), "the sales are the account's own priced trades");
  assert.ok(p.realizedPnL != null && p.costOfUnitsSold! > 0, `${sold} sold: cost sold and realised gain are struck`);
}
// Borosil's 75% warrant balance has no recorded date: a cost, and no dated cash.
const borosil = icici.find(p => p.isin === "INE666D01022")!.recoveredCost!;
assert.equal(borosil.cashRecord, undefined);
assert.match(borosil.undatedPayment ?? "", /warrants at ₹530/);

const candidates = shareCandidates();
// Twelve: Bharat's Smartworks shares on his HDFC Bank NSDL statement (Stage 10gk) are the twelfth.
// Ten more since Stage 10hu: Ankita's nine bank shares and her Kaynes, costed
// from MOPWM's transaction report.
// 22 until Stage 10iw: Axis, ICICI Bank, SBI, IFB and NLC kept their recovered
// costs on the statement, and MOPWM's exchange trades sold them to nil, so the
// live layer carries them as no candidate.
// 18 until Stage 10pz: Nuvama on Ajay's Motilal demat, harvested at its 31 Oct
// 9,500 (familyDematShares) with the review's exact 1,900 → 9,500 cost; the stale
// 3,695 tape row was an unresolved split entry carrying no cost (the loop below).
// 17 since Stage 10qn: Bharat's Smartworks (INE0NAZ01010 on 22025655) was the
// twelfth candidate while the 31 Mar scan carried it quantity-only; the 14 Nov
// HDFC NSDL statement now prices it (₹511.80, marketValue ₹5.17 Cr), so it is a
// valued holding carrying its recovered cost (BOOK_RECOVERED_COSTS, asserted
// above), no longer an unpriced candidate.
// 21 since Stage 10qo: Ajay's Motilal Tatva Chintan, Kingfa, Deepak Fertilisers and
// Neuland, the live table's rows MOPWM's report costs by name — and 23 with his
// Manorama Industries (through its 1:5 split) and BSE (through its 2:1 bonus).
assert.equal(candidates.filter(p => p.recoveredCost).length, 23);
for (const isin of ["INE0GK401011", "INE473D01015", "INE501A01019", "INE794A01010", "INE00VM01036", "INE118H01025"])
  assert.ok(candidates.some(p => p.isin === isin && p.costBasis != null), `${isin} reaches the live table with its cost`);
assert.ok(!candidates.some(p => p.accountId === "hdfc-bank-nsdl-demat-22025655" && p.isin === "INE0NAZ01010"),
  "priced on the 14 Nov statement, Smartworks leaves the unpriced-candidate set");
const infinium = candidates.find(p => p.isin === "INE0MRE01011")!;
assert.equal(infinium.quantity, 8000); near(infinium.costBasis, 2646660);
near(infinium.realizedPnL, -88917.69); near(infinium.costOfUnitsSold, 330630);
// Nuvama (INE531F01023) left this set at Stage 10pz: its 31 Oct 9,500 is now harvested
// with the review's mapped lots, so it is a costed candidate above, not an unresolved split.
for (const isin of ["INE0LGX01024", "INE1CDF01017"]) {
  const p = candidates.find(p => p.isin === isin)!;
  assert.ok(p, `unresolved ${isin} stays recorded`);
  assert.equal(p.costBasis, null, "a split or demerger entry needs its original lots mapped");
}
// Kaynes' 7 July receipt was the shares Ankita already owned: the transaction
// report's two exchange purchases leave exactly the 4,875 the custodian records.
const kaynes = candidates.find(p => p.isin === "INE918Z01012")!;
near(kaynes.costBasis, 11710991);
assert.deepEqual(kaynes.recoveredCost?.heldPurchases, { first: "2022-11-24", last: "2025-12-09", lots: 2 });
assert.equal(kaynes.recoveredCost?.evidence[0].path, MOPWM);
assert.equal(kaynes.dividendReceived, null, "the report carries no cash dividends");
// Sold on 23 Sep 2026, after the 31 Jul statement: the recovered cost counts
// the sale and never applies it, and the adviser report's exchange trade
// (Stage 10iw) sells the live candidate to nil, so it is no candidate at all.
const axisCost = BOOK_RECOVERED_COSTS.find(r => r.accountId.endsWith("1201090012838316") && r.isin === "INE238A01034")!;
assert.equal(axisCost.quantity, 7300);
assert.equal(axisCost.salesAfter, 1);
assert.equal(candidates.find(p => p.isin === "INE238A01034" && p.accountId.endsWith("1201090012838316")), undefined);
// Prove the recovered lots reach the live table, survive pricing and still
// include realised FIFO gain. This feed is a test fixture, not a market quote.
const symbol = quoteSymbolFor(infinium)!;
const feed: QuoteFeed = { asOf: "2026-10-21T08:00:00Z", missing: [], pending: [], fresh: 1, stale: 0,
  quotes: { [symbol]: { price: 400, prevClose: 390, ageS: 0, source: "upstox", open: null,
    dayLow: null, dayHigh: null, low52: null, high52: null, marketCap: null, volume: null, yearChangePct: null } } };
const actions: ActionFeed = { version: 1, capturedAt: feed.asOf, requestedFrom: "2020-01-01",
  requestedTo: "2026-10-21", verifiedThrough: "2026-10-21", symbols: [symbol], isins: [infinium.isin!], sourceUrl: "test", rows: [] };
const live = depositoryShareHoldings(feed, actions, [infinium])[0];
assert.ok(live?.live); assert.equal(live.quantity, 8000); near(live.avgCost, 2646660 / 8000);
near(live.returnPct, ((3200000 - 2646660 - 88917.69) / 2977290) * 100);

const fund = (account: string, key: string) => BOOK_POSITIONS.find(p => p.accountId.endsWith(account) && p.securityKey.includes(key))!;
near(fund("15644806", "balanced").costBasis, 25000000);
near(fund("16002141", "balanced").costBasis, 15000000);
near(fund("7125255", "large").costBasis, 3360937);
const overnight = fund("15725046", "overnight");
near(overnight.costBasis, 139163.47); near(overnight.realizedPnL, 1411596.13);
near(overnight.costOfUnitsSold, 28588403.87);
near(overnight.returnPct, fifoReturnPct(overnight.marketValue, overnight.costBasis, overnight.realizedPnL,
  overnight.costOfUnitsSold, overnight.dividendReceived)!);
assert.ok(overnight.returnPct! > 5 && overnight.returnPct! < 6,
  "HPR includes the redeemed lots and original cost carried through the fund switches");
for (const p of BOOK_POSITIONS.filter(p => p.costBasis != null && p.quantity! > 0 && !p.valuedAtCost))
  assert.ok(p.avgCost != null, `${p.security} has a derivable per-unit cost`);
console.log("Recovered costs: exact quantities, March cutoff, FIFO sales, live overlay, four folios and honest unresolved balances passed");

// The live-only fund layers need the same lot recovery as the baked holdings.
const funds=[...depositoryFundHoldings(),...unpricedStatementUnits()];
// 21, and since Stage 10hq the three DSP Gold / Silver ETF lines valued across
// their 1:10 split, whose costs reconcile on the statements' own pre-split units.
// Five more since Stage 10hu, costed from MOPWM's transaction report's demat folios.
// Less any whose exact units an AMC folio now reports: the folio values those, not the demat.
const reportedByFolio=BOOK_RECOVERED_COSTS.filter(r=>r.accountId.includes('-demat-')&&BOOK_POSITIONS.some(p=>p.accountId!==r.accountId&&p.isin===r.isin&&p.quantity!=null&&Math.abs(p.quantity-r.quantity)<=.0005));
// Less any the family's 21 Oct note carries to other units (Stage 10ka): lots join on exact units only.
const carriedByNote=BOOK_RECOVERED_COSTS.filter(r=>BOOK_ADVISED_BALANCES.some(b=>b.accountId===r.accountId&&b.isin===r.isin&&Math.abs(b.recordQuantity-r.quantity)<=.0005&&Math.abs(b.quantity-r.quantity)>.0005));
// And less the balances a folio costs, whose records are gone (above), and
// those a sale the family confirmed took to nil (Stage 10ma): no longer held.
// Stage 10me: and those the report's later fund trades carried to other units, which its own FIFO costs.
const soldToNil=BOOK_RECOVERED_COSTS.filter(r=>/^INF/.test(r.isin)&&(soldSinceStatement(r.accountId,r)||rolledSinceStatement(r.accountId,r)));
assert.ok(soldToNil.some(r=>r.isin==="INF740KA1RE3")&&soldToNil.some(r=>r.isin==="INF740KA1SW3"),"DSP Silver and Gold ETF on Ankita's Motilal demat, redeemed on 13 Oct and 23 Sep 2026");
assert.equal(funds.filter(p=>p.recoveredCost).length,29-reportedByFolio.filter(r=>/^INF/.test(r.isin)).length-carriedByNote.length-costedAtFolio.length-soldToNil.length);
for (const [account, isin] of FOLIO_COSTED_DEMATS)
  assert.equal(funds.some(p=>p.accountId===account&&p.isin===isin),!costedAtFolio.some(([a,i])=>a===account&&i===isin),`${account}: the folio values its ${isin} units, not the demat`);
assert.ok(funds.every(p=>!p.depositoryUnits?.advised||!p.recoveredCost),"a balance the note carried borrows no lots recorded for other units");
assert.equal(funds.filter(p=>p.recoveredCost&&p.depositoryUnits?.unitSplit).length,3-soldToNil.filter(r=>["INF740KA1RE3","INF740KA1SW3"].includes(r.isin)).length);
const fp=(account:string,isin:string)=>funds.find(p=>p.accountId.endsWith(account)&&p.isin===isin)!;
for (const [account, first, last, lots] of [['12539150','2025-03-06','2026-03-23',4],['12838316','2025-11-06','2025-11-06',1],['12838320','2025-07-11','2025-07-11',1]] as const) {
  const p = fp(account,'INF109KC1RH9');
  assert.deepEqual(p.recoveredCost?.heldPurchases,{first,last,lots},`${account}: its own source lots date the held balance`);
  assert.equal(investedOnOf([p])?.first,first);
  assert.equal(investedOnOf([p])?.last,last);
  assert.equal(investedOnOf([p])?.payments,lots);
  assert.deepEqual(investedSpanOf(p,null),{from:first,to:last,source:'holding-record'},'the private-market date cell shares the reconciled source');
  assert.equal(investedOnOf([{...p,quantity:p.quantity!+1}]),null,'a different unit balance cannot borrow recovered dates');
  assert.equal(investedOnOf([{...p,accountId:'different-account'}]),null,'another account cannot borrow recovered dates');
  assert.equal(investedOnOf([{...p,isin:'different-isin'}]),null,'another scheme cannot borrow recovered dates');
}
// Ankita's Helios units were costed off the review on her demat (₹7,24,03,187.18)
// until her folio 10056154 reported them on 3 Nov 2026 at its own printed cost
// (Stage 10ke): the demat row gives way, the folio's figure stands.
assert.equal(funds.some(p=>p.accountId.endsWith('12838316')&&p.isin==='INF0R8701046'),!costedAtFolio.some(([a])=>a.endsWith('12838316')));
if (costedAtFolio.some(([a])=>a.endsWith('12838316'))) near(BOOK_POSITIONS.find(p=>p.accountId==='helios-mutual-fund-10056154'&&p.isin==='INF0R8701046')!.costBasis!,72400000);
else near(fp('12838316','INF0R8701046').costBasis,72403187.18);
const largeMid=fp('12539150','INF174K01LF9');
assert.equal(largeMid.quantity,34045.997);near(largeMid.costBasis,12499374.97);
assert.notEqual(largeMid.quantity,27900.484,'the separate AMC folio must not be pooled into demat lots');
const liquid=fp('32387399','INF109K01Q49');
near(liquid.costBasis,18215301.46);near(liquid.costOfUnitsSold,11783198.53);near(liquid.realizedPnL,128261.98);
near(liquid.returnPct,fifoReturnPct(liquid.marketValue,liquid.costBasis,liquid.realizedPnL,liquid.costOfUnitsSold,liquid.dividendReceived)!);
const savings=fp('12539150','INF109KA11J9');
near(savings.costBasis,9320249.865*24.98);
assert.equal(savings.realizedPnL,null);assert.equal(savings.returnPct,null);assert.ok(savings.hprUnavailableReason);
assert.equal(positionFifoReturn(savings),null);
for(const set of [[savings],[liquid,savings]]) {
  const total=fifoTotals(set);assert.equal(total.returnPct,null);assert.equal(total.gain,null);assert.equal(total.realised,null);
  assert.ok(total.costHeld!>0);assert.notEqual(total.unrealised,null);
  assert.equal(bucketBy(set,()=>"all")[0].returnPct,null);
}
assert.equal(applyFundNavs([savings])[0].returnPct,null,'a fresh NAV cannot invent missing sale proceeds');
// The review's folio closes 0.066 units short; the transaction report's demat
// folio leaves exactly the custodian's 28,067,435.434 on 31 Jul (Stage 10hu).
// Stage 10ka: the family's 21 Oct note carries the row to 2,473,221.627 units, so that record's lots no longer join it.
const moArbRecord=BOOK_RECOVERED_COSTS.find(r=>r.accountId.endsWith('12539150')&&r.isin==='INF247L01ED1')!;
near(moArbRecord.costBasis,304201613.1);assert.equal(moArbRecord.evidence[0].path,MOPWM);assert.equal(moArbRecord.quantity,28067435.434);
const moArb=fp('12539150','INF247L01ED1');
assert.equal(moArb.quantity,2473221.627);assert.equal(moArb.costBasis,null);assert.equal(moArb.recoveredCost,undefined);
// Ankita's HDFC Balanced Advantage was redeemed on 23 Sep (Stage 10me); the rule holds on the statement's units.
assert.ok(!funds.some(p=>p.accountId.endsWith('12838316')&&p.isin==='INF179K01830'),'a balance sold to nil is not held');
const hdfcUnrolled=unpricedStatementUnits(BOOK_UNVALUED_HOLDINGS,BOOK_ACCOUNTS,BOOK_POSITIONS,BOOK_ADVISED_BALANCES,[]).find(p=>p.accountId.endsWith('12838316')&&p.isin==='INF179K01830')!;
assert.equal(hdfcUnrolled.costBasis,null,'a different folio balance cannot supply cost');

// Costs can be known while a holding's current unit/price basis is unverified.
const silver=BOOK_RECOVERED_COSTS.find(r=>r.accountId.endsWith('12838316')&&r.isin==='INF740KA1RE3')!;
near(silver.costBasis,17222067.17);near(silver.realizedPnL,14667670.15);near(silver.costOfUnitsSold,14981798.27);
assert.equal(silver.quantity,123000);
// Since Stage 10hq the basis IS verified — DSP's published 1:10 split of
// 28 Aug 2026 — so the line is valued, and only on the post-split unit. Read
// without the adviser report's rolls: since Stage 10ma it is sold to nil.
assert.ok(!funds.some(p=>p.accountId===silver.accountId&&acquisitionIdentity(p).isin===silver.isin),'a balance sold to nil is not held');
const unrolled=unpricedStatementUnits(BOOK_UNVALUED_HOLDINGS,BOOK_ACCOUNTS,BOOK_POSITIONS,BOOK_ADVISED_BALANCES,[]);
const silverRow=unrolled.find(p=>p.accountId===silver.accountId&&acquisitionIdentity(p).isin===silver.isin);
assert.ok(silverRow?.depositoryUnits?.unitSplit?.statementQuantity===silver.quantity&&silverRow.quantity===silver.quantity*10,'valued only on the split-adjusted unit');
// A line whose own rate breaks that basis is refused, its cost notwithstanding.
const silverLine=BOOK_UNVALUED_HOLDINGS.find(u=>u.accountId===silver.accountId&&u.isin===silver.isin)!;
assert.equal(unpricedStatementUnits([{...silverLine,lastMovementRate:silverLine.lastMovementRate!*10}],BOOK_ACCOUNTS,BOOK_POSITIONS,BOOK_ADVISED_BALANCES,[]).length,0,'recovering cost must not bypass the valuation/unit-basis gate');

const aggregateInputs=[liquid,savings].filter(isCostedForFifo);
assert.equal(aggregateInputs.length,2,'unknown proceeds must not remove a costed holding from the FIFO pool');
const pooled=fifoTotals(aggregateInputs);assert.equal(pooled.returnPct,null);
assert.equal(realisedReason(savings),savings.hprUnavailableReason);
const absent=measuredReturn({...savings,heldSince:null},'absolute','2026-10-21');
assert.ok(!absent.shown && absent.reason===savings.hprUnavailableReason);
const grouped=measuredReturn({returnPct:null,heldSince:null,assetClass:'Mutual Fund',fifo:pooled},'absolute','2026-10-21');
assert.ok(!grouped.shown && grouped.reason===savings.hprUnavailableReason);
assert.deepEqual(holdingReturn({...savings,heldSince:null},'absolute','2026-10-21'),{kind:'absent',reason:savings.hprUnavailableReason});
