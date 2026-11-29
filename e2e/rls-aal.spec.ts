import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { freshTotp } from "./totp";

// F5.5 block M: the password alone opens nothing, not even outside Next.
// The Data API (PostgREST) is public — URL and publishable key ship to every
// browser — so these call it directly, the way an attacker with the password
// would: anon is refused outright, an aal1 token reads no rows and writes
// nothing (restrictive require_aal2 policies), aal2 works as before.
//
// Also: the code step must render for an aal1 session that can read no
// table — theme from the cookie, DEFAULT_THEME (no data-theme) without one.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const TABLES = [
  "accounts", "transactions", "tasks", "habits", "events", "calendar_sources", "user_settings",
  // F6 M4
  "savings_goals", "savings_contributions", "contacts", "debts", "debt_payments",
  "assets", "investment_transactions", "asset_prices", "investment_plans", "investment_plan_allocations",
  // F7 M8
  "backgrounds",
  // F8 M12
  "checkups", "checkup_visits",
];

function rest(path: string, token: string | null, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...init.headers,
    },
  });
}

async function signInWithPassword() {
  const supabase = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.signInWithPassword({
    email: process.env.E2E_EMAIL!,
    password: process.env.E2E_PASSWORD!,
  });
  expect(error).toBeNull();
  return { supabase, token: data.session!.access_token, userId: data.user!.id };
}

// user_id has no default — the app always sends its own, so does this.
function newTag(userId: string, name: string) {
  return { method: "POST", body: JSON.stringify({ user_id: userId, name, color: "#000000" }) };
}

function newContact(userId: string, name: string) {
  return { method: "POST", body: JSON.stringify({ user_id: userId, name }) };
}

// Metadata only (no Storage object) — the table's own rules are what's under test here.
function newImageBackground(userId: string, name: string, folder = userId) {
  const id = crypto.randomUUID();
  return {
    method: "POST",
    body: JSON.stringify({
      id,
      user_id: userId,
      kind: "image",
      name,
      storage_path: `${folder}/${id}.jpg`,
      size_bytes: 1000,
    }),
  };
}

async function upgradeToAal2(supabase: Awaited<ReturnType<typeof signInWithPassword>>["supabase"]) {
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factors!.totp[0].id,
    code: await freshTotp(process.env.E2E_TOTP_SECRET!),
  });
  expect(error).toBeNull();
  return (await supabase.auth.getSession()).data.session!.access_token;
}

test("anon gets no access to any table", async () => {
  for (const table of TABLES) {
    const response = await rest(`${table}?select=id`, null);
    expect(response.status, table).toBe(401);
    expect((await response.json()).code, table).toBe("42501");
  }
});

test("a password-only (aal1) token reads no rows and writes nothing; aal2 does", async () => {
  const { supabase, token: aal1, userId } = await signInWithPassword();

  for (const table of TABLES) {
    const response = await rest(`${table}?select=id`, aal1);
    expect(response.status, table).toBe(200);
    expect(await response.json(), table).toEqual([]);
  }
  const refused = await rest("tags", aal1, newTag(userId, `e2e rls aal1 ${Date.now()}`));
  expect(refused.status).toBe(403);
  expect((await refused.json()).code).toBe("42501");
  const refusedF6 = await rest("contacts", aal1, newContact(userId, `e2e rls aal1 ${Date.now()}`));
  expect(refusedF6.status).toBe(403);
  expect((await refusedF6.json()).code).toBe("42501");

  // Same session after the code: the same calls work again.
  const aal2 = await upgradeToAal2(supabase);

  const name = `e2e rls aal2 ${Date.now()}`;
  const created = await rest("tags", aal2, newTag(userId, name));
  expect(created.status).toBe(201);
  const [tag] = await created.json();
  const read = await rest(`tags?select=name&id=eq.${tag.id}`, aal2);
  expect(await read.json()).toEqual([{ name }]);
  // And the aal1 token still can't see the row that now exists.
  expect(await (await rest(`tags?select=id&id=eq.${tag.id}`, aal1)).json()).toEqual([]);

  const deleted = await rest(`tags?id=eq.${tag.id}`, aal2, { method: "DELETE" });
  expect(deleted.status).toBe(200);

  // A table from F6 (M4) behaves the same way.
  const createdContact = await rest("contacts", aal2, newContact(userId, `e2e rls aal2 ${Date.now()}`));
  expect(createdContact.status).toBe(201);
  const [contact] = await createdContact.json();
  expect(await (await rest(`contacts?select=id&id=eq.${contact.id}`, aal1)).json()).toEqual([]);
  expect(await (await rest(`contacts?select=id&id=eq.${contact.id}`, aal2)).json()).toEqual([{ id: contact.id }]);
  expect((await rest(`contacts?id=eq.${contact.id}`, aal2, { method: "DELETE" })).status).toBe(200);

  await supabase.auth.signOut({ scope: "local" });
});

