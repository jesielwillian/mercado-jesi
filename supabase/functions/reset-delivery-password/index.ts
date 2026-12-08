import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function generateTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const random = new Uint8Array(24);
  crypto.getRandomValues(random);
  return Array.from(random, (value) => alphabet[value % alphabet.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405);
  }
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("reset-delivery-password: secrets ausentes");
    return json({ error: "A função não está configurada corretamente no Supabase." }, 500);
  }

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return json({ error: "Faça login novamente para continuar." }, 401);
    }

    const { data: authData, error: authError } = await admin.auth.getUser(token);
    const actorUser = authData?.user;
    if (authError || !actorUser) {
      return json({ error: "Sessão inválida. Entre novamente." }, 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return json({ error: "Requisição inválida." }, 400);
    }
    const action = String(body.action || "generate");

    // O entregador conclui a etapa depois de alterar a senha com auth.updateUser.
    if (action === "complete") {
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("role,active")
        .eq("id", actorUser.id)
        .maybeSingle();

      if (profileError || profile?.role !== "delivery" || profile.active !== true) {
        return json({ error: "Apenas um entregador ativo pode concluir esta troca." }, 403);
      }
      if (actorUser.app_metadata?.delivery_password_change_required !== true) {
        return json({ error: "Não existe troca de senha temporária pendente." }, 409);
      }

      const { error: completionError } = await admin.auth.admin.updateUserById(actorUser.id, {
        app_metadata: {
          ...(actorUser.app_metadata || {}),
          delivery_password_change_required: false,
        },
      });
      if (completionError) {
        console.error("reset-delivery-password: completion failed", completionError);
        return json({ error: "A senha foi alterada, mas não foi possível concluir a ativação. Tente novamente." }, 500);
      }
      return json({ ok: true, completed: true });
    }

    if (action !== "generate") {
      return json({ error: "Ação não reconhecida." }, 400);
    }

    // Apenas proprietário ou administrador ativo pode gerar credenciais.
    const { data: actorProfile, error: actorProfileError } = await admin
      .from("profiles")
      .select("role,active")
      .eq("id", actorUser.id)
      .maybeSingle();

    if (
      actorProfileError ||
      actorProfile?.active !== true ||
      !["owner", "admin"].includes(actorProfile.role)
    ) {
      return json({ error: "Somente Proprietário ou Administrador ativo pode gerenciar o acesso dos entregadores." }, 403);
    }

    const targetId = String(body.user_id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      return json({ error: "Entregador inválido." }, 400);
    }

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id,role,active")
      .eq("id", targetId)
      .maybeSingle();

    if (targetError || !target || target.role !== "delivery") {
      return json({ error: "Perfil de entregador não encontrado." }, 404);
    }
    if (target.active !== true) {
      return json({ error: "Este entregador está inativo. Ative o cadastro antes de gerar o acesso." }, 409);
    }

    const { data: targetAuth, error: targetAuthError } = await admin.auth.admin.getUserById(targetId);
    if (targetAuthError || !targetAuth?.user) {
      return json({ error: "A conta de autenticação deste entregador não foi encontrada." }, 404);
    }

    const temporaryPassword = generateTemporaryPassword();
    const { error: updateError } = await admin.auth.admin.updateUserById(targetId, {
      password: temporaryPassword,
      app_metadata: {
        ...(targetAuth.user.app_metadata || {}),
        delivery_password_change_required: true,
      },
    });

    if (updateError) {
      console.error("reset-delivery-password: temporary password update failed", updateError);
      return json({ error: "O Supabase não conseguiu gerar o acesso temporário. Tente novamente." }, 400);
    }

    return json({
      ok: true,
      user_id: targetId,
      temporary_password: temporaryPassword,
      must_change_password: true,
    });
  } catch (error) {
    console.error("reset-delivery-password", error);
    return json({ error: "Ocorreu um erro ao gerenciar o acesso. Tente novamente." }, 500);
  }
});
