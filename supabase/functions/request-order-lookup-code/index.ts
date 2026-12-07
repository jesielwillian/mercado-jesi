import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_KEY = Deno.env.get("RESEND_API_KEY") || "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") || "";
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
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
Deno.serve(async (req) => {
    if (req.method === "OPTIONS")
        return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST")
        return json({ error: "Método não permitido." }, 405);
    try {
        const body = await req.json();
        const phone = normalize(body.phone);
        if (phone.length < 10 || phone.length > 11)
            return json({ error: "Informe um telefone válido com DDD." }, 400);
        const { data: recent } = await db.from("customer_order_lookup_challenges")
            .select("created_at").eq("phone_digits", phone)
            .gte("created_at", new Date(Date.now() - 60000).toISOString()).limit(1);
        if (recent?.length)
            return json({ error: "Aguarde um minuto antes de solicitar outro código." }, 429);
        const { data: customers, error: customerError } = await db.from("customers")
            .select("id,email,phone").not("email", "is", null).limit(10000);
        if (customerError)
            throw customerError;
        const phoneCustomers = (customers || []).filter((c) => normalize(c.phone) === phone && String(c.email || "").includes("@"));
        let email = phoneCustomers[0]?.email || null;
        let customerIds = phoneCustomers.filter((c) => String(c.email).toLowerCase() === String(email || "").toLowerCase()).map((c) => c.id);
        // Compatibilidade com cadastros antigos cujo telefone ficou somente no pedido.
        if (!email) {
            const { data: orders, error: ordersError } = await db.from("orders")
                .select("customer_id,customer_phone").limit(10000);
            if (ordersError)
                throw ordersError;
            const ids = [...new Set((orders || []).filter((o) => normalize(o.customer_phone) === phone && o.customer_id).map((o) => o.customer_id))];
            if (ids.length) {
                const { data: linked, error: linkedError } = await db.from("customers")
                    .select("email").in("id", ids).not("email", "is", null).limit(100);
                if (linkedError)
                    throw linkedError;
                email = linked?.find((c) => String(c.email || "").includes("@"))?.email || null;
                if (email)
                    customerIds = ids;
            }
        }
        const challengeId = crypto.randomUUID();
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
        const pepper = SERVICE;
        const codeHash = await sha256(`${challengeId}:${code}:${pepper}`);
        const { error: insertError } = await db.from("customer_order_lookup_challenges").insert({
            id: challengeId, phone_digits: phone, email, customer_ids: customerIds, code_hash: codeHash,
            expires_at: new Date(Date.now() + 10 * 60000).toISOString(),
        });
        if (insertError)
            throw insertError;
        if (email && RESEND_KEY && EMAIL_FROM) {
            const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                    from: EMAIL_FROM, to: [email], subject: "Seu código para consultar pedidos — Mercado Jesi",
                    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#183b2b"><h2>Mercado Jesi</h2><p>Use este código para consultar os pedidos associados ao seu telefone:</p><p style="font-size:30px;font-weight:bold;letter-spacing:7px;background:#f1f6f1;padding:18px;text-align:center;border-radius:10px">${esc(code)}</p><p>O código expira em 10 minutos. Se você não solicitou esta consulta, ignore esta mensagem.</p></div>`,
                }),
            });
            if (!response.ok) {
                const details = await response.text();
                console.error("Resend error", response.status, details.slice(0, 500));
                return json({ error: "Não foi possível enviar o e-mail agora. Confira a configuração de e-mail da loja." }, 503);
            }
        }
        else if (email) {
            return json({ error: "O envio de e-mail ainda não está configurado. Configure RESEND_API_KEY e EMAIL_FROM nas Edge Function Secrets." }, 503);
        }
        // A resposta é igual exista ou não um cadastro, evitando revelar e-mails.
        return json({ challenge_id: challengeId, message: "Se houver e-mail cadastrado para esse telefone, enviaremos um código." });
    }
    catch (error) {
        console.error("request-order-lookup-code", error);
        return json({ error: "Não foi possível iniciar a consulta. Tente novamente." }, 500);
    }
});