// F8 M12: check-ups follow the same aal2 rule, and an appointment can never repeat — the database refuses it,
// not only the form.
test("checkups: aal1 can't write; aal2 can, and a check-up appointment can't repeat", async () => {
  const { supabase, token: aal1, userId } = await signInWithPassword();
  const checkup = (name: string) => ({
    method: "POST",
    body: JSON.stringify({ user_id: userId, name, interval_months: 6 }),
  });

  const refused = await rest("checkups", aal1, checkup(`E2E RLS prehliadka ${Date.now()}`));
  expect(refused.status).toBe(403);
  expect((await refused.json()).code).toBe("42501");

  const aal2 = await upgradeToAal2(supabase);
  const created = await rest("checkups", aal2, checkup(`E2E RLS prehliadka ${Date.now()}`));
  expect(created.status).toBe(201);
  const [row] = await created.json();
  expect(row.remind_days_before).toBe(30);
  expect(await (await rest(`checkups?select=id&id=eq.${row.id}`, aal1)).json()).toEqual([]);

  const start = new Date(Date.now() + 86_400_000);
  const event = (rrule: string | null) => ({
    method: "POST",
    body: JSON.stringify({
      user_id: userId,
      title: "E2E RLS termín",
      all_day: false,
      start_at: start.toISOString(),
      end_at: new Date(start.getTime() + 3_600_000).toISOString(),
      rrule,
      checkup_id: row.id,
    }),
  });
  const repeating = await rest("events", aal2, event("FREQ=MONTHLY"));
  expect(repeating.status).toBe(400);
  expect((await repeating.json()).code).toBe("23514");
  const oneOff = await rest("events", aal2, event(null));
  expect(oneOff.status).toBe(201);
  const [appointment] = await oneOff.json();

  // Deleting the check-up keeps the appointment as an ordinary event.
  expect((await rest(`checkups?id=eq.${row.id}`, aal2, { method: "DELETE" })).status).toBe(200);
  const kept = await rest(`events?select=checkup_id&id=eq.${appointment.id}`, aal2);
  expect(await kept.json()).toEqual([{ checkup_id: null }]);
  expect((await rest(`events?id=eq.${appointment.id}`, aal2, { method: "DELETE" })).status).toBe(200);

  await supabase.auth.signOut({ scope: "local" });
});

// F7 M8: at most 5 custom backgrounds per user, enforced by the database itself (a trigger, not only the
// server action), and the active one falls back to the built-in video when it's deleted.
test("backgrounds: aal1 can't write, the 6th is refused, deleting the active one resets the setting", async () => {
  const { supabase, token: aal1, userId } = await signInWithPassword();
  const prefix = "e2e rls bg";

  const refused = await rest("backgrounds", aal1, newImageBackground(userId, `${prefix} aal1`));
  expect(refused.status).toBe(403);
  expect((await refused.json()).code).toBe("42501");

  const aal2 = await upgradeToAal2(supabase);
  const cleanUp = () => rest(`backgrounds?name=like.${encodeURIComponent(prefix)}*`, aal2, { method: "DELETE" });
  await cleanUp();
  try {
    const existing: { id: string }[] = await (await rest("backgrounds?select=id", aal2)).json();
    const created: string[] = [];
    for (let i = existing.length; i < 5; i++) {
      const response = await rest("backgrounds", aal2, newImageBackground(userId, `${prefix} ${i + 1}`));
      expect(response.status, `background ${i + 1}`).toBe(201);
      created.push((await response.json())[0].id);
    }

    const sixth = await rest("backgrounds", aal2, newImageBackground(userId, `${prefix} 6`));
    expect(sixth.status).toBe(400);
    const sixthError = await sixth.json();
    expect(sixthError.code).toBe("23514");
    expect(sixthError.message).toBe("backgrounds_limit");

    // A path outside the owner's folder never gets in, whatever the action does.
    expect(created.length).toBeGreaterThan(0);
    await rest(`backgrounds?id=eq.${created[0]}`, aal2, { method: "DELETE" });
    const foreignFolder = await rest(
      "backgrounds",
      aal2,
      newImageBackground(userId, `${prefix} foreign`, "00000000-0000-0000-0000-000000000000"),
    );
    expect(foreignFolder.status).toBe(400);
    expect((await foreignFolder.json()).message).toContain("backgrounds_storage_path_check");

    // Active background deleted → background_id back to null (the built-in video), the row itself stays.
    const active = created[1];
    const set = await rest(`user_settings?user_id=eq.${userId}`, aal2, {
      method: "PATCH",
      body: JSON.stringify({ background_id: active }),
    });
    expect(set.status).toBe(200);
    expect((await set.json())[0].background_id).toBe(active);
    await rest(`backgrounds?id=eq.${active}`, aal2, { method: "DELETE" });
    const settings = await (await rest(`user_settings?select=background_id,user_id&user_id=eq.${userId}`, aal2)).json();
    expect(settings).toEqual([{ background_id: null, user_id: userId }]);
  } finally {
    await cleanUp();
    await supabase.auth.signOut({ scope: "local" });
  }
});

