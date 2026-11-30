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
// So a link is DECLARED here, never inferred, and held to the statements on every
// build: both accounts are the same owner's, the mandate is a PMS, and nearly
// every line the demat holds — by count and by value — is a line the mandate's
// own statement holds at the same units. A link that stops passing stops the
// build: it is a question for the family, never a guess.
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

const UNIT_TIE = 0.0005;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const cr = (v) => `₹${(v / 1e7).toFixed(2)} Cr`;

/**
 * Takes every position and unvalued row of each linked custody demat out of the
 * book, after checking the link against the statements, and words the emptied
 * account's `noPositionsReason`. Throws where a declared link no longer holds.
 */
export function dropPmsCustodyDemats(positions, unvalued, accounts, notes, links = PMS_CUSTODY_DEMATS) {
  const byId = new Map(accounts.map((a) => [a.accountId, a]));
  for (const link of links) {
    const demat = byId.get(link.dematAccountId), mandate = byId.get(link.mandateAccountId);
    if (!demat) continue; // the demat's statement is not in this drop
    const fail = (why) => { throw new Error(`PMS custody demat ${link.dematAccountId} → ${link.mandateAccountId}: ${why}`); };
    if (!mandate) fail("the mandate's own statements are not in the book, so nothing else counts these shares");
    if (demat.ownerId !== link.ownerId || mandate.ownerId !== link.ownerId) fail(`the two accounts are not both ${link.ownerId}'s`);
    if (mandate.engagement !== "PMS") fail(`the mandate is engaged as ${mandate.engagement}, not PMS`);

    const held = positions.filter((p) => p.accountId === link.dematAccountId);
    // A manager's statement may print a line with no ISIN; its key is then the join.
    const theirs = positions.filter((p) => p.accountId === link.mandateAccountId && p.assetClass === "Equity");
    const one = (p, q) => (p.isin && q.isin ? p.isin === q.isin : p.securityKey === q.securityKey);
    if (!held.length) fail("the demat carries no valued line to check against the mandate");
    const same = (p) => theirs.some((q) => one(p, q) && isNum(q.quantity) && isNum(p.quantity) && Math.abs(q.quantity - p.quantity) <= UNIT_TIE);
    const matched = held.filter(same), differ = held.filter((p) => !same(p));
    const value = (ps) => ps.reduce((s, p) => s + (isNum(p.marketValue) ? p.marketValue : 0), 0);
    const byCount = matched.length / held.length, byValue = value(held) > 0 ? value(matched) / value(held) : 0;
    if (byCount < CUSTODY_OVERLAP || byValue < CUSTODY_OVERLAP) {
      fail(`only ${matched.length} of its ${held.length} lines (${cr(value(matched))} of ${cr(value(held))}) are the mandate's own at the same units`);
    }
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
    notes.push(`custody demat: ${link.dematAccountId} is the custody account of ${link.mandateAccountId}; `
      + `${held.length} line(s) (${cr(value(held))}) are not counted a second time — ${matched.length} match the mandate's units exactly`
      + (changes.length ? `; ${changes.length} differ, named on the account: ${changes.join("; ")}` : ""));
  }
}
