import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { filterOptions, filterSectionLabels } from "@/config";
import { FILTER_SECTIONS } from "@/lib/catalog-params";
import { cn } from "@/lib/utils";

// One pill per filter section; clicking opens a small menu of options with counts.
function FilterPill({ section, selected, counts, onToggle, onClearSection }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const options = filterOptions[section];
  const label = filterSectionLabels[section] || section;
  const active = selected.length > 0;

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Pill text: "Level", "Beginner", or "Level · 2"
  const pillText =
    selected.length === 1
      ? options.find((o) => o.id === selected[0])?.label
      : selected.length > 1
        ? `${label} · ${selected.length}`
        : label;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${label} filter`}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
          active
            ? "border-primary bg-primary/10 text-primary"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
        )}
      >
        {pillText}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 top-12 z-30 w-64 rounded-xl border bg-white p-2 shadow-xl">
          <div className="max-h-72 overflow-y-auto">
            {options.map((option) => {
              const checked = selected.includes(option.id);
              const count = counts?.[option.id] ?? 0;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-slate-50",
                    !checked && counts && count === 0 && "opacity-45"
                  )}
                >
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={checked}
                    onChange={() => onToggle(section, option.id)}
                    aria-label={option.label}
                  />
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-primary",
                      checked ? "border-primary bg-primary text-white" : "border-slate-300"
                    )}
                  >
                    {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className="flex-1">{option.label}</span>
                  {counts && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
                </label>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between border-t px-2 pt-2">
            <button
              type="button"
              onClick={() => onClearSection(section)}
              disabled={!active}
              className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CatalogFilterBar({ filters, facets, onToggle, onClearSection }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      {FILTER_SECTIONS.map((section) => (
        <FilterPill
          key={section}
          section={section}
          selected={filters[section] || []}
          counts={facets ? facets[section] || {} : null}
          onToggle={onToggle}
          onClearSection={onClearSection}
        />
      ))}
    </div>
  );
}

export default CatalogFilterBar;
