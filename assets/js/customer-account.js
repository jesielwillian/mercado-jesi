/* Mercado Jesi | Área do cliente */
import { translateErrorMessage } from "./error-translations.js";
import { supabase, isSupabaseConfigured } from "./supabase.js";
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [
  ...scope.querySelectorAll(selector),
];
const CART_STORAGE_KEY = "mercado-jesi:cart:v1";
const authCard = $("#customer-auth-card");
const dashboard = $("#customer-dashboard");
const feedback = $("#customer-auth-feedback");

// Alterna a visibilidade das senhas sem alterar o valor digitado.
document.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-toggle-password]");
  if (!toggle) return;
  const label = toggle.closest("label");
  const input = label?.querySelector('input[type="password"], input[type="text"]');
  if (!input) return;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  toggle.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
  toggle.setAttribute("aria-pressed", String(show));
  toggle.innerHTML = `<i class="fa-solid fa-eye${show ? "-slash" : ""}" aria-hidden="true"></i>`;
});
let currentUser = null;
let currentCustomer = null;
let accountLoadPromise = null;
// Máscaras de telefone e CEP também funcionam nos campos desta página.
function formatCustomerPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55"))
    digits = digits.slice(2);
  digits = digits.slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  const ddd = digits.slice(0, 2),
    number = digits.slice(2);
  if (digits.length <= 10)
    return number.length <= 4
      ? `(${ddd}) ${number}`
      : `(${ddd}) ${number.slice(0, 4)}-${number.slice(4)}`;
  return `(${ddd}) ${number.slice(0, 5)}-${number.slice(5)}`;
}
function formatCustomerCep(value) {
  const digits = String(value || "")
    .replace(/\D/g, "")
    .slice(0, 8);
  return digits.length > 5
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : digits;
}
document.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (
    input.type === "tel" ||
    /phone|telefone/i.test(`${input.name} ${input.id}`)
  ) {
    const position = input.selectionStart;
    const before = input.value;
    input.value = formatCustomerPhone(before);
    if (position !== null) {
      try {
        input.setSelectionRange(input.value.length, input.value.length);
      } catch {}
    }
  }
  if (/cep|postal_code/i.test(`${input.name} ${input.id}`))
    input.value = formatCustomerCep(input.value);
});
const escapeHtml = (value) =>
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
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value) || 0,
  );
