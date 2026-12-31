import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { ACCOUNT_RULES } from "../src/shared/account.ts";
import { LOGIN_DAYS, type Accounts, type Player } from "./accounts.ts";

/**
 * The account server's addresses, all under api/. It runs inside the game's own server (plugin.ts), and works in
 * any other Node.js server too: `(req, res, next)`.
 *
 *   GET  api/me                who is logged in
 *   POST api/signup, api/login, api/logout
 *   GET  api/games             the saved games, without the games themselves
 *   GET, PUT, DELETE api/games/<id>
 */
const COOKIE = "warsim_login";
const Login = z.object({ name: z.string().max(200), password: z.string().max(1000) });
const Info = z.object({
  title: z.string().max(200), side: z.string().max(200), kind: z.enum(["war", "free"]), phase: z.enum(["playing", "ended"]),
  outcome: z.enum(["victory", "defeat"]).nullable(), score: z.number().nullable(), timeS: z.number(), leftS: z.number().nullable(), engine: z.string().max(20), before: z.boolean().optional(),
});

class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** At most this many tries in a quarter of an hour. Counted in memory: a restart forgets them. */
export const TRIES = { login: 10, address: 60, signup: 20, ms: 15 * 60_000 } as const;
function counter(now: () => number) {
  const seen = new Map<string, number[]>();
  const recent = (k: string) => (seen.get(k) ?? []).filter((t) => t > now() - TRIES.ms);
  return {
    full: (k: string, most: number) => recent(k).length >= most,
    add: (k: string) => { if (seen.size > 10_000) seen.clear(); seen.set(k, [...recent(k), now()]); },
    clear: (k: string) => { seen.delete(k); },
  };
}

async function bodyOf(req: IncomingMessage, most: number): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  if (Number(req.headers["content-length"] ?? 0) > most) throw new Refused(413, "This is too large to save.");
  for await (const p of req as AsyncIterable<Buffer>) {
    size += p.length;
    if (size > most) throw new Refused(413, "This is too large to save.");
    parts.push(p);
  }
  return Buffer.concat(parts);
}

const keyIn = (req: IncomingMessage): string | null => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? "")?.[1] ?? null;
const cookie = (req: IncomingMessage, key: string, days: number): string => {
  const safe = "encrypted" in req.socket || req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  // HttpOnly: no script can read it. SameSite: other websites cannot use it.
  return `${COOKIE}=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${days * 86_400}${safe}`;
};

/** Only the game's own pages may change anything. */
function ownPage(req: IncomingMessage): boolean {
  const from = req.headers.origin;
  if (!from) return !req.headers["sec-fetch-site"] || req.headers["sec-fetch-site"] === "same-origin";
  try { return new URL(from).host === req.headers.host; } catch { return false; }
}

export type Handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;

/** `get` opens the accounts the first time they are needed, and throws a readable reason when that is not possible. */
export function accountApi(get: () => Promise<Accounts>, now: () => number = Date.now): Handler {
  const tries = counter(now);
  return async (req, res, next) => {
    const path = /^\/api\/([^?]*)/.exec(req.url ?? "")?.[1];
    if (path === undefined) return next();
    const send = (status: number, value: unknown) => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(value));
    };
    try {
      const method = req.method ?? "GET", from = req.socket.remoteAddress ?? "";
      if (method !== "GET" && !ownPage(req)) throw new Refused(403, "Only the game itself may do this.");
      let accounts: Accounts;
      try { accounts = await get(); } catch (e) { return send(503, { error: (e as Error).message }); }
      const login = async () => {
        const r = Login.safeParse(JSON.parse((await bodyOf(req, 10_000)).toString("utf8")));
        if (!r.success) throw new Refused(400, "Fill in a name and a password.");
        return r.data;
      };
      const welcome = (status: number, p: Player) => {
        const old = keyIn(req);
        if (old) accounts.close(old);
        res.setHeader("set-cookie", cookie(req, accounts.open(p.id), LOGIN_DAYS));
        send(status, { game: "war-sim", player: { name: p.name } });
      };
      const key = keyIn(req);
      const player = key ? accounts.whoHas(key) : null;

      if (path === "me" && method === "GET") return send(200, { game: "war-sim", player: player && { name: player.name } });
      if (path === "signup" && method === "POST") {
        const who = `new ${from}`;
        if (tries.full(who, TRIES.signup)) throw new Refused(429, "Too many new accounts from here. Try again in a quarter of an hour.");
        const x = await login(), r = await accounts.signUp(x.name, x.password);
        if (!r.ok) throw new Refused(r.status, r.error);
        tries.add(who);
        return welcome(201, r.value);
      }
      if (path === "login" && method === "POST") {
        const x = await login(), who = `in ${from} ${x.name.toLowerCase()}`, all = `in ${from}`;
        if (tries.full(who, TRIES.login) || tries.full(all, TRIES.address)) throw new Refused(429, "Too many wrong tries. Wait a quarter of an hour, then try again.");
        // Counted before the check, so that many tries at the same moment do not slip through.
        tries.add(who); tries.add(all);
        const r = await accounts.logIn(x.name, x.password);
        if (!r.ok) throw new Refused(r.status, r.error);
        tries.clear(who);
        return welcome(200, r.value);
      }
      if (path === "logout" && method === "POST") {
        if (key) accounts.close(key);
        res.setHeader("set-cookie", cookie(req, "", 0));
        return send(200, {});
      }

      const id = /^games(?:\/([\w-]{1,40}))?$/.exec(path);
      if (!id) throw new Refused(404, "There is nothing here.");
      if (!player) throw new Refused(401, "Log in first.");
      if (id[1] === undefined) {
        if (method !== "GET") throw new Refused(405, "This is not possible here.");
        return send(200, accounts.games(player.id));
      }
      if (method === "GET") {
        const data = accounts.game(player.id, id[1]);
        if (!data) throw new Refused(404, "This game is no longer there.");
        res.writeHead(200, { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
        res.end(data);
        return;
      }
      if (method === "PUT") {
        const info = Info.safeParse(JSON.parse(decodeURIComponent(String(req.headers["x-game-info"] ?? "null"))));
        if (!info.success) throw new Refused(400, "This is not a saved game.");
        const data = await bodyOf(req, ACCOUNT_RULES.gameBytes);
        if (!data.length) throw new Refused(400, "This is not a saved game.");
        const r = accounts.keep(player.id, id[1], info.data, data);
        if (!r.ok) throw new Refused(r.status, r.error);
        return send(200, { updated: r.value });
      }
      if (method === "DELETE") { accounts.drop(player.id, id[1]); return send(200, {}); }
      throw new Refused(405, "This is not possible here.");
    } catch (e) {
      if (res.headersSent) { res.end(); return; }
      if (e instanceof Refused) return send(e.status, { error: e.message });
      if (e instanceof SyntaxError || e instanceof URIError) return send(400, { error: "This could not be read." });
      console.error("Account server:", e);
      send(500, { error: "Something went wrong on the server." });
    }
  };
}
