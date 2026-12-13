import { parseUniversalFile } from "./universalFileParser.js";

const clean = (x) => String(x ?? "").trim();
const key = (x) =>
  clean(x)
    .normalize("NFKC")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const total = (xs) => xs.reduce((a, b) => a + b, 0);
const round = (n) => Number(n.toFixed(2));
function number(x) {
  const t = clean(x)
    .replace(/[₹$€£,]/g, "")
    .replace(/\s*(days?|units?|pcs|pieces?)$/i, "")
    .trim();
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER ? n : null;
}

// Search each field independently. More specific headings have priority.
// No file name, company, product list or required combination of headers.
const itemID =
  /^(?:sku(?: id| code| no| number)?|stock ?code|barcode|upc|ean|(?:product|item|article|material|variant|part|style|model)(?: (?!category |group |class |department |type |brand |family )\w+)? (?:id|code|no|number))$/;
const itemName =
  /^(?:product|item|article|material|variant|part|style|model|commodity|goods|sku)(?: name| description| title)?$/;
const serviceName =
  /^(?:(?:delivery|shipping|ship|transport|shipment|dispatch) (?:mode|method|service|type)|carrier(?: name)?|courier(?: name)?)$/;
const rules = {
  product: [
    /^sku(?: code| id| no| number)?$/,
    itemID,
    itemName,
    /^(?:description|product category|category(?: name)?|merchandise)$/,
  ],
  warehouse: [
    /^(?:warehouse|wh|depot|plant|factory|fulfillment center|distribution cent(?:er|re)|dispatch hub|hub|godown)(?: name| code| id| location| city)?$/,
    /^(?:from|origin|source|from depot|ship from|dispatch from|pickup|supply location|dispatch)(?: location| city| point| warehouse| region| name| id)?$/,
    /^(?:supplier|vendor|manufacturer|distributor|seller)(?: name| code| id| city)?$/,
    serviceName,
  ],
  store: [
    /^(?:store|shop|outlet|retailer|retail store|branch|destination|delivery point|to|ship to|deliver to)(?: id| name| code| city| location| region)?$/,
    /^(?:delivery|shipping|destination|customer|order) (?:location|branch|zone|region|area)$/,
    /^(?:order|customer|delivery|shipping|destination|consignee|buyer) city$/,
    /^(?:city|region|location|market|country|zone|area|customer id|customer code)$/,
  ],
  stock: [
    /^(?:(?:available|current|opening|closing|on hand|in|balance|total|warehouse|store|remaining) )?(?:stock|inventory)(?: on hand| available| level| balance| in units| in pcs| quantity| qty| units)?$/,
    /^(?:on hand|available|ready|supply|capacity|available capacity|remaining)(?: units| quantity| qty| stock)?$/,
    /^(?:quantity|qty|units) (?:available|on hand|in stock)$/,
  ],
  demand: [
    /^(?:(?:customer|store|total|product|monthly|daily|weekly|estimated|forecast|net) )?(?:demand|required)(?: in)?(?: units| qty| quantity| pcs| pieces)?$/,
    /^(?:(?:total|net|customer|ordered|order|item|product|sale|sales|sold|purchase|purchased|requested|shipped|dispatch|shipment|delivered|requested order) )*(?:qty|quantity|quantities|units|pieces|pcs)(?: ordered| shipped| requested| sold| demanded| required| delivered| purchased| per order| in pcs| in units| units| pcs| pieces)?$/,
    /^(?:order count|number of units|no of units|number of items|sales volume|order volume|order size|requested amount in units)$/,
  ],
  cost: [
    /^(?:(?:shipping|ship|delivery|transport|transportation|logistics|courier|freight|dispatch) )?(?:cost|rate|charge|charges|fee|fees|freight) (?:per )?(?:unit|item|piece|pc)$/,
    /^(?:unit )?(?:shipping|ship|transport|transportation|courier|logistics|delivery|freight|dispatch)(?: cost| price| rate| fee| fees| charge| charges)$/,
    /^(?:freight|cost|unit freight|unit cost)$/,
  ],
  time: [
    /^(?=.*\b(?:shipping|delivery|transit|lead|shipment|transport|dispatch)\b)(?=.*\b(?:days?|time|duration)\b)(?!.*\b(?:date|late|delay|hours?|minutes?|scheduled|expected|planned|target)\b).+$/,
    /^(?=.*\b(?:shipping|delivery|transit|lead|shipment|transport|dispatch)\b)(?=.*\bdays?\b)(?!.*\b(?:late|delay|hours?|minutes?)\b).+$/,
    /^(?:days|days taken|leadtime|duration days|eta days|tat days)$/,
  ],
  currency: [/^(?:(?:shipping|cost|freight) )?currency(?: code)?$/],
};
export function guess(columns, sample = []) {
  const available = columns.map((name) => ({ name, label: key(name) }));
  const selected = new Set();
  const rows = sample.slice(0, 80);
  const mapping = {};
  for (const [field, patterns] of Object.entries(rules)) {
    const numeric = ["demand", "stock", "cost", "time"].includes(field);
    let best = null,
      score = 0;
    for (const { name, label } of available) {
      if (selected.has(name)) continue;
      let text = label;
      if (field === "cost") text = text.replace(/\s+(?:in )?(?:inr|usd|eur|gbp|rs|rupees)$/, "");
      if (field === "demand" || field === "stock")
        text = text.replace(/\s+(?:in )?(?:pcs|pieces|units)$/, "");
      const index = patterns.findIndex((pattern) => pattern.test(text));
      if (index < 0) continue;
      const values = rows.map((row) => row[name]).filter((x) => clean(x));
      const count = numeric ? values.filter((v) => number(v) !== null).length : values.length;
      const rank =
        patterns.length - index + (rows.length ? count / rows.length : 0) + (count ? 5 : 0);
      if (rank > score) {
        best = name;
        score = rank;
      }
    }
    mapping[field] = best;
    if (best) selected.add(best);
  }
  return mapping;
}

