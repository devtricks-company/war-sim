import type { Plugin } from "vite";
import { accountsFile, openAccounts, type Accounts } from "./accounts.ts";
import { accountApi } from "./api.ts";

/** Runs the account server inside `npm run dev` and `npx vite preview`, so that one command starts everything. */
export function accountServer(): Plugin {
  let open: Promise<Accounts> | null = null;
  // Opened when the page first asks, not when the tests or the build read this file.
  const get = () => (open ??= openAccounts(accountsFile()).catch((e: Error & { code?: string }) => {
    open = null;
    throw new Error(e.code === "ERR_UNKNOWN_BUILTIN_MODULE" ? `Accounts need Node.js 22.13 or newer. This computer has ${process.version}. Install the newest one from nodejs.org.` : `The accounts file could not be opened (${e.message}).`);
  }));
  const api = accountApi(get);
  const attach = (server: { middlewares: { use(f: typeof api): unknown } }) => { server.middlewares.use(api); };
  return { name: "warsim-accounts", configureServer: attach, configurePreviewServer: attach };
}
