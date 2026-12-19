import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  const authorization = req.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const publishableKey = publishableKeys.default, secretKey = secretKeys.default;
    if (!url || !publishableKey || !secretKey) throw new Error("Server configuration is missing");
    const userClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });
    const adminClient = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: allowed, error: allowError } = await adminClient.rpc("is_perepyk_admin", { check_user_id: userData.user.id });
    if (allowError || allowed !== true) return Response.json({ error: "Admin access denied" }, { status: 403, headers: corsHeaders });
    const raw = await req.text();
    if (raw.length > 12000) return Response.json({ error: "Request too large" }, { status: 413, headers: corsHeaders });
    const body = raw ? JSON.parse(raw) : {};
    const action = typeof body.action === "string" ? body.action : "";
    const payload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
    const { data, error } = await adminClient.rpc("perepyk_admin_action", { p_actor: userData.user.id, p_action: action, p_payload: payload });
    if (error) {
      console.error("Admin action failed:", error.message);
      const denied = error.code === "42501";
      return Response.json({ error: denied ? "Admin access denied" : "Admin action failed" }, { status: denied ? 403 : 400, headers: corsHeaders });
    }
    return Response.json({ ok: true, data }, { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Admin API error:", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "Admin service unavailable" }, { status: 503, headers: corsHeaders });
  }
});