function group(name) {
  return {
    name,
    warehouses: new Map(),
    stores: new Map(),
    routes: new Map(),
    notes: new Set(),
    rows: 0,
  };
}
function collect(raw, ctx) {
  const { mapping: m, mode, groups } = ctx;
  if (ctx.status && ["canceled", "cancelled", "suspected fraud"].includes(key(raw[ctx.status]))) {
    ctx.excluded++;
    ctx.skipped++;
    return;
  }
  // Row counts are a planning proxy when no quantity was supplied.
  // Never turn an explicit zero, a return or an invalid number into an order.
  const missingQuantity = !m.demand || !clean(raw[m.demand]);
  const q = missingQuantity ? 1 : number(raw[m.demand]);
  if (!q || !Number.isSafeInteger(q)) {
    ctx.skipped++;
    return;
  }
  const item = m.product && clean(raw[m.product]);
  const origin = m.warehouse && clean(raw[m.warehouse]);
  const destination = m.store && clean(raw[m.store]);
  const product = item || (m.product ? "Unspecified product" : "All items");
  const from = origin || (m.warehouse ? "Unspecified origin" : "Supply point");
  const to = destination || (m.store ? "Unspecified destination" : "All destinations");
  if (!groups.has(product)) groups.set(product, group(product));
  const p = groups.get(product);
  if (m.demand && missingQuantity)
    p.notes.add(
      "A blank quantity counts as one request. Check the source file before using this estimate.",
    );
  if ((m.product && !item) || (m.warehouse && !origin) || (m.store && !destination))
    p.notes.add("Blank product or location cells are grouped under Unspecified.");
  if (item && !p.rows && ctx.itemLabel) {
    const label = clean(raw[ctx.itemLabel]);
    if (label && label !== product) p.name = label + " · " + product;
  }
  p.rows++;
  const stock = m.stock ? number(raw[m.stock]) : null;
  const w = p.warehouses.get(from) || { name: from, volume: 0, stock: null };
  w.volume += q;
  if (stock !== null) {
    if (!Number.isSafeInteger(stock)) throw new Error("Please express stock in whole units.");
    if (w.stock !== null && w.stock !== stock)
      p.notes.add("Stock changed within a location. The last recorded value is used.");
    w.stock = stock;
  }
  p.warehouses.set(from, w);
  const prev = p.stores.get(to) || 0;
  if (mode === "snapshot" && prev && prev !== q)
    p.notes.add(
      "Store totals vary. Using the last total. Choose order rows under Edit columns if each row is a sale.",
    );
  p.stores.set(to, mode === "orders" ? prev + q : q);
  const id = JSON.stringify([from, to]);
  let r = p.routes.get(id);
  if (!r) {
    r = { from, to, amount: 0, costUnits: 0, duration: 0, dayUnits: 0 };
    p.routes.set(id, r);
  }
  const c = m.cost ? number(raw[m.cost]) : null;
  const t = m.time ? number(raw[m.time]) : null;
  if (c !== null) {
    const sym = { "₹": "INR", $: "USD", "€": "EUR", "£": "GBP" }[clean(raw[m.cost])[0]];
    const code = (m.currency && clean(raw[m.currency]).toUpperCase()) || sym || null;
    if (
      code &&
      (!/^[A-Z]{3}$/.test(code) || (sym && sym !== code) || (ctx.currency && ctx.currency !== code))
    )
      throw new Error(
        "Use one currency at a time or clear the rate column to compare cost points.",
      );
    if (code) ctx.currency = code;
    r.amount += q * c;
    r.costUnits += q;
  }
  if (t !== null) {
    r.duration += q * t;
    r.dayUnits += q;
  }
}

