import { supabase, isSupabaseConfigured } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const authCard = $("#customer-auth-card");
const dashboard = $("#customer-dashboard");
const authForm = $("#customer-auth-form");
const feedback = $("#customer-feedback");
const nameField = $("#customer-name-field");
const phoneField = $("#customer-phone-field");
const forgotButton = $("#customer-forgot");
let authMode = "login";

const statusLabels = {
  pending: "Aguardando confirmação", confirmed: "Confirmado", preparing: "Em preparação",
  ready: "Pronto para retirada", out_for_delivery: "Saiu para entrega", completed: "Concluído", cancelled: "Cancelado",
};
const money = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const date = (value) => value ? new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "—";

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

function setMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  const recovery = mode === "recovery";
  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    const active = button.dataset.authMode === mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  nameField.hidden = !signup;
  phoneField.hidden = !signup;
  $("#customer-password-confirm-field").hidden = !recovery;
  nameField.querySelector("input").required = signup;
  authForm.elements.password_confirm.required = recovery;
  $("#auth-title").textContent = recovery ? "Crie uma nova senha" : signup ? "Crie sua conta" : "Entre na sua conta";
  $("#auth-subtitle").textContent = recovery ? "Escolha uma senha nova para sua conta." : signup ? "É rápido e você acompanha tudo por aqui." : "Que bom ter você de volta!";
  $("#auth-submit-label").textContent = recovery ? "Salvar nova senha" : signup ? "Criar minha conta" : "Entrar na minha conta";
  forgotButton.hidden = signup || recovery;
  authForm.elements.password.autocomplete = signup || recovery ? "new-password" : "current-password";
  authForm.elements.password.placeholder = recovery ? "Digite sua nova senha" : "Mínimo de 8 caracteres";
  showFeedback("");
}

document.querySelectorAll("[data-auth-mode]").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.authMode)));

$(".password-toggle").addEventListener("click", () => {
  const input = authForm.elements.password;
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  $(".password-toggle i").className = visible ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
});

function renderOrders(orders) {
  const list = $("#customer-orders-list");
  list.replaceChildren();
  if (!orders.length) {
    const empty = document.createElement("div");
    empty.className = "customer-empty-orders";
    empty.innerHTML = '<i class="fa-solid fa-basket-shopping" aria-hidden="true"></i><strong>Suas próximas compras aparecem aqui</strong><p>Quando você fizer um pedido usando este e-mail, poderá acompanhar tudo por esta área.</p><a href="./index.html#produtos">Explorar produtos <i class="fa-solid fa-arrow-right"></i></a>';
    list.append(empty);
    return;
  }

  orders.forEach((order) => {
    const card = document.createElement("article");
    card.className = "customer-order-card";
    const top = document.createElement("div");
    top.className = "customer-order-top";
    const identity = document.createElement("div");
    const number = document.createElement("strong");
    number.className = "customer-order-number";
    number.textContent = `Pedido #${order.order_number}`;
    const created = document.createElement("small");
    created.className = "customer-order-date";
    created.textContent = date(order.created_at);
    identity.append(number, created);
    const status = document.createElement("span");
    status.className = `customer-order-status${order.status === "pending" ? " is-pending" : ""}${order.status === "cancelled" ? " is-cancelled" : ""}`;
    status.textContent = statusLabels[order.status] || order.status;
    top.append(identity, status);

    const items = document.createElement("div");
    items.className = "customer-order-items";
    const itemRows = Array.isArray(order.order_items) ? order.order_items : [];
    items.textContent = itemRows.length
      ? itemRows.map((item) => `${Number(item.quantity).toLocaleString("pt-BR")} × ${item.product_name}`).join(" · ")
      : "Itens do pedido";

    const bottom = document.createElement("div");
    bottom.className = "customer-order-bottom";
    const fulfillment = document.createElement("small");
    fulfillment.textContent = order.fulfillment === "pickup" ? "Retirada no mercado" : "Entrega";
    const total = document.createElement("strong");
    total.textContent = money(order.total);
    bottom.append(fulfillment, total);
    card.append(top, items, bottom);
    list.append(card);
  });
}

