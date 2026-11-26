// THE PRIVATE MARKET TABLE'S ROWS, CHECKED AGAINST THE GENERATED BOOK.
//   npm run test:family
//
// ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
//
// *"make one consolidated structured table instead of breaking it into such
// smaller tables and parts."* The Private Market page drew one set of folios in
// five cards; `src/lib/privateBook.ts` builds that set once and every row of the
// one table is read off it. That puts FOUR claims in one module that used to be
// spread across five components, and each is the kind of thing that renders
// perfectly when it is wrong:
//
//   · the private total is the book's private side, to the rupee;
//   · the capital columns are the PRIVATE-MARKET funds' capital accounts —
//     `capitalScope`'s, the family's own placing (Stage 10bw) — never deduped,
//     each on exactly one folio, and not one public-market account among them;
//   · a fund row counts each holding once and its folios add to MORE by the
//     book's double count — the "Counted once" line — while a member row is
//     on the printed basis and the section's line takes it back;
//   · both groupings close on ONE private total.
//
// ── EVERY ANCHOR IS A SECOND PATH ───────────────────────────────────────────
//
// `BOOK_SUMMARY.privateValue` comes from `build-book.mjs`; `callTotals` from
// `capitalCalls.ts`; `privateScope`'s double count from `privateMarket.ts`. Each
// is an independent derivation of a figure this module also produces, so the
// two agreeing is a cross-check rather than a figure compared with its own
// copy. Nothing typed here would go stale on the next drop except where a
// COUNT is what a `?? 0` would move — and those are written as relations.
//
// ── AND THE BOOK NO LONGER CARRIES A DOUBLE COUNT, SO THOSE CHECKS RUN TWICE ─
//
// *"both are separate investments"* (28 Sep 2026): the two pairs this book
// counted once — 360 ONE Special Opportunities under both CRNs, Transition
// Venture Fund I under both family trusts — are each two holdings
// (`shared/separateInvestments.mjs`). So on the real book no holding is counted
// once, no capital account and no distribution letter is left out, and no
// "Counted once" line is drawn — and the checks below say exactly that. The
// count-once policy still stands for the next pair a drop brings, so every
// check that was struck on the old overlap now runs on BOTH books: the real
// one, where it must find nothing to take out, and a copy with the same two
// pairs tagged again (`taggedPairs.ts`), where it must find the ₹3.17 Cr it
// used to. Neither run implies the other: a table that stopped taking
// anything out passes the first and fails the second, and one that still took
// the pairs out fails the first.
import { BOOK_POSITIONS, BOOK_ACCOUNTS, BOOK_COMMITMENTS, BOOK_SUMMARY, BOOK_CORPORATE_ACTIONS, BOOK_REVIEW_SUPERSEDED, BOOK_REVIEW_FLOWS, BOOK_REVIEW_WRITTEN_OFF } from "@/data/glowData";
import { accountIndex } from "@/lib/accounts";
import { ownerDisplayName } from "@/lib/owners";
import { sum, currentHoldings, dedupedPositions, doubleCountedValue, isValuedAtCost } from "@/lib/analytics";
import { fundDatedRecords } from "@/lib/fundReturns";
import { privateScope, unvaluedAccounts, capitalScope, INCOME_ONLY_VIEWS } from "@/lib/privateMarket";
import { isValuedByNoStatement, unvaluedAifFolios } from "@/lib/aifCategory";
import fs from "node:fs";
import path from "node:path";
import { schemeCalls, callTotals } from "@/lib/capitalCalls";
import { bookFolios, privateBook, figuresOf, privateBookFolios, privateMultiples, writtenOffNote, weightBase, BOOK_SECTIONS, type BookFolio } from "@/lib/privateBook";
import { BRAND_NAMES, brandNameOf } from "@/lib/brandNames";
import type { SchemeCall } from "@/lib/capitalCalls";
import type { Position } from "@/lib/types";
import { withPairsTagged } from "./taggedPairs";