function summarize(p, mapping) {
  const stores = Array.from(p.stores, ([name, demand]) => ({ name, demand })).sort(
    (a, b) => b.demand - a.demand,
  );
  const totalDemand = total(stores.map((s) => s.demand));
  const raw = [...p.warehouses.values()];
  const volume = total(raw.map((w) => w.volume));
  const estimated = raw.some((w) => w.stock === null);
  const warehouses = raw
    .map((w) => ({
      name: w.name,
      supply: w.stock ?? Math.ceil(totalDemand * (w.volume / volume) * 1.15),
      estimated: w.stock === null,
    }))
    .sort((a, b) => b.supply - a.supply);
  const totalSupply = total(warehouses.map((w) => w.supply));
  const service = serviceName.test(key(mapping.warehouse));
  if (!mapping.product)
    p.notes.add("No product field. The file is treated as a single item group.");
  if (!mapping.demand)
    p.notes.add(
      "No quantity column selected. Each included row counts as one request, not a measured quantity. Use Edit columns to choose a quantity field.",
    );
  if (!mapping.warehouse)
    p.notes.add("No origin field. A single supply point represents the file.");
  if (!mapping.store) p.notes.add("All orders share one destination group.");
  if (service) p.notes.add("Shipping services are compared as delivery options.");
  if (estimated)
    p.notes.add(
      "Missing capacity is estimated from each option’s share of demand plus a 15% buffer.",
    );
  if (
    [
      "shipping cost",
      "delivery cost",
      "transport cost",
      "cost",
      "shipping charges",
      "freight",
      "transportation cost",
    ].includes(key(mapping.cost))
  )
    p.notes.add("Cost is treated as a per-unit shipping rate.");
  return {
    name: p.name,
    rows: p.rows,
    warehouses,
    stores,
    totalSupply,
    totalDemand,
    estimated,
    service,
    surplus: Math.max(0, totalSupply - totalDemand),
    shortage: Math.max(0, totalDemand - totalSupply),
    observations: p.routes,
    notes: [...p.notes],
  };
}

function rollup(items, field, limit, label) {
  if (items.length <= limit) return { items, map: (x) => x };
  const first = items.slice(0, limit - 1);
  const keep = new Set(first.map((x) => x.name));
  let rest = "Other " + label + " (" + (items.length - first.length) + ")";
  while (keep.has(rest)) rest += "*";
  return {
    items: [...first, { name: rest, [field]: total(items.slice(limit - 1).map((x) => x[field])) }],
    map: (x) => (keep.has(x) ? x : rest),
  };
}

