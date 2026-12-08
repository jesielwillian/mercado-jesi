/* Mercado Jesi | orders-admin.js | Lógica e comportamento */
import { translateErrorMessage } from "./error-translations.js";
import { supabase } from "./supabase.js";
let orders = [],
  content,
  notify;
const selectedOrderIds = new Set(),
  routeCache = new Map(),
  geocodeCache = new Map(),
  STORE_ADDRESS =
    "Rua Augusto Gozzi, 750, Centro, Cândido Mota, SP, 19880-000, Brasil",
  KNOWN_ROUTE_COORDINATES = {
    store: "-50.39234372582268,-22.750718532309993",
    nagibeElias155: "-50.38585042582289,-22.739945331927174",
  },
  statuses = {
    pending: "Pendente",
    confirmed: "Confirmado",
    preparing: "Em preparação",
    ready: "Pronto",
    out_for_delivery: "Saiu para entrega",
    completed: "Concluído",
    cancelled: "Cancelado",
  },
  money = (v) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(Number(v || 0)),
  formatPhone = (value = "") => {
    let digits = String(value).replace(/\D/g, "");
    if (
      (digits.length === 12 || digits.length === 13) &&
      digits.startsWith("55")
    )
      digits = digits.slice(2);
    digits = digits.slice(0, 11);
    if (!digits) return "Não informado";
    if (digits.length <= 2) return `(${digits}`;
    const ddd = digits.slice(0, 2),
      number = digits.slice(2);
    if (number.length <= 4) return `(${ddd}) ${number}`;
    if (number.length <= 8)
      return `(${ddd}) ${number.slice(0, 4)}-${number.slice(4)}`;
    return `(${ddd}) ${number.slice(0, 5)}-${number.slice(5)}`;
  },
  escapeHTML = (v = "") =>
    String(v).replace(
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
  formatDate = (v) =>
    v
      ? new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(v))
      : "—";
function normalizePostalCode(value = "") {
  const digits = String(value).replace(/\D/g, "").slice(0, 8);
  return digits.length === 8
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : String(value || "").trim();
}
function normalizeAddressParts(address) {
  if (typeof address === "string") {
    const raw = address.trim();
    const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
    const streetIndex = parts.findIndex((part) =>
      /^(rua|r\.?|avenida|av\.?|travessa|tv\.?|alameda|rodovia|estrada|praça|praca)\s+/i.test(part)
    );
    const streetPart = streetIndex >= 0 ? parts[streetIndex] : (parts[0] || raw);
    const numberPart = streetIndex >= 0 && /^\d+[a-zA-Z]?$/.test(parts[streetIndex + 1] || "")
      ? parts[streetIndex + 1] : "";
    const postalMatch = raw.match(/\b\d{5}-?\d{3}\b/);
    const neighborhood = parts.find((part) =>
      /parque|jardim|vila|centro|bairro|residencial/i.test(part) &&
      !/c[aâ]ndido\s+mota/i.test(part)
    ) || "";
    const complement = parts.find((part) =>
      /casa|fundos|apartamento|apto|bloco|sala/i.test(part)
    ) || "";
    return {
      streetLine: [streetPart, numberPart].filter(Boolean).join(", "),
      complement,
      city: "Cândido Mota",
      state: "São Paulo",
      postalCode: normalizePostalCode(postalMatch?.[0] || ""),
      neighborhood,
      country: "Brasil",
    };
  }
  const a = address || {};
  return {
    streetLine: [a.street || a.street_name, a.number].filter(Boolean).join(", "),
    complement: a.complement || a.address_complement || "",
    city: a.city || "Cândido Mota",
    state: a.state || "São Paulo",
    postalCode: normalizePostalCode(a.postal_code || a.postalCode || a.zip_code || a.cep || ""),
    neighborhood: a.neighborhood || a.district || a.suburb || "",
    country: "Brasil",
  };
}
function buildFullAddress(address = {}) {
  const a = normalizeAddressParts(address);
  return [
    a.streetLine,
    a.complement,
    a.neighborhood,
    a.city,
    a.state,
    a.postalCode,
    a.country,
  ]
    .filter(Boolean)
    .join(", ");
}
function normalizeAddressText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function normalizeStreetName(value = "") {
  return normalizeAddressText(value).replace(
    /^(rua|r|avenida|av|travessa|tv|alameda|rodovia|estrada|praca)\s+/,
    "",
  );
}
function addressCandidateMatches(candidate, address) {
  const expected = normalizeAddressParts(address);
  const city = normalizeAddressText(expected.city);
  const street = normalizeStreetName(expected.streetLine.replace(/,\s*\d+[a-zA-Z]?\s*$/, ""));
  const fields = candidate?.address || candidate?.properties || candidate || {};
  const displayName = normalizeAddressText(
    [candidate?.display_name, candidate?.name, fields?.name, fields?.street].filter(Boolean).join(" ")
  );
  const values = (...items) => items.filter(Boolean).map(normalizeAddressText);
  const cityValues = values(
    fields.city, fields.town, fields.village, fields.municipality,
    fields.county, fields.city_district, fields.district, fields.state_district,
    fields.locality
  );
  const cityMatches = cityValues.some((value) =>
    value === city || value.includes(city) || city.includes(value)
  ) || displayName.includes(city);
  if (!cityMatches) return false;

  const roadValues = values(
    fields.road, fields.street, fields.pedestrian, fields.residential,
    fields.name, fields.street_name
  ).map(normalizeStreetName);
  const roadMatches = Boolean(street && roadValues.some((value) =>
    value && (value === street || value.includes(street) || street.includes(value))
  ));
  const displayStreetMatches = Boolean(street && displayName.includes(street));
  if (street && !roadMatches && !displayStreetMatches) return false;

  const expectedState = normalizeAddressText(expected.state);
  const candidateState = normalizeAddressText(fields.state || "");
  if (candidateState && expectedState && !candidateState.includes(expectedState) &&
      !expectedState.includes(candidateState) && candidateState !== "sp") return false;
  // Bairro e CEP não são critérios eliminatórios: os provedores frequentemente
  // retornam nomes de bairros/CEPs diferentes para a mesma rua.
  return true;
}

