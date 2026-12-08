/* Mercado Jesi | drivers-admin.js | Gerenciamento seguro de acesso dos entregadores */
import { supabase } from "./supabase.js";
import { translateErrorMessage } from "./error-translations.js";

const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export async function mountDriversAdmin({ content } = {}) {
  content.innerHTML = `
    <div class="drivers-admin-wrap">
      <section class="drivers-admin-hero">
        <div><span class="drivers-admin-kicker">EQUIPE DE OPERAÇÃO</span><h2>Gestão de entregadores</h2><p>Consulte os entregadores cadastrados e gerencie o acesso à central de entregas.</p></div>
        <a class="drivers-admin-primary" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir painel do entregador</a>
      </section>
      <section class="drivers-admin-stats">
        <article><span class="drivers-stat-icon"><i class="fa-solid fa-motorcycle"></i></span><div><small>Entregadores cadastrados</small><strong id="drivers-total">—</strong></div></article>
        <article><span class="drivers-stat-icon is-active"><i class="fa-solid fa-user-check"></i></span><div><small>Contas ativas</small><strong id="drivers-active">—</strong></div></article>
      </section>
      <section class="panel drivers-admin-panel">
        <div class="panel-heading"><div><h3>Equipe de entregas</h3><p>Perfis com função de entregador no Mercado Jesi.</p></div><button class="secondary-button" type="button" id="drivers-refresh"><i class="fa-solid fa-rotate"></i> Atualizar</button></div>
        <div id="drivers-feedback" class="drivers-admin-feedback" role="status">Carregando entregadores…</div>
        <div class="table-wrap"><table class="orders-table"><thead><tr><th>ENTREGADOR</th><th>TELEFONE</th><th>SITUAÇÃO</th><th>ACESSO</th><th>GERENCIAR</th></tr></thead><tbody id="drivers-rows"></tbody></table></div>
      </section>
    </div>
    <div id="driver-access-dialog" hidden style="position:fixed;inset:0;z-index:9999;background:rgba(10,18,30,.62);display:none;align-items:center;justify-content:center;padding:20px">
      <section role="dialog" aria-modal="true" aria-labelledby="driver-access-title" style="width:min(100%,480px);background:var(--card-bg,#fff);color:var(--text-color,inherit);border-radius:18px;padding:26px;box-shadow:0 24px 70px rgba(0,0,0,.25)">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><i class="fa-solid fa-shield-halved" style="font-size:24px"></i><h3 id="driver-access-title" style="margin:0">Acesso do entregador</h3></div>
        <p id="driver-access-description">Gere uma senha temporária para este entregador.</p>
        <div id="driver-temp-result" hidden>
          <label for="driver-temp-password" style="display:block;font-weight:600;margin:14px 0 6px">Senha temporária</label>
          <div style="display:flex;gap:8px;align-items:center"><input id="driver-temp-password" readonly style="min-width:0;flex:1;padding:12px;border:1px solid #cbd5e1;border-radius:9px;font:600 16px monospace"><button type="button" id="driver-copy-temp" class="secondary-button"><i class="fa-regular fa-copy"></i> Copiar</button></div>
          <p style="font-size:13px;line-height:1.5;margin-top:12px">Copie e entregue esta senha ao entregador por um canal seguro. Ela será exibida somente agora. No primeiro acesso, ele será obrigado a criar uma senha própria antes de visualizar as entregas.</p>
        </div>
        <p id="driver-access-error" role="alert" style="color:#b42318"></p>
        <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:20px"><button type="button" id="driver-access-close" class="secondary-button">Fechar</button><button type="button" id="driver-generate-temp" class="drivers-admin-primary"><i class="fa-solid fa-key"></i> Gerar senha temporária</button></div>
      </section>
      <section class="drivers-admin-hero"><div><span class="drivers-admin-kicker">EQUIPE DE OPERAÇÃO</span><h2>Gestão de entregadores</h2><p>Consulte os entregadores cadastrados e acesse a central de entregas.</p></div><a class="drivers-admin-primary" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir painel do entregador</a></section>
      <section class="drivers-admin-stats"><article><span class="drivers-stat-icon"><i class="fa-solid fa-motorcycle"></i></span><div><small>Entregadores cadastrados</small><strong id="drivers-total">—</strong></div></article><article><span class="drivers-stat-icon is-active"><i class="fa-solid fa-user-check"></i></span><div><small>Contas ativas</small><strong id="drivers-active">—</strong></div></article></section>
      <section class="panel drivers-admin-panel"><div class="panel-heading"><div><h3>Equipe de entregas</h3><p>Perfis com função de entregador no Mercado Jesi.</p></div><button class="secondary-button" type="button" id="drivers-refresh"><i class="fa-solid fa-rotate"></i> Atualizar</button></div><div id="drivers-feedback" class="drivers-admin-feedback" role="status">Carregando entregadores…</div><div class="table-wrap"><table class="orders-table"><thead><tr><th>ENTREGADOR</th><th>TELEFONE</th><th>SITUAÇÃO</th><th>ACESSO</th><th>ACESSO À CONTA</th></tr></thead><tbody id="drivers-rows"></tbody></table></div></section>
    </div>`;

  const feedback = content.querySelector("#drivers-feedback");
  const rows = content.querySelector("#drivers-rows");
  const dialog = content.querySelector("#driver-access-dialog");
  const generateButton = content.querySelector("#driver-generate-temp");
  let selectedDriver = null;

  const closeDialog = () => {
    dialog.hidden = true;
    dialog.style.display = "none";
    content.querySelector("#driver-temp-result").hidden = true;
    content.querySelector("#driver-temp-password").value = "";
    content.querySelector("#driver-access-error").textContent = "";
    generateButton.disabled = false;
    generateButton.hidden = false;
    generateButton.innerHTML = '<i class="fa-solid fa-key"></i> Gerar senha temporária';
  };

  const load = async () => {
    feedback.textContent = "Consultando equipe…";
    const { data, error } = await supabase.from("profiles")
      .select("id,full_name,phone,active")
      .eq("role", "delivery")
      .order("created_at", { ascending: false });
    if (error) {
      feedback.textContent = `Não foi possível carregar os entregadores: ${esc(translateErrorMessage(error.message))}`;
      rows.innerHTML = "";
      return;
    }
    const list = data || [];
    content.querySelector("#drivers-total").textContent = String(list.length);
    content.querySelector("#drivers-active").textContent = String(list.filter((item) => item.active).length);
    feedback.textContent = list.length ? `${list.length} entregador(es) encontrado(s).` : "Nenhum entregador cadastrado ainda.";
    rows.innerHTML = list.map((driver) => `
      <tr>
        <td><strong>${esc(driver.full_name || "Entregador")}</strong></td>
        <td>${esc(driver.phone || "—")}</td>
        <td><span class="drivers-admin-status ${driver.active ? "active" : "inactive"}">${driver.active ? "Ativo" : "Inativo"}</span></td>
        <td><a class="drivers-admin-open" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir central</a></td>
        <td><button class="drivers-admin-open" type="button" data-manage-driver="${esc(driver.id)}" data-driver-name="${esc(driver.full_name || "Entregador")}" ${driver.active ? "" : "disabled title=\"Ative o cadastro para gerenciar o acesso\""}><i class="fa-solid fa-shield-halved"></i> Gerenciar acesso</button></td>
      </tr>`).join("") || '<tr><td colspan="5" class="drivers-admin-empty">Nenhum perfil de entregador encontrado.</td></tr>';
    content.querySelector("#drivers-active").textContent = String(
      list.filter((x) => x.active).length,
    );
    feedback.textContent = list.length
      ? `${list.length} entregador(es) encontrado(s).`
      : "Nenhum entregador cadastrado ainda.";
    rows.innerHTML =
      list
        .map(
          (x) =>
            `<tr><td><strong>${esc(x.full_name || "Entregador")}</strong></td><td>${esc(x.phone || "—")}</td><td><span class="drivers-admin-status ${x.active ? "active" : "inactive"}">${x.active ? "Ativo" : "Inativo"}</span></td><td><a class="drivers-admin-open" href="../entregador.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir central</a></td><td><button class="drivers-admin-open" type="button" data-manage-driver="${esc(x.id)}" data-driver-name="${esc(x.full_name || "Entregador")}"><i class="fa-solid fa-key"></i> Gerenciar acesso</button></td></tr>`,
        )
        .join("") ||
      '<tr><td colspan="5" class="drivers-admin-empty">Nenhum perfil de entregador encontrado.</td></tr>';
  };

  content.querySelector("#drivers-refresh").addEventListener("click", load);
  rows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-manage-driver]");
    if (!button) return;
    selectedDriver = { id: button.dataset.manageDriver, name: button.dataset.driverName || "Entregador" };
    content.querySelector("#driver-access-title").textContent = `Acesso de ${selectedDriver.name}`;
    content.querySelector("#driver-access-description").textContent = "Gere uma senha temporária de uso inicial. O entregador precisará escolher uma nova senha ao entrar.";
    dialog.hidden = false;
    dialog.style.display = "flex";
  });
  content.querySelector("#driver-access-close").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closeDialog(); });

  generateButton.addEventListener("click", async () => {
    if (!selectedDriver) return;
    const errorBox = content.querySelector("#driver-access-error");
    generateButton.disabled = true;
    generateButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando…';
    errorBox.textContent = "";
    try {
      const { data, error } = await supabase.functions.invoke("reset-delivery-password", {
        body: { action: "generate", user_id: selectedDriver.id },
      });
      if (error || data?.error || !data?.temporary_password) {
        errorBox.textContent = data?.error || error?.message || "Não foi possível gerar a senha temporária.";
        return;
      }
      content.querySelector("#driver-temp-password").value = data.temporary_password;
      content.querySelector("#driver-temp-result").hidden = false;
      content.querySelector("#driver-access-description").textContent = "Senha temporária gerada. Copie agora e entregue ao entregador por um canal seguro.";
      generateButton.hidden = true;
      feedback.textContent = `Senha temporária gerada para ${selectedDriver.name}.`;
    } catch (error) {
      errorBox.textContent = error?.message || "Não foi possível gerar a senha temporária.";

  rows.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-manage-driver]");
    if (!button) return;
    const driverName = button.dataset.driverName || "este entregador";
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
    const random = new Uint32Array(16);
    crypto.getRandomValues(random);
    const temporaryPassword = Array.from(random, (n) => alphabet[n % alphabet.length]).join("");
    if (!window.confirm(`Gerar uma senha temporária para ${driverName}? A senha atual será substituída e o entregador precisará criar uma senha pessoal no próximo acesso.`)) return;

    button.disabled = true;
    const original = button.innerHTML;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando…';
    try {
      const { data, error } = await supabase.functions.invoke(
        "reset-delivery-password",
        { body: { user_id: button.dataset.manageDriver, password: temporaryPassword, force_password_change: true } },
      );
      if (error || data?.error) {
        feedback.textContent = data?.error || error?.message || "Não foi possível gerar o acesso temporário.";
        return;
      }
      feedback.textContent = `Acesso temporário gerado para ${driverName}. Entregue a senha ao entregador por um canal seguro.`;
      window.prompt(`Senha temporária de ${driverName}. Ela será exibida somente agora. Copie e entregue por um canal seguro:`, temporaryPassword);
    } catch (error) {
      feedback.textContent = error?.message || "Não foi possível gerar o acesso temporário.";
    } finally {
      generateButton.disabled = false;
      generateButton.innerHTML = '<i class="fa-solid fa-key"></i> Gerar senha temporária';
    }
  });
  content.querySelector("#driver-copy-temp").addEventListener("click", async () => {
    const input = content.querySelector("#driver-temp-password");
    try {
      await navigator.clipboard.writeText(input.value);
      content.querySelector("#driver-copy-temp").innerHTML = '<i class="fa-solid fa-check"></i> Copiada';
    } catch {
      input.select();
      document.execCommand("copy");
      content.querySelector("#driver-copy-temp").innerHTML = '<i class="fa-solid fa-check"></i> Copiada';
    }
  });
  await load();
}
