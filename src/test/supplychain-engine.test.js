import { describe, expect, it } from "vitest";
import { parseStructuredText } from "../engine/universalFileParser.js";
import { preprocessSupplyChainData } from "../engine/dataPreprocessor.js";
import { solveBaseline } from "../engine/baselineSolver.js";
import { repairAllocation, runGeneticOptimization } from "../engine/geneticOptimizer.js";
import { sanitizeCsvCell } from "../engine/dispatchCsv.js";

const SAMPLE_ROWS = [
  { Warehouse: "Hub North", Store: "NYC", Quantity: 120, Shipping_Cost: 8.5, Delivery_Days: 2 },
  { Warehouse: "Hub North", Store: "Boston", Quantity: 90, Shipping_Cost: 6.0, Delivery_Days: 1 },
  { Warehouse: "Hub South", Store: "Miami", Quantity: 150, Shipping_Cost: 7.2, Delivery_Days: 2 },
  { Warehouse: "Hub South", Store: "NYC", Quantity: 80, Shipping_Cost: 14.5, Delivery_Days: 5 },
  { Warehouse: "Hub West", Store: "Chicago", Quantity: 110, Shipping_Cost: 9.0, Delivery_Days: 3 },
  { Warehouse: "Hub West", Store: "Boston", Quantity: 70, Shipping_Cost: 15.0, Delivery_Days: 6 },
  {
    Warehouse: "Hub Central",
    Store: "Chicago",
    Quantity: 100,
    Shipping_Cost: 5.5,
    Delivery_Days: 1,
  },
  { Warehouse: "Hub Central", Store: "Miami", Quantity: 60, Shipping_Cost: 11.0, Delivery_Days: 4 },
];

describe("SupplyChainX optimization engine", () => {
  it("parses pipe-delimited tabular text extracted from PDF/DOCX", () => {
    const text = [
      "Origin | Destination | Units | Cost | Days",
      "Hub A | Store 1 | 50 | 10.5 | 2",
      "Hub B | Store 2 | 75 | 8.0 | 3",
    ].join("\n");
    const { rawRows } = parseStructuredText(text);
    expect(rawRows).toHaveLength(2);
    expect(rawRows[0].Origin).toBe("Hub A");
    expect(rawRows[1].Destination).toBe("Store 2");
  });

  it("parses 2-column tables, skips repeated headers, and handles inline key-value records with missing quantity", () => {
    const twoCol = ["Warehouse,Store", "Hub A,Store 1", "Warehouse,Store", "Hub B,Store 2"].join(
      "\n",
    );
    const resTwoCol = parseStructuredText(twoCol);
    expect(resTwoCol.rawRows).toHaveLength(2);
    expect(resTwoCol.rawRows[0].Warehouse).toBe("Hub A");
    expect(resTwoCol.rawRows[1].Store).toBe("Store 2");

    const inlineKv = [
      "Warehouse: Hub East | Store: Boston",
      "Warehouse: Hub West | Store: Seattle",
    ].join("\n");
    const resKv = parseStructuredText(inlineKv);
    expect(resKv.rawRows).toHaveLength(2);
    expect(resKv.rawRows[0].Warehouse).toBe("Hub East");
    const processed = preprocessSupplyChainData(resKv.rawRows, "DOCX");
    expect(processed.stats.totalDemand).toBe(20);
  });

  it("escapes formula-looking cells in CSV exports", () => {
    expect(sanitizeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell("+cmd|'/C calc'!A0")).toBe("'+cmd|'/C calc'!A0");
    expect(sanitizeCsvCell("-10+20")).toBe("'-10+20");
    expect(sanitizeCsvCell("@RISK")).toBe("'@RISK");
    expect(sanitizeCsvCell("Hub North")).toBe("Hub North");
  });

  it("uses the explicit per-unit cost, preserves valid zeros, and skips zero-volume orders", () => {
    const processed = preprocessSupplyChainData([
      {
        Origin: "A",
        Destination: "B",
        Quantity: "1,200 units",
        cost_per_unit: 0,
        "Shipping Cost": 23,
        delivery_days: "0 days",
      },
      { Origin: "C", Destination: "D", Quantity: 0 },
    ]);
    expect(processed.stats.validRowsCount).toBe(1);
    expect(processed.stats.totalDemand).toBe(1200);
    expect(processed.costMatrix).toEqual([[0]]);
    expect(processed.timeMatrix).toEqual([[0]]);
  });

  it("preprocesses raw rows into complete finite WxS matrices with 1.15x supply buffer", () => {
    const processed = preprocessSupplyChainData(SAMPLE_ROWS, "CSV");
    expect(processed.warehouses.length).toBe(4);
    expect(processed.stores.length).toBe(4);
    expect(processed.stats.totalSupply).toBeGreaterThanOrEqual(processed.stats.totalDemand);
    expect(processed.costMatrix.length).toBe(4);
    expect(processed.timeMatrix.length).toBe(4);
    for (let w = 0; w < 4; w++) {
      for (let s = 0; s < 4; s++) {
        expect(Number.isFinite(processed.costMatrix[w][s])).toBe(true);
        expect(Number.isFinite(processed.timeMatrix[w][s])).toBe(true);
      }
    }
  });

  it("repairs overflowing allocations to satisfy warehouse capacity and exact store demand", () => {
    const warehouses = [
      { id: "W1", name: "W1", supply: 100 },
      { id: "W2", name: "W2", supply: 100 },
    ];
    const stores = [
      { id: "S1", name: "S1", demand: 90 },
      { id: "S2", name: "S2", demand: 80 },
    ];
    const overflowing = [
      [90, 80], // 170 > 100 supply
      [0, 0],
    ];
    const repaired = repairAllocation(overflowing, warehouses, stores);
    expect(repaired[0][0] + repaired[0][1]).toBeLessThanOrEqual(100);
    expect(repaired[1][0] + repaired[1][1]).toBeLessThanOrEqual(100);
    expect(repaired[0][0] + repaired[1][0]).toBe(90);
    expect(repaired[0][1] + repaired[1][1]).toBe(80);
  });

  it("produces feasible GA dispatch plans with 100% demand conservation and finite comparable metrics", () => {
    const processed = preprocessSupplyChainData(SAMPLE_ROWS, "CSV");
    const baseline = solveBaseline(processed);
    const result = runGeneticOptimization({
      ...processed,
      baseline,
      costWeight: 70,
      generations: 60,
      populationSize: 40,
    });

    expect(result.convergenceHistory).toHaveLength(60);
    expect(result.metrics.fulfillmentRate).toBe(100);
    expect(Number.isFinite(result.metrics.totalCost)).toBe(true);
    expect(Number.isFinite(result.metrics.avgDeliveryDays)).toBe(true);
    expect(result.metrics.totalCost).toBeLessThanOrEqual(baseline.totalCost);

    for (let w = 0; w < processed.warehouses.length; w++) {
      const rowSum = result.bestAllocation[w].reduce((a, b) => a + b, 0);
      expect(rowSum).toBeLessThanOrEqual(processed.warehouses[w].supply);
    }
    for (let s = 0; s < processed.stores.length; s++) {
      const colSum = result.bestAllocation.reduce((sum, row) => sum + row[s], 0);
      expect(colSum).toBe(processed.stores[s].demand);
    }
  });
});
