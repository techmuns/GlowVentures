// Local/staging only. Real protected PDF, browser drop, upload handler, readers,
// financial models and Git object/ref promotion; GitHub is an isolated bare repo.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { readViewJson } from '../lib/viewJson.mjs';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright-core';
import { inboxService, localGit, writeControl, readControl } from './statement-e2e-git.mjs';
import { gitPublicationStore } from '../ingest/git-publication-store.mjs';
import { publicationViews } from '../ingest/publication-views.mjs';
import { onRequest as previewRequest } from '../../functions/api/statement-previews/[file].js';
import { rapidProcessor } from '../ingest/rapid-processor.mjs';
import { prepareRuntimeModel } from '../ingest/runtime-model.mjs';
import { buildCanonicalBook, canonicalBookValues, prepareBookReferences } from '../build-book.mjs';
import { restoreStatementPasswords } from '../lib/statementPasswords.mjs';
import { passwordsFromEnv } from '../ingest/lib/layout.mjs';
import { digest, archiveRevision } from '../ingest/lib/publication.mjs';
import { inboxFor } from '../../shared/statementInbox.mjs';
import { onRequest as uploadRequest } from '../../functions/api/statement-uploads.js';
import { onRequestGet as bootstrapRequest } from '../../functions/api/statement-data.js';
import { onRequestGet as dataRequest } from '../../functions/api/statement-data/[[path]].js';
import { PREVIEW_COOKIE, previewKeyBytes, keyCookieValue } from '../../shared/statementPreviewCrypto.mjs';
import { extractLayout } from '../ingest/lib/layout.mjs';

const root = process.cwd(), output = path.resolve(process.env.GLOW_RAPID_TEST_OUTPUT ?? path.join(root, '.cache/rapid-statement-publications/browser'));
assert.ok(output.startsWith(path.join(root, '.cache') + path.sep));
fs.mkdirSync(output, { recursive: true });
const remote = path.join(output, 'local-remote.git');
assert.ok(!fs.existsSync(remote), 'Preserve prior evidence; use another scratch output for a new rehearsal');
execFileSync('git', ['init', '--bare', remote], { stdio: 'ignore' });
const control = path.join(output, 'control.json'); writeControl(control, { dispatches: 0 });
const read = file => readViewJson(file);
const key = 'bandhan-mutual-fund-8652064-2026-10-26-holdings';
// The drop must bring a genuinely new account, so the rehearsal's archive leaves out
// the folio's other statements (its 14 Oct statement arrived in Stage 10kl). Every
// comparison below is struck on this same set.
const archived = read('public/audit/manifest.json'), folio = archived.find(d => d.docKey === key); assert.ok(folio);
const sibling = d => d.docKey !== key && d.provider === folio.provider && d.accountNo === folio.accountNo;
const manifest = archived.filter(d => !sibling(d)), all = manifest.map(d => read(`public/audit/${d.docKey}/document.json`));
const source = all.find(d => d.docKey === key); assert.ok(source);
const bytes = fs.readFileSync(source.sourcePath), baseline = all.filter(d => d.docKey !== key), refs = prepareBookReferences();
const values = docs => canonicalBookValues(buildCanonicalBook(docs.filter(d => d.status !== 'failed'), docs.length, refs));
const fullBook = values(all), initialBook = values(baseline), instantiate = await prepareRuntimeModel();
const readModels = read('src/data/readModels.json'), fileIndex = read('public/statement-files/index.json');
delete fileIndex.files[key]; for (const d of archived.filter(sibling)) delete fileIndex.files[d.docKey];
const initial = { schemaVersion: 1, readerRevision: readModels.readerRevision, revision: digest(initialBook).slice(0, 20),
  baseCommit: 'a'.repeat(40), archiveRevision: archiveRevision(baseline), book: initialBook, documents: baseline,
  manifest: manifest.filter(d => d.docKey !== key), records: {}, originals: fileIndex.files, missingOriginals: fileIndex.missing,
  previews: {}, lookthrough: read(`public/views/${readModels.revision}/lookthrough.json`) };
