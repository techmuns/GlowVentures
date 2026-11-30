// ── A PMS MANDATE'S CUSTODY DEMAT IS THE MANDATE SEEN FROM CUSTODY (Stage 10qo) ──
//
//   *"Why is HPR absolute still empty for a lot of direct equity holding !! i am
//    sure we have all the data for that"* — the family, 30 Nov 2026.
//
// Stage 10qm read Ankita's HDFC Bank NSDL demat 67613361 (14 Nov 2026) as a new
// account and filed its 32 listed shares under Direct Equity, where none carried
// a cost. They are not hers to have chosen, and they were already in the book:
// the statement is addressed care of HDFC Bank's CUSTODY OPERATIONS, Goldstandard
// (Aristos) bills her a custody charge every month on its bank book, and 29 of the
// 32 lines are the mandate's own holdings at the same unit count to the share. The
// manager's statement (100022) carries every line WITH its cost, and the book was
// counting the same shares twice — ₹7.34 Cr on the demat beside ₹7.67 Cr on the
// mandate.
//
// So a link is DECLARED here and held to the statements on every build: both
// accounts are the same owner's, the mandate is a PMS, and nearly every line the
// demat holds — by count and by value — is a line the mandate's own statement
// holds at the same units. A link whose overlap falls below `CUSTODY_OVERLAP` is
// named (`drifted`: the manager traded between its statements); one that falls
// below `DECLARED_FLOOR`, or whose owner or engagement no longer fits, stops the
// build: it is a question for the family, never a guess. An undeclared demat that
// is a mandate's copy by the same test is counted once all the same, and
// check:costs fails until it is declared.
//
// THE MANDATE'S STATEMENT STAYS THE RECORD, exactly as a fund's own statement does
// over its depository copy (`dropDepositoryDuplicates`). The demat is newer and
// prints no cost and no cash, so its lines that differ from the manager's last
// statement are the mandate's later trades: named in the notes and on the account,
// and carried in when the manager's next statement arrives.

/** The custody demat of a PMS mandate: the family's own copy of the depository statement the manager holds the mandate in. */
export const PMS_CUSTODY_DEMATS = Object.freeze([
  {
    dematAccountId: "hdfc-bank-nsdl-demat-67613361",
    mandateAccountId: "goldstandard-wealth-private-limited-100022",
    ownerId: "ankita-jaisinghani",
    evidence: "the 14 Nov 2026 holding statement is addressed care of HDFC Bank Limited Custody Operations, and Goldstandard's bank book for 100022 charges a custody fee every month",
  },
]);

/**
 * How much of the demat must be the mandate's own lines at the same units — by
 * count and by value — for the link to hold. 29 of 32 lines and ₹6.88 of ₹7.34 Cr
 * here: a manager trades between its statements, and a demat a few weeks newer
 * than the manager's last statement differs by those trades and no more.
 */
export const CUSTODY_OVERLAP = 0.8;

/**
 * A DECLARED link holds down to half: the declaration is the evidence (the
 * statement's custody address, the manager's custody fee), and the overlap only
 * guards against a wrong account number. Between this and `CUSTODY_OVERLAP` the
 * mandate has traded since its last statement more than usual — still its
 * custody account, counted once, and named (`drifted`); below it the build stops,
 * because a demat that is mostly not the mandate's is not its custody account.
 * A declared link that stopped at 80% would stop a routine upload the month a
 * manager rebalanced.
 */
export const DECLARED_FLOOR = 0.5;

/**
 * A depository account found sharing lines with a same-owner PMS at the same
 * units, and confirmed NOT to be its custody account (the owner holds those
 * shares in her own name too). Pinned to the overlap it was reviewed at: a
 * different count of matching lines is a new question.
 */
export const NOT_CUSTODY = Object.freeze([]);

const UNIT_TIE = 0.0005;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const cr = (v) => `₹${(v / 1e7).toFixed(2)} Cr`;

/** Same security on both sides: the ISIN, or — where the manager prints none — the key. */
const one = (p, q) => (p.isin && q.isin ? p.isin === q.isin : p.securityKey === q.securityKey);
const sameUnits = (p, q) => one(p, q) && isNum(q.quantity) && isNum(p.quantity) && Math.abs(q.quantity - p.quantity) <= UNIT_TIE;
const value = (ps) => ps.reduce((s, p) => s + (isNum(p.marketValue) ? p.marketValue : 0), 0);

