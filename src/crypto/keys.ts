// Encryption keypairs (x25519). The public half is published on-chain with
// `set_encryption_key` so others can wrap record keys for its owner. The secret
// half never leaves the user's device.
import nacl from "tweetnacl";

import { concat, fromBase64, fromHex, sha256, toBase64, utf8 } from "./encoding.js";

export interface EncryptionKeypair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export function generateKeypair(): EncryptionKeypair {
  return nacl.box.keyPair();
}

export function keypairFromSecret(secretKey: Uint8Array): EncryptionKeypair {
  if (secretKey.length !== nacl.box.secretKeyLength) throw new Error("Encryption secret key must be 32 bytes");
  return nacl.box.keyPair.fromSecretKey(secretKey);
}

export const exportSecret = (kp: EncryptionKeypair): string => toBase64(kp.secretKey);
export const importSecret = (secretB64: string): EncryptionKeypair => keypairFromSecret(fromBase64(secretB64));

// ---------------------------------------------------------------- derived keys

/**
 * Text the user signs with their Stellar wallet (SEP-53 `signMessage`) to
 * derive their encryption key. Ed25519 signatures are deterministic, so the
 * same wallet always derives the same key, on any device, with nothing to back up.
 *
 * Changing this text changes every derived key: bump the version instead.
 */
export function keyDerivationMessage(account: string, contractId: string): string {
  return [
    "DocSpecialCare encryption key v1",
    `account: ${account}`,
    `contract: ${contractId}`,
    "Signing this creates your private records key. It does not move funds.",
  ].join("\n");
}

const DERIVE_DOMAIN = utf8("docspecialcare/x25519/v1");

/**
 * Turns the wallet's signature over {@link keyDerivationMessage} into a keypair.
 * Anyone who sees the signature can rebuild the key, so never send it anywhere.
 */
export async function keypairFromSignature(signature: Uint8Array): Promise<EncryptionKeypair> {
  if (signature.length !== 64) throw new Error("Expected a 64-byte ed25519 signature");
  return keypairFromSecret(await sha256(concat(DERIVE_DOMAIN, signature)));
}

/**
 * Normalises a wallet's `signMessage` output to the 64 signature bytes.
 * Freighter returns base64 (newer) or a Buffer (older); hex is accepted too.
 */
export function signatureBytes(signed: string | Uint8Array | null | undefined): Uint8Array {
  if (!signed) throw new Error("The wallet returned no signature");
  const bytes =
    typeof signed !== "string" ? new Uint8Array(signed) : /^[0-9a-f]{128}$/i.test(signed) ? fromHex(signed) : fromBase64(signed);
  if (bytes.length !== 64) throw new Error(`Expected a 64-byte signature, got ${bytes.length} bytes`);
  return bytes;
}

/**
 * INSECURE: a keypair anyone can recompute from `label`. Only for public demo
 * personas whose data is fake. Never use it for a real user.
 */
export async function demoKeypair(label: string): Promise<EncryptionKeypair> {
  return keypairFromSecret(await sha256(utf8(`docspecialcare-demo-only:${label}`)));
}

// ---------------------------------------------------------------- key storage

/** Where randomly generated secret keys are kept between sessions. */
export interface KeyStore {
  get(account: string): string | null | Promise<string | null>;
  set(account: string, secretB64: string): void | Promise<void>;
}

export class MemoryKeyStore implements KeyStore {
  private readonly keys = new Map<string, string>();
  get(account: string) {
    return this.keys.get(account) ?? null;
  }
  set(account: string, secretB64: string) {
    this.keys.set(account, secretB64);
  }
}

/** Browser `localStorage` store. The key stays on this device only, so offer an export. */
export function localStorageKeyStore(prefix = "dsc:enc:"): KeyStore {
  const ls = (globalThis as { localStorage?: Storage }).localStorage;
  if (!ls) throw new Error("localStorage is not available here; use MemoryKeyStore or a custom KeyStore");
  return {
    get: (account) => ls.getItem(prefix + account),
    set: (account, secret) => ls.setItem(prefix + account, secret),
  };
}

/** Returns the stored keypair for `account`, creating and storing a random one the first time. */
export async function loadOrCreateKeypair(account: string, store: KeyStore): Promise<EncryptionKeypair> {
  const stored = await store.get(account);
  if (stored) return importSecret(stored);
  const kp = generateKeypair();
  await store.set(account, exportSecret(kp));
  return kp;
}
