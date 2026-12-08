/* Mercado Jesi | tracking.js | Lógica e comportamento */
import { supabase } from "./supabase.js";
const form = document.querySelector("#track-form");
const result = document.querySelector("#track-result");
const savedCodePanel = document.querySelector("#track-saved-code");
const savedCodeList = document.querySelector("#track-saved-code-list");
const savedCodeFeedback = document.querySelector("#track-saved-code-feedback");
const TRACKING_STORAGE_KEY = "mercado_jesi_tracking_orders";
const ACTIVE_TRACKING_CODE_KEY = "mercado_jesi_active_tracking_code";
const TRACKING_HISTORY_CLEARED_KEY = "mercado_jesi_tracking_history_cleared";
const ACTIVE_TRACKING_DATA_KEY = "mercado_jesi_active_tracking";
// O rastreamento público não depende do armazenamento local. O código secreto
// na URL é a referência principal; localStorage serve apenas como conveniência
// para lembrar pedidos neste dispositivo. Assim, limpar histórico/dados locais
// não envia nenhum comando para parar o GPS e não desconecta o cliente do mapa.
const storageGet = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // O rastreamento continua funcionando mesmo se o navegador bloquear
    // o armazenamento local (modo privado, política de privacidade etc.).
    return null;
  }
};
const storageSet = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};
const storageRemove = (key) => {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};
let activeTrackingCode = "";
let autoLoadTracking = false;
let refreshTimer = null;
let savedTrackingOrders = [];
let trackingHistoryCleared = storageGet(TRACKING_HISTORY_CLEARED_KEY) === "1";
function readSavedTrackingOrders() {
  try {
    const storedOrders = JSON.parse(storageGet(TRACKING_STORAGE_KEY) || "[]");
    if (Array.isArray(storedOrders)) {
      savedTrackingOrders = storedOrders
        .filter((order) => String(order?.tracking_code || "").trim())
        .slice(0, 10);
    }
    // Compatibilidade com códigos salvos por versões anteriores.
    if (!savedTrackingOrders.length) {
      const legacyOrder = JSON.parse(
        storageGet("mercado_jesi_tracking") || "null",
      );
      if (legacyOrder?.tracking_code) savedTrackingOrders = [legacyOrder];
    }
  } catch (error) {
    console.warn("Não foi possível recuperar os códigos salvos:", error);
    savedTrackingOrders = [];
  }
}
function renderSavedTrackingOrders() {
  if (!savedCodePanel || !savedCodeList) return;
  savedCodePanel.hidden =
    !savedTrackingOrders.length && !savedCodeFeedback?.textContent;
  const clearButton = document.querySelector("#track-clear-saved-codes");
  if (clearButton) clearButton.hidden = !savedTrackingOrders.length;
  savedCodeList.replaceChildren();
  savedTrackingOrders.forEach((order) => {
    const card = document.createElement("article");
    card.className = "track-saved-code-item";
    const title = document.createElement("strong");
    title.textContent = `Pedido #${order.order_number || "—"}`;
    const code = document.createElement("code");
    code.textContent = order.tracking_code;
    const actions = document.createElement("div");
    actions.className = "track-saved-code-actions";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.dataset.copySavedCode = order.tracking_code;
    copy.innerHTML =
      '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copiar código';
    const use = document.createElement("button");
    use.type = "button";
    use.dataset.useSavedCode = order.tracking_code;
    use.innerHTML =
      '<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Acompanhar pedido';
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.removeSavedCode = order.tracking_code;
    remove.innerHTML =
      '<i class="fa-solid fa-trash-can" aria-hidden="true"></i> Remover';
    actions.append(copy, use, remove);
    card.append(title, code, actions);
    savedCodeList.append(card);
  });
}
function saveTrackingOrder(code, data) {
  const trackingCode = String(code || "").trim();
  if (!trackingCode) return;
  const order = {
    order_number: data?.order_number || "",
    tracking_code: trackingCode,
    created_at: new Date().toISOString(),
  };
  try {
    savedTrackingOrders = [
      order,
      ...savedTrackingOrders.filter(
        (item) => item?.tracking_code !== trackingCode,
      ),
    ].slice(0, 10);
    storageSet(TRACKING_STORAGE_KEY, JSON.stringify(savedTrackingOrders));
    storageSet("mercado_jesi_tracking", JSON.stringify(order));
    storageSet(ACTIVE_TRACKING_CODE_KEY, trackingCode);
    storageRemove(TRACKING_HISTORY_CLEARED_KEY);
    trackingHistoryCleared = false;
    renderSavedTrackingOrders();
  } catch (error) {
    console.warn("Não foi possível salvar o código neste dispositivo:", error);
  }
}
async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const temporaryInput = document.createElement("textarea");
  temporaryInput.value = text;
  temporaryInput.setAttribute("readonly", "");
  temporaryInput.style.position = "fixed";
  temporaryInput.style.opacity = "0";
  document.body.appendChild(temporaryInput);
  temporaryInput.select();
  const copied = document.execCommand("copy");
  temporaryInput.remove();
  if (!copied) throw new Error("Não foi possível copiar o código.");
}
savedCodeList?.addEventListener("click", async (event) => {
  const copyButton = event.target.closest("[data-copy-saved-code]");
  const useButton = event.target.closest("[data-use-saved-code]");
  const removeButton = event.target.closest("[data-remove-saved-code]");
  if (copyButton) {
    try {
      await copyText(copyButton.dataset.copySavedCode);
      if (savedCodeFeedback)
        savedCodeFeedback.textContent = "Código copiado com sucesso!";
    } catch (error) {
      console.warn("Falha ao copiar o código:", error);
      if (savedCodeFeedback) {
        savedCodeFeedback.textContent =
          "Não foi possível copiar. Selecione o código e copie manualmente.";
      }
    }
  }
  if (removeButton) {
    const code = removeButton.dataset.removeSavedCode;
    savedTrackingOrders = savedTrackingOrders.filter(
      (item) => item?.tracking_code !== code,
    );
    try {
      // Remover da lista não encerra o acompanhamento que já está aberto.
      if (
        code === activeTrackingCode ||
        code === storageGet(ACTIVE_TRACKING_CODE_KEY)
      ) {
        trackingHistoryCleared = true;
        storageSet(TRACKING_HISTORY_CLEARED_KEY, "1");
      }
      storageSet(TRACKING_STORAGE_KEY, JSON.stringify(savedTrackingOrders));
      if (savedTrackingOrders.length) {
        storageSet(
          "mercado_jesi_tracking",
          JSON.stringify(savedTrackingOrders[0]),
        );
      } else {
        storageRemove("mercado_jesi_tracking");
      }
      if (savedCodeFeedback)
        savedCodeFeedback.textContent =
          "Código removido da lista deste dispositivo. O pedido e seu rastreamento continuam ativos.";
      renderSavedTrackingOrders();
    } catch (error) {
      console.warn("Não foi possível remover o código salvo:", error);
      if (savedCodeFeedback)
        savedCodeFeedback.textContent =
          "Não foi possível atualizar a lista neste dispositivo.";
    }
  }
  if (useButton) {
    const code = String(useButton.dataset.useSavedCode || "").trim();
    const trackingInput = form?.elements?.tracking_code;

    if (!form || !trackingInput || !code) {
      if (savedCodeFeedback) {
        savedCodeFeedback.textContent =
          "Não foi possível abrir este pedido. Atualize a página e tente novamente.";
      }
      return;
    }

    storageSet(ACTIVE_TRACKING_CODE_KEY, code);
    trackingInput.value = code;

    // Dispara o mesmo fluxo do formulário sem depender da validação nativa
    // que pode impedir requestSubmit em códigos antigos já salvos.
    form.dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));

    result?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});