async function loadAccount(user) {
  authCard.hidden = true;
  dashboard.hidden = false;
  $("#customer-first-name").textContent = (user.user_metadata?.full_name || user.email?.split("@")[0] || "cliente").trim().split(/\s+/)[0];
  $("#profile-email").textContent = user.email || "—";
  $("#profile-name").textContent = user.user_metadata?.full_name || "—";
  $("#profile-phone").textContent = user.user_metadata?.phone || "Não informado";
  $("#customer-orders-list").innerHTML = '<div class="customer-loading"><i class="fa-solid fa-circle-notch fa-spin"></i> Carregando seus pedidos...</div>';

  try {
    const { error: linkError } = await supabase.rpc("link_my_customer_account");
    if (linkError && !String(linkError.message || "").includes("function")) throw linkError;

    const { data: customer, error: customerError } = await supabase
      .from("customers").select("id,full_name,email,phone").eq("profile_id", user.id).maybeSingle();
    if (customerError) throw customerError;

    if (customer) {
      $("#profile-name").textContent = customer.full_name || user.user_metadata?.full_name || "—";
      $("#profile-phone").textContent = customer.phone || user.user_metadata?.phone || "Não informado";
      const { data: orders, error: ordersError } = await supabase
        .from("orders")
        .select("id,order_number,status,total,created_at,fulfillment,order_items(product_name,quantity,unit,line_total)")
        .eq("customer_id", customer.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (ordersError) throw ordersError;
      const safeOrders = orders || [];
      $("#customer-order-count").textContent = String(safeOrders.length);
      $("#customer-order-total").textContent = money(safeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0));
      renderOrders(safeOrders);
    } else {
      $("#customer-order-count").textContent = "0";
      $("#customer-order-total").textContent = money(0);
      renderOrders([]);
    }
  } catch (error) {
    console.error("Não foi possível carregar a área do cliente:", error);
    $("#customer-orders-list").innerHTML = '<div class="customer-empty-orders"><i class="fa-solid fa-circle-exclamation"></i><strong>Não foi possível carregar seus pedidos</strong><p>Atualize a página ou tente novamente em instantes.</p></div>';
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!isSupabaseConfigured || !supabase) return showFeedback("O acesso está temporariamente indisponível.", true);
  const button = authForm.querySelector("button[type=submit]");
  button.disabled = true;
  showFeedback(authMode === "signup" ? "Criando sua conta..." : "Verificando seus dados...");
  const values = Object.fromEntries(new FormData(authForm).entries());
  try {
    if (authMode === "recovery") {
      if (values.password !== values.password_confirm) throw new Error("As senhas não coincidem.");
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) throw error;
      authForm.reset();
      setMode("login");
      showFeedback("Senha atualizada com sucesso. Entre com sua nova senha.");
    } else if (authMode === "signup") {
      const fullName = String(values.full_name || "").trim();
      const { data, error } = await supabase.auth.signUp({
        email: String(values.email).trim().toLowerCase(),
        password: values.password,
        options: { data: { full_name: fullName, phone: String(values.phone || "").trim() }, emailRedirectTo: `${location.origin}/cliente.html` },
      });
      if (error) throw error;
      if (data.session) await loadAccount(data.user);
      else showFeedback("Conta criada! Enviamos um link de confirmação para seu e-mail. Confirme o endereço para liberar seu histórico de pedidos.");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email: String(values.email).trim().toLowerCase(), password: values.password });
      if (error) throw error;
      await loadAccount(data.user);
    }
  } catch (error) {
    showFeedback(error.message || "Não foi possível concluir o acesso. Tente novamente.", true);
  } finally {
    button.disabled = false;
  }
}
authForm.addEventListener("submit", handleAuthSubmit);

forgotButton.addEventListener("click", async () => {
  const email = String(authForm.elements.email.value || "").trim().toLowerCase();
  if (!email) return showFeedback("Informe seu e-mail para receber o link de recuperação.", true);
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/cliente.html` });
  showFeedback(error ? error.message : "Se este e-mail estiver cadastrado, você receberá as instruções de recuperação.", Boolean(error));
});

$("#customer-logout").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) return console.error(error);
  dashboard.hidden = true;
  authCard.hidden = false;
  authForm.reset();
  setMode("login");
});

$("#customer-year").textContent = new Date().getFullYear();

if (!isSupabaseConfigured || !supabase) {
  showFeedback("A área do cliente precisa da conexão com o Supabase configurada.", true);
} else {
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) showFeedback(error.message, true);
    else if (data.session?.user) loadAccount(data.session.user);
  });
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      dashboard.hidden = true;
      authCard.hidden = false;
      setMode("recovery");
    } else if (event === "SIGNED_IN" && session?.user) {
      loadAccount(session.user);
    }
  });
}
