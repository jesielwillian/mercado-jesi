/* Mercado Jesi | driver-tracking.js | Lógica e comportamento */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { translateErrorMessage } from "./error-translations.js";
const isSupabaseConfigured =
    SUPABASE_URL.startsWith("https://") &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_URL.includes("SEU-PROJETO"),
  supabase = isSupabaseConfigured
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          storageKey: "mercado-jesi-driver-auth",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null,
  $ = (s) => document.querySelector(s),
  GPS_INTERVAL = 10000,
  MAX_GPS_ACCURACY = 1000,
  MAX_POSITION_AGE = 30000,
  GPS_CACHE_AGE = 10000;
let gpsWatchId = null,
  gpsOrderId = null,
  lastGpsSentAt = 0,
  gpsSending = false,
  lastGpsWarningAt = 0;
function message(target, text, type = "info") {
  const e = $(target);
  if (!e) return;
  e.textContent = type === "error" ? translateErrorMessage(text) : text;
  e.hidden = !text;
  e.classList.toggle("error", type === "error");
  e.classList.toggle("success", type === "success");
}
function statusLabel(s) {
  return (
    {
      confirmed: "Confirmado — aguardando preparo",
      preparing: "Em preparação",
      ready: "Pronto para iniciar",
      out_for_delivery: "Em entrega",
    }[s] || s
  );
}
function escapeHtml(v) {
  return String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
function addressLabel(v) {
  if (!v) return "Endereço não informado";
  if (typeof v === "string")
    try {
      v = JSON.parse(v);
    } catch {
      return v;
    }
  if (typeof v !== "object") return String(v);
  return (
    [
      v.street || v.rua || v.address,
      v.number || v.numero,
      v.neighborhood || v.bairro,
      v.complement || v.complemento,
      v.city || v.cidade,
      v.state || v.estado,
    ]
      .filter(Boolean)
      .join(", ") || "Endereço cadastrado no pedido"
  );
}
function stopBrowserWatch() {
  if (gpsWatchId !== null && navigator.geolocation)
    navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId = null;
  gpsOrderId = null;
  gpsSending = false;
  lastGpsSentAt = 0;
}
async function sendPosition(orderId, position) {
  if (!supabase || gpsOrderId !== orderId || gpsSending) return;
  const now = Date.now(),
    coords = position?.coords,
    positionAge = now - Number(position?.timestamp),
    accuracy = Number(coords?.accuracy);
  if (
    !coords ||
    !Number.isFinite(Number(coords.latitude)) ||
    !Number.isFinite(Number(coords.longitude)) ||
    Number(coords.latitude) < -90 ||
    Number(coords.latitude) > 90 ||
    Number(coords.longitude) < -180 ||
    Number(coords.longitude) > 180 ||
    !Number.isFinite(accuracy) ||
    accuracy <= 0 ||
    accuracy > MAX_GPS_ACCURACY ||
    !Number.isFinite(positionAge) ||
    positionAge < -5000 ||
    positionAge > MAX_POSITION_AGE
  ) {
    if (now - lastGpsWarningAt > 15000) {
      lastGpsWarningAt = now;
      message(
        "#driver-message",
        `Aguardando uma posição GPS precisa (máximo ±${MAX_GPS_ACCURACY} m). Mantenha a localização do aparelho ativada.`,
        "error",
      );
    }
    return;
  }
  if (now - lastGpsSentAt < GPS_INTERVAL) return;
  gpsSending = true;
  try {
    const { error } = await supabase.rpc("driver_update_delivery_location", {
      p_order_id: orderId,
      p_lat: coords.latitude,
      p_lng: coords.longitude,
      p_accuracy: coords.accuracy ?? null,
    });
    if (gpsOrderId !== orderId) return;
    if (error) {
      message(
        "#driver-message",
        `Não foi possível enviar a localização: ${error.message}`,
        "error",
      );
      return;
    }
    lastGpsSentAt = Date.now();
    message(
      "#driver-message",
      `GPS compartilhado com sucesso. Precisão aproximada: ${Math.round(coords.accuracy || 0)} m.`,
      "success",
    );
  } catch (e) {
    console.error("Erro ao enviar localização:", e);
    message(
      "#driver-message",
      "Erro de comunicação ao enviar sua localização.",
      "error",
    );
  } finally {
    gpsSending = false;
  }
}
function beginGps(orderId) {
  if (!supabase) return;
  if (!window.isSecureContext) {
    message(
      "#driver-message",
      "O GPS exige HTTPS. Acesse o painel por uma conexão segura.",
      "error",
    );
    return;
  }
  if (!navigator.geolocation) {
    message(
      "#driver-message",
      "Este navegador não oferece suporte à geolocalização.",
      "error",
    );
    return;
  }
  if (gpsOrderId === orderId && gpsWatchId !== null) {
    message(
      "#driver-message",
      "O compartilhamento GPS deste pedido já está ativo.",
      "success",
    );
    return;
  }
  stopBrowserWatch();
  gpsOrderId = orderId;
  lastGpsSentAt = 0;
  message(
    "#driver-message",
    "Solicitando acesso à localização do dispositivo…",
  );
  try {
    gpsWatchId = navigator.geolocation.watchPosition(
      (position) => sendPosition(orderId, position),
      async (error) => {
        console.error("Erro de geolocalização:", error);
        if (gpsOrderId !== orderId) return;
        stopBrowserWatch();
        try {
          const { error: stopError } = await supabase.rpc(
            "driver_stop_delivery_location",
            { p_order_id: orderId },
          );
          if (stopError)
            console.warn(
              "Não foi possível desativar GPS no servidor:",
              stopError,
            );
        } catch (e) {
          console.warn("Erro ao desativar GPS:", e);
        }
        message(
          "#driver-message",
          `GPS: ${error.message}. Verifique a permissão de localização do navegador e tente novamente.`,
          "error",
        );
      },
      { enableHighAccuracy: true, maximumAge: GPS_CACHE_AGE, timeout: 45000 },
    );
  } catch (e) {
    stopBrowserWatch();
    message(
      "#driver-message",
      `Não foi possível iniciar o GPS: ${e.message}`,
      "error",
    );
  }
}
async function pauseGps(orderId) {
  if (!supabase) return;
  if (gpsOrderId === orderId) stopBrowserWatch();
  try {
    const { error } = await supabase.rpc("driver_stop_delivery_location", {
      p_order_id: orderId,
    });
    if (error) throw error;
    message(
      "#driver-message",
      "Compartilhamento GPS pausado. A entrega continua em andamento.",
      "success",
    );
  } catch (e) {
    message(
      "#driver-message",
      `O GPS foi interrompido neste dispositivo, mas não foi possível desativá-lo no servidor: ${e.message}`,
      "error",
    );
  }
  await loadDeliveries();
}
async function startDelivery(orderId) {
  if (!supabase) return;
  message("#driver-message", "Iniciando entrega…");
  const { error } = await supabase.rpc("driver_start_delivery", {
    p_order_id: orderId,
  });
  if (error) {
    message(
      "#driver-message",
      `Não foi possível iniciar a entrega: ${error.message}. Confirme se o pedido está atribuído a esta conta e com status Pronto.`,
      "error",
    );
    return;
  }
  beginGps(orderId);
  await loadDeliveries();
}
function renderDeliveries(deliveries) {
  const container = $("#driver-deliveries");
  if (!container) return;
  if (!deliveries?.length) {
    container.innerHTML =
      '<div class="driver-empty">Nenhum pedido atribuído disponível no momento.</div>';
    return;
  }
  container.innerHTML = deliveries
    .map((order) => {
      const ready = order.status === "ready",
        out = order.status === "out_for_delivery",
        statusClass = ready ? "ready" : out ? "out" : "",
        action = ready
          ? `<button class="driver-btn primary gps-action-start" type="button" data-driver-start="${escapeHtml(order.order_id)}"><i class="fa-solid fa-route"></i> Iniciar entrega e GPS</button>`
          : out
            ? `<button class="driver-btn primary gps-action-resume" type="button" data-driver-resume="${escapeHtml(order.order_id)}"><i class="fa-solid fa-location-crosshairs"></i> Compartilhar / retomar GPS</button><button class="driver-btn danger gps-action-pause" type="button" data-driver-pause="${escapeHtml(order.order_id)}"><i class="fa-solid fa-pause"></i> Pausar GPS</button>`
            : '<button class="driver-btn outline gps-action-wait" type="button" disabled><i class="fa-solid fa-clock"></i> Aguardando pedido ficar pronto</button>';
      return `<article class="driver-order"><div class="driver-order-head"><h3>Pedido #${escapeHtml(order.order_number)}</h3><span class="driver-status ${statusClass}">${escapeHtml(statusLabel(order.status))}</span></div><p><strong>Cliente:</strong> ${escapeHtml(order.customer_name || "Não informado")}</p><p><strong>Entrega:</strong> ${escapeHtml(addressLabel(order.delivery_address))}</p><div class="driver-actions">${action}</div></article>`;
    })
    .join("");
}
async function loadDeliveries({ showUpdated = false } = {}) {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("driver_my_active_deliveries");
  if (error) {
    const container = $("#driver-deliveries");
    if (container)
      container.innerHTML =
        '<div class="driver-empty">Não foi possível carregar os pedidos. Confirme a migração GPS e se esta conta possui perfil de entregador ativo.</div>';
    message("#driver-message", error.message, "error");
    return false;
  }
  renderDeliveries(data);
  // Se o navegador/aparelho da loja foi fechado, teve o histórico/dados
  // limpos ou a página foi recarregada, retomamos somente um GPS que já estava
  // ativo no servidor. Uma pausa manual continua respeitada (gps_active=false).
  const resumable = Array.isArray(data)
    ? data.find(
        (item) =>
          item?.status === "out_for_delivery" && item?.gps_active === true,
      )
    : null;
  if (resumable && gpsOrderId !== resumable.order_id)
    beginGps(resumable.order_id);
  if (showUpdated) {
    const now = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date());
    message(
      "#driver-message",
      `Pedidos atualizados com sucesso às ${now}.`,
      "success",
    );
  }
  return true;
}
async function showSession(user) {
  $("#driver-auth-card").classList.add("driver-hidden");
  $("#driver-panel").classList.remove("driver-hidden");
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();
  $("#driver-name").textContent =
    profile?.full_name || user.email || "Entregador";
  await loadDeliveries();
}
$("#driver-login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isSupabaseConfigured || !supabase) {
    message(
      "#driver-auth-message",
      "O Supabase não está configurado neste projeto.",
      "error",
    );
    return;
  }
  const button = $("#driver-login");
  button.disabled = true;
  button.textContent = "Entrando…";
  const { data, error } = await supabase.auth.signInWithPassword({
    email: $("#driver-email").value.trim(),
    password: $("#driver-password").value,
  });
  button.disabled = false;
  button.textContent = "Entrar";
  if (error) {
    message("#driver-auth-message", error.message, "error");
    return;
  }
  message("#driver-auth-message", "Login realizado. Carregando suas entregas…");
  await showSession(data.user);
});
$("#driver-deliveries").addEventListener("click", async (event) => {
  const start = event.target.closest("[data-driver-start]"),
    resume = event.target.closest("[data-driver-resume]"),
    pause = event.target.closest("[data-driver-pause]");
  if (start) await startDelivery(start.dataset.driverStart);
  if (resume) beginGps(resume.dataset.driverResume);
  if (pause) await pauseGps(pause.dataset.driverPause);
});
$("#driver-refresh").addEventListener("click", async () => {
  const button = $("#driver-refresh"),
    original = button.innerHTML;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.innerHTML =
    '<i class="fa-solid fa-rotate fa-spin" aria-hidden="true"></i> Atualizando…';
  try {
    await loadDeliveries({ showUpdated: true });
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.innerHTML = original;
  }
});
$("#driver-logout").addEventListener("click", async () => {
  if (gpsOrderId) await pauseGps(gpsOrderId);
  else stopBrowserWatch();
  await supabase.auth.signOut();
  $("#driver-panel").classList.add("driver-hidden");
  $("#driver-auth-card").classList.remove("driver-hidden");
  $("#driver-password").value = "";
  message("#driver-auth-message", "Você saiu da sua conta.");
});
const passwordInput = $("#driver-password");
$("#driver-password-toggle")?.addEventListener("click", () => {
  const visible = passwordInput.type === "password";
  passwordInput.type = visible ? "text" : "password";
  $("#driver-password-toggle").setAttribute("aria-pressed", String(visible));
  $("#driver-password-toggle").setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
  $("#driver-password-toggle i").className = visible ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
});

