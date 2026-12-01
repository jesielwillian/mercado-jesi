import { supabase, isSupabaseConfigured } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const authCard = $("#customer-auth-card");
const dashboard = $("#customer-dashboard");
const authForm = $("#customer-auth-form");
const feedback = $("#customer-feedback");
const nameField = $("#customer-name-field");
const phoneField = $("#customer-phone-field");
const forgotButton = $("#customer-forgot");
<<<<<<< HEAD
=======
let activeCustomer = null;
>>>>>>> 58e3fe2 (Mercado Jesi)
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
<<<<<<< HEAD
    card.append(top, items, bottom);
=======
    const actions = document.createElement("div");
    actions.className = "customer-order-bottom";
    const repeat = document.createElement("button");
    repeat.type = "button";
    repeat.className = "customer-outline-button";
    repeat.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Comprar novamente';
    repeat.addEventListener("click", () => repeatOrder(itemRows));
    actions.append(repeat);
    card.append(top, items, bottom, actions);
>>>>>>> 58e3fe2 (Mercado Jesi)
    list.append(card);
  });
}

async function loadAccount(user) {
  authCard.hidden = true;
<<<<<<< HEAD
=======
  $("#customer-welcome").hidden = true;
>>>>>>> 58e3fe2 (Mercado Jesi)
  dashboard.hidden = false;
  $("#customer-first-name").textContent = (user.user_metadata?.full_name || user.email?.split("@")[0] || "cliente").trim().split(/\s+/)[0];
  $("#profile-email").textContent = user.email || "—";
  $("#profile-name").textContent = user.user_metadata?.full_name || "—";
  $("#profile-phone").textContent = user.user_metadata?.phone || "Não informado";
<<<<<<< HEAD
=======
  $("#profile-name-input").value = user.user_metadata?.full_name || "";
  $("#profile-email-input").value = user.email || "";
  $("#profile-phone-input").value = user.user_metadata?.phone || "";
>>>>>>> 58e3fe2 (Mercado Jesi)
  $("#customer-orders-list").innerHTML = '<div class="customer-loading"><i class="fa-solid fa-circle-notch fa-spin"></i> Carregando seus pedidos...</div>';

  try {
    const { error: linkError } = await supabase.rpc("link_my_customer_account");
    if (linkError && !String(linkError.message || "").includes("function")) throw linkError;

    const { data: customer, error: customerError } = await supabase
      .from("customers").select("id,full_name,email,phone").eq("profile_id", user.id).maybeSingle();
    if (customerError) throw customerError;

<<<<<<< HEAD
    if (customer) {
      $("#profile-name").textContent = customer.full_name || user.user_metadata?.full_name || "—";
      $("#profile-phone").textContent = customer.phone || user.user_metadata?.phone || "Não informado";
      const { data: orders, error: ordersError } = await supabase
        .from("orders")
        .select("id,order_number,status,total,created_at,fulfillment,order_items(product_name,quantity,unit,line_total)")
=======
    if (!customer) {
      const { data: createdCustomer, error: createCustomerError } = await supabase
        .from("customers")
        .insert({ profile_id: user.id, full_name: user.user_metadata?.full_name || user.email?.split("@")[0] || "Cliente", email: user.email, phone: user.user_metadata?.phone || null })
        .select("id,full_name,email,phone")
        .single();
      if (createCustomerError) throw createCustomerError;
      customer = createdCustomer;
    }

    if (customer) {
      $("#profile-name").textContent = customer.full_name || user.user_metadata?.full_name || "—";
      $("#profile-phone").textContent = customer.phone || user.user_metadata?.phone || "Não informado";
      $("#profile-name-input").value = customer.full_name || "";
      $("#profile-phone-input").value = customer.phone || "";
      const { data: orders, error: ordersError } = await supabase
        .from("orders")
        .select("id,order_number,status,total,created_at,fulfillment,order_items(product_id,product_name,quantity,unit,line_total,unit_price)")
>>>>>>> 58e3fe2 (Mercado Jesi)
        .eq("customer_id", customer.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (ordersError) throw ordersError;
      const safeOrders = orders || [];
      $("#customer-order-count").textContent = String(safeOrders.length);
      $("#customer-order-total").textContent = money(safeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0));
      renderOrders(safeOrders);
<<<<<<< HEAD
=======
      activeCustomer = customer;
      await loadAddresses(customer.id);
      await loadFavorites(customer.id);
>>>>>>> 58e3fe2 (Mercado Jesi)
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

<<<<<<< HEAD
=======
function repeatOrder(items) {
  const key = "mercado-jesi:cart:v1";
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(key) || "[]"); } catch { cart = []; }
  (items || []).forEach((item) => {
    if (!item.product_id) return;
    const id = String(item.product_id);
    const found = cart.find((entry) => String(entry.id) === id);
    if (found) found.qty = Math.min(99, Number(found.qty || 1) + Number(item.quantity || 1));
    else cart.push({ id, name: item.product_name, price: Number(item.unit_price || 0), qty: Math.min(99, Number(item.quantity || 1)), unit: item.unit || "un.", category_name: "Mercado" });
  });
  localStorage.setItem(key, JSON.stringify(cart));
  window.location.href = "./index.html#produtos";
}

async function loadAddresses(customerId) {
  const target = $("#customer-address-list");
  const { data, error } = await supabase.from("addresses").select("id,label,recipient,postal_code,street,number,complement,neighborhood,city,state,is_default").eq("customer_id", customerId).order("is_default", { ascending: false });
  if (error) { target.innerHTML = '<div class="customer-empty-inline">Não foi possível carregar seus endereços.</div>'; return; }
  target.replaceChildren();
  if (!data?.length) { target.innerHTML = '<div class="customer-empty-inline">Nenhum endereço salvo. Adicione um para agilizar suas próximas compras.</div>'; return; }
  data.forEach((address) => {
    const card = document.createElement("article"); card.className = "customer-address-card";
    const info = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = `${address.label || "Endereço"}${address.is_default ? " · Principal" : ""}`;
    const details = document.createElement("small"); details.textContent = `${address.recipient} · ${address.street}, ${address.number}${address.complement ? `, ${address.complement}` : ""} · ${address.neighborhood || ""} · ${address.city}/${address.state} · CEP ${address.postal_code}`;
    info.append(title, details);
    const actions = document.createElement("div"); actions.className = "customer-address-actions";
    const edit = document.createElement("button"); edit.type = "button"; edit.title = "Editar endereço"; edit.innerHTML = '<i class="fa-solid fa-pen"></i>'; edit.addEventListener("click", () => openAddressForm(address));
    const remove = document.createElement("button"); remove.type = "button"; remove.title = "Excluir endereço"; remove.innerHTML = '<i class="fa-solid fa-trash"></i>'; remove.addEventListener("click", async () => { if (!confirm("Excluir este endereço?")) return; const { error: removeError } = await supabase.from("addresses").delete().eq("id", address.id); if (removeError) alert(removeError.message); else loadAddresses(customerId); });
    actions.append(edit, remove); card.append(info, actions); target.append(card);
  });
}

function openAddressForm(address = null) {
  const form = $("#customer-address-form"); form.hidden = false; form.reset();
  form.elements.id.value = address?.id || "";
  ["label","recipient","postal_code","street","number","complement","neighborhood","city","state"].forEach((key) => { form.elements[key].value = address?.[key] || ""; });
  form.elements.is_default.checked = Boolean(address?.is_default);
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function loadFavorites(customerId) {
  const target = $("#customer-favorites-list");
  const [favoritesResult, productsResult] = await Promise.all([
    supabase.from("customer_favorites").select("id,product_id,products(id,name,price,unit)").eq("customer_id", customerId).order("created_at", { ascending: false }),
    supabase.from("products").select("id,name,price,unit").eq("active", true).order("name").limit(300),
  ]);
  const select = $("#customer-favorite-form select");
  if (!productsResult.error) {
    select.replaceChildren(new Option("Escolha um produto para favoritar", ""));
    productsResult.data.forEach((product) => select.add(new Option(`${product.name} · ${money(product.price)}`, product.id)));
  }
  target.replaceChildren();
  if (favoritesResult.error) { target.innerHTML = '<div class="customer-empty-inline">Aplique a atualização do banco para ativar os favoritos.</div>'; return; }
  if (!favoritesResult.data?.length) { target.innerHTML = '<div class="customer-empty-inline">Você ainda não salvou produtos favoritos.</div>'; return; }
  favoritesResult.data.forEach((favorite) => {
    const product = favorite.products; if (!product) return;
    const card = document.createElement("article"); card.className = "customer-favorite-card";
    const info = document.createElement("div"); info.className = "favorite-info";
    const name = document.createElement("strong"); name.textContent = product.name;
    const price = document.createElement("small"); price.textContent = `${money(product.price)} · ${product.unit || "un."}`;
    info.append(name, price);
    const remove = document.createElement("button"); remove.type = "button"; remove.title = "Remover dos favoritos"; remove.innerHTML = '<i class="fa-solid fa-heart-crack"></i>';
    remove.addEventListener("click", async () => { const { error } = await supabase.from("customer_favorites").delete().eq("id", favorite.id); if (error) alert(error.message); else loadFavorites(customerId); });
    card.append(info, remove); target.append(card);
  });
}

$("#customer-profile-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!activeCustomer) return;
  const form = event.currentTarget; const full_name = form.elements.full_name.value.trim(); const phone = form.elements.phone.value.trim();
  const { error } = await supabase.from("customers").update({ full_name, phone }).eq("id", activeCustomer.id);
  if (error) return alert(`Não foi possível salvar: ${error.message}`);
  await supabase.auth.updateUser({ data: { full_name, phone } });
  $("#customer-first-name").textContent = full_name.split(/\s+/)[0]; alert("Seus dados foram atualizados.");
});

$("#customer-add-address").addEventListener("click", () => openAddressForm());
$("#customer-cancel-address").addEventListener("click", () => { $("#customer-address-form").hidden = true; });
$("#customer-address-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!activeCustomer) return;
  const form = event.currentTarget; const values = Object.fromEntries(new FormData(form).entries());
  const payload = { customer_id: activeCustomer.id, label: values.label, recipient: values.recipient, postal_code: values.postal_code, street: values.street, number: values.number, complement: values.complement, neighborhood: values.neighborhood, city: values.city, state: values.state.toUpperCase(), is_default: form.elements.is_default.checked };
  if (payload.is_default) await supabase.from("addresses").update({ is_default: false }).eq("customer_id", activeCustomer.id);
  const query = values.id ? supabase.from("addresses").update(payload).eq("id", values.id) : supabase.from("addresses").insert(payload);
  const { error } = await query; if (error) return alert(`Não foi possível salvar o endereço: ${error.message}`);
  form.hidden = true; loadAddresses(activeCustomer.id);
});

$("#customer-favorite-form").addEventListener("submit", async (event) => {
  event.preventDefault(); if (!activeCustomer) return;
  const product_id = event.currentTarget.elements.product_id.value; if (!product_id) return;
  const { error } = await supabase.from("customer_favorites").insert({ customer_id: activeCustomer.id, product_id });
  if (error && error.code !== "23505") return alert(error.message);
  event.currentTarget.reset(); loadFavorites(activeCustomer.id);
});

$("#customer-change-password").addEventListener("click", async () => {
  const password = prompt("Digite sua nova senha (mínimo de 8 caracteres):");
  if (password === null) return; if (password.length < 8) return alert("A senha precisa ter pelo menos 8 caracteres.");
  const { error } = await supabase.auth.updateUser({ password });
  alert(error ? `Não foi possível alterar a senha: ${error.message}` : "Senha alterada com sucesso.");
});

>>>>>>> 58e3fe2 (Mercado Jesi)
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
<<<<<<< HEAD
=======
  $("#customer-welcome").hidden = false;
>>>>>>> 58e3fe2 (Mercado Jesi)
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