function buildGeocodeQueries(address) {
  const a = normalizeAddressParts(address);
  const cityState = [a.city, a.state, a.country].filter(Boolean).join(", ");
  const streetWithoutNumber = a.streetLine.replace(/,\s*\d+[a-zA-Z]?\s*$/, "");
  return [
    [a.streetLine, cityState].filter(Boolean).join(", "),
    buildFullAddress(address),
    [streetWithoutNumber, cityState].filter(Boolean).join(", "),
  ].filter((value, index, list) => value && list.indexOf(value) === index);
}
async function geocodeAddress(address) {
  const queries = buildGeocodeQueries(address);
  if (!queries.length) return null;
  const key = queries.join("|").toLocaleLowerCase("pt-BR");
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  const storageKey = `mercado-jesi:orders-geocode:${key}`;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && Date.now() - saved.savedAt < 30 * 24 * 60 * 60 * 1000 && saved.coordinates) {
      geocodeCache.set(key, Promise.resolve(saved.coordinates));
      return saved.coordinates;
    }
  } catch {}

  const request = (async () => {
    for (const query of queries) {
      try {
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.search = new URLSearchParams({
          format: "jsonv2",
          limit: "5",
          countrycodes: "br",
          addressdetails: "1",
          q: query,
        }).toString();
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) {
          console.warn(`Nominatim HTTP ${response.status} para:`, query);
          continue;
        }
        const results = await response.json();
        const point = results?.find((item) =>
          addressCandidateMatches(item, address)
        );
        if (point && Number.isFinite(Number(point.lon)) && Number.isFinite(Number(point.lat))) {
          console.info("Endereço localizado pelo Nominatim:", query);
          return `${point.lon},${point.lat}`;
        }
      } catch (error) {
        console.warn("Nominatim indisponível:", error);
      }
    }
    console.warn("Geocodificação sem resultado válido.", {
      consultas: queries,
      endereco: buildFullAddress(address),
    });
    return null;
  })();

  geocodeCache.set(key, request);
  try {
    const result = await request;
    if (!result) geocodeCache.delete(key);
    else {
      try { localStorage.setItem(`mercado-jesi:orders-geocode:${key}`, JSON.stringify({ savedAt: Date.now(), coordinates: result })); } catch {}
    }
    return result;
  } catch (error) {
    geocodeCache.delete(key);
    throw error;
  }
}

function getKnownAddressCoordinates(address) {
  const raw = typeof address === "string"
    ? address
    : buildFullAddress(address || {});
  const normalized = normalizeAddressText(raw);
  const hasKnownStreet = /\bnagib(?:e)?\s+elias\b/.test(normalized);
  const hasKnownNumber = /(?:^|\s)155(?:\s|$)/.test(normalized);

  // Coordenada do ponto de entrega confirmado pelo usuário no Google Maps.
  if (hasKnownStreet && hasKnownNumber) {
    return KNOWN_ROUTE_COORDINATES.nagibeElias155;
  }
  return null;
}

async function resolveAddressCoordinates(address) {
  return getKnownAddressCoordinates(address) || await geocodeAddress(address);
}

