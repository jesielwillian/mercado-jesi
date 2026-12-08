import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });

function generateTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const random = new Uint8Array(20);
  crypto.getRandomValues(random);
  return Array.from(random, (value) => alphabet[value % alphabet.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
}
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Faça login novamente para continuar." }, 401);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Sessão inválida. Entre novamente." }, 401);

    const body = await req.json();
    const action = String(body.action || "generate");

    // O próprio entregador só pode concluir a troca da senha temporária da sua conta.
    if (action === "complete") {
      const user = auth.user;
      const { data: profile, error: profileError } = await admin.from("profiles")
        .select("role,active").eq("id", user.id).maybeSingle();
      if (profileError || profile?.role !== "delivery" || !profile.active) {
        return json({ error: "Apenas um entregador ativo pode concluir esta troca." }, 403);
      }
      if (user.app_metadata?.delivery_password_change_required !== true) {
        return json({ error: "Não existe troca de senha temporária pendente." }, 409);
      }
      const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...user.app_metadata, delivery_password_change_required: false },
      });
      if (updateError) {
        console.error("reset-delivery-password: completion failed", updateError);
        return json({ error: "A senha foi alterada, mas não foi possível concluir a ativação. Tente novamente." }, 500);
      }
      return json({ ok: true, completed: true });
    }

    // Geração de senha temporária: somente proprietário ou administrador ativo.
    const { data: actor, error: actorError } = await admin.from("profiles")
      .select("role,active").eq("id", auth.user.id).maybeSingle();
    if (actorError || !actor?.active || !["owner", "admin"].includes(actor.role)) {
      return json({ error: "Somente Proprietário ou Administrador pode gerenciar o acesso dos entregadores." }, 403);
    }

    const body = await req.json();
    const targetId = String(body.user_id || "").trim();
    const password = String(body.password || "");
    const forcePasswordChange = body.force_password_change === true;

    const targetId = String(body.user_id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      return json({ error: "Entregador inválido." }, 400);
    }
    const { data: target, error: targetError } = await admin.from("profiles")
      .select("id,role,active").eq("id", targetId).maybeSingle();
    if (targetError || !target || target.role !== "delivery") return json({ error: "Perfil de entregador não encontrado." }, 404);
    if (!target.active) return json({ error: "Este entregador está inativo. Ative o cadastro antes de gerar o acesso." }, 409);

    const temporaryPassword = generateTemporaryPassword();
    const { data: targetAuth, error: getTargetError } = await admin.auth.admin.getUserById(targetId);
    if (getTargetError || !targetAuth.user) return json({ error: "A conta de autenticação deste entregador não foi encontrada." }, 404);
    const { error: updateError } = await admin.auth.admin.updateUserById(targetId, {
      password: temporaryPassword,
      app_metadata: { ...targetAuth.user.app_metadata, delivery_password_change_required: true },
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

    const { data: currentAuthUser, error: currentAuthError } = await admin.auth.admin.getUserById(targetId);
    if (currentAuthError || !currentAuthUser?.user) {
      return json({ error: "Não foi possível localizar a conta de autenticação do entregador." }, 404);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(targetId, {
      password,
      user_metadata: { ...(currentAuthUser.user.user_metadata || {}), must_change_password: forcePasswordChange },
    });
    if (updateError) {
      console.error("reset-delivery-password: temporary credential update failed", updateError);
      return json({ error: "O Supabase não conseguiu gerar o acesso temporário. Tente novamente." }, 400);
    }

    return json({ ok: true, user_id: targetId, temporary_password: temporaryPassword });

    return json({ ok: true, user_id: targetId, must_change_password: forcePasswordChange });
  } catch (error) {
    console.error("reset-delivery-password", error);
    return json({ error: "Ocorreu um erro ao gerenciar o acesso. Tente novamente." }, 500);
  }
});
