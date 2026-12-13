import { Loader2, Lock, Play, SlidersHorizontal } from "lucide-react";

export default function ControlSidebar({
  disabled,
  isOptimizing,
  costWeight,
  onCostWeightChange,
  generations,
  onGenerationsChange,
  populationSize,
  onPopulationSizeChange,
  onRunOptimization,
}) {
  const speedWeight = 100 - costWeight;

  return (
    <aside className="rounded-xl border border-border bg-card p-5 shadow-xs lg:sticky lg:top-22">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">GA Control Panel</h2>
        </div>
        {disabled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            <Lock className="h-3 w-3" />
            Locked
          </span>
        )}
      </div>

      <div className={`mt-5 space-y-5 ${disabled ? "pointer-events-none opacity-50" : ""}`}>
        <div>
          <div className="flex items-center justify-between text-xs font-medium">
            <label htmlFor="cost-weight-slider" className="text-foreground">
              Decision Priority
            </label>
            <span className="font-tabular text-primary">
              {costWeight}% Cost / {speedWeight}% Speed
            </span>
          </div>
          <input
            id="cost-weight-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={costWeight}
            disabled={disabled}
            onChange={(e) => onCostWeightChange(Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-secondary accent-primary"
          />
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>Delivery Speed</span>
            <span>Cost Optimization</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium">
            <label htmlFor="generations-slider" className="text-foreground">
              GA Generations
            </label>
            <span className="font-tabular text-foreground">{generations}</span>
          </div>
          <input
            id="generations-slider"
            type="range"
            min={50}
            max={300}
            step={10}
            value={generations}
            disabled={disabled}
            onChange={(e) => onGenerationsChange(Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-secondary accent-primary"
          />
          <div className="mt-1 flex justify-between font-tabular text-[11px] text-muted-foreground">
            <span>50</span>
            <span>300</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium">
            <label htmlFor="population-slider" className="text-foreground">
              Population Size
            </label>
            <span className="font-tabular text-foreground">{populationSize}</span>
          </div>
          <input
            id="population-slider"
            type="range"
            min={40}
            max={150}
            step={10}
            value={populationSize}
            disabled={disabled}
            onChange={(e) => onPopulationSizeChange(Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-secondary accent-primary"
          />
          <div className="mt-1 flex justify-between font-tabular text-[11px] text-muted-foreground">
            <span>40</span>
            <span>150</span>
          </div>
        </div>

        <button
          type="button"
          disabled={disabled || isOptimizing}
          onClick={onRunOptimization}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isOptimizing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running Genetic Algorithm...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Run Genetic Optimization
            </>
          )}
        </button>

        {disabled && (
          <p className="text-center text-xs text-muted-foreground">
            Upload and pre-process a dataset to unlock optimization controls.
          </p>
        )}
      </div>
    </aside>
  );
}