const labels = {
  pending: "Pendente",
  confirmed: "Confirmado",
  preparing: "Em preparação",
  ready: "Pronto para entrega",
  out_for_delivery: "Saiu para entrega",
  completed: "Concluído",
  cancelled: "Cancelado",
};
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
const money = (value) =>
  Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const dateTime = (value) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "medium",
      })
    : "Aguardando atualização";
function stopRefresh() {
  if (refreshTimer) window.clearInterval(refreshTimer);
  refreshTimer = null;
}
function showMessage(message, isError = false) {
  if (!result) return;
  result.classList.remove("hidden");
  result.innerHTML = `<p${isError ? ' class="track-error"' : ""}>${esc(message)}</p>`;
}
function mapMarkup(location) {
  if (!location) {
    return `<section class="track-live-wait"><strong><i class="fa-solid fa-location-dot"></i> Mapa ainda não disponível</strong><p>O mapa será exibido assim que o entregador iniciar a entrega e ativar o compartilhamento do GPS.</p></section>`;
  }
  const lat = Number(location.latitude);
  const lng = Number(location.longitude);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return "";
  const delta = 0.006;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lng}`;
  const external = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
  return `<section class="track-live-map"><div class="track-map-heading"><strong><i class="fa-solid fa-truck-fast"></i> Entregador em rota</strong><span>GPS atualizado: ${esc(dateTime(location.recorded_at))}</span></div><iframe title="Localização atual do entregador no mapa" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${embed}"></iframe><a href="${external}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-map-location-dot"></i> Abrir mapa ampliado</a></section>`;
}
function getShareTrackingUrl(code) {
  const url = new URL(window.location.href);
  url.searchParams.set("codigo", String(code || "").trim());
  url.hash = "";
  return url.toString();
}
function renderTracking(data) {
  if (!result) return;
  const status = labels[data.status] || data.status || "Status não informado";
  const events = Array.isArray(data.events) ? data.events : [];
  const location = data.fulfillment === "delivery" ? data.location : null;
  result.dataset.trackingStatus = data.status || "";
  result.innerHTML = `
    <div class="track-status">Pedido #${esc(data.order_number)} — ${esc(status)}</div>
    <p class="track-summary">Total do pedido: ${money(data.total)}</p>
    ${mapMarkup(location)}
    ${
      events.length
        ? `<div class="track-timeline">${events.map((item) => `<div class="track-event"><strong>${esc(labels[item.status] || item.status || "Atualização")}</strong><small>${esc(item.note || "Atualização do pedido")} · ${esc(dateTime(item.created_at))}</small></div>`).join("")}</div>`
        : "<p>Seu pedido ainda não possui atualizações registradas.</p>"
    }
    <p class="track-auto-refresh"><i class="fa-solid fa-rotate"></i> Atualizamos o rastreamento automaticamente a cada 10 segundos.</p>
    <div class="track-share-link"><button type="button" data-copy-tracking-link="${esc(getShareTrackingUrl(activeTrackingCode || form?.elements.tracking_code.value))}"><i class="fa-solid fa-link" aria-hidden="true"></i> Copiar link para acompanhar</button><small>Guarde este link para abrir o rastreamento novamente, mesmo se limpar seu histórico.</small></div>`;
  result.classList.remove("hidden");
}
async function fetchTracking(code, { quiet = false, persist = true } = {}) {
  const { data, error } = await supabase.rpc(
    "get_public_order_tracking_by_code",
    {
      p_tracking_code: code,
    },
  );
  if (error) throw error;
  if (!data?.found) {
    stopRefresh();
    if (!quiet) {
      showMessage(
        "Código não encontrado. Confira o código gerado na compra e tente novamente.",
        true,
      );
    }
    return false;
  }
  // A RPC pública retorna somente a localização recente e ativa da entrega.
  data.location = data.location || null;
  if (persist) saveTrackingOrder(code, data);
  renderTracking(data);
  if (data.status === "completed" || data.status === "cancelled") {
    stopRefresh();
  }
  return true;
}
result?.addEventListener("click", async (event) => {
  const shareButton = event.target.closest("[data-copy-tracking-link]");
  if (!shareButton) return;
  try {
    await copyText(shareButton.dataset.copyTrackingLink);
    shareButton.innerHTML =
      '<i class="fa-solid fa-check" aria-hidden="true"></i> Link copiado';
  } catch (error) {
    console.warn("Não foi possível copiar o link de rastreamento:", error);
    shareButton.textContent = shareButton.dataset.copyTrackingLink;
  }
});
if (form && result) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    stopRefresh();
    const submitButton = form.querySelector('[type="submit"]');
    const originalButton = submitButton?.innerHTML || "Acompanhar pedido";
    const code = String(new FormData(form).get("tracking_code") || "").trim();
    if (!code) return;
    activeTrackingCode = code;
    // O código ativo também fica na URL. Assim, limpar o histórico/dados locais
    // do navegador não apaga a referência necessária para reabrir o mapa.
    try {
      const trackingUrl = new URL(window.location.href);
      trackingUrl.searchParams.set("codigo", code);
      window.history.replaceState({}, "", trackingUrl.toString());
    } catch {}
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML =
        '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Consultando...';
    }
    showMessage("Consultando seu pedido...");
    try {
      const isAutoLoad = autoLoadTracking;
      autoLoadTracking = false;
      if (!isAutoLoad) {
        trackingHistoryCleared = false;
        storageRemove(TRACKING_HISTORY_CLEARED_KEY);
        storageSet(ACTIVE_TRACKING_CODE_KEY, code);
      }
      const found = await fetchTracking(code, {
        quiet: isAutoLoad,
        persist: !trackingHistoryCleared,
      });
      if (
        found &&
        !["completed", "cancelled"].includes(
          result.dataset.trackingStatus || "",
        )
      ) {
        refreshTimer = window.setInterval(() => {
          fetchTracking(activeTrackingCode, {
            quiet: true,
            persist: !trackingHistoryCleared,
          }).catch((error) =>
            console.warn("Falha ao atualizar rastreamento:", error),
          );
        }, 10000);
      }
    } catch (error) {
      console.error("Erro ao consultar pedido:", error);
      showMessage(
        "Não foi possível consultar o pedido agora. Tente novamente em instantes.",
        true,
      );
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = originalButton;
      }
    }
  });
} else {
  console.warn(
    "Elementos do formulário de rastreamento não encontrados nesta página.",
  );
}
// Fechar/recarregar esta página interrompe apenas o polling deste navegador.
// Nunca envia "stop" ao servidor: o GPS do entregador é independente desta página.
window.addEventListener("pagehide", stopRefresh);
readSavedTrackingOrders();
renderSavedTrackingOrders();
const clearSavedCodesButton = document.querySelector(
  "#track-clear-saved-codes",
);
clearSavedCodesButton?.addEventListener("click", () => {
  if (!savedTrackingOrders.length) return;
  if (
    !window.confirm(
      "Remover os códigos salvos deste dispositivo? Isso não exclui pedidos, movimentações, nem interrompe o rastreamento ativo.",
    )
  )
    return;
  try {
    // Limpa somente a lista visível. O código ativo fica separado para
    // reabrir o mesmo acompanhamento sem pedir que o cliente digite novamente.
    const codeToKeep = String(
      activeTrackingCode ||
        form?.elements.tracking_code.value ||
        new URLSearchParams(window.location.search).get("codigo") ||
        storageGet(ACTIVE_TRACKING_CODE_KEY) ||
        savedTrackingOrders[0]?.tracking_code ||
        (() => {
          try {
            return (
              JSON.parse(storageGet("mercado_jesi_tracking") || "null")
                ?.tracking_code || ""
            );
          } catch {
            return "";
          }
        })() ||
        "",
    ).trim();
    if (codeToKeep) {
      storageSet(ACTIVE_TRACKING_CODE_KEY, codeToKeep);
      storageSet(
        ACTIVE_TRACKING_DATA_KEY,
        JSON.stringify({
          tracking_code: codeToKeep,
          order_number:
            activeTrackingCode === codeToKeep
              ? result
                  ?.querySelector(".track-status")
                  ?.textContent?.match(/#([^ ]+)/)?.[1] || ""
              : "",
          status: result?.dataset.trackingStatus || "",
          updated_at: new Date().toISOString(),
        }),
      );
      if (form && !form.elements.tracking_code.value)
        form.elements.tracking_code.value = codeToKeep;
    }
    // IMPORTANTE: limpar o histórico do cliente nunca encerra o rastreamento ativo.
    // O código ativo fica em uma chave separada e o intervalo de atualização continua rodando.
    savedTrackingOrders = [];
    trackingHistoryCleared = true;
    storageSet(TRACKING_HISTORY_CLEARED_KEY, "1");
    storageRemove(TRACKING_STORAGE_KEY);
    storageRemove("mercado_jesi_tracking");
    if (savedCodeFeedback)
      savedCodeFeedback.textContent = codeToKeep
        ? "Histórico limpo. Seu rastreamento ativo continua conectado; o pedido foi preservado e o mapa continuará sendo atualizado."
        : "Histórico limpo. Nenhum pedido ativo foi encontrado neste dispositivo.";
    renderSavedTrackingOrders();
  } catch (error) {
    console.warn("Não foi possível limpar os códigos salvos:", error);
    if (savedCodeFeedback)
      savedCodeFeedback.textContent =
        "Não foi possível limpar a lista neste dispositivo.";
  }
});
const queryTrackingCode = String(
  new URLSearchParams(window.location.search).get("codigo") || "",
).trim();
let activeDataTrackingCode = "";
try {
  activeDataTrackingCode = String(
    JSON.parse(storageGet(ACTIVE_TRACKING_DATA_KEY) || "null")?.tracking_code ||
      "",
  ).trim();
} catch {}
const savedTrackingCode = String(
  queryTrackingCode ||
    storageGet(ACTIVE_TRACKING_CODE_KEY) ||
    activeDataTrackingCode ||
    savedTrackingOrders[0]?.tracking_code ||
    "",
).trim();
if (queryTrackingCode) {
  activeTrackingCode = queryTrackingCode;
  autoLoadTracking = true;
}
if (savedTrackingCode && form) {
  form.elements.tracking_code.value = savedTrackingCode;
  autoLoadTracking = true;
  form.requestSubmit();
}
