import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function generateTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Faça login novamente para continuar." }, 401);

    const { data: authData, error: authError } = await admin.auth.getUser(token);
    const actorUser = authData?.user;
    if (authError || !actorUser) {
      return json({ error: "Sessão inválida. Entre novamente." }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "generate");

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

      const { error: updateError } = await admin.auth.admin.updateUserById(actorUser.id, {
        app_metadata: {
          ...(actorUser.app_metadata || {}),
          delivery_password_change_required: false,
        },
      });
      if (updateError) {
        console.error("Falha ao concluir troca de senha:", updateError);
        return json({ error: "Não foi possível concluir a alteração. Tente novamente." }, 500);
      }
      return json({ ok: true, completed: true });
    }

    if (!["generate", "recover", "mark_sent", "clear_history"].includes(action)) {
      return json({ error: "Ação inválida." }, 400);
    }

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

    if (action === "clear_history") {
      // Remove somente solicitações já autorizadas/concluídas. As pendentes permanecem intactas.
      // A FK ON DELETE CASCADE apaga junto as senhas temporárias armazenadas.
      const { data: deleted, error: deleteError } = await admin
        .from("delivery_password_requests")
        .delete()
        .in("status", ["approved", "completed"])
        .select("id");
      if (deleteError) {
        console.error("Falha ao limpar histórico de senhas:", deleteError);
        return json({ error: "Não foi possível limpar o histórico de senhas." }, 500);
      }
      return json({ ok: true, deleted_count: deleted?.length || 0 });
    }

    if (action === "recover" || action === "mark_sent") {
      const requestId = String(body?.request_id || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
        return json({ error: "Solicitação inválida." }, 400);
      }
      if (action === "recover") {
        const { data: saved, error: savedError } = await admin
          .from("delivery_password_credentials")
          .select("temporary_password")
          .eq("request_id", requestId)
          .maybeSingle();
        if (savedError || !saved?.temporary_password) {
          return json({ error: "A senha temporária não está disponível para recuperação." }, 404);
        }
        return json({ ok: true, temporary_password: saved.temporary_password });
      }
      const { error: sentError } = await admin
        .from("delivery_password_requests")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", requestId)
        .in("status", ["approved", "completed"]);
      if (sentError) return json({ error: "Não foi possível registrar o envio da senha." }, 500);
      return json({ ok: true, completed: true });
    }

    const targetId = String(body?.user_id || "").trim();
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

    const requestId = String(body?.request_id || "").trim();
    if (requestId) {
      const { data: passwordRequest, error: requestError } = await admin
        .from("delivery_password_requests")
        .select("id,delivery_id,status")
        .eq("id", requestId)
        .maybeSingle();
      if (requestError || !passwordRequest || passwordRequest.delivery_id !== targetId || passwordRequest.status !== "pending") {
        return json({ error: "A solicitação não existe mais ou já foi atendida." }, 409);
      }
    }

    const { data: targetAuth, error: targetAuthError } =
      await admin.auth.admin.getUserById(targetId);
    if (targetAuthError || !targetAuth?.user) {
      return json({ error: "A conta de autenticação deste entregador não foi encontrada." }, 404);
    }

    const temporaryPassword = generateTemporaryPassword();
    const { error: passwordError } = await admin.auth.admin.updateUserById(targetId, {
      password: temporaryPassword,
      app_metadata: {
        ...(targetAuth.user.app_metadata || {}),
        delivery_password_change_required: true,
      },
    });

    if (passwordError) {
      console.error("Falha ao gerar senha temporária:", passwordError);
      return json({ error: "O Supabase não conseguiu gerar a senha temporária." }, 400);
    }

    if (requestId) {
      const { error: credentialError } = await admin
        .from("delivery_password_credentials")
        .upsert({ request_id: requestId, delivery_id: targetId, temporary_password: temporaryPassword, generated_by: actorUser.id }, { onConflict: "request_id" });
      if (credentialError) {
        console.error("Falha ao guardar senha temporária para recuperação:", credentialError);
        return json({ error: "A senha foi gerada, mas não foi possível guardá-la para consulta posterior. Não feche esta janela; tente novamente." }, 500);
      }
      const { error: resolveError } = await admin
        .from("delivery_password_requests")
        .update({ status: "approved", resolved_at: new Date().toISOString(), resolved_by: actorUser.id })
        .eq("id", requestId)
        .eq("status", "pending");
      if (resolveError) {
        console.error("Senha gerada, mas não foi possível concluir a solicitação:", resolveError);
        return json({ error: "A senha foi gerada, mas não foi possível atualizar o status da solicitação. Atualize a lista antes de tentar novamente." }, 500);
      }
    }

    return json({ ok: true, user_id: targetId, temporary_password: temporaryPassword });
  } catch (error) {
    console.error("reset-delivery-password:", error);
    return json({ error: "Ocorreu um erro ao gerenciar o acesso. Tente novamente." }, 500);
  }
});
