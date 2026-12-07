import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL, SERVICE, { auth: { persistSession: false } });
const digits = (value: unknown) => String(value || "").replace(/\D/g, "");
const normalize = (value: unknown) => {
    let n = digits(value).replace(/^0+/, "");
    if (n.startsWith("55") && (n.length === 12 || n.length === 13))
        n = n.slice(2);
    return n;
};
const sha256 = async (value: string) => {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
Deno.serve(async (req) => {
    if (req.method === "OPTIONS")
        return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST")
        return json({ error: "Método não permitido." }, 405);
    try {
        const body = await req.json();
        const challengeId = String(body.challenge_id || "");
        const code = digits(body.code);
        if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code))
            return json({ error: "Código inválido ou expirado." }, 400);
        const { data: challenge, error } = await db.from("customer_order_lookup_challenges")
            .select("id,phone_digits,email,customer_ids,code_hash,expires_at,attempts,consumed_at")
            .eq("id", challengeId).maybeSingle();
        if (error)
            throw error;
        if (!challenge || !challenge.email || challenge.consumed_at || new Date(challenge.expires_at).getTime() < Date.now() || challenge.attempts >= 5) {
            return json({ error: "Código inválido ou expirado." }, 400);
        }
        const expected = await sha256(`${challengeId}:${code}:${SERVICE}`);
        if (expected !== challenge.code_hash) {
            await db.from("customer_order_lookup_challenges").update({ attempts: challenge.attempts + 1 }).eq("id", challengeId);
            return json({ error: "Código incorreto. Confira o e-mail e tente novamente." }, 400);
        }
        const { error: consumeError } = await db.from("customer_order_lookup_challenges")
            .update({ consumed_at: new Date().toISOString(), attempts: challenge.attempts + 1 })
            .eq("id", challengeId).is("consumed_at", null);
        if (consumeError)
            throw consumeError;
        const ids = Array.isArray(challenge.customer_ids) ? challenge.customer_ids : [];
        if (!ids.length)
            return json({ verified: true, orders: [] });
        const { data: orders, error: ordersError } = await db.from("orders")
            .select("order_number,tracking_code,status,fulfillment,total,created_at,updated_at,delivered_at")
            .in("customer_id", ids).order("created_at", { ascending: false }).limit(1000);
        if (ordersError)
            throw ordersError;
        const matched = orders || [];
        return json({ verified: true, orders: matched });
    }
    catch (error) {
        console.error("verify-order-lookup-code", error);
        return json({ error: "Não foi possível confirmar o código. Tente novamente." }, 500);
    }
});

