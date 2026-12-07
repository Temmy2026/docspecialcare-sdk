// @docspecialcare/sdk: typed client for the DocSpecialCare Soroban contract,
// plus the client-side encryption that keeps medical data off-chain.

// contract client
export { Client as CareClient } from "./generated/client.js";
export {
  CareError,
  ConsultStatus,
  LabStatus,
  RecordKind,
  Role,
  RxStatus,
  type Consultation,
  type ContractEvent,
  type LabOrder,
  type Prescription,
  type Provider,
  type Record as ChainRecord,
  type Referral,
} from "./generated/types.js";
export { careReader, createCareClient, read, submit, submitTx, type CareClientOptions } from "./client.js";
export { TESTNET, tokenById, type NetworkConfig, type TokenInfo } from "./network.js";
export {
  CareContractError,
  careErrorText,
  explainError,
  toCareError,
  type CareErrorName,
} from "./errors.js";
export { formatAmount, fromUnixSeconds, parseAmount, toUnixSeconds } from "./amounts.js";

// encryption
export {
  demoKeypair,
  exportSecret,
  generateKeypair,
  importSecret,
  keyDerivationMessage,
  keypairFromSecret,
  keypairFromSignature,
  loadOrCreateKeypair,
  localStorageKeyStore,
  MemoryKeyStore,
  signatureBytes,
  type EncryptionKeypair,
  type KeyStore,
} from "./crypto/keys.js";
export {
  DecryptionError,
  open,
  rewrap,
  seal,
  unwrapKey,
  wrapKey,
  type SealedRecord,
  type WrappedKey,
} from "./crypto/seal.js";
export { openMessage, sealMessage, videoRoomName, type SealedMessage } from "./crypto/chat.js";
export { bytesEqual, fromBase64, fromHex, sha256, toBase64, toHex } from "./crypto/encoding.js";

// records
export {
  KeyNotSharedError,
  MAX_RECORD_ID,
  MissingEncryptionKeyError,
  newRecordId,
  prepareRecord,
  readRecord,
  syncShares,
  type CareReader,
} from "./records/records.js";
export {
  HttpRecordStore,
  MemoryRecordStore,
  type HttpRecordStoreOptions,
  type RecordStore,
  type StoredRecordView,
} from "./records/store.js";
