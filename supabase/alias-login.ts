// Resolve one configured alias on the server. Supabase Auth verifies the password.
// The caller never receives the administrator's email before successful authentication.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "apikey, content-type, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const fail = () =>
  Response.json(
    { error: "Invalid username or password." },
    { status: 401, headers },
  );
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return fail();
  try {
    const { username, password } = await req.json();
    if (
      typeof username !== "string" ||
      username.trim().toLowerCase() !== "adminps" ||
      typeof password !== "string" ||
      !password.length ||
      password.length > 300
    )
      return fail();
    const base = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = await fetch(
      base + "/rest/v1/admins?select=email,id&order=created_at.asc&limit=1",
      { headers: { apikey: key, Authorization: "Bearer " + key } },
    );
    if (!admin.ok) return fail();
    const [account] = await admin.json();
    if (!account) return fail();
    const response = await fetch(base + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: Deno.env.get("SUPABASE_ANON_KEY")!,
      },
      body: JSON.stringify({ email: account.email, password }),
    });
    if (response.status === 429)
      return Response.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers },
      );
    if (!response.ok) return fail();
    const { user, access_token, refresh_token } = await response.json();
    if (user?.id !== account.id || !access_token || !refresh_token)
      return fail();
    return Response.json({ access_token, refresh_token }, { headers });
  } catch {
    return fail();
  }
});