await restoreStatementPasswords();
assert.ok(passwordsFromEnv().length && process.env.GLOW_DASHBOARD_PASSWORD, 'Use the existing encrypted vault in a trusted test environment');
const background = new Set(), errors = [], requests = [];
const github = inboxService({ remote, stateFile: control, dispatched: ({ batch }) => {
  // Simulate a runner starting immediately. Real GitHub scheduling is measured
  // separately and cannot be promised by this local rehearsal.
  const job = Promise.resolve().then(() => processor.submit(batch)); background.add(job);
  job.finally(() => background.delete(job)).catch(error => errors.push(error.stack));
} });
const env = { GLOW_GITHUB_TOKEN: 'local-only', GLOW_GITHUB_REPO: 'local/statement-test' };
const publisher = path.join(output, 'publisher.git'); execFileSync('git', ['init', '--bare', publisher], { stdio: 'ignore' });
let materialize;
const store = gitPublicationStore({ root, remote, gitDir: publisher, token: env.GLOW_GITHUB_TOKEN, repo: env.GLOW_GITHUB_REPO,
  fetchImpl: github, materialize: snapshot => materialize(snapshot) });
const processorConfig = { store, inbox: inboxFor(env, github), initial, references: refs, instantiate, seed: true, processorName: 'github', recover: false, dispatchFallback: false,
  passwords: passwordsFromEnv(), dashboardPassword: process.env.GLOW_DASHBOARD_PASSWORD,
  baseAsset: async (_commit, name, binary) => {
    const target = path.resolve(root, 'public', name); assert.ok(target.startsWith(path.join(root, 'public') + path.sep));
    if (!fs.existsSync(target)) return null;
    return binary ? { bytes: fs.readFileSync(target), type: 'application/octet-stream' } : read(target);
  } };
