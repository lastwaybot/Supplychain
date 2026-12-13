import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function sanitizeCsvCell(value) {
  const text = String(value ?? "");
  return /^(?:[\t\r\n]|[\s\u200B]*[=+@\-＝＋＠－])/u.test(text) ? "'" + text : text;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const count = (n) => n.toLocaleString("en-US");
function getCurrency(code) {
  const normalized = String(code ?? "")
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) return null;
  if (Intl.supportedValuesOf && !Intl.supportedValuesOf("currency").includes(normalized))
    return null;
  return normalized;
}

const days = (value) => value.toFixed(2) + (value === 1 ? " day" : " days");

function SummaryCard({ title, value, detail }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-xs">
      <h3 className="text-sm text-muted-foreground">{title}</h3>
      <p className="mt-2 break-words text-xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function Comparison({ title, original, planned, format }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Reference {format(original)} · New plan {format(planned)}
      </p>
      <div className="mt-3 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={[{ original, planned }]} barGap={12}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis hide />
            <YAxis
              width={52}
              tickFormatter={(value) => compact.format(value)}
              tick={{ fontSize: 11 }}
            />
            <Tooltip labelFormatter={() => title} formatter={format} />
            <Legend />
            <Bar dataKey="original" name="Reference plan" fill="var(--chart-3)" maxBarSize={65} />
            <Bar dataKey="planned" name="New plan" fill="var(--chart-1)" maxBarSize={65} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function DashboardView({
  baseline,
  optimization,
  currency = "USD",
  productName = "",
  scenario = "",
  shortage = 0,
  points = false,
  service = false,
}) {
  const [query, setQuery] = useState("");
  const [exportError, setExportError] = useState("");
  const { metrics, dispatchPlan } = optimization;
  const code = useMemo(() => getCurrency(currency), [currency]);
  const unit = code || (points ? "cost points" : "cost units");
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", {
        ...(code ? { style: "currency", currency: code } : {}),
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    [code],
  );
  const money = (value) => formatter.format(value) + (code ? "" : " " + unit);
  const note = String(scenario || "").trim();

  const search = query.trim().toLowerCase();
  const routes = dispatchPlan.filter(
    (row) =>
      row.warehouse.toLowerCase().includes(search) || row.store.toLowerCase().includes(search),
  );

  const savings = Number((baseline.totalCost - metrics.totalCost).toFixed(2));
  const timeSaved = Number((baseline.avgDeliveryDays - metrics.avgDeliveryDays).toFixed(2));
  const demand = metrics.totalDemand + Math.max(0, Number(shortage) || 0);
  const shortfall = Math.max(0, demand - metrics.totalAllocated);
  const hasDemand = demand > 0;
  const covered = hasDemand ? Math.min(100, (100 * metrics.totalAllocated) / demand) : 0;
  const coverageLabel = shortfall > 0 && covered > 99.9 ? ">99.9%" : covered.toFixed(1) + "%";
  const hasRoutes = dispatchPlan.length > 0;

  let costDetail = "Same cost as the reference plan";
  if (savings !== 0) {
    const direction = savings > 0 ? "lower" : "higher";
    const percent =
      baseline.totalCost > 0
        ? ((Math.abs(savings) / baseline.totalCost) * 100).toFixed(2) + "% "
        : "";
    costDetail = "Cost is " + percent + direction + " than the reference plan";
  }

  let timeDetail = "Same average delivery time";
  if (timeSaved !== 0) {
    timeDetail =
      days(Math.abs(timeSaved)) + (timeSaved > 0 ? " faster on average" : " slower on average");
  }

  async function downloadPlan() {
    setExportError("");
    try {
      const Papa = (await import("papaparse")).default;
      const csv = Papa.unparse(
        dispatchPlan.map((row) => ({
          Product: sanitizeCsvCell(productName),
          Scenario: sanitizeCsvCell(note || "Calculated from uploaded values"),
          "Cost basis": unit,
          "Total units requested": demand,
          "Unfilled units": shortfall,
          [service ? "Shipping mode" : "Warehouse"]: sanitizeCsvCell(row.warehouse),
          Destination: sanitizeCsvCell(row.store),
          "Allocated Units": row.units,
          ["Unit Cost (" + unit + ")"]: row.unitCost.toFixed(2),
          ["Total Cost (" + unit + ")"]: row.totalCost.toFixed(2),
          "Delivery Days": row.deliveryDays.toFixed(2),
        })),
      );
      const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "supplychainx-delivery-plan.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError("Could not download the plan. Please try again.");
    }
  }

  return (
    <section className="min-w-0 space-y-5" aria-label="Delivery recommendations">
      <div className="space-y-1 rounded-xl border bg-card p-4 text-sm">
        <h3 className="font-semibold">
          {note ? "Scenario estimates" : "Plan comparison"}
          {productName ? " · " + productName : ""}
        </h3>
        {note && <p className="text-warning">{note}</p>}
        <p className="text-muted-foreground">
          Savings compare the new plan with a calculated reference plan for the same allocated
          quantity. Costs use {unit}.
        </p>
      </div>
      {shortfall > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-warning/50 bg-warning-muted p-4 text-warning"
        >
          {count(shortfall)} {shortfall === 1 ? "unit remains" : "units remain"} unfilled. Costs and
          times cover only the allocated units.
        </p>
      )}

      {!hasDemand && (
        <p role="status">No demand was recorded. Check the quantities in your file.</p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Estimated delivery cost"
          value={money(metrics.totalCost)}
          detail={"Computed reference " + money(baseline.totalCost)}
        />
        <SummaryCard
          title={savings < 0 ? "Extra cost" : "Estimated savings"}
          value={money(Math.abs(savings))}
          detail={costDetail}
        />
        <SummaryCard
          title="Average delivery time"
          value={hasRoutes ? days(metrics.avgDeliveryDays) : "—"}
          detail={hasRoutes ? timeDetail : "No deliveries scheduled"}
        />
        <SummaryCard
          title="Demand covered"
          value={hasDemand ? coverageLabel : "—"}
          detail={count(metrics.totalAllocated) + " of " + count(demand) + " units allocated"}
        />
      </div>

      {hasRoutes && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Comparison
            title={"Delivery cost (" + unit + ")"}
            original={baseline.totalCost}
            planned={metrics.totalCost}
            format={money}
          />
          <Comparison
            title="Average delivery time (days)"
            original={baseline.avgDeliveryDays}
            planned={metrics.avgDeliveryDays}
            format={days}
          />
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-lg font-semibold">What to send and where</h2>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Showing {routes.length} of {dispatchPlan.length} routes
            </p>
          </div>
          <button
            type="button"
            disabled={!hasRoutes}
            onClick={downloadPlan}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download all routes (CSV)
          </button>
        </div>

        {exportError && (
          <p role="alert" className="px-5 pb-3 text-destructive">
            {exportError}
          </p>
        )}

        <div className="relative mx-5 mb-4">
          <Search
            className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search routes"
            placeholder="Search routes"
            className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-3 text-sm"
          />
        </div>

        <div
          className="max-h-96 overflow-x-auto overflow-y-auto"
          tabIndex={0}
          role="region"
          aria-label="Shipment routes"
        >
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="sticky top-0 z-10 bg-muted text-muted-foreground">
              <tr>
                <th className="p-3">{service ? "Service" : "Send from"}</th>
                <th className="p-3">Deliver to</th>
                <th className="p-3 text-right">Units to send</th>
                <th className="p-3 text-right">Cost per unit</th>
                <th className="p-3 text-right">Route cost</th>
                <th className="p-3 text-right">Delivery time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {routes.map((row, index) => (
                <tr key={[row.warehouse, row.store, index].join("-")} className="hover:bg-muted/40">
                  <td className="p-3">{row.warehouse}</td>
                  <td className="p-3">{row.store}</td>
                  <td className="p-3 text-right font-semibold">{row.units.toLocaleString()}</td>
                  <td className="p-3 text-right">{money(row.unitCost)}</td>
                  <td className="p-3 text-right font-semibold">{money(row.totalCost)}</td>
                  <td className="whitespace-nowrap p-3 text-right">{days(row.deliveryDays)}</td>
                </tr>
              ))}
              {routes.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    {hasRoutes
                      ? "No matching routes. Try another location."
                      : "No shipments planned."}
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