import { selectedReadModels as manifest } from "./runtimeBook";
import { hasRuntimeBook, statementAsset } from "./runtimeBook";
import { requestDeadline } from "./requestDeadline";
import { markDeploymentChanged } from './deploymentVersion';

// Content-addressed URLs keep an open tab on its own deployment's book. Failed
// reads are evicted so another visit can recover; concurrent cards share a read.
const reads = new Map<string, Promise<unknown | null>>();
export const readModelBase = hasRuntimeBook() ? statementAsset("").replace(/\/$/, "") : `${import.meta.env?.BASE_URL ?? "/"}views/${manifest.revision}`;
export function readModel<T>(path: string): Promise<T | null> {
  let pending = reads.get(path);
  if (!pending) {
    pending = (async () => {
      const deadline = requestDeadline(15_000);
      try {
        const response = await fetch(`${readModelBase}/${path}`, { signal: deadline.signal });
        if (response.status === 409) { markDeploymentChanged(); return null; }
        if (!response.ok) return null;
        // A large view is stored gzip-compressed at its own .json path — Cloudflare
        // Pages caps a static asset at 25 MiB (scripts/build-read-models.mjs). The
        // gzip magic bytes say which; a plain small view skips the decompression.
        const bytes = new Uint8Array(await response.arrayBuffer());
        const text = bytes[0] === 0x1f && bytes[1] === 0x8b
          ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
          : new TextDecoder().decode(bytes);
        return JSON.parse(text) as T;
      } catch { return null; }
      finally { deadline.dispose(); }
    })().then((value) => { if (value === null) reads.delete(path); return value; });
    reads.set(path, pending);
  }
  return pending as Promise<T | null>;
}
