import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_KEY = Deno.env.get("RESEND_API_KEY") || "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") || "";
const ADMIN_EMAIL = "jesielwillianvieira1989@gmail.com";
const db = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c] || c));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  if (!RESEND_KEY || !EMAIL_FROM) {
    return json({ error: "O envio de e-mail ainda não está configurado. Configure RESEND_API_KEY e EMAIL_FROM nas Edge Function Secrets." }, 503);
  }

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
    const recentSince = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recent, error: recentError } = await db
      .from("delivery_password_requests")
      .select("id")
      .eq("delivery_id", driver.id)
      .gte("requested_at", recentSince)
      .limit(1);
    if (recentError) throw recentError;
    if (recent?.length) return json({ ok: true, message: "Se os dados corresponderem a uma conta ativa, sua solicitação foi registrada." });

    const { data: request, error: insertError } = await db
      .from("delivery_password_requests")
      .insert({ delivery_id: driver.id, delivery_name: driver.full_name || "Entregador", delivery_phone: driver.phone || phone })
      .select("id,requested_at")
      .single();
    if (insertError) {
      if (insertError.code === "23505") return json({ ok: true, message: "Solicitação registrada." });
      throw insertError;
    }

    const requestedAt = new Date(request.requested_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f7f4;padding:28px 12px;font-family:Arial,sans-serif;color:#183b2b"><main style="max-width:580px;margin:auto;background:#fff;border:1px solid #e1eae2;border-radius:16px;padding:28px"><p style="font-size:12px;letter-spacing:2px;color:#24734e;font-weight:bold">MERCADO JESI</p><h2>Solicitação de nova senha</h2><p>Um entregador solicitou a redefinição de acesso à central de entregas.</p><div style="background:#f4f8f4;border-radius:10px;padding:16px;margin:18px 0"><p><strong>Entregador:</strong> ${esc(driver.full_name || "Não informado")}</p><p><strong>Telefone:</strong> ${esc(driver.phone || phone)}</p><p><strong>Solicitado em:</strong> ${esc(requestedAt)}</p><p><strong>Protocolo:</strong> ${esc(request.id)}</p></div><p>Acesse o painel administrativo do Mercado Jesi, abra <strong>Entregadores</strong> e localize a solicitação pendente para gerar uma senha temporária.</p><p style="font-size:12px;color:#68786d">Por segurança, nenhuma senha é enviada por e-mail. A redefinição precisa ser autorizada no painel.</p></main></body></html>`;
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: EMAIL_FROM, to: [ADMIN_EMAIL], subject: `Mercado Jesi — nova solicitação de senha (${driver.full_name || "Entregador"})`, html }),
    });
    const emailResult = await emailResponse.json().catch(() => ({}));
    if (!emailResponse.ok) {
      console.error("Falha ao enviar aviso de recuperação:", emailResult);
      return json({ error: "A solicitação foi registrada, mas não foi possível avisar o administrador por e-mail. Entre em contato com a loja." }, 502);
    }
    return json({ ok: true, message: "Solicitação registrada." });
  } catch (error) {
    console.error("request-delivery-password:", error);
    return json({ error: "Não foi possível registrar a solicitação. Tente novamente mais tarde." }, 500);
  }
});
