import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { ACCOUNT_RULES, nameKey, nameProblem, passwordProblem, tidyName, type GameInfo, type GameRow } from "../src/shared/account.ts";

/**
 * Players and their saved games, in one SQLite file. Passwords are kept only as slow, salted hashes (scrypt), and
 * of a login only a hash of its key: who reads the file can log in as nobody.
 */

/** Outside the game's folder on purpose: it is not copied, published or put in Git with the code, and stays when the folder is replaced. */
export const accountsFile = (): string => process.env.WARSIM_ACCOUNTS || join(homedir(), ".war-sim", "accounts.db");

export const LOGIN_DAYS = 60;
const DAY = 86_400_000;

export interface Player { id: number; name: string }
export type Answer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };
const no = (status: number, error: string) => ({ ok: false as const, status, error });

export interface Accounts {
  signUp(name: string, password: string): Promise<Answer<Player>>;
  logIn(name: string, password: string): Promise<Answer<Player>>;
  setPassword(name: string, password: string): Promise<Answer<Player>>;
  /** A new login; the key goes to the browser. */
  open(player: number): string;
  whoHas(key: string): Player | null;
  close(key: string): void;
  games(player: number): GameRow[];
  game(player: number, id: string): Uint8Array | null;
  keep(player: number, id: string, info: GameInfo, data: Uint8Array): Answer<number>;
  drop(player: number, id: string): void;
  end(): void;
}

// OWASP's advice for scrypt (32 MB, three rounds): about a tenth of a second for each try.
const COST = { N: 2 ** 15, r: 8, p: 3 }, KEY_BYTES = 32;
const slowHash = (password: string, salt: Buffer, c = COST): Promise<Buffer> => new Promise((done, fail) => {
  scrypt(password.normalize("NFKC"), salt, KEY_BYTES, { ...c, maxmem: 256 * c.N * c.r }, (e, key) => (e ? fail(e) : done(key)));
});
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), (await slowHash(password, salt)).toString("base64")].join("$");
}
export async function samePassword(password: string, kept: string): Promise<boolean> {
  const [, N, r, p, salt, hash] = kept.split("$");
  const want = Buffer.from(hash ?? "", "base64");
  const got = await slowHash(password, Buffer.from(salt ?? "", "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return want.length === got.length && timingSafeEqual(want, got);
}
const keyHash = (key: string): string => createHash("sha256").update(key).digest("base64");

const TABLES = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, password TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS logins (key TEXT PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE, until INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS games (
    player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE, id TEXT NOT NULL,
    info TEXT NOT NULL, data BLOB NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (player, id));
`;

/** `file`: where it is kept, or ":memory:" in tests. Throws on a Node.js without SQLite (before 22.13). */
export async function openAccounts(file: string, now: () => number = Date.now): Promise<Accounts> {
  const { DatabaseSync: Database } = await import("node:sqlite");
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db: DatabaseSync = new Database(file);
  db.exec(TABLES);
  db.prepare("DELETE FROM logins WHERE until < ?").run(now());
  const q = {
    byKey: db.prepare("SELECT id, name, password FROM players WHERE key = ?"),
    add: db.prepare("INSERT INTO players (name, key, password, created) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO NOTHING"),
    password: db.prepare("UPDATE players SET password = ? WHERE id = ?"),
    logOutAll: db.prepare("DELETE FROM logins WHERE player = ?"),
    open: db.prepare("INSERT INTO logins (key, player, until) VALUES (?, ?, ?)"),
    who: db.prepare("SELECT p.id, p.name FROM logins l JOIN players p ON p.id = l.player WHERE l.key = ? AND l.until > ?"),
    close: db.prepare("DELETE FROM logins WHERE key = ?"),
    list: db.prepare("SELECT id, info, created, updated FROM games WHERE player = ? ORDER BY updated DESC"),
    game: db.prepare("SELECT data FROM games WHERE player = ? AND id = ?"),
    count: db.prepare("SELECT count(*) AS n FROM games WHERE player = ? AND id <> ?"),
    keep: db.prepare(`INSERT INTO games (player, id, info, data, created, updated) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (player, id) DO UPDATE SET info = excluded.info, data = excluded.data, updated = excluded.updated`),
    drop: db.prepare("DELETE FROM games WHERE player = ? AND id = ?"),
  };
  const find = (name: string) => q.byKey.get(nameKey(name)) as { id: number; name: string; password: string } | undefined;
  // Somebody who does not exist costs as much time as a wrong password.
  const nobody = await hashPassword(randomBytes(16).toString("hex"));

  return {
    async signUp(raw, password) {
      const name = tidyName(raw);
      const wrong = nameProblem(name) ?? passwordProblem(password, name);
      if (wrong) return no(400, wrong);
      const taken = no(409, "Somebody already has this name. Choose another one, or log in if it is yours.");
      if (find(name)) return taken;
      const r = q.add.run(name, nameKey(name), await hashPassword(password), now());
      return r.changes ? { ok: true, value: { id: Number(r.lastInsertRowid), name } } : taken;
    },
    async logIn(name, password) {
      const p = find(name);
      const same = await samePassword(password, p?.password ?? nobody);
      return p && same ? { ok: true, value: { id: p.id, name: p.name } } : no(401, "This name and password do not belong together. Check both and try again.");
    },
    async setPassword(name, password) {
      const p = find(name);
      if (!p) return no(404, `There is no player called ${tidyName(name)}.`);
      const wrong = passwordProblem(password, p.name);
      if (wrong) return no(400, wrong);
      q.password.run(await hashPassword(password), p.id);
      q.logOutAll.run(p.id);
      return { ok: true, value: { id: p.id, name: p.name } };
    },
    open(player) {
      const key = randomBytes(32).toString("base64url");
      q.open.run(keyHash(key), player, now() + LOGIN_DAYS * DAY);
      return key;
    },
    whoHas: (key) => { const p = q.who.get(keyHash(key), now()) as Player | undefined; return p ? { id: p.id, name: p.name } : null; },
    close: (key) => { q.close.run(keyHash(key)); },
    games: (player) => (q.list.all(player) as unknown as { id: string; info: string; created: number; updated: number }[]).map((g) => ({ ...g, info: JSON.parse(g.info) as GameInfo })),
    game: (player, id) => (q.game.get(player, id) as { data: Uint8Array } | undefined)?.data ?? null,
    keep(player, id, info, data) {
      if ((q.count.get(player, id) as { n: number }).n >= ACCOUNT_RULES.games) return no(409, `You have ${ACCOUNT_RULES.games} saved games, the most there is room for. Delete one you no longer need.`);
      const t = now();
      q.keep.run(player, id, JSON.stringify(info), data, t, t);
      return { ok: true, value: t };
    },
    drop: (player, id) => { q.drop.run(player, id); },
    end: () => db.close(),
  };
}