const dateTime = (value) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
const statusLabels = {
  pending: "Aguardando confirmação",
  confirmed: "Confirmado",
  preparing: "Em preparação",
  ready: "Pronto para retirada",
  out_for_delivery: "Saiu para entrega",
  completed: "Concluído",
  cancelled: "Cancelado",
};
function setFeedback(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("is-error", isError);
}
function setBusy(form, busy, label = "Processando...") {
  const button = $("button[type='submit']", form);
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.textContent = label;
  } else {
    button.disabled = false;
    if (button.dataset.originalText)
      button.innerHTML = button.dataset.originalText;
  }
}
function showAuth(message = "", isError = false) {
  document.body.classList.remove("customer-authenticated");
  authCard.hidden = false;
  dashboard.hidden = true;
  $(".customer-auth-tabs").hidden = false;
  $("#customer-recovery-form").hidden = true;
  setFeedback(feedback, message, isError);
}
function showDashboard() {
  document.body.classList.add("customer-authenticated");
  authCard.hidden = true;
  dashboard.hidden = false;
  setFeedback(feedback, "");
}
function switchAuthTab(tab) {
  $$("[data-auth-tab]").forEach((button) => {
    const active = button.dataset.authTab === tab;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  $("#customer-login-form").hidden = tab !== "login";
  $("#customer-signup-form").hidden = tab !== "signup";
  $("#customer-recovery-form").hidden = true;
  $(".customer-auth-tabs").hidden = false;
  $("#auth-title").textContent =
    tab === "login" ? "Entre na sua conta" : "Crie sua conta";
  $("#auth-description").textContent =
    tab === "login"
      ? "Use seu e-mail e senha para acessar seus pedidos e informações."
      : "Cadastre-se para acompanhar suas compras e salvar seus dados.";
  setFeedback(feedback, "");
}
function showRecovery() {
  authCard.hidden = false;
  dashboard.hidden = true;
  $(".customer-auth-tabs").hidden = true;
  $("#customer-login-form").hidden = true;
  $("#customer-signup-form").hidden = true;
  $("#customer-recovery-form").hidden = false;
  $("#auth-title").textContent = "Redefina sua senha";
  $("#auth-description").textContent =
    "Crie uma nova senha para continuar acessando sua conta.";
  setFeedback(feedback, "");
}
function switchSection(name) {
  $$("[data-section]").forEach((button) =>
    button.classList.toggle("is-active", button.dataset.section === name),
  );
  $$("[data-panel]").forEach((panel) => {
    const active = panel.dataset.panel === name;
    panel.classList.toggle("is-active", active);
    panel.hidden = !active;
  });
}
async function loadAccount(user) {
  if (accountLoadPromise && currentUser?.id === user.id)
    return accountLoadPromise;
  currentUser = user;
  accountLoadPromise = loadAccountData(user);
  try {
    await accountLoadPromise;
  } finally {
    accountLoadPromise = null;
  }
}
async function loadAccountData(user) {
  const { error: linkError } = await supabase.rpc("link_my_customer_account");
  if (linkError) {
    showAuth(
      linkError.message?.includes("Confirme seu e-mail")
        ? "Confirme seu e-mail pelo link enviado para sua caixa de entrada e depois entre novamente."
        : linkError.message || "Não foi possível carregar sua conta.",
      true,
    );
    return;
  }
  const { data: customer, error } = await supabase
    .from("customers")
    .select("id,full_name,email,phone")
    .eq("profile_id", user.id)
    .single();
  if (error || !customer) {
    showAuth(
      "Não foi possível localizar seu cadastro. Entre em contato com o Mercado Jesi.",
      true,
    );
    return;
  }
  currentCustomer = customer;
  showDashboard();
  $("#customer-first-name").textContent = (
    customer.full_name ||
    user.email ||
    "cliente"
  ).split(" ")[0];
  const profileForm = $("#customer-profile-form");
  profileForm.elements.full_name.value = customer.full_name || "";
  profileForm.elements.email.value = user.email || customer.email || "";
  profileForm.elements.phone.value = formatCustomerPhone(customer.phone || "");
  await syncPendingFavorites(customer.id);
  await Promise.all([loadOrders(), loadAddresses(), loadFavorites()]);
}
async function loadOrders() {
  const container = $("#customer-orders");
  container.innerHTML =
    '<div class="customer-loading">Carregando seus pedidos...</div>';
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id,order_number,status,fulfillment,total,created_at,order_items(id,product_id,product_name,unit,quantity,unit_price,line_total)",
    )
    .eq("customer_id", currentCustomer.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) {
    container.innerHTML =
      '<div class="customer-empty">Não foi possível carregar os pedidos. Atualize a página e tente novamente.</div>';
    return;
  }
  $("#orders-count").textContent =
    `${data.length} ${data.length === 1 ? "pedido" : "pedidos"}`;
  if (!data.length) {
    container.innerHTML =
      '<div class="customer-empty"><i class="fa-solid fa-basket-shopping"></i><p>Você ainda não possui pedidos vinculados a esta conta.</p><a class="customer-small-button" href="./index.html#produtos">Começar a comprar</a></div>';
    return;
  }
  container.innerHTML = data
    .map((order) => {
      const items = order.order_items || [];
      const itemText = items
        .map(
          (item) =>
            `${escapeHtml(item.quantity)} × ${escapeHtml(item.product_name)}`,
        )
        .join("<br>");
      return `<article class="customer-order-card">
      <div class="customer-order-top"><div><div class="customer-order-number">Pedido #${escapeHtml(order.order_number)}</div><div class="customer-order-date">${escapeHtml(dateTime(order.created_at))}</div></div><span class="customer-order-status">${escapeHtml(statusLabels[order.status] || order.status)}</span></div>
      <div class="customer-order-meta"><span><i class="fa-solid fa-${order.fulfillment === "pickup" ? "store" : "truck"}"></i> ${order.fulfillment === "pickup" ? "Retirada" : "Entrega"}</span><strong>${money(order.total)}</strong></div>
      <div class="customer-order-items">${itemText || "Itens não disponíveis"}</div>
      <div class="customer-order-actions"><a class="customer-small-button" href="./rastreamento.html">Acompanhar pedido</a><button class="customer-small-button" type="button" data-repeat-order="${escapeHtml(order.id)}">Comprar novamente</button></div>
    </article>`;
    })
    .join("");
}
async function loadAddresses() {
  const container = $("#customer-addresses");
  const { data, error } = await supabase
    .from("addresses")
    .select("*")
    .eq("customer_id", currentCustomer.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    container.innerHTML =
      '<div class="customer-empty">Não foi possível carregar seus endereços.</div>';
    return;
  }
  if (!data.length) {
    container.innerHTML =
      '<div class="customer-empty">Você ainda não cadastrou endereços.</div>';
    return;
  }
  container.innerHTML = data
    .map(
      (address) => `<article class="customer-address-card">
    <div class="customer-address-top"><strong>${escapeHtml(address.label || "Endereço")}</strong>${address.is_default ? '<span class="customer-default-label">PRINCIPAL</span>' : ""}</div>
    <p>${escapeHtml(address.recipient)}<br>${escapeHtml(address.street)}, ${escapeHtml(address.number)}${address.complement ? ` · ${escapeHtml(address.complement)}` : ""}<br>${escapeHtml(address.neighborhood)} · ${escapeHtml(address.city)}${address.state ? `/${escapeHtml(address.state)}` : ""}<br>${escapeHtml(formatCustomerCep(address.postal_code || ""))}</p>
    <div class="customer-order-actions">${!address.is_default ? `<button class="customer-small-button" type="button" data-default-address="${escapeHtml(address.id)}">Definir principal</button>` : ""}<button class="customer-small-button danger" type="button" data-delete-address="${escapeHtml(address.id)}">Excluir</button></div>
  </article>`,
    )
    .join("");
}
async function syncPendingFavorites(customerId) {
  const key = "mercado-jesi:pending-favorites:v1";
  try {
    const raw = localStorage.getItem(key);
    const ids = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(ids) || !ids.length) return;
    const rows = ids.map((product_id) => ({
      customer_id: customerId,
      product_id: String(product_id),
    }));
    const { error } = await supabase.from("customer_favorites").upsert(rows, {
      onConflict: "customer_id,product_id",
      ignoreDuplicates: true,
    });
    if (!error) localStorage.removeItem(key);
  } catch (error) {
    console.warn(
      "Não foi possível sincronizar os favoritos salvos localmente:",
      error,
    );
  }
}
async function loadFavorites() {
  const container = $("#customer-favorites");
  const { data, error } = await supabase
    .from("customer_favorites")
    .select("id,product_id,created_at")
    .eq("customer_id", currentCustomer.id)
    .order("created_at", { ascending: false });
  if (error) {
    container.innerHTML =
      '<div class="customer-empty">Não foi possível carregar seus favoritos.</div>';
    return;
  }
  if (!data.length) {
    container.innerHTML =
      '<div class="customer-empty">Nenhum favorito ainda. Toque no coração para adicionar.</div>';
    return;
  }
  const ids = data.map((favorite) => favorite.product_id);
  const { data: products } = await supabase
    .from("storefront_products")
    .select("id,name,price,unit,category_name")
    .in("id", ids);
  const byId = new Map(
    (products || []).map((product) => [product.id, product]),
  );
  container.innerHTML = data
    .map((favorite) => {
      const product = byId.get(favorite.product_id);
      return `<article class="customer-favorite-card"><div><strong>${escapeHtml(product?.name || "Produto indisponível")}</strong><small>${product ? `${money(product.price)} / ${escapeHtml(product.unit || "un")}` : "Este produto não está mais no catálogo"}</small></div><button class="customer-small-button danger" type="button" data-remove-favorite="${escapeHtml(favorite.id)}">Remover</button></article>`;
    })
    .join("");
}
$("#customer-login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isSupabaseConfigured || !supabase)
    return setFeedback(
      feedback,
      "O sistema de acesso está indisponível no momento.",
      true,
    );
  const form = event.currentTarget;
  const values = new FormData(form);
  setBusy(form, true);
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(values.get("email")).trim(),
      password: String(values.get("password")),
    });
    if (error) throw error;
    await loadAccount(data.user);
  } catch (error) {
    setFeedback(
      feedback,
      translateErrorMessage(error.message) ||
        "Não foi possível entrar. Confira seus dados.",
      true,
    );
  } finally {
    setBusy(form, false);
  }
});
$("#customer-signup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isSupabaseConfigured || !supabase)
    return setFeedback(
      feedback,
      "O sistema de cadastro está indisponível no momento.",
      true,
    );
  const form = event.currentTarget;
  const values = new FormData(form);
  setBusy(form, true);
  try {
    const { data, error } = await supabase.auth.signUp({
      email: String(values.get("email")).trim(),
      password: String(values.get("password")),
      options: {
        data: {
          full_name: String(values.get("full_name")).trim(),
          phone: String(values.get("phone")).trim(),
        },
        emailRedirectTo: `${location.origin}${location.pathname}`,
      },
    });
    if (error) throw error;
    if (data.session && data.user) {
      await loadAccount(data.user);
    } else {
      form.reset();
      switchAuthTab("login");
      setFeedback(
        feedback,
        "Cadastro iniciado! Confirme seu e-mail pelo link enviado para acessar sua conta.",
      );
    }
  } catch (error) {
    setFeedback(
      feedback,
      translateErrorMessage(error.message) ||
        "Não foi possível criar sua conta.",
      true,
    );
  } finally {
    setBusy(form, false);
  }
});
$("#forgot-password").addEventListener("click", async () => {
  if (!supabase)
    return setFeedback(
      feedback,
      "O sistema de recuperação está indisponível.",
      true,
    );
  const email = $("#customer-login-form").elements.email.value.trim();
  if (!email)
    return setFeedback(
      feedback,
      "Informe seu e-mail no campo acima para receber o link de recuperação.",
      true,
    );
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${location.origin}${location.pathname}`,
  });
  setFeedback(
    feedback,
    error
      ? translateErrorMessage(error.message)
      : "Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.",
  );
});
$("#customer-recovery-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const password = String(values.get("password"));
  if (password !== String(values.get("password_confirm"))) {
    return setFeedback(feedback, "As senhas não coincidem.", true);
  }
  setBusy(form, true);
  const { error } = await supabase.auth.updateUser({ password });
  setBusy(form, false);
  if (error)
    return setFeedback(
      feedback,
      translateErrorMessage(error.message) ||
        "Não foi possível atualizar sua senha.",
      true,
    );
  form.reset();
  await supabase.auth.signOut();
  showAuth("Senha atualizada. Entre com sua nova senha.");
  switchAuthTab("login");
  setFeedback(feedback, "Senha atualizada. Entre com sua nova senha.");
});
$("#customer-profile-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const target = $("#profile-feedback");
  setBusy(form, true);
  const { error } = await supabase.rpc("update_my_customer_profile", {
    p_full_name: String(values.get("full_name")).trim(),
    p_phone: String(values.get("phone")).replace(/\D/g, ""),
  });
  if (error) setFeedback(target, translateErrorMessage(error.message), true);
  else {
    currentCustomer.full_name = String(values.get("full_name")).trim();
    currentCustomer.phone = String(values.get("phone")).replace(/\D/g, "");
    $("#customer-first-name").textContent =
      currentCustomer.full_name.split(" ")[0];
    setFeedback(target, "Seus dados foram atualizados.");
  }
  setBusy(form, false);
});
$("#customer-address-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const target = $("#address-feedback");
  setBusy(form, true);
  try {
    if (values.get("is_default") === "on") {
      const { error: clearError } = await supabase
        .from("addresses")
        .update({ is_default: false })
        .eq("customer_id", currentCustomer.id);
      if (clearError) throw clearError;
    }
    const address = {
      customer_id: currentCustomer.id,
      label: String(values.get("label") || "").trim() || "Endereço",
      recipient: String(values.get("recipient")).trim(),
      postal_code: String(values.get("postal_code") || "").replace(/\D/g, ""),
      street: String(values.get("street")).trim(),
      number: String(values.get("number")).trim(),
      complement: String(values.get("complement") || "").trim() || null,
      neighborhood: String(values.get("neighborhood")).trim(),
      city: String(values.get("city")).trim(),
      state: String(values.get("state") || "")
        .trim()
        .toUpperCase()
        .slice(0, 2),
      is_default: values.get("is_default") === "on",
    };
    const { error } = await supabase.from("addresses").insert(address);
    if (error) throw error;
    form.reset();
    setFeedback(target, "Endereço adicionado.");
    await loadAddresses();
  } catch (error) {
    setFeedback(
      target,
      translateErrorMessage(error.message) ||
        "Não foi possível salvar o endereço.",
      true,
    );
  } finally {
    setBusy(form, false);
  }
});
$("#customer-addresses").addEventListener("click", async (event) => {
  const deleteButton = event.target.closest("[data-delete-address]");
  const defaultButton = event.target.closest("[data-default-address]");
  const target = $("#address-feedback");
  if (deleteButton) {
    const { error } = await supabase
      .from("addresses")
      .delete()
      .eq("id", deleteButton.dataset.deleteAddress)
      .eq("customer_id", currentCustomer.id);
    setFeedback(
      target,
      error ? translateErrorMessage(error.message) : "Endereço excluído.",
      Boolean(error),
    );
    if (!error) await loadAddresses();
  }
  if (defaultButton) {
    const id = defaultButton.dataset.defaultAddress;
    const { error: clearError } = await supabase
      .from("addresses")
      .update({ is_default: false })
      .eq("customer_id", currentCustomer.id);
    if (clearError) return setFeedback(target, clearError.message, true);
    const { error } = await supabase
      .from("addresses")
      .update({ is_default: true })
      .eq("id", id)
      .eq("customer_id", currentCustomer.id);
    setFeedback(
      target,
      error
        ? translateErrorMessage(error.message)
        : "Endereço principal atualizado.",
      Boolean(error),
    );
    if (!error) await loadAddresses();
  }
});
$("#customer-favorites").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-favorite]");
  if (!button) return;
  const { error } = await supabase
    .from("customer_favorites")
    .delete()
    .eq("id", button.dataset.removeFavorite)
    .eq("customer_id", currentCustomer.id);
  setFeedback(
    $("#favorites-feedback"),
    error
      ? translateErrorMessage(error.message)
      : "Produto removido dos favoritos.",
    Boolean(error),
  );
  if (!error) await loadFavorites();
});
$("#customer-orders").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-repeat-order]");
  if (!button) return;
  button.disabled = true;
  button.textContent = "Preparando...";
  try {
    const { data: orderItems, error } = await supabase
      .from("order_items")
      .select("product_id,product_name,unit,quantity")
      .eq("order_id", button.dataset.repeatOrder);
    if (error) throw error;
    const productIds = [
      ...new Set(
        (orderItems || []).map((item) => item.product_id).filter(Boolean),
      ),
    ];
    const { data: products, error: productsError } = await supabase
      .from("storefront_products")
      .select("id,name,price,unit,category_name,available")
      .in("id", productIds);
    if (productsError) throw productsError;
    const byId = new Map(
      (products || []).map((product) => [product.id, product]),
    );
    const cart = [];
    let unavailable = 0;
    for (const item of orderItems || []) {
      const product = byId.get(item.product_id);
      if (!product || !product.available) {
        unavailable++;
        continue;
      }
      cart.push({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        qty: Math.max(1, Math.min(99, Math.ceil(Number(item.quantity) || 1))),
        unit: product.unit || item.unit || "un",
        category_name: product.category_name || "Mercado",
      });
    }
    if (!cart.length)
      throw new Error("Os produtos deste pedido não estão mais disponíveis.");
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    if (unavailable)
      sessionStorage.setItem(
        "mercado-jesi-repeat-note",
        `${unavailable} produto(s) indisponível(is) foram ignorados.`,
      );
    location.href = "./index.html#produtos";
  } catch (error) {
    setFeedback(
      feedback,
      translateErrorMessage(error.message) ||
        "Não foi possível repetir este pedido.",
      true,
    );
    button.disabled = false;
    button.textContent = "Comprar novamente";
  }
});
$("#customer-logout").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error)
    return setFeedback(feedback, translateErrorMessage(error.message), true);
  currentUser = null;
  currentCustomer = null;
  showAuth("Você saiu da sua conta.");
});
$$("[data-auth-tab]").forEach((button) =>
  button.addEventListener("click", () => switchAuthTab(button.dataset.authTab)),
);
$$("[data-section]").forEach((button) =>
  button.addEventListener("click", () => switchSection(button.dataset.section)),
);
if (!isSupabaseConfigured || !supabase) {
  showAuth(
    "A conexão com o sistema está indisponível. Tente novamente mais tarde.",
    true,
  );
} else {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      queueMicrotask(showRecovery);
    } else if (event === "SIGNED_OUT") {
      currentUser = null;
      currentCustomer = null;
      accountLoadPromise = null;
      showAuth();
    } else if (
      session?.user &&
      ["SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)
    ) {
      queueMicrotask(() =>
        loadAccount(session.user).catch((error) =>
          showAuth(translateErrorMessage(error.message), true),
        ),
      );
    }
  });
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) return showAuth(translateErrorMessage(error.message), true);
    if (data.session?.user)
      loadAccount(data.session.user).catch((loadError) =>
        showAuth(loadError.message, true),
      );
  });
}
