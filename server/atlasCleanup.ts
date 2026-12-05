import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { compatiblePair } from "../src/engine/profile/pairing";
import type { PairSnapshot } from "../src/engine/profile/pairing";

function commit(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = path + ".atlas-cleanup.tmp";
  writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
  renameSync(temporary, path);
}
export function cleanAtlasStores(
  sharePath: string,
  pairPath: string,
  ledgerPath: string,
) {
  const paths = [sharePath, pairPath, ledgerPath].map((path) => resolve(path));
  if (new Set(paths).size !== 3)
    throw new Error("Cleanup requires three distinct business files.");
  const read = (path: string) =>
    existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  // Validate every configured store before changing any. Never traverse directories.
  const shares = read(sharePath),
    pairs = read(pairPath),
    ledger = read(ledgerPath);
  if (
    shares &&
    (shares.schemaVersion !== 1 || !shares.entries ||
      typeof shares.entries !== "object" ||
      Array.isArray(shares.entries))
  )
    throw new Error("Unrecognized share store; cleanup stopped.");
  if (pairs && (!Array.isArray(pairs) || pairs.some((row: { snapshot?: unknown; invitationId?: unknown }) => !row || !row.snapshot || typeof row.invitationId !== "string")))
    throw new Error("Unrecognized invitation store; cleanup stopped.");
  if (ledger && (typeof ledger !== "object" || Array.isArray(ledger) || Object.values(ledger).some(value => !["withdrawn","removed"].includes(String(value)))))
    throw new Error("Unrecognized removal ledger; cleanup stopped.");
  const keep = (pairs ?? []).filter(
    (row: { snapshot?: PairSnapshot }) =>
      row.snapshot && compatiblePair(row.snapshot, row.snapshot),
  );
  const retainedIds = new Set(
    keep.map((row: { invitationId: string }) => row.invitationId),
  );
  const retainedLedger = Object.fromEntries(
    Object.entries(ledger ?? {}).filter(
      ([key]) => retainedIds.has(key.split(":")[0]) || key.endsWith(":*"),
    ),
  );
  const removed = {
    shares: shares ? Object.keys(shares.entries).length : 0,
    invitations: (pairs ?? []).length - keep.length,
    removalIndices:
      Object.keys(ledger ?? {}).length - Object.keys(retainedLedger).length,
  };
  if (shares && removed.shares)
    commit(sharePath, { schemaVersion: shares.schemaVersion, entries: {} });
  if (pairs && removed.invitations) commit(pairPath, keep);
  if (ledger && removed.removalIndices) commit(ledgerPath, retainedLedger);
  const log = {
    schema: "personal-gravity-atlas-21",
    time: new Date().toISOString(),
    paths,
    removed,
  };
  if (removed.shares || removed.invitations || removed.removalIndices)
    commit(pairPath + ".atlas-cleanup-log.json", log);
  return log;
}
