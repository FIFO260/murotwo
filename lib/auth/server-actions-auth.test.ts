import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

// Every Server Action is a public endpoint: each exported function of a
// "use server" file must check auth itself, before it touches Supabase —
// getCurrentUser() (aal2 only) for app data, getPartialSession() for the
// MFA step that runs before aal2. Guards future actions, not just today's.

const ROOT = join(import.meta.dirname, "../..");
const SOURCE_DIRS = ["app", "lib", "components"];

/** Actions that legitimately run without a full session. */
const ALLOWED_WITHOUT_AUTH: Record<string, string[]> = {
  "lib/auth/actions.ts": ["login", "logout"],
};
/** The only file allowed to use the aal1-tolerant check. */
const PARTIAL_SESSION_FILES = ["lib/auth/mfa/actions.ts"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function isUseServerFile(source: ts.SourceFile): boolean {
  const first = source.statements[0];
  return (
    !!first &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use server"
  );
}

function isExported(node: ts.Node): boolean {
  return ts.canHaveModifiers(node) && !!ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

type Action = { name: string; body: string } | { name: string; aliasOf: string };

/** Every top-level function with a body, exported or not — actions may delegate to a local helper. */
function localFunctions(source: ts.SourceFile): Map<string, string> {
  const functions = new Map<string, string>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
      functions.set(statement.name.text, statement.body.getText(source));
    }
  }
  return functions;
}

/**
 * Where `body` first authenticates — directly, or by calling a local helper
 * that does (e.g. `runSync()`); -1 if it never does.
 */
function authIndex(body: string, check: string, helpers: Map<string, string>, depth = 0): number {
  const direct = body.indexOf(check);
  const viaHelper = [...helpers]
    .filter(([, helperBody]) => helperBody !== body && depth < 3)
    .filter(([, helperBody]) => authIndex(helperBody, check, helpers, depth + 1) >= 0)
    .map(([name]) => body.search(new RegExp(`\\b${name}\\(`)))
    .filter((index) => index >= 0);
  const found = [direct, ...viaHelper].filter((index) => index >= 0);
  return found.length > 0 ? Math.min(...found) : -1;
}

function exportedActions(source: ts.SourceFile): Action[] {
  const actions: Action[] = [];
  for (const statement of source.statements) {
    if (!isExported(statement)) continue;
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
      actions.push({ name: statement.name.text, body: statement.body.getText(source) });
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const name = declaration.name.getText(source);
        const init = declaration.initializer;
        if (init && ts.isIdentifier(init)) actions.push({ name, aliasOf: init.text });
        else actions.push({ name, body: init?.getText(source) ?? "" });
      }
    }
  }
  return actions;
}

const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
  .map((path) => {
    const text = readFileSync(path, "utf8");
    return { path: relative(ROOT, path), source: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true) };
  })
  .filter(({ source }) => isUseServerFile(source));

describe("Server Actions authenticate", () => {
  it("finds the action files", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  for (const { path, source } of files) {
    const actions = exportedActions(source);
    const byName = new Map(actions.map((action) => [action.name, action]));
    const helpers = localFunctions(source);
    const allowed = ALLOWED_WITHOUT_AUTH[path] ?? [];
    const check = PARTIAL_SESSION_FILES.includes(path) ? "getPartialSession()" : "getCurrentUser()";

    for (const action of actions) {
      if (allowed.includes(action.name)) continue;

      it(`${path} › ${action.name} calls ${check} before Supabase`, () => {
        const target = "aliasOf" in action ? byName.get(action.aliasOf) : action;
        expect(target, `${action.name} aliases a function that isn't an exported action`).toBeDefined();
        const body = target && "body" in target ? target.body : "";

        const authAt = authIndex(body, check, helpers);
        expect(authAt, `${action.name} never calls ${check}`).toBeGreaterThanOrEqual(0);
        const clientAt = body.indexOf("createClient(");
        if (clientAt >= 0) expect(authAt, `${action.name} creates a client before ${check}`).toBeLessThan(clientAt);
      });
    }
  }

  it("keeps getPartialSession out of everything but the MFA actions", () => {
    const users = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir)))
      .map((path) => relative(ROOT, path))
      .filter((path) => readFileSync(join(ROOT, path), "utf8").includes("getPartialSession"));
    const expected = [
      "app/prihlasenie/nastavenie/page.tsx",
      "app/prihlasenie/overenie/page.tsx",
      "lib/auth/dal.ts",
      ...PARTIAL_SESSION_FILES,
    ];
    expect(users.sort()).toEqual(expected.sort());
  });
});
