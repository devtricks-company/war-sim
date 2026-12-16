import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/**
 * Architecture rule 1 from the roadmap: the simulation (src/sim) never depends on the browser page.
 * It may import from src/shared and src/data, and from a short list of pure packages.
 */
export const SIM_ALLOWED_PACKAGES = ["zod"];
export const SIM_ALLOWED_DIRS = ["sim", "shared", "data"];
/** Browser globals the engine must not touch. */
export const SIM_FORBIDDEN_GLOBALS = ["window", "document", "navigator", "localStorage", "requestAnimationFrame"];

export interface Violation {
  file: string;
  line: number;
  message: string;
}

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s*["']([^"']+)["']/g;

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/\/\/.*$/gm, "");
}

/** Checks one file's source. `srcRoot` is the absolute path of src/. */
export function checkSimSource(file: string, source: string, srcRoot: string): Violation[] {
  const out: Violation[] = [];
  const code = stripComments(source);
  const lineOf = (index: number) => code.slice(0, index).split("\n").length;

  for (const m of code.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3] ?? "";
    const line = lineOf(m.index ?? 0);
    if (spec.startsWith(".")) {
      const target = resolve(file, "..", spec);
      const top = relative(srcRoot, target).split(sep)[0] ?? "";
      if (!SIM_ALLOWED_DIRS.includes(top)) {
        out.push({ file, line, message: `sim must not import "${spec}" (src/${top})` });
      }
    } else {
      const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : (spec.split("/")[0] ?? spec);
      if (!SIM_ALLOWED_PACKAGES.includes(pkg)) {
        out.push({ file, line, message: `sim must not import package "${spec}"` });
      }
    }
  }
  for (const g of SIM_FORBIDDEN_GLOBALS) {
    for (const m of code.matchAll(new RegExp(`(?<![\\w.$])${g}\\b`, "g"))) {
      out.push({ file, line: lineOf(m.index ?? 0), message: `sim must not use browser global "${g}"` });
    }
  }
  return out;
}

export function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return listFiles(p);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [p] : [];
  });
}

export function checkSimFolder(srcRoot: string): Violation[] {
  return listFiles(join(srcRoot, "sim")).flatMap((f) => checkSimSource(f, readFileSync(f, "utf8"), srcRoot));
}
