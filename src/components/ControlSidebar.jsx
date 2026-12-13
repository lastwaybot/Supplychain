import {
  CheckCircle2,
  Info,
  Loader2,
  Scale,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  Wallet,
} from "lucide-react";

const priorities = [
  [80, "Save Money", "Give lower shipping costs more weight.", Wallet],
  [50, "Balanced", "Give equal weight to cost and speed.", Scale],
  [20, "Faster Delivery", "Give shorter delivery times more weight.", Truck],
];

export default function ControlSidebar({
  ready,
  busy = false,
  weight = 50,
  onChange,
  onRun,
  reviewed,
}) {
  const locked = !ready || busy;
  return (
    <aside className="rounded-xl border bg-card p-5 shadow-xs lg:sticky lg:top-24">
      <div className="flex items-center gap-3 border-b pb-4">
        <SlidersHorizontal
          className="h-9 w-9 shrink-0 rounded-lg bg-accent p-2 text-primary"
          aria-hidden="true"
        />
        <div>
          <h2 className="font-semibold">Planning Preferences</h2>
          <p className="text-xs text-muted-foreground">
            {ready && !busy && weight === 50
              ? "Balanced is selected. You can generate a plan now."
              : "Choose what matters most."}
          </p>
        </div>
      </div>
      {!ready && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          {reviewed
            ? "Check the selected product or choose another one."
            : "Upload a file to begin."}
        </p>
      )}
      <fieldset disabled={locked} className="mt-5 space-y-3">
        <legend className="text-sm font-semibold">What is your priority?</legend>
        {priorities.map(([value, name, detail, Icon]) => (
          <label
            key={value}
            className={`flex w-full items-start gap-3 rounded-xl border-2 p-4 transition-colors focus-within:ring-2 focus-within:ring-primary ${locked ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${weight === value ? "border-primary bg-accent" : "border-border bg-card"}`}
          >
            <input
              type="radio"
              name="purchase-priority"
              value={value}
              className="sr-only"
              checked={weight === value}
              onChange={() => onChange(value)}
            />
            <Icon
              aria-hidden="true"
              className={`h-8 w-8 shrink-0 rounded-lg p-1.5 ${weight === value ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1 text-sm font-semibold">
                {name}
                {weight === value && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="ml-auto h-4 w-4 shrink-0 text-primary"
                  />
                )}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {detail}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        disabled={locked}
        aria-busy={busy}
        onClick={onRun}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
        )}
        {busy ? "Preparing your plan…" : "Generate Plan"}
      </button>
    </aside>
  );
}