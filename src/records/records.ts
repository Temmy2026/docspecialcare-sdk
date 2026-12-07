// High-level record flows: encrypt + upload before the on-chain call, read and
// verify afterwards, and patient-side key sharing for new viewers.
import nacl from "tweetnacl";

import { toHex } from "../crypto/encoding.js";
import type { EncryptionKeypair } from "../crypto/keys.js";
import { open, rewrap, seal } from "../crypto/seal.js";
import type { Record as ChainRecord } from "../generated/types.js";
import type { RecordStore } from "./store.js";

/** The on-chain reads the record flows need. `careReader(client)` provides one. */
export interface CareReader {
  getEncryptionKey(account: string): Promise<Uint8Array | null>;
  getRecord(recordId: string): Promise<ChainRecord | null>;
  recordsFor(account: string, offset: number, limit: number): Promise<ChainRecord[]>;
  /** Length of the account's record index: the end for paging `recordsFor`. */
  recordIndexLen(account: string): Promise<number>;
}

export class MissingEncryptionKeyError extends Error {
  constructor(readonly account: string) {
    super(`${account} has not published an encryption key yet, so records cannot be shared with them.`);
    this.name = "MissingEncryptionKeyError";
  }
}

export class KeyNotSharedError extends Error {
  constructor(readonly recordId: string) {
    super("Access is granted on-chain, but the patient's app has not shared the record key with you yet.");
    this.name = "KeyNotSharedError";
  }
}

/** Max record id length the contract accepts. */
export const MAX_RECORD_ID = 64;

/** Random record id such as `lab-3f9c0a1b2c3d4e5f`. `prefix` is cleaned to [a-z0-9-]. */
export function newRecordId(prefix: string): string {
  const clean = prefix.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32) || "rec";
  return `${clean}-${toHex(nacl.randomBytes(8))}`;
}

async function publicKeys(reader: CareReader, accounts: string[]) {
  const out: { [account: string]: Uint8Array } = {};
  for (const a of new Set(accounts)) {
    const k = await reader.getEncryptionKey(a);
    if (!k) throw new MissingEncryptionKeyError(a);
    out[a] = k;
  }
  return out;
}

/**
 * Encrypts `body` for `readers` and uploads it. Returns the `id` and `hash` to
 * pass to the on-chain call (`add_record`, `refer_to_specialist`, `order_lab_test`,
 * `submit_lab_result`, `issue_prescription`). Readers must match the accounts
 * the contract will grant: patient and uploader at least.
 */
export async function prepareRecord(args: {
  reader: CareReader;
  store: RecordStore;
  prefix: string;
  body: unknown;
  readers: string[];
}): Promise<{ id: string; hash: Uint8Array }> {
  const pubs = await publicKeys(args.reader, args.readers);
  const { sealed, hash } = await seal(args.body, pubs);
  const id = newRecordId(args.prefix);
  await args.store.put(id, sealed);
  return { id, hash };
}

/**
 * Fetches and decrypts a record. `verified` is true when the ciphertext matches
 * the hash on-chain; show a warning if it is false.
 */
export async function readRecord<T = unknown>(args: {
  reader: CareReader;
  store: RecordStore;
  id: string;
  account: string;
  keypair: EncryptionKeypair;
}): Promise<{ body: T; verified: boolean; chain: ChainRecord | null }> {
  const [chain, stored] = await Promise.all([
    args.reader.getRecord(args.id),
    args.store.get(args.id, args.account),
  ]);
  if (!stored) throw new Error(`Record ${args.id} not found in storage`);
  if (!stored.key) throw new KeyNotSharedError(args.id);
  const { body, verified } = await open<T>(
    { ciphertext: stored.ciphertext, nonce: stored.nonce, key: stored.key },
    args.keypair,
    chain?.content_hash,
  );
  return { body, verified, chain };
}

/**
 * Patient side: makes sure every on-chain viewer of the patient's records has a
 * wrapped key. Call it after `grant_access` / `assign_pharmacy`, and on app
 * load, which covers wallets that redirect away mid-flow. Returns how many keys it shared.
 *
 * Viewers without a published encryption key are skipped and picked up on a later run.
 */
export async function syncShares(args: {
  reader: CareReader;
  store: RecordStore;
  account: string;
  keypair: EncryptionKeypair;
  pageSize?: number;
}): Promise<number> {
  const pageSize = args.pageSize ?? 50;
  let shared = 0;
  const total = await args.reader.recordIndexLen(args.account);
  for (let offset = 0; offset < total; offset += pageSize) {
    const page = await args.reader.recordsFor(args.account, offset, pageSize);
    for (const rec of page) {
      if (rec.patient !== args.account || rec.viewers.length < 2) continue;
      const stored = await args.store.get(rec.id, args.account);
      if (!stored?.key) continue;
      for (const viewer of rec.viewers) {
        if (stored.holders.includes(viewer)) continue;
        const pub = await args.reader.getEncryptionKey(viewer);
        if (!pub) continue;
        await args.store.putKey(rec.id, viewer, rewrap(stored.key, args.keypair, pub));
        shared++;
      }
    }
  }
  return shared;
}
