/* Mercado Jesi | delivery-tracking-admin.js | Lógica e comportamento */
import { supabase } from "./supabase.js";
const geocodeCache = new Map(),
  GEOCODE_STORAGE_KEY = "mercado-jesi:geocode-cache:v1",
  GEOCODE_CACHE_TTL = 30 * 24 * 60 * 60 * 1000,
  MAX_GPS_ACCURACY = 1000,
  MAX_LOCATION_AGE = 5 * 60 * 1000,
  normalize = (v) =>
    String(v || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  streetCore = (v) =>
    normalize(v)
      .replace(/^(rua|r|avenida|av|travessa|tv|alameda|estrada|rodovia)\s+/, "")
      .trim(),
  parseAddress = (value) => {
    if (value && typeof value === "object")
      return {
        street: value.street || value.street_name || value.logradouro || "",
        number: String(value.number || value.numero || ""),
        complement: value.complement || value.complemento || "",
        neighborhood: value.neighborhood || value.bairro || "",
        city: value.city || value.cidade || "Cândido Mota",
        state: value.state || value.estado || "SP",
        postalcode: value.postal_code || value.cep || "",
      };
    let raw = String(value || "").trim();
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parseAddress(parsed);
    } catch {}
    const p = raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    return {
      street: p[0] || "",
      number: p[1] || "",
      complement: p[2] || "",
      neighborhood: p[3] || "",
      city: p[4] || "Cândido Mota",
      state: p[5] || "SP",
      postalcode: p[6] || "",
    };
  },
  addressText = (value) => {
    const a = parseAddress(value);
    return [
      a.street,
      a.number,
      a.complement,
      a.neighborhood,
      a.city,
      a.state,
      a.postalcode,
      "Brasil",
    ]
      .filter(Boolean)
      .join(", ");
  },
  stateMatches = (found, expected) => {
    const abbreviations = {
      AC: "acre",
      AL: "alagoas",
      AP: "amapa",
      AM: "amazonas",
      BA: "bahia",
      CE: "ceara",
      DF: "distrito federal",
      ES: "espirito santo",
      GO: "goias",
      MA: "maranhao",
      MT: "mato grosso",
      MS: "mato grosso do sul",
      MG: "minas gerais",
      PA: "para",
      PB: "paraiba",
      PR: "parana",
      PE: "pernambuco",
      PI: "piaui",
      RJ: "rio de janeiro",
      RN: "rio grande do norte",
      RS: "rio grande do sul",
      RO: "rondonia",
      RR: "roraima",
      SC: "santa catarina",
      SP: "sao paulo",
      SE: "sergipe",
      TO: "tocantins",
    };
    const code = normalize(expected).toUpperCase(),
      name = abbreviations[code] || normalize(expected),
      value = normalize(found);
    return (
      !value ||
      value === normalize(code) ||
      value.includes(name) ||
      name.includes(value)
    );
  },
  addressMatches = (result, expected) => {
    const a = result.address || {},
      road =
        a.road ||
        a.pedestrian ||
        a.residential ||
        a.footway ||
        a.path ||
        a.street ||
        "",
      city = a.city || a.town || a.village || a.municipality || a.county || "",
      state = a.state || "",
      country = a.country_code || "",
      house = a.house_number || a.housenumber || "",
      postcode = String(a.postcode || "").replace(/\D/g, ""),
      expectedPostcode = String(expected.postalcode || "").replace(/\D/g, ""),
      expectedStreet = streetCore(expected.street),
      foundStreet = streetCore(road),
      streetOK =
        !!foundStreet &&
        !!expectedStreet &&
        (foundStreet.includes(expectedStreet) ||
          expectedStreet.includes(foundStreet)),
      cityOK =
        normalize(city).includes(normalize(expected.city)) ||
        normalize(expected.city).includes(normalize(city)) ||
        normalize(result.display_name).includes(normalize(expected.city)) ||
        (!!expectedPostcode && postcode === expectedPostcode),
      stateOK = stateMatches(state, expected.state),
      countryOK = country.toLowerCase() === "br";
    if (!streetOK || !cityOK || !stateOK || !countryOK) return null;
    const lon = Number(result.lon ?? result.geometry?.coordinates?.[0]),
      lat = Number(result.lat ?? result.geometry?.coordinates?.[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    return {
      coordinates: `${lon},${lat}`,
      approximate: !house || normalize(house) !== normalize(expected.number),
      matchedAddress: result.display_name || road,
    };
  };
let nominatimQueue = Promise.resolve(),
  lastNominatimRequest = 0;
async function nominatimSearch(params) {
  const task = nominatimQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastNominatimRequest));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastNominatimRequest = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/search");
    Object.entries({
      ...params,
      format: "jsonv2",
      addressdetails: 1,
      limit: 5,
      countrycodes: "br",
      "accept-language": "pt-BR",
    }).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
    });
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`);
    return response.json();
  });
  nominatimQueue = task.catch(() => {});
  return task;
}
async function photonSearch(query, expected) {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "8");
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Photon HTTP ${response.status}`);
  const data = await response.json();
  for (const feature of data.features || []) {
    const p = feature.properties || {},
      coords = feature.geometry?.coordinates || [],
      road = p.street || p.name || "",
      city = p.city || p.town || p.village || p.county || "",
      state = p.state || "",
      country = p.country || "",
      house = p.housenumber || "",
      postcode = String(p.postcode || "").replace(/\D/g, ""),
      expectedPostcode = String(expected.postalcode || "").replace(/\D/g, ""),
      expectedStreet = streetCore(expected.street),
      foundStreet = streetCore(road),
      streetOK =
        !!foundStreet &&
        !!expectedStreet &&
        (foundStreet.includes(expectedStreet) ||
          expectedStreet.includes(foundStreet)),
      cityOK =
        normalize(city).includes(normalize(expected.city)) ||
        normalize(expected.city).includes(normalize(city)) ||
        (!!expectedPostcode && postcode === expectedPostcode),
      stateOK = stateMatches(state, expected.state),
      countryOK = ["brasil", "brazil"].includes(normalize(country)),
      numberOK = !house || normalize(house) === normalize(expected.number);
    if (!streetOK || !cityOK || !stateOK || !countryOK || coords.length < 2)
      continue;
    const lon = Number(coords[0]),
      lat = Number(coords[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    return {
      coordinates: `${lon},${lat}`,
      approximate: !house || normalize(house) !== normalize(expected.number),
      matchedAddress: [road, house, city, state, country]
        .filter(Boolean)
        .join(", "),
    };
  }
  return null;
}
async function geocodeAddress(value) {
  const expected = parseAddress(value),
    key = normalize(addressText(expected));
  if (!expected.street || !expected.city) return null;
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  try {
    const saved = JSON.parse(localStorage.getItem(GEOCODE_STORAGE_KEY) || "{}");
    const entry = saved[key];
    if (entry && Date.now() - entry.savedAt < GEOCODE_CACHE_TTL && entry.result) {
      geocodeCache.set(key, Promise.resolve(entry.result));
      return entry.result;
    }
  } catch {}
  const request = (async () => {
    // Uma consulta estruturada costuma bastar; evita várias chamadas em fila
    // ao Nominatim (que limita requisições por segundo).
    try {
      const results = await nominatimSearch({
        street: `${expected.number} ${expected.street}`.trim(),
        city: expected.city,
        state: expected.state,
        country: "Brasil",
        postalcode: expected.postalcode,
      });
      for (const result of results) {
        const match = addressMatches(result, expected);
        if (match) return match;
      }
    } catch (error) {
      console.warn("Falha no Nominatim:", error);
    }
    try {
      const query = [expected.street, expected.number, expected.neighborhood,
        expected.city, expected.state, "Brasil"].filter(Boolean).join(", ");
      const match = await photonSearch(query, expected);
      if (match) return match;
    } catch (error) {
      console.warn("Falha no Photon:", error);
    }
    // Busca final pelo CEP: retorna apenas o centro aproximado da área postal.
    if (expected.postalcode) {
      try {
        const postalResults = await nominatimSearch({
          postalcode: expected.postalcode,
          country: "Brasil",
        });
        for (const result of postalResults) {
          const a = result.address || {};
          if (String(a.country_code || "").toLowerCase() !== "br") continue;
          if (
            String(a.postcode || "").replace(/\D/g, "") !==
            String(expected.postalcode).replace(/\D/g, "")
          )
            continue;
          if (!stateMatches(a.state || "", expected.state)) continue;
          const lon = Number(result.lon),
            lat = Number(result.lat);
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
          return {
            coordinates: `${lon},${lat}`,
            approximate: true,
            matchedAddress: `Área aproximada do CEP ${expected.postalcode}, ${expected.city} - ${expected.state}`,
          };
        }
      } catch (error) {
        console.warn("Falha na busca pelo CEP:", error);
      }
    }
    console.warn("Endereço não localizado com segurança:", expected);
    return null;
  })();
  geocodeCache.set(key, request);
  try {
    const result = await request;
    if (!result) {
      geocodeCache.delete(key);
      return null;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(GEOCODE_STORAGE_KEY) || "{}");
      const entries = Object.entries(saved).filter(([, value]) =>
        value?.savedAt && Date.now() - value.savedAt < GEOCODE_CACHE_TTL
      ).slice(-199);
      saved[key] = { savedAt: Date.now(), result };
      for (const [oldKey, value] of entries) if (!(oldKey in saved)) saved[oldKey] = value;
      localStorage.setItem(GEOCODE_STORAGE_KEY, JSON.stringify(saved));
    } catch {}
    return result;
  } catch (error) {
    geocodeCache.delete(key);
    throw error;
  }
}
const STORE_ROUTE_COORDINATES = "-50.39234372582268,-22.750718532309993";
// O GPS do celular pode oscilar algumas dezenas/centenas de metros mesmo
// quando o entregador permanece parado na loja. Dentro deste raio, usamos
// exatamente a rota loja-cliente para evitar distâncias divergentes.
const STORE_GPS_RADIUS_METERS = 250;
// A margem do próprio GPS precisa entrar na decisão. Ex.: com precisão de
// ±292 m, uma posição até ~438 m do ponto fixo da loja ainda pode representar
// o entregador parado no endereço (variação/erro do aparelho).
function storeProximityThresholdMeters(location) {
  const accuracy = Number(location?.accuracy_m);
  const gpsUncertainty = Number.isFinite(accuracy) && accuracy > 0
    ? accuracy * 1.5
    : STORE_GPS_RADIUS_METERS;
  return Math.min(750, Math.max(STORE_GPS_RADIUS_METERS, gpsUncertainty));
}
function distanceFromStoreMeters(location) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return Infinity;
  const [storeLng, storeLat] = STORE_ROUTE_COORDINATES.split(",").map(Number);
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(latitude - storeLat);
  const dLng = radians(longitude - storeLng);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(storeLat)) * Math.cos(radians(latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371008.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
const KNOWN_DELIVERY_POINTS = [{
  match: /\bnagib(?:e)?\s+elias\b.*\b155\b|\b155\b.*\bnagib(?:e)?\s+elias\b/i,
  coordinates: "-50.38585042582289,-22.739945331927174",
  approximate: false,
  matchedAddress: "Rua Nagibe Elias, 155, Cândido Mota - SP",
}];
const routeCache = new Map();
function knownDeliveryPoint(address) {
  const normalized = normalize(address);
  return KNOWN_DELIVERY_POINTS.find((point) => point.match.test(normalized)) || null;
}
async function cachedRoute(key, build, persist = true) {
  if (routeCache.has(key)) return routeCache.get(key);
  const storageKey = `mercado-jesi:route-cache:${key}`;
  if (persist) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (saved && Date.now() - saved.savedAt < 5 * 60 * 1000 && saved.result) {
        routeCache.set(key, Promise.resolve(saved.result));
        return saved.result;
      }
    } catch {}
  }
  const request = Promise.resolve().then(build).then((result) => {
    if (persist && result) {
      try { localStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), result })); } catch {}
    }
    return result;
  }).catch((error) => { routeCache.delete(key); throw error; });
  routeCache.set(key, request);
  if (routeCache.size > 100) routeCache.delete(routeCache.keys().next().value);
  return request;
}
async function routeDistanceFromStore(destinationAddress) {
  if (!destinationAddress) return null;
  const known = knownDeliveryPoint(destinationAddress);
  const key = `store>${known?.coordinates || normalize(addressText(destinationAddress))}`;
  return cachedRoute(key, async () => {
    try {
      const destination = known || await geocodeAddress(destinationAddress);
      if (!destination) return null;
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${STORE_ROUTE_COORDINATES};${destination.coordinates}?overview=false&alternatives=false&steps=false`,
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);
      const result = await response.json();
      if (result.code !== "Ok" || !result.routes?.length) return null;
      const meters = Number(result.routes[0].distance);
      if (!Number.isFinite(meters) || meters < 0) return null;
      return { meters, approximate: Boolean(destination.approximate) };
    } catch (error) {
      console.warn("Erro ao calcular rota da loja até o cliente:", error);
      return null;
    }
  });
}
async function routeDistanceFromGps(location, destinationAddress) {
  if (!location || !destinationAddress) return null;
  const latitude = Number(location.latitude),
    longitude = Number(location.longitude),
    accuracy = Number(location.accuracy_m);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  )
    return null;
  const key = `gps:${latitude.toFixed(5)},${longitude.toFixed(5)}>${normalize(addressText(destinationAddress))}`;
  return cachedRoute(key, async () => {
  try {
    const known = knownDeliveryPoint(destinationAddress);
    const destination = known || await geocodeAddress(destinationAddress);
    if (!destination) {
      console.warn(
        "Não foi possível localizar o endereço do cliente:",
        destinationAddress,
      );
      return null;
    }
    const originCoordinates = `${longitude},${latitude}`;
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${originCoordinates};${destination.coordinates}?overview=false&alternatives=false&steps=false`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);
    const result = await response.json();
    if (result.code !== "Ok" || !result.routes?.length) {
      console.warn(
        "OSRM não encontrou rota entre o entregador e o cliente:",
        result,
      );
      return null;
    }
    const meters = Number(result.routes[0].distance);
    if (!Number.isFinite(meters) || meters < 0) return null;
    return {
      meters,
      approximate: destination.approximate,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
      origin: "Localização GPS do entregador",
      destination: destination.matchedAddress,
    };
  } catch (error) {
    console.error(
      "Erro ao calcular rota a partir do GPS do entregador:",
      error,
    );
    return null;
  }
  }, false);
}
const formatDistance = (result) =>
    !result
      ? "Endereço não localizado"
      : `${result.approximate ? "≈ " : ""}${result.meters < 1000 ? `${Math.round(result.meters)} m` : `${(result.meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`}${result.approximate ? " (aproximada)" : ""}`,
  esc = (v = "") =>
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
  validGpsLocation = (location) => {
    if (!location) return false;
    const lat = Number(location.latitude),
      lng = Number(location.longitude),
      accuracy = Number(location.accuracy_m),
      time = new Date(location.recorded_at).getTime(),
      age = Date.now() - time;
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180 &&
      location.accuracy_m !== null &&
      location.accuracy_m !== undefined &&
      Number.isFinite(accuracy) &&
      accuracy > 0 &&
      accuracy <= MAX_GPS_ACCURACY &&
      Number.isFinite(time) &&
      age >= -30000 &&
      age <= MAX_LOCATION_AGE
    );
  };
export async function mountDeliveryTrackingAdmin({
  content,
  notify = () => {},
} = {}) {
  if (!content || !supabase) {
    notify("Supabase não está configurado.");
    return;
  }
  content.innerHTML = `<section class="panel gps-admin-panel" style="padding:22px"><div class="panel-heading"><div><h2>Entregas e rastreamento</h2><p>Compare a rota da loja até o cliente com a distância da posição GPS atual do entregador.</p></div><button class="gps-refresh-button" id="gps-refresh" type="button"><i class="fa-solid fa-rotate"></i> Atualizar posições</button></div><p id="gps-message" role="status">Carregando entregas...</p><div class="table-wrap"><table class="orders-table"><thead><tr><th>Pedido</th><th>Produtos</th><th>Entregador</th><th>Status</th><th>Última atualização GPS</th><th>Distância loja → cliente</th><th>Distância entregador → cliente</th><th>Mapa do entregador</th></tr></thead><tbody id="gps-rows"></tbody></table></div><p style="color:var(--muted);font-size:.85rem;margin-top:14px">“Loja → cliente” usa o mesmo ponto de origem do cálculo exibido nos detalhes do pedido. “Entregador → cliente” usa a posição GPS atual do entregador e é atualizado a cada 15 segundos; aceita GPS recente com precisão de até ±${MAX_GPS_ACCURACY} metros; a precisão medida aparece ao lado da distância.</p></section>`;
  const msg = content.querySelector("#gps-message"),
    body = content.querySelector("#gps-rows"),
    refresh = content.querySelector("#gps-refresh");
  let loading = false,
    destroyed = false,
    timer = null;
  const load = async () => {
    if (loading || destroyed || !content.contains(body)) return;
    loading = true;
    refresh.disabled = true;
    msg.textContent =
      "Consultando pedidos, produtos e posições GPS dos entregadores...";
    try {
      const { data: orders, error: ordersError } = await supabase
        .from("orders")
        .select(
          "id,order_number,status,fulfillment,assigned_courier,courier_user_id,delivery_address",
        )
        .eq("fulfillment", "delivery")
        .not("courier_user_id", "is", null)
        .in("status", ["confirmed", "preparing", "ready", "out_for_delivery"])
        .order("order_number", { ascending: false });
      if (ordersError) throw ordersError;
      if (destroyed) return;
      if (!orders?.length) {
        msg.textContent = "Nenhum pedido de entrega atribuído encontrado.";
        body.innerHTML =
          '<tr><td colspan="7" style="text-align:center;padding:20px">Nenhum pedido atribuído a um entregador.</td></tr>';
        return;
      }
      const orderIds = orders.map((order) => order.id);
      const [itemsResult, locationsResult] = await Promise.all([
        supabase.from("order_items")
          .select("order_id,product_id,product_name,quantity,unit")
          .in("order_id", orderIds),
        supabase.from("delivery_locations")
          .select("order_id,latitude,longitude,accuracy_m,recorded_at,active")
          .in("order_id", orderIds).eq("active", true)
          .order("recorded_at", { ascending: false }),
      ]);
      if (itemsResult.error) throw itemsResult.error;
      if (locationsResult.error) throw locationsResult.error;
      const items = itemsResult.data || [];
      const locations = locationsResult.data || [];
      if (destroyed) return;
      const productIds = [
        ...new Set(
          (items || []).map((item) => item.product_id).filter(Boolean),
        ),
      ];
      let images = [];
      if (productIds.length) {
        const { data, error } = await supabase
          .from("product_images")
          .select("product_id,storage_path,sort_order,alt_text")
          .in("product_id", productIds)
          .order("sort_order", { ascending: true });
        if (error) throw error;
        images = data || [];
      }
      if (destroyed) return;
      const imagesByProduct = new Map();
      for (const image of images) {
        const list = imagesByProduct.get(image.product_id) || [];
        list.push(image);
        imagesByProduct.set(image.product_id, list);
      }
      const productsByOrder = new Map();
      for (const item of items || []) {
        const list = productsByOrder.get(item.order_id) || [];
        list.push(item);
        productsByOrder.set(item.order_id, list);
      }
      const locationByOrder = new Map(),
        latestByOrder = new Map();
      for (const location of locations || []) {
        if (!latestByOrder.has(location.order_id))
          latestByOrder.set(location.order_id, location);
        if (
          !locationByOrder.has(location.order_id) &&
          validGpsLocation(location)
        )
          locationByOrder.set(location.order_id, location);
      }
      const statusLabels = {
        confirmed: "Confirmado",
        preparing: "Em preparação",
        ready: "Pronto",
        out_for_delivery: "Saiu para entrega",
      };
      body.innerHTML = orders
        .map((order) => {
          const products = productsByOrder.get(order.id) || [],
            location = locationByOrder.get(order.id),
            latest = latestByOrder.get(order.id),
            productsHTML = products.length
              ? products
                  .map((product) => {
                    const productImages =
                        imagesByProduct.get(product.product_id) || [],
                      image = productImages[0],
                      imageURL = image?.storage_path
                        ? supabase.storage
                            .from("product-images")
                            .getPublicUrl(image.storage_path).data.publicUrl
                        : "";
                    return `<div style="display:flex;align-items:center;gap:10px;min-width:190px;margin:6px 0">${imageURL ? `<img src="${esc(imageURL)}" alt="${esc(image.alt_text || product.product_name)}" loading="lazy" style="width:52px;height:52px;object-fit:contain;border-radius:8px;background:var(--surface,#f5f5f5);flex-shrink:0">` : `<div style="width:52px;height:52px;display:grid;place-items:center;border-radius:8px;background:var(--surface,#f5f5f5);flex-shrink:0"><i class="fa-solid fa-box"></i></div>`}<div><strong>${esc(product.product_name || "Produto")}</strong><div style="color:var(--muted);font-size:.82rem">${esc(product.quantity ?? 0)} ${esc(product.unit === "pack" ? "pac" : product.unit || "")}</div></div></div>`;
                  })
                  .join("")
              : '<span style="color:var(--muted)">Nenhum produto encontrado</span>',
            date = latest?.recorded_at ? new Date(latest.recorded_at) : null,
            dateLabel =
              date && !Number.isNaN(date.getTime())
                ? date.toLocaleString("pt-BR")
                : "Aguardando GPS",
            mapURL = location
              ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(Number(location.latitude))}&mlon=${encodeURIComponent(Number(location.longitude))}#map=18/${encodeURIComponent(Number(location.latitude))}/${encodeURIComponent(Number(location.longitude))}`
              : "",
            mapHTML = location
              ? `<a class="gps-map-button" target="_blank" rel="noopener noreferrer" href="${mapURL}"><i class="fa-solid fa-location-crosshairs"></i> Ver posição GPS</a><div style="color:var(--muted);font-size:.75rem;margin-top:5px">Precisão: ±${Math.round(Number(location.accuracy_m))} m</div>`
              : latest
                ? `<span style="color:var(--muted);font-size:.82rem">${Number(latest.accuracy_m) > MAX_GPS_ACCURACY ? "GPS impreciso" : "GPS desatualizado"}</span>`
                : '<span style="color:var(--muted);font-size:.82rem">Aguardando GPS</span>';
          return `<tr><td><strong>#${esc(order.order_number ?? "—")}</strong></td><td>${productsHTML}</td><td>${esc(order.assigned_courier || "Entregador")}</td><td>${esc(statusLabels[order.status] || order.status || "—")}</td><td>${esc(dateLabel)}</td><td data-store-distance-order="${esc(order.id)}">Calculando...</td><td data-distance-order="${esc(order.id)}">Calculando...</td><td>${mapHTML}</td></tr>`;
        })
        .join("");
      await Promise.all(orders.map(async (order) => {
        if (destroyed) return;
        const cell = body.querySelector(
          `[data-distance-order="${CSS.escape(String(order.id))}"]`,
        );
        const storeCell = body.querySelector(
          `[data-store-distance-order="${CSS.escape(String(order.id))}"]`,
        );
        if (!cell) return;
        if (!order.delivery_address) {
          cell.textContent = "Endereço do cliente não informado";
          if (storeCell) storeCell.textContent = "Endereço não informado";
          return;
        }
        const destinationAddress = addressText(order.delivery_address);
        const currentLocation = locationByOrder.get(order.id);
        const deliveryStarted = order.status === "out_for_delivery";
        const usableGps = deliveryStarted ? currentLocation : null;
        const driverAtStore = Boolean(usableGps) &&
          distanceFromStoreMeters(usableGps) <= storeProximityThresholdMeters(usableGps);
        if (storeCell) storeCell.textContent = "Calculando rota da loja...";
        cell.textContent = deliveryStarted
          ? (usableGps ? "Calculando rota a partir do GPS..." : "Aguardando GPS preciso do entregador")
          : "Entregador ainda na loja";
        const [storeResult, gpsResult] = await Promise.all([
          routeDistanceFromStore(destinationAddress),
          usableGps && !driverAtStore
            ? routeDistanceFromGps(usableGps, destinationAddress)
            : Promise.resolve(null),
        ]);
        if (destroyed) return;
        if (storeCell?.isConnected) storeCell.textContent = formatDistance(storeResult);
        if (cell.isConnected && !deliveryStarted) {
          cell.textContent = storeResult
            ? `${formatDistance(storeResult)} • entregador ainda na loja`
            : "Entregador ainda na loja";
        } else if (cell.isConnected && usableGps && driverAtStore) {
          cell.textContent = storeResult
            ? `${formatDistance(storeResult)} • entregador na loja (GPS ±${Math.round(Number(usableGps.accuracy_m) || 0)} m)`
            : "Entregador na loja; rota indisponível";
        } else if (cell.isConnected && usableGps) {
          const distance = formatDistance(gpsResult);
          cell.textContent = gpsResult
            ? `${distance} • GPS ±${Math.round(gpsResult.accuracy ?? 0)} m`
            : "Não foi possível calcular a rota a partir da última posição GPS";
        }
      }));
      if (!destroyed)
        msg.textContent = `${orders.length} pedido(s) atribuído(s). Para identificar o entregador ainda na loja, o sistema considera a margem de erro do GPS (até 1,5x a precisão informada, limitada a 750 m). Nessa situação, a distância entregador-cliente permanece igual à rota loja-cliente. O GPS só é usado após o pedido sair para entrega; são aceitas leituras de até ±${MAX_GPS_ACCURACY} m e até 5 minutos de idade.`;
    } catch (error) {
      console.error("Erro ao carregar entregas:", error);
      if (!destroyed) {
        msg.textContent =
          "Não foi possível consultar as entregas. Verifique as permissões do Supabase.";
        body.innerHTML =
          '<tr><td colspan="8" style="text-align:center;padding:20px">Erro ao carregar entregas.</td></tr>';
        notify("Erro ao carregar entregas e rastreamento.");
      }
    } finally {
      loading = false;
      if (!destroyed) refresh.disabled = false;
    }
  };
  refresh.addEventListener("click", load);
  await load();
  timer = setInterval(() => {
    if (!content.contains(body)) {
      destroyed = true;
      clearInterval(timer);
      return;
    }
    load();
  }, 15000);
  return () => {
    destroyed = true;
    clearInterval(timer);
    refresh.removeEventListener("click", load);
  };
}
