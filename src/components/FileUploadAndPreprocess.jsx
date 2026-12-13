import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Pencil,
  RotateCcw,
  UploadCloud,
} from "lucide-react";
import { readOrders } from "../engine/dataPreprocessor.js";

const fields = [
  ["product", "Product or SKU"],
  ["warehouse", "Warehouse or shipping mode"],
  ["store", "Destination"],
  ["stock", "Available stock"],
  ["demand", "Demand"],
  ["cost", "Shipping cost per unit"],
  ["time", "Delivery days"],
  ["currency", "Currency code"],
];

const accept = ".csv,.xlsx,.xls,.pdf,.docx,.json";
const sample = [
  "Product,Warehouse,Stock,Store,Demand,Shipping Cost Per Unit,Delivery Days,Currency",
  "Sugar,Pune,80,Mumbai,60,5,2,USD",
  "Sugar,Pune,80,Nashik,40,7,3,USD",
  "Sugar,Thane,40,Mumbai,60,6,1,USD",
  "Sugar,Thane,40,Nashik,40,4,1,USD",
  "Rice,Pune,100,Mumbai,150,5,2,USD",
].join("\r\n");
const fileUrl = "data:text/csv;charset=utf-8," + encodeURIComponent(sample);
const card = "min-w-0 rounded-xl border bg-card p-5 shadow-xs sm:p-6";
const fieldClass =
  "block min-h-11 w-full min-w-0 max-w-full truncate rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const secondary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted";
const format = (n) => n.toLocaleString("en-US");
const count = (n, label) => format(n) + " " + label + (n === 1 ? "" : "s");

function SampleLink() {
  return (
    <a
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
      href={fileUrl}
      download="SupplyChainX-sample.csv"
    >
      <Download aria-hidden="true" className="h-4 w-4" />
      Download Sample File
    </a>
  );
}

