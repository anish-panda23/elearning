import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { filterOptions, filterSectionLabels } from "@/config";
import { FILTER_SECTIONS } from "@/lib/catalog-params";
import { cn } from "@/lib/utils";

const COLLAPSED_LIMIT = 5;

function FilterSection({ section, selected, counts, onToggle, onClearSection }) {
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const options = filterOptions[section];
  const label = filterSectionLabels[section] || section;

  // Selected options always stay visible, even when the list is collapsed
  const visible =
    showAll || options.length <= COLLAPSED_LIMIT
      ? options
      : options.filter((o, i) => i < COLLAPSED_LIMIT || selected.includes(o.id));

  return (
    <section className="border-b py-4 first:pt-0 last:border-b-0">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left text-sm font-semibold"
          aria-expanded={open}
          aria-controls={`filter-${section}`}
        >
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
          {label}
          {selected.length > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-foreground">
              {selected.length}
            </span>
          )}
        </button>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onClearSection(section)}
            className="text-xs font-medium text-primary hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      {open && (
        <div id={`filter-${section}`} className="mt-3 grid gap-1">
          {visible.map((option) => {
            const checked = selected.includes(option.id);
            const count = counts?.[option.id] ?? 0;
            const id = `filter-${section}-${option.id}`;
            return (
              <label
                key={option.id}
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50",
                  // Options with no matching courses fade out but stay clickable
                  !checked && counts && count === 0 && "opacity-45"
                )}
              >
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={() => onToggle(section, option.id)}
                  // Clean name for screen readers ("Beginner"), not "Beginner 12"
                  aria-label={option.label}
                />
                <span className="flex-1">{option.label}</span>
                {counts && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
              </label>
            );
          })}
          {options.length > COLLAPSED_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-1 self-start px-2 text-xs font-medium text-primary hover:underline"
            >
              {showAll ? "Show less" : `Show all ${options.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// `facets` is null while the first response is loading; counts appear once it arrives
function CatalogFilterPanel({ filters, facets, onToggle, onClearSection }) {
  return (
    <div>
      {FILTER_SECTIONS.map((section) => (
        <FilterSection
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

export default CatalogFilterPanel;
