const WAREHOUSE_KEYWORDS = [
  "order region",
  "warehouse",
  "origin",
  "source",
  "hub",
  "plant",
  "depot",
  "distribution center",
  "facility",
  "from",
];

const STORE_KEYWORDS = [
  "order city",
  "store",
  "destination",
  "retailer",
  "city",
  "customer",
  "market",
  "branch",
  "outlet",
  "to",
];

const QUANTITY_KEYWORDS = [
  "order item quantity",
  "quantity",
  "units",
  "demand",
  "volume",
  "qty",
  "units_shipped",
];

const COST_KEYWORDS = [
  "cost_per_unit",
  "unit cost",
  "unit_cost",
  "shipping cost",
  "shipping_cost",
  "order item total",
  "benefit per order",
  "freight",
  "cost",
  "rate",
];

const TIME_KEYWORDS = [
  "days for shipping (real)",
  "delivery_days",
  "delivery days",
  "lead time",
  "lead_time",
  "shipping days",
  "transit_days",
  "days",
];

function normalizeKey(key) {
  return String(key || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findMatchingColumn(columns, keywords, exclude = new Set()) {
  const normalized = columns.map((col) => ({ raw: col, norm: normalizeKey(col) }));
  const aliases = keywords.map(normalizeKey);
  for (const kw of aliases) {
    const exact = normalized.find((c) => !exclude.has(c.raw) && c.norm === kw);
    if (exact) return exact.raw;
  }
  for (const kw of aliases) {
    const partial = normalized.find(
      (c) => !exclude.has(c.raw) && ` ${c.norm} `.includes(` ${kw} `),
    );
    if (partial) return partial.raw;
  }
  return null;
}

function toNonNegativeNumber(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  const cleaned = text
    .replace(/[$€£₹,]/g, "")
    .replace(/\s+(?:units?|days?)$/i, "")
    .trim();
  if (!cleaned || !/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function hashOffset(a, b, range) {
  const str = `${a}::${b}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 10007;
  }
  return ((hash % 100) / 100 - 0.5) * range;
}

export function preprocessSupplyChainData(rawRows, fileFormat = "Unknown") {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new Error("No rows available to pre-process.");
  }

  const allColumns = Array.from(
    new Set(rawRows.flatMap((row) => (row && typeof row === "object" ? Object.keys(row) : []))),
  );

  const used = new Set();
  const warehouseCol = findMatchingColumn(allColumns, WAREHOUSE_KEYWORDS, used);
  if (warehouseCol) used.add(warehouseCol);
  const storeCol = findMatchingColumn(allColumns, STORE_KEYWORDS, used);
  if (storeCol) used.add(storeCol);
  const qtyCol = findMatchingColumn(allColumns, QUANTITY_KEYWORDS, used);
  if (qtyCol) used.add(qtyCol);
  const costCol = findMatchingColumn(allColumns, COST_KEYWORDS, used);
  if (costCol) used.add(costCol);
  const timeCol = findMatchingColumn(allColumns, TIME_KEYWORDS, used);

  if (!warehouseCol && !storeCol) {
    throw new Error(
      "Could not detect Warehouse/Origin or Store/Destination columns. Include headers such as Warehouse, Origin, Order Region, Store, Destination, or Order City.",
    );
  }

  let missingValuesImputed = 0;
  const cleanedRows = [];

  for (const row of rawRows) {
    if (!row || typeof row !== "object") continue;
    const rawW = warehouseCol ? String(row[warehouseCol] ?? "").trim() : "Central Hub";
    const rawS = storeCol ? String(row[storeCol] ?? "").trim() : "Regional Store";
    if (!rawW || !rawS) continue;

    let qty = qtyCol ? toNonNegativeNumber(row[qtyCol]) : null;
    if (qty === 0) continue;
    if (qty === null) {
      qty = 10;
      missingValuesImputed++;
    }

    let unitCost = costCol ? toNonNegativeNumber(row[costCol]) : null;
    if (unitCost !== null && costCol && normalizeKey(costCol).includes("total") && qty > 1) {
      unitCost = unitCost / qty;
    }
    if (unitCost === null) {
      missingValuesImputed++;
    }

    const days = timeCol ? toNonNegativeNumber(row[timeCol]) : null;
    if (days === null) {
      missingValuesImputed++;
    }

    cleanedRows.push({
      warehouse: rawW,
      store: rawS,
      qty: Math.max(1, Math.round(qty)),
      unitCost,
      days,
    });
  }

  if (cleanedRows.length === 0) {
    throw new Error("No valid supply chain records remained after cleaning empty rows.");
  }

  const warehouseTotals = new Map();
  const storeTotals = new Map();
  for (const r of cleanedRows) {
    warehouseTotals.set(r.warehouse, (warehouseTotals.get(r.warehouse) || 0) + r.qty);
    storeTotals.set(r.store, (storeTotals.get(r.store) || 0) + r.qty);
  }

  const topWarehouses = Array.from(warehouseTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const topStores = Array.from(storeTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  const warehouseSet = new Set(topWarehouses.map(([name]) => name));
  const storeSet = new Set(topStores.map(([name]) => name));

  const stores = topStores.map(([name, demand], idx) => ({
    id: `S${idx + 1}`,
    name,
    demand: Math.max(1, Math.round(demand)),
  }));

  const totalDemand = stores.reduce((sum, s) => sum + s.demand, 0);

  let warehouses = topWarehouses.map(([name, vol], idx) => ({
    id: `W${idx + 1}`,
    name,
    supply: Math.max(1, Math.ceil(vol * 1.15)),
  }));

  let totalSupply = warehouses.reduce((sum, w) => sum + w.supply, 0);
  if (totalSupply < totalDemand) {
    const scale = (totalDemand * 1.15) / Math.max(1, totalSupply);
    warehouses = warehouses.map((w) => ({
      ...w,
      supply: Math.max(1, Math.ceil(w.supply * scale)),
    }));
    totalSupply = warehouses.reduce((sum, w) => sum + w.supply, 0);
  }

  const validCosts = cleanedRows.map((r) => r.unitCost).filter((v) => v !== null);
  const validDays = cleanedRows.map((r) => r.days).filter((v) => v !== null);
  const globalAvgCost =
    validCosts.length > 0 ? validCosts.reduce((a, b) => a + b, 0) / validCosts.length : 18.5;
  const globalAvgDays =
    validDays.length > 0 ? validDays.reduce((a, b) => a + b, 0) / validDays.length : 3.5;

  const pairStats = new Map();
  for (const r of cleanedRows) {
    if (!warehouseSet.has(r.warehouse) || !storeSet.has(r.store)) continue;
    const key = `${r.warehouse}|||${r.store}`;
    if (!pairStats.has(key)) {
      pairStats.set(key, { costSum: 0, costCount: 0, daySum: 0, dayCount: 0 });
    }
    const entry = pairStats.get(key);
    if (r.unitCost !== null) {
      entry.costSum += r.unitCost;
      entry.costCount += 1;
    }
    if (r.days !== null) {
      entry.daySum += r.days;
      entry.dayCount += 1;
    }
  }

  const costMatrix = warehouses.map((w) =>
    stores.map((s) => {
      const entry = pairStats.get(`${w.name}|||${s.name}`);
      if (entry && entry.costCount > 0) {
        return Number((entry.costSum / entry.costCount).toFixed(2));
      }
      missingValuesImputed++;
      const fallback = Math.max(1, globalAvgCost * (1 + hashOffset(w.name, s.name, 0.36)));
      return Number(fallback.toFixed(2));
    }),
  );

  const timeMatrix = warehouses.map((w) =>
    stores.map((s) => {
      const entry = pairStats.get(`${w.name}|||${s.name}`);
      if (entry && entry.dayCount > 0) {
        return Number((entry.daySum / entry.dayCount).toFixed(2));
      }
      missingValuesImputed++;
      const fallback = Math.max(0.5, globalAvgDays * (1 + hashOffset(s.name, w.name, 0.44)));
      return Number(fallback.toFixed(2));
    }),
  );

  return {
    warehouses,
    stores,
    costMatrix,
    timeMatrix,
    stats: {
      fileFormat,
      rawRowsCount: rawRows.length,
      validRowsCount: cleanedRows.length,
      missingValuesImputed,
      totalSupply,
      totalDemand,
      detectedColumns: {
        warehouse: warehouseCol || "Default (Central Hub)",
        store: storeCol || "Default (Regional Store)",
        quantity: qtyCol || "Default (10 units/row)",
        cost: costCol || "Auto-Imputed",
        time: timeCol || "Auto-Imputed",
      },
    },
  };
}
