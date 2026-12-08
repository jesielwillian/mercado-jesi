/* Mercado Jesi | app.js | Lógica e comportamento */
import { supabase, isSupabaseConfigured } from "./supabase.js";
import {
  localProductsList,
  cleanLocalImageUrl,
  cleanRemoteImageUrl,
} from "./product-store.js";
import { formatBrazilPhone } from "./phone-mask.js";
import { translateErrorMessage } from "./error-translations.js";
const grid = document.querySelector("#product-grid"),
  count = document.querySelector("#result-count"),
  cartCount = document.querySelector("#cart-count"),
  searchForm = document.querySelector("#search-form"),
  searchInput = document.querySelector("#search-input"),
  toast = document.querySelector("#toast"),
  productsPrev = document.querySelector("#products-prev"),
  productsNext = document.querySelector("#products-next"),
  drawer = document.querySelector("#cart-drawer"),
  backdrop = document.querySelector("#drawer-backdrop"),
  cartItems = document.querySelector("#cart-items"),
  CART_STORAGE_KEY = "mercado-jesi:cart:v1",
  PENDING_FAVORITES_KEY = "mercado-jesi:pending-favorites:v1";
let products = [],
  currentProductItems = [],
  currentProductPage = 0,
  cart = restoreCart(),
  favoriteProductIds = new Set(),
  favoritesLoaded = false,
  pendingFavoriteIds = restorePendingFavorites(),
  storeSettings = {
    delivery_fee: 0,
    free_delivery_minimum: 0,
    delivery_enabled: true,
    pickup_enabled: true,
  };
