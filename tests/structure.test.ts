import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";

/**
 * The rules that keep this code easy to work in, checked on every test run
 * (docs/ARCHITECTURE.md says why). When one fails, fix the code, not the rule.
 */

const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []));
const all = files("src");
const text = new Map(all.map((f) => [f, readFileSync(f, "utf8")]));

/** What a file really loads: imports of types alone are gone once compiled, `import()` comes later. */
function loads(f: string): string[] {
  const out: string[] = [];
  for (const s of ts.createSourceFile(f, text.get(f)!, ts.ScriptTarget.Latest, false).statements) {
    if (!(ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) || !s.moduleSpecifier || !ts.isStringLiteral(s.moduleSpecifier)) continue;
    const to = s.moduleSpecifier.text;
    const base = to.startsWith("@/") ? join("src", to.slice(2)) : to.startsWith(".") ? normalize(join(dirname(f), to)) : null;
    const hit = base && [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((p) => text.has(p));
    if (hit) out.push(hit);
  }
  return out;
}
const graph = new Map(all.map((f) => [f, loads(f)]));

describe("the shape of the code", () => {
  it("no two files import each other, however long the way round", () => {
    const done = new Set<string>();
    const loops: string[] = [];
    const walk = (f: string, path: string[]) => {
      if (path.includes(f)) return void loops.push([...path.slice(path.indexOf(f)), f].join(" > "));
      if (done.has(f)) return;
      for (const g of graph.get(f)!) walk(g, [...path, f]);
      done.add(f);
    };
    for (const f of all) walk(f, []);
    expect(loops).toEqual([]);
  });

  it("nothing a phone downloads reaches the server's code", () => {
    const seen = new Set<string>();
    const walk = (f: string) => {
      if (seen.has(f)) return;
      seen.add(f);
      graph.get(f)!.forEach(walk);
    };
    all.filter((f) => f.startsWith("src/components") || (f.startsWith("src/app") && f.endsWith(".tsx"))).forEach(walk);
    expect([...seen].filter((f) => f.startsWith("src/server"))).toEqual([]);
  });

  it("secrets are read in one place", () => {
    const readers = all.filter((f) => /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV|DOCKIN_CHANNEL)/.test(text.get(f)!));
    expect(readers.filter((f) => f !== join("src", "server", "env.ts"))).toEqual([]);
  });

  it("every API route goes through the one guarded door", () => {
    const routes = all.filter((f) => f.startsWith(join("src", "app", "api")) && f.endsWith("route.ts"));
    expect(routes.length).toBeGreaterThan(20);
    expect(routes.filter((f) => !/\bendpoint\(|\bcamu(Endpoint|Session)\(|\blmsEndpoint\(|\badminCaller\(/.test(text.get(f)!) && !f.includes(join("api", "ping")))).toEqual([]);
  });

  it("no file grows past 800 lines", () => {
    // The campus itself, block by block: one long drawing.
    const drawings = [join("src", "lib", "campus", "map", "world.ts")];
    const long = all.filter((f) => !drawings.includes(f) && text.get(f)!.split("\n").length > 800);
    expect(long).toEqual([]);
  });
});