// F7 M9: files in the private backgrounds bucket, straight against the Storage API — the same rules as the
// tables: a password-only (aal1) session reads and writes nothing, aal2 only inside its own folder.
test("storage: aal1 can't read or write, aal2 only in its own folder, the bucket refuses other types", async () => {
  const aal1Session = await signInWithPassword();
  const aal2Session = await signInWithPassword();
  await upgradeToAal2(aal2Session.supabase);
  const { userId } = aal2Session;
  const aal1 = aal1Session.supabase.storage.from("backgrounds");
  const aal2 = aal2Session.supabase.storage.from("backgrounds");
  const ownPath = `${userId}/e2e-rls-${Date.now()}.jpg`;
  // Content isn't inspected by Storage, only the declared type and size (magic bytes are block V's job).
  const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
  const jpeg = new Blob([jpegHeader], { type: "image/jpeg" });

  try {
    const aal1Path = `${userId}/e2e-rls-aal1-${Date.now()}.jpg`;
    const aal1Upload = await aal1.upload(aal1Path, jpeg, { contentType: "image/jpeg" });
    expect(aal1Upload.error, "aal1 upload into its own folder").not.toBeNull();

    const own = await aal2.upload(ownPath, jpeg, { contentType: "image/jpeg" });
    expect(own.error).toBeNull();
    const listed = await aal2.list(userId);
    expect(listed.data?.map((file) => file.name)).toContain(ownPath.split("/")[1]);

    // The file exists now — aal1 still neither lists nor downloads it.
    expect((await aal1.list(userId)).data ?? []).toEqual([]);
    expect((await aal1.download(ownPath)).error).not.toBeNull();

    // One e2e user only — a random uuid folder is "someone else's" just the same (the rule compares to auth.uid()).
    const foreignPath = `${crypto.randomUUID()}/e2e-rls-foreign.jpg`;
    const foreign = await aal2.upload(foreignPath, jpeg, { contentType: "image/jpeg" });
    expect(foreign.error, "aal2 upload into another user's folder").not.toBeNull();

    const text = await aal2.upload(`${userId}/e2e-rls-${Date.now()}.txt`, new Blob(["x"], { type: "text/plain" }), {
      contentType: "text/plain",
    });
    expect(text.error, "a type outside the allow-list").not.toBeNull();

    const anon = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } }).storage.from("backgrounds");
    expect((await anon.download(ownPath)).error).not.toBeNull();
  } finally {
    await aal2.remove([ownPath]);
    expect((await aal2.list(userId, { search: "e2e-rls" })).data ?? []).toEqual([]);
    await aal1Session.supabase.auth.signOut({ scope: "local" });
    await aal2Session.supabase.auth.signOut({ scope: "local" });
  }
});

async function openCodeStep(browser: Browser, theme: string | null) {
  const context = await browser.newContext({ storageState: undefined });
  if (theme) await context.addCookies([{ name: "theme", value: theme, url: "http://localhost:3000" }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/prihlasenie");
  await page.getByLabel("Email").fill(process.env.E2E_EMAIL!);
  await page.getByLabel("Heslo").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Prihlásiť sa" }).click();
  await expect(page).toHaveURL("/prihlasenie/overenie");

  await expect(page.getByRole("heading", { name: "Overenie" })).toBeVisible();
  await expect(page.getByLabel("Kód z aplikácie")).toBeVisible();
  await expect(page.getByRole("button", { name: "Overiť" })).toBeVisible();
  return { context, page, errors };
}

test("the code step renders for an aal1 session, themed from the cookie", async ({ browser }) => {
  const amber = await openCodeStep(browser, "amber");
  await expect(amber.page.locator("html")).toHaveAttribute("data-theme", "amber");
  expect(amber.errors).toEqual([]);
  await amber.context.close();

  const fallback = await openCodeStep(browser, null);
  await expect(fallback.page.locator("html")).not.toHaveAttribute("data-theme");
  expect(fallback.errors).toEqual([]);
  await fallback.context.close();
});
