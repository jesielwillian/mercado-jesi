import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const phone = digits(body?.phone);
    if (phone.length < 10 || phone.length > 13) return json({ error: "Informe um telefone válido com DDD." }, 400);

    // A resposta pública não revela se o telefone existe no cadastro.
    const { data: profiles, error: profileError } = await db
      .from("profiles")
      .select("id,full_name,phone,role,active")
      .eq("role", "delivery")
      .eq("active", true)
      .not("phone", "is", null);
    if (profileError) throw profileError;
    const matches = (profiles || []).filter((profile) => digits(profile.phone) === phone);
    if (matches.length !== 1) return json({ ok: true, message: "Se os dados corresponderem a uma conta ativa, sua solicitação foi registrada." });

    const driver = matches[0];
    const { error: insertError } = await db
      .from("delivery_password_requests")
      .insert({ delivery_id: driver.id, delivery_name: driver.full_name || "Entregador", delivery_phone: driver.phone || phone });
    if (insertError) {
      if (insertError.code === "23505") return json({ ok: true, message: "Solicitação registrada." });
      throw insertError;
    }

    return json({ ok: true, message: "Solicitação registrada. Aguarde a autorização do administrador." });
  } catch (error) {
    console.error("request-delivery-password:", error);
    return json({ error: "Não foi possível registrar a solicitação. Tente novamente mais tarde." }, 500);
  }
});
