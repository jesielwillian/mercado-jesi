/* Mercado Jesi | Gestão de entregadores e gerenciamento de acesso */
import { supabase } from "./supabase.js";
import { translateErrorMessage } from "./error-translations.js";

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

export async function mountDriversAdmin({ content, notify } = {}) {
  if (!content) throw new Error("Área do módulo de entregadores não encontrada.");
  if (!supabase) {
    content.innerHTML = '<div class="panel"><p>O Supabase não está configurado.</p></div>';
    return;
  }

  content.innerHTML = `
    <div class="drivers-admin-wrap">
      <section class="drivers-admin-hero">
        <div>
          <span class="drivers-admin-kicker">EQUIPE DE OPERAÇÃO</span>
          <h2>Gestão de entregadores</h2>
          <p>Consulte os entregadores cadastrados e gerencie o acesso à central de entregas.</p>
        </div>
        <a class="drivers-admin-primary" href="../entregador.html" target="_blank" rel="noopener">
          <i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir painel do entregador
        </a>
      </section>

      <section class="drivers-admin-stats">
        <article>
          <span class="drivers-stat-icon"><i class="fa-solid fa-motorcycle"></i></span>
          <div><small>Entregadores cadastrados</small><strong id="drivers-total">—</strong></div>
        </article>
        <article>
          <span class="drivers-stat-icon is-active"><i class="fa-solid fa-user-check"></i></span>
          <div><small>Contas ativas</small><strong id="drivers-active">—</strong></div>
        </article>
      </section>

      <section class="panel drivers-admin-panel">
        <div class="panel-heading">
          <div><h3>Equipe de entregas</h3><p>Perfis com função de entregador no Mercado Jesi.</p></div>
          <button class="secondary-button" type="button" id="drivers-refresh"><i class="fa-solid fa-rotate"></i> Atualizar</button>
        </div>
        <div id="drivers-feedback" class="drivers-admin-feedback" role="status" aria-live="polite">Carregando entregadores…</div>
        <div class="table-wrap">
          <table class="orders-table">
            <thead><tr><th>ENTREGADOR</th><th>TELEFONE</th><th>SITUAÇÃO</th><th>ACESSO</th><th>GERENCIAR</th></tr></thead>
            <tbody id="drivers-rows"></tbody>
          </table>
        </div>
      </section>
    </div>

    <div id="driver-access-dialog" class="driver-access-backdrop" hidden>
      <section class="driver-access-modal" role="dialog" aria-modal="true" aria-labelledby="driver-access-title">
        <div class="driver-access-heading">
          <i class="fa-solid fa-shield-halved"></i>
          <h3 id="driver-access-title">Gerenciar acesso</h3>
        </div>
        <p id="driver-access-description">Gere uma senha temporária para este entregador.</p>
        <div id="driver-temp-result" hidden>
          <label for="driver-temp-password">Senha temporária</label>
          <div class="driver-temp-password-row">
            <input id="driver-temp-password" type="text" readonly autocomplete="off">
            <button type="button" id="driver-copy-temp" class="secondary-button"><i class="fa-regular fa-copy"></i> Copiar</button>
          </div>
          <p class="driver-access-help">Entregue esta senha ao entregador por um canal seguro. Ela será exibida somente agora. No próximo login, ele deverá criar uma senha pessoal.</p>
        </div>
        <p id="driver-access-error" class="driver-access-error" role="alert"></p>
        <div class="driver-access-actions">
          <button type="button" id="driver-access-close" class="secondary-button">Fechar</button>
          <button type="button" id="driver-generate-temp" class="drivers-admin-primary"><i class="fa-solid fa-key"></i> Gerar senha temporária</button>
        </div>
      </section>
    </div>`;

  const $ = (selector) => content.querySelector(selector);
  const feedback = $("#drivers-feedback");
  const rows = $("#drivers-rows");
  const dialog = $("#driver-access-dialog");
  const generateButton = $("#driver-generate-temp");
  let selectedDriver = null;

  const closeDialog = () => {
    dialog.hidden = true;
    dialog.style.display = "none";
    $("#driver-temp-result").hidden = true;
    $("#driver-temp-password").value = "";
    $("#driver-access-error").textContent = "";
    $("#driver-access-description").textContent = "Gere uma senha temporária para este entregador.";
    generateButton.disabled = false;
    generateButton.hidden = false;
    generateButton.innerHTML = '<i class="fa-solid fa-key"></i> Gerar senha temporária';
    selectedDriver = null;
  };

  const load = async () => {
    feedback.textContent = "Consultando equipe…";
    $("#drivers-refresh").disabled = true;
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,full_name,phone,active")
        .eq("role", "delivery")
        .order("created_at", { ascending: false });

      if (error) throw error;
      const list = data || [];
      $("#drivers-total").textContent = String(list.length);
      $("#drivers-active").textContent = String(list.filter((driver) => driver.active).length);
      feedback.textContent = list.length
        ? `${list.length} entregador(es) encontrado(s).`
        : "Nenhum entregador cadastrado ainda.";

      rows.innerHTML = list.map((driver) => `
        <tr>
          <td><strong>${escapeHtml(driver.full_name || "Entregador")}</strong></td>
          <td>${escapeHtml(driver.phone || "—")}</td>
          <td><span class="drivers-admin-status ${driver.active ? "active" : "inactive"}">${driver.active ? "Ativo" : "Inativo"}</span></td>
          <td><a class="drivers-admin-open" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir central</a></td>
          <td><button class="drivers-admin-open" type="button" data-manage-driver="${escapeHtml(driver.id)}" data-driver-name="${escapeHtml(driver.full_name || "Entregador")}" ${driver.active ? "" : "disabled title=\"Ative o cadastro para gerenciar o acesso\""}><i class="fa-solid fa-shield-halved"></i> Gerenciar acesso</button></td>
        </tr>`).join("") || '<tr><td colspan="5" class="drivers-admin-empty">Nenhum perfil de entregador encontrado.</td></tr>';
    } catch (error) {
      console.error("[Mercado Jesi] Erro ao carregar módulo de entregadores:", error);
      feedback.textContent = `Não foi possível carregar os entregadores: ${translateErrorMessage(error?.message || "Erro desconhecido")}`;
      rows.innerHTML = '<tr><td colspan="5" class="drivers-admin-empty">Não foi possível carregar os dados. Tente atualizar.</td></tr>';
      notify?.("Não foi possível carregar os entregadores.", "error");
    } finally {
      $("#drivers-refresh").disabled = false;
    }
  };

  $("#drivers-refresh").addEventListener("click", load);

  rows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-manage-driver]");
    if (!button || button.disabled) return;
    selectedDriver = {
      id: button.dataset.manageDriver,
      name: button.dataset.driverName || "Entregador",
    };
    $("#driver-access-title").textContent = `Acesso de ${selectedDriver.name}`;
    $("#driver-access-description").textContent = "Gere uma senha temporária. O entregador deverá criar uma senha pessoal no próximo login.";
    $("#driver-access-error").textContent = "";
    $("#driver-temp-result").hidden = true;
    $("#driver-temp-password").value = "";
    generateButton.hidden = false;
    generateButton.disabled = false;
    generateButton.innerHTML = '<i class="fa-solid fa-key"></i> Gerar senha temporária';
    dialog.hidden = false;
    dialog.style.display = "flex";
  });

  $("#driver-access-close").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });

  generateButton.addEventListener("click", async () => {
    if (!selectedDriver) return;
    const errorBox = $("#driver-access-error");
    const originalLabel = generateButton.innerHTML;
    generateButton.disabled = true;
    generateButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando…';
    errorBox.textContent = "";

    try {
      const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
        body: { action: "generate", user_id: selectedDriver.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.temporary_password) throw new Error("O servidor não retornou a senha temporária.");

      $("#driver-temp-password").value = data.temporary_password;
      $("#driver-temp-result").hidden = false;
      $("#driver-access-description").textContent = `Senha temporária gerada para ${selectedDriver.name}. Copie-a agora e entregue por um canal seguro.`;
      generateButton.hidden = true;
      feedback.textContent = `Senha temporária gerada para ${selectedDriver.name}.`;
      notify?.("Senha temporária gerada. Entregue-a ao entregador por um canal seguro.", "success");
    } catch (error) {
      console.error("[Mercado Jesi] Erro ao gerar acesso do entregador:", error);
      errorBox.textContent = translateErrorMessage(error?.message || "Não foi possível gerar a senha temporária.");
      generateButton.disabled = false;
      generateButton.innerHTML = originalLabel;
    }
  });

  $("#driver-copy-temp").addEventListener("click", async () => {
    const input = $("#driver-temp-password");
    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.focus();
      input.select();
      document.execCommand("copy");
    }
    $("#driver-copy-temp").innerHTML = '<i class="fa-solid fa-check"></i> Copiada';
  });

  await load();
}
