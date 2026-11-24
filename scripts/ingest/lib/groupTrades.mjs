// DISPLAY-ONLY grouping of broker trade FILLS.
//
// A single order is often executed as hundreds of tiny fills ("200 here, 300
// there…"), so one purchase can appear as hundreds of rows. For the DISPLAYED
// views (the Transactions sheet and the ledger), collapse all of an account's
// fills of the SAME security on the SAME day on the SAME side into one row —
// "bought 60,000 @ avg ₹320" instead of 300 lines.
//
// Nothing is lost or changed:
//   • every rupee is preserved — quantities, gross, charges and net are SUMMED;
//   • same-day grouping is FIFO- and XIRR-identical (same date, same total cash),
//     so no cost, gain, holding period or return moves by a paisa;
//   • the archive (public/audit) keeps every fill, and the original broker files
//     stay downloadable in the Statement Library.
// This only slims what the dashboard has to build and render, so it scales to
// very large trade files. Non-trade rows (capital, income, corporate actions)
// pass through untouched. Returns are built from BOOK_HOLDING_TRADES, not these
// views, and are not affected.

const r2 = (n) => Math.round(n * 100) / 100;
const MONEY = ["gross", "stt", "otherCharges", "charges", "net", "brokerage"];
const isTrade = (t) => (t && (t.side === "buy" || t.side === "sell") && t.securityKey && t.date);

export function groupTradeFills(doc) {
  const tx = doc?.transactions;
  if (!Array.isArray(tx) || tx.filter(isTrade).length < 2) return doc;
  const groups = new Map();
  const out = [];
  let collapsed = false;
  for (const t of tx) {
    if (!isTrade(t)) { out.push(t); continue; }
    const key = `${t.securityKey}|${t.date}|${t.side}|${t.exchange ?? ""}|${t.assetClass ?? ""}|${t.isin ?? ""}`;
    const g = groups.get(key);
    if (!g) { const copy = { ...t, fills: 1 }; groups.set(key, copy); out.push(copy); continue; }
    collapsed = true;
    g.fills += 1;
    if (typeof t.quantity === "number") g.quantity = (typeof g.quantity === "number" ? g.quantity : 0) + t.quantity;
    for (const f of MONEY) if (typeof t[f] === "number") g[f] = (typeof g[f] === "number" ? g[f] : 0) + t[f];
    if (typeof t.printed?.settlementAmount === "number") {
      g.printed = { ...(g.printed ?? {}), settlementAmount: (g.printed?.settlementAmount ?? 0) + t.printed.settlementAmount };
    }
  }
  if (!collapsed) return doc;
  for (const g of groups.values()) {
    if (g.fills < 2) { delete g.fills; continue; }
    for (const f of MONEY) if (typeof g[f] === "number") g[f] = r2(g[f]);
    if (g.printed && typeof g.printed.settlementAmount === "number") g.printed = { ...g.printed, settlementAmount: r2(g.printed.settlementAmount) };
    if (typeof g.gross === "number" && g.quantity) g.unitPrice = g.gross / g.quantity;
    g.description = `${g.fills} fills on ${g.date} combined`;
    g.ratePrecision = null;
    delete g.fills;
  }
  return { ...doc, transactions: out };
}

export const groupTradeFillsAll = (docs) => docs.map(groupTradeFills);
