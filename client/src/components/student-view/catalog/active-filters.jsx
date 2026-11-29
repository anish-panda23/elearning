import { X } from "lucide-react";
import { filterOptions, filterSectionLabels } from "@/config";
import { FILTER_SECTIONS } from "@/lib/catalog-params";

// One removable chip per active filter (and the search text), plus "Clear all"
function ActiveFilters({ filters, q, onRemove, onClearSearch, onClearAll }) {
  const chips = FILTER_SECTIONS.flatMap((section) =>
    (filters[section] || []).map((id) => ({
      section,
      id,
      label: filterOptions[section].find((o) => o.id === id)?.label || id,
    }))
  );

  if (!chips.length && !q) return null;

  const chipClass =
    "inline-flex items-center gap-1 rounded-full border bg-white py-1 pl-3 pr-1.5 text-xs font-medium shadow-sm";
  const removeClass = "rounded-full p-0.5 text-muted-foreground hover:bg-slate-100 hover:text-foreground";

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
      {q && (
        <span className={chipClass}>
          Search: “{q}”
          <button type="button" onClick={onClearSearch} className={removeClass} aria-label="Clear search">
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
      {chips.map((chip) => (
        <span key={`${chip.section}-${chip.id}`} className={chipClass}>
          <span className="text-muted-foreground">{filterSectionLabels[chip.section]}:</span> {chip.label}
          <button
            type="button"
            onClick={() => onRemove(chip.section, chip.id)}
            className={removeClass}
            aria-label={`Remove ${chip.label}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <button type="button" onClick={onClearAll} className="px-1 text-xs font-medium text-primary hover:underline">
        Clear all
      </button>
    </div>
  );
}

export default ActiveFilters;