/**
 * HOW MUCH OF A DEMAT IS A MANDATE'S OWN, line by line at the same units — for
 * every depository account against every PMS mandate of the same owner. Three
 * lines in common is where it is worth a look; `CUSTODY_OVERLAP` of the lines and
 * of their value is a custody copy.
 */
export function custodyOverlaps(positions, accounts, isDepository) {
  const out = [];
  for (const demat of accounts.filter((a) => isDepository(a) && a.ownerId)) {
    const held = positions.filter((p) => p.accountId === demat.accountId && p.assetClass === "Equity");
    if (held.length < 3) continue;
    for (const mandate of accounts.filter((a) => a.engagement === "PMS" && a.ownerId === demat.ownerId && a.accountId !== demat.accountId)) {
      const theirs = positions.filter((p) => p.accountId === mandate.accountId && p.assetClass === "Equity");
      const matched = held.filter((p) => theirs.some((q) => sameUnits(p, q)));
      if (matched.length < 3) continue;
      // By value against EVERYTHING the demat holds, funds and bonds included: a
      // demat that also carries the owner's own non-equity holdings is not a copy.
      const whole = value(positions.filter((p) => p.accountId === demat.accountId));
      const byCount = matched.length / held.length, byValue = whole > 0 ? value(matched) / whole : 0;
      out.push({ dematAccountId: demat.accountId, mandateAccountId: mandate.accountId, ownerId: demat.ownerId,
        matched: matched.length, lines: held.length, matchedValue: value(matched), value: value(held),
        custody: byCount >= CUSTODY_OVERLAP && byValue >= CUSTODY_OVERLAP && held.length >= 5 });
    }
  }
  return out;
}

/** Takes one custody demat's lines out of the book and words the emptied account's reason. */
function applyLink(link, demat, mandate, positions, unvalued, notes) {
  const held = positions.filter((p) => p.accountId === link.dematAccountId);
  const theirs = positions.filter((p) => p.accountId === link.mandateAccountId && p.assetClass === "Equity");
  const same = (p) => theirs.some((q) => sameUnits(p, q));
  const matched = held.filter(same), differ = held.filter((p) => !same(p));
  const left = theirs.filter((q) => !held.some((p) => one(p, q)));
  const changes = [
    ...differ.map((p) => {
      const q = theirs.find((x) => one(p, x));
      return q ? `${p.security} ${p.quantity} (the manager's ${q.quantity})` : `${p.security} ${p.quantity} (not on the manager's statement)`;
    }),
    ...left.map((q) => `${q.security} (the manager's ${q.quantity}; not in the demat)`),
  ];
  for (let i = positions.length - 1; i >= 0; i--) if (positions[i].accountId === link.dematAccountId) positions.splice(i, 1);
  for (let i = unvalued.length - 1; i >= 0; i--) if (unvalued[i].accountId === link.dematAccountId) unvalued.splice(i, 1);

  demat.noPositionsReason = `this demat is the custody account of ${mandate.owner}'s ${mandate.provider} PMS (${mandate.accountNo}): `
    + `${matched.length} of its ${held.length} lines are the mandate's own holdings at the same units, so its shares are counted once, `
    + `on the mandate, with the manager's cost — ${link.evidence}`
    + (changes.length ? `. Its ${demat.asOf} balances differ from the manager's ${mandate.asOf} statement on ${changes.length} line(s), the mandate's later trades, carried when its next statement arrives: ${changes.join("; ")}` : "");
  notes.push(`custody demat${link.detected ? " (DETECTED, not declared — declare it in PMS_CUSTODY_DEMATS)" : ""}: ${link.dematAccountId} is the custody account of ${link.mandateAccountId}; `
    + `${held.length} line(s) (${cr(value(held))}) are not counted a second time — ${matched.length} match the mandate's units exactly`
    + (changes.length ? `; ${changes.length} differ, named on the account: ${changes.join("; ")}` : ""));
}

