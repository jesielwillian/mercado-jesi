import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });
const roles = new Set(["owner", "admin", "manager", "employee", "operator", "delivery", "customer"]);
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
            return json({ error: "Somente Proprietário ou Administrador pode editar usuários." }, 403);
        }
        const body = await req.json();
        const targetId = String(body.user_id || "").trim();
        const fullName = String(body.full_name || "").trim().slice(0, 120);
        const phone = String(body.phone || "").trim().slice(0, 20);
        const role = String(body.role || "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId))
            return json({ error: "Usuário inválido." }, 400);
        if (targetId === auth.user.id)
            return json({ error: "Use o formulário Seus dados de perfil para editar sua própria conta." }, 409);
        if (fullName.length < 2)
            return json({ error: "Informe o nome completo." }, 400);
        if (!roles.has(role))
            return json({ error: "Função inválida." }, 400);
        const { data: target, error: targetError } = await admin.from("profiles")
            .select("id,role,active").eq("id", targetId).maybeSingle();
        if (targetError || !target)
            return json({ error: "Usuário não encontrado." }, 404);
        if ((["owner", "admin"].includes(target.role) || ["owner", "admin"].includes(role)) && actor.role !== "owner") {
            return json({ error: "Somente um Proprietário pode editar ou atribuir funções de Proprietário e Administrador." }, 403);
        }
        if (target.role === "owner" && role !== "owner") {
            const { count, error: countError } = await admin.from("profiles")
                .select("id", { count: "exact", head: true }).eq("role", "owner").eq("active", true);
            if (countError)
                throw countError;
            if ((count || 0) <= 1)
                return json({ error: "Não é possível remover a função do último Proprietário ativo." }, 409);
        }
        const { error: updateError } = await admin.from("profiles").update({
            full_name: fullName,
            phone: phone || null,
            role
        }).eq("id", targetId);
        if (updateError)
            throw updateError;
        return json({ ok: true, user_id: targetId });
    }
    catch (error) {
        console.error("update-staff-user", error);
        return json({ error: "Ocorreu um erro ao atualizar o usuário. Tente novamente." }, 500);
    }
});

