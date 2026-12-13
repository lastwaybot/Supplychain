import {
  Boxes,
  CheckCircle2,
  UploadCloud,
  SlidersHorizontal,
  ClipboardList,
  ChevronRight,
} from "lucide-react";

const STEPS = [
  {
    id: 1,
    label: "Upload Data",
    icon: UploadCloud,
  },
  {
    id: 2,
    label: "Choose Preferences",
    icon: SlidersHorizontal,
  },
  {
    id: 3,
    label: "View Recommendations",
    icon: ClipboardList,
  },
];

export default function Navbar({ step = 1 }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 shadow-sm backdrop-blur">

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">

        {/* Application branding */}
        <div className="flex items-center gap-3">

          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Boxes className="h-6 w-6" />
          </div>

          <div>
            <div className="text-xl font-bold tracking-tight text-foreground">
              SupplyChain<span className="text-primary">X</span>
            </div>

            <p className="text-xs text-muted-foreground">
              Smart Purchase Planning
            </p>
          </div>

        </div>

        {/* User progress indicator */}
        <nav
          aria-label="Purchase planning progress"
          className="w-full lg:w-auto"
        >
          <ol className="flex flex-wrap items-center gap-2">

            {STEPS.map((item, index) => {
              const isCompleted = step > item.id;
              const isCurrent = step === item.id;
              const Icon = item.icon;

              return (
                <li
                  key={item.id}
                  className="flex items-center gap-2"
                  aria-current={isCurrent ? "step" : undefined}
                >

                  <div
                    className={`inline-flex items-center gap-2
                      rounded-full border px-3 py-2
                      text-xs font-medium transition-all
                      ${
                        isCompleted
                          ? "border-success/30 bg-success-muted text-success"
                          : isCurrent
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "border-border bg-muted text-muted-foreground"
                      }`}
                  >

                    {isCompleted ? (
                      <CheckCircle2
                        className="h-4 w-4"
                        aria-hidden="true"
                      />
                    ) : (
                      <Icon
                        className="h-4 w-4"
                        aria-hidden="true"
                      />
                    )}

                    <span>
                      {item.id}. {item.label}
                    </span>

                    {isCompleted && (
                      <span className="sr-only">
                        Completed
                      </span>
                    )}

                  </div>

                  {index < STEPS.length - 1 && (
                    <ChevronRight
                      className="hidden h-4 w-4 text-muted-foreground sm:block"
                      aria-hidden="true"
                    />
                  )}

                </li>
              );
            })}

          </ol>
        </nav>

      </div>
    </header>
  );
}