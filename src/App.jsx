import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import ControlSidebar from "./components/ControlSidebar.jsx";
import Navbar from "./components/Navbar.jsx";
import FileUploadAndPreprocess from "./components/FileUploadAndPreprocess.jsx";
import { makePlan, tick } from "./engine/dataPreprocessor.js";
import { solveBaseline } from "./engine/baselineSolver.js";
import { runGeneticOptimizationLive } from "./engine/geneticOptimizer.js";

const DashboardView = lazy(() => import("./components/DashboardView.jsx"));
const GENERATIONS = 120;
const POPULATION_SIZE = 80;

function checkAllocation(plan, allocation) {
  const byStore = plan.stores.map(() => 0);
  if (!Array.isArray(allocation) || allocation.length !== plan.warehouses.length) return false;
  for (const [i, w] of plan.warehouses.entries()) {
    const row = allocation[i];
    if (!Array.isArray(row) || row.length !== byStore.length) return false;
    let sent = 0;
    for (const [j, qty] of row.entries()) {
      if (!Number.isSafeInteger(qty) || qty < 0) return false;
      sent += qty;
      byStore[j] += qty;
    }
    if (sent > w.supply) return false;
  }
  return byStore.every((n, i) => n === plan.stores[i].demand);
}

function Progress({ trace, baseline, busy, cancel, unit }) {
  const current = trace.at(-1);
  const format = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const first = trace[0]?.bestFitness || 0;
  const change = first - (current?.bestFitness || 0);
  const points = trace
    .map((t, i) =>
      [
        (i * 500) / Math.max(1, trace.length - 1),
        change > 0 ? 52 - (46 * (first - t.bestFitness)) / change : 28,
      ].join(","),
    )
    .join(" ");
  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold">
          {!baseline
            ? "Building reference plan"
            : busy
              ? "Comparing delivery plans"
              : "Search complete"}
        </h2>
        {busy && (
          <button type="button" className="text-sm text-primary" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Each generation scores {POPULATION_SIZE} allocations. The search selects strong plans,
        combines their routes and tests small changes.
      </p>
      {baseline && (
        <p className="mt-2 text-sm text-muted-foreground">
          Reference plan · {format(baseline.totalCost)} {unit} · {baseline.avgDeliveryDays} days
        </p>
      )}
      <div role="status" className="mt-4 flex flex-wrap justify-between gap-2 text-sm font-medium">
        <span>
          Genetic algorithm · Generation {current?.generation || 0} / {GENERATIONS}
        </span>
        <span className="text-primary">
          {((current?.generation || 0) * POPULATION_SIZE).toLocaleString("en-US")} plans evaluated
        </span>
      </div>
      <progress
        aria-label="Generation progress"
        max={GENERATIONS}
        value={current?.generation || 0}
        className="mt-2 h-2.5 w-full accent-primary"
      />
      {current && (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              ["Best plan cost", format(current.totalCost) + " " + unit],
              ["Average delivery", current.avgDeliveryDays + " days"],
              ["Score · lower is better", current.bestFitness.toFixed(4)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 text-sm">
            <p className="mt-2 text-xs text-muted-foreground">
              Improvement in best score since generation 1 · {change.toFixed(4)}. A flat line means
              no better score was found in that interval.
            </p>
            <svg
              viewBox="0 0 500 58"
              preserveAspectRatio="none"
              className="my-2 h-16 w-full text-primary"
              aria-hidden="true"
            >
              <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </div>
          <details className="mt-3 text-sm">
            <summary className="font-medium text-primary">View search history</summary>
            <div className="max-h-52 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    {["Generation", "Score", "Cost", "Days"].map((c) => (
                      <th key={c} className="p-2">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...trace].reverse().map((t) => (
                    <tr key={t.generation}>
                      {[t.generation, t.bestFitness, format(t.totalCost), t.avgDeliveryDays].map(
                        (v, i) => (
                          <td className="p-2" key={i}>
                            {v}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
export default function App() {
  const [report, setReport] = useState(null);
  const [selected, setSelected] = useState(0);
  const [weight, setWeight] = useState(50);
  const [runState, setRunState] = useState(null);
  const pending = useRef(null);
  const resultsRef = useRef(null);
  const product = report?.products[selected];
  const {
    plan,
    reason,
    notes = [],
    currency = null,
    points,
  } = useMemo(() => makePlan(report, product), [report, product]);
  const { busy = false, baseline, optimization, trace = [], error } = runState || {};
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (busy) resultsRef.current?.scrollIntoView({ block: "start" });
  }, [busy]);
  function invalidate() {
    pending.current?.abort();
    pending.current = null;
    setRunState(null);
  }
  function changeReport(next) {
    invalidate();
    setReport(next);
    setSelected(0);
  }
  async function run() {
    if (!plan || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setRunState({ busy: true });
    try {
      await tick();
      signal.throwIfAborted();
      const base = solveBaseline(plan);
      setRunState({ busy: true, baseline: base, trace: [] });
      await tick();
      signal.throwIfAborted();
      const result = await runGeneticOptimizationLive(
        {
          ...plan,
          baseline: base,
          costWeight: weight,
          generations: GENERATIONS,
          populationSize: POPULATION_SIZE,
        },
        (metric, batch) => {
          if (!signal.aborted)
            setRunState((s) => ({ ...s, trace: [...s.trace, ...(batch || [metric])] }));
        },
        signal,
      );
      signal.throwIfAborted();
      if (!checkAllocation(plan, result.bestAllocation))
        throw new Error("This plan exceeded the available capacity. Check your data.");
      setRunState({
        busy: false,
        trace: result.convergenceHistory,
        baseline: base,
        optimization: result,
      });
    } catch (err) {
      if (!signal.aborted) setRunState({ error: err.message || "Could not generate this plan." });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar step={optimization ? 3 : plan ? 2 : 1} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Delivery Planning</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload orders, select a priority and compare your plan with a reference allocation.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
            <FileUploadAndPreprocess
              report={report}
              onReport={changeReport}
              selected={selected}
              onSelect={(index) => {
                invalidate();
                setSelected(index);
              }}
              reason={reason}
              notes={notes}
            />
            {runState && (
              <div
                ref={resultsRef}
                className="scroll-mt-28 min-h-[calc(100vh-7rem)] space-y-4 [&_.recharts-responsive-container]:overflow-clip"
              >
                {error ? (
                  <p role="alert" className="rounded-xl border bg-card p-4 text-destructive">
                    {error}
                  </p>
                ) : (
                  <Progress
                    trace={trace}
                    baseline={baseline}
                    busy={busy}
                    cancel={invalidate}
                    unit={currency || (points ? "points" : "cost units")}
                  />
                )}
                {optimization && (
                  <Suspense fallback={<p role="status">Loading results…</p>}>
                    <DashboardView
                      baseline={baseline}
                      optimization={optimization}
                      productName={product.name}
                      currency={currency}
                      points={points}
                      scenario={notes.join(" ")}
                      service={product.service}
                      shortage={product.shortage}
                    />
                  </Suspense>
                )}
              </div>
            )}
          </div>
          <div className="lg:col-span-4 xl:col-span-3">
            <ControlSidebar
              ready={Boolean(plan)}
              reviewed={Boolean(report)}
              busy={busy}
              weight={weight}
              onChange={(v) => {
                invalidate();
                setWeight(v);
              }}
              onRun={run}
            />
          </div>
        </div>
      </main>
    </div>
  );
}