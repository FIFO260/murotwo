import { beforeEach, describe, expect, it, vi } from "vitest";

// `server-only` throws by default outside Next's bundler (it only resolves
// to a no-op under the "react-server" condition, which Vitest doesn't set).
vi.mock("server-only", () => ({}));

// `connection()` throws outside a real Next.js request scope — there is
// none under Vitest, so stub it to resolve immediately.
vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

// React's cache() only memoizes inside a server render — outside one every
// call runs fresh, which is what these tests need between scenarios.
const auth = {
  getUser: vi.fn(),
  getClaims: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth })),
}));

const USER = { id: "user-1", email: "test@example.com" };

function signedIn(aal: string | undefined, sub = USER.id, factors: { status: string }[] = []) {
  auth.getUser.mockResolvedValue({ data: { user: { ...USER, factors } } });
  auth.getClaims.mockResolvedValue({ data: { claims: { sub, aal } }, error: null });
}

describe("auth DAL", () => {
  beforeEach(() => {
    auth.getUser.mockReset();
    auth.getClaims.mockReset();
  });

  it("returns null when there is no session", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    const { getCurrentUser, getSessionState } = await import("@/lib/auth/dal");

    expect(await getCurrentUser()).toBeNull();
    expect(await getSessionState()).toBeNull();
    expect(auth.getClaims).not.toHaveBeenCalled();
  });

  it("keeps a password-only session out while the user has no factor yet — setup comes first", async () => {
    signedIn("aal1");
    const { getCurrentUser, getPartialSession } = await import("@/lib/auth/dal");

    expect(await getPartialSession()).toEqual({ user: USER, aal: "aal1", hasVerifiedFactor: false });
    expect(await getCurrentUser()).toBeNull();
  });

  it("keeps a password-only session out once the user has a verified factor", async () => {
    signedIn("aal1", USER.id, [{ status: "verified" }]);
    const { getCurrentUser, getPartialSession } = await import("@/lib/auth/dal");

    expect(await getPartialSession()).toEqual({ user: USER, aal: "aal1", hasVerifiedFactor: true });
    expect(await getCurrentUser()).toBeNull();
  });

  it("ignores unverified factors (an abandoned enrollment)", async () => {
    signedIn("aal1", USER.id, [{ status: "unverified" }]);
    const { getSessionState } = await import("@/lib/auth/dal");

    expect((await getSessionState())?.hasVerifiedFactor).toBe(false);
  });

  it("reports aal2 after the second factor", async () => {
    signedIn("aal2", USER.id, [{ status: "verified" }]);
    const { getCurrentUser, getSessionState } = await import("@/lib/auth/dal");

    expect(await getSessionState()).toEqual({ user: USER, aal: "aal2", hasVerifiedFactor: true });
    expect(await getCurrentUser()).toEqual(USER);
  });

  it("treats a missing or unknown aal claim as aal1", async () => {
    signedIn(undefined);
    const { getSessionState } = await import("@/lib/auth/dal");

    expect((await getSessionState())?.aal).toBe("aal1");
  });

  it("rejects a token whose subject isn't the verified user", async () => {
    signedIn("aal2", "someone-else");
    const { getCurrentUser, getSessionState } = await import("@/lib/auth/dal");

    expect(await getSessionState()).toBeNull();
    expect(await getCurrentUser()).toBeNull();
  });

  it("rejects a token whose signature doesn't verify", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { ...USER, factors: [] } } });
    auth.getClaims.mockResolvedValue({ data: null, error: new Error("invalid JWT") });
    const { getSessionState } = await import("@/lib/auth/dal");

    expect(await getSessionState()).toBeNull();
  });
});
