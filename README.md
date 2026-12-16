# War Sim (working title)

A browser war simulation game: you see what your side believes, and the truth after the battle.
The plan is in `ROADMAP.md` in the project files. This is step 1, the project foundation.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install      # once
npm run dev      # starts the game, open the address it prints (usually http://localhost:5173)
```

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests, including the architecture check |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Makes the production version in `dist/` |
| `npm run check` | All three of the above, in order |

## Folders

| Folder | What lives there | May import |
|---|---|---|
| `src/sim` | The simulation engine. Runs in a Web Worker, in tests and later on a server | `shared`, `data`, `zod` |
| `src/render` | The three.js globe and everything drawn on it | anything |
| `src/ui` | React panels, Zustand interface state | anything |
| `src/data` | Equipment files and their Zod schemas | `shared`, `zod` |
| `src/shared` | Types and geo math used by both sides | nothing from the others |
| `tests` | Vitest tests | anything |
| `scripts` | Project tools, such as the architecture check | Node only |

`tests/boundaries.test.ts` fails if anything in `src/sim` imports from `render` or `ui`, imports
three.js, React or any other package except Zod, or uses `window`, `document` or other browser globals.

## Pinned versions

TypeScript 7.0.2, Vite 8.4.4, Vitest 5.1.2, React 19.3.1, three 0.187.0, Zustand 5.1.0, Zod 4.6.7.
Exact versions, no `^`, so every install is the same. `package-lock.json` pins the rest.
