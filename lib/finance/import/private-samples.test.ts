import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Real bank exports identify a person (amounts, dates, counterparties) even
// "anonymised", so they live only in the gitignored docs/samples/private/.
// Only synthetic fixtures are committed — this guards against a stray `git add -f`.

const ROOT = join(import.meta.dirname, "../../..");
const PRIVATE_DIR = "docs/samples/private";

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

describe("private bank samples", () => {
  it("are ignored by git", () => {
    expect(() => git("check-ignore", "-q", `${PRIVATE_DIR}/csob/export.csv`)).not.toThrow();
  });

  it("have nothing tracked", () => {
    expect(git("ls-files", "--", PRIVATE_DIR)).toBe("");
  });
});
