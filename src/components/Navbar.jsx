import { Boxes, CheckCircle2, CircleDot, UploadCloud } from "lucide-react";

const STEPS = [
  { id: 1, label: "1. Upload File" },
  { id: 2, label: "2. Pre-Processed" },
  { id: 3, label: "3. Optimized" },
];

export default function Navbar({ step }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground leading-tight">
              SupplyChainX
            </h1>
            <p className="text-xs text-muted-foreground">
              Universal File Ingestion &amp; GA Decision Support System
            </p>
          </div>
        </div>

        <nav aria-label="Optimization workflow" className="flex flex-wrap items-center gap-1.5">
          {STEPS.map((s, idx) => {
            const isDone = step > s.id;
            const isCurrent = step === s.id;
            return (
              <div key={s.id} className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    isDone
                      ? "border-success/30 bg-success-muted text-success"
                      : isCurrent
                        ? "border-primary/40 bg-indigo-soft text-primary"
                        : "border-border bg-muted text-muted-foreground"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : isCurrent ? (
                    <CircleDot className="h-3.5 w-3.5" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5 opacity-60" />
                  )}
                  {s.label}
                </span>
                {idx < STEPS.length - 1 && (
                  <span className="hidden text-muted-foreground/50 sm:inline" aria-hidden="true">
                    &rarr;
                  </span>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
