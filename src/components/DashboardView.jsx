import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Route,
  Search,
  TrendingDown,
} from "lucide-react";

import { sanitizeCsvCell } from "../engine/dispatchCsv.js";

export default function DashboardView({ baseline, optimization }) {
  const [query, setQuery] = useState("");
  const { metrics, dispatchPlan, convergenceHistory } = optimization;

  const filteredPlan = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dispatchPlan;
    return dispatchPlan.filter(
      (row) => row.warehouse.toLowerCase().includes(q) || row.store.toLowerCase().includes(q),
    );
  }, [dispatchPlan, query]);

  const costComparisonData = [
    {
      metric: "Total Cost ($)",
      Baseline: baseline.totalCost,
      "SupplyChainX GA": metrics.totalCost,
    },
  ];

  const timeComparisonData = [
    {
      metric: "Avg Delivery (Days)",
      Baseline: baseline.avgDeliveryDays,
      "SupplyChainX GA": metrics.avgDeliveryDays,
    },
  ];

  const handleExportCsv = async () => {
    const Papa = (await import("papaparse")).default;
    const csv = Papa.unparse(
      dispatchPlan.map((row) => ({
        Warehouse: sanitizeCsvCell(row.warehouse),
        "Retail Store": sanitizeCsvCell(row.store),
        "Allocated Units": row.units,
        "Unit Cost ($)": row.unitCost.toFixed(2),
        "Total Cost ($)": row.totalCost.toFixed(2),
        "Delivery Days": row.deliveryDays.toFixed(2),
      })),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "supplychainx-optimized-dispatch-plan.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Optimized Total Cost</span>
            <DollarSign className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-tabular text-2xl font-bold text-foreground">
            $
            {metrics.totalCost.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-success-muted px-2 py-0.5 font-tabular font-semibold text-success">
              <TrendingDown className="h-3 w-3" />
              {metrics.costSavedPct >= 0
                ? `${metrics.costSavedPct}% saved`
                : `${Math.abs(metrics.costSavedPct)}% higher`}
            </span>
            <span className="text-muted-foreground">
              vs. ${baseline.totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Avg Delivery Time</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-tabular text-2xl font-bold text-foreground">
            {metrics.avgDeliveryDays.toFixed(2)} days
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-success-muted px-2 py-0.5 font-tabular font-semibold text-success">
              {metrics.timeSavedPct >= 0
                ? `${metrics.timeSavedPct}% faster`
                : `${Math.abs(metrics.timeSavedPct)}% slower`}
            </span>
            <span className="text-muted-foreground">
              vs. {baseline.avgDeliveryDays.toFixed(2)}d
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Demand Fulfillment</span>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </div>
          <p className="mt-2 font-tabular text-2xl font-bold text-foreground">
            {metrics.fulfillmentRate.toFixed(1)}%
          </p>
          <p className="mt-2 font-tabular text-xs text-muted-foreground">
            {metrics.totalAllocated.toLocaleString()} / {metrics.totalDemand.toLocaleString()} units
            allocated
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Active Routes</span>
            <Route className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-tabular text-2xl font-bold text-foreground">
            {metrics.activeRoutes}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Warehouse-to-store dispatch lanes</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-foreground">
            Baseline vs. SupplyChainX Optimized
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Before and after Genetic Algorithm dispatch optimization
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={costComparisonData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="metric"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Baseline" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="SupplyChainX GA" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={timeComparisonData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="metric"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Baseline" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="SupplyChainX GA" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-foreground">GA Fitness Convergence Curve</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Best multi-objective fitness score across {convergenceHistory.length} generations (lower
            is better)
          </p>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={convergenceHistory}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="generation"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="bestFitness"
                  name="Best Fitness"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Actionable Dispatch Plan</h3>
            <p className="text-xs text-muted-foreground">
              Showing {filteredPlan.length} of {dispatchPlan.length} active routes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter warehouse or store..."
                className="rounded-lg border border-input bg-background py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Download className="h-3.5 w-3.5" />
              Export Optimized Plan (CSV)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/60 text-muted-foreground">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Warehouse</th>
                <th className="px-5 py-2.5 font-semibold">Retail Store</th>
                <th className="px-5 py-2.5 text-right font-semibold">Allocated Units</th>
                <th className="px-5 py-2.5 text-right font-semibold">Unit Cost</th>
                <th className="px-5 py-2.5 text-right font-semibold">Total Cost</th>
                <th className="px-5 py-2.5 text-right font-semibold">Delivery Days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPlan.map((row, idx) => (
                <tr key={`${row.warehouse}-${row.store}-${idx}`} className="hover:bg-muted/30">
                  <td className="px-5 py-2.5 font-medium text-foreground">{row.warehouse}</td>
                  <td className="px-5 py-2.5 text-foreground">{row.store}</td>
                  <td className="px-5 py-2.5 text-right font-tabular font-semibold text-foreground">
                    {row.units.toLocaleString()}
                  </td>
                  <td className="px-5 py-2.5 text-right font-tabular text-muted-foreground">
                    ${row.unitCost.toFixed(2)}
                  </td>
                  <td className="px-5 py-2.5 text-right font-tabular font-semibold text-foreground">
                    $
                    {row.totalCost.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="px-5 py-2.5 text-right font-tabular text-muted-foreground">
                    {row.deliveryDays.toFixed(1)} d
                  </td>
                </tr>
              ))}
              {filteredPlan.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">
                    No dispatch routes match &ldquo;{query}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