function restorePendingFavorites() {
  try {
    const raw = localStorage.getItem(PENDING_FAVORITES_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(ids) ? ids.map(String).filter(Boolean).slice(0, 200) : [],
    );
  } catch {
    return new Set();
  }
}
function persistPendingFavorites(ids) {
  try {
    localStorage.setItem(
      PENDING_FAVORITES_KEY,
      JSON.stringify([...ids].slice(0, 200)),
    );
  } catch {}
}
function restoreCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY),
      parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 100)
      .map((item) => ({
        id: String(item?.id || "").slice(0, 100),
        name: String(item?.name || "Produto").slice(0, 180),
        price: Number.isFinite(Number(item?.price))
          ? Math.max(0, Number(item.price))
          : 0,
        qty: Math.min(99, Math.max(1, Math.floor(Number(item?.qty) || 1))),
        unit: String(item?.unit || "un.").slice(0, 30),
        category_name: String(item?.category_name || "Mercado").slice(0, 100),
        image_url: "",
      }))
      .filter((item) => item.id);
  } catch (error) {
    console.warn("Não foi possível recuperar a sacola salva:", error);
    return [];
  }
}
function persistCart() {
  try {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify(
        cart.map(({ id, name, price, qty, unit, category_name }) => ({
          id,
          name,
          price,
          qty,
          unit,
          category_name,
        })),
      ),
    );
  } catch (error) {
    console.warn("Não foi possível salvar a sacola neste navegador:", error);
  }
}
document.querySelector("#year").textContent = new Date().getFullYear();
const money = (value) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value || 0),
  escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  displayUnit = (value) => (value === "pack" ? "pac" : value || "un.");
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2300);
}
function showPurchaseStatusPopup(state = "success", order_number = "") {
  document.querySelector("#purchase-status-popup")?.remove();
  const config = {
    success: {
      title: "Compra realizada com sucesso!",
      message: "Pagamento aprovado. Obrigado por comprar no Mercado Jesi!",
      icon: "fa-circle-check",
    },
    pending: {
      title: "Pagamento pendente",
      message: "Seu pedido foi recebido e o pagamento ainda aguarda confirmação.",
      icon: "fa-clock",
    },
    failure: {
      title: "Pagamento não aprovado",
      message: "Não identificamos a aprovação do pagamento. Se houve uma cobrança, aguarde a atualização ou fale com a loja.",
      icon: "fa-circle-exclamation",
    },
  }[state] || {
    title: "Pedido recebido",
    message: "Seu pedido foi registrado.",
    icon: "fa-circle-info",
  };
  const popup = document.createElement("div");
  popup.id = "purchase-status-popup";
  popup.setAttribute("role", "alertdialog");
  popup.setAttribute("aria-modal", "true");
  popup.setAttribute("aria-labelledby", "purchase-status-title");
  popup.innerHTML = `<style>
#purchase-status-popup{position:fixed;inset:0;z-index:10060;display:grid;place-items:center;padding:16px;background:rgba(8,18,13,.58);backdrop-filter:blur(5px);animation:receiptFade .18s ease}
#purchase-status-popup *{box-sizing:border-box}
#purchase-status-popup .purchase-status-card{width:min(100%,390px);padding:24px;border:1px solid #e5eee7;border-radius:18px;background:#fff;box-shadow:0 20px 65px rgba(0,0,0,.22);text-align:center;color:#183b2b;animation:receiptEnter .2s ease}
#purchase-status-popup .purchase-status-icon{width:48px;height:48px;display:grid;place-items:center;margin:0 auto 13px;border-radius:15px;background:${state === "success" ? "#eaf7ed" : state === "pending" ? "#fff5e7" : "#fff0ed"};color:${state === "success" ? "#16804b" : state === "pending" ? "#bd7a20" : "#c34b3d"};font-size:22px}
#purchase-status-popup h2{margin:0 0 8px;font-size:18px;line-height:1.3;color:#173c29}
#purchase-status-popup p{margin:0;color:#69776d;font-size:13px;line-height:1.55}
#purchase-status-popup .purchase-status-order{margin-top:8px;font-size:11px;color:#829087}
#purchase-status-popup button{width:100%;min-height:40px;margin-top:18px;border:0;border-radius:9px;background:#176b45;color:#fff;font-weight:750;cursor:pointer}
</style><section class="purchase-status-card"><div class="purchase-status-icon"><i class="fa-solid ${config.icon}" aria-hidden="true"></i></div><h2 id="purchase-status-title">${escapeHtml(config.title)}</h2><p>${escapeHtml(config.message)}</p>${order_number ? `<p class="purchase-status-order">Pedido #${escapeHtml(order_number)}</p>` : ""}<button type="button">Entendi</button></section>`;
  document.body.appendChild(popup);
  const dismiss = () => popup.remove();
  popup.querySelector("button").addEventListener("click", dismiss);
  popup.addEventListener("click", (event) => {
    if (event.target === popup) dismiss();
  });
  popup.querySelector("button").focus();
}
function showTrackingReceipt({
  order_number,
  phone,
  tracking_code,
  state = "success",
  checkout_url = "",
}) {
  document.querySelector("#order-tracking-receipt")?.remove();
  const overlay = document.createElement("div");
  overlay.id = "order-tracking-receipt";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "tracking-receipt-title");
  const heading =
      state === "failure"
        ? "Pedido registrado"
        : state === "pending"
          ? "Pedido recebido!"
          : "Compra realizada com sucesso!",
    description =
      state === "failure"
        ? "O pagamento não foi concluído. Seu pedido continua registrado. Você pode tentar novamente ou entrar em contato com a loja."
        : state === "pending"
          ? "Recebemos seu pedido! O pagamento ainda está em análise ou aguardando confirmação. Guarde seu código para acompanhar tudo."
          : "Obrigado por comprar no Mercado Jesi! Seu pagamento foi aprovado e seu pedido já está confirmado. Você pode acompanhar cada etapa da entrega pelo nosso site.",
    paymentAction = checkout_url
      ? `<a class="receipt-btn receipt-payment" href="${escapeHtml(checkout_url)}"><i class="fa-solid fa-credit-card"></i> Continuar pagamento</a>`
      : "",
    icon = state === "failure" ? "fa-circle-exclamation" : "fa-check";
  const orderNumberMarkup = order_number
    ? `<div class="receipt-order"><span>Número do pedido</span><strong>#${escapeHtml(order_number)}</strong></div>`
    : "";
  const trackingCodeMarkup = tracking_code
    ? `<div class="receipt-code"><div class="receipt-code-label"><i class="fa-solid fa-location-dot"></i> Código de rastreamento</div><strong id="receipt-tracking-code">${escapeHtml(tracking_code)}</strong><button class="receipt-copy" type="button" data-copy-tracking><i class="fa-regular fa-copy"></i><span>Copiar código</span></button></div><p class="receipt-hint"><i class="fa-solid fa-shield-halved"></i><span>Você pode copiar este código ou recuperar seus pedidos depois em Meus pedidos, confirmando o telefone usado na compra.</span></p>`
    : `<p class="receipt-hint"><i class="fa-solid fa-circle-info"></i><span>Seu pedido foi registrado. Você também pode acompanhar a compra em Meus pedidos usando o telefone informado no checkout.</span></p>`;
  overlay.innerHTML = `<style>
#order-tracking-receipt{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:14px;background:rgba(8,18,13,.65);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:receiptFade .2s ease}
#order-tracking-receipt *{box-sizing:border-box}
#order-tracking-receipt .receipt-card{position:relative;width:min(100%,420px);max-height:calc(100dvh - 28px);overflow-y:auto;padding:22px;border:1px solid #e8eee9;border-radius:22px 0 0 20px;background:#fff;box-shadow:0 18px 55px rgba(0,0,0,.19);color:#183b2b;animation:receiptEnter .22s ease}
#order-tracking-receipt .receipt-close{position:absolute;top:12px;right:12px;width:29px;height:29px;display:grid;place-items:center;border:1px solid #edf0ed;border-radius:9px;background:#f7f9f7;color:#637268;font-size:15px;cursor:pointer;transition:.2s}
#order-tracking-receipt .receipt-close:hover{background:#e9f2eb;color:#176b45}
#order-tracking-receipt .receipt-brand{display:flex;align-items:center;gap:7px;margin-bottom:17px;color:#244c36;font-size:9px;font-weight:800;letter-spacing:1.5px}
#order-tracking-receipt .receipt-brand i{color:#18834f;font-size:13px}
#order-tracking-receipt .receipt-success{width:39px;height:39px;display:grid;place-items:center;border:1px solid #d7eddd;border-radius:12px;background:#eaf7ed;color:#16804b;font-size:17px}
#order-tracking-receipt .receipt-success.warning{border-color:#f3dfc3;background:#fff5e7;color:#c27a20}
#order-tracking-receipt h2{margin:13px 0 6px;color:#173c29;font-size:18px;font-weight:800;letter-spacing:-.4px;line-height:1.25}
#order-tracking-receipt .receipt-description{margin:0;color:#69776d;font-size:12px;line-height:1.55}
#order-tracking-receipt .receipt-order{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:15px 0 9px;padding:10px 12px;border:1px solid #edf0ed;border-radius:9px;background:#fafbfa}
#order-tracking-receipt .receipt-order span{color:#7b887e;font-size:11px}
#order-tracking-receipt .receipt-order strong{color:#254b34;font-size:12px}
#order-tracking-receipt .receipt-code{padding:12px;border:1px solid #dcebe0;border-radius:11px;background:#f6faf6}
#order-tracking-receipt .receipt-code-label{display:flex;align-items:center;gap:6px;margin-bottom:7px;color:#54715d;font-size:9px;font-weight:800;letter-spacing:.7px;text-transform:uppercase}
#order-tracking-receipt .receipt-code-label i{color:#18834f}
#order-tracking-receipt .receipt-code strong{display:block;overflow-wrap:anywhere;user-select:all;color:#174c30;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:clamp(14px,4vw,17px);font-weight:800;letter-spacing:.5px;line-height:1.5}
#order-tracking-receipt .receipt-copy{width:100%;min-height:35px;display:flex;align-items:center;justify-content:center;gap:7px;margin-top:9px;border:1px solid #d8e8db;border-radius:8px;background:#fff;color:#176b45;font-size:11px;font-weight:750;cursor:pointer;transition:.2s}
#order-tracking-receipt .receipt-copy:hover{border-color:#176b45;background:#edf7ef}
#order-tracking-receipt .receipt-copy.copied{border-color:#b8e0c3;background:#e4f6e8;color:#14713d}
#order-tracking-receipt .receipt-hint{display:flex;align-items:flex-start;gap:7px;margin:11px 0 0;color:#77847a;font-size:10px;line-height:1.5}
#order-tracking-receipt .receipt-hint i{margin-top:2px;color:#4c9566}
#order-tracking-receipt .receipt-actions{display:grid;grid-template-columns:1fr;gap:7px;margin-top:14px}
#order-tracking-receipt .receipt-btn{min-height:37px;display:flex;align-items:center;justify-content:center;gap:7px;padding:9px 12px;border:1px solid transparent;border-radius:8px;font-size:11px;font-weight:750;text-align:center;text-decoration:none;cursor:pointer;transition:.2s}
#order-tracking-receipt .receipt-btn:hover{filter:brightness(.97)}
#order-tracking-receipt .receipt-primary{background:#176b45;border-color:#176b45;color:#fff}
#order-tracking-receipt .receipt-payment{border-color:#e1eae3;background:#fff;color:#28563a}
#order-tracking-receipt .receipt-shopping{border-color:#dcebe0;background:#f2f8f3;color:#176b45}
#order-tracking-receipt .receipt-shopping:hover{border-color:#176b45;background:#e6f3e9}
#order-tracking-receipt .receipt-footer{margin:12px 0 0;color:#9aa59c;font-size:9px;text-align:center;letter-spacing:.3px}
#order-tracking-receipt .receipt-card::-webkit-scrollbar{width:4px}
#order-tracking-receipt .receipt-card::-webkit-scrollbar-thumb{border-radius:10px;background:#c9d9cd}
@keyframes receiptFade{from{opacity:0}to{opacity:1}}
@keyframes receiptEnter{from{opacity:0;transform:translateY(9px) scale(.99)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:420px){#order-tracking-receipt{padding:10px}#order-tracking-receipt .receipt-card{padding:17px;max-height:calc(100dvh - 20px)}}
@media(prefers-reduced-motion:reduce){#order-tracking-receipt,#order-tracking-receipt *{animation:none!important;transition:none!important}}
</style><section class="receipt-card"><button class="receipt-close" type="button" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button><div class="receipt-brand"><i class="fa-solid fa-basket-shopping"></i> MERCADO JESI</div><div class="receipt-success ${state === "failure" ? "warning" : ""}"><i class="fa-solid ${icon}"></i></div><h2 id="tracking-receipt-title">${escapeHtml(heading)}</h2><p class="receipt-description">${escapeHtml(description)}</p>${orderNumberMarkup}${trackingCodeMarkup}<div class="receipt-actions">${paymentAction}<a class="receipt-btn receipt-primary" href="./rastreamento.html"><i class="fa-solid fa-map-location-dot"></i> Acompanhar pedido</a><button class="receipt-btn receipt-shopping" type="button" data-continue-shopping><i class="fa-solid fa-cart-plus"></i> Continuar comprando</button></div><p class="receipt-footer">MERCADO JESI · SUA COMPRA, NOSSA PRIORIDADE</p></section>`;
  document.body.appendChild(overlay);
  const close = () => {
    overlay.remove();
    showPurchaseStatusPopup(state, order_number);
  };
  overlay.querySelector(".receipt-close").addEventListener("click", close);
  overlay
    .querySelector("[data-continue-shopping]")
    .addEventListener("click", () => {
      close();
      document.querySelector("#product-grid")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  const copyButton = overlay.querySelector("[data-copy-tracking]");
  if (!copyButton) {
    overlay.querySelector(".receipt-close").focus();
    return;
  }
  copyButton.addEventListener("click", async () => {
    const label = copyButton.querySelector("span");
    try {
      await navigator.clipboard.writeText(String(tracking_code));
      label.textContent = "Código copiado!";
      copyButton.classList.add("copied");
      copyButton.querySelector("i").className = "fa-solid fa-check";
    } catch {
      const field = document.createElement("textarea");
      field.value = String(tracking_code);
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      label.textContent = copied
        ? "Código copiado!"
        : "Selecione e copie o código acima";
      if (copied) {
        copyButton.classList.add("copied");
        copyButton.querySelector("i").className = "fa-solid fa-check";
      }
    }
  });
  overlay.querySelector(".receipt-close").focus();
}
function openCart() {
  drawer.classList.add("open");
  backdrop.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}
function closeCart() {
  drawer.classList.remove("open");
  backdrop.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
}
function renderCart() {
  persistCart();
  cartCount.textContent = cart.reduce((sum, item) => sum + item.qty, 0);
  cartItems.innerHTML = cart.length
    ? cart
        .map(
          (item) =>
            `<div class="cart-line"><div class="cart-line-info"><b>${escapeHtml(item.name)}</b><small>${item.qty} × ${money(item.price)}</small></div><div class="cart-line-actions"><strong>${money(item.qty * item.price)}</strong><button type="button" class="cart-remove" data-cart-remove="${escapeHtml(item.id)}" aria-label="Remover ${escapeHtml(item.name)} da sacola">Remover</button></div></div>`,
        )
        .join("")
    : '<p class="empty-cart">Sua sacola está vazia.</p>';
  document.querySelector("#cart-subtotal").textContent = money(
    cart.reduce((sum, item) => sum + item.qty * item.price, 0),
  );
}
async function syncFavoriteButtons() {
  if (favoritesLoaded || !isSupabaseConfigured || !supabase) return;
  favoritesLoaded = true;
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData?.user) {
      favoriteProductIds = new Set(pendingFavoriteIds);
      document.querySelectorAll("[data-favorite]").forEach((button) => {
        const active = favoriteProductIds.has(String(button.dataset.favorite));
        button.classList.toggle("is-favorite", active);
        button.setAttribute("aria-pressed", String(active));
        button.setAttribute(
          "title",
          active ? "Remover dos favoritos" : "Salvar nos favoritos",
        );
        button.innerHTML = `<i class="fa-${active ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>`;
      });
      return;
    }
    const { error: linkError } = await supabase.rpc("link_my_customer_account");
    if (linkError) return;
    const { data: customer } = await supabase
      .from("customers")
      .select("id")
      .eq("profile_id", authData.user.id)
      .single();
    if (!customer) return;
    if (pendingFavoriteIds.size) {
      const pendingRows = [...pendingFavoriteIds].map((product_id) => ({
        customer_id: customer.id,
        product_id,
      }));
      const { error: pendingError } = await supabase
        .from("customer_favorites")
        .upsert(pendingRows, {
          onConflict: "customer_id,product_id",
          ignoreDuplicates: true,
        });
      if (!pendingError) {
        pendingFavoriteIds.clear();
        persistPendingFavorites(pendingFavoriteIds);
      }
    }
    const { data } = await supabase
      .from("customer_favorites")
      .select("product_id")
      .eq("customer_id", customer.id);
    favoriteProductIds = new Set(
      (data || []).map((item) => String(item.product_id)),
    );
    document.querySelectorAll("[data-favorite]").forEach((button) => {
      const active = favoriteProductIds.has(String(button.dataset.favorite));
      button.classList.toggle("is-favorite", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute(
        "title",
        active ? "Remover dos favoritos" : "Salvar nos favoritos",
      );
      button.innerHTML = `<i class="fa-${active ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>`;
    });
  } catch (error) {
    console.warn("Não foi possível sincronizar favoritos:", error);
  }
}
function renderProducts(items) {
  currentProductItems = Array.isArray(items) ? items : [];
  const pageSize = 8;
  const totalPages = Math.max(
    1,
    Math.ceil(currentProductItems.length / pageSize),
  );
  currentProductPage = Math.min(currentProductPage, totalPages - 1);
  const start = currentProductPage * pageSize;
  const visibleItems = currentProductItems.slice(start, start + pageSize);
  count.textContent = currentProductItems.length
    ? `${Math.min(8, visibleItems.length)} exibidos · ${currentProductItems.length} produto(s)`
    : "0 produto(s)";
  if (!currentProductItems.length) {
    grid.innerHTML = `<div class="product-not-found" role="status"><div class="product-not-found-icon"><i class="fa-solid fa-basket-shopping" aria-hidden="true"></i><span class="not-found-orbit"></span></div><span class="not-found-kicker">BUSCA NO MERCADO JESI</span><h3>Ops! Não encontramos esse produto.</h3><p>Não temos <strong>“${escapeHtml(searchInput.value.trim())}”</strong> no catálogo neste momento.</p><span class="not-found-hint"><i class="fa-regular fa-lightbulb" aria-hidden="true"></i> Experimente outra palavra ou confira a ortografia.</span></div>`;
    updateProductsNavigation();
    return;
  }
  grid.classList.remove("products-slide-next", "products-slide-prev");
  grid.innerHTML = visibleItems
    .map(
      (p) =>
        `<article class="product-card"><div class="product-image">${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" loading="lazy">` : '<i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>'}<button class="product-favorite-button ${favoriteProductIds.has(String(p.id)) ? "is-favorite" : ""}" type="button" data-favorite="${escapeHtml(p.id)}" aria-label="Favoritar ${escapeHtml(p.name)}" aria-pressed="${favoriteProductIds.has(String(p.id))}" title="${favoriteProductIds.has(String(p.id)) ? "Remover dos favoritos" : "Salvar nos favoritos"}"><i class="fa-${favoriteProductIds.has(String(p.id)) ? "solid" : "regular"} fa-heart" aria-hidden="true"></i></button></div><div class="product-info"><span class="product-category">${escapeHtml(p.category_name || "Mercado")}</span><h3>${escapeHtml(p.name)}</h3><div class="product-bottom"><span class="price">${money(p.price)} <small class="unit">/${escapeHtml(displayUnit(p.unit))}</small></span><button class="add-button" data-add="${escapeHtml(p.id)}" ${p.available === false ? "disabled" : ""}>Adicionar <span class="add-button-plus" aria-hidden="true">+</span></button></div></div></article>`,
    )
    .join("");
  updateProductsNavigation();
  syncFavoriteButtons();
}
function updateProductsNavigation() {
  const totalPages = Math.max(1, Math.ceil(currentProductItems.length / 8));
  const hasNavigation = currentProductItems.length > 8;
  productsPrev.disabled = !hasNavigation || currentProductPage <= 0;
  productsNext.disabled =
    !hasNavigation || currentProductPage >= totalPages - 1;
  productsPrev.hidden = !hasNavigation;
  productsNext.hidden = !hasNavigation;
}
function moveProducts(direction) {
  const totalPages = Math.max(1, Math.ceil(currentProductItems.length / 8));
  const nextPage = Math.max(
    0,
    Math.min(totalPages - 1, currentProductPage + direction),
  );
  if (nextPage === currentProductPage) return;
  currentProductPage = nextPage;
  grid.classList.remove("products-slide-next", "products-slide-prev");
  grid.classList.add(
    direction > 0 ? "products-slide-next" : "products-slide-prev",
  );
  renderProducts(currentProductItems);
  requestAnimationFrame(() => {
    grid.classList.add(
      direction > 0 ? "products-slide-next" : "products-slide-prev",
    );
  });
}
async function loadProducts() {
  if (!isSupabaseConfigured) {
    try {
      const local = await localProductsList();
      products = await Promise.all(
        local
          .filter((product) => product.active !== false)
          .map(async (product) => ({
            ...product,
            image_url: await cleanLocalImageUrl(product),
            available: Number(product.stock || 0) > 0,
            category_name: product.category_name || "Mercado",
          })),
      );
      renderProducts(products);
      if (!products.length) {
        grid.innerHTML =
          '<div class="loading">Os produtos cadastrados no painel aparecerão aqui. Acesse o painel administrativo para adicionar o primeiro produto.</div>';
        count.textContent = "Catálogo vazio";
      }
    } catch (error) {
      console.error(error);
      grid.innerHTML =
        '<div class="loading">Não foi possível acessar o catálogo local deste navegador.</div>';
    }
    return;
  }
  const { data, error } = await supabase
    .from("storefront_products")
    .select("id,name,price,unit,image_path,category_name,available")
    .order("name");
  if (error) {
    grid.innerHTML =
      '<div class="loading">Falha ao carregar catálogo. Verifique a migration e as políticas RLS.</div>';
    count.textContent = "Erro ao carregar";
    console.error(error);
    return;
  }
  products = await Promise.all(
    (data || []).map(async (product) => {
      const sourceUrl = product.image_path
        ? supabase.storage
            .from("product-images")
            .getPublicUrl(product.image_path).data.publicUrl + "?v=2"
        : "";
      return { ...product, image_url: await cleanRemoteImageUrl(sourceUrl) };
    }),
  );
  renderProducts(products);
}
grid.addEventListener("click", async (event) => {
  const favoriteButton = event.target.closest("[data-favorite]");
  if (favoriteButton) {
    if (!isSupabaseConfigured || !supabase) {
      notify("Favoritos indisponíveis no momento.");
      return;
    }
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      const productId = String(favoriteButton.dataset.favorite);
      if (pendingFavoriteIds.has(productId)) {
        pendingFavoriteIds.delete(productId);
        notify("Produto removido dos favoritos.");
      } else {
        pendingFavoriteIds.add(productId);
        notify("Produto adicionado aos favoritos.");
      }
      persistPendingFavorites(pendingFavoriteIds);
      const active = pendingFavoriteIds.has(productId);
      favoriteButton.classList.toggle("is-favorite", active);
      favoriteButton.setAttribute("aria-pressed", String(active));
      favoriteButton.setAttribute(
        "title",
        active ? "Remover dos favoritos" : "Salvar nos favoritos",
      );
      favoriteButton.innerHTML = `<i class="fa-${active ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>`;
      return;
    }
    favoriteButton.disabled = true;
    try {
      const { error: linkError } = await supabase.rpc(
        "link_my_customer_account",
      );
      if (linkError) throw linkError;
      const { data: customer, error: customerError } = await supabase
        .from("customers")
        .select("id")
        .eq("profile_id", authData.user.id)
        .single();
      if (customerError) throw customerError;
      const productId = String(favoriteButton.dataset.favorite);
      if (favoriteProductIds.has(productId)) {
        const { error } = await supabase
          .from("customer_favorites")
          .delete()
          .eq("customer_id", customer.id)
          .eq("product_id", productId);
        if (error) throw error;
        favoriteProductIds.delete(productId);
        notify("Produto removido dos favoritos.");
      } else {
        const { error } = await supabase.from("customer_favorites").insert({
          customer_id: customer.id,
          product_id: productId,
        });
        if (error && error.code !== "23505") throw error;
        favoriteProductIds.add(productId);
        notify(
          error
            ? "Este produto já está nos seus favoritos."
            : "Produto salvo nos favoritos.",
        );
      }
      const active = favoriteProductIds.has(productId);
      favoriteButton.classList.toggle("is-favorite", active);
      favoriteButton.setAttribute("aria-pressed", String(active));
      favoriteButton.setAttribute(
        "title",
        active ? "Remover dos favoritos" : "Salvar nos favoritos",
      );
      favoriteButton.innerHTML = `<i class="fa-${active ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>`;
    } catch (error) {
      notify(error.message || "Não foi possível atualizar o favorito.");
    } finally {
      favoriteButton.disabled = false;
    }
    return;
  }
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const p = products.find((item) => item.id === button.dataset.add);
  if (!p) return;
  const existing = cart.find((item) => item.id === p.id);
  if (existing) {
    if (existing.qty >= 99) {
      notify("Limite de 99 unidades por produto atingido.");
      return;
    }
    existing.qty++;
  } else cart.push({ ...p, qty: 1 });
  renderCart();
  notify(`${p.name} adicionado à sacola.`);
});
function filterProductsBySearch() {
  currentProductPage = 0;
  const q = searchInput.value.trim().toLocaleLowerCase("pt-BR");
  if (!q) {
    renderProducts(products);
    return;
  }
  renderProducts(
    products.filter((p) =>
      `${p.name} ${p.category_name || ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(q),
    ),
  );
}
searchInput.addEventListener("input", filterProductsBySearch);
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  filterProductsBySearch();
});
productsPrev.addEventListener("click", () => moveProducts(-1));
productsNext.addEventListener("click", () => moveProducts(1));
function normalizeCategoryName(value) {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  // Mantém compatibilidade com produtos antigos cadastrados como "Pet",
  // "PetShop" ou com variações de espaços e capitalização.
  if (["pet", "pet shop", "petshop"].includes(normalized)) {
    return "pet shop";
  }
  return normalized;
}
document.querySelector("#category-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  currentProductPage = 0;
  document
    .querySelectorAll(".category-card")
    .forEach((el) => el.classList.toggle("active", el === button));
  const selectedCategory = normalizeCategoryName(button.dataset.category);
  renderProducts(
    products.filter(
      (product) =>
        normalizeCategoryName(product.category_name) === selectedCategory,
    ),
  );
  document
    .querySelector("#produtos")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
});
cartItems.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-cart-remove]");
  if (!removeButton) return;
  cart = cart.filter(
    (item) => String(item.id) !== removeButton.dataset.cartRemove,
  );
  renderCart();
});
document.querySelector("#cart-button").addEventListener("click", openCart);
document.querySelector("#cart-close").addEventListener("click", closeCart);
backdrop.addEventListener("click", closeCart);
document
  .querySelector("#checkout-button")
  .addEventListener("click", async () => {
    await loadStoreSettings();
    openCheckout();
  });
async function loadStoreSettings() {
  if (!supabase) return;
  const { data } = await supabase
    .from("store_settings")
    .select(
      "delivery_fee,free_delivery_minimum,delivery_enabled,pickup_enabled",
    )
    .eq("id", true)
    .maybeSingle();
  if (data) storeSettings = { ...storeSettings, ...data };
}
function openCheckout() {
  if (!cart.length) {
    notify("Adicione produtos à sacola antes de continuar.");
    return;
  }
  const root = document.createElement("div");
  root.className = "checkout-overlay";
  root.id = "checkout-overlay";
  const deliveryOptions = [
    storeSettings.delivery_enabled
      ? '<option value="delivery">Receber em casa</option>'
      : "",
    storeSettings.pickup_enabled
      ? '<option value="pickup">Retirar na loja</option>'
      : "",
  ].join("");
  root.innerHTML = `<section class="checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title"><div class="checkout-head"><div><span class="eyebrow">MERCADO JESI</span><h2 id="checkout-title">Finalizar pedido</h2></div><button type="button" class="checkout-close" aria-label="Fechar">×</button></div><form id="store-checkout-form" class="checkout-form"><div class="checkout-section"><h3>Seus dados</h3><div class="checkout-fields"><label>Nome completo<input name="name" autocomplete="name" maxlength="120" required></label><label>Telefone<input name="phone" type="tel" autocomplete="tel" placeholder="(11) 99999-9999" required></label><label class="checkout-wide">E-mail para receber o rastreamento (opcional)<input name="email" type="email" autocomplete="email" maxlength="254" placeholder="voce@email.com"></label></div></div><div class="checkout-section"><h3>Como deseja receber?</h3><label class="checkout-wide">Recebimento<select name="fulfillment" id="checkout-fulfillment" required>${deliveryOptions}</select></label><div id="checkout-address" class="checkout-fields"><label>CEP<input name="postal_code" inputmode="numeric" maxlength="9" placeholder="00000-000"></label><label>Rua / Avenida<input name="street" autocomplete="street-address" maxlength="160" required></label><label>Número<input name="number" maxlength="20" required></label><label>Complemento<input name="complement" maxlength="100"></label><label>Bairro<input name="neighborhood" maxlength="100" required></label><label>Cidade<input name="city" maxlength="100" required></label><label>Estado (UF)<input name="state" maxlength="2" placeholder="SP"></label></div><p class="checkout-shipping" id="checkout-shipping-note"></p></div><div class="checkout-section"><h3>Cupom de desconto</h3><label class="checkout-wide">Código do cupom<input name="coupon_code" maxlength="40" autocomplete="off" placeholder="Ex.: BEMVINDO"></label></div><div class="checkout-section"><h3>Forma de pagamento</h3><div class="checkout-payment"><label><input type="radio" name="payment_method" value="pix" checked> Pix pelo Mercado Pago</label><label><input type="radio" name="payment_method" value="card"> Cartão de crédito pelo Mercado Pago</label><label><input type="radio" name="payment_method" value="onsite_card"> Cartão presencial (entrega ou retirada)</label></div></div><label class="checkout-wide">Observações (opcional)<textarea name="notes" rows="2" maxlength="1000" placeholder="Referência, preferência ou instrução para a entrega"></textarea></label><div class="checkout-total"><span>Total estimado</span><strong id="checkout-total"></strong></div><p class="checkout-error" id="checkout-error" role="alert"></p><button class="primary-button checkout-submit" type="submit">Confirmar pedido</button><small class="checkout-privacy"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>O preço e a disponibilidade serão confirmados pelo sistema antes de registrar o pedido.</span></small></form></section>`;
  document.body.appendChild(root);
  const form = root.querySelector("#store-checkout-form"),
    fulfillment = form.elements.fulfillment,
    subtotal = cart.reduce(
      (sum, item) => sum + item.qty * Number(item.price),
      0,
    ),
    address = root.querySelector("#checkout-address"),
    shippingNote = root.querySelector("#checkout-shipping-note"),
    totalEl = root.querySelector("#checkout-total");
  function updateFulfillment() {
    const delivery = fulfillment.value === "delivery";
    address.hidden = !delivery;
    address
      .querySelectorAll("input")
      .forEach(
        (input) =>
          (input.required =
            delivery &&
            ["street", "number", "neighborhood", "city"].includes(input.name)),
      );
    const fee =
      delivery &&
      !(
        storeSettings.free_delivery_minimum > 0 &&
        subtotal >= Number(storeSettings.free_delivery_minimum)
      )
        ? Number(storeSettings.delivery_fee || 0)
        : 0;
    totalEl.textContent = money(subtotal + fee);
    shippingNote.textContent = delivery
      ? fee
        ? `Taxa de entrega estimada: ${money(fee)}. O valor será confirmado no pedido.`
        : "Entrega grátis para este valor de compra."
      : "Retirada na loja sem taxa de entrega.";
  }
  fulfillment.addEventListener("change", updateFulfillment);
  updateFulfillment();
  form.elements.phone.addEventListener(
    "input",
    (event) => (event.target.value = formatBrazilPhone(event.target.value)),
  );
  const cepInput = form.elements.postal_code;
  cepInput?.addEventListener("blur", async () => {
    const cep = String(cepInput.value || "").replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Falha ao consultar CEP");
      const addressData = await response.json();
      if (addressData.erro) {
        notify("CEP não encontrado.");
        return;
      }
      for (const [field, value] of [
        ["street", addressData.logradouro],
        ["neighborhood", addressData.bairro],
        ["city", addressData.localidade],
        ["state", addressData.uf],
      ])
        if (value && !form.elements[field].value)
          form.elements[field].value = value;
      form.elements.number?.focus();
    } catch (error) {
      console.warn("Consulta de CEP indisponível:", error);
    }
  });
  root
    .querySelector(".checkout-close")
    .addEventListener("click", () => root.remove());
  root.addEventListener("click", (event) => {
    if (event.target === root) root.remove();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!supabase) {
      root.querySelector("#checkout-error").textContent =
        "A loja precisa estar conectada ao Supabase para receber pedidos online.";
      return;
    }
    const button = form.querySelector(".checkout-submit"),
      errorEl = root.querySelector("#checkout-error");
    button.disabled = true;
    button.textContent = "Registrando pedido...";
    errorEl.textContent = "";
    const values = Object.fromEntries(new FormData(form).entries()),
      customer = {
        name: String(values.name || "").trim(),
        phone: String(values.phone || "").trim(),
        email: String(values.email || "").trim() || null,
      },
      orderNotes = String(values.notes || "")
        .trim()
        .slice(0, 1000);
    if (values.fulfillment === "delivery")
      customer.address = {
        postal_code: String(values.postal_code || "").replace(/\D/g, ""),
        street: values.street,
        number: values.number,
        complement: values.complement,
        neighborhood: values.neighborhood,
        city: values.city,
        state: values.state,
      };
    try {
      const { data, error } = await supabase.functions.invoke(
        "create-checkout",
        {
          body: {
            customer,
            items: cart.map((item) => ({
              product_id: item.id,
              quantity: item.qty,
            })),
            fulfillment: values.fulfillment,
            payment_method: values.payment_method,
            coupon_code: String(values.coupon_code || "")
              .trim()
              .toUpperCase(),
            notes: orderNotes,
          },
        },
      );
      if (error) {
        let message = data?.error || error.message || "Falha ao enviar pedido.";
        try {
          const response = await error.context?.json();
          message = response?.error || message;
        } catch {}
        throw new Error(message);
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.tracking_code || !data?.order_number) {
        console.error("Resposta inválida do create-checkout:", data);
        throw new Error(
          "O pedido foi registrado, mas o código de rastreamento não foi retornado. Informe o problema ao mercado.",
        );
      }
      const trackingInfo = {
        order_number: data.order_number,
        phone: customer.phone,
        tracking_code: data.tracking_code,
        checkout_url: data.checkout_url || "",
      };
      trackingInfo.created_at = new Date().toISOString();
      try {
        localStorage.setItem(
          "mercado_jesi_tracking",
          JSON.stringify(trackingInfo),
        );
        // Mantém o pedido atual separado do histórico que o cliente pode limpar.
        localStorage.setItem(
          "mercado_jesi_active_tracking_code",
          trackingInfo.tracking_code,
        );
        const savedTrackingOrders = JSON.parse(
          localStorage.getItem("mercado_jesi_tracking_orders") || "[]",
        );
        const trackingOrders = Array.isArray(savedTrackingOrders)
          ? savedTrackingOrders
          : [];
        localStorage.setItem(
          "mercado_jesi_tracking_orders",
          JSON.stringify(
            [
              trackingInfo,
              ...trackingOrders.filter(
                (savedOrder) =>
                  savedOrder?.tracking_code !== trackingInfo.tracking_code,
              ),
            ].slice(0, 10),
          ),
        );
      } catch (storageError) {
        console.warn(
          "Não foi possível salvar o código neste dispositivo:",
          storageError,
        );
      }
      closeCart();
      root.remove();
      if (data.checkout_url) {
        // A modal de pedido/rastreamento só será exibida no retorno do Mercado Pago.
        // A confirmação do pagamento é tratada pelo webhook; o retorno do gateway
        // define apenas a mensagem inicial exibida ao cliente.
        window.location.assign(data.checkout_url);
        return;
      }
      cart = [];
      renderCart();
      showTrackingReceipt({ ...trackingInfo, state: "success" });
    } catch (err) {
      errorEl.textContent = translateErrorMessage(
        err.message,
        "Não foi possível registrar o pedido.",
      );
      button.disabled = false;
      button.textContent = "Tentar novamente";
    }
  });
}
function showCheckoutReturn() {
  const params = new URLSearchParams(location.search);
  const rawState = String(
    params.get("checkout") ||
      params.get("collection_status") ||
      params.get("payment_status") ||
      params.get("status") ||
      "",
  ).toLowerCase();

  const stateMap = {
    success: "success",
    approved: "success",
    accredited: "success",
    authorized: "success",
    pending: "pending",
    in_process: "pending",
    in_mediation: "pending",
    failure: "failure",
    rejected: "failure",
    cancelled: "failure",
    canceled: "failure",
  };

  // O Mercado Pago pode retornar parâmetros diferentes conforme o meio de pagamento.
  // Se houver identificador de pagamento, mas nenhum status explícito, nunca presumimos
  // aprovação: mostramos uma confirmação de recebimento/consulta pendente.
  const hasGatewayReturn = [
    "payment_id",
    "collection_id",
    "merchant_order_id",
    "external_reference",
    "preference_id",
  ].some((key) => params.has(key));

  const state = stateMap[rawState] || (hasGatewayReturn ? "pending" : null);
  if (!state) return;

  if (state === "success") {
    cart = [];
    renderCart();
  }

  let tracking = null;
  try {
    tracking = JSON.parse(
      localStorage.getItem("mercado_jesi_tracking") || "null",
    );
  } catch {}

  const requestedOrder =
    params.get("order") ||
    params.get("order_number") ||
    params.get("external_reference") ||
    "";
  let matchingTracking = tracking;

  if (
    requestedOrder &&
    tracking &&
    String(tracking.order_number) !== String(requestedOrder)
  ) {
    matchingTracking = null;
  }

  if (!matchingTracking) {
    try {
      const savedOrders = JSON.parse(
        localStorage.getItem("mercado_jesi_tracking_orders") || "[]",
      );
      if (Array.isArray(savedOrders)) {
        matchingTracking = requestedOrder
          ? savedOrders.find(
              (item) =>
                String(item?.order_number) === String(requestedOrder) ||
                String(item?.order_id) === String(requestedOrder),
            ) || null
          : null;
      }
    } catch {}
  }

  const number =
    matchingTracking?.order_number ||
    (requestedOrder && /^\d+$/.test(requestedOrder) ? requestedOrder : "");

  // Sempre mostra a confirmação em modal, mesmo se o navegador não tiver
  // preservado o localStorage ou se o gateway não devolver o número do pedido.
  showTrackingReceipt({
    ...(matchingTracking || {}),
    order_number: number,
    tracking_code: matchingTracking?.tracking_code || "",
    state,
    checkout_url:
      state === "success" ? "" : matchingTracking?.checkout_url || "",
  });

  // Limpa os parâmetros somente depois de abrir a confirmação.
  history.replaceState({}, document.title, location.pathname + location.hash);
}

loadStoreSettings();
loadProducts();
renderCart();
showCheckoutReturn();
(() => {
  const button = document.getElementById("back-to-top");
  if (!button) return;
  const updateVisibility = () =>
    button.classList.toggle("is-visible", window.scrollY > 320);
  button.addEventListener("click", () =>
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    }),
  );
  window.addEventListener("scroll", updateVisibility, { passive: true });
  updateVisibility();
})();
