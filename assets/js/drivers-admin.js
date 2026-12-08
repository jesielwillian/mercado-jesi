/* Mercado Jesi | Solicitações de recuperação de senha dos entregadores */
import { supabase } from "./supabase.js";
import { translateErrorMessage } from "./error-translations.js";
import { formatBrazilPhone } from "./phone-mask.js";

const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const dateLabel = (value) => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "—";

export async function mountDriversAdmin({ content } = {}) {
  if (!content) throw new Error("Área de conteúdo do painel não encontrada.");

  content.innerHTML = `
    <div class="drivers-admin-wrap">
      <section class="drivers-admin-hero">
        <div><span class="drivers-admin-kicker">EQUIPE DE OPERAÇÃO</span><h2>Gestão de entregadores</h2><p>Consulte a equipe e autorize solicitações de recuperação de senha.</p></div>
        <a class="drivers-admin-primary" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir painel do entregador</a>
      </section>
      <section class="drivers-admin-stats">
        <article><span class="drivers-stat-icon"><i class="fa-solid fa-motorcycle"></i></span><div><small>Entregadores cadastrados</small><strong id="drivers-total">—</strong></div></article>
        <article><span class="drivers-stat-icon is-active"><i class="fa-solid fa-key"></i></span><div><small>Solicitações pendentes</small><strong id="drivers-pending">—</strong></div></article>
      </section>
      <section class="panel drivers-admin-panel">
        <div class="panel-heading"><div><h3>Solicitações de nova senha</h3><p>As solicitações ficam registradas aqui no painel. Use Atualizar para consultar novos pedidos; não é necessário configurar e-mail.</p></div><button class="secondary-button" type="button" id="drivers-refresh"><i class="fa-solid fa-rotate"></i> Atualizar</button></div>
        <div id="drivers-requests-feedback" class="drivers-admin-feedback" role="status" aria-live="polite">Carregando solicitações…</div>
        <div class="table-wrap"><table class="orders-table"><thead><tr><th>ENTREGADOR</th><th>TELEFONE</th><th>SOLICITADO EM</th><th>AÇÃO</th></tr></thead><tbody id="drivers-request-rows"></tbody></table></div>
      </section>
      <section class="panel drivers-admin-panel" style="margin-top:20px">
        <div class="panel-heading"><div><h3>Histórico de senhas temporárias</h3><p>As solicitações autorizadas continuam aqui. Você pode recuperar a senha mesmo depois de fechar a janela e marcar quando terminar de enviá-la.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="secondary-button" type="button" id="drivers-history-clear" style="border-color:#dc2626;color:#dc2626"><i class="fa-solid fa-trash-can"></i> Limpar histórico</button><button class="secondary-button" type="button" id="drivers-history-refresh"><i class="fa-solid fa-rotate"></i> Atualizar histórico</button></div></div>
        <div id="drivers-history-feedback" class="drivers-admin-feedback" role="status" aria-live="polite">Carregando histórico…</div>
        <div class="table-wrap"><table class="orders-table"><thead><tr><th>ENTREGADOR</th><th>SOLICITADO EM</th><th>SITUAÇÃO</th><th>AÇÃO</th></tr></thead><tbody id="drivers-history-rows"></tbody></table></div>
      </section>
      <section class="panel drivers-admin-panel" style="margin-top:20px">
        <div class="panel-heading"><div><h3>Equipe de entregas</h3><p>Perfis com função de entregador no Mercado Jesi.</p></div></div>
        <div id="drivers-feedback" class="drivers-admin-feedback" role="status" aria-live="polite">Carregando entregadores…</div>
        <div class="table-wrap"><table class="orders-table"><thead><tr><th>ENTREGADOR</th><th>TELEFONE</th><th>SITUAÇÃO</th><th>PAINEL</th></tr></thead><tbody id="drivers-rows"></tbody></table></div>
      </section>
    </div>
    <div id="driver-password-dialog" hidden style="position:fixed;inset:0;z-index:9999;background:rgba(10,18,30,.62);align-items:center;justify-content:center;padding:20px">
      <section role="dialog" aria-modal="true" aria-labelledby="driver-password-title" style="width:min(100%,480px);background:var(--card-bg,#fff);color:var(--text-color,inherit);border-radius:18px;padding:26px;box-shadow:0 24px 70px rgba(0,0,0,.25)">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><i class="fa-solid fa-shield-halved" style="font-size:24px"></i><h3 id="driver-password-title" style="margin:0">Senha temporária</h3></div>
        <p id="driver-password-description">A senha temporária foi gerada. Entregue-a ao entregador por um canal seguro.</p>
        <label for="driver-temp-password" style="display:block;font-weight:600;margin:14px 0 6px">Senha temporária</label>
        <div style="display:flex;gap:8px;align-items:center"><input id="driver-temp-password" readonly autocomplete="off" style="min-width:0;flex:1;padding:12px;border:1px solid #cbd5e1;border-radius:9px;font:600 16px monospace"><button type="button" id="driver-copy-temp" class="secondary-button"><i class="fa-regular fa-copy"></i> Copiar</button></div>
        <p style="font-size:13px;line-height:1.5;margin-top:12px">A senha não é enviada por e-mail. Envie-a ao entregador pelo WhatsApp. No próximo login, ele será obrigado a criar uma senha pessoal.</p>
        <div style="display:flex;justify-content:flex-end;margin-top:20px"><button type="button" id="driver-password-close" class="secondary-button">Fechar</button></div>
      </section>
    </div>`;

  const $ = (selector) => content.querySelector(selector);
  const requestRows = $("#drivers-request-rows");
  const requestsFeedback = $("#drivers-requests-feedback");
  const dialog = $("#driver-password-dialog");

  const loadRequests = async () => {
    requestsFeedback.textContent = "Consultando solicitações…";
    requestRows.innerHTML = "";
    const { data, error } = await supabase.from("delivery_password_requests")
      .select("id,delivery_id,delivery_name,delivery_phone,requested_at,status")
      .eq("status", "pending")
      .order("requested_at", { ascending: true });
    if (error) {
      requestsFeedback.textContent = `Não foi possível carregar as solicitações: ${translateErrorMessage(error.message)}`;
      $("#drivers-pending").textContent = "—";
      return;
    }
    const list = data || [];
    $("#drivers-pending").textContent = String(list.length);
    requestsFeedback.textContent = list.length ? `${list.length} solicitação(ões) aguardando autorização.` : "Nenhuma solicitação pendente no momento.";
    requestRows.innerHTML = list.map((request) => `
      <tr>
        <td><strong>${esc(request.delivery_name || "Entregador")}</strong></td>
        <td>${esc(formatBrazilPhone(request.delivery_phone) || "—")}</td>
        <td>${esc(dateLabel(request.requested_at))}</td>
        <td><button class="drivers-admin-primary" type="button" data-approve-request="${esc(request.id)}" data-driver-id="${esc(request.delivery_id)}" data-driver-name="${esc(request.delivery_name || "Entregador")}"><i class="fa-solid fa-key"></i> Autorizar e gerar senha</button></td>
      </tr>`).join("") || '<tr><td colspan="4" class="drivers-admin-empty">Nenhuma solicitação pendente.</td></tr>';
  };

  const loadHistory = async () => {
    const feedback = $("#drivers-history-feedback");
    const rows = $("#drivers-history-rows");
    feedback.textContent = "Consultando histórico…";
    rows.innerHTML = "";
    const { data, error } = await supabase.from("delivery_password_requests")
      .select("id,delivery_id,delivery_name,requested_at,status,resolved_at,completed_at")
      .in("status", ["approved", "completed"])
      .order("resolved_at", { ascending: false });
    if (error) {
      feedback.textContent = `Não foi possível carregar o histórico: ${translateErrorMessage(error.message)}`;
      return;
    }
    const list = data || [];
    feedback.textContent = list.length ? `${list.length} solicitação(ões) no histórico.` : "Nenhuma solicitação autorizada ainda.";
    rows.innerHTML = list.map((item) => `
      <tr>
        <td><strong>${esc(item.delivery_name || "Entregador")}</strong></td>
        <td>${esc(dateLabel(item.requested_at))}</td>
        <td><span class="drivers-admin-status ${item.status === "completed" ? "active" : "inactive"}">${item.status === "completed" ? "Envio confirmado" : "Aguardando envio"}</span></td>
        <td><button class="secondary-button" type="button" data-recover-password="${esc(item.id)}" data-driver-name="${esc(item.delivery_name || "Entregador")}"><i class="fa-solid fa-key"></i> Recuperar senha</button>${item.status !== "completed" ? ` <button class="drivers-admin-primary" type="button" data-mark-sent="${esc(item.id)}"><i class="fa-solid fa-check"></i> Marcar como enviada</button>` : ""}</td>
      </tr>`).join("") || '<tr><td colspan="4" class="drivers-admin-empty">Nenhuma solicitação no histórico.</td></tr>';
  };

  const loadDrivers = async () => {
    const feedback = $("#drivers-feedback");
    const rows = $("#drivers-rows");
    feedback.textContent = "Consultando equipe…";
    rows.innerHTML = "";
    const { data, error } = await supabase.from("profiles")
      .select("id,full_name,phone,active")
      .eq("role", "delivery")
      .order("created_at", { ascending: false });
    if (error) {
      feedback.textContent = `Não foi possível carregar os entregadores: ${translateErrorMessage(error.message)}`;
      return;
    }
    const list = data || [];
    $("#drivers-total").textContent = String(list.length);
    feedback.textContent = list.length ? `${list.length} entregador(es) encontrado(s).` : "Nenhum entregador cadastrado ainda.";
    rows.innerHTML = list.map((driver) => `
      <tr>
        <td><strong>${esc(driver.full_name || "Entregador")}</strong></td>
        <td>${esc(formatBrazilPhone(driver.phone) || "—")}</td>
        <td><span class="drivers-admin-status ${driver.active ? "active" : "inactive"}">${driver.active ? "Ativo" : "Inativo"}</span></td>
        <td><a class="drivers-admin-open" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir central</a></td>
      </tr>`).join("") || '<tr><td colspan="4" class="drivers-admin-empty">Nenhum perfil de entregador encontrado.</td></tr>';
  };

  const refresh = async () => { await Promise.all([loadRequests(), loadHistory(), loadDrivers()]); };
  $("#drivers-refresh").addEventListener("click", refresh);
  $("#drivers-history-refresh").addEventListener("click", loadHistory);
  $("#drivers-history-clear").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const confirmed = window.confirm("Tem certeza que deseja apagar todo o histórico de senhas temporárias? As senhas salvas também serão apagadas. Solicitações pendentes não serão afetadas. Esta ação não pode ser desfeita.");
    if (!confirmed) return;
    button.disabled = true;
    const original = button.innerHTML;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Limpando…';
    const feedback = $("#drivers-history-feedback");
    try {
      const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
        body: { action: "clear_history" },
      });
      if (error || data?.error || data?.ok !== true) {
        throw new Error(data?.error || error?.message || "Não foi possível limpar o histórico.");
      }
      feedback.textContent = `Histórico apagado. ${Number(data.deleted_count || 0)} registro(s) removido(s).`;
      await loadHistory();
      feedback.textContent = `Histórico apagado. ${Number(data.deleted_count || 0)} registro(s) removido(s).`;
    } catch (err) {
      feedback.textContent = err.message || "Não foi possível limpar o histórico.";
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  });
  requestRows.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-approve-request]");
    if (!button || button.disabled) return;
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando…';
    try {
      const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
        body: { action: "generate", user_id: button.dataset.driverId, request_id: button.dataset.approveRequest },
      });
      if (error || data?.error || !data?.temporary_password) throw new Error(data?.error || error?.message || "Não foi possível gerar a senha temporária.");
      $("#driver-temp-password").value = data.temporary_password;
      $("#driver-password-title").textContent = `Senha de ${button.dataset.driverName}`;
      $("#driver-password-description").textContent = "A senha temporária foi salva no histórico. Você poderá recuperá-la mesmo se fechar esta janela.";
      dialog.hidden = false;
      dialog.style.display = "flex";
      await refresh();
    } catch (error) {
      requestsFeedback.textContent = error.message || "Não foi possível atender à solicitação.";
      button.disabled = false;
      button.innerHTML = original;
    }
  });
  $("#drivers-history-rows").addEventListener("click", async (event) => {
    const recover = event.target.closest("[data-recover-password]");
    const markSent = event.target.closest("[data-mark-sent]");
    if (recover && !recover.disabled) {
      recover.disabled = true;
      try {
        const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
          body: { action: "recover", request_id: recover.dataset.recoverPassword },
        });
        if (error || data?.error || !data?.temporary_password) throw new Error(data?.error || error?.message || "Não foi possível recuperar a senha.");
        $("#driver-temp-password").value = data.temporary_password;
        $("#driver-password-title").textContent = `Senha de ${recover.dataset.driverName}`;
        $("#driver-password-description").textContent = "Esta é a senha temporária salva para esta solicitação. Copie e envie ao entregador.";
        dialog.hidden = false;
        dialog.style.display = "flex";
      } catch (err) {
        $("#drivers-history-feedback").textContent = err.message || "Não foi possível recuperar a senha.";
      } finally { recover.disabled = false; }
      return;
    }
    if (markSent && !markSent.disabled) {
      if (!window.confirm("Confirma que você já enviou a senha temporária ao entregador?")) return;
      markSent.disabled = true;
      try {
        const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
          body: { action: "mark_sent", request_id: markSent.dataset.markSent },
        });
        if (error || data?.error) throw new Error(data?.error || error?.message || "Não foi possível atualizar a solicitação.");
        await loadHistory();
      } catch (err) {
        $("#drivers-history-feedback").textContent = err.message || "Não foi possível atualizar a solicitação.";
        markSent.disabled = false;
      }
    }
  });

  const closeDialog = () => { dialog.hidden = true; dialog.style.display = "none"; $("#driver-temp-password").value = ""; };
  $("#driver-password-close").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closeDialog(); });
  $("#driver-copy-temp").addEventListener("click", async () => {
    const input = $("#driver-temp-password");
    try { await navigator.clipboard.writeText(input.value); }
    catch { input.select(); document.execCommand("copy"); }
    $("#driver-copy-temp").innerHTML = '<i class="fa-solid fa-check"></i> Copiada';
  });

  await refresh();
}