materialize = publicationViews({ root, instantiate, store, baseAsset: processorConfig.baseAsset });
let processor = rapidProcessor(processorConfig);
await processor.initialize();
let browser, baseURL, publishedAt;
const gateway = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, baseURL), chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ method: req.method, path: url.pathname });
    const request = new Request(url, { method: req.method, headers: req.headers,
      ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) });
    const context = { request, env: { ...env, ASSETS: { fetch: async url => {
      const name = new URL(url).pathname;
      return Response.json(name === '/audit/manifest.json' ? initial.manifest : { files: initial.originals, missing: {} });
    } } }, waitUntil: promise => { background.add(promise); promise.finally(() => background.delete(promise)).catch(error => errors.push(error.stack)); } };
    let response;
    if (url.pathname === '/api/statement-uploads') response = await uploadRequest(context, github);
    else if (url.pathname === '/api/statement-data') response = await bootstrapRequest(context, github);
    else if (url.pathname.startsWith('/api/statement-data/')) response = await dataRequest({ ...context, params: { path: url.pathname.slice('/api/statement-data/'.length).split('/') } }, github);
    else if (url.pathname.startsWith('/api/statement-previews/')) response = await previewRequest({ ...context, params: { file: url.pathname.split('/').at(-1) } }, github);
    else if (url.pathname === '/api/stock-exposure') {
      const body = await request.json(); response = Response.json(await processor.exposure(body.revision, body));
    } else if (url.pathname.startsWith('/api/')) response = Response.json({ status: 'unreachable' }, { status: 503 });
    if (response) { res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer())); return; }
    let file = path.resolve(root, 'dist', '.' + decodeURIComponent(url.pathname));
    assert.ok(file.startsWith(path.join(root, 'dist') + path.sep) || file === path.join(root, 'dist'));
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'dist/index.html');
    const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(file)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(file));
  } catch (error) { errors.push(error.stack); res.writeHead(500); res.end('Local rehearsal failed'); }
});
try {
  gateway.listen(0, '127.0.0.1'); await once(gateway, 'listening'); baseURL = 'http://127.0.0.1:' + gateway.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Calcutta' });
  await context.addCookies([{ name: PREVIEW_COOKIE, value: keyCookieValue(await previewKeyBytes(process.env.GLOW_DASHBOARD_PASSWORD)), domain: '127.0.0.1', path: '/api/statement-previews/', httpOnly: true }]);
  await context.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.stack));
  let documentLoads = 0;
  page.on('request', request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documentLoads++; });
  const position = fullBook.BOOK_POSITIONS.find(p => p.statementRecord?.document === key); assert.ok(position);
  await page.goto(baseURL + '/stock/' + position.securityKey); await page.locator('main h1').waitFor();
  assert.equal(await page.locator(`tr[data-account-row="${position.accountId}"]`).count(), 0, 'This statement is genuinely absent before the drop');
  await page.goto(baseURL + '/statements'); await page.locator('[data-upload-state="ready"]').waitFor(); await page.bringToFront();
  await page.getByPlaceholder('Filter by provider or file type…').fill('Bandhan');
  const beforePublicationLoads = documentLoads;
  const start = performance.now();
  await page.locator('[data-upload-drop]').evaluate((element, base64) => {
    const data = new DataTransfer(); data.items.add(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'new-protected-statement.pdf', { type: 'application/pdf' }));
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, bytes.toString('base64'));
  const update = page.getByRole('button', { name: 'Load latest dashboard', exact: true });
  // The publish rebuilds EVERY reporting view for the whole book before this button can
  // appear (publication-views.mjs, then the git publication store writes each view as a
  // blob). `build:views` measures ~12 s of that model work locally for this book (494
  // statements, 1,753 views; the HDFC 26k-trade tape grew it), and the slower CI runner
  // plus the git blob I/O put the real publish around 30-40 s. Grouping (Stage 10qf)
  // already cut the model compute from ~58 s; this remaining time is the irreducible
  // full-rebuild cost, and it COMPLETES (the assertions below verify the published book
  // and its views), so the gate is the real time with CI margin, not the old 30 s that
  // predated the trade tapes.
  await update.waitFor({ timeout: 90_000 });
  await page.locator('tr[data-upload-status="update-ready"]').waitFor();
  assert.equal(await page.locator('tr[data-upload-status="update-ready"] [role="progressbar"]').count(), 0, 'A completed upload is no longer animated as pending');
  assert.equal(documentLoads, beforePublicationLoads, 'A completed statement never reloads the open dashboard');
  assert.equal(await page.getByPlaceholder('Filter by provider or file type…').inputValue(), 'Bandhan');
  await update.click();
  await page.locator('tr[data-upload-status="in-library"]').waitFor({ timeout: 90_000 });
  assert.equal(documentLoads, beforePublicationLoads + 1, 'The reader explicitly loads the complete new statement version once');
  assert.equal(await page.getByPlaceholder('Filter by provider or file type…').inputValue(), 'Bandhan', 'Publication discovery keeps the current search in place');
  const readyMs = performance.now() - start; publishedAt = processor.status().revision;
  fs.writeFileSync(path.join(output, 'upload-timing.json'), JSON.stringify({ readyMs, queue: 'simulated immediate start', publishedAt }));
  await page.screenshot({ path: path.join(output, 'ready.png'), fullPage: true });
  assert.equal(readControl(control).dispatches, 1);
  const snapshot = processor.snapshot();
  assert.notEqual(snapshot.revision, initial.revision);
  const documents = await processor.asset(snapshot.revision, 'audit/manifest.json'); assert.equal(documents.length, all.length);
  for (const name of Object.keys(fullBook)) {
    const actual = JSON.stringify(snapshot.book[name]).replace(/source\/uploads-rapid-[^/]+\/new-protected-statement.pdf/g, source.sourcePath);
    assert.equal(digest(actual), digest(JSON.stringify(fullBook[name])), name);
  }
  // Compare the reporting projections against the fully verified original book.
  const restorePath = text => text.replace(/source\/uploads-rapid-[^/]+\/new-protected-statement.pdf/g, source.sourcePath);
  const expectedModel = instantiate(fullBook), actualModel = instantiate(JSON.parse(restorePath(JSON.stringify(snapshot.book))));
  // The export's source list follows archive order. Compare the same ordering
  // and restore only this renamed fixture's source path; no financial field is removed.
  const ordered = docs => JSON.parse(restorePath(JSON.stringify(docs))).sort((a, b) => a.docKey < b.docKey ? -1 : a.docKey > b.docKey ? 1 : 0);
  const latest = ordered((await store.load((await store.read()).state)).documents), expectedDocs = ordered(all);
  for (const name of ['deriveTransactions', 'deriveRealisedLots', 'deriveIncome', 'deriveSales', 'buildConsolidatedSheet']) {
    const actual = JSON.stringify(actualModel[name](latest)), expected = JSON.stringify(expectedModel[name](expectedDocs));
    if (digest(actual) !== digest(expected)) {
      fs.writeFileSync(path.join(output, `${name}-actual.json`), actual);
      fs.writeFileSync(path.join(output, `${name}-expected.json`), expected);
    }
    assert.equal(digest(actual), digest(expected), name);
  }
  const provenance = await processor.asset(snapshot.revision, `provenance/documents/${key}.json`);
  assert.equal(provenance.source.sha256, digest(bytes));
  const original = processor.published().index.files[key];
  const pdf = await fetch(`${baseURL}/api/statement-data/${snapshot.revision}/statement-files/${original.file}`);
  assert.equal(digest(Buffer.from(await pdf.arrayBuffer())), digest(bytes));
  assert.ok(original.preview, 'The saved vault also prepares a protected preview');
  const preview = await context.request.get(`${baseURL}/api/statement-previews/${original.preview.file}?revision=${snapshot.revision}`);
  assert.equal(preview.status(), 200);
  const opened = await extractLayout(new Uint8Array(await preview.body()), { passwords: [], ocr: false });
  assert.equal(opened.error, null); assert.equal(opened.numPages, 4);
  const raw = execFileSync('git', ['--git-dir', remote, 'show', 'statement-publications:' + provenance.source.path]);
  assert.equal(digest(raw), digest(bytes), 'The original is durable at its recorded GitHub source path');
  const routes = ['/stock/' + position.securityKey, '/mandate/' + position.accountId, '/cio', '/monitor', '/private-market', '/family', '/sectors', '/returns', '/capital-gains', '/ledger', '/audit?file=' + key, '/statements'];
  for (const route of routes) {
    await page.goto(baseURL + route); await page.locator('main h1').first().waitFor();
    if (route.startsWith('/stock/')) await page.locator(`tr[data-account-row="${position.accountId}"]`).waitFor();
  }
  assert.equal(processor.status().revision, publishedAt, 'Navigating never manufactures another publication');
  await page.goto(baseURL + '/statements'); await page.locator('[data-upload-state="ready"]').waitFor();
  const beforeDuplicate = processor.status().revision;
  await page.locator('[data-upload-drop]').evaluate((element, base64) => {
    const data = new DataTransfer(); data.items.add(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'renamed.pdf', { type: 'application/pdf' }));
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, bytes.toString('base64'));
  await page.locator('tr[data-upload-status="duplicate"]').waitFor();
  assert.equal(processor.status().revision, beforeDuplicate);
  assert.equal(readControl(control).dispatches, 1, 'Duplicates start no extra GitHub jobs');
  await Promise.allSettled([...background]);
  processor = rapidProcessor({ ...processorConfig, initial: { ...initial, baseCommit: 'b'.repeat(40) } });
  await processor.initialize();
  assert.equal(digest(processor.snapshot().book), digest(snapshot.book), 'A code deployment retains the new statement and every financial collection');
  assert.notEqual(processor.status().revision, beforeDuplicate);
  assert.equal((await processor.asset(beforeDuplicate, 'audit/manifest.json')).length, all.length, 'Old sessions retain their immutable version after restart');
  const migratedPage = await context.newPage();
  await migratedPage.goto(baseURL + '/stock/' + position.securityKey); await migratedPage.locator(`tr[data-account-row="${position.accountId}"]`).waitFor();
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ status: 'passed', readyMs, baselineDocuments: baseline.length,
    publishedDocuments: documents.length, canonicalCollectionsChecked: Object.keys(fullBook).length, reportingProjectionsChecked: 5,
    routes, publication: publishedAt, errors, productionUploadsPerformed: 0,
    boundaries: 'GitHub REST and ref promotion use an isolated local bare Git repository; GitHub job engine, generated data views, read gateway, upload handler and browser are real; GitHub scheduling latency is excluded', requests }, null, 2));
  console.log(JSON.stringify({ status: 'passed', readyMs, routes: routes.length }));
} catch (error) {
  fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ message: error.message, errors, requests,
    browser: browser ? await Promise.all(browser.contexts().flatMap(c => c.pages()).map(async p => ({ url: p.url(), body: await p.locator('body').innerText().catch(() => '') }))) : [],
    state: processor.status(), inbox: (await inboxFor(env, github).read()).log }, null, 2));
  throw error;
} finally {
  await browser?.close(); await Promise.allSettled([...background]);
  await new Promise(resolve => gateway.close(resolve));
}