async function calculateRouteDistance(from, to) {
  if (!from || !to) return null;
  const key = `${from}|${to}`;
  if (routeCache.has(key)) return routeCache.get(key);
  const persistedRouteKey = `mercado-jesi:orders-route:${key}`;
  try {
    const saved = JSON.parse(localStorage.getItem(persistedRouteKey) || "null");
    if (saved && Date.now() - saved.savedAt < 5 * 60 * 1000 && Number.isFinite(saved.meters)) {
      routeCache.set(key, Promise.resolve(saved.meters));
      return saved.meters;
    }
  } catch {}
  const request = (async () => {
    try {
      const [start, end] = await Promise.all([
        Promise.resolve(KNOWN_ROUTE_COORDINATES.store),
        resolveAddressCoordinates(to),
      ]);
      if (!start || !end) {
        console.warn("Rota não calculada: coordenadas ausentes.", {
          lojaEncontrada: Boolean(start),
          clienteEncontrado: Boolean(end),
        });
        return null;
      }
      console.info("Coordenadas usadas na rota:", { origem: start, destino: end });
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=false`,
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error(`Roteamento: HTTP ${response.status}`);
      const result = await response.json();
      const meters = result.code === "Ok" ? result.routes?.[0]?.distance : null;
      if (!Number.isFinite(meters)) {
        console.warn("OSRM não encontrou uma rota:", result.code || result);
        return null;
      }
      return meters;
    } catch (error) {
      console.warn("Erro ao calcular distância da rota:", error);
      return null;
    }
  })();
  routeCache.set(key, request);
  const result = await request;
  if (result == null) routeCache.delete(key);
  else {
    try {
      localStorage.setItem(`mercado-jesi:orders-route:${key}`, JSON.stringify({ savedAt: Date.now(), meters: result }));
    } catch {}
  }
  return result;
}
function formatRouteDistance(meters) {
  return meters == null
    ? "Não foi possível localizar os endereços ou calcular a rota"
    : meters < 1000
      ? `${Math.round(meters)} m`
      : `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}
async function showOrderRouteDistance(order) {
  const element = content.querySelector("#order-route-distance");
  if (!element) return;
  if (order.fulfillment !== "delivery" || !order.delivery_address) {
    element.textContent = "Distância indisponível";
    return;
  }
  element.textContent = "Localizando endereços e calculando rota...";
  const meters = await calculateRouteDistance(
    STORE_ADDRESS,
    order.delivery_address,
  );
  if (!element.isConnected) return;
  element.textContent = formatRouteDistance(meters);
}
function hasTrackingProtection(o) {
  return (
    Boolean(o.tracking_code) ||
    ["pending", "confirmed", "preparing", "ready", "out_for_delivery"].includes(
      o.status,
    )
  );
}
function hasFinancialHistory(o) {
  const p = o.payments || [];
  return (
    (o.cash_transactions || []).length > 0 ||
    p.some((x) => x.paid_at || ["paid", "refunded"].includes(x.status))
  );
}
function addStyles() {
  if (document.querySelector("#orders-admin-styles")) return;
  const s = document.createElement("style");
  s.id = "orders-admin-styles";
  s.textContent = `.orders-admin{display:grid;gap:22px}.orders-heading{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.orders-heading h2{margin:0 0 6px;font-size:1.35rem}.orders-heading p{margin:0;color:var(--muted,#778078)}.orders-summary{display:flex;gap:12px;flex-wrap:wrap}.orders-stat{flex:1;min-width:150px;padding:17px;background:var(--panel,#fff);border:1px solid var(--border,#e8ece8);border-radius:12px}.orders-stat span{display:block;color:var(--muted,#778078);font-size:.82rem;margin-bottom:7px}.orders-stat strong{font-size:1.35rem}.orders-panel{padding:20px;background:var(--panel,#fff);border:1px solid var(--border,#e8ece8);border-radius:14px}.orders-toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px}.orders-toolbar input,.orders-toolbar select{min-width:0;padding:11px 13px;border:1px solid var(--border,#dfe5df);border-radius:9px;background:var(--input-bg,#fff);color:inherit;font:inherit}.orders-toolbar input{flex:1;min-width:220px}.orders-btn{border:0;border-radius:9px;padding:10px 15px;font:inherit;font-weight:700;cursor:pointer}.orders-btn-primary{background:#176b43;color:white}.orders-table-wrap{overflow-x:auto}.orders-table{width:100%;min-width:760px;border-collapse:collapse}.orders-table th,.orders-table td{padding:13px 11px;text-align:left;border-bottom:1px solid var(--border,#edf0ed);font-size:.86rem}.orders-table th{color:var(--muted,#778078);font-size:.73rem;letter-spacing:.04em}.orders-table td strong{display:block}.orders-muted{display:block;margin-top:4px;color:var(--muted,#778078);font-size:.78rem}.orders-status{display:inline-flex;padding:5px 9px;border-radius:20px;font-size:.74rem;font-weight:700;white-space:nowrap}.orders-status.pending{background:#fff3d6;color:#946200}.orders-status.confirmed{background:#e7efff;color:#2455a5}.orders-status.preparing{background:#f1eaff;color:#6941a5}.orders-status.ready{background:#e1f5ed;color:#176b43}.orders-status.out_for_delivery{background:#e4f4fa;color:#17617c}.orders-status.completed{background:#e7f5ec;color:#176b43}.orders-status.cancelled{background:#fff0f0;color:#b42318}.orders-actions{display:flex;align-items:center;gap:8px;white-space:nowrap}.orders-actions button{border:0;background:transparent;color:#176b43;font:inherit;font-weight:700;cursor:pointer}.orders-actions .orders-delete-btn,.orders-actions .orders-archive-btn,.orders-actions .orders-restore-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;padding:7px 11px;border-radius:8px;font-size:.78rem;font-weight:800;transition:background .18s ease,border-color .18s ease,transform .18s ease}.orders-actions .orders-delete-btn{border:1px solid #f2caca;background:#fff5f5;color:#b42318}.orders-actions .orders-delete-btn:hover{background:#feecec;border-color:#e9aaaa;transform:translateY(-1px)}.orders-actions .orders-archive-btn{border:1px solid #d8e4f4;background:#f3f7fd;color:#2455a5}.orders-actions .orders-archive-btn:hover{background:#e8f0fc;border-color:#b9cceb;transform:translateY(-1px)}.orders-actions .orders-restore-btn{border:1px solid #cce8d7;background:#effaf3;color:#176b43}.orders-actions .orders-restore-btn:hover{background:#e1f5e9;border-color:#a8d9bb;transform:translateY(-1px)}.orders-actions button:disabled{opacity:.55;cursor:wait;transform:none}.orders-financial-lock{display:inline-flex;align-items:center;gap:5px;padding:7px 9px;border-radius:8px;background:#f4f5f6;color:#697586;font-size:.74rem;font-weight:800}.orders-empty{padding:30px 12px!important;text-align:center!important;color:var(--muted,#778078)}.orders-count{color:var(--muted,#778078);font-size:.84rem;margin-bottom:12px}.orders-bulk-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}.orders-bulk-info{color:var(--muted,#778078);font-size:.84rem}.orders-bulk-buttons{display:flex;gap:9px;flex-wrap:wrap}.orders-bulk-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 14px;border:1px solid;border-radius:9px;font:inherit;font-size:.82rem;font-weight:800;cursor:pointer;transition:background .18s ease}.orders-bulk-btn:disabled{opacity:.45;cursor:not-allowed}.orders-bulk-archive{border-color:#d8e4f4;background:#f3f7fd;color:#2455a5}.orders-bulk-archive:hover:not(:disabled){background:#e8f0fc}.orders-bulk-delete{border-color:#f2caca;background:#fff5f5;color:#b42318}.orders-bulk-delete:hover:not(:disabled){background:#feecec}.orders-select-order{width:16px;height:16px;cursor:pointer;accent-color:#2455a5;vertical-align:middle}.order-modal-backdrop{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;background:rgba(0,0,0,.65)}.order-modal{width:min(680px,100%);max-height:90vh;overflow:auto;padding:23px;background:var(--panel,#fff);color:var(--text,#202820);border:1px solid var(--border,#e8ece8);border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,.25)}.order-modal-header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:20px}.order-modal-header h3{margin:0}.order-modal-close{border:0;background:transparent;font-size:1.5rem;cursor:pointer;color:inherit}.order-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:20px}.order-detail-item{padding:12px;border-radius:9px;background:var(--input-bg,#f5f7f5)}.order-detail-item small{display:block;color:var(--muted,#778078);margin-bottom:5px}.order-detail-item strong{overflow-wrap:anywhere}.order-modal h4{margin:20px 0 10px}.order-items{width:100%;border-collapse:collapse}.order-items td{padding:10px 5px;border-bottom:1px solid var(--border,#edf0ed);font-size:.86rem}.order-items td:last-child{text-align:right}.order-total{display:flex;justify-content:space-between;padding-top:15px;font-size:1.05rem;font-weight:800}.order-status-control{display:grid;gap:8px;margin-top:20px}.order-status-control select{width:100%;padding:12px;border:1px solid var(--border,#dfe5df);border-radius:9px;background:var(--input-bg,#fff);color:inherit;font:inherit}@media(max-width:600px){.orders-toolbar{display:grid;grid-template-columns:1fr 1fr;gap:8px}.orders-toolbar #orders-search{grid-column:1/-1;width:100%;min-width:0}.orders-toolbar #orders-view,.orders-toolbar #orders-filter{width:100%;min-width:0;flex:unset}}.order-detail-grid{grid-template-columns:1fr}.order-modal{padding:17px}.orders-bulk-buttons{width:100%}.orders-bulk-btn{flex:1}.orders-admin,.orders-panel,.orders-summary{min-width:0;max-width:100%}.orders-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.orders-stat{min-width:0;overflow-wrap:anywhere}.orders-table-wrap{max-width:100%;overflow-x:auto;overflow-y:auto;overscroll-behavior-x:contain}.orders-panel{overflow:hidden}@media(max-width:760px){.orders-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.orders-stat{padding:12px}.orders-stat strong{font-size:1.1rem}.orders-table-wrap{max-height:65vh;overflow:auto}.orders-table{min-width:700px}}.order-modal{padding:clamp(16px,3vw,26px);border-radius:22px;background:linear-gradient(180deg,var(--panel,#fff),var(--input-bg,#f8faf8));box-shadow:0 28px 90px rgba(10,35,20,.28)}.order-modal-header{padding-bottom:15px;border-bottom:1px solid var(--border,#e8ece8)}.order-modal-header h3{font-size:1.18rem;font-weight:800;letter-spacing:-.02em}.order-modal-close{width:38px;height:38px;border-radius:12px;background:var(--input-bg,#f3f6f3);display:grid;place-items:center;transition:background .2s,transform .2s}.order-modal-close:hover{background:#e5eee8;transform:rotate(90deg)}.order-detail-grid{gap:12px}.order-detail-item{position:relative;padding:16px;border:1px solid var(--border,#e8ece8);border-radius:14px;background:var(--input-bg,#f7faf7);min-width:0}.order-detail-item small{display:flex;align-items:center;gap:8px;font-size:.75rem;letter-spacing:.01em}.order-detail-item small i{width:28px;height:28px;display:grid;place-items:center;border-radius:9px;background:rgba(23,107,67,.09);color:#176b43}.order-detail-item strong{display:block;font-size:.92rem;line-height:1.55}.order-delivery-card{margin:20px 0;padding:18px;border:1px solid #cfe5d8;border-radius:18px;background:linear-gradient(135deg,#f4fbf6,#eaf6ef)}.order-delivery-head{display:flex;align-items:center;gap:12px;margin-bottom:16px}.order-delivery-icon{width:46px;height:46px;flex:0 0 46px;display:grid;place-items:center;border-radius:14px;background:#176b43;color:#fff;font-size:1.1rem;box-shadow:0 8px 18px rgba(23,107,67,.18)}.order-delivery-head strong{display:block;color:#164b32;font-size:1rem}.order-delivery-head small{display:block;color:#668574;margin-top:3px}.order-delivery-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:10px}.order-delivery-field{position:relative;min-width:0}.order-delivery-field:has(textarea),.order-delivery-save{grid-column:1/-1}.order-delivery-field i{position:absolute;left:13px;top:15px;color:#668574;pointer-events:none}.order-delivery-field input,.order-delivery-field textarea{width:100%;box-sizing:border-box;padding:12px 13px 12px 39px;border:1px solid #d6e5da;border-radius:11px;background:rgba(255,255,255,.86);color:#183c2a;font:inherit;outline:none;transition:border-color .2s,box-shadow .2s}.order-delivery-field textarea{padding-top:12px;min-height:82px;resize:vertical}.order-delivery-field input:focus,.order-delivery-field textarea:focus{border-color:#218254;box-shadow:0 0 0 3px rgba(33,130,84,.12)}.order-delivery-save{display:flex;justify-content:center;align-items:center;gap:9px;min-height:46px;width:100%;margin-top:2px;border:0;border-radius:12px;background:linear-gradient(135deg,#18764a,#12603c);color:#fff;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 8px 18px rgba(23,107,67,.15);transition:transform .2s,box-shadow .2s,filter .2s}.order-delivery-save:hover{transform:translateY(-1px);box-shadow:0 12px 22px rgba(23,107,67,.22);filter:brightness(1.04)}.order-delivery-save:disabled{opacity:.65;cursor:wait;transform:none}.order-items td{padding:13px 8px}.order-items td strong{display:block}.order-items td small{display:block;color:var(--muted,#778078);margin-top:4px}.order-modal h4{font-size:1rem;font-weight:800}.order-status-control select{border-radius:12px}.order-modal .orders-btn-primary{border-radius:12px;min-height:44px}@media(max-width:600px){.order-modal-backdrop{padding:9px}.order-modal{max-height:94vh;border-radius:18px}.order-delivery-card{padding:14px}.order-detail-grid{gap:9px}.order-detail-item{padding:13px}}.order-route-distance{display:flex;align-items:center;gap:10px}.order-route-distance i{color:#176b43}.order-route-distance strong{color:#176b43}@media(max-width:600px){.order-delivery-fields{grid-template-columns:1fr}}`;
  document.head.appendChild(s);
}
function render() {
  const q = (content.querySelector("#orders-search")?.value || "")
      .trim()
      .toLocaleLowerCase("pt-BR"),
    status = content.querySelector("#orders-filter")?.value || "",
    view = content.querySelector("#orders-view")?.value || "active",
    filtered = orders.filter(
      (o) =>
        (view === "archived" ? Boolean(o.archived_at) : !o.archived_at) &&
        `${o.order_number} ${o.customer_name} ${o.customer_phone}`
          .toLocaleLowerCase("pt-BR")
          .includes(q) &&
        (!status || o.status === status),
    ),
    tbody = content.querySelector("#orders-table-body"),
    count = content.querySelector("#orders-count");
  if (!tbody) return;
  count.textContent = `${filtered.length} pedido(s) encontrado(s)`;
  tbody.innerHTML = filtered.length
    ? filtered
        .map(
          (o) =>
            `<tr><td><input type="checkbox" class="orders-select-order" data-select-order="${escapeHTML(o.id)}" aria-label="Selecionar pedido #${escapeHTML(o.order_number)}" ${selectedOrderIds.has(o.id) ? "checked" : ""}><strong>#${escapeHTML(o.order_number)}</strong></td><td><strong>${escapeHTML(o.customer_name)}</strong><span class="orders-muted">${escapeHTML(formatPhone(o.customer_phone))}</span></td><td>${formatDate(o.created_at)}</td><td>${o.fulfillment === "delivery" ? "Entrega" : "Retirada"}</td><td><strong>${money(o.total)}</strong></td><td><span class="orders-status ${escapeHTML(o.status)}">${statuses[o.status] || escapeHTML(o.status)}</span></td><td class="orders-actions"><button type="button" class="orders-details-btn" data-order-details="${escapeHTML(o.id)}">Detalhes</button>${view === "active" ? (hasFinancialHistory(o) || hasTrackingProtection(o) ? `<button type="button" class="orders-archive-btn" data-order-archive="${escapeHTML(o.id)}" title="Arquivar e preservar o histórico financeiro"><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Arquivar</button>` : `<button type="button" class="orders-delete-btn" data-order-delete="${escapeHTML(o.id)}" title="Excluir pedido após validação do pagamento"><i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir</button>`) : `<button type="button" class="orders-restore-btn" data-order-restore="${escapeHTML(o.id)}" title="Restaurar pedido"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i>Restaurar</button>${hasFinancialHistory(o) || hasTrackingProtection(o) ? `<span class="orders-financial-lock" title="Pedido protegido por histórico financeiro ou rastreamento"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i>Protegido</span>` : `<button type="button" class="orders-delete-btn" data-order-delete="${escapeHTML(o.id)}" title="Excluir definitivamente este pedido"><i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir</button>`}`}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="7" class="orders-empty">${q || status ? "Nenhum pedido corresponde aos filtros." : "Nenhum pedido registrado ainda."}</td></tr>`;
  updateBulkControls(filtered);
}
function renderPage() {
  content.innerHTML = `<div class="orders-admin"><div class="orders-heading"><div><span class="eyebrow">OPERAÇÃO DA LOJA</span><h2>Gerenciar pedidos</h2><p>Acompanhe pedidos, clientes, entregas e andamento das vendas.</p></div><button type="button" class="orders-btn orders-btn-primary" id="refresh-orders">Atualizar pedidos</button></div><div class="orders-summary"><div class="orders-stat"><span>Total de pedidos</span><strong id="orders-total">0</strong></div><div class="orders-stat"><span>Pendentes</span><strong id="orders-pending">0</strong></div><div class="orders-stat"><span>Em andamento</span><strong id="orders-progress">0</strong></div><div class="orders-stat"><span>Concluídos</span><strong id="orders-completed">0</strong></div></div><section class="orders-panel"><div class="orders-toolbar"><input id="orders-search" type="search" placeholder="Buscar por número, cliente ou telefone..."><select id="orders-view" aria-label="Visualização dos pedidos"><option value="active">Pedidos ativos</option><option value="archived">Pedidos arquivados</option></select><select id="orders-filter"><option value="">Todos os status</option>${Object.entries(
    statuses,
  )
    .map(([v, l]) => `<option value="${v}">${l}</option>`)
    .join(
      "",
    )}</select></div><div class="orders-bulk-actions" id="orders-bulk-actions"><span class="orders-bulk-info" id="orders-bulk-info">Selecione os pedidos que deseja arquivar ou excluir.</span><div class="orders-bulk-buttons"><button type="button" class="orders-bulk-btn orders-bulk-archive" id="orders-bulk-archive" disabled><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Arquivar selecionados</button><button type="button" class="orders-bulk-btn orders-bulk-delete" id="orders-bulk-delete" disabled><i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir selecionados</button></div></div><div class="orders-count" id="orders-count">Carregando pedidos...</div><div class="orders-table-wrap"><table class="orders-table"><thead><tr><th><input type="checkbox" class="orders-select-order" id="orders-select-all" aria-label="Selecionar todos os pedidos visíveis"> PEDIDO</th><th>CLIENTE</th><th>DATA</th><th>MODALIDADE</th><th>TOTAL</th><th>STATUS</th><th>AÇÕES</th></tr></thead><tbody id="orders-table-body"><tr><td colspan="7" class="orders-empty">Carregando...</td></tr></tbody></table></div></section><div id="order-modal-root"></div></div>`;
  content
    .querySelector("#refresh-orders")
    .addEventListener("click", loadOrders);
  content.querySelector("#orders-search").addEventListener("input", render);
  content.querySelector("#orders-filter").addEventListener("change", render);
  content.querySelector("#orders-view").addEventListener("change", () => {
    selectedOrderIds.clear();
    render();
  });
  content.addEventListener("change", handleSelectionChange, true);
  content
    .querySelector("#orders-table-body")
    .addEventListener("click", handleTableAction);
  content
    .querySelector("#orders-bulk-archive")
    .addEventListener("click", archiveSelectedOrders);
  content
    .querySelector("#orders-bulk-delete")
    .addEventListener("click", deleteSelectedOrders);
  content
    .querySelector("#order-modal-root")
    .addEventListener("click", handleModalClick);
  content
    .querySelector("#order-modal-root")
    .addEventListener("change", handleStatusChange);
  content
    .querySelector("#order-modal-root")
    .addEventListener("input", handlePhoneInput);
}
function updateBulkControls(filtered = []) {
  const archive = content.querySelector("#orders-bulk-archive"),
    del = content.querySelector("#orders-bulk-delete"),
    info = content.querySelector("#orders-bulk-info"),
    all = content.querySelector("#orders-select-all"),
    view = content.querySelector("#orders-view")?.value || "active";
  if (!archive || !del || !info) return;
  const visibleIds = new Set(filtered.map((o) => o.id)),
    selected = orders.filter(
      (o) => selectedOrderIds.has(o.id) && visibleIds.has(o.id),
    ),
    archiveCount = selected.filter(
      (o) =>
        !o.archived_at && (hasFinancialHistory(o) || hasTrackingProtection(o)),
    ).length,
    deleteCount = selected.filter(
      (o) => !hasFinancialHistory(o) && !hasTrackingProtection(o),
    ).length,
    protectedCount = selected.length - deleteCount;
  archive.hidden = view !== "active";
  archive.disabled = archiveCount === 0;
  del.disabled = deleteCount === 0;
  del.innerHTML =
    view === "archived"
      ? '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir arquivados selecionados'
      : '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir selecionados';
  info.textContent = selected.length
    ? `${selected.length} selecionado(s): ${archiveCount} para arquivar, ${deleteCount} para excluir e ${protectedCount} protegido(s) por financeiro/rastreamento`
    : "Selecione os pedidos que deseja arquivar ou excluir.";
  if (all) {
    all.checked =
      filtered.length > 0 && filtered.every((o) => selectedOrderIds.has(o.id));
    all.indeterminate =
      selected.length > 0 && selected.length < filtered.length;
  }
}
function handleSelectionChange(e) {
  const t = e.target;
  if (t.id === "orders-select-all") {
    content
      .querySelectorAll("#orders-table-body [data-select-order]")
      .forEach((c) => {
        c.checked = t.checked;
        if (t.checked) selectedOrderIds.add(c.dataset.selectOrder);
        else selectedOrderIds.delete(c.dataset.selectOrder);
      });
    render();
    return;
  }
  if (!t.matches("[data-select-order]")) return;
  if (t.checked) selectedOrderIds.add(t.dataset.selectOrder);
  else selectedOrderIds.delete(t.dataset.selectOrder);
  render();
}
async function archiveSelectedOrders() {
  const list = orders.filter(
    (o) =>
      selectedOrderIds.has(o.id) &&
      !o.archived_at &&
      (hasFinancialHistory(o) || hasTrackingProtection(o)),
  );
  if (!list.length) {
    notify(
      "Nenhum pedido com histórico financeiro foi selecionado para arquivamento.",
    );
    return;
  }
  if (
    !window.confirm(
      `Arquivar ${list.length} pedido(s) selecionado(s)?\n\nOs pedidos sairão da lista de ativos, mas continuarão salvos no banco. Pagamentos e registros financeiros serão preservados.`,
    )
  )
    return;
  setBulkBusy(true, "Arquivando...");
  let ok = 0;
  const errors = [];
  for (const o of list)
    try {
      const { data, error } = await supabase.rpc(
        "archive_order_preserving_financial_history",
        { p_order_id: o.id },
      );
      if (error) throw error;
      if (data?.success !== true)
        throw new Error(data?.error || "O banco não confirmou o arquivamento.");
      o.archived_at = data.archived_at || new Date().toISOString();
      selectedOrderIds.delete(o.id);
      ok++;
    } catch (e) {
      console.error(`Erro ao arquivar pedido #${o.order_number}:`, e);
      errors.push(`#${o.order_number}: ${e.message || "erro desconhecido"}`);
    }
  setBulkBusy(false);
  updateSummary();
  render();
  notify(
    errors.length
      ? `${ok} pedido(s) arquivado(s). ${errors.length} falha(s): ${errors.join(" | ")}`
      : `${ok} pedido(s) arquivado(s). Histórico financeiro preservado.`,
  );
}
async function deleteSelectedOrders() {
  const view = content.querySelector("#orders-view")?.value || "active",
    list = orders.filter(
      (o) =>
        selectedOrderIds.has(o.id) &&
        (view === "archived" ? Boolean(o.archived_at) : !o.archived_at) &&
        !hasFinancialHistory(o) &&
        !hasTrackingProtection(o),
    );
  if (!list.length) {
    notify(
      "Nenhum pedido sem histórico financeiro ou rastreamento foi selecionado para exclusão.",
    );
    return;
  }
  if (
    !window.confirm(
      `Excluir permanentemente ${list.length} pedido(s) selecionado(s)?\n\nCada pedido será validado no Mercado Pago. Pedidos com pagamento, movimentação no caixa ou rastreamento serão protegidos.`,
    )
  )
    return;
  setBulkBusy(true, "Excluindo...");
  let ok = 0;
  const errors = [];
  for (const o of list)
    try {
      const { data, error } = await supabase.functions.invoke(
        "delete-order-safely",
        { body: { order_id: o.id } },
      );
      if (error)
        throw new Error(await getEdgeFunctionErrorMessage(error, data));
      if (data?.success !== true)
        throw new Error(data?.error || "O banco não confirmou a exclusão.");
      orders = orders.filter((x) => x.id !== o.id);
      selectedOrderIds.delete(o.id);
      ok++;
    } catch (e) {
      console.error(`Erro ao excluir pedido #${o.order_number}:`, e);
      errors.push(`#${o.order_number}: ${e.message || "erro desconhecido"}`);
    }
  setBulkBusy(false);
  updateSummary();
  render();
  notify(
    errors.length
      ? `${ok} pedido(s) excluído(s). ${errors.length} falha(s): ${errors.join(" | ")}`
      : `${ok} pedido(s) excluído(s) permanentemente.`,
  );
}
function setBulkBusy(busy, label = "") {
  const a = content.querySelector("#orders-bulk-archive"),
    d = content.querySelector("#orders-bulk-delete");
  if (a) {
    a.disabled = busy || a.disabled;
    a.innerHTML =
      busy && label === "Arquivando..."
        ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Arquivando...'
        : '<i class="fa-solid fa-box-archive" aria-hidden="true"></i>Arquivar selecionados';
  }
  if (d) {
    d.disabled = busy || d.disabled;
    d.innerHTML =
      busy && label === "Excluindo..."
        ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Excluindo...'
        : content.querySelector("#orders-view")?.value === "archived"
          ? '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir arquivados selecionados'
          : '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir selecionados';
  }
  content
    .querySelectorAll(".orders-select-order")
    .forEach((c) => (c.disabled = busy));
}
function updateSummary() {
  const a = orders.filter((o) => !o.deleted_at && !o.archived_at);
  content.querySelector("#orders-total").textContent = a.length;
  content.querySelector("#orders-pending").textContent = a.filter(
    (o) => o.status === "pending",
  ).length;
  content.querySelector("#orders-progress").textContent = a.filter((o) =>
    ["confirmed", "preparing", "ready", "out_for_delivery"].includes(o.status),
  ).length;
  content.querySelector("#orders-completed").textContent = a.filter(
    (o) => o.status === "completed",
  ).length;
}
async function loadOrders() {
  const tbody = content.querySelector("#orders-table-body");
  if (tbody)
    tbody.innerHTML =
      '<tr><td colspan="7" class="orders-empty">Carregando pedidos...</td></tr>';
  try {
    const { data, error } = await supabase
      .from("orders")
      .select(
        `id,order_number,status,fulfillment,tracking_code,subtotal,delivery_fee,discount,total,customer_name,customer_phone,delivery_address,notes,assigned_courier,courier_phone,delivery_notes,created_at,updated_at,archived_at,order_items(id,product_name,unit,quantity,unit_price,line_total),payments(method,status,payment_channel,provider,paid_at),cash_transactions(id)`,
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    orders = data || [];
    const valid = new Set(orders.map((o) => o.id));
    selectedOrderIds.forEach((id) => {
      if (!valid.has(id)) selectedOrderIds.delete(id);
    });
    updateSummary();
    render();
  } catch (e) {
    console.error("Erro ao carregar pedidos:", e);
    if (tbody)
      tbody.innerHTML =
        '<tr><td colspan="7" class="orders-empty">Não foi possível carregar os pedidos.</td></tr>';
    notify(
      `Erro ao carregar pedidos: ${e.message || "verifique as permissões"}`,
    );
  }
}
function formatAddress(a) {
  if (!a) return "Não informado";
  if (typeof a === "string") {
    const parts = a.split(",").map((part) => part.trim()).filter(Boolean);
    const streetIndex = parts.findIndex((part) =>
      /^(rua|r\.?|avenida|av\.?|travessa|tv\.?|alameda|rodovia|estrada|praça|praca)\s+/i.test(part)
    );
    if (streetIndex < 0) return escapeHTML(a);
    const street = parts[streetIndex];
    const number = parts.slice(0, streetIndex).find((part) => /^\d+[a-zA-Z]?$/.test(part)) ||
      (/^\d+[a-zA-Z]?$/.test(parts[streetIndex + 1] || "") ? parts[streetIndex + 1] : "");
    const complement = parts.find((part) => /casa|fundos|apartamento|apto|bloco|sala/i.test(part)) || "";
    const neighborhood = parts.find((part) => /parque|jardim|vila|centro|residencial/i.test(part)) || "";
    const postal = normalizePostalCode((a.match(/\b\d{5}-?\d{3}\b/) || [])[0] || "");
    const formatted = [ [street, number].filter(Boolean).join(", "), complement,
      neighborhood, "Cândido Mota - SP", postal ].filter(Boolean).join(", ");
    return escapeHTML(formatted);
  }
  if (typeof a !== "object") return "Não informado";

  const street = String(a.street || a.street_name || "").trim();
  const number = String(a.number || "").trim();
  const streetLine = [street, number].filter(Boolean).join(", ");
  const complement = String(a.complement || a.address_complement || "").trim();
  const neighborhood = String(a.neighborhood || a.district || a.suburb || "").trim();
  const city = String(a.city || "Cândido Mota").trim();
  const rawState = String(a.state || "SP").trim();
  const state = /^(sp|são paulo|sao paulo)$/i.test(rawState) ? "SP" : rawState;
  const postalCode = normalizePostalCode(
    a.postal_code || a.postalCode || a.zip_code || a.cep || "",
  );
  const cityState = [city, state].filter(Boolean).join(" - ");
  const parts = [streetLine, complement, neighborhood, cityState, postalCode]
    .filter((value) => value && String(value).trim());
  return parts.map(escapeHTML).join(", ") || "Não informado";
}
function openDetails(id) {
  const o = orders.find((x) => x.id === id);
  if (!o) return;
  const items = o.order_items || [],
    root = content.querySelector("#order-modal-root"),
    payment = (o.payments || [])[0],
    paymentLabel = payment
      ? ({
          pix: "Pix",
          card: "Cartão online",
          onsite_card: "Cartão na entrega",
          cash: "Dinheiro",
        }[payment.method] || payment.method) +
        ` · ${{ pending: "Pendente", paid: "Pago", failed: "Falhou", refunded: "Estornado" }[payment.status] || payment.status}`
      : "Não informado";
  root.innerHTML = `<div class="order-modal-backdrop" data-modal-backdrop><section class="order-modal" role="dialog" aria-modal="true" aria-label="Detalhes do pedido"><div class="order-modal-header"><h3><i class="fa-solid fa-receipt" style="color:#176b43;margin-right:8px" aria-hidden="true"></i>Pedido #${escapeHTML(o.order_number)}</h3><button type="button" class="order-modal-close" data-close-modal aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button></div><div class="order-detail-grid"><div class="order-detail-item"><small><i class="fa-solid fa-user" aria-hidden="true"></i>Cliente</small><strong>${escapeHTML(o.customer_name)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-phone" aria-hidden="true"></i>Telefone</small><strong>${escapeHTML(formatPhone(o.customer_phone))}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-calendar-days" aria-hidden="true"></i>Data do pedido</small><strong>${formatDate(o.created_at)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>Modalidade</small><strong>${o.fulfillment === "delivery" ? "Entrega" : "Retirada"}</strong></div><div class="order-detail-item" style="grid-column:1/-1"><small><i class="fa-solid fa-location-dot" aria-hidden="true"></i>Local de entrega</small><strong>${formatAddress(o.delivery_address)}</strong></div>${o.fulfillment === "delivery" ? `<div class="order-detail-item" style="grid-column:1/-1"><small><i class="fa-solid fa-route" aria-hidden="true"></i>Distância da loja até o cliente</small><strong class="order-route-distance" id="order-route-distance"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Calculando distância pela rota...</strong></div>` : ""}<div class="order-detail-item" style="grid-column:1/-1"><small><i class="fa-solid fa-note-sticky" aria-hidden="true"></i>Observações</small><strong>${escapeHTML(o.notes || "Nenhuma observação")}</strong></div></div><div class="order-detail-grid" style="margin-top:12px"><div class="order-detail-item"><small><i class="fa-solid fa-credit-card" aria-hidden="true"></i>Pagamento</small><strong>${escapeHTML(paymentLabel)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-truck-fast" aria-hidden="true"></i>Entregador</small><strong>${escapeHTML(o.assigned_courier || "Não atribuído")}</strong></div></div>${o.fulfillment === "delivery" ? `<section class="order-delivery-card"><div class="order-delivery-head"><span class="order-delivery-icon"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i></span><div><strong>Dados da entrega própria</strong><small>Responsável e orientações para a entrega</small></div></div><div class="order-delivery-fields"><label class="order-delivery-field"><i class="fa-solid fa-user" aria-hidden="true"></i><input data-courier-name type="text" maxlength="120" placeholder="Nome do entregador" aria-label="Nome do entregador" value="${escapeHTML(o.assigned_courier || "")}"></label><label class="order-delivery-field"><i class="fa-solid fa-phone" aria-hidden="true"></i><input data-courier-phone type="tel" maxlength="15" placeholder="Telefone do entregador" aria-label="Telefone do entregador" value="${escapeHTML(formatPhone(o.courier_phone || "").replace("Não informado", ""))}"></label><label class="order-delivery-field"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i><textarea data-delivery-notes rows="2" maxlength="1000" placeholder="Instruções da entrega" aria-label="Instruções da entrega">${escapeHTML(o.delivery_notes || "")}</textarea></label><button type="button" class="order-delivery-save" data-save-delivery="${escapeHTML(o.id)}"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>Salvar dados da entrega</button></div></section>` : ""}${(o.payments || []).some((p) => p.payment_channel === "onsite" && p.status !== "paid") ? `<button type="button" class="orders-btn orders-btn-primary" data-mark-onsite-paid="${escapeHTML(o.id)}"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Confirmar cartão recebido na entrega</button>` : ""}<h4><i class="fa-solid fa-basket-shopping" style="color:#176b43;margin-right:7px" aria-hidden="true"></i>Itens do pedido</h4><table class="order-items"><tbody>${items.length ? items.map((i) => `<tr><td><strong>${escapeHTML(i.product_name)}</strong><small>${Number(i.quantity).toLocaleString("pt-BR")} ${escapeHTML(i.unit)}</small></td><td>${money(i.line_total)}</td></tr>`).join("") : "<tr><td>Nenhum item encontrado.</td></tr>"}</tbody></table><div class="order-detail-grid" style="margin-top:18px"><div class="order-detail-item"><small><i class="fa-solid fa-calculator" aria-hidden="true"></i>Subtotal</small><strong>${money(o.subtotal)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-truck" aria-hidden="true"></i>Taxa de entrega</small><strong>${money(o.delivery_fee)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-tag" aria-hidden="true"></i>Desconto</small><strong>${money(o.discount)}</strong></div><div class="order-detail-item"><small><i class="fa-solid fa-wallet" aria-hidden="true"></i>Total</small><strong>${money(o.total)}</strong></div></div><label class="order-status-control"><strong><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i> Atualizar status do pedido</strong><select data-status-id="${escapeHTML(o.id)}">${Object.entries(
    statuses,
  )
    .map(
      ([v, l]) =>
        `<option value="${v}" ${o.status === v ? "selected" : ""}>${l}</option>`,
    )
    .join("")}</select></label></section></div>`;
  if (o.fulfillment === "delivery") showOrderRouteDistance(o);
}
async function handleTableAction(e) {
  const ab = e.target.closest("[data-order-archive]");
  if (ab) {
    const o = orders.find((x) => x.id === ab.dataset.orderArchive);
    if (!o) return;
    if (
      !window.confirm(
        `Arquivar o pedido #${o.order_number}?\n\nO pedido sairá da lista de ativos, mas continuará salvo no banco com todos os pagamentos e registros financeiros.`,
      )
    )
      return;
    ab.disabled = true;
    ab.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Arquivando...';
    try {
      const { data, error } = await supabase.rpc(
        "archive_order_preserving_financial_history",
        { p_order_id: o.id },
      );
      if (error) throw error;
      if (data?.success !== true)
        throw new Error(data?.error || "O banco não confirmou o arquivamento.");
      o.archived_at = data.archived_at || new Date().toISOString();
      selectedOrderIds.delete(o.id);
      updateSummary();
      render();
      notify(
        `Pedido #${o.order_number} arquivado. Histórico financeiro preservado.`,
      );
    } catch (err) {
      console.error("Erro ao arquivar pedido:", err);
      ab.disabled = false;
      ab.innerHTML =
        '<i class="fa-solid fa-box-archive" aria-hidden="true"></i>Arquivar';
      notify(err.message || "Não foi possível arquivar o pedido.");
    }
    return;
  }
  const rb = e.target.closest("[data-order-restore]");
  if (rb) {
    const o = orders.find((x) => x.id === rb.dataset.orderRestore);
    if (!o) return;
    if (
      !window.confirm(
        `Restaurar o pedido #${o.order_number}?\n\nEle voltará para a lista de pedidos ativos. O histórico financeiro será mantido.`,
      )
    )
      return;
    rb.disabled = true;
    rb.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Restaurando...';
    try {
      const { data, error } = await supabase.rpc("restore_archived_order", {
        p_order_id: o.id,
      });
      if (error) throw error;
      if (data?.success !== true)
        throw new Error(data?.error || "O banco não confirmou a restauração.");
      o.archived_at = null;
      selectedOrderIds.delete(o.id);
      updateSummary();
      render();
      notify(`Pedido #${o.order_number} restaurado para os pedidos ativos.`);
    } catch (err) {
      console.error("Erro ao restaurar pedido:", err);
      rb.disabled = false;
      rb.innerHTML =
        '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i>Restaurar';
      notify(err.message || "Não foi possível restaurar o pedido.");
    }
    return;
  }
  const db = e.target.closest("[data-order-delete]");
  if (db) {
    const o = orders.find((x) => x.id === db.dataset.orderDelete);
    if (!o) return;
    if (hasFinancialHistory(o)) {
      notify(
        "Este pedido possui histórico financeiro e não pode ser excluído. Restaure ou mantenha-o arquivado.",
      );
      return;
    }
    if (
      !window.confirm(
        `Excluir permanentemente o pedido #${o.order_number}?\n\nA cobrança online será verificada e, se ainda estiver aberta, será expirada. Pedidos com pagamento recebido ou movimentação no caixa não podem ser excluídos.`,
      )
    )
      return;
    db.disabled = true;
    db.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>Excluindo...';
    try {
      const { data, error } = await supabase.functions.invoke(
        "delete-order-safely",
        { body: { order_id: o.id } },
      );
      if (error)
        throw new Error(await getEdgeFunctionErrorMessage(error, data));
      if (data?.success !== true)
        throw new Error(data?.error || "O banco não confirmou a exclusão.");
      orders = orders.filter((x) => x.id !== o.id);
      selectedOrderIds.delete(o.id);
      updateSummary();
      render();
      notify(`Pedido #${o.order_number} excluído permanentemente.`);
    } catch (err) {
      console.error("Erro ao excluir pedido:", err);
      db.disabled = false;
      db.innerHTML =
        '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>Excluir';
      notify(err.message || "Não foi possível excluir o pedido.");
    }
    return;
  }
  const detail = e.target.closest("[data-order-details]");
  if (detail) openDetails(detail.dataset.orderDetails);
}
function handlePhoneInput(e) {
  const input = e.target.closest("[data-courier-phone]");
  if (!input) return;
  const formatted = formatPhone(input.value);
  input.value = formatted === "Não informado" ? "" : formatted;
  input.setSelectionRange(input.value.length, input.value.length);
}
async function handleModalClick(e) {
  const save = e.target.closest("[data-save-delivery]"),
    paid = e.target.closest("[data-mark-onsite-paid]");
  if (save) {
    const root = e.currentTarget,
      body = {
        order_id: save.dataset.saveDelivery,
        action: "update_courier",
        courier_name: root.querySelector("[data-courier-name]")?.value || "",
        courier_phone: formatPhone(
          root.querySelector("[data-courier-phone]")?.value || "",
        ).replace("Não informado", ""),
        delivery_notes:
          root.querySelector("[data-delivery-notes]")?.value || "",
        note: "Dados do entregador atualizados.",
      };
    save.disabled = true;
    const { data, error } = await supabase.functions.invoke("manage-delivery", {
      body,
    });
    if (error || data?.error) {
      notify(
        translateErrorMessage(
          translateErrorMessage(data?.error || error.message),
        ),
      );
      save.disabled = false;
      return;
    }
    const o = orders.find((x) => x.id === body.order_id);
    if (o)
      Object.assign(o, {
        assigned_courier: body.courier_name,
        courier_phone: body.courier_phone,
        delivery_notes: body.delivery_notes,
      });
    notify("Dados da entrega salvos.");
    openDetails(body.order_id);
    return;
  }
  if (paid) {
    paid.disabled = true;
    const id = paid.dataset.markOnsitePaid,
      { data, error } = await supabase.functions.invoke("manage-delivery", {
        body: { order_id: id, action: "mark_payment_received" },
      });
    if (error || data?.error) {
      notify(
        translateErrorMessage(
          translateErrorMessage(data?.error || error.message),
        ),
      );
      paid.disabled = false;
      return;
    }
    notify("Pagamento presencial marcado como recebido.");
    await loadOrders();
    openDetails(id);
    return;
  }
  if (
    e.target.closest("[data-close-modal]") ||
    e.target.matches("[data-modal-backdrop]")
  )
    e.currentTarget.innerHTML = "";
}
async function getEdgeFunctionErrorMessage(error, data) {
  if (data?.error) return data.error;
  const r = error?.context;
  if (r && typeof r.clone === "function")
    try {
      const p = await r.clone().json();
      if (p?.error) return p.error;
      if (p?.message) return p.message;
    } catch {}
  return error?.message || "Erro desconhecido ao atualizar o pedido.";
}
async function handleStatusChange(e) {
  const s = e.target.closest("[data-status-id]");
  if (!s) return;
  const o = orders.find((x) => x.id === s.dataset.statusId),
    next = s.value;
  if (!o || !statuses[next] || o.status === next) return;
  const previous = o.status;
  s.disabled = true;
  try {
    const { data, error } = await supabase.functions.invoke("manage-delivery", {
      body: {
        order_id: o.id,
        status: next,
        note: `Status alterado para ${statuses[next]}.`,
      },
    });
    if (error) throw new Error(await getEdgeFunctionErrorMessage(error, data));
    if (data?.error) throw new Error(data.error);
    o.status = next;
    o.updated_at = new Date().toISOString();
    notify(`Pedido #${o.order_number}: ${statuses[next]}.`);
    updateSummary();
    render();
    openDetails(o.id);
  } catch (err) {
    console.error("Erro ao atualizar pedido:", err);
    s.value = previous;
    s.disabled = false;
    notify(
      `Não foi possível atualizar o pedido: ${err.message || "erro desconhecido"}`,
    );
  }
}
export async function mountOrdersAdmin(options = {}) {
  content = options.content || document.querySelector("#page-content");
  notify = options.notify || (() => {});
  if (!supabase || !content) {
    notify("Supabase não está configurado.");
    return;
  }
  addStyles();
  renderPage();
  await loadOrders();
}
