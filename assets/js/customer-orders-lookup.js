/* Mercado Jesi | customer-orders-lookup.js | Lógica e comportamento */
import { supabase, isSupabaseConfigured } from "./supabase.js";
const requestForm = document.querySelector("#phone-lookup-form");
const verifyForm = document.querySelector("#phone-verify-form");
const message = document.querySelector("#phone-lookup-message");
const ordersList = document.querySelector("#phone-orders-list");
const phoneInput = document.querySelector("#lookup-phone");
let lookupChallenge = "";
const statusLabels = {
    pending: "Pendente", confirmed: "Confirmado", preparing: "Em preparação",
    ready: "Pronto para entrega", out_for_delivery: "Saiu para entrega",
    completed: "Concluído", cancelled: "Cancelado",
};
const money = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value) => value ? new Date(value).toLocaleDateString("pt-BR") : "—";
function showMessage(text, error = false) {
    message.textContent = text;
    message.classList.toggle("error", error);
}
function normalizeBrazilPhone(value) {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("0"))
        digits = digits.replace(/^0+/, "");
    if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13))
        return `+${digits}`;
    if (digits.length === 10 || digits.length === 11)
        return `+55${digits}`;
    throw new Error("Informe um telefone brasileiro com DDD.");
}
function renderOrders(orders) {
    ordersList.replaceChildren();
    if (!orders.length) {
        showMessage("Não encontramos pedidos vinculados a esse telefone. Confira se informou o mesmo número usado na compra.", true);
        ordersList.hidden = true;
        return;
    }
    orders.forEach((order) => {
        const card = document.createElement("article");
        card.className = "track-phone-order";
        const heading = document.createElement("strong");
        heading.textContent = `Pedido #${order.order_number} · ${statusLabels[order.status] || order.status}`;
        const details = document.createElement("p");
        details.textContent = `${date(order.created_at)} · ${money(order.total)}`;
        card.append(heading, details);
        if (order.tracking_code) {
            const code = document.createElement("code");
            code.textContent = order.tracking_code;
            const copy = document.createElement("button");
            copy.type = "button";
            copy.textContent = "Copiar código";
            copy.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(order.tracking_code);
                    copy.textContent = "Código copiado!";
                }
                catch {
                    code.focus?.();
                    showMessage("Selecione o código exibido para copiá-lo manualmente.", true);
                }
            });
            const track = document.createElement("button");
            track.type = "button";
            track.style.marginLeft = "7px";
            track.textContent = "Acompanhar pedido";
            track.addEventListener("click", () => {
                const trackingForm = document.querySelector("#track-form");
                trackingForm.elements.tracking_code.value = order.tracking_code;
                trackingForm.requestSubmit();
                document.querySelector("#track-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            card.append(code, copy, track);
        }
        else {
            const noCode = document.createElement("p");
            noCode.textContent = "Este pedido não possui código de rastreamento disponível.";
            card.append(noCode);
        }
        ordersList.append(card);
    });
    ordersList.hidden = false;
    showMessage(`${orders.length} pedido(s) encontrado(s).`);
}
requestForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isSupabaseConfigured || !supabase)
        return showMessage("A consulta está temporariamente indisponível.", true);
    const button = requestForm.querySelector("button[type=submit]");
    button.disabled = true;
    try {
        const phone = normalizeBrazilPhone(phoneInput.value);
        const { data, error } = await supabase.functions.invoke("request-order-lookup-code", {
            body: { phone },
        });
        if (error)
            throw error;
        if (!data?.challenge_id)
            throw new Error(data?.error || "Não foi possível iniciar a consulta.");
        lookupChallenge = data.challenge_id;
        verifyForm.hidden = false;
        showMessage("Se houver um e-mail cadastrado para esse telefone, enviaremos um código de confirmação. Confira sua caixa de entrada e o spam.");
        document.querySelector("#phone-otp").focus();
    }
    catch (error) {
        showMessage(error.message || "Não foi possível enviar o código por e-mail. Tente novamente.", true);
    }
    finally {
        button.disabled = false;
    }
});
verifyForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = verifyForm.querySelector("button[type=submit]");
    button.disabled = true;
    try {
        const token = String(new FormData(verifyForm).get("token") || "").trim();
        const { data, error } = await supabase.functions.invoke("verify-order-lookup-code", {
            body: { challenge_id: lookupChallenge, code: token },
        });
        if (error)
            throw error;
        if (!data?.verified)
            throw new Error(data?.error || "Código inválido ou expirado.");
        renderOrders(Array.isArray(data?.orders) ? data.orders : []);
        requestForm.hidden = true;
        verifyForm.hidden = true;
    }
    catch (error) {
        showMessage(error.message || "Não foi possível confirmar o código. Confira o e-mail e tente novamente.", true);
    }
    finally {
        button.disabled = false;
    }
});