// Allocate limited stock proportionally. The remainder goes to the largest fractions.
function targets(stores, capacity) {
  const demand = total(stores.map((s) => s.demand));
  if (capacity >= demand) return stores;
  const fractional = stores.map((s) => (s.demand / demand) * capacity);
  const qty = fractional.map(Math.floor);
  let left = capacity - total(qty);
  const order = stores
    .map((_, i) => i)
    .sort((i, j) => fractional[j] - qty[j] - (fractional[i] - qty[i]));
  for (const i of order) {
    if (left <= 0) break;
    qty[i]++;
    left--;
  }
  return stores.map((s, i) => ({ ...s, demand: qty[i] })).filter((s) => s.demand > 0);
}

export function makePlan(report, p) {
  if (!p) return {};
  if (!p.totalSupply)
    return {
      reason:
        "This product has zero available stock. Choose another product or update the inventory.",
    };
  const notes = [...p.notes];
  const sources = rollup(
    p.warehouses.filter((w) => w.supply > 0),
    "supply",
    12,
    "origins",
  );
  const destinations = rollup(p.stores, "demand", 32, "destinations");
  const warehouses = sources.items;
  const stores = targets(destinations.items, p.totalSupply);
  if (
    sources.items.length < p.warehouses.filter((w) => w.supply > 0).length ||
    destinations.items.length < p.stores.length
  )
    notes.push(
      "Small locations are grouped under Other to keep the live search fast. Their quantities are included.",
    );
  const stats = new Map();
  function add(id, r) {
    let x = stats.get(id);
    if (!x) {
      x = { amount: 0, costUnits: 0, duration: 0, dayUnits: 0 };
      stats.set(id, x);
    }
    for (const field of ["amount", "costUnits", "duration", "dayUnits"]) x[field] += r[field];
  }
  for (const r of p.observations.values()) {
    const a = sources.map(r.from),
      b = destinations.map(r.to);
    add(JSON.stringify([a, b]), r);
    add(JSON.stringify([a]), r);
    add("overall", r);
  }
  const all = stats.get("overall");
  const costMatrix = [],
    timeMatrix = [];
  let estimatedPairs = 0;
  for (const w of warehouses) {
    const costs = [],
      days = [];
    const origin = stats.get(JSON.stringify([w.name]));
    for (const s of stores) {
      const pair = stats.get(JSON.stringify([w.name, s.name]));
      if (!pair?.costUnits || !pair?.dayUnits) estimatedPairs++;
      const times = [pair, origin, all].find((x) => x?.dayUnits);
      const prices = [pair, origin, all].find((x) => x?.costUnits);
      const t = times ? times.duration / times.dayUnits : 3;
      const c = prices ? prices.amount / prices.costUnits : 10 + 20 / (1 + t);
      days.push(round(t));
      costs.push(round(c));
    }
    costMatrix.push(costs);
    timeMatrix.push(days);
  }
  if (warehouses.length === 1)
    notes.push(
      "Only one option has capacity. The plan can allocate units but cannot compare alternative sources.",
    );
  if (!all.costUnits)
    notes.push(
      "No freight rates. Illustrative cost points per unit = 10 + 20 / (1 + delivery days).",
    );
  if (!all.dayUnits) notes.push("Missing delivery times use an illustrative three days.");
  if (
    (estimatedPairs &&
      [...p.observations.values()].some(
        (r) => (all.dayUnits && !r.dayUnits) || (all.costUnits && !r.costUnits),
      )) ||
    p.observations.size < p.stores.length * p.warehouses.size
  )
    notes.push(
      "Missing route values use quantity-weighted averages by origin, then by product. Unobserved routes are hypothetical.",
    );
  if (p.shortage)
    notes.push(
      "Available units are shared in proportion to demand. Unfilled units remain visible.",
    );
  const currency = all.costUnits ? report.stats.currency : null;
  if (all.costUnits && !currency)
    notes.push("No currency specified. Costs use the file’s own units.");
  return {
    plan: { warehouses, stores, costMatrix, timeMatrix },
    notes,
    currency,
    points: !all.costUnits,
    estimatedPairs,
  };
}

