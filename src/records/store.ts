// Off-chain storage for sealed records. The SDK does not care where blobs
// live: implement `RecordStore` for your backend (HTTP API, S3, IPFS, ...).
import type { SealedRecord, WrappedKey } from "../crypto/seal.js";

/** What one reader gets back for a record: the ciphertext and their own wrapped key. */
export interface StoredRecordView {
  ciphertext: string;
  nonce: string;
  /** This reader's wrapped key, or null if nobody has shared it with them yet. */
  key: WrappedKey | null;
  /** Accounts that currently have a wrapped key. */
  holders: string[];
}

export interface RecordStore {
  /** Uploads a new sealed record. Must refuse to overwrite an existing id. */
  put(id: string, sealed: SealedRecord): Promise<void>;
  /** Fetches a record as seen by `account`; `null` if the id is unknown. */
  get(id: string, account: string): Promise<StoredRecordView | null>;
  /** Adds or replaces the wrapped key for `account`. */
  putKey(id: string, account: string, key: WrappedKey): Promise<void>;
}

/** In-memory store, for tests and local demos. */
export class MemoryRecordStore implements RecordStore {
  private readonly records = new Map<string, SealedRecord>();

  async put(id: string, sealed: SealedRecord) {
    if (this.records.has(id)) throw new Error(`Record ${id} already exists`);
    this.records.set(id, structuredClone(sealed));
  }

  async get(id: string, account: string): Promise<StoredRecordView | null> {
    const r = this.records.get(id);
    if (!r) return null;
    return { ciphertext: r.ciphertext, nonce: r.nonce, key: r.keys[account] ?? null, holders: Object.keys(r.keys) };
  }

  async putKey(id: string, account: string, key: WrappedKey) {
    const r = this.records.get(id);
    if (!r) throw new Error(`Record ${id} not found`);
    r.keys[account] = key;
  }
}

export interface HttpRecordStoreOptions {
  /** e.g. "https://app.example.com/api". Routes used: POST /records, GET /records/:id?account=, POST /records/:id/keys */
  baseUrl: string;
  fetch?: typeof fetch;
  /** Extra headers on every request, e.g. a session token. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
}

/**
 * Client for a simple JSON API holding sealed records (the docspecialcare-web
 * routes). The server only ever handles ciphertext and wrapped keys. It
 * should still check `can_access` on-chain before serving a wrapped key.
 */
export class HttpRecordStore implements RecordStore {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: HttpRecordStoreOptions) {
    this.base = opts.baseUrl.replace(/\/+$/, "");
    this.fetchFn = opts.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const headers = { "content-type": "application/json", ...(await this.opts.headers?.()) };
    return this.fetchFn(this.base + path, { ...init, headers: { ...headers, ...init?.headers } });
  }

  private static async fail(res: Response, what: string): Promise<never> {
    let detail = res.statusText;
    try {
      detail = ((await res.json()) as { error?: string }).error ?? detail;
    } catch {
      /* not JSON */
    }
    throw new Error(`${what} failed (${res.status}): ${detail}`);
  }

  async put(id: string, sealed: SealedRecord) {
    const res = await this.request("/records", { method: "POST", body: JSON.stringify({ id, ...sealed }) });
    if (!res.ok) await HttpRecordStore.fail(res, "Record upload");
  }

  async get(id: string, account: string) {
    const res = await this.request(`/records/${encodeURIComponent(id)}?account=${encodeURIComponent(account)}`);
    if (res.status === 404) return null;
    if (!res.ok) await HttpRecordStore.fail(res, "Record fetch");
    return (await res.json()) as StoredRecordView;
  }

  async putKey(id: string, account: string, key: WrappedKey) {
    const res = await this.request(`/records/${encodeURIComponent(id)}/keys`, {
      method: "POST",
      body: JSON.stringify({ account, key }),
    });
    if (!res.ok) await HttpRecordStore.fail(res, "Key share");
  }
}
