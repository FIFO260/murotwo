import { describe, expect, it } from "vitest";

import { proxyRedirect } from "@/lib/auth/proxy-routing";

describe("proxyRedirect", () => {
  it("sends a visitor without a session to sign in", () => {
    expect(proxyRedirect("/prihlasenie", null)).toBeNull();
    for (const path of ["/", "/financie", "/zabezpecenie", "/prihlasenie/overenie", "/prihlasenie/nastavenie"]) {
      expect(proxyRedirect(path, null), path).toBe("/prihlasenie");
    }
  });

  it("keeps a password-only session on the second step", () => {
    expect(proxyRedirect("/prihlasenie/overenie", "aal1")).toBeNull();
    expect(proxyRedirect("/prihlasenie/nastavenie", "aal1")).toBeNull();
    for (const path of ["/", "/financie", "/zabezpecenie", "/dev/ui", "/prihlasenie"]) {
      expect(proxyRedirect(path, "aal1"), path).toBe("/prihlasenie/overenie");
    }
  });

  it("lets a full session into the app and the backup-factor step, not back to sign in", () => {
    for (const path of ["/", "/financie", "/zabezpecenie", "/prihlasenie/nastavenie"]) {
      expect(proxyRedirect(path, "aal2"), path).toBeNull();
    }
    expect(proxyRedirect("/prihlasenie", "aal2")).toBe("/");
    expect(proxyRedirect("/prihlasenie/overenie", "aal2")).toBe("/");
  });
});