function Upload({ busy, name, error, open, load, reset }) {
  const [drag, setDrag] = useState(false);
  return (
    <div className={card}>
      <h2 className="text-lg font-semibold">Upload Your Business Data</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Upload your table or try a ready-to-run example.
      </p>
      <div
        className={`mt-5 flex flex-col items-center rounded-xl border-2 border-dashed px-5 py-9 text-center ${drag ? "border-primary bg-accent" : "border-border"}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
            setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!busy) load(e.dataTransfer.files[0]);
        }}
      >
        {busy ? (
          <>
            <Loader2 className="mb-3 h-9 w-9 animate-spin text-primary" aria-hidden="true" />
            <p role="status" className="max-w-full text-sm">
              {name}
            </p>
            <button type="button" onClick={reset} className="mt-4 text-sm font-medium text-primary">
              Cancel
            </button>
          </>
        ) : (
          <>
            <UploadCloud
              className="mb-3 h-14 w-14 rounded-full bg-accent p-3 text-primary"
              aria-hidden="true"
            />
            <p className="font-semibold">Drag and drop your file here</p>
            <p className="mt-1 text-sm text-muted-foreground">
              or select a file from your computer
            </p>
            <button type="button" onClick={open} className={primary + " mt-4"}>
              Choose File
            </button>
            <button
              type="button"
              className={secondary + " mt-3"}
              onClick={() =>
                load(new File([sample], "SupplyChainX-demo.csv", { type: "text/csv" }))
              }
            >
              Try Demo
            </button>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {accept.split(",").map((ext) => (
                <span
                  key={ext}
                  className="rounded-md border bg-card px-2 py-1 text-xs font-medium text-muted-foreground"
                >
                  {ext.slice(1).toUpperCase()}
                </span>
              ))}
            </div>
          </>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="mt-4 flex items-start gap-3 rounded-lg bg-muted p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold">What should your file contain?</h3>
          <p className="text-sm text-muted-foreground">
            Use a quantity or order count, plus products, locations or shipping modes. Stock,
            shipping rates and delivery days improve the comparison. Missing inputs are labeled as
            estimates.
          </p>
          <SampleLink />
        </div>
      </div>
    </div>
  );
}

function Locations({ rows, field, label }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border">
      <div className="max-h-60 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th className="p-3">{label}</th>
              <th className="p-3 text-right">{field === "supply" ? "Capacity" : "Demand"}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3">{r.name}</td>
                <td className="p-3 text-right font-semibold">{format(r[field])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Match({ source, apply, error }) {
  const [map, setMap] = useState(source.mapping);
  const [mode, setMode] = useState(source.mode);
  const [countRows, setCount] = useState(false);
  return (
    <div className={card}>
      <h2 className="font-semibold">Match your columns</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Choose a quantity column. Leave other fields empty if they are missing. Only use freight
        rates for the cost field.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {fields.map(([field, label]) => (
          <div key={field} className="min-w-0">
            <label className="block text-sm font-medium" htmlFor={"map-" + field}>
              {label}
            </label>
            <select
              className={fieldClass}
              id={"map-" + field}
              value={map[field] || ""}
              onChange={(e) => {
                const val = e.target.value;
                setMap({ ...map, [field]: val || null });
                if (field === "demand") {
                  setCount(false);
                  setMode(/demand|required/i.test(val) ? "snapshot" : "orders");
                }
              }}
            >
              <option value="">Not supplied</option>
              {source.columns.map((c) => (
                <option
                  key={c}
                  value={c}
                  disabled={c !== map[field] && Object.values(map).includes(c)}
                >
                  {c}
                </option>
              ))}
            </select>
            <p className="truncate text-xs text-muted-foreground">
              {map[field] && source.examples.get(map[field])}
            </p>
          </div>
        ))}
      </div>
      {map.demand ? (
        <label className="mt-4 block text-sm font-medium">
          Demand format
          <select
            className={fieldClass}
            id="demand-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="orders">Add quantities across order rows</option>
            <option value="snapshot">Use one total per product and store</option>
          </select>
        </label>
      ) : (
        <label className="mt-4 flex gap-2 text-sm">
          <input type="checkbox" checked={countRows} onChange={(e) => setCount(e.target.checked)} />
          Count each record as one request
        </label>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-warning">
          {error}
        </p>
      )}
      <button
        className={primary + " mt-4"}
        type="button"
        disabled={!map.demand && !countRows}
        onClick={() => apply({ mapping: map, mode, countRows })}
      >
        Confirm columns <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}

function Summary({ report, selected, onSelect, reason, notes, edit }) {
  const p = report.products[selected];
  const { validRowsCount, skipped, totalDemand, detectedColumns: col, demandMode } = report.stats;
  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Upload summary</h2>
        <button type="button" onClick={edit} className={secondary}>
          <Pencil className="h-4 w-4" />
          Edit columns
        </button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {format(validRowsCount)} rows processed · {format(skipped)} skipped ·{" "}
        {count(report.products.length, "product group")} · {format(totalDemand)} total units
      </p>
      {report.stats.excluded > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          Skipped rows include {format(report.stats.excluded)} marked canceled or suspected fraud.
        </p>
      )}
      <details className="my-3 rounded-lg border p-3 text-sm">
        <summary className="font-medium">View detected columns and preparation</summary>
        <dl className="mt-2 divide-y">
          {fields.map(([field, title]) => (
            <div key={field} className="grid grid-cols-2 gap-2 py-1">
              <dt>{title}</dt>
              <dd className="break-words">{col[field] || "Not supplied"}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-muted-foreground">
          {demandMode === "orders"
            ? "Demand sums order quantities."
            : "Repeated store totals count once."}{" "}
          Repeated location stock counts once. Delivery times and rates use quantity-weighted
          averages. Rows with missing identifiers or invalid quantities are skipped.
        </p>
      </details>
      <label className="mb-1 block text-sm font-semibold" htmlFor="selected-product">
        Select product
      </label>
      <select
        id="selected-product"
        className={fieldClass}
        value={selected}
        onChange={(e) => onSelect(Number(e.target.value))}
      >
        {report.products.map((item, i) => (
          <option key={i} value={i}>
            {item.name} · {format(item.totalDemand)} units
          </option>
        ))}
      </select>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [p.service ? "Services" : "Origins", p.warehouses.length],
          ["Destinations", p.stores.length],
          [p.estimated ? "Est. capacity" : "Stock", p.totalSupply],
          ["Demand", p.totalDemand],
        ].map(([label, n]) => (
          <div className="rounded-lg border bg-background p-3" key={label}>
            <h3 className="text-xs text-muted-foreground">{label}</h3>
            <p className="mt-1 text-lg font-semibold">{format(n)}</p>
          </div>
        ))}
      </div>
      <div className="my-4 space-y-2 text-sm" role="status">
        {notes.length > 0 && (
          <div className="rounded-lg bg-warning-muted p-3 text-warning">
            <strong>Planning assumptions</strong>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="rounded-lg bg-muted p-3">
          {reason ||
            (p.shortage
              ? `Plan for ${format(p.totalSupply)} units. ${format(p.shortage)} units will remain unfilled.`
              : `Ready to plan ${format(p.totalDemand)} units. Choose a priority and select Generate Plan.`)}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Locations
          rows={p.warehouses.map((w) => ({ ...w, id: w.name }))}
          field="supply"
          label={p.service ? "Service" : "Origin"}
        />
        <Locations
          rows={p.stores.map((s) => ({ ...s, id: s.name }))}
          field="demand"
          label="Destination"
        />
      </div>
    </div>
  );
}

export default function FileUploadAndPreprocess({
  report,
  onReport,
  selected,
  onSelect,
  reason,
  notes,
}) {
  const [source, setSource] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const input = useRef(null);
  const pending = useRef(null);
  const panel = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (source || status) panel.current?.scrollIntoView({ block: "start" });
  }, [source, report, Boolean(status)]);
  function reset() {
    pending.current?.abort();
    pending.current = null;
    setSource(null);
    setError("");
    setStatus("");
    onReport(null);
    if (input.current) input.current.value = "";
  }
  async function load(file, settings) {
    if (!file) return;
    reset();
    const controller = new AbortController();
    pending.current = controller;
    let info = null;
    try {
      const out = await readOrders(
        file,
        settings,
        (event) => {
          if (controller.signal.aborted) return;
          if (event.source) info = { ...event.source, rows: event.rows };
          setStatus(event.stage + " · " + (event.rows ? format(event.rows) + " rows" : file.name));
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setSource(out.source);
        onReport(out.report);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setSource(info);
        setError(err.message || "Check your file.");
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setStatus("");
      }
    }
  }
  return (
    <section ref={panel} className="scroll-mt-28 min-w-0 space-y-4" aria-label="Business data">
      <input
        type="file"
        className="hidden"
        accept={accept}
        ref={input}
        onChange={(e) => load(e.target.files?.[0])}
      />
      {!source ? (
        <Upload
          busy={!!status}
          name={status}
          error={error}
          reset={reset}
          open={() => input.current?.click()}
          load={load}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <div className="flex min-w-0 items-center gap-3">
              <FileSpreadsheet className="h-8 w-8 shrink-0 text-success" />
              <div className="min-w-0">
                <p className="truncate font-medium">{source.name}</p>
                <p className="text-xs text-muted-foreground">
                  {source.format} · {source.rows ? count(source.rows, "row") + " · " : ""}
                  {count(source.columns.length, "column")}
                </p>
              </div>
            </div>
            <button onClick={reset} className={secondary} type="button">
              <RotateCcw className="h-4 w-4" />
              Upload another file
            </button>
          </div>
          {report ? (
            <Summary
              report={report}
              selected={selected}
              onSelect={onSelect}
              reason={reason}
              notes={notes}
              edit={() => onReport(null)}
            />
          ) : (
            <Match
              source={source}
              error={error}
              apply={(settings) => load(source.file, settings)}
            />
          )}
        </>
      )}
    </section>
  );
}