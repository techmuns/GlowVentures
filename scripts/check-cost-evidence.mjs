#!/usr/bin/env node
/**
 * ── NO HOLDING SHOWS A BLANK COST WHILE ROWS ON FILE NAME IT ─────────────────
 *
 *   npm run check:costs
 *
 * *"make sure you fix the root cause so this never happens again that even when
 * we have data in workbok or somewhere we are still showing blanks to the
 * customer"* — the family, 30 Nov 2026 (Stage 10qo).
 *
 * The blanks of 30 Nov were holdings whose records sat in the investment
 * register, the review and ICICI's own trade book while cost recovery reported
 * "No quantity-matched owner-specific acquisition record". Nothing checked that
 * sentence. This does. It rebuilds the book in memory from the committed archive
 * (it writes nothing) and EXITS NON-ZERO on any of:
 *
 *   1. An UNREAD GAP — a holding left without a cost while rows in a workbook
 *      the book reads name it for its owner (`scripts/lib/costEvidence.mjs`) and
 *      no recovery path read them — unless a person has read those exact rows and
 *      recorded why they cannot cost it (`scripts/lib/costEvidenceReviewed.mjs`).
 *   2. A reviewed entry gone STALE: its holding is costed now, or new rows name it.
 *   1b. An OUT-OF-REACH holding — counted in the book with no cost, of a kind no
 *      recovery path reads (a review line, an ISIN-less or unclassed line), while
 *      rows on file name it — under the same reviewed list.
 *   3. A CUSTODY COPY not declared: a depository account the build found to be a
 *      PMS mandate's custody demat (and so counted once) that is not in
 *      `PMS_CUSTODY_DEMATS`, or one sharing enough lines with a mandate at the same
 *      units to be a possible double count (`custodyOverlaps`).
 *
 * Each finding names the holding, the rows, and the fix.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCanonicalBook, prepareBookReferences } from "./build-book.mjs";
import { evidenceKey, evidenceText } from "./lib/costEvidence.mjs";
import { COST_EVIDENCE_REVIEWED } from "./lib/costEvidenceReviewed.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT = process.env.GLOW_AUDIT_DIR ?? path.join(ROOT, "public", "audit");
process.chdir(ROOT);

const archive = fs.readdirSync(AUDIT).sort()
  .map((d) => path.join(AUDIT, d, "document.json")).filter((f) => fs.existsSync(f))
  .map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
const book = buildCanonicalBook(archive.filter((d) => d.status !== "failed"), archive.length, prepareBookReferences());
const { unresolved, outOfReach = [] } = book.holdingCostRecovery;
const review = { detected: [], partial: [], drifted: [], notCustody: [], ...book.custodyReview };

const findings = [];
const reviewedFor = (u) => COST_EVIDENCE_REVIEWED.find((r) => r.accountId === u.accountId && (r.isin ?? null) === (u.isin ?? null)
  && (r.isin || r.securityKey === u.securityKey));
// Both kinds of gap are held to the same list: a holding recovery left unread,
// and one counted in the book that no recovery path reads at all (`outOfReach`).
const unread = [...unresolved.filter((u) => u.unread), ...outOfReach.map((u) => ({ ...u, outOfReach: true }))];
for (const u of unread) {
  const r = reviewedFor(u), key = evidenceKey(u.evidence);
  if (!r) {
    findings.push(`${u.outOfReach ? `OUT OF REACH (${u.reason})` : "UNREAD GAP"} — ${u.owner} | ${u.accountId} | ${u.security} (${u.isin ?? u.securityKey}), ${u.quantity} units, shows no cost, yet rows on file name it:\n      ${evidenceText(u.evidence)}\n`
      + "      Fix: reconcile those rows into recovery (scripts/lib/recoverHoldingCosts.mjs — DEPOSITORY_LOTS, or an alias in REVIEW_EQUITIES / MOPWM_SECURITIES"
      + (u.outOfReach ? ", and let recovery read this kind of line" : "") + ") so the cost shows;\n"
      + `      only if they truly cannot cost it, record why in scripts/lib/costEvidenceReviewed.mjs with evidence: ${JSON.stringify(key)}`);
  } else if (r.evidence !== key) {
    findings.push(`STALE REVIEW — ${u.accountId} | ${u.isin}: reviewed against ${JSON.stringify(r.evidence)}, but the rows naming it are now ${JSON.stringify(key)}. Read the new rows, then reconcile them or update the entry.`);
  }
}
for (const r of COST_EVIDENCE_REVIEWED) {
  if (!unread.some((u) => reviewedFor(u) === r)) {
    findings.push(`STALE REVIEW — ${r.accountId} | ${r.isin} (${r.security}) is no longer an unread gap (costed, or gone from the book). Remove its entry from scripts/lib/costEvidenceReviewed.mjs.`);
  }
}
for (const o of review.detected) {
  findings.push(`UNDECLARED CUSTODY DEMAT — ${o.dematAccountId}: ${o.matched} of its ${o.lines} lines are ${o.mandateAccountId}'s at the same units, so the build counts them once, on the mandate. `
    + "Confirm it is that mandate's custody account and declare it in PMS_CUSTODY_DEMATS (scripts/lib/pmsCustodyDemats.mjs) with the evidence.");
}
for (const o of review.partial) {
  findings.push(`POSSIBLE DOUBLE COUNT — ${o.matched} of the ${o.lines} lines on ${o.dematAccountId} are the same units as ${o.mandateAccountId}, the same owner's PMS, and both are counted. `
    + "Find out whether the demat is the mandate's custody account (declare it in PMS_CUSTODY_DEMATS) or holds the owner's own shares "
    + `(record it in NOT_CUSTODY with matched: ${o.matched}, lines: ${o.lines}).`);
}

for (const o of review.drifted) {
  console.log(`  note: declared custody demat ${o.dematAccountId} (${o.dematAsOf}) shares ${o.matched} of its ${o.lines} lines with ${o.mandateAccountId} (${o.mandateAsOf}) — the manager has traded since; counted once, as declared.`);
}
const withEvidence = unresolved.filter((u) => u.evidence?.length);
// Read and not reconciled: rows name the holding, recovery read them, and they do
// not hold its units. Listed every run, so a CI log shows them beside the pass.
for (const u of withEvidence.filter((x) => !x.unread)) {
  console.log(`  read, does not reconcile — ${u.accountId} | ${u.security}: ${u.reason}`);
}
console.log(`check:costs — ${unresolved.length} holding(s) without a recovered cost; ${withEvidence.length} have rows on file that were read and do not reconcile (named in docs/COST-RECOVERY.md); `
  + `${unread.length} have rows no recovery path read (${unread.length - unread.filter((u) => !reviewedFor(u)).length} reviewed; ${outOfReach.length} out of recovery's reach). `
  + `Custody demats: ${book.custodyReview?.declared.length ?? 0} declared (${review.drifted.length} drifted), ${review.detected.length} undeclared, ${review.partial.length} partial overlap(s), ${review.notCustody.length} reviewed as not custody.`);
if (findings.length) {
  console.error(`\n✗ ${findings.length} finding(s):\n`);
  for (const f of findings) console.error(`  • ${f}\n`);
  process.exit(1);
}
console.log("✓ every holding shown without a cost has nothing on file that names it unread, and no mandate is counted twice.");
