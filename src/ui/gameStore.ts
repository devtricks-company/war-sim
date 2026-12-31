import type { GameInfo, GameRow } from "../shared";

/**
 * Where saved games are kept: with an account on the game's server, without one in this browser. Both do the same four things.
 */
export interface GameStore {
  list(): Promise<GameRow[]>;
  load(id: string): Promise<Uint8Array<ArrayBuffer>>;
  save(id: string, info: GameInfo, data: Uint8Array<ArrayBuffer>): Promise<void>;
  drop(id: string): Promise<void>;
}

/** The server said no (`status`), or did not answer (0). */
export class ServerError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** A question to the account server. Relative to the page, so the game works from any folder. */
export async function ask(path: string, init: RequestInit = {}, waitMs = 20_000): Promise<Response> {
  let r: Response;
  try { r = await fetch(new URL(`api/${path}`, document.baseURI), { ...init, credentials: "same-origin", signal: AbortSignal.timeout(waitMs) }); }
  catch { throw new ServerError(0, "The game's server does not answer."); }
  if (r.ok) return r;
  const why = (await r.json().catch(() => null)) as { error?: unknown } | null;
  throw new ServerError(r.status, typeof why?.error === "string" ? why.error : "The game's server could not do this.");
}

export const onServer: GameStore = {
  list: async () => (await (await ask("games")).json()) as GameRow[],
  load: async (id) => new Uint8Array(await (await ask(`games/${id}`)).arrayBuffer()),
  save: async (id, info, data) => {
    await ask(`games/${id}`, { method: "PUT", body: data, headers: { "content-type": "application/octet-stream", "x-game-info": encodeURIComponent(JSON.stringify(info)) } }, 60_000);
  },
  drop: async (id) => { await ask(`games/${id}`, { method: "DELETE" }); },
};

interface Kept extends GameRow { data: Uint8Array<ArrayBuffer> }
/** Where the browser does not let the page keep anything, games last until it closes. */
const memory = new Map<string, Kept>();
let browserKeeps = true;
export const inMemoryOnly = (): boolean => !browserKeeps;

let opened: Promise<IDBDatabase | null> | null = null;
const database = () => (opened ??= new Promise((done) => {
  const off = () => { browserKeeps = false; done(null); };
  try {
    const r = indexedDB.open("warsim", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("games", { keyPath: "id" }); };
    r.onsuccess = () => done(r.result);
    r.onerror = off;
    r.onblocked = off;
  } catch { off(); }
}));
function inStore<T>(db: IDBDatabase, mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const tx = db.transaction("games", mode), r = what(tx.objectStore("games"));
    tx.oncomplete = () => done(r.result);
    tx.onabort = tx.onerror = () => fail(tx.error ?? new Error("This browser has no room left for saved games."));
  });
}
export const inBrowser: GameStore = {
  list: async () => {
    const db = await database();
    const all = db ? ((await inStore(db, "readonly", (s) => s.getAll())) as Kept[]) : [...memory.values()];
    return all.map(({ data: _data, ...row }) => row).sort((a, b) => b.updated - a.updated);
  },
  load: async (id) => {
    const db = await database();
    const g = db ? ((await inStore(db, "readonly", (s) => s.get(id))) as Kept | undefined) : memory.get(id);
    if (!g) throw new Error("This game is no longer there.");
    return g.data;
  },
  save: async (id, info, data) => {
    const db = await database(), now = Date.now();
    const old = db ? ((await inStore(db, "readonly", (s) => s.get(id))) as Kept | undefined) : memory.get(id);
    const g: Kept = { id, info, data, created: old?.created ?? now, updated: now };
    if (db) await inStore(db, "readwrite", (s) => s.put(g)); else memory.set(id, g);
  },
  drop: async (id) => {
    const db = await database();
    if (db) await inStore(db, "readwrite", (s) => s.delete(id)); else memory.delete(id);
  },
};
