import type { AssembledTransaction, ClientOptions, Result } from "@stellar/stellar-sdk/contract";

import { CareContractError, toCareError } from "./errors.js";
import { Client } from "./generated/client.js";
import { TESTNET, type NetworkConfig } from "./network.js";
import type { CareReader } from "./records/records.js";

export interface CareClientOptions {
  /** Defaults to {@link TESTNET}. */
  network?: NetworkConfig;
  /** Overrides `network.contractId`. */
  contractId?: string;
  /** The connected account (G...). Needed to build transactions, not for reads. */
  publicKey?: string;
  /** Wallet signer, e.g. Freighter's `signTransaction`. */
  signTransaction?: ClientOptions["signTransaction"];
  signAuthEntry?: ClientOptions["signAuthEntry"];
  allowHttp?: boolean;
}

/**
 * Typed client for the DocSpecialCare contract. Every method simulates first;
 * call `submit(tx)` to sign, send and unwrap the result.
 *
 * ```ts
 * const care = createCareClient({ publicKey, signTransaction });
 * const id = await submit(care.book_consultation({ patient: publicKey, provider, slot_start, referral_id: null }));
 * ```
 */
export function createCareClient(opts: CareClientOptions = {}): Client {
  const network = opts.network ?? TESTNET;
  return new Client({
    contractId: opts.contractId ?? network.contractId,
    networkPassphrase: network.networkPassphrase,
    rpcUrl: network.rpcUrl,
    publicKey: opts.publicKey,
    signTransaction: opts.signTransaction,
    signAuthEntry: opts.signAuthEntry,
    allowHttp: opts.allowHttp,
  });
}

function isResult(v: unknown): v is Result<unknown> {
  return !!v && typeof v === "object" && "isErr" in v && typeof (v as Result<unknown>).isErr === "function";
}

type Unwrapped<T> = T extends Result<infer U, infer _E> ? U : T;

const CONTRACT_ERROR = /Error\(Contract, #(\d+)\)/;

/**
 * The Stellar SDK reports contract errors as `Err({ message: <doc comment> })`,
 * which is empty for undocumented variants, so recover the numeric code from
 * the simulation error instead.
 */
function errorFrom(err: { message: string }, simulationError: unknown): Error {
  const m = String(simulationError ?? "").match(CONTRACT_ERROR) ?? err.message.match(CONTRACT_ERROR);
  const byCode = m ? CareContractError.fromCode(Number(m[1])) : undefined;
  return byCode ?? CareContractError.fromName(err.message) ?? new Error(err.message || "Contract call failed");
}

function simulationError(tx: AssembledTransaction<unknown>): unknown {
  const sim = tx.simulation as { error?: unknown } | undefined;
  return sim?.error;
}

function unwrap<T>(value: T, simError?: unknown): Unwrapped<T> {
  if (isResult(value)) {
    if (value.isErr()) throw errorFrom(value.unwrapErr(), simError);
    return value.unwrap() as Unwrapped<T>;
  }
  return value as Unwrapped<T>;
}

/**
 * Reads a view method's simulated result, throwing `CareContractError` for contract errors.
 * `await read(care.get_provider({ account }))`
 */
export async function read<T>(tx: Promise<AssembledTransaction<T>> | AssembledTransaction<T>): Promise<Unwrapped<T>> {
  try {
    const assembled = await tx;
    return unwrap(assembled.result, simulationError(assembled));
  } catch (e) {
    throw toCareError(e) ?? e;
  }
}

/**
 * Signs and sends a state-changing call, waits for it, and returns its value
 * plus the transaction hash (for explorer links). Contract errors found in
 * simulation are thrown before the wallet is asked to sign.
 */
export async function submitTx<T>(
  tx: Promise<AssembledTransaction<T>> | AssembledTransaction<T>,
): Promise<{ result: Unwrapped<T>; hash: string | undefined }> {
  try {
    const assembled = await tx;
    unwrap(assembled.result, simulationError(assembled)); // fail fast on simulation errors
    const sent = await assembled.signAndSend();
    return { result: unwrap(sent.result as T), hash: sent.sendTransactionResponse?.hash };
  } catch (e) {
    throw toCareError(e) ?? e;
  }
}

/** Like {@link submitTx}, returning only the value. */
export async function submit<T>(tx: Promise<AssembledTransaction<T>> | AssembledTransaction<T>): Promise<Unwrapped<T>> {
  return (await submitTx(tx)).result;
}

const asBytes = (v: Uint8Array | null | undefined): Uint8Array | null => (v ? new Uint8Array(v) : null);

/** Adapts a contract client to the {@link CareReader} interface used by the record flows. */
export function careReader(client: Client): CareReader {
  return {
    getEncryptionKey: async (account) => asBytes(await read(client.get_encryption_key({ account }))),
    getRecord: async (recordId) => {
      const r = await read(client.get_record({ record_id: recordId }));
      return r ? { ...r, content_hash: new Uint8Array(r.content_hash) } : null;
    },
    recordsFor: (account, offset, limit) => read(client.records_for({ account, offset, limit })),
    recordIndexLen: (account) => read(client.record_index_len({ account })),
  };
}