export const tick = () => new Promise((resolve) => setTimeout(resolve, 40));
export async function readOrders(file, settings, update, signal) {
  const ctx = { groups: new Map(), skipped: 0, excluded: 0, currency: null };
  let rows = 0,
    source;
  const csv = /\.csv$/i.test(file.name);
  const format = csv ? "CSV" : file.name.split(".").pop().toUpperCase();
  const process = (batch, headers) => {
    signal.throwIfAborted();
    if (!source) {
      const columns = headers.filter((h) => clean(h) && h !== "__parsed_extra");
      const mapping = settings?.mapping || guess(columns, batch);
      const mode = !mapping.demand
        ? "orders"
        : settings?.mode ||
          (/^(demand|demand units|required quantity|required units)$/.test(key(mapping.demand))
            ? "snapshot"
            : "orders");
      const itemLabel = itemID.test(key(mapping.product))
        ? columns.find(
            (c) =>
              c !== mapping.product &&
              itemName.test(key(c)) &&
              / (name|description|title)$/.test(key(c)),
          ) || columns.find((c) => c !== mapping.product && itemName.test(key(c)))
        : null;
      const status =
        columns.find((c) => key(c) === "order status") ||
        columns.find((c) =>
          /^(?:(?:order|shipping|shipment|transaction|fulfillment|delivery) )?status$/.test(key(c)),
        );
      Object.assign(ctx, { mapping, mode, status, itemLabel });
      const examples = new Map(
        columns.map((h) => [h, clean(batch.find((row) => clean(row[h]))?.[h]).slice(0, 64)]),
      );
      source = { file, name: file.name, format, columns, examples, mapping, mode };
      update({ stage: "Matching columns", source, rows: 0 });
    }
    for (const row of batch) {
      rows++;
      if (row.__parsed_extra || !Object.values(row).some((value) => clean(value))) ctx.skipped++;
      else collect(row, ctx);
    }
    update({ stage: "Preparing products and routes", source, rows, skipped: ctx.skipped });
  };
  update({ stage: "Reading your file", rows: 0 });
  await tick();
  signal.throwIfAborted();
  if (csv) {
    // Some spreadsheet exports use Windows-1252 instead of UTF-8.
    const { default: Papa } = await import("papaparse");
    const sample = await file.slice(0, 65536).arrayBuffer();
    let encoding = "UTF-8";
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(sample, { stream: true });
    } catch {
      encoding = "windows-1252";
    }
    await new Promise((resolve, reject) => {
      let failed = false;
      Papa.parse(file, {
        header: true,
        skipEmptyLines: "greedy",
        chunkSize: 1024 * 1024,
        encoding,
        chunk(result, parser) {
          try {
            if (result.errors.some((e) => e.code === "MissingQuotes"))
              throw new Error("The CSV has an unclosed quote. Save it again as CSV.");
            process(result.data, result.meta.fields || []);
          } catch (e) {
            failed = true;
            parser.abort();
            reject(e);
          }
        },
        error: reject,
        complete() {
          if (!failed) resolve();
        },
      });
    });
  } else {
    const { rawRows } = await parseUniversalFile(file);
    const keys = new Set();
    for (const row of rawRows) for (const k of Object.keys(row)) keys.add(k);
    const headers = [...keys];
    for (let i = 0; i < rawRows.length; i += 8000) {
      process(rawRows.slice(i, i + 8000), headers);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  if (!source || !rows) throw new Error("No data rows found. Check your file and headings.");
  update({ stage: "Calculating demand and capacity", source, rows, skipped: ctx.skipped });
  await tick();
  signal.throwIfAborted();
  const products = Array.from(ctx.groups.values(), (g) => summarize(g, ctx.mapping));
  if (!products.length)
    throw new Error(
      "No usable rows remain. Check for canceled orders, empty rows or invalid quantities.",
    );
  const stats = {
    validRowsCount: rows - ctx.skipped,
    excluded: ctx.excluded,
    rawRowsCount: rows,
    skipped: ctx.skipped,
    currency: ctx.currency,
    detectedColumns: ctx.mapping,
    demandMode: ctx.mode,
    productCount: products.length,
    totalDemand: total(products.map((p) => p.totalDemand)),
  };
  return { source: { ...source, rows }, report: { products, stats } };
}