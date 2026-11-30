// ── HOLDINGS WHOSE ROWS ON FILE WERE READ BY A PERSON AND DO NOT COST THEM ────
//
// `npm run check:costs` fails on a holding left without a cost while rows on
// file name it and no recovery path read them (`unread` in recoverHoldingCosts,
// Stage 10qo) — the gap behind the 30 Nov 2026 blanks. An entry here says a
// person read those rows and why they cannot cost the holding, and names the
// RECOVERY PATH that would. It is pinned to `evidence` — the fingerprint of what
// was found (`evidenceKey`) — so new rows naming the holding make the entry
// stale and the check fails again. An entry whose holding is no longer an unread
// gap fails too: this list cannot outlive its reason.
//
// Never add an entry to make the check pass when the rows DO cost the holding:
// wire them into recovery (`DEPOSITORY_LOTS`, `REGISTER_ALLOTMENTS`, an alias).
export const COST_EVIDENCE_REVIEWED = Object.freeze([
  {
    accountId: "hdfc-securities-3110320", isin: "INE089C01029", security: "Sterlite Technologies (1,850)",
    evidence: "review:Transactions since inception:6 rows 383–388",
    reason: "The review's only rows are a 'Purchase' of 1,850 Sterlite Tech at ₹614.15 on 29 Jun 2026 and a 'Closing' of the same "
      + "units at the same value that day — beside the same stub for Sterlite Grid 5 and Sterlite Power Transmission. That is the "
      + "review valuing the demerger shares it carries, not an acquisition; costed off it, the HPR would be fabricated. Needs the "
      + "original Sterlite Technologies purchases and the demerger's cost split (STL Networks) — then a register-style entry.",
  },
  {
    accountId: "hdfc-securities-3110320", isin: "INE1VXE01018", security: "STL Networks (1,850)",
    evidence: "review:Transactions since inception:2 rows 389–390",
    reason: "The same stub as Sterlite Technologies beside it: a 'Purchase' of 1,850 STLNETWORK at ₹22.96 on 29 Jun 2026 and a 'Closing' "
      + "of the same units at the same value that day — the review valuing the shares the demerger gave Ajay, not buying them. Its cost "
      + "is a slice of the original Sterlite Technologies cost, which no record on file holds. Needs those purchases and the demerger's "
      + "cost split — then a register-style entry for parent and child together.",
  },
  {
    accountId: "motilal-oswal-financial-services-demat-1201090012539150", isin: "INE1CDF01017", security: "Vedanta Aluminium Metal (2,81,000)",
    evidence: "mopwm:Direct Equity:3 rows 902–904 | review:Transactions since inception:20 rows 407–433",
    reason: "MOPWM's report holds every unit: the 30 Apr 2026 demerger allotment of 1,15,000 at ₹30.88 (row 902) and July's purchases "
      + "of 90,000 and 76,000 (rows 903, 904). The allotment's ₹35.5 L is a cost carved OUT of Ajay's Vedanta Ltd shares, so it can be "
      + "carried here only in the same step that takes it off the parent — the rule Stage 10hu set for every split, merger and "
      + "demerger row. Recovery path: a demerger cost carve-out (shared/demergers.mjs) applied to parent and child together.",
  },
]);
