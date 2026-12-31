/**
 * A new password for a player who forgot theirs: npm run reset-password -- <name>
 * Works on the computer that runs the game's server. The player is logged out everywhere; saved games stay.
 */
import { createInterface } from "node:readline/promises";
import { accountsFile, openAccounts } from "../server/accounts.ts";

const name = process.argv.slice(2).join(" ").trim();
if (!name) { console.error("Say whose password: npm run reset-password -- <name>"); process.exit(1); }
const ask = createInterface({ input: process.stdin, output: process.stdout });
const password = await ask.question(`New password for ${name}: `);
ask.close();
const accounts = await openAccounts(accountsFile());
const r = await accounts.setPassword(name, password);
accounts.end();
console.log(r.ok ? `${r.value.name} can log in with the new password now.` : r.error);
process.exit(r.ok ? 0 : 1);
