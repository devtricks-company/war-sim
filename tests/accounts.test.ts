import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LOGIN_DAYS, openAccounts, type Accounts } from "../server/accounts";
import { accountApi, TRIES } from "../server/api";
import { ACCOUNT_RULES, nameProblem, passwordProblem, type GameInfo, type GameRow } from "../src/shared";

const INFO: GameInfo = { title: "Persian Gulf war game", side: "You command A", kind: "war", phase: "playing", outcome: null, score: 12, timeS: 3600, leftS: 7200, engine: "0.41.0" };
const PASSWORD = "seven blue ships";

describe("names and passwords", () => {
  it("says what is wrong with a new name", () => {
    expect(nameProblem("Jay")).toBeNull();
    expect(nameProblem("آرش ۲")).toBeNull();
    expect(nameProblem(" a ")).toMatch(/at least 3/);
    expect(nameProblem("x".repeat(21))).toMatch(/at most 20/);
    expect(nameProblem("<b>Jay</b>")).toMatch(/only letters/);
  });
  it("says what is wrong with a new password", () => {
    expect(passwordProblem(PASSWORD, "Jay")).toBeNull();
    expect(passwordProblem("short", "Jay")).toMatch(/at least 8/);
    expect(passwordProblem("commander", "Commander")).toMatch(/same as the name/);
    expect(passwordProblem("aaaaaaaaaa", "Jay")).toMatch(/easy to guess/);
  });
});

describe("the account server", () => {
  let accounts: Accounts, server: Server, base: string, time: number, dir: string;
  beforeEach(async () => {
    time = 1_800_000_000_000;
    dir = mkdtempSync(join(tmpdir(), "warsim-"));
    accounts = await openAccounts(join(dir, "accounts.db"), () => time);
    const api = accountApi(async () => accounts, () => time);
    server = createServer((req, res) => void api(req, res, () => { res.statusCode = 404; res.end("the game"); }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); accounts.end(); rmSync(dir, { recursive: true }); });

  const post = (path: string, body: unknown, cookie = "", headers: Record<string, string> = {}) =>
    fetch(`${base}/api/${path}`, { method: "POST", body: JSON.stringify(body), headers: { origin: base, cookie, "content-type": "application/json", ...headers } });
  const enter = async (how: string, name: string, password = PASSWORD) => {
    const r = await post(how, { name, password });
    return { r, cookie: (r.headers.get("set-cookie") ?? "").split(";")[0]! };
  };
  const at = (cookie: string, path: string, init: RequestInit = {}) => fetch(`${base}/api/${path}`, { ...init, headers: { origin: base, cookie, ...init.headers } });
  const keep = (cookie: string, id: string, data: string, info: unknown = INFO) => at(cookie, `games/${id}`, { method: "PUT", body: data, headers: { "x-game-info": encodeURIComponent(JSON.stringify(info)) } });

  it("signs up, remembers the player, logs out and in again", async () => {
    const { r, cookie } = await enter("signup", "  Jay ");
    expect(r.status).toBe(201);
    expect(r.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Strict/);
    expect(await (await at(cookie, "me")).json()).toEqual({ game: "war-sim", player: { name: "Jay" } });
    await post("logout", {}, cookie);
    expect(await (await at(cookie, "me")).json()).toMatchObject({ player: null });
    expect((await enter("login", "jay", "wrong password")).r.status).toBe(401);
    const again = await enter("login", "JAY");
    expect(again.r.status).toBe(200);
    expect(await (await at(again.cookie, "me")).json()).toMatchObject({ player: { name: "Jay" } });
  });

  it("gives a name to one player only, and keeps no password that can be read", async () => {
    await enter("signup", "Jay");
    expect((await enter("signup", "jAY", "another password")).r.status).toBe(409);
    expect((await enter("signup", "Al", PASSWORD)).r.status).toBe(400);
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f)).includes(PASSWORD)).toBe(false);
  });

  it("keeps each player's games apart", async () => {
    const a = (await enter("signup", "Jay")).cookie, b = (await enter("signup", "Robin")).cookie;
    expect((await keep(a, "g1", "first")).status).toBe(200);
    time += 1000;
    await keep(a, "g2", "other");
    time += 1000;
    await keep(a, "g1", "first, later", { ...INFO, timeS: 7200 });
    const list = (await (await at(a, "games")).json()) as GameRow[];
    expect(list.map((g) => [g.id, g.info.timeS, g.updated - g.created])).toEqual([["g1", 7200, 2000], ["g2", 3600, 0]]);
    expect(await (await at(a, "games/g1")).text()).toBe("first, later");
    expect(await (await at(b, "games")).json()).toEqual([]);
    expect((await at(b, "games/g1")).status).toBe(404);
    await at(b, "games/g1", { method: "DELETE" });
    expect((await at(a, "games/g1")).status).toBe(200);
    await at(a, "games/g1", { method: "DELETE" });
    expect((await at(a, "games/g1")).status).toBe(404);
  });

  it("asks for a login, and refuses other websites, nonsense and too much", async () => {
    expect((await at("", "games")).status).toBe(401);
    expect((await keep("warsim_login=made-up", "g1", "x")).status).toBe(401);
    expect((await post("signup", { name: "Jay", password: PASSWORD }, "", { origin: "https://elsewhere.example" })).status).toBe(403);
    const { cookie } = await enter("signup", "Jay");
    expect((await at(cookie, "games/g1", { method: "DELETE", headers: { origin: "https://elsewhere.example" } })).status).toBe(403);
    expect((await keep(cookie, "g1", "x", { title: 5 })).status).toBe(400);
    expect((await keep(cookie, "g1", "x".repeat(ACCOUNT_RULES.gameBytes + 1)).catch(() => ({ status: 413 }))).status).toBe(413);
    expect((await fetch(`${base}/api/login`, { method: "POST", body: "{", headers: { origin: base } })).status).toBe(400);
    expect(await (await fetch(`${base}/index.html`)).text()).toBe("the game");
  });

  it("stops guessing a password, and lets the player in again later", async () => {
    await enter("signup", "Jay");
    // All at the same moment: none slips through.
    const tries = await Promise.all(Array.from({ length: TRIES.login + 2 }, (_, i) => enter("login", "Jay", `wrong guess ${i}`)));
    expect(tries.filter((x) => x.r.status === 429)).toHaveLength(2);
    expect((await enter("login", "Jay")).r.status).toBe(429);
    time += TRIES.ms + 1;
    expect((await enter("login", "Jay")).r.status).toBe(200);
  });

  it("ends a login after its time, and everywhere when the password is changed", async () => {
    const { cookie } = await enter("signup", "Jay");
    time += (LOGIN_DAYS + 1) * 86_400_000;
    expect((await at(cookie, "games")).status).toBe(401);
    const again = (await enter("login", "Jay")).cookie;
    expect(await accounts.setPassword("jay", "a brand new one")).toMatchObject({ ok: true });
    expect((await at(again, "games")).status).toBe(401);
    expect((await enter("login", "Jay")).r.status).toBe(401);
    expect((await enter("login", "Jay", "a brand new one")).r.status).toBe(200);
  });
});