$("#driver-forgot-password")?.addEventListener("click", async () => {
  const email = $("#driver-email").value.trim();
  if (!email) {
    message("#driver-auth-message", "Informe seu e-mail para receber o link de recuperação.", "error");
    $("#driver-email").focus();
    return;
  }

  const button = $("#driver-forgot-password");
  const originalText = button.textContent;
  button.disabled = true;

  try {
    // Retorna para a página real do painel do entregador após a recuperação.
    const redirectTo = new URL("/entregador.html", window.location.origin).toString();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });

    if (error) {
      console.error("[Mercado Jesi] Falha ao solicitar recuperação de senha:", error);
      const status = Number(error.status || error.statusCode || 0);
      message(
        "#driver-auth-message",
        status >= 500
          ? "O Supabase não conseguiu enviar o e-mail de recuperação no momento. Verifique a configuração SMTP e os logs de Auth no painel do Supabase e tente novamente."
          : (error.message || "Não foi possível solicitar a recuperação. Confira o e-mail e tente novamente."),
        "error"
      );
      return;
    }

    message(
      "#driver-auth-message",
      "Se este e-mail estiver cadastrado, enviaremos um link de recuperação. Confira também a caixa de spam.",
      "success"
    );
  } catch (error) {
    console.error("[Mercado Jesi] Erro inesperado na recuperação de senha:", error);
    message(
      "#driver-auth-message",
      "Não foi possível conectar ao serviço de recuperação. Verifique sua conexão e tente novamente.",
      "error"
    );
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
});
$("#driver-recovery-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("#driver-new-password").value;
  if (password !== $("#driver-confirm-password").value) {
    message("#driver-auth-message", "As senhas não coincidem.", "error");
    return;
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return message("#driver-auth-message", error.message, "error");
  await supabase.auth.signOut();
  $("#driver-recovery-form").classList.add("driver-hidden");
  $("#driver-login-form").classList.remove("driver-hidden");
  message("#driver-auth-message", "Senha atualizada. Entre com sua nova senha.", "success");
});
$("#driver-back-login")?.addEventListener("click", () => {
  $("#driver-recovery-form").classList.add("driver-hidden");
  $("#driver-login-form").classList.remove("driver-hidden");
});
let passwordRecoveryMode = false;
if (supabase) supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    passwordRecoveryMode = true;
    $("#driver-login-form").classList.add("driver-hidden");
    $("#driver-recovery-form").classList.remove("driver-hidden");
    message("#driver-auth-message", "Defina uma nova senha para sua conta.");
  }

$("#driver-forgot-password")?.addEventListener("click", () => {
  message(
    "#driver-auth-message",
    "Para redefinir sua senha, entre em contato com o administrador da loja.",
    "info",
  );
});

if (supabase)
  supabase.auth.getSession().then(({ data }) => {
    if (data.session?.user && !passwordRecoveryMode) showSession(data.session.user);
  });
window.addEventListener("pagehide", stopBrowserWatch);
