// One-use authentication with a high-entropy private setup code. Never log the request.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};
const answer = (error = "", status = 200) =>
  Response.json({ error }, { headers, status });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return answer("Use POST", 405);
  try {
    const { code, email, password } = await req.json();
    if (
      typeof code !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      password.length < 12 ||
      password.length > 72 ||
      code.length > 100
    )
      return answer(
        "Use a valid email, setup code and 12–72 character password.",
        400,
      );
    const hash_value = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(code.trim()),
        ),
      ),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    const base = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const post = (path: string, payload: unknown) =>
      fetch(base + path, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    const reserve = await post("/rest/v1/rpc/reserve_activation", {
      hash_value,
    });
    if (!reserve.ok || (await reserve.json()) !== true)
      return answer(
        "Setup code invalid, already used or expired. Wait 30 seconds between attempts.",
        403,
      );
    const user = await post("/auth/v1/admin/users", {
      email,
      password,
      email_confirm: true,
    });
    if (!user.ok)
      return answer(
        "Account could not be created. Check the email and password, then wait 30 seconds before retrying.",
        422,
      );
    const { id } = await user.json();
    const saved = await post("/rest/v1/rpc/finish_activation", {
      account: id,
      address: email,
      hash_value,
    });
    if (!saved.ok)
      return answer(
        "Contact the project owner to finish admin setup in Supabase.",
        500,
      );
    return answer();
  } catch {
    return answer("Unable to activate. Check the details and try again.", 400);
  }
});
