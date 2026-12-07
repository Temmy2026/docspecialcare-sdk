// Consultation chat and video room names. Messages are boxed directly between
// the two parties' encryption keys.
import nacl from "tweetnacl";

import { concat, fromBase64, fromUtf8, sha256, toBase64, toHex, utf8 } from "./encoding.js";
import type { EncryptionKeypair } from "./keys.js";

export interface SealedMessage {
  box: string;
  nonce: string;
}

export function sealMessage(text: string, mine: EncryptionKeypair, theirPublicKey: Uint8Array): SealedMessage {
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const box = nacl.box(utf8(text), nonce, theirPublicKey, mine.secretKey);
  return { box: toBase64(box), nonce: toBase64(nonce) };
}

/** Returns the text, or `null` if the message was not sealed between these two keys. */
export function openMessage(
  message: SealedMessage,
  mine: EncryptionKeypair,
  theirPublicKey: Uint8Array,
): string | null {
  const pt = nacl.box.open(fromBase64(message.box), fromBase64(message.nonce), theirPublicKey, mine.secretKey);
  return pt ? fromUtf8(pt) : null;
}

/**
 * A video room name only the patient and provider of a consultation can derive
 * (both compute the same x25519 shared secret). Unguessable, but anyone given
 * the link can join, so treat it like a password.
 */
export async function videoRoomName(
  consultationId: bigint | number,
  mine: EncryptionKeypair,
  theirPublicKey: Uint8Array,
): Promise<string> {
  const shared = nacl.box.before(theirPublicKey, mine.secretKey);
  const digest = await sha256(concat(shared, utf8(`room:${consultationId}`)));
  shared.fill(0);
  return "DocSpecialCare-" + toHex(digest).slice(0, 32);
}
