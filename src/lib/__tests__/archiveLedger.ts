// Exercise canonical reconciliation directly against the source archive. Browser
// transport is tested separately against the prepared views in readModels.test.ts.
import { readFileSync } from 'node:fs';
import * as model from '../ledgerModel';
import { deriveHoldingLedger } from '../consolidatedSheet';
import { groupTradeFillsAll } from '../../../scripts/ingest/lib/groupTrades.mjs';
export { lotGroups, daySales, settleSales } from '../ledgerModel';
const manifest = JSON.parse(readFileSync('public/audit/manifest.json', 'utf8'));
const docs: model.ArchiveDoc[] = manifest.map((d: { docKey: string }) => JSON.parse(readFileSync(`public/audit/${d.docKey}/document.json`, 'utf8')));
// The ledger and Transactions-sheet views group broker fills per day, exactly as
// build-read-models and the rapid publisher do, so these loaders mirror the
// prepared views the browser actually fetches. Grouped on EACH call (not once),
// because some tests mutate `docs` in place and expect the loaders to reflect it.
export const loadArchive = async () => docs;
export const loadTransactions = async () => model.deriveTransactions(groupTradeFillsAll(docs));
export const loadSales = async () => model.deriveSales(groupTradeFillsAll(docs));
export const loadRealisedLots = async () => model.deriveRealisedLots(groupTradeFillsAll(docs));
export const loadIncome = async () => model.deriveIncome(groupTradeFillsAll(docs));
// A holding's ledger carries its Transactions rows (Stage 10lt), as the build writes it.
export const loadStockLedger = async (key: string) => deriveHoldingLedger(groupTradeFillsAll(docs), key);
