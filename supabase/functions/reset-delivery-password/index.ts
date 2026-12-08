import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return json({ error: "Faça login novamente para continuar." }, 401);

    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Sessão inválida. Entre novamente." }, 401);

    const { data: actor, error: actorError } = await admin
      .from("profiles")
      .select("role,active")
      .eq("id", auth.user.id)
      .maybeSingle();

    if (actorError || !actor?.active || !["owner", "admin"].includes(actor.role)) {
      return json({ error: "Somente Proprietário ou Administrador pode redefinir senhas de entregadores." }, 403);
    }

    const body = await req.json();
    const targetId = String(body.user_id || "").trim();
    const password = String(body.password || "");

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      return json({ error: "Entregador inválido." }, 400);
    }
    if (password.length < 8 || password.length > 72) {
      return json({ error: "A nova senha deve ter entre 8 e 72 caracteres." }, 400);
    }

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id,role,active")
      .eq("id", targetId)
      .maybeSingle();

    if (targetError || !target || target.role !== "delivery") {
      return json({ error: "Perfil de entregador não encontrado." }, 404);
    }
    if (!target.active) {
      return json({ error: "Este entregador está inativo. Ative o cadastro antes de redefinir a senha." }, 409);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(targetId, { password });
    if (updateError) {
      console.error("reset-delivery-password: update failed", updateError);
      return json({ error: "O Supabase não conseguiu atualizar a senha. Tente novamente." }, 400);
    }

    return json({ ok: true, user_id: targetId });
  } catch (error) {
    console.error("reset-delivery-password", error);
    return json({ error: "Ocorreu um erro ao redefinir a senha. Tente novamente." }, 500);
  }
});
