// What a signed-in browser could read and write through Supabase's data API with the session it holds right now —
// run in the page by 09_security.robot. Reads the session cookie the app set (sb-<ref>-auth-token, maybe split into
// .0/.1 chunks, maybe "base64-"-encoded), then queries the API the way the app's own browser client would.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions -- a bare function the Browser library evaluates
async ({ url, key, tables }) => {
  const ref = new URL(url).hostname.split(".")[0];
  const jar = Object.fromEntries(
    document.cookie.split("; ").filter(Boolean).map((cookie) => {
      const at = cookie.indexOf("=");
      return [cookie.slice(0, at), decodeURIComponent(cookie.slice(at + 1))];
    }),
  );
  const base = `sb-${ref}-auth-token`;
  let raw =
    jar[base] ??
    Object.keys(jar)
      .filter((name) => name.startsWith(`${base}.`))
      .sort((a, b) => Number(a.split(".").pop()) - Number(b.split(".").pop()))
      .map((name) => jar[name])
      .join("");
  if (!raw) return { error: "no session cookie" };
  const fromBase64 = (text) => {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "===".slice((b64.length + 3) % 4);
    return new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
  };
  if (raw.startsWith("base64-")) raw = fromBase64(raw.slice(7));
  const token = JSON.parse(raw).access_token;
  const claims = JSON.parse(fromBase64(token.split(".")[1]));
  const headers = { apikey: key, Authorization: `Bearer ${token}` };

  const reads = {};
  for (const table of tables) {
    const response = await fetch(`${url}/rest/v1/${table}?select=id&limit=5`, { headers });
    reads[table] = response.ok ? (await response.json()).length : `HTTP ${response.status}`;
  }
  const write = await fetch(`${url}/rest/v1/tags`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ user_id: claims.sub, name: `RF security ${Date.now()}` }),
  });
  return { aal: claims.aal, reads, writeStatus: write.status };
}