/**
 * Takes every position and unvalued row of each custody demat out of the book —
 * each DECLARED link after checking it against the statements (throws where one
 * is plainly wrong, `DECLARED_FLOOR`), and each UNDECLARED demat that is
 * nonetheless a mandate's custody copy by `custodyOverlaps` (Stage 10qo): a
 * statement that arrives through the intake must not count a mandate twice while
 * nobody has looked. Returns what it found, for `npm run check:costs`: `detected`
 * (applied, not yet declared) and `partial` (some lines in common, not enough to
 * be custody — a possible double count) fail that check until reviewed;
 * `drifted` (declared, below `CUSTODY_OVERLAP`) and `notCustody` (reviewed in
 * `NOT_CUSTODY`) are reported.
 */
export function dropPmsCustodyDemats(positions, unvalued, accounts, notes, links = PMS_CUSTODY_DEMATS, isDepository = () => false) {
  const byId = new Map(accounts.map((a) => [a.accountId, a]));
  const overlaps = custodyOverlaps(positions, accounts, isDepository);
  const declared = new Set(links.map((l) => `${l.dematAccountId}|${l.mandateAccountId}`));
  const review = { declared: [], detected: [], partial: [], drifted: [], notCustody: [] };
  for (const link of links) {
    const demat = byId.get(link.dematAccountId), mandate = byId.get(link.mandateAccountId);
    if (!demat) continue; // the demat's statement is not in this drop
    const fail = (why) => { throw new Error(`PMS custody demat ${link.dematAccountId} → ${link.mandateAccountId}: ${why}`); };
    if (!mandate) fail("the mandate's own statements are not in the book, so nothing else counts these shares");
    if (demat.ownerId !== link.ownerId || mandate.ownerId !== link.ownerId) fail(`the two accounts are not both ${link.ownerId}'s`);
    if (mandate.engagement !== "PMS") fail(`the mandate is engaged as ${mandate.engagement}, not PMS`);
    const held = positions.filter((p) => p.accountId === link.dematAccountId);
    if (!held.length) fail("the demat carries no valued line to check against the mandate");
    const theirs = positions.filter((p) => p.accountId === link.mandateAccountId && p.assetClass === "Equity");
    const matched = held.filter((p) => theirs.some((q) => sameUnits(p, q)));
    const byCount = matched.length / held.length, byValue = value(held) > 0 ? value(matched) / value(held) : 0;
    if (byCount < DECLARED_FLOOR || byValue < DECLARED_FLOOR) {
      fail(`only ${matched.length} of its ${held.length} lines (${cr(value(matched))} of ${cr(value(held))}) are the mandate's own at the same units — `
        + "not the mandate's custody account as declared; check the account numbers in PMS_CUSTODY_DEMATS");
    }
    if (byCount < CUSTODY_OVERLAP || byValue < CUSTODY_OVERLAP) {
      review.drifted.push({ dematAccountId: link.dematAccountId, mandateAccountId: link.mandateAccountId, matched: matched.length, lines: held.length,
        matchedValue: value(matched), value: value(held), dematAsOf: demat.asOf, mandateAsOf: mandate.asOf });
    }
    applyLink(link, demat, mandate, positions, unvalued, notes);
    review.declared.push(link);
  }
  const reviewedNot = (o) => NOT_CUSTODY.find((n) => n.dematAccountId === o.dematAccountId && n.mandateAccountId === o.mandateAccountId);
  for (const o of overlaps.filter((x) => !declared.has(`${x.dematAccountId}|${x.mandateAccountId}`))) {
    const n = reviewedNot(o);
    // Reviewed as the owner's own shares at THIS overlap: both are counted, as they are.
    if (n && n.matched === o.matched && n.lines === o.lines) { review.notCustody.push(o); continue; }
    if (!o.custody) { review.partial.push(o); continue; }
    const demat = byId.get(o.dematAccountId), mandate = byId.get(o.mandateAccountId);
    if (!positions.some((p) => p.accountId === o.dematAccountId)) continue; // already taken by another link
    const link = { ...o, detected: true, evidence: `detected by the build, not yet declared: ${o.matched} of its ${o.lines} lines (${cr(o.matchedValue)} of ${cr(o.value)}) are the mandate's at the same units` };
    applyLink(link, demat, mandate, positions, unvalued, notes);
    review.detected.push(o);
  }
  for (const o of review.partial) {
    notes.push(`possible double count: ${o.matched} of the ${o.lines} lines on ${o.dematAccountId} are the same units as ${o.mandateAccountId}, the same owner's PMS — not enough to call it custody, so both are counted (check:costs names it)`);
  }
  return review;
}
