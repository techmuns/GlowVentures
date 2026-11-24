import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// Read a built read-model view from disk, transparent to compression. A view over
// Cloudflare Pages' 25 MiB static-asset cap is stored gzip-compressed at its SAME
// `.json` path by scripts/build-read-models.mjs; the gzip magic bytes (0x1f 0x8b)
// say which. The browser does the equivalent in src/lib/readModel.ts.
export function readViewJson(absPath) {
  const buf = readFileSync(absPath);
  return JSON.parse(decodeView(buf).toString("utf8"));
}

// Same, for a view fetched over HTTP (the upload e2e hits a preview server, which
// serves the stored bytes with no Content-Encoding, so fetch().json() can't decode
// a compressed view on its own).
export async function fetchViewJson(url, fetchImpl = fetch) {
  const res = await fetchImpl(url);
  const buf = Buffer.from(await res.arrayBuffer());
  return JSON.parse(decodeView(buf).toString("utf8"));
}

function decodeView(buf) {
  return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf;
}
