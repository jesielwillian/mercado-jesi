/* Mercado Jesi | business-admin.js | Lógica e comportamento */
import { supabase } from "./supabase.js";
import { translateErrorMessage } from "./error-translations.js";
const money = (v) => Number(v || 0).toLocaleString("pt-BR", {
    style: "currency", currency: "BRL"
});
const date = (v) => v ? new Date(v).toLocaleDateString("pt-BR") : "—";
const paymentMethodLabel = (value) => {
    const key = String(value ?? "").trim().toLowerCase();
    const labels = {
        cash: "Dinheiro",
        pix: "Pix",
        card: "Cartão",
        credit: "Cartão de crédito",
        credit_card: "Cartão de crédito",
        debit: "Cartão de débito",
        debit_card: "Cartão de débito",
        onsite_card: "Cartão presencial",
        visa: "Cartão (Visa)",
        mastercard: "Cartão (Mastercard)",
        mercado_pago: "Mercado Pago",
        mercadopago: "Mercado Pago",
        mercado_pago_card: "Cartão pelo Mercado Pago",
        mercado_pago_pix: "Pix pelo Mercado Pago",
        bank_transfer: "Transferência bancária",
        transfer: "Transferência bancária",
        boleto: "Boleto bancário",
        pending: "Pendente",
        paid: "Pago",
        refunded: "Estornado",
        failed: "Falhou",
        processing: "Em processamento"
    };
    return labels[key] || (key ? key.replace(/[_-]+/g, " ").replace(/\b\w/g, c => c.toLocaleUpperCase("pt-BR")) : "Não informado");
};
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const css = `
.business-admin{display:grid;gap:18px;color:var(--text,#f4f5f7)}
.ba-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.ba-head h2{font-size:20px;margin:0}
.ba-muted{font-size:13px;color:var(--muted,#9298a6)}
.ba-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.ba-card,.ba-panel{min-width:0;padding:18px;border:1px solid var(--border,rgba(255,255,255,.08));border-radius:13px;background:var(--card,#11141d)}
.ba-card small{display:block;color:var(--muted,#9298a6);margin-bottom:9px}
.ba-card strong{font-size:clamp(18px,2vw,25px);overflow-wrap:anywhere}
.ba-panel h3{font-size:15px;margin:0 0 14px}
.ba-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ba-form label{display:grid;gap:6px;font-size:12px;color:var(--muted,#9298a6)}
.ba-form input,.ba-form select,.ba-form textarea{width:100%;min-height:42px;padding:10px 11px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:8px;background:var(--input,#0b0e15);color:var(--text,#f4f5f7);font:inherit}\n.ba-date-wrap{position:relative;display:block;width:100%}\n.ba-date-wrap input[type="date"],.ba-date-wrap input[type="datetime-local"]{width:100%;padding-right:42px;appearance:none;-webkit-appearance:none;background-image:none!important;cursor:pointer;color-scheme:dark}\n.ba-date-wrap .ba-date-icon{position:absolute;right:13px;top:50%;transform:translateY(-50%);color:#176b43;font-size:17px;pointer-events:none}\n.ba-date-wrap input[type="date"]::-webkit-calendar-picker-indicator,.ba-date-wrap input[type="datetime-local"]::-webkit-calendar-picker-indicator{position:absolute;right:0;width:42px;height:100%;opacity:0;cursor:pointer}
.ba-form textarea{min-height:80px;resize:vertical}
.ba-form .wide{grid-column:1/-1}
.ba-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
/* Ações financeiras com identidades visuais próprias */
body.dashboard-body .business-admin .ba-actions > button.ba-reopen{background:#f1edff!important;color:#6552a5!important;border:1px solid #dcd3f4!important;box-shadow:0 2px 7px rgba(101,82,165,.08)!important}
body.dashboard-body .business-admin .ba-actions > button.ba-reopen:hover{background:#e8e1fb!important;color:#55448f!important}
body.dashboard-body .business-admin .ba-actions > button.ba-reconcile{background:#e8f2ff!important;color:#356aab!important;border:1px solid #cbdff8!important;box-shadow:0 2px 7px rgba(53,106,171,.08)!important}
body.dashboard-body .business-admin .ba-actions > button.ba-reconcile:hover{background:#dceaff!important;color:#28588f!important}
.ba-btn{min-height:36px;padding:8px 12px;border:0;border-radius:8px;background:var(--accent,#d9a441);color:#17130a;font-weight:700;cursor:pointer}
.ba-btn.secondary{background:rgba(255,255,255,.09);color:var(--text,#f4f5f7)}
.ba-btn.danger{background:#a93242;color:white}
.ba-btn.edit{background:#2563eb;color:#fff}
.ba-btn.toggle{background:#d97706;color:#fff}
.ba-btn.edit:hover{background:#1d4ed8}
.ba-btn.toggle:hover{background:#b45309}
.ba-btn.danger:hover{background:#8f2635}
.ba-btn:disabled{opacity:.55;cursor:wait}
.ba-table-wrap{overflow-x:auto}
.ba-table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px}
.ba-table th,.ba-table td{padding:11px 9px;text-align:left;border-bottom:1px solid var(--border,rgba(255,255,255,.07))}
.ba-table th{font-size:11px;color:var(--muted,#9298a6)}
.ba-empty{padding:22px;text-align:center;color:var(--muted,#9298a6);font-size:13px}
.ba-status{display:inline-block;padding:4px 8px;border-radius:20px;background:rgba(34,197,94,.12);color:#4ade80;font-size:11px}
.ba-status.off{background:rgba(148,163,184,.12);color:#aeb7c5}
.ba-note{font-size:12px;line-height:1.5;color:var(--muted,#9298a6)}
.ba-pagination{justify-content:flex-end;align-items:center;margin-top:14px}
.ba-pagination .ba-muted{margin-right:auto}
@media(max-width:560px){.ba-pagination{justify-content:space-between}.ba-pagination .ba-muted{width:100%;order:-1}}
@media(max-width:850px){.ba-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.ba-grid{grid-template-columns:1fr}.ba-form{grid-template-columns:1fr}.ba-form .wide{grid-column:auto}.ba-card,.ba-panel{padding:14px}}
`;
function setup(content, title, notify) {
    let style = document.querySelector("#business-admin-styles");
    if (!style) {
        style = document.createElement("style");
        style.id = "business-admin-styles";
        style.textContent = css;
        document.head.appendChild(style);
    }
    content.innerHTML = `<section class="business-admin"><div class="ba-head"><h2>${title}</h2><span class="ba-muted">Dados conectados ao Supabase</span></div><div class="ba-panel ba-empty">Carregando...</div></section>`;
    return content.querySelector(".business-admin");
}
function errorView(root, error, retry) {
    console.error(error);
    root.innerHTML = `<div class="ba-panel"><h3>Não foi possível carregar os dados</h3><p class="ba-note">${esc(translateErrorMessage(error?.message, "Verifique sua conexão e as permissões no Supabase."))}</p><button class="ba-btn secondary" data-action="retry">Tentar novamente</button></div>`;
    root.querySelector('[data-action="retry"]')?.addEventListener("click", retry);
}
function table(headers, rows, empty = "Nenhum registro encontrado.") {
    return `<div class="ba-table-wrap"><table class="ba-table"><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}"><div class="ba-empty">${empty}</div></td></tr>`}</tbody></table></div>`;
}
function field(label, name, value = "", type = "text", extra = "") {
    const input = `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
    const dateTypes = ["date", "datetime-local"];
    const control = dateTypes.includes(type)
        ? `<span class="ba-date-wrap">${input}<i class="fa-solid fa-calendar-days ba-date-icon" aria-hidden="true"></i></span>`
        : input;
    return `<label>${label}${control}</label>`;
}
// A validade dos cupons segue o fuso oficial da loja, independentemente
// do fuso configurado no computador ou navegador do administrador.
const COUPON_TIME_ZONE = "America/Sao_Paulo";
function localDateTime(value) {
    if (!value)
        return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: COUPON_TIME_ZONE,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(date).reduce((result, part) => {
        if (part.type !== "literal")
            result[part.type] = part.value;
        return result;
    }, {});
    return `${parts.day}/${parts.month}/${parts.year} - ${parts.hour}:${parts.minute}`;
}
function couponDateTimeToIso(value) {
    if (!value)
        return null;
    const match = /^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}):(\d{2})$/.exec(value);
    if (!match)
        throw new Error("Data e horário incompletos ou inválidos.");
    const [, day, month, year, hour, minute] = match.map(Number);
    const daysInMonth = month >= 1 && month <= 12
        ? new Date(Date.UTC(year, month, 0)).getUTCDate()
        : 0;
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > daysInMonth || hour > 23 || minute > 59) {
        throw new Error("Data e horário fora do intervalo permitido.");
    }
    const wallTime = Date.UTC(year, month - 1, day, hour, minute);
    // Calcula o deslocamento de America/Sao_Paulo sem depender do fuso do browser.
    let instant = wallTime;
    for (let i = 0; i < 2; i++) {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: COUPON_TIME_ZONE,
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
        }).formatToParts(new Date(instant)).reduce((result, part) => {
            if (part.type !== "literal")
                result[part.type] = Number(part.value);
            return result;
        }, {});
        const representedAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
        instant = wallTime - (representedAsUtc - instant);
    }
    return new Date(instant).toISOString();
}
// Aceita valores digitados em pt-BR (1.234,56) ou formato decimal (1234.56).
function parseCouponValue(raw) {
    let value = String(raw ?? "").trim().replace(/\s|R\$/gi, "");
    if (!value)
        return NaN;
    if (value.includes(",") && value.includes(".")) {
        value = value.lastIndexOf(",") > value.lastIndexOf(".")
            ? value.replace(/\./g, "").replace(",", ".")
            : value.replace(/,/g, "");
    }
    else if (value.includes(",")) {
        value = value.replace(/\./g, "").replace(",", ".");
    }
    else if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
        value = value.replace(/\./g, "");
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Number(parsed.toFixed(2)) : NaN;
}
/* Cupons e ofertas */
// Máscara pt-BR: DD/MM/AAAA - HH:MM. Limita a entrada a 12 dígitos.
function formatCouponDateTime(raw) {
    const digits = String(raw || "").replace(/\D/g, "").slice(0, 12);
    let value = digits.slice(0, 2);
    if (digits.length > 2)
        value += `/${digits.slice(2, 4)}`;
    if (digits.length > 4)
        value += `/${digits.slice(4, 8)}`;
    if (digits.length > 8)
        value += ` - ${digits.slice(8, 10)}`;
    if (digits.length > 10)
        value += `:${digits.slice(10, 12)}`;
    return value;
}
export function mountCouponsAdmin({ content, notify }) {
    const root = setup(content, "Cupons e ofertas", notify);
    let records = [];
    async function load() {
        const { data, error } = await supabase.from("coupons")
            .select("*").order("created_at", { ascending: false });
        if (error)
            throw error;
        records = data || [];
        render();
    }
    function render() {
        root.innerHTML = `
      <div class="ba-head"><h2>Cupons e ofertas</h2><span class="ba-muted">${records.length} cupons cadastrados</span></div>
      <section class="ba-panel">
        <h3 id="coupon-form-title">Cadastrar cupom</h3>
        <form class="ba-form" data-form="coupon">
          <input type="hidden" name="id">
          ${field("Código", "code", "", "text", 'required maxlength="40"')}
          <label>Tipo de desconto<select name="discount_type"><option value="percentage">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option></select></label>
          ${field("Valor do desconto", "discount_value", "", "text", 'required inputmode="decimal" data-currency-mask="true" placeholder="Ex.: 10,00"')}
          ${field("Início da validade", "starts_at", "", "text", 'inputmode="numeric" maxlength="18" placeholder="DD/MM/AAAA - HH:MM" autocomplete="off" data-coupon-datetime="true"')}
          ${field("Fim da validade", "expires_at", "", "text", 'inputmode="numeric" maxlength="18" placeholder="DD/MM/AAAA - HH:MM" autocomplete="off" data-coupon-datetime="true"')}
          ${field("Limite de utilizações", "usage_limit", "", "number", 'min="1" step="1"')}
          <label class="wide"><span><input type="checkbox" name="active" checked style="width:auto;min-height:auto"> Cupom ativo</span></label>
          <div class="ba-actions wide"><button class="ba-btn" type="submit">Salvar cupom</button><button class="ba-btn secondary" type="button" data-action="clear">Limpar</button></div>
        </form>
      </section>
      <section class="ba-panel"><h3>Cupons cadastrados</h3>
        ${table(["Código", "Desconto", "Utilizações", "Validade", "Status", "Ações"], records.map(c => `
          <tr>
            <td><strong>${esc(c.code)}</strong></td>
            <td>${c.discount_type === "percentage" ? `${Number(c.discount_value)}%` : money(c.discount_value)}</td>
            <td>${Number(c.usage_count || 0)} / ${c.usage_limit ?? "∞"}</td>
            <td>${date(c.starts_at)} — ${date(c.expires_at)}</td>
            <td><span class="ba-status ${c.active ? "" : "off"}">${c.active ? "Ativo" : "Inativo"}</span></td>
            <td><div class="ba-actions">
              <button class="ba-btn secondary" data-edit="${c.id}">Editar</button>
              <button class="ba-btn secondary" data-toggle="${c.id}">${c.active ? "Desativar" : "Ativar"}</button>
              <button class="ba-btn danger" data-delete="${c.id}">Excluir</button>
            </div></td>
          </tr>`).join(""))}
      </section>`;
        root.querySelector('[data-action="clear"]').addEventListener("click", clearForm);
        const couponForm = root.querySelector('[data-form="coupon"]');
        couponForm.addEventListener("submit", save);
        couponForm.querySelectorAll("[data-coupon-datetime]").forEach(input => {
            input.addEventListener("input", () => {
                const formatted = formatCouponDateTime(input.value);
                if (input.value !== formatted)
                    input.value = formatted;
            });
            input.addEventListener("paste", event => {
                event.preventDefault();
                const pasted = event.clipboardData?.getData("text") || "";
                input.value = formatCouponDateTime(pasted);
                input.dispatchEvent(new Event("input", { bubbles: true }));
            });
        });
    }
    root.addEventListener("click", actions);
    function clearForm() {
        const form = root.querySelector('[data-form="coupon"]');
        if (!form)
            return;
        form.reset();
        form.elements.id.value = "";
        form.elements.active.checked = true;
        root.querySelector("#coupon-form-title").textContent = "Cadastrar cupom";
    }
    function actions(event) {
        const edit = event.target.closest("[data-edit]");
        const toggle = event.target.closest("[data-toggle]");
        const del = event.target.closest("[data-delete]");
        if (edit) {
            const c = records.find(x => x.id === edit.dataset.edit);
            if (!c)
                return;
            const f = root.querySelector('[data-form="coupon"]');
            f.elements.id.value = c.id;
            f.elements.code.value = c.code;
            f.elements.discount_type.value = c.discount_type;
            f.elements.discount_value.value = c.discount_value;
            f.elements.starts_at.value = localDateTime(c.starts_at);
            f.elements.expires_at.value = localDateTime(c.expires_at);
            f.elements.usage_limit.value = c.usage_limit ?? "";
            f.elements.active.checked = c.active;
            root.querySelector("#coupon-form-title").textContent = "Editar cupom";
            f.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (toggle)
            changeStatus(toggle.dataset.toggle);
        if (del)
            remove(del.dataset.delete);
    }
    async function save(event) {
        event.preventDefault();
        const f = event.currentTarget;
        const submit = f.querySelector('[type="submit"]');
        if (submit?.disabled)
            return;
        const v = new FormData(f);
        const code = String(v.get("code") || "").trim().toUpperCase().replace(/\s+/g, "");
        const type = String(v.get("discount_type") || "");
        // Lê diretamente o campo para não depender da ordem da máscara global.
        const value = parseCouponValue(f.elements.discount_value.value);
        const limitRaw = String(v.get("usage_limit") || "").trim();
        const limit = limitRaw ? Number(limitRaw) : null;
        const start = String(v.get("starts_at") || "").trim();
        const end = String(v.get("expires_at") || "").trim();
        if (!code || !/^[A-Z0-9_-]{2,40}$/.test(code)) {
            notify("Informe um código de 2 a 40 caracteres (letras, números, hífen ou sublinhado).");
            f.elements.code.focus();
            return;
        }
        if (!['percentage', 'fixed'].includes(type) || !Number.isFinite(value) || value <= 0 || (type === 'percentage' && value > 100)) {
            notify(type === 'percentage'
                ? "Informe um desconto percentual entre 0,01% e 100%."
                : "Informe um valor de desconto válido, maior que zero.");
            f.elements.discount_value.focus();
            return;
        }
        if (limitRaw && (!Number.isSafeInteger(limit) || limit < 1)) {
            notify("O limite de utilizações deve ser um número inteiro maior que zero.");
            f.elements.usage_limit.focus();
            return;
        }
        let startIso = null;
        let endIso = null;
        try {
            startIso = couponDateTimeToIso(start);
            endIso = couponDateTimeToIso(end);
        }
        catch {
            notify("Confira as datas de validade do cupom.");
            return;
        }
        const startDate = startIso ? new Date(startIso) : null;
        const endDate = endIso ? new Date(endIso) : null;
        if ((startDate && Number.isNaN(startDate.getTime())) || (endDate && Number.isNaN(endDate.getTime()))) {
            notify("Confira as datas de validade do cupom.");
            return;
        }
        if (startDate && endDate && endDate <= startDate) {
            notify("A data final deve ser posterior à data inicial.");
            f.elements.expires_at.focus();
            return;
        }
        const payload = {
            code,
            discount_type: type,
            discount_value: value,
            starts_at: startIso,
            expires_at: endIso,
            usage_limit: limit,
            active: f.elements.active.checked
        };
        const id = String(v.get("id") || "").trim();
        try {
            if (submit) {
                submit.disabled = true;
                submit.textContent = id ? "Salvando alterações..." : "Cadastrando...";
            }
            const result = id
                ? await supabase.from("coupons").update(payload).eq("id", id)
                : await supabase.from("coupons").insert(payload);
            if (result.error) {
                const message = result.error.code === "23505"
                    ? "Já existe um cupom com esse código. Escolha outro código."
                    : translateErrorMessage(result.error.message, "Não foi possível salvar o cupom. Verifique os dados e as permissões.");
                notify(message);
                return;
            }
            notify("Cupom salvo com sucesso.");
            await load();
        }
        catch (error) {
            console.error("Erro ao salvar cupom:", error);
            notify(translateErrorMessage(error?.message, "Falha de conexão ao salvar o cupom. Tente novamente."));
        }
        finally {
            if (submit?.isConnected) {
                submit.disabled = false;
                submit.textContent = "Salvar cupom";
            }
        }
    }
    async function changeStatus(id) {
        const c = records.find(x => x.id === id);
        if (!c)
            return;
        const { error } = await supabase.from("coupons").update({ active: !c.active }).eq("id", id);
        if (error)
            return notify(error.message);
        notify("Status atualizado.");
        await load();
    }
    async function remove(id) {
        if (!confirm("Excluir este cupom?"))
            return;
        const { error } = await supabase.from("coupons").delete().eq("id", id);
        if (error)
            return notify(error.message);
        notify("Cupom excluído.");
        await load();
    }
    load().catch(e => errorView(root, e, () => load().catch(x => errorView(root, x, load))));
}
/* FINANCEIRO */
export function mountFinanceAdmin({ content, notify }) {
    const root = setup(content, "Financeiro", notify);
    let entries = [];
    const todayISO = () => new Date().toISOString().slice(0, 10);
    async function load() {
        const { data, error } = await supabase.from("financial_entries").select("*").order("due_date", { ascending: true }).limit(1000);
        if (error)
            throw error;
        entries = data || [];
        render();
    }
    function render() {
        const payables = entries.filter(x => x.entry_type === 'payable' && x.status !== 'cancelled');
        const receivables = entries.filter(x => x.entry_type === 'receivable' && x.status !== 'cancelled');
        const payableOpen = payables.filter(x => x.status !== 'paid').reduce((s, x) => s + Number(x.amount || 0), 0);
        const receivableOpen = receivables.filter(x => x.status !== 'paid').reduce((s, x) => s + Number(x.amount || 0), 0);
        const paidIn = receivables.filter(x => x.status === 'paid').reduce((s, x) => s + Number(x.amount || 0), 0);
        const paidOut = payables.filter(x => x.status === 'paid').reduce((s, x) => s + Number(x.amount || 0), 0);
        root.innerHTML = `
      <div class="ba-head"><h2>Financeiro</h2><span class="ba-muted">Contas a pagar, receber e conciliação</span></div>
      <div class="ba-grid">
        <article class="ba-card"><small>A receber em aberto</small><strong>${money(receivableOpen)}</strong></article>
        <article class="ba-card"><small>A pagar em aberto</small><strong>${money(payableOpen)}</strong></article>
        <article class="ba-card"><small>Saldo realizado</small><strong>${money(paidIn - paidOut)}</strong></article>
      </div>
      <section class="ba-panel"><h3>Nova conta</h3><form class="ba-form" data-form="financial">
        <label>Tipo<select name="entry_type"><option value="payable">Conta a pagar</option><option value="receivable">Conta a receber</option></select></label>
        ${field("Descrição", "description", "", "text", 'required maxlength="180"')}
        ${field("Categoria", "category", "", "text", 'maxlength="100" placeholder="Fornecedor, venda, imposto…"')}
        ${field("Valor (R$)", "amount", "", "text", 'required inputmode="decimal" placeholder="Ex.: 150,00"')}
        ${field("Vencimento", "due_date", todayISO(), "date", 'required')}
        <label>Forma de pagamento<select name="payment_method"><option value="pix">Pix</option><option value="card">Cartão</option><option value="cash">Dinheiro</option><option value="transfer">Transferência</option><option value="other">Outro</option></select></label>
        <div class="ba-actions wide"><button class="ba-btn" type="submit">Cadastrar conta</button></div>
      </form></section>
      <section class="ba-panel"><h3>Contas e conciliação</h3>
        ${table(["Tipo", "Descrição", "Vencimento", "Valor", "Status", "Conciliação", "Ações"], entries.map(x => `<tr><td>${x.entry_type === 'payable' ? 'A pagar' : 'A receber'}</td><td>${esc(x.description)}</td><td>${date(x.due_date)}</td><td>${money(x.amount)}</td><td><span class="ba-status ${x.status === 'paid' ? '' : 'off'}">${x.status === 'paid' ? 'Pago' : x.status === 'cancelled' ? 'Cancelado' : 'Pendente'}</span></td><td>${x.reference_id ? 'Automática' : 'Manual'}</td><td><div class="ba-actions"><button class="ba-btn secondary ba-reopen" data-pay="${x.id}">${x.status === 'paid' ? 'Reabrir' : 'Marcar pago'}</button><button class="ba-btn secondary ba-reconcile" data-reconcile="${x.id}">Conciliar</button></div></td></tr>`).join(""))}
      </section>`;
        root.querySelector('[data-form="financial"]').addEventListener('submit', async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const amount = parseCouponValue(f.get('amount')); if (!Number.isFinite(amount) || amount <= 0)
            return notify('Informe um valor válido.'); const { data: { user } } = await supabase.auth.getUser(); const { error } = await supabase.from('financial_entries').insert({ entry_type: f.get('entry_type'), description: String(f.get('description')).trim(), category: String(f.get('category') || '').trim() || null, amount, due_date: f.get('due_date'), payment_method: f.get('payment_method'), created_by: user?.id }); if (error)
            return notify(error.message); notify('Conta cadastrada.'); await load(); });
    }
    root.addEventListener('click', async (e) => { const pay = e.target.closest('[data-pay]'); const rec = e.target.closest('[data-reconcile]'); if (pay) {
        const row = entries.find(x => x.id === pay.dataset.pay);
        if (!row)
            return;
        const next = row.status === 'paid' ? 'pending' : 'paid';
        const { error } = await supabase.from('financial_entries').update({ status: next, paid_at: next === 'paid' ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', row.id);
        if (error)
            return notify(error.message);
        notify('Conta atualizada.');
        await load();
    } if (rec) {
        const row = entries.find(x => x.id === rec.dataset.reconcile);
        if (!row)
            return;
        const amount = prompt('Valor no extrato para conciliação:', String(row.amount).replace('.', ','));
        if (amount === null)
            return;
        const parsed = parseCouponValue(amount);
        if (!Number.isFinite(parsed) || parsed < 0)
            return notify('Valor inválido.');
        const { data: { user } } = await supabase.auth.getUser();
        const { error } = await supabase.from('financial_reconciliations').upsert({ financial_entry_id: row.id, statement_amount: parsed, reconciled_by: user?.id, external_reference: 'MANUAL' });
        if (error)
            return notify(error.message);
        notify('Lançamento conciliado.');
        await load();
    } });
    load().catch(e => errorView(root, e, () => load().catch(x => errorView(root, x, load))));
}
/* RELATÓRIOS */
export function mountReportsAdmin({ content, notify }) {
    const root = setup(content, "Relatórios", notify);
    const today = new Date();
    const pageSize = 25;
    let currentFrom = "";
    let currentTo = "";
    let currentPage = 1;
    let summaryCache = null;
    const toInputDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const defaultFrom = toInputDate(new Date(today.getFullYear(), today.getMonth(), 1));
    const defaultTo = toInputDate(today);
    async function load(from = defaultFrom, to = defaultTo, page = 1) {
        const startDate = from ? new Date(`${from}T00:00:00`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const finishDate = to ? new Date(`${to}T23:59:59.999`) : new Date();
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(finishDate.getTime()))
            throw new Error("Informe datas válidas para o período.");
        if (startDate > finishDate)
            throw new Error("A data inicial deve ser anterior ou igual à data final.");
        const { data: profitability, error: profitabilityError } = await supabase.rpc("get_profitability_report", { p_from: startDate.toISOString(), p_to: finishDate.toISOString() });
        if (profitabilityError)
            throw profitabilityError;
        currentFrom = from;
        currentTo = to;
        const safePage = Math.max(1, Number(page) || 1);
        const start = startDate.toISOString();
        const finish = finishDate.toISOString();
        const cacheKey = `${start}|${finish}`;
        let summary = summaryCache?.key === cacheKey ? summaryCache.data : null;
        if (!summary) {
            const { data: inventoryData, error: inventoryError } = await supabase
                .from("inventory")
                .select("quantity,minimum_quantity,products(name,sku)")
                .limit(2000);
            if (inventoryError)
                throw inventoryError;
            // Busca os campos mínimos para calcular indicadores de todo o período.
            const allOrders = [];
            for (let offset = 0;; offset += 1000) {
                const { data, error } = await supabase.from("orders")
                    .select("id,total,status")
                    .gte("created_at", start)
                    .lte("created_at", finish)
                    .order("created_at", { ascending: false })
                    .range(offset, offset + 999);
                if (error)
                    throw error;
                allOrders.push(...(data || []));
                if (!data || data.length < 1000)
                    break;
            }
            const products = [];
            for (let i = 0; i < allOrders.length; i += 100) {
                const ids = allOrders.slice(i, i + 100).map(order => order.id);
                if (!ids.length)
                    continue;
                for (let offset = 0;; offset += 1000) {
                    const { data, error } = await supabase.from("order_items")
                        .select("product_name,quantity,order_id")
                        .in("order_id", ids)
                        .range(offset, offset + 999);
                    if (error)
                        throw error;
                    products.push(...(data || []));
                    if (!data || data.length < 1000)
                        break;
                }
            }
            const counts = {};
            for (const item of products) {
                const key = item.product_name || "Produto";
                counts[key] = (counts[key] || 0) + Number(item.quantity || 0);
            }
            summary = {
                totalOrders: allOrders.length,
                total: allOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
                completed: allOrders.filter(order => order.status === "completed").length,
                best: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10),
                low: (inventoryData || []).filter(item => Number(item.quantity) <= Number(item.minimum_quantity))
            };
            summaryCache = { key: cacheKey, data: summary };
        }
        const { totalOrders, total, completed, best, low } = summary;
        const totalPages = Math.max(1, Math.ceil(totalOrders / pageSize));
        const pageToLoad = Math.min(safePage, totalPages);
        const pageStart = (pageToLoad - 1) * pageSize;
        const { data: pageOrders, error: pageError } = await supabase.from("orders")
            .select("id,order_number,status,total,created_at,customer_name")
            .gte("created_at", start)
            .lte("created_at", finish)
            .order("created_at", { ascending: false })
            .range(pageStart, pageStart + pageSize - 1);
        if (pageError)
            throw pageError;
        const reportStatusLabels = {
            pending: "Pendente", confirmed: "Confirmado", preparing: "Em preparação",
            ready: "Pronto para retirada", out_for_delivery: "Saiu para entrega",
            completed: "Concluído", cancelled: "Cancelado", failed: "Falhou", paid: "Pago",
            refunded: "Estornado", processing: "Em processamento", shipped: "Enviado", delivered: "Entregue"
        };
        const fromLabel = from || defaultFrom;
        const toLabel = to || defaultTo;
        const firstItem = totalOrders ? pageStart + 1 : 0;
        const lastItem = Math.min(pageStart + (pageOrders || []).length, totalOrders);
        currentPage = pageToLoad;
        root.innerHTML = `
      <div class="ba-head"><h2>Relatórios</h2><span class="ba-muted">Histórico preservado no banco de dados</span></div>
      <section class="ba-panel"><form class="ba-form" data-form="period">
        ${field("Data inicial", "from", fromLabel, "date", "required")}
        ${field("Data final", "to", toLabel, "date", "required")}
        <div class="ba-actions wide">
          <button class="ba-btn" type="submit" data-apply-period><i class="fa-solid fa-filter" aria-hidden="true"></i> Aplicar período</button>
          <button class="ba-btn secondary" type="button" data-clear-period><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Limpar filtros</button>
        </div>
      </form></section>
      <div class="ba-grid">
        <article class="ba-card"><small>Pedidos no período</small><strong>${totalOrders}</strong></article>
        <article class="ba-card"><small>Faturamento</small><strong>${money(profitability?.revenue || total)}</strong></article>
        <article class="ba-card"><small>Lucro bruto</small><strong>${money(profitability?.gross_profit || 0)}</strong></article>
        <article class="ba-card"><small>Lucro líquido</small><strong>${money(profitability?.net_profit || 0)}</strong></article>
        <article class="ba-card"><small>Margem líquida</small><strong>${Number(profitability?.margin_percent || 0).toLocaleString('pt-BR')}%</strong></article>
        <article class="ba-card"><small>Pedidos concluídos</small><strong>${completed}</strong></article>
      </div>
      <section class="ba-panel"><h3>Produtos mais vendidos</h3>
        ${table(["Produto", "Quantidade"], best.map(([name, qty]) => `<tr><td>${esc(name)}</td><td>${qty}</td></tr>`).join(""))}
      </section>
      <section class="ba-panel"><h3>Histórico de pedidos</h3>
        <p class="ba-note">Exibindo ${firstItem}–${lastItem} de ${totalOrders} pedidos. Os registros antigos continuam armazenados; use o período para consultar outras datas.</p>
        ${table(["Pedido", "Cliente", "Data", "Status", "Total"], (pageOrders || []).map(order => `<tr><td>#${esc(order.order_number)}</td><td>${esc(order.customer_name)}</td><td>${date(order.created_at)}</td><td>${esc(reportStatusLabels[order.status] || "Não identificado")}</td><td>${money(order.total)}</td></tr>`).join(""))}
        <div class="ba-actions ba-pagination" aria-label="Paginação do histórico">
          <button class="ba-btn secondary" type="button" data-report-page="${pageToLoad - 1}" ${pageToLoad <= 1 ? "disabled" : ""}><i class="fa-solid fa-chevron-left" aria-hidden="true"></i> Anterior</button>
          <span class="ba-muted">Página ${pageToLoad} de ${totalPages}</span>
          <button class="ba-btn secondary" type="button" data-report-page="${pageToLoad + 1}" ${pageToLoad >= totalPages ? "disabled" : ""}>Próxima <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
        </div>
      </section>
      <section class="ba-panel"><h3>Estoque no limite ou abaixo do mínimo</h3>
        ${table(["Produto", "SKU", "Saldo", "Mínimo"], low.map(item => `<tr><td>${esc(item.products?.name || "Produto")}</td><td>${esc(item.products?.sku || "—")}</td><td>${item.quantity}</td><td>${item.minimum_quantity}</td></tr>`).join(""))}
      </section>`;
        // A limpeza é vinculada após cada renderização para não depender de
        // delegação e atualizar imediatamente os campos visíveis do formulário.
        root.querySelector("[data-clear-period]")?.addEventListener("click", async () => {
            const clearButton = root.querySelector("[data-clear-period]");
            const form = root.querySelector('[data-form="period"]');
            const fromInput = form?.elements.namedItem("from");
            const toInput = form?.elements.namedItem("to");
            if (fromInput)
                fromInput.value = defaultFrom;
            if (toInput)
                toInput.value = defaultTo;
            if (clearButton) {
                clearButton.disabled = true;
                clearButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Limpando...';
            }
            try {
                await load(defaultFrom, defaultTo, 1);
                notify("Filtros limpos. Exibindo o período padrão.");
            }
            catch (error) {
                notify(error.message || "Não foi possível limpar os filtros.");
                if (clearButton?.isConnected) {
                    clearButton.disabled = false;
                    clearButton.innerHTML = '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Limpar filtros';
                }
            }
        });
    }
    root.addEventListener("submit", async (event) => {
        const form = event.target.closest('[data-form="period"]');
        if (!form)
            return;
        event.preventDefault();
        const submit = form.querySelector('[data-apply-period]');
        const values = new FormData(form);
        const from = String(values.get("from") || "");
        const to = String(values.get("to") || "");
        if (!from || !to)
            return notify("Informe a data inicial e a data final.");
        if (from > to)
            return notify("A data inicial deve ser anterior ou igual à data final.");
        if (submit) {
            submit.disabled = true;
            submit.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Aplicando...';
        }
        try {
            await load(from, to, 1);
            notify("Período aplicado com sucesso.");
        }
        catch (error) {
            notify(error.message || "Não foi possível aplicar o período.");
            if (submit) {
                submit.disabled = false;
                submit.innerHTML = '<i class="fa-solid fa-filter" aria-hidden="true"></i> Aplicar período';
            }
        }
    });
    root.addEventListener("click", event => {
        const pageButton = event.target.closest("[data-report-page]");
        if (pageButton && !pageButton.disabled) {
            load(currentFrom, currentTo, Number(pageButton.dataset.reportPage)).catch(error => notify(error.message || "Não foi possível carregar esta página."));
        }
    });
    load(defaultFrom, defaultTo, 1).catch(error => errorView(root, error, () => load(defaultFrom, defaultTo, 1)));
}
/* USUÁRIOS E PERMISSÕES */
export function mountUsersAdmin({ content, notify }) {
    const root = setup(content, "Usuários e permissões", notify);
    let currentUserId = null;
    let currentAuthUser = null;
    let records = [];
    async function load() {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError)
            throw userError;
        currentAuthUser = user || null;
        currentUserId = user?.id;
        const { data, error } = await supabase.from("profiles")
            .select("id,full_name,phone,role,active,created_at")
            .order("created_at", { ascending: false }).limit(500);
        if (error)
            throw error;
        records = data || [];
        render();
    }
    function render() {
        const ownProfile = records.find(u => u.id === currentUserId);
        const ownName = String(ownProfile?.full_name || "").trim();
        const ownPhone = String(ownProfile?.phone || currentAuthUser?.phone || "").trim();
        const email = currentAuthUser?.email || "";
        root.innerHTML = `
      <div class="ba-head"><h2>Usuários e permissões</h2><span class="ba-muted">${records.length} perfis</span></div>
      <section class="ba-panel">
        <div class="ba-head" style="margin-bottom:12px"><div><h3 style="margin:0 0 5px">Equipe e permissões</h3><p class="ba-note" style="margin:0">Defina o nível de acesso de cada pessoa. Proprietário e Administrador gerenciam usuários; os demais perfis acessam as rotinas operacionais.</p></div><button class="ba-btn primary" type="button" data-open-create><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Adicionar usuário</button></div>
        <div data-edit-panel hidden style="margin:0 0 18px;padding:16px;border:1px solid rgba(37,99,235,.35);border-radius:12px;background:rgba(37,99,235,.06)">
          <div class="ba-head" style="margin-bottom:12px"><strong>Editar usuário da equipe</strong><button class="ba-btn secondary" type="button" data-close-edit aria-label="Fechar edição">Cancelar</button></div>
          <form class="ba-form" data-form="edit-user">
            <input type="hidden" name="user_id">
            <label class="ba-field"><span>Nome completo</span><input name="full_name" maxlength="120" autocomplete="name" required></label>
            <label class="ba-field"><span>Telefone</span><input name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="(00) 00000-0000"></label>
            <label class="ba-field"><span>Função e permissões</span><select name="role" required><option value="manager">Gerente</option><option value="employee">Funcionário</option><option value="operator">Operador / Caixa</option><option value="delivery">Entregador</option><option value="customer">Cliente</option><option value="admin">Administrador</option><option value="owner">Proprietário</option></select></label>
            <div class="ba-actions" style="align-self:end"><button class="ba-btn edit" type="submit"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Salvar alterações</button></div>
            <p class="ba-note wide" style="margin:0">A alteração atualiza o nome, telefone e função do perfil. Alterações para Administrador ou Proprietário são exclusivas do Proprietário.</p>
          </form>
        </div>
        <div data-create-panel hidden style="margin:0 0 18px;padding:16px;border:1px solid var(--ba-border,#e5e7eb);border-radius:12px">
          <div class="ba-head" style="margin-bottom:12px"><strong>Novo usuário da equipe</strong><button class="ba-btn secondary" type="button" data-close-create aria-label="Fechar">Fechar</button></div>
          <form class="ba-form" data-form="create-user">
            <label class="ba-field"><span>Nome completo</span><input name="full_name" maxlength="120" autocomplete="name" required placeholder="Nome do funcionário"></label>
            <label class="ba-field"><span>E-mail de acesso</span><input name="email" type="email" maxlength="254" autocomplete="email" required placeholder="pessoa@email.com"></label>
            <label class="ba-field"><span>Telefone</span><input name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="(00) 00000-0000"></label>
            <label class="ba-field"><span>Senha inicial</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="Mínimo de 8 caracteres"></label>
            <label class="ba-field"><span>Função</span><select name="role" required><option value="manager">Gerente</option><option value="employee">Funcionário</option><option value="operator">Operador / Caixa</option><option value="delivery">Entregador</option><option value="customer">Cliente</option><option value="admin">Administrador</option><option value="owner">Proprietário</option></select></label>
            <div class="ba-actions" style="align-self:end"><button class="ba-btn primary" type="submit">Criar usuário</button></div>
            <p class="ba-note wide" style="margin:0">A conta será criada no Supabase. Informe a senha inicial à pessoa por um canal seguro. Somente um Proprietário pode criar outro Proprietário.</p>
          </form>
        </div>
        <form class="ba-form" data-form="own-profile" style="margin:0 0 22px;padding:16px;border:1px solid var(--ba-border, #e5e7eb);border-radius:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px">
            <strong>Seus dados de perfil</strong><span class="ba-muted" style="font-size:12px">Complete seu nome e telefone para exibi-los na equipe.</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">
            <label class="ba-field"><span>Nome completo</span><input name="full_name" type="text" maxlength="120" autocomplete="name" placeholder="Digite seu nome" value="${esc(ownName)}" required></label>
            <label class="ba-field"><span>Telefone</span><input name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="(00) 00000-0000" value="${esc(ownPhone)}"></label>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:12px">
            <span class="ba-muted" style="font-size:12px">E-mail da conta: ${esc(email || "não disponível")}</span>
            <button class="ba-btn primary" type="submit">Salvar meus dados</button>
          </div>
        </form>
        ${table(["Nome", "Telefone", "Função", "Status", "Cadastro", "Ações"], records.map(u => {
            const isSelf = u.id === currentUserId;
            const displayName = String(u.full_name || "").trim() || (isSelf ? (email || "Conta principal") : "Nome não informado");
            const displayPhone = String(u.phone || "").trim() || (isSelf ? String(currentAuthUser?.phone || "").trim() : "");
            return `
          <tr>
            <td>${esc(displayName)}</td><td>${esc(displayPhone || "Não informado")}</td>
            <td>${esc(({ owner: "Proprietário", admin: "Administrador", manager: "Gerente", employee: "Funcionário", operator: "Operador / Caixa", delivery: "Entregador", customer: "Cliente" })[u.role] || u.role || "Não definido")}${isSelf ? '<small class="ba-muted" style="display:block;margin-top:4px">Sua conta</small>' : ""}</td>
            <td><span class="ba-status ${u.active ? "" : "off"}">${u.active ? "Ativo" : "Inativo"}</span></td>
            <td>${date(u.created_at)}</td>
            <td><div class="ba-actions"><button class="ba-btn edit" type="button" data-edit-user="${u.id}" ${isSelf ? "disabled title=\"Edite seus próprios dados no formulário acima\"" : ""}><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Editar</button><button class="ba-btn toggle" type="button" data-active="${u.id}" ${isSelf ? "disabled" : ""}><i class="fa-solid ${u.active ? "fa-user-slash" : "fa-user-check"}" aria-hidden="true"></i> ${u.active ? "Desativar" : "Ativar"}</button><button class="ba-btn danger" type="button" data-delete-user="${u.id}" ${isSelf ? "disabled title=\"Você não pode excluir sua própria conta por aqui\"" : ""}><i class="fa-solid fa-trash" aria-hidden="true"></i> Excluir</button></div></td>
          </tr>`;
        }).join(""))}
      </section>`;
        root.querySelector('[data-form="own-profile"]').addEventListener("submit", async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const full_name = String(form.get("full_name") || "").trim();
            const phone = String(form.get("phone") || "").trim();
            if (full_name.length < 2) {
                notify("Informe seu nome completo.");
                return;
            }
            const saveButton = e.currentTarget.querySelector('button[type="submit"]');
            saveButton.disabled = true;
            const { error } = await supabase.rpc("update_my_profile", { p_full_name: full_name, p_phone: phone || null });
            saveButton.disabled = false;
            if (error) {
                notify(error.message);
                return;
            }
            notify("Seus dados foram atualizados.");
            await load();
        });
        root.querySelector("[data-open-create]")?.addEventListener("click", () => {
            const panel = root.querySelector("[data-create-panel]");
            panel.hidden = false;
            panel.querySelector('input[name="full_name"]')?.focus();
        });
        root.querySelector("[data-close-create]")?.addEventListener("click", () => {
            root.querySelector("[data-create-panel]").hidden = true;
        });
        root.querySelector("[data-close-edit]")?.addEventListener("click", () => {
            const panel = root.querySelector("[data-edit-panel]");
            panel.hidden = true;
            panel.querySelector("form")?.reset();
        });
        root.querySelector('[data-form="edit-user"]')?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const values = new FormData(form);
            const payload = {
                user_id: String(values.get("user_id") || ""),
                full_name: String(values.get("full_name") || "").trim(),
                phone: String(values.get("phone") || "").trim(),
                role: String(values.get("role") || "employee")
            };
            if (payload.full_name.length < 2) {
                notify("Informe o nome completo.");
                return;
            }
            const submit = form.querySelector('button[type="submit"]');
            submit.disabled = true;
            submit.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Salvando...';
            const { data, error } = await supabase.functions.invoke("update-staff-user", { body: payload });
            submit.disabled = false;
            submit.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Salvar alterações';
            if (error || data?.error) {
                notify(data?.error || error?.message || "Não foi possível atualizar o usuário.");
                return;
            }
            notify("Dados do usuário atualizados com sucesso.");
            await load();
        });
        root.querySelector('[data-form="create-user"]')?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const values = new FormData(form);
            const payload = {
                full_name: String(values.get("full_name") || "").trim(),
                email: String(values.get("email") || "").trim().toLowerCase(),
                phone: String(values.get("phone") || "").trim(),
                password: String(values.get("password") || ""),
                role: String(values.get("role") || "employee")
            };
            if (payload.full_name.length < 2) {
                notify("Informe o nome completo.");
                return;
            }
            if (payload.password.length < 8) {
                notify("A senha inicial precisa ter pelo menos 8 caracteres.");
                return;
            }
            const submit = form.querySelector('button[type="submit"]');
            submit.disabled = true;
            const { data, error } = await supabase.functions.invoke("create-staff-user", { body: payload });
            submit.disabled = false;
            if (error) {
                notify(data?.error || error.message || "Não foi possível criar o usuário.");
                return;
            }
            notify("Usuário criado com sucesso.");
            await load();
        });
    }
    root.addEventListener("click", async (e) => {
        const editButton = e.target.closest("[data-edit-user]");
        if (editButton) {
            const target = records.find(user => user.id === editButton.dataset.editUser);
            if (!target || target.id === currentUserId)
                return;
            const panel = root.querySelector("[data-edit-panel]");
            const form = panel?.querySelector('form[data-form="edit-user"]');
            if (!panel || !form)
                return;
            form.elements.user_id.value = target.id;
            form.elements.full_name.value = target.full_name || "";
            form.elements.phone.value = target.phone || "";
            form.elements.role.value = target.role || "employee";
            root.querySelector("[data-create-panel]").hidden = true;
            panel.hidden = false;
            panel.scrollIntoView({ behavior: "smooth", block: "center" });
            form.elements.full_name.focus();
            return;
        }
        const deleteButton = e.target.closest("[data-delete-user]");
        if (deleteButton) {
            const targetId = deleteButton.dataset.deleteUser;
            const target = records.find(user => user.id === targetId);
            if (!target || target.id === currentUserId)
                return;
            const name = String(target.full_name || "este usuário").trim();
            const roleName = ({ owner: "Proprietário", admin: "Administrador", manager: "Gerente", employee: "Funcionário", operator: "Operador / Caixa", delivery: "Entregador", customer: "Cliente" })[target.role] || target.role;
            if (!confirm(`Excluir permanentemente ${name} (${roleName})?\n\nA pessoa perderá o acesso ao Mercado Jesi. Esta ação não pode ser desfeita.`))
                return;
            const originalHtml = deleteButton.innerHTML;
            deleteButton.disabled = true;
            deleteButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Excluindo...';
            try {
                const { data, error } = await supabase.functions.invoke("delete-staff-user", { body: { user_id: targetId } });
                if (error || data?.error || !data?.ok) {
                    let serverMessage = data?.error || "";
                    if (!serverMessage && error?.context?.clone) {
                        try {
                            const response = error.context.clone();
                            const payload = await response.json();
                            serverMessage = payload?.error || payload?.message || "";
                        }
                        catch {
                            try {
                                serverMessage = (await error.context.clone().text()).slice(0, 500);
                            }
                            catch { }
                        }
                    }
                    if (!serverMessage && /fetch|network|cors|failed to send/i.test(error?.message || "")) {
                        serverMessage = "Não foi possível conectar à função de exclusão. Confira se delete-staff-user foi publicada e se CORS_ALLOWED_ORIGIN contém exatamente o endereço do site (incluindo www, se houver).";
                    }
                    if (!serverMessage)
                        serverMessage = error?.message || "A função não confirmou a exclusão. Verifique os logs de delete-staff-user no Supabase.";
                    console.error("Falha ao excluir usuário da equipe:", { error, data, targetId });
                    notify(serverMessage);
                    deleteButton.disabled = false;
                    deleteButton.innerHTML = originalHtml;
                    return;
                }
                notify("Usuário excluído com sucesso.");
                await load();
            }
            catch (deleteError) {
                console.error("Erro inesperado ao excluir usuário:", deleteError);
                notify(deleteError?.message || "Falha inesperada ao excluir. Confira os logs da função no Supabase.");
                deleteButton.disabled = false;
                deleteButton.innerHTML = originalHtml;
            }
            return;
        }
        const btn = e.target.closest("[data-active]");
        if (!btn)
            return;
        const u = records.find(x => x.id === btn.dataset.active);
        if (!u || u.id === currentUserId)
            return;
        if (!confirm(`${u.active ? "Desativar" : "Ativar"} este perfil?`))
            return;
        btn.disabled = true;
        const { error } = await supabase.from("profiles")
            .update({ active: !u.active })
            .eq("id", u.id);
        if (error) {
            notify(error.message);
            await load();
            return;
        }
        notify("Status atualizado.");
        await load();
    });
    load().catch(e => errorView(root, e, () => load().catch(x => errorView(root, x, load))));
}
/* CONFIGURAÇÕES DA LOJA */
export function mountSettingsAdmin({ content, notify }) {
    const root = setup(content, "Configurações", notify);
    async function load() {
        const { data, error } = await supabase.from("store_settings").select("*").eq("id", true).maybeSingle();
        if (error)
            throw error;
        const s = data || {};
        root.innerHTML = `
      <div class="ba-head"><h2>Configurações da loja</h2><span class="ba-muted">Informações institucionais e entrega</span></div>
      <section class="ba-panel"><form class="ba-form" data-form="settings">
        ${field("Nome da loja", "store_name", s.store_name || "Mercado Jesi")}
        ${field("CNPJ / documento", "document", s.document || "")}
        ${field("E-mail", "email", s.email || "", "email")}
        ${field("Telefone", "phone", s.phone || "")}
        ${field("WhatsApp", "whatsapp", s.whatsapp || "")}
        ${field("Endereço", "address", s.address || "")}
        <label class="wide">Horário de funcionamento<textarea name="opening_hours">${esc(s.opening_hours || "")}</textarea></label>
        ${field("Taxa de entrega (R$)", "delivery_fee", s.delivery_fee ?? 0, "text", 'inputmode="decimal" data-currency-mask="true" placeholder="0,00"')}
        ${field("Valor mínimo para frete grátis (R$)", "free_delivery_minimum", s.free_delivery_minimum ?? 0, "text", 'inputmode="decimal" data-currency-mask="true" placeholder="0,00"')}
        <label><span><input type="checkbox" name="delivery_enabled" ${s.delivery_enabled === false ? "" : "checked"} style="width:auto;min-height:auto"> Entrega habilitada</span></label>
        <label><span><input type="checkbox" name="pickup_enabled" ${s.pickup_enabled === false ? "" : "checked"} style="width:auto;min-height:auto"> Retirada habilitada</span></label>
        <div class="ba-actions wide"><button class="ba-btn" type="submit">Salvar configurações</button></div>
      </form></section>`;
        root.querySelector('[data-form="settings"]').addEventListener("submit", async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            const v = new FormData(f);
            const parseMoney = value => {
                const raw = String(value ?? "").trim().replace(/\s/g, "");
                if (!raw)
                    return 0;
                const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
                return Number(normalized);
            };
            const storeName = String(v.get("store_name") || "").trim();
            const fee = parseMoney(v.get("delivery_fee"));
            const minimum = parseMoney(v.get("free_delivery_minimum"));
            if (!storeName)
                return notify("Informe o nome da loja.");
            if (!Number.isFinite(fee) || fee < 0)
                return notify("Informe uma taxa de entrega válida e maior ou igual a zero.");
            if (!Number.isFinite(minimum) || minimum < 0)
                return notify("Informe um valor mínimo para frete grátis válido e maior ou igual a zero.");
            const { data: { user } } = await supabase.auth.getUser();
            const payload = {
                id: true, store_name: storeName,
                document: String(v.get("document") || "").trim() || null,
                email: String(v.get("email") || "").trim() || null,
                phone: String(v.get("phone") || "").trim() || null,
                whatsapp: String(v.get("whatsapp") || "").trim() || null,
                address: String(v.get("address") || "").trim() || null,
                opening_hours: String(v.get("opening_hours") || "").trim() || null,
                delivery_fee: fee, free_delivery_minimum: minimum,
                delivery_enabled: f.elements.delivery_enabled.checked,
                pickup_enabled: f.elements.pickup_enabled.checked,
                updated_by: user?.id, updated_at: new Date().toISOString()
            };
            const { error } = await supabase.from("store_settings").upsert(payload, { onConflict: "id" });
            if (error)
                return notify(error.message);
            notify("Configurações salvas.");
        });
    }
    load().catch(e => errorView(root, e, () => load().catch(x => errorView(root, x, load))));
}