let fails = 0;
const ok = (name: string, pass: boolean, detail = "") => {
  if (!pass) { fails++; console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
  else console.log(`ok   ${name}${detail ? ` — ${detail}` : ""}`);
};
const eq = (name: string, got: unknown, want: unknown) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) { fails++; console.log(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
  else console.log(`ok   ${name} = ${JSON.stringify(got)}`);
};
/** To the rupee, the tolerance every reconciliation in this repo uses. */
const near = (name: string, got: number | null | undefined, want: number | null | undefined, tol = 0.01) => {
  const pass = got != null && want != null && Math.abs(got - want) <= tol;
  if (!pass) { fails++; console.log(`FAIL ${name}: got ${got} want ${want}`); }
  else console.log(`ok   ${name} = ${got}`);
};

// ── THE PAGE'S OWN INPUTS, BUILT THE WAY THE PAGE BUILDS THEM ───────────────
const accIdx = accountIndex(BOOK_ACCOUNTS);
/** Where a holding's value is struck — its own date, else its account's (re-expressed here, Stage 10fz). */
const valuedAtOf = (p: Position) => p.priceAsOf ?? BOOK_ACCOUNTS.find((a) => a.accountId === p.accountId)?.asOf ?? null;
/** The review's dated income and sale on a line, on or before that date — re-expressed, never through the module. */
const reviewAmtOf = (p: Position) => BOOK_REVIEW_FLOWS
  .filter((r) => r.accountId === p.accountId && r.securityKey === p.securityKey && r.kind !== "purchase" && r.date <= valuedAtOf(p)!)
  .reduce((t, r) => t + r.amount, 0);
/** The capital accounts ON the page — the private-market funds' — and the ones left out. */
const cap = capitalScope(BOOK_COMMITMENTS, BOOK_ACCOUNTS);
const commitments = cap.onPage;
const schemes = schemeCalls(
  commitments,
  (c) => c.name,
  (c) => (c.ownerId ? ownerDisplayName(c.ownerId) : null),
);
/** The page's build over one set of positions — the real book, or the tagged copy. */
function build(positions: Position[]) {
  const current = currentHoldings(positions);
  const folios = bookFolios({
    positions: current, allPositions: positions, accounts: BOOK_ACCOUNTS,
    commitments, accIdx, schemes, distributions: BOOK_CORPORATE_ACTIONS, reviewFlows: BOOK_REVIEW_FLOWS,
  });
  return { positions, current, folios, byFund: privateBook(folios, "fund"), byOwner: privateBook(folios, "owner"), byBrand: privateBook(folios, "brand") };
}
type Build = ReturnType<typeof build>;
const real = build(BOOK_POSITIONS);
const { current, folios, byFund, byOwner, byBrand } = real;
const taggedBook = withPairsTagged(BOOK_POSITIONS, BOOK_ACCOUNTS);
/** Every check struck on the double count runs on both, and says which run it is. */
type Run = { label: string; b: Build; overlap: boolean };
const RUNS: Run[] = [
  { label: "the book", b: real, overlap: false },
  { label: "a tagged copy", b: build(taggedBook.positions), overlap: true },
];

console.log("\n── the two books every double-count check runs on ──");
ok("the real book carries no dedupe group — both pairs are separate investments",
  BOOK_POSITIONS.every((p) => !p.dedupeGroup && !(p.alsoReportedUnder ?? []).length));
ok("…and the tagged copy re-tags every account of each pair the family named",
  taggedBook.pairsFound.length > 0 && taggedBook.pairsFound.every((x) => x.rows >= 2),
  taggedBook.pairsFound.map((x) => `${x.securityKey}: ${x.rows}`).join(", "));
near("…so on it the count-once policy takes out each pair's second statement, as dedupedPositions decides it",
  taggedBook.secondStatements, doubleCountedValue(taggedBook.positions));
ok("…which is real — the ₹3.17 Cr this page used to leave out", taggedBook.secondStatements > 1,
  `₹${(taggedBook.secondStatements / 1e7).toFixed(2)} Cr`);

console.log("\n── the private total is the book's private side ──");
{
  /**
   * The page draws CURRENT holdings — closed rows and ₹1,000 specks out — and
   * `BOOK_SUMMARY.privateValue` is struck over the whole deduped book. So the
   * relation is exact once the private value `currentHoldings` dropped is put
   * back, and that figure is DERIVED here rather than assumed to be zero: a
   * drop that brings a private speck moves both sides together.
   */
  const privAll = dedupedPositions(BOOK_POSITIONS.filter((p) => p.marketSide === "private"));
  const privNow = dedupedPositions(current.filter((p) => p.marketSide === "private"));
  const dropped = sum(privAll.map((p) => p.marketValue)) - sum(privNow.map((p) => p.marketValue));
  near("private total === BOOK_SUMMARY.privateValue less what currentHoldings drops",
    byFund.privateTotal.value, BOOK_SUMMARY.privateValue - dropped);
  /**
   * TWO BANDS CARRY A VALUE SINCE Stage 10dh: the valued funds, and the review's
   * lines held at cost, whose value is what was paid. `privateValue` is both —
   * the book's private side — and "Not valued" adds nothing. Each band is struck
   * on its own folios, so adding the two bands is a second path to the figure
   * `privateBook` takes over their union.
   */
  const bands = (byFund.sections.private.value ?? 0) + (byFund.sections.company.value ?? 0) + (byFund.sections.atCost.value ?? 0);
  near("…and privateValue is the valued funds, valued companies and at-cost bands' own consolidated values, added",
    byFund.privateValue, bands);
  near("the valued bands add to the private total (nothing unvalued adds any)", bands, byFund.privateTotal.value);
  ok("the at-cost band is real on this book — the review's lines held at what was paid",
    (byFund.sections.atCost.value ?? 0) > 1 && byFund.sections.atCost.folios > 0,
    `${byFund.sections.atCost.folios} folios · ₹${((byFund.sections.atCost.value ?? 0) / 1e7).toFixed(2)} Cr`);
  ok("the unvalued section carries NO value — absent, never a zero", byFund.sections.unvalued.value === null);
  // *"Zepto is a private market company not a fund"*: a company the review
  // values sits in the companies band, and no company stands under Private funds.
  const companyKeys = byFund.sections.company.groups.flatMap((g) => g.folios.map((f) => f.securityKey));
  ok("Zepto — a company the review values — is in the valued companies band", companyKeys.includes("zepto"), companyKeys.join(", "));
  ok("…and the Private funds band holds no company's shares",
    byFund.sections.private.groups.flatMap((g) => g.folios).every((f) => !f.position || !["Unlisted", "Equity"].includes(f.position.assetClass)));
  ok("…and nothing in the valued companies band is a fund",
    byFund.sections.company.groups.flatMap((g) => g.folios).every((f) => f.position && !["AIF", "Mutual Fund", "ETF"].includes(f.position.assetClass)));
}

function capitalColumns({ label, b, overlap }: Run) {
  console.log(`\n── the capital columns (${label}): every statement as printed, each account once with its holding ──`);
  const { current, folios, byFund, byOwner } = b;
  /**
   * PM-A2. A consolidated row counts a capital account ON THE BASIS ITS HOLDING
   * IS COUNTED. Transition Venture Fund I is one `dedupeGroup` — both family
   * trusts' statements report the same 7,500 units — so its fund row counts
   * the holding once, and it printed BOTH trusts' capital beside it: ₹3 Cr
   * committed and ₹1.5 Cr paid in over a ₹75 L cost, a row describing two
   * different sets. The printed basis still carries every statement.
   *
   * THE COUNTED SET IS DERIVED HERE BY A SECOND PATH — `dedupedPositions`,
   * which decides which member of a group every consolidated figure keeps —
   * never through `capitalCountedOnce`, the helper under test: of each group's
   * members that carry a capital account, the one kept stands for the group
   * (or, if the kept member carries none, one of the others does).
   */
  const priv = current.filter((p) => p.marketSide === "private");
  const kept = new Set(dedupedPositions(priv));
  const capitalAcc = new Set(commitments.map((c) => c.accountId));
  const leftOut = new Set<string>();
  for (const g of new Set(priv.map((p) => p.dedupeGroup).filter(Boolean))) {
    const members = priv.filter((p) => p.dedupeGroup === g && capitalAcc.has(p.accountId));
    const stand = members.find((p) => kept.has(p)) ?? members[0];
    for (const p of members) if (p !== stand) leftOut.add(p.accountId);
  }
  if (overlap) {
    ok("this copy has a capital account whose holding a second statement also reports — so the checks below have a subject",
      leftOut.size > 0, [...leftOut].join(", "));
  } else {
    eq("no capital account is left out — each separate holding's own capital counts", [...leftOut], []);
  }
  const countedSchemes = schemes.filter((s) => !leftOut.has(s.accountId));
  const printed = figuresOf(folios, false);
  const all = byFund.privateTotal;
  for (const [label, fig, ct] of [
    ["as printed", printed, callTotals(schemes)],
    ["counted once", all, callTotals(countedSchemes)],
  ] as const) {
    eq(`${label}: capital accounts`, fig.capitalAccounts, ct.count);
    near(`${label}: committed`, fig.committed, ct.committed);
    near(`${label}: called`, fig.called, ct.called);
    eq(`${label}: called covers`, fig.calledOf, ct.calledOf);
    near(`${label}: paid in`, fig.paid, ct.paid);
    eq(`${label}: paid covers`, fig.paidOf, ct.paidOf);
    near(`${label}: still to call`, fig.uncalled, ct.uncalled);
    eq(`${label}: still to call covers`, fig.uncalledOf, ct.uncalledOf);
    eq(`${label}: dated calls`, fig.calls, ct.callCount);
  }
  eq("the consolidated total names how many statements it leaves out", all.capitalAlso, leftOut.size);
  eq("…and the two add to every statement on the page", all.capitalAccounts + all.capitalAlso, commitments.length);
  // THE LOAD-BEARING GATE: a total that counted every statement would pass
  // every relation above written between its own rows — so the consolidated
  // capital must be BELOW the printed one, by exactly the left-out accounts'.
  const gone = callTotals(schemes.filter((s) => leftOut.has(s.accountId)));
  near("the consolidated committed is the printed one less the left-out accounts'",
    all.committed, (printed.committed ?? 0) - gone.committed);
  if (overlap) ok("…and the gap is real on this copy", gone.committed > 1, `₹${gone.committed}`);
  else near("…which on the book is the printed one: nothing is left out", all.committed, printed.committed);
  // THE `?? 0` TRAP, stated as the relation it breaks: every private capital
  // account prints an uncalled line on this book, so coverage is ALL of them —
  // and it must be the count of accounts that PRINT one, never the count of
  // rows. A `?? 0` would make those two the same number on any book; so the
  // count is held to the statements themselves.
  eq("still-to-call covers exactly the accounts that print it",
    printed.uncalledOf, commitments.filter((c) => c.undrawn != null).length);
  // EACH CAPITAL ACCOUNT ON EXACTLY ONE FOLIO — a commitment on two rows is
  // counted twice in every capital total, one on none is missing from them.
  const withCap = folios.filter((f) => f.capital);
  eq("capital accounts attached to folios", withCap.length, commitments.length);
  eq("…each to one folio", new Set(withCap.map((f) => f.capital!.accountId)).size, withCap.length);
  ok("…and to a folio of its own account", withCap.every((f) => f.capital!.accountId === f.accountId));
  // The same register whichever way the rows are grouped.
  near("both groupings carry the same committed", byOwner.privateTotal.committed, all.committed);
  near("both groupings carry the same paid in", byOwner.privateTotal.paid, all.paid);
  // The sections partition the register.
  near("the sections' committed add to the register's",
    sum(BOOK_SECTIONS.map((s) => byFund.sections[s].committed ?? 0)), all.committed);
  eq("…and their capital accounts",
    sum(BOOK_SECTIONS.map((s) => byFund.sections[s].capitalAccounts)), all.capitalAccounts);
}
for (const run of RUNS) capitalColumns(run);

function countedOnce({ label, b, overlap }: Run) {
  console.log(`\n── counted once, and where the two bases meet (${label}) ──`);
  const { current, byFund, byOwner } = b;
  const scope = privateScope(current, BOOK_ACCOUNTS);
  if (overlap) {
    ok("this copy carries a private holding reported twice — so the checks below have a subject",
      scope.doubleCounted > 1, `₹${scope.doubleCounted.toFixed(2)}`);
  } else {
    near("the book counts no private holding once — both pairs are separate investments", scope.doubleCounted, 0);
  }
  // FUND ROWS: each overlap line is the gap between its folios and its row.
  const fundGroups = byFund.sections.private.groups;
  for (const g of fundGroups) {
    const printed = sum(g.folios.filter((f) => f.position).map((f) => f.value ?? 0));
    const want = printed - (g.value ?? 0);
    if (want > 1) {
      ok(`${g.label}: the folios add to more than the row, by the "Counted once" line`,
        !!g.overlap && Math.abs(g.overlap.value - want) <= 0.01 && Math.abs(g.overlap.printed - printed) <= 0.01,
        `${printed.toFixed(2)} − ${(g.value ?? 0).toFixed(2)}`);
    } else {
      ok(`${g.label}: no "Counted once" line where nothing is counted twice`, g.overlap === null);
    }
  }
  // PM-A2 — EVERY COLUMN, CAPITAL INCLUDED: the folios add to the row through
  // its "Counted once" line, so a reader who adds the lines under a row gets
  // the row. Struck per column over every fund row, so a row whose capital
  // stayed on the printed basis while its holding was counted once fails here.
  for (const g of fundGroups) {
    for (const k of ["committed", "called", "paid", "uncalled"] as const) {
      const lines = sum(g.folios.map((f) => f.capital?.[k] ?? 0));
      const adjust = g.overlap?.[k] ?? 0;
      near(`${g.label}: ${k} — the folios less the Counted once line are the row`, lines - adjust, g[k] ?? 0);
    }
    // …and the row's capital is its COUNTED holding's: one basis per row.
    const heldAccounts = new Set(g.folios.filter((f) => f.position && f.counted).map((f) => f.accountId));
    const capAccounts = g.folios.filter((f) => f.capital && f.capitalCounted).map((f) => f.accountId);
    ok(`${g.label}: every capital account the row counts is a counted holding's own account`,
      capAccounts.every((a) => heldAccounts.has(a) || !g.folios.some((f) => f.accountId === a && f.position)),
      capAccounts.join(", "));
  }
  const tv = fundGroups.find((g) => g.overlap && (g.overlap.committed ?? 0) > 0);
  if (overlap) {
    ok("a fund row carries a capital adjustment on its Counted once line — the pair the family answered for",
      !!tv, tv?.label ?? "none");
  } else {
    ok("no fund row draws a Counted once line — nothing is taken out", fundGroups.every((g) => g.overlap === null),
      fundGroups.filter((g) => g.overlap !== null).map((g) => g.label).join(", "));
  }
  if (tv) {
    /**
     * OF THE PAIR, ONE STATEMENT; AND EVERY OTHER HOLDER'S OWN. Since Stage 10dh
     * the fund's row also carries a holding outside the pair — the review's
     * 2,500 units of Ankita's — so the row is not one statement's any more. What
     * must still hold is that exactly one of the PAIR's statements is counted,
     * that the capital beside it is that one's alone (a review holder's line
     * brings none), and that units and cost are the counted lines' and nothing
     * else.
     */
    const heldOnce = tv.folios.filter((f) => f.position && f.counted);
    const pair = tv.folios.filter((f) => f.position && f.alsoCount > 1);
    const pairOnce = pair.filter((f) => f.counted);
    const capOnce = tv.folios.filter((f) => f.capital && f.capitalCounted);
    ok(`${tv.label}: of the pair's statements exactly one is counted`,
      pair.length >= 2 && pairOnce.length === 1, `${pairOnce.length} of ${pair.length}`);
    ok(`${tv.label}: …the row's capital is that statement's alone`,
      capOnce.length === 1 && capOnce[0].accountId === pairOnce[0]?.accountId
      && tv.committed === capOnce[0].capital?.committed && tv.paid === capOnce[0].capital?.paid,
      `committed ${tv.committed} · paid ${tv.paid}`);
    ok(`${tv.label}: …and its units and cost are the counted lines', the pair's one among them`,
      heldOnce.includes(pairOnce[0])
      && tv.units === sum(heldOnce.map((f) => f.units ?? 0)) && tv.cost === sum(heldOnce.map((f) => f.cost ?? 0)),
      `${tv.units} units · cost ${tv.cost} over ${heldOnce.length} counted lines`);
  }
  const fundGap = sum(fundGroups.map((g) => g.overlap?.value ?? 0));
  near("the fund rows' overlap lines add to the book's double count", fundGap, scope.doubleCounted);
  // MEMBER ROWS: on the printed basis, and the section's own line takes them
  // back to the consolidated total. A per-owner figure never dedupes.
  // The two bands that carry a value — the valued funds and the review's lines
  // held at cost (Stage 10dh) — are where every private holding's value is, so
  // a member's printed rows are read over both.
  const valued = (["private", "company", "atCost"] as const).map((id) => byOwner.sections[id]);
  const lineOf = (k: "value" | "committed" | "called" | "paid" | "uncalled") =>
    sum(valued.map((s) => s.overlap?.[k] ?? 0));
  near("the member rows add to the PRINTED total",
    sum(valued.flatMap((s) => s.groups).map((g) => g.value ?? 0)), sum(scope.rows.map((p) => p.marketValue)));
  if (overlap) near("…the bands' 'Counted once' lines are the book's double count", lineOf("value"), scope.doubleCounted);
  else ok("…and no band draws a 'Counted once' line, there being nothing to take back", valued.every((s) => s.overlap == null));
  near("…and the bands less those lines are the consolidated private total",
    sum(valued.map((s) => s.value ?? 0)) - lineOf("value"), byFund.privateTotal.value);
  for (const id of ["private", "company", "atCost"] as const) {
    for (const k of ["committed", "called", "paid", "uncalled"] as const) {
      near(`…in the capital columns too: the member ${id} band's ${k} less its line is the fund band's`,
        (byOwner.sections[id][k] ?? 0) - (byOwner.sections[id].overlap?.[k] ?? 0), byFund.sections[id][k] ?? 0);
    }
  }
  // BOTH GROUPINGS CLOSE ON ONE TOTAL, field by field.
  for (const k of ["value", "cost", "pnl", "committed", "called", "paid", "uncalled"] as const) {
    near(`both groupings close on the same private ${k}`, byOwner.privateTotal[k], byFund.privateTotal[k]);
  }
  // THE LOAD-BEARING GATE: a table that summed every statement would pass
  // every relation above that is written between its own rows — so the
  // consolidated total must be BELOW the printed one, by exactly the gap.
  near("the consolidated private total is the printed one less the double count",
    byFund.privateTotal.value, sum(scope.rows.map((p) => p.marketValue)) - scope.doubleCounted);
}
for (const run of RUNS) countedOnce(run);

console.log("\n── by brand: one row per brand, on the fund grouping's basis ──");
{
  const gs = BOOK_SECTIONS.flatMap((s) => byBrand.sections[s].groups);
  const seen = gs.flatMap((g) => g.folios);
  ok("every brand row is a brand row", gs.every((g) => g.kind === "brand"));
  ok("the brand rows partition the folios — each once, none dropped",
    seen.length === folios.length && new Set(seen).size === folios.length,
    `${seen.length} of ${folios.length}`);
  for (const k of ["value", "cost", "committed", "paid", "uncalled"] as const) {
    near(`by brand closes on the fund grouping's private ${k}`, byBrand.privateTotal[k], byFund.privateTotal[k]);
    for (const s of BOOK_SECTIONS)
      near(`…and the ${s} section's ${k}`, byBrand.sections[s][k] ?? 0, byFund.sections[s][k] ?? 0);
  }
  const rowsOf = (re: RegExp) => gs.filter((g) => g.folios.some((f) => re.test(f.fundName)));
  for (const re of [/drink\s*prime|waterwala/i, /blue\s*ashva/i]) {
    const rows = rowsOf(re);
    ok(`${re.source}: its lines are one brand row`, rows.length === 1,
      `${rows.length} rows: ${rows.map((g) => g.label).join(" | ")}`);
  }
  const collab = rowsOf(/collabmates/i), karban = rowsOf(/karban/i);
  ok("Collabmates and Karban stay two brands",
    collab.length > 0 && karban.length > 0 && !collab.some((g) => karban.includes(g)));
  ok("there are no more brand rows than fund rows",
    gs.length <= BOOK_SECTIONS.flatMap((s) => byFund.sections[s].groups).length,
    `${gs.length} brands`);

  // ── EVERY LINE IS MAPPED TO ITS BRAND (Stage 10eh) ──
  //   "search for every entity and check what the brand name is. If it's the
  //    same, then write the same … Make sure you dont miss out on any"
  const unmapped = [...new Set(folios.filter((f) => !brandNameOf(f.fundKey)).map((f) => `${f.fundKey} (${f.fundName})`))];
  ok("every private-market line has a BRAND_NAMES entry", unmapped.length === 0, unmapped.join("; "));
  ok("every brand row is mapped and names its legal entity",
    gs.every((g) => g.brand?.basis != null && g.brand.legal.length > 0),
    gs.filter((g) => g.brand?.basis == null || !g.brand.legal.length).map((g) => g.label).join("; "));
  const entries = Object.entries(BRAND_NAMES);
  const badSource = entries.filter(([, n]) => n.source.some((u) => {
    if (u.startsWith("statement:")) return !fs.existsSync(path.join(process.cwd(), "public/audit", u.slice("statement:".length), "document.json"));
    return !/^https:\/\/[^\s/]+\.[^\s/]+\//.test(u);
  }));
  ok("every source is a web page or one of the family's own statements in the archive", badSource.length === 0,
    badSource.map(([k]) => k).join("; "));
  ok("a brand that is not the entity's own name cites where the two are tied",
    entries.every(([, n]) => n.basis !== "cited" || n.source.some((u) => u.startsWith("https://"))),
    entries.filter(([, n]) => n.basis === "cited" && !n.source.some((u) => u.startsWith("https://"))).map(([k]) => k).join("; "));
  ok("a brand that is its entity's own name shows a source for the entity",
    entries.every(([, n]) => n.basis !== "own-name" || n.source.length > 0),
    entries.filter(([, n]) => n.basis === "own-name" && !n.source.length).map(([k]) => k).join("; "));
  const labelOf = (re: RegExp) => gs.filter((g) => g.folios.some((f) => re.test(f.fundName))).map((g) => g.label);
  ok("Assetgro Fintech is the StockGro row (the family's own example)",
    labelOf(/assetgro/i).join() === "StockGro"
      && !!gs.find((g) => g.label === "StockGro")?.brand?.legal.some((l) => /^Assetgro Fintech Private Limited/.test(l)),
    labelOf(/assetgro/i).join());
  ok("no brand row is labelled with the legal name it maps away from",
    !gs.some((g) => g.brand?.basis === "cited" && g.brand.legal.includes(g.label)));
}

console.log("\n── by legal name: one row per company or fund (Stage 10es) ──");
{
  //   "In the by legal name tab we will show companies by their legal name, in
  //    by brand tab we will group companies by same brand name."
  const gs = BOOK_SECTIONS.flatMap((s) => byFund.sections[s].groups);
  const seen = gs.flatMap((g) => g.folios);
  ok("the legal-name rows partition the folios — each once, none dropped",
    seen.length === folios.length && new Set(seen).size === folios.length, `${seen.length} of ${folios.length}`);
  ok("every row is labelled with the legal entity BRAND_NAMES writes for each of its lines",
    gs.every((g) => g.folios.every((f) => brandNameOf(f.fundKey)?.legal === g.label)),
    gs.filter((g) => g.folios.some((f) => brandNameOf(f.fundKey)?.legal !== g.label)).map((g) => g.label).join("; "));
  for (const s of BOOK_SECTIONS) {
    const labels = byFund.sections[s].groups.map((g) => g.label);
    ok(`…and each legal entity is one row in the ${s} section`, new Set(labels).size === labels.length,
      labels.filter((l, i) => labels.indexOf(l) !== i).join("; "));
  }
  const rowsOf = (re: RegExp) => gs.filter((g) => g.folios.some((f) => re.test(f.fundName)));
  const dp = rowsOf(/drink\s*prime/i);
  ok("DrinkPrime's sellers are one Waterwala Labs row", dp.length === 1 && dp[0].label === "Waterwala Labs Private Limited"
    && new Set(dp[0].folios.map((f) => f.fundKey)).size > 1, dp.map((g) => g.label).join(" | "));
  ok("…which keys on the entity and links no one line's page", !!dp[0] && dp[0].key.startsWith("legal:") && dp[0].securityKey === null);
  ok("a row holding one line keys on that line, as the fund row always has",
    gs.filter((g) => new Set(g.folios.map((f) => f.fundKey)).size === 1).every((g) => g.key === g.folios[0].fundKey));
  ok("Blue Ashva's two vehicles stay two legal entities", rowsOf(/blue\s*ashva/i).length === 2);
  ok("Assetgro Fintech is its own legal name, with StockGro the brand behind it",
    rowsOf(/assetgro/i).length === 1 && rowsOf(/assetgro/i)[0].label === "Assetgro Fintech Private Limited"
      && !!rowsOf(/assetgro/i)[0].brand?.brands.includes("StockGro"));
  for (const k of ["value", "cost", "committed", "paid", "uncalled"] as const)
    near(`by legal name closes on by brand's private ${k}`, byFund.privateTotal[k], byBrand.privateTotal[k]);
}

console.log("\n── the two sections ──");
{
  const un = unvaluedAccounts(BOOK_ACCOUNTS, BOOK_POSITIONS, commitments).filter((u) => u.side === "private");
  const unFolios = byFund.sections.unvalued.groups.flatMap((g) => g.folios);
  /**
   * A-15 — "VALUED BY NO STATEMENT" IS ONE SET, and the AIF drill-down and this
   * page list it by one definition (`isValuedByNoStatement`). The two pages said
   * 10 and 9 while the truth was 7: an income-only folio's units ARE valued, under
   * another account, and a redeemed one holds nothing to value. The set is
   * DERIVED here by a second path — an account holding no position at all whose
   * own capital account records capital drawn — never through that predicate.
   */
  const drawnNothingHeld = BOOK_ACCOUNTS.filter((a) =>
    !BOOK_POSITIONS.some((p) => p.accountId === a.accountId)
    && BOOK_COMMITMENTS.some((c) => c.accountId === a.accountId && (c.drawn ?? 0) > 0)
    && commitments.some((c) => c.accountId === a.accountId));
  eq("the unvalued section holds exactly the private accounts nothing values (A-15)",
    unFolios.map((f) => f.accountId).sort(), drawnNothingHeld.map((a) => a.accountId).sort());
  /**
   * AND ON THIS BOOK THAT SET IS EMPTY, WHICH IS A FACT TO STATE RATHER THAN A
   * CHECK THAT PASSES OVER NOTHING. The accounts no STATEMENT values — India
   * SME's three folios and Sky Capital's four, which print a commitment and no
   * NAV — each carry the family's consolidated review's line since Stage 10dh,
   * valued or held at what was paid. So the set is derived twice: the accounts
   * whose statements value nothing, and of those the ones the review leaves
   * without a line — which must be the section. An account whose statement DID
   * value its holding before the review's line superseded it (Baring, both
   * Transition trusts) is not one of them: `BOOK_REVIEW_SUPERSEDED` records the
   * statement's own row as a valued position.
   */
  const statementValued = new Set(BOOK_REVIEW_SUPERSEDED.filter((x) => x.kind === "position").map((x) => x.accountId));
  const noStatementValue = BOOK_ACCOUNTS.filter((a) => !statementValued.has(a.accountId)
    && !BOOK_POSITIONS.some((p) => p.accountId === a.accountId && !p.review)
    && BOOK_COMMITMENTS.some((c) => c.accountId === a.accountId && (c.drawn ?? 0) > 0)
    && commitments.some((c) => c.accountId === a.accountId));
  ok("this book has private accounts no statement values — so the derivation has a subject",
    noStatementValue.length > 0, noStatementValue.map((a) => a.accountId).join(", "));
  eq("…and the unvalued section is exactly those the review gives no line",
    noStatementValue.filter((a) => !BOOK_POSITIONS.some((p) => p.accountId === a.accountId && p.review))
      .map((a) => a.accountId).sort(),
    unFolios.map((f) => f.accountId).sort());
  const withPositions = new Set(BOOK_POSITIONS.map((p) => p.accountId));
  const drill = unvaluedAifFolios(BOOK_ACCOUNTS, withPositions, new Map());
  eq("…the same set the AIF drill-down names", drill.map((f) => f.accountId).sort(), unFolios.map((f) => f.accountId).sort());
  ok("…every one of them marked as a fund that publishes no NAV — the one definition both pages read",
    unFolios.every((f) => f.status === "no-nav") && drawnNothingHeld.every((a) => isValuedByNoStatement(a)));
  // THE INCOME-ONLY FOLIOS ARE LINES OF THE ROW WHOSE UNITS THEY REPORT.
  const incomeOnly = un.filter((u) => u.kind === "income-only").map((u) => u.account.accountId).sort();
  const views = folios.filter((f) => f.viewOf);
  ok("this book carries income-only folios — so the fold below has a subject", incomeOnly.length > 0, incomeOnly.join(", "));
  eq("every income-only folio is folded under the holding it reports", views.map((f) => f.accountId).sort(), incomeOnly);
  ok("…each naming the account whose line values its units, a line of the same fund in the same row",
    views.every((f) => folios.some((x) => x.accountId === f.viewOf && x.position && x.fundKey === f.fundKey && x.section === f.section)));
  ok("…and carrying no holding figure, so nothing is counted twice",
    views.every((f) => f.position === null && f.value === null && f.units === null && f.cost === null && !f.counted));
  /**
   * THE JOIN IS A COMMITTED TABLE, SO IT IS HELD TO THE PAPER. `INCOME_ONLY_VIEWS`
   * names each income-only folio's fund; what licenses it is the statement of
   * earnings' own unit count, which must be the valued holding's to the unit —
   * read here off the ARCHIVE, never off the table.
   */
  const docOf = (key: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/audit", key, "document.json"), "utf8"));
  const auditDirs = fs.readdirSync(path.join(process.cwd(), "public/audit"));
  /**
   * Half the last decimal the coarser document prints: the letters print units
   * to three decimals, and the family's consolidated review — which values the
   * 360 ONE holding since Stage 10dh — prints them to two (9,90,429.68 against
   * 9,90,429.684). Re-expressed here rather than imported from the join it
   * checks.
   */
  const unitsMeet = (p: Position, u: number) => p.quantity != null && Math.abs(p.quantity - u) < (p.review ? 0.005 : 0.0005);
  for (const v of INCOME_ONLY_VIEWS) {
    const acc = BOOK_ACCOUNTS.find((a) => a.accountId === v.accountId);
    const earn = auditDirs.filter((d) => acc && d.includes(`-${acc.accountNo}-`) && d.endsWith("statement-of-earnings"));
    const units = earn.map((d) => docOf(d).aifEarnings?.units).filter((u): u is number => typeof u === "number");
    ok(`${v.accountId}: the statement of earnings prints the units the join table commits`,
      units.length > 0 && units.every((u) => Math.abs(u - v.units) < 0.0005), units.join(", "));
    const valued = BOOK_POSITIONS.filter((p) => p.securityKey === v.securityKey && p.accountId !== v.accountId
      && accIdx.get(p.accountId)?.ownerId === acc?.ownerId);
    ok(`${v.accountId}: …and the same member's valued holding of that fund carries the same units`,
      valued.some((p) => unitsMeet(p, v.units)), valued.map((p) => `${p.accountId} ${p.quantity}${p.review ? " (review)" : ""}`).join("; "));
  }
  ok("…each with no holding and no value",
    unFolios.every((f) => f.position === null && f.value === null && f.units === null && f.cost === null));
  ok("…and each keeps the book's own reason for it", unFolios.every((f) => f.status !== "valued"));
  const redeemed = unFolios.filter((f) => f.status === "redeemed");
  eq("redeemed-to-nil folios are named as such, not as missing", redeemed.length,
    un.filter((u) => u.kind === "redeemed").length);
  // THE PUBLIC-MARKET FUNDS' CAPITAL ACCOUNTS ARE ON NO ROW. This table carried
  // them in a closed section of their own until the family placed each fund
  // (Stage 10bw): *"private market fund needs to be here in private market
  // only"*. So not one of `capitalScope`'s left-out accounts may reach a folio —
  // and the set must be non-empty on this book, or the check asserts nothing.
  ok("this book has capital accounts in public-market funds — so the check below has a subject",
    cap.elsewhere.length > 0, `${cap.elsewhere.length}`);
  const out = new Set(cap.elsewhere.map((x) => x.commitment.accountId));
  ok("…and not one of them is on any folio of this table",
    folios.every((f) => !out.has(f.accountId)));
  ok("…each is on the listed side or on neither, never the private one",
    cap.elsewhere.every((x) => x.side !== "private"));
  eq("…and the page's accounts and the left-out ones are the whole register",
    commitments.length + cap.elsewhere.length, BOOK_COMMITMENTS.length);
  ok("every folio on the table is a private fund's — its holding on the private side, or an account whose fund is",
    folios.every((f) => (f.position ? f.position.marketSide === "private"
      : f.viewOf ? f.section === "private" : f.section === "unvalued")));
  // Every current PRIVATE holding lands in exactly one folio with its holding;
  // nothing outside the private side carries one.
  eq("every private statement line is exactly one folio carrying its holding",
    folios.filter((f) => f.position).length, current.filter((p) => p.marketSide === "private").length);
}

function paidBack({ label, b, overlap }: Run) {
  console.log(`\n── what the funds paid back (${label}): each distribution once, on its own paper's basis (B-10, Stage 10fz) ──`);
  const { current, folios, byFund } = b;
  /**
   * DERIVED BY A SECOND PATH. A capital account's distribution is its printed
   * `distributed`, else its non-equalisation payouts, gross — re-expressed here,
   * never read through `distributionOf`. A letter's is `BOOK_CORPORATE_ACTIONS`'
   * own amount. A line the family's consolidated review values AND dates is
   * paid back by the review's own rows (Stage 10fz): its income and sale rows on
   * or before the review's value date — and then its capital account's figure
   * and its income-only views' letters are that same cash and count nowhere.
   * "Once" is struck the way every consolidated figure is: of a dedupe group's
   * members, the one `dedupedPositions` keeps stands for the group.
   */
  const capDist = (c: (typeof commitments)[number]) => c.distributed != null ? c.distributed
    : c.payouts == null ? null
    : c.payouts.filter((p) => p.kind !== "equalisation").reduce((t, p) => t + p.gross, 0);
  const priv = current.filter((p) => p.marketSide === "private");
  const kept = new Set(dedupedPositions(priv));
  const rowsOf = (p: Position) => BOOK_REVIEW_FLOWS.filter((r) => r.accountId === p.accountId && r.securityKey === p.securityKey);
  const reviewDated = priv.filter((p) => p.review && rowsOf(p).length > 0 && valuedAtOf(p));
  const reviewAmt = (p: Position) => rowsOf(p).filter((r) => r.kind !== "purchase" && r.date <= valuedAtOf(p)!).reduce((t, r) => t + r.amount, 0);
  const reviewAcc = new Set(reviewDated.map((p) => p.accountId));
  const capitalAcc = new Set(commitments.map((c) => c.accountId));
  const capLeft = new Set<string>();
  for (const g of new Set(priv.map((p) => p.dedupeGroup).filter(Boolean))) {
    const members = priv.filter((p) => p.dedupeGroup === g && capitalAcc.has(p.accountId));
    const stand = members.find((p) => kept.has(p)) ?? members[0];
    for (const p of members) if (p !== stand) capLeft.add(p.accountId);
  }
  // A capital account whose holding the review pays back reports nothing of its own.
  const capRows = commitments.filter((c) => !reviewAcc.has(c.accountId));
  const letters = BOOK_CORPORATE_ACTIONS.filter((x) => x.kind === "distribution" && x.amount != null
    && INCOME_ONLY_VIEWS.some((v) => v.accountId === x.accountId));
  ok("this book carries a distribution letter on an income-only folio — so the fold's distribution has a subject",
    letters.length > 0, letters.map((x) => `${x.accountId} ₹${x.amount}`).join("; "));
  /** The valued holding a letter's view is of — same owner, the join table's fund. */
  const viewHolding = (accountId: string) => {
    const v = INCOME_ONLY_VIEWS.find((x) => x.accountId === accountId);
    const acc = BOOK_ACCOUNTS.find((a) => a.accountId === accountId);
    return priv.filter((p) => p.securityKey === v?.securityKey && accIdx.get(p.accountId)?.ownerId === acc?.ownerId);
  };
  const onReview = (accountId: string) => viewHolding(accountId).some((p) => reviewDated.includes(p));
  const liveLetters = letters.filter((x) => !onReview(x.accountId));
  const viewKept = (accountId: string) => viewHolding(accountId).some((p) => kept.has(p));
  ok("on the book every letter is a payment the review's rows on its valued line carry — so the supersession has a subject",
    letters.every((x) => onReview(x.accountId)), letters.map((x) => `${x.accountId}: ${onReview(x.accountId)}`).join("; "));
  ok("…each letter's amount is an income row on that valued line, to the rupee",
    letters.every((x) => viewHolding(x.accountId).some((p) => rowsOf(p).some((r) => r.kind === "income" && Math.abs(r.amount - x.amount!) <= 1))));
  const printedWant = sum(capRows.map((c) => capDist(c) ?? 0)) + sum(liveLetters.map((x) => x.amount!))
    + sum(reviewDated.map(reviewAmt));
  const onceWant = sum(capRows.filter((c) => !capLeft.has(c.accountId)).map((c) => capDist(c) ?? 0))
    + sum(liveLetters.filter((x) => viewKept(x.accountId)).map((x) => x.amount!))
    + sum(reviewDated.filter((p) => kept.has(p)).map(reviewAmt));
  near("counted once: every counted capital account's, each holding's live letter once, and each kept review line's dated income and sale",
    byFund.privateTotal.distributed, onceWant);
  near("as printed: every statement's, every live letter's and every review line's", figuresOf(folios, false).distributed, printedWant);
  // THE ONE BUILD BOTH PAGES READ — Private Market's table and Morning CIO's
  // Distributions tile — with the review's rows DEFAULTED, so Morning CIO's
  // two-argument call counts the review lines exactly as the page does.
  const shared = privateBookFolios({ positions: b.positions, accounts: BOOK_ACCOUNTS, commitments: BOOK_COMMITMENTS }, BOOK_CORPORATE_ACTIONS);
  near("…and the one build Morning CIO's tile and this page both read counts the same, once",
    figuresOf(shared.folios, true).distributed, onceWant);
  const reviewGone = sum(reviewDated.filter((p) => !kept.has(p)).map(reviewAmt));
  const capGone = sum(capRows.filter((c) => capLeft.has(c.accountId)).map((c) => capDist(c) ?? 0));
  const leftLetters = sum(liveLetters.filter((x) => !viewKept(x.accountId)).map((x) => x.amount!));
  near("the two bases differ by exactly what the consolidated total leaves out",
    printedWant - onceWant, leftLetters + capGone + reviewGone);
  if (overlap) ok("…and the gap is the second statement's review rows, real on this copy", reviewGone > 1, `₹${reviewGone}`);
  else eq("…which on the book is nothing: every line is its own holding's", [leftLetters, capGone, reviewGone], [0, 0, 0]);
  ok("each folio says its basis: the review's rows on a line the review dates, a letter on a live view, else its capital account",
    folios.filter((f) => f.distributed != null).every((f) => f.distributedBasis === (
      f.position && reviewDated.includes(f.position) ? "review" : f.viewOf ? "letter" : "capital-account")));
  const superseded = folios.filter((f) => f.viewOf && f.letterOnReview != null);
  ok("a view whose letter the review carries reports nothing, is in no coverage count, and names the line that counts it",
    superseded.length === new Set(letters.map((x) => x.accountId)).size
    && superseded.every((f) => f.distributed === null && !f.reportsDistribution
      && folios.some((x) => x.accountId === f.distributionCountedAs && x.distributedBasis === "review" && x.fundKey === f.fundKey)));
  ok("the folio left out names the folio that stands for it",
    folios.filter((f) => f.distributed != null && !f.distributionCounted)
      .every((f) => folios.some((x) => x.accountId === f.distributionCountedAs && x.distributionCounted && x.fundKey === f.fundKey)));
  ok("equalisation is in no capital account's distribution figure",
    commitments.every((c) => c.distributed != null || c.payouts == null
      || Math.abs((capDist(c) ?? 0) - c.payouts.filter((p) => p.kind === "income" || p.kind === "capital").reduce((t, p) => t + p.gross, 0)) <= 0.01));
  eq("coverage: the accounts that report one, of those that could",
    [byFund.privateTotal.distributedOf, byFund.privateTotal.distributionAccounts],
    [capRows.filter((c) => !capLeft.has(c.accountId) && capDist(c) != null).length
      + new Set(liveLetters.filter((x) => viewKept(x.accountId)).map((x) => x.accountId)).size
      + reviewDated.filter((p) => kept.has(p)).length,
    capRows.filter((c) => !capLeft.has(c.accountId)).length
      + new Set(liveLetters.filter((x) => viewKept(x.accountId)).map((x) => x.accountId)).size
      + reviewDated.filter((p) => kept.has(p)).length]);
  /**
   * ILPA: DISTRIBUTIONS TO DATE ARE THE CASH THE MONEY-WEIGHTED RETURN COUNTS.
   * Every review-basis folio's figure must be its own XIRR record's paid-back
   * cash — `fundDatedRecords` over that one holding — to the rupee. A table that
   * read the capital account or the letters for a review line fails here.
   */
  const rf = folios.filter((f) => f.distributedBasis === "review");
  ok("review lines are paid back by the review on this build", rf.length > 0, `${rf.length}`);
  for (const f of rf) {
    const d = fundDatedRecords([f.position!], commitments, BOOK_REVIEW_FLOWS, accIdx, (n) => `₹${n}`, (s) => s).get(f.position!.securityKey);
    if (d && !d.gap) near(`${f.accountId}: its distribution is the cash its own XIRR counts`, f.distributed, d.paidOut);
    else ok(`${f.accountId}: its distribution is the review's dated income and sale (its XIRR is refused: ${d?.gap ?? "no record"})`,
      Math.abs((f.distributed ?? -1) - reviewAmt(f.position!)) <= 0.01);
  }
}
for (const run of RUNS) paidBack(run);

console.log("\n── the funds the audit named (Stage 10fz): before → after ──");
{
  const by = (acct: string) => folios.find((f) => f.accountId === acct && f.position);
  const one = ["360-one-private-wealth-37702", "360-one-private-wealth-60117"].map(by);
  ok("360 ONE's two CRN lines are on the table", one.every(Boolean));
  for (const f of one) {
    const rows = BOOK_REVIEW_FLOWS.filter((r) => r.accountId === f!.accountId && r.securityKey === f!.fundKey);
    const income = rows.filter((r) => r.kind === "income").reduce((t, r) => t + r.amount, 0);
    const sale = rows.filter((r) => r.kind === "sale").reduce((t, r) => t + r.amount, 0);
    near(`${f!.accountId}: paid back = the review's income and sale proceeds (was the 18 May letter alone)`, f!.distributed, income + sale);
    ok(`${f!.accountId}: …which is more than the letter it replaces`, (f!.distributed ?? 0) > 715619 + 1, `₹${f!.distributed}`);
    const u = f!.reviewDistribution?.units;
    ok(`${f!.accountId}: the units the review's rows do not move are carried, to be named`,
      !!u && Math.abs(u.bought - u.sold - u.held) > 1, u ? `${u.bought} − ${u.sold} vs ${u.held}` : "none");
  }
  const sme = folios.filter((f) => f.position && f.fundKey === "india-sme-investments-fund-ii-class-a2");
  ok("India SME Fund II's three folios are paid back by the review (each was absent)",
    sme.length === 3 && sme.every((f) => f.distributedBasis === "review" && f.distributed != null));
  near("…and add to the review's dated income on them",
    sum(sme.map((f) => f.distributed ?? 0)),
    BOOK_REVIEW_FLOWS.filter((r) => r.securityKey === "india-sme-investments-fund-ii-class-a2" && r.kind !== "purchase").reduce((t, r) => t + r.amount, 0));
  const baring = by("baring-private-equity-india-fund-AIFM_BPEPF6_0584");
  const bc = BOOK_COMMITMENTS.find((c) => c.accountId === "baring-private-equity-india-fund-AIFM_BPEPF6_0584");
  ok("Baring is paid back by the review — the record its XIRR is struck on", baring?.distributedBasis === "review");
  eq("…and the capital account's own figure and equalisation ride beside it, to be named where they disagree",
    [baring?.reviewDistribution?.statement, baring?.reviewDistribution?.statementEqualisation],
    [bc?.payouts?.filter((p) => p.kind !== "equalisation").reduce((t, p) => t + p.gross, 0),
      bc?.payouts?.filter((p) => p.kind === "equalisation").reduce((t, p) => t + p.gross, 0)]);
  ok("…and they do disagree on this book", Math.abs((baring?.reviewDistribution?.statement ?? 0) - (baring?.distributed ?? 0)) > 1);
  // WITHOUT THE REVIEW'S ROWS THE TABLE IS WHAT IT WAS — the regression the
  // finding measured: 6 of 13 accounts and the letters' ₹14.31 L for 360 ONE.
  const before = bookFolios({ positions: current, allPositions: BOOK_POSITIONS, accounts: BOOK_ACCOUNTS, commitments, accIdx, schemes, distributions: BOOK_CORPORATE_ACTIONS });
  const bt = figuresOf(before, true), at = byFund.privateTotal;
  ok("with no review rows no folio is paid back by the review", before.every((f) => f.distributedBasis !== "review"));
  ok("…and the review rows move the total up and its coverage to every account that could report one",
    (at.distributed ?? 0) > (bt.distributed ?? 0) && at.distributedOf === at.distributionAccounts && bt.distributedOf < bt.distributionAccounts,
    `₹${bt.distributed} (${bt.distributedOf} of ${bt.distributionAccounts}) → ₹${at.distributed} (${at.distributedOf} of ${at.distributionAccounts})`);

  // ── DPI / RVPI / TVPI, by a second path ──
  // VANTAGE OAK (Stage 10lb), and AL TRUST's Forbidden Foods and Tamasha RUVs
  // (Stage 10qn, valued on Bharat's 14 Nov HDFC NSDL statement but written off by
  // the review in 2020, so no capital account or review row records what was paid
  // in), are in the band, so the book's multiple is REFUSED naming each — the
  // family chose that over leaving them off this page. The arithmetic is checked
  // on the band without them; the day any of their paid-in lands, this must fail.
  const noPaidIn = new Set(["vof-i-class-a2", "al-trust-forbidden-foods-restricted-transferability", "al-trust-tamasha-fc-restricted-transferability"]);
  const onBook = privateMultiples(folios);
  ok("the book's multiple is refused, naming only the holdings no document records a paid-in for",
    onBook.tvpi == null && onBook.dpi == null && onBook.missing.length > 0
      && onBook.missing.every((x) => noPaidIn.has(x.folio.securityKey ?? "") && x.why.length > 0),
    onBook.missing.map((x) => `${x.folio.accountId}: ${x.why}`).join("; "));
  const counted = folios.filter((f) => !noPaidIn.has(f.securityKey ?? ""));
  const mult = privateMultiples(counted);
  const band = counted.filter((f) => (f.section === "private" || f.section === "company") && f.position && f.counted && !isValuedAtCost(f.position));
  const paidInOf = (f: BookFolio) => {
    const at = valuedAtOf(f.position!)!;
    if (f.distributedBasis === "review") return BOOK_REVIEW_FLOWS.filter((r) => r.accountId === f.accountId && r.securityKey === f.fundKey && r.kind === "purchase" && r.date <= at).reduce((t, r) => t + r.amount, 0);
    const c = BOOK_COMMITMENTS.find((x) => x.accountId === f.accountId)!;
    return c.calls.filter((k) => k.date <= at).reduce((t, k) => t + k.amount, 0);
  };
  const distOf = (f: BookFolio) => {
    const at = valuedAtOf(f.position!)!;
    if (f.distributedBasis === "review") return reviewAmtOf(f.position!);
    const c = BOOK_COMMITMENTS.find((x) => x.accountId === f.accountId)!;
    return (c.payouts ?? []).filter((p) => p.kind !== "equalisation" && p.date <= at).reduce((t, p) => t + p.gross, 0);
  };
  ok("every holding of the Private funds and valued companies bands can say what went in and came back, so the multiple is struck",
    mult.tvpi != null && mult.missing.length === 0 && mult.parts.length === band.length,
    mult.missing.map((x) => `${x.folio.accountId}: ${x.why}`).join("; "));
  const pIn = sum(band.map(paidInOf)), pOut = sum(band.map(distOf)), nav = sum(band.map((f) => f.value ?? 0));
  near("paid in", mult.paidIn, pIn);
  near("paid back by each value date", mult.distributed, pOut);
  near("value", mult.value, nav);
  near("DPI = paid back ÷ paid in", mult.dpi, pOut / pIn, 1e-9);
  near("RVPI = value ÷ paid in", mult.rvpi, nav / pIn, 1e-9);
  near("TVPI = DPI + RVPI", mult.tvpi, (pOut + nav) / pIn, 1e-9);
  ok("a payout after its holding's value date is left out — it is inside that value (Neo Infra's 9 Jul payment)", mult.afterValuation > 1, `₹${mult.afterValuation}`);
  ok("no line held at cost is in it — their RVPI would be 1.0× by construction", mult.parts.every((x) => !isValuedAtCost(x.folio.position!)) && mult.atCost.holdings > 0);
  const refused = privateMultiples(before);
  ok("without the review's rows the multiple is refused, naming each holding that stops it",
    refused.tvpi == null && refused.dpi == null && refused.missing.length > 0 && refused.missing.every((x) => x.why.length > 0),
    refused.missing.map((x) => x.folio.accountId).join(", "));
}

console.log("\n── the review's write-offs are named wherever the private book is summed (Stage 10fz) ──");
{
  const note = writtenOffNote(BOOK_REVIEW_WRITTEN_OFF, false);
  ok("the review writes off investments on this book", BOOK_REVIEW_WRITTEN_OFF.length > 0, `${BOOK_REVIEW_WRITTEN_OFF.length}`);
  ok("the note counts them and names every one", note.includes(`${BOOK_REVIEW_WRITTEN_OFF.length} private investments`)
    && BOOK_REVIEW_WRITTEN_OFF.every((w) => note.includes(w.security.trim())));
  ok("…and says their capital is in no return — never a ₹0", /in no return/.test(note) && !/₹/.test(note));
  const scoped = writtenOffNote(BOOK_REVIEW_WRITTEN_OFF, true);
  ok("a member's view names none of them — the review names no holder", BOOK_REVIEW_WRITTEN_OFF.every((w) => !scoped.includes(w.security.trim())) && /no holder/.test(scoped));
  eq("no write-offs, no note", writtenOffNote([], false), "");
}

console.log("\n── units never add across funds ──");
{
  // A band holding ONE company (the valued companies band: Zepto alone) is that
  // company's own count; a band across several funds carries none.
  const fundsIn = (s: (typeof BOOK_SECTIONS)[number]) => new Set(byFund.sections[s].groups.flatMap((g) => g.folios.map((f) => f.fundKey))).size;
  ok("no band across several funds, and no total, carries a unit count",
    BOOK_SECTIONS.filter((s) => fundsIn(s) > 1).every((s) => byFund.sections[s].units === null)
    && byFund.privateTotal.units === null);
  const multi = byFund.sections.private.groups.filter((g) => g.folios.filter((f) => f.position).length > 1);
  ok("a fund row held in several folios adds the units it counts",
    multi.length > 0 && multi.every((g) => g.units != null && g.units > 0));
  ok("a member row across several funds carries none",
    byOwner.sections.private.groups
      .filter((g) => new Set(g.folios.map((f) => f.fundKey)).size > 1)
      .every((g) => g.units === null));
}

console.log("\n── figuresOf on a constructed pair: absent is skipped, never zero ──");
{
  const cap = (over: Partial<SchemeCall>): SchemeCall => ({
    accountId: "a", fund: "F", owner: null, asOf: "2026-07-31", staleDays: 0,
    committed: 100, called: 60, paid: 60, pending: null, uncalled: 40,
    impliedUncalled: 40, uncalledTies: true, calls: [], firstCall: null, lastCall: null, ...over,
  });
  const folio = (key: string, c: SchemeCall): BookFolio => ({
    key, section: "private", status: "valued", accountId: c.accountId, owner: "X", provider: "P",
    accountNo: "1", asOf: "2026-07-31", fundKey: key, fundName: key, securityKey: key, category: null,
    position: null, units: null, cost: null, value: null, pnl: null, counted: false,
    alsoCount: 1, alsoReportedUnder: [], capital: c, capitalCounted: true, capitalCountedAs: null,
    viewOf: null, distributed: null, distributedBasis: null, distributionCounted: true, distributionCountedAs: null,
    reportsDistribution: true, reviewDistribution: null, letterOnReview: null, toValuation: null,
    reason: null, invested: null,
    profile: { strategy: { value: null, source: null, matchedOn: null, reason: "none supplied" }, description: { value: null, source: null, matchedOn: null, reason: "none supplied" } },
  });
  const fig = figuresOf([
    folio("one", cap({ accountId: "a" })),
    folio("two", cap({ accountId: "b", uncalled: null, called: null, impliedUncalled: null, uncalledTies: null })),
  ], true);
  eq("uncalled sums the account that prints it, and skips the one that does not", [fig.uncalled, fig.uncalledOf], [40, 1]);
  eq("called likewise", [fig.called, fig.calledOf], [60, 1]);
  eq("committed is on every capital account", [fig.committed, fig.capitalAccounts], [200, 2]);
  eq("nothing held: value is absent, not ₹0", fig.value, null);
  eq("no folio dates its investment: the span is absent, over both", [fig.invested, fig.investedOf, fig.investedAcross], [null, 0, 2]);
  const dated = figuresOf([
    { ...folio("one", cap({ accountId: "a" })), invested: { from: "2022-01", to: "2023-05", source: "review" } },
    { ...folio("two", cap({ accountId: "b" })), invested: { from: "2021-03-15", to: "2021-09-01", source: "capital-account" } },
    folio("three", cap({ accountId: "c" })),
  ], true);
  eq("the span runs from the earliest first date to the latest last date, over the folios that date it",
    [dated.invested, dated.investedOf, dated.investedAcross], [{ from: "2021-03-15", to: "2023-05" }, 2, 3]);
}

// ── Stage 10ey: every review line on the table carries the review's own investment dates ──
{
  const review = folios.filter((f) => f.position?.review);
  ok("the review's lines are on the table", review.length > 0, `${review.length}`);
  ok("each is dated by the review's printed range, a day or a month at each end",
    review.every((f) => f.invested?.source === "review" && /^\d{4}-\d{2}(-\d{2})?$/.test(f.invested.from) && f.invested.from <= f.invested.to),
    review.filter((f) => f.invested?.source !== "review").map((f) => f.fundName).join(", "));
}

// ── [D] DL-16: WHAT A ROW'S FIFO RETURN DIVIDES BY ───────────────────────────
//
// `deployed` is the cost of the units held plus what the units already
// redeemed cost — written out here from each position's own fields, never
// through `fifoTotals`, which is what the model calls. It must differ from the
// Cost column EXACTLY where a holding redeemed units, and on this book that is
// Neo Infra's capital redemption — load-bearing, or the page's "on ₹X" marker
// is a claim nothing here could fail.
{
  // A VALUED HOLDING WITH NO COST (Vantage Oak, Stage 10lb) leaves the band's
  // cost short of its value, so the band and the total refuse a return rather
  // than divide one set by another. The arithmetic below is struck on the build
  // without it; the day its cost lands, the first check fails.
  const costless = (p: Position) => p.marketSide === "private" && p.marketValue > 0 && p.costBasis == null && !isValuedAtCost(p);
  ok("the band refuses a return while a valued private holding reports no cost",
    byFund.sections.private.returnPct == null && byFund.sections.private.deployed == null && byFund.privateTotal.deployed == null
      && current.some(costless),
    current.filter(costless).map((p) => p.security).join("; "));
  const without = build(BOOK_POSITIONS.filter((p) => !costless(p)));
  const priv = without.byFund.sections.private;
  const held = without.folios.filter((f) => f.section === "private" && f.position && f.counted);
  const sold = held.reduce((t, f) => t + (f.position!.costOfUnitsSold ?? 0), 0);
  const costHeld = held.reduce((t, f) => t + (f.cost ?? 0), 0);
  ok("a private holding here has redeemed units (so the denominator differs from the Cost column)", sold > 1, `₹${sold.toFixed(2)}`);
  near("the band's deployed is the cost held plus what the redeemed units cost", priv.deployed, costHeld + sold);
  // The total also strikes the valued companies band (Zepto), which no fund's figure carries.
  const cmpHeld = without.folios.filter((f) => f.section === "company" && f.position && f.counted);
  near("…and the total's is the same, with the valued companies' own added",
    without.byFund.privateTotal.deployed,
    costHeld + sold + cmpHeld.reduce((t, f) => t + (f.cost ?? 0) + (f.position!.costOfUnitsSold ?? 0), 0));
  ok("…and it is NOT the Cost column", priv.deployed != null && priv.cost != null && Math.abs(priv.deployed - priv.cost) > 1);
  // …AND THE INCOME EACH HOLDING CARRIES (Stage 10fz): FIFO's gain is the
  // unrealised and realised gain plus `dividendReceived`, gross of TDS, over the
  // window its record covers.
  const gain = held.reduce((t, f) => t + (f.position!.marketValue - (f.cost ?? 0)) + (f.position!.realizedPnL ?? 0)
    + (f.position!.dividendReceived ?? 0), 0);
  near("the band's HPR is its FIFO gain — income included — over that denominator", priv.returnPct, (gain / (costHeld + sold)) * 100, 1e-6);
  for (const g of byFund.sections.private.groups) {
    const gs = g.folios.filter((f) => f.position && f.counted);
    const gSold = gs.reduce((t, f) => t + (f.position!.costOfUnitsSold ?? 0), 0);
    if (g.returnPct == null) { ok(`${g.label}: no return, so no denominator`, g.deployed == null); continue; }
    near(`${g.label}: deployed = its Cost + what its redeemed units cost`, g.deployed, (g.cost ?? 0) + gSold);
  }
}

// ── [D] THE DOUBLE COUNT'S HOLDINGS, COUNTED OFF THE ROWS ────────────────────
function doubleCountHoldings({ label, b, overlap }: Run) {
  console.log(`\n── the double count's holdings, counted off the rows (${label}) ──`);
  const scope = privateScope(b.positions, BOOK_ACCOUNTS);
  const groups = new Map<string, number>();
  for (const p of scope.rows) if (p.dedupeGroup) groups.set(p.dedupeGroup, (groups.get(p.dedupeGroup) ?? 0) + 1);
  const twice = [...groups.values()].filter((n) => n > 1);
  ok("the scope counts the holdings reported on more than one statement", scope.doubleCountedHoldings === twice.length,
    `${scope.doubleCountedHoldings} vs ${twice.length}`);
  ok("…and how many statements report each", JSON.stringify([...scope.doubleCountedStatements].sort()) === JSON.stringify([...twice].sort()));
  if (overlap) ok("…and on this copy there is a double count to count", twice.length > 0 && scope.doubleCounted > 1);
  else ok("…and on the book there is none — both pairs are separate investments",
    twice.length === 0 && scope.doubleCountedHoldings === 0 && Math.abs(scope.doubleCounted) <= 0.01);
}
for (const run of RUNS) doubleCountHoldings(run);

// ── [E] THE QUARTERLY NAV (Stage 10kw) ──────────────────────────────────────
{
  console.log("\n── the quarterly NAV: value ÷ units of one fund, on one date ──");
  const FUNDS = new Set(["AIF", "Mutual Fund", "ETF"]);
  let struck = 0;
  for (const g of byFund.sections.private.groups) {
    const held = g.folios.filter((f) => f.position && f.counted);
    const one = new Set(held.map((f) => f.fundKey)).size === 1
      && held.every((f) => f.value != null && f.units != null && f.units > 0 && FUNDS.has(f.position!.assetClass))
      && new Set(held.map((f) => f.asOf)).size === 1 && held[0]?.asOf != null;
    if (!one) { ok(`${g.label}: no NAV, with a reason`, g.nav == null && !!g.navWhy); continue; }
    struck++;
    near(`${g.label}: NAV = value ÷ units`, g.nav?.perUnit, sum(held.map((f) => f.value!)) / sum(held.map((f) => f.units!)), 1e-6);
    ok(`${g.label}: dated on its statement`, g.nav?.date === held[0].asOf);
  }
  ok("some private fund strikes a NAV", struck > 0);
  ok("a band over several funds strikes none", byFund.sections.private.nav == null && !!byFund.sections.private.navWhy);
  for (const g of byFund.sections.atCost.groups) ok(`${g.label}: held at cost, so no NAV`, g.nav == null);
}

// ── [F] THE WEIGHTS ARE OF THE BANDS SHOWN ──────────────────────────────────
{
  // "When we are seeing only the companies filter or the funds filter then the
  // weightage … should be measured for that particular filter only" — so each
  // filter's rows weigh to 100% of their own bands, and Both is the whole book.
  console.log("\n── weights: Companies and Funds each weigh against their own bands ──");
  const all = weightBase(byFund, BOOK_SECTIONS);
  near("Both's value base is the private value", all.value, byFund.privateValue);
  near("Both's cost base is the private cost", all.cost, byFund.privateCost);
  const cmp = weightBase(byFund, ["company", "atCost"]), fnd = weightBase(byFund, ["private", "unvalued"]);
  ok("both filters have a subject on this book", cmp.value > 1 && fnd.value > 1);
  near("Companies' value base is the two company bands'", cmp.value,
    (byFund.sections.company.value ?? 0) + (byFund.sections.atCost.value ?? 0));
  near("Funds' value base is the private funds band's", fnd.value, byFund.sections.private.value);
  near("…and the two add to the whole", cmp.value + fnd.value, all.value);
  near("…on cost too", (cmp.cost ?? 0) + (fnd.cost ?? 0), all.cost);
  for (const [name, b, ids] of [["Companies", cmp, ["company", "atCost"]], ["Funds", fnd, ["private"]]] as const) {
    const gs = ids.flatMap((id) => byFund.sections[id].groups);
    near(`${name}: its rows' value weights add to 100%`, sum(gs.map((g) => ((g.value ?? 0) / b.value) * 100)), 100, 1e-6);
    near(`${name}: its rows' cost weights add to 100%`, sum(gs.map((g) => ((g.cost ?? 0) / b.cost!) * 100)), 100, 1e-6);
  }
}

if (fails) {
  console.log(`\n${fails} failure(s)`);
  process.exit(1);
}
console.log("\nall private-book checks pass");
