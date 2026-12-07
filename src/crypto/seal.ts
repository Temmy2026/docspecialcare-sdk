// Record encryption.
//
// A record is sealed with a fresh random key (XSalsa20-Poly1305 secretbox).
// That key is then wrapped separately for each reader with an ephemeral
// x25519 box, so a reader needs only their own secret key. Storage servers
// see ciphertext and wrapped keys, never plaintext. The sha-256 of the
// ciphertext goes on-chain, so a reader can check the blob was not swapped.
import nacl from "tweetnacl";

import { bytesEqual, fromBase64, fromUtf8, sha256, toBase64, utf8 } from "./encoding.js";
import type { EncryptionKeypair } from "./keys.js";

/** The record key, boxed for one reader. All fields base64. */
export interface WrappedKey {
  box: string;
  nonce: string;
  /** Ephemeral public key used for this wrap. */
  eph: string;
}

/** What gets uploaded to off-chain storage. All binary fields base64. */
export interface SealedRecord {
  v: 1;
  ciphertext: string;
  nonce: string;
  /** Stellar account (G...) -> record key wrapped for that account. */
  keys: { [account: string]: WrappedKey };
}

export class DecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecryptionError";
  }
}

export function wrapKey(recordKey: Uint8Array, recipientPublicKey: Uint8Array): WrappedKey {
  const eph = nacl.box.keyPair();
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const box = nacl.box(recordKey, nonce, recipientPublicKey, eph.secretKey);
  return { box: toBase64(box), nonce: toBase64(nonce), eph: toBase64(eph.publicKey) };
}

export function unwrapKey(wrapped: WrappedKey, keypair: EncryptionKeypair): Uint8Array {
  const key = nacl.box.open(
    fromBase64(wrapped.box),
    fromBase64(wrapped.nonce),
    fromBase64(wrapped.eph),
    keypair.secretKey,
  );
  if (!key) throw new DecryptionError("This record key was not wrapped for your encryption key");
  return key;
}

/**
 * Encrypts `body` (any JSON value) for the given readers.
 * Returns the sealed record to upload and the ciphertext hash to put on-chain.
 */
export async function seal(
  body: unknown,
  recipients: { [account: string]: Uint8Array },
): Promise<{ sealed: SealedRecord; hash: Uint8Array }> {
  const key = nacl.randomBytes(nacl.secretbox.keyLength);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const ciphertext = nacl.secretbox(utf8(JSON.stringify(body)), nonce, key);
  const keys: SealedRecord["keys"] = {};
  for (const [account, pub] of Object.entries(recipients)) keys[account] = wrapKey(key, pub);
  key.fill(0);
  return {
    sealed: { v: 1, ciphertext: toBase64(ciphertext), nonce: toBase64(nonce), keys },
    hash: await sha256(ciphertext),
  };
}

/**
 * Decrypts a record with the reader's wrapped key. If `expectedHash` (the
 * on-chain content hash) is given, `verified` says whether the ciphertext matches it.
 */
export async function open<T = unknown>(
  record: { ciphertext: string; nonce: string; key: WrappedKey },
  keypair: EncryptionKeypair,
  expectedHash?: Uint8Array,
): Promise<{ body: T; verified: boolean }> {
  const ciphertext = fromBase64(record.ciphertext);
  const verified = expectedHash ? bytesEqual(await sha256(ciphertext), expectedHash) : false;
  const key = unwrapKey(record.key, keypair);
  const plaintext = nacl.secretbox.open(ciphertext, fromBase64(record.nonce), key);
  key.fill(0);
  if (!plaintext) throw new DecryptionError("Record ciphertext is corrupted or the key is wrong");
  return { body: JSON.parse(fromUtf8(plaintext)) as T, verified };
}

/** Re-wraps a record key you hold for a new reader (after the patient grants access). */
export function rewrap(myKey: WrappedKey, keypair: EncryptionKeypair, recipientPublicKey: Uint8Array): WrappedKey {
  const key = unwrapKey(myKey, keypair);
  try {
    return wrapKey(key, recipientPublicKey);
  } finally {
    key.fill(0);
  }
}
