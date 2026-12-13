import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  UploadCloud,
} from "lucide-react";

const FORMAT_BADGES = [".CSV", ".XLSX", ".XLS", ".PDF", ".DOCX", ".JSON"];
const ACCEPT_ATTR = ".csv,.xlsx,.xls,.pdf,.docx,.json";

export default function FileUploadAndPreprocess({
  fileName,
  preprocessed,
  isParsing,
  error,
  onFileSelected,
  onReset,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) onFileSelected(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer?.files);
  };

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              1. Universal Supply Chain File Ingestion
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Upload any order log, shipment sheet, or dispatch table. All parsing and GA
              optimization run locally in your browser.
            </p>
          </div>
          {preprocessed && (
            <button
              type="button"
              onClick={() => {
                if (inputRef.current) inputRef.current.value = "";
                onReset();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset / Upload New File
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTR}
          className="sr-only"
          id="supplychain-file-input"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {!preprocessed && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isParsing && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !isParsing) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            aria-label="Upload supply chain data file"
            className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
              isDragging
                ? "border-primary bg-indigo-soft"
                : "border-border bg-background/60 hover:border-primary/60 hover:bg-indigo-soft/40"
            }`}
          >
            {isParsing ? (
              <>
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="mt-3 text-sm font-semibold text-foreground">
                  Parsing &amp; pre-processing {fileName || "file"}...
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Extracting tabular records, normalizing warehouses &amp; stores, and imputing
                  matrices
                </p>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-soft text-primary">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  Drag and drop your supply chain file here, or click to browse
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Automatically detects Warehouses, Retail Stores, Quantities, Costs &amp; Delivery
                  Days
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {FORMAT_BADGES.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-md border border-primary/20 bg-indigo-soft px-2.5 py-0.5 font-tabular text-xs font-medium text-primary"
                    >
                      {badge}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Unable to process file</p>
              <p className="mt-0.5 text-xs opacity-90">{error}</p>
            </div>
          </div>
        )}
      </div>

      {preprocessed && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Automatic Pre-Processing Report
                </h3>
                <p className="text-xs text-muted-foreground">
                  Source file: <span className="font-medium text-foreground">{fileName}</span>
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-indigo-soft px-3 py-1 font-tabular text-xs font-semibold text-primary">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {preprocessed.stats.fileFormat}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs text-muted-foreground">Raw Records Parsed</p>
              <p className="mt-1 font-tabular text-xl font-bold text-foreground">
                {preprocessed.stats.rawRowsCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs text-muted-foreground">Valid Records Cleaned</p>
              <p className="mt-1 font-tabular text-xl font-bold text-foreground">
                {preprocessed.stats.validRowsCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs text-muted-foreground">Missing Values Imputed</p>
              <p className="mt-1 font-tabular text-xl font-bold text-primary">
                {preprocessed.stats.missingValuesImputed.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-xs text-muted-foreground">Supply / Demand Buffer</p>
              <p className="mt-1 font-tabular text-sm font-semibold text-success">
                {preprocessed.stats.totalSupply.toLocaleString()} /{" "}
                {preprocessed.stats.totalDemand.toLocaleString()} units
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-hidden rounded-lg border border-border">
              <div className="flex items-center justify-between border-b border-border bg-muted/60 px-3.5 py-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Extracted Warehouses ({preprocessed.warehouses.length})
                </h4>
                <span className="text-xs text-muted-foreground">1.15x Supply Buffer</span>
              </div>
              <div className="max-h-60 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-card text-muted-foreground border-b border-border">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">ID</th>
                      <th className="px-3.5 py-2 font-medium">Warehouse / Origin</th>
                      <th className="px-3.5 py-2 text-right font-medium">Supply Capacity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preprocessed.warehouses.map((w) => (
                      <tr key={w.id} className="hover:bg-muted/30">
                        <td className="px-3.5 py-2 font-tabular text-muted-foreground">{w.id}</td>
                        <td className="px-3.5 py-2 font-medium text-foreground">{w.name}</td>
                        <td className="px-3.5 py-2 text-right font-tabular font-semibold text-foreground">
                          {w.supply.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border">
              <div className="flex items-center justify-between border-b border-border bg-muted/60 px-3.5 py-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Extracted Retail Stores ({preprocessed.stores.length})
                </h4>
                <span className="text-xs text-muted-foreground">Total Demand</span>
              </div>
              <div className="max-h-60 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-card text-muted-foreground border-b border-border">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">ID</th>
                      <th className="px-3.5 py-2 font-medium">Retail Store / City</th>
                      <th className="px-3.5 py-2 text-right font-medium">Demand Units</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preprocessed.stores.map((s) => (
                      <tr key={s.id} className="hover:bg-muted/30">
                        <td className="px-3.5 py-2 font-tabular text-muted-foreground">{s.id}</td>
                        <td className="px-3.5 py-2 font-medium text-foreground">{s.name}</td>
                        <td className="px-3.5 py-2 text-right font-tabular font-semibold text-foreground">
                          {s.demand.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
