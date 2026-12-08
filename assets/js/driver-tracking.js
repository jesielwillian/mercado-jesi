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
  if (user?.user_metadata?.must_change_password === true) {
    $("#driver-panel").classList.add("driver-hidden");
    $("#driver-auth-card").classList.remove("driver-hidden");
    $("#driver-login-form").classList.add("driver-hidden");
    let form = $("#driver-temporary-password-form");
    if (!form) {
      form = document.createElement("form");
      form.id = "driver-temporary-password-form";
      form.className = "driver-form";
      form.innerHTML = `
        <div class="driver-section-heading"><div class="driver-heading-icon"><i class="fa-solid fa-shield-halved"></i></div><div><span class="driver-eyebrow">PRIMEIRO ACESSO</span><h2>Crie sua senha pessoal</h2><p>Por segurança, a senha temporária precisa ser substituída antes de acessar suas entregas.</p></div></div>
        <label class="driver-field"><span>Nova senha</span><input id="driver-temporary-new" type="password" minlength="8" autocomplete="new-password" required placeholder="Mínimo de 8 caracteres"></label>
        <label class="driver-field"><span>Confirme a nova senha</span><input id="driver-temporary-confirm" type="password" minlength="8" autocomplete="new-password" required placeholder="Digite novamente"></label>
        <button class="driver-btn primary" type="submit"><i class="fa-solid fa-lock"></i> Salvar minha senha</button>`;
      $("#driver-auth-message").before(form);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const nextPassword = $("#driver-temporary-new").value;
        if (nextPassword.length < 8) return message("#driver-auth-message", "A senha precisa ter pelo menos 8 caracteres.", "error");
        if (nextPassword !== $("#driver-temporary-confirm").value) return message("#driver-auth-message", "As senhas não coincidem.", "error");
        const submit = form.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
          const { data: updated, error } = await supabase.auth.updateUser({ password: nextPassword, data: { ...(user.user_metadata || {}), must_change_password: false } });
          if (error) throw error;
          form.remove();
          $("#driver-login-form").classList.remove("driver-hidden");
          $("#driver-password").value = "";
          message("#driver-auth-message", "Senha pessoal cadastrada com sucesso. Acessando suas entregas…", "success");
          await showSession(updated.user || { ...user, user_metadata: { ...(user.user_metadata || {}), must_change_password: false } });
        } catch (error) {
          message("#driver-auth-message", error.message || "Não foi possível atualizar sua senha.", "error");
        } finally {
          submit.disabled = false;
        }
      });
    }
    form.classList.remove("driver-hidden");
    message("#driver-auth-message", "Você está usando uma senha temporária. Crie sua senha pessoal para continuar.", "info");
    return;
  }
  const pendingForm = $("#driver-temporary-password-form");
  if (pendingForm) pendingForm.remove();
  $("#driver-login-form").classList.remove("driver-hidden");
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
  if (requiresDeliveryPasswordChange(data.user)) {
    showForcedPasswordForm();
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
  $("#driver-force-password-form")?.classList.add("driver-hidden");
  $("#driver-login-form").classList.remove("driver-hidden");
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

$("#driver-forgot-password")?.addEventListener("click", () => {
  $("#driver-login-form")?.classList.add("driver-hidden");
  $("#driver-request-password-form")?.classList.remove("driver-hidden");
  $("#driver-request-phone")?.focus();
  message("#driver-auth-message", "Informe o telefone cadastrado para solicitar uma nova senha.");
});

$("#driver-back-login")?.addEventListener("click", () => {
  $("#driver-request-password-form")?.classList.add("driver-hidden");
  $("#driver-login-form")?.classList.remove("driver-hidden");
  message("#driver-auth-message", "");
});

$("#driver-request-password-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase || !isSupabaseConfigured) {
    return message("#driver-auth-message", "O sistema de recuperação não está disponível no momento.", "error");
  }
  const phone = $("#driver-request-phone").value.trim();
  const button = $("#driver-request-password-submit");
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando…';
  message("#driver-auth-message", "Enviando sua solicitação…");
  try {
    const { data, error } = await supabase.functions.invoke("request-delivery-password", {
      body: { phone },
    });
    if (error || data?.error) {
      throw new Error(data?.error || error?.message || "Não foi possível enviar a solicitação.");
    }
    $("#driver-request-password-form").reset();
    $("#driver-request-password-form").classList.add("driver-hidden");
    $("#driver-login-form").classList.remove("driver-hidden");
    message("#driver-auth-message", "Se os dados corresponderem a uma conta ativa, sua solicitação foi registrada. O administrador foi avisado; aguarde o contato.", "success");
  } catch (error) {
    message("#driver-auth-message", error.message || "Não foi possível enviar a solicitação. Tente novamente.", "error");
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
});

function requiresDeliveryPasswordChange(user) {
  return user?.app_metadata?.delivery_password_change_required === true;
}

function showForcedPasswordForm() {
  $("#driver-login-form")?.classList.add("driver-hidden");
  $("#driver-force-password-form")?.classList.remove("driver-hidden");
  $("#driver-panel")?.classList.add("driver-hidden");
  message("#driver-auth-message", "Sua senha é temporária. Crie uma senha pessoal para continuar.", "info");
}

$("#driver-force-password-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("#driver-first-password").value;
  const confirmation = $("#driver-first-password-confirm").value;
  if (password.length < 8) return message("#driver-auth-message", "A nova senha precisa ter pelo menos 8 caracteres.", "error");
  if (password !== confirmation) return message("#driver-auth-message", "As senhas não coincidem.", "error");
  const button = $("#driver-save-first-password");
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvando…';
  try {
    const { error: passwordError } = await supabase.auth.updateUser({ password });
    if (passwordError) throw passwordError;
    const { data, error } = await supabase.functions.invoke("reset-delivery-password", { body: { action: "complete" } });
    if (error || data?.error) throw new Error(data?.error || error?.message || "Não foi possível concluir a troca de senha.");
    $("#driver-force-password-form").reset();
    $("#driver-force-password-form").classList.add("driver-hidden");
    $("#driver-login-form").classList.remove("driver-hidden");
    await supabase.auth.signOut();
    message("#driver-auth-message", "Senha cadastrada com sucesso! Entre novamente com sua nova senha.", "success");
  } catch (error) {
    console.error("[Mercado Jesi] Falha ao trocar senha temporária:", error);
    const errorText = String(error?.message || "");
    const friendlyMessage = /New password should be different from the old password/i.test(errorText)
      ? "A nova senha precisa ser diferente da senha temporária atual. Escolha outra senha."
      : (errorText || "Não foi possível salvar sua nova senha. Tente novamente.");
    message("#driver-auth-message", friendlyMessage, "error");
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
});

if (supabase) {
  supabase.auth.getSession().then(({ data }) => {
    const user = data.session?.user;
    if (!user) return;
    if (requiresDeliveryPasswordChange(user)) showForcedPasswordForm();
    else showSession(user);
  });
}
window.addEventListener("pagehide", stopBrowserWatch);
