import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });
Deno.serve(async (req) => {
    if (req.method === "OPTIONS")
        return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST")
        return json({ error: "Método não permitido." }, 405);
    try {
        const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
        if (!token)
            return json({ error: "Faça login novamente para continuar." }, 401);
        const { data: auth, error: authError } = await admin.auth.getUser(token);
        if (authError || !auth.user)
            return json({ error: "Sessão inválida. Entre novamente." }, 401);
        const { data: actor, error: actorError } = await admin.from("profiles")
            .select("id,role,active").eq("id", auth.user.id).maybeSingle();
        if (actorError || !actor?.active || !["owner", "admin"].includes(actor.role)) {
            return json({ error: "Somente Proprietário ou Administrador pode excluir usuários." }, 403);
        }
        const body = await req.json();
        const targetId = String(body.user_id || "").trim();
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
            return json({ error: "Usuário inválido." }, 400);
        }
        if (targetId === auth.user.id) {
            return json({ error: "Você não pode excluir sua própria conta. Peça a outro administrador." }, 409);
        }
        const { data: target, error: targetError } = await admin.from("profiles")
            .select("id,full_name,role,active").eq("id", targetId).maybeSingle();
        if (targetError || !target)
            return json({ error: "Usuário não encontrado ou já excluído." }, 404);
        if (["owner", "admin"].includes(target.role) && actor.role !== "owner") {
            return json({ error: "Somente um Proprietário pode excluir outro Proprietário ou Administrador." }, 403);
        }
        if (target.role === "owner") {
            const { count, error: countError } = await admin.from("profiles")
                .select("id", { count: "exact", head: true })
                .eq("role", "owner").eq("active", true);
            if (countError)
                throw countError;
            if ((count || 0) <= 1) {
                return json({ error: "Não é possível excluir o último Proprietário ativo da loja." }, 409);
            }
        }
        const { error: deleteError } = await admin.auth.admin.deleteUser(targetId, false);
        if (deleteError) {
            const detail = String(deleteError.message || "");
            console.error("delete-staff-user: auth delete failed", {
                user_id: targetId,
                code: (deleteError as {
                    code?: string;
                }).code || null,
                message: detail,
            });
            if (/foreign key|constraint|database error deleting user/i.test(detail)) {
                return json({
                    error: "O banco impediu a exclusão porque ainda existe um vínculo obrigatório com este usuário. Aplique a migração 0029_remove_staff_user.sql (supabase db push) e tente novamente.",
                    code: "STAFF_USER_FOREIGN_KEY",
                }, 409);
            }
            return json({
                error: `O Supabase não conseguiu excluir a conta: ${detail.slice(0, 240) || "erro não informado"}`,
                code: "STAFF_USER_DELETE_FAILED",
            }, 409);
        }
        return json({ ok: true, user_id: targetId });
    }
    catch (error) {
        console.error("delete-staff-user", error);
        return json({ error: "Ocorreu um erro ao excluir o usuário. Tente novamente." }, 500);
    }
});

