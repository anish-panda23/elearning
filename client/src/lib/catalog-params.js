import { DEFAULT_SORT, filterOptions } from "@/config";

export const FILTER_SECTIONS = Object.keys(filterOptions);

// The URL is the single source of truth: /courses?level=beginner,advanced&price=free&q=react&sort=rating
// so a filtered view survives refresh, works with Back/Forward and can be shared as a link.
export function readCatalogParams(searchParams) {
  const filters = {};
  for (const section of FILTER_SECTIONS) {
    const valid = new Set(filterOptions[section].map((o) => o.id));
    filters[section] = (searchParams.get(section) || "")
      .split(",")
      .filter((id) => valid.has(id)); // ignore hand-edited junk in the URL
  }
  const q = searchParams.get("q") || "";
  const sort = searchParams.get("sort") || (q ? "relevance" : DEFAULT_SORT);
  return { filters, q, sort };
}

// sort left undefined = the default for the situation (Best match while searching, else Most popular)
export function writeCatalogParams({ filters = {}, q = "", sort }) {
  const params = new URLSearchParams();
  for (const section of FILTER_SECTIONS) {
    if (filters[section]?.length) params.set(section, filters[section].join(","));
  }
  if (q) params.set("q", q);
  // Leave the default out so plain /courses stays clean
  const defaultSort = q ? "relevance" : DEFAULT_SORT;
  if (sort && sort !== defaultSort) params.set("sort", sort);
  return params;
}

// Query string for the API (it calls the sort parameter sortBy)
export function toApiQuery({ filters, q, sort }) {
  const params = new URLSearchParams();
  for (const section of FILTER_SECTIONS) {
    if (filters[section]?.length) params.set(section, filters[section].join(","));
  }
  if (q) params.set("q", q);
  params.set("sortBy", sort === "relevance" && !q ? DEFAULT_SORT : sort);
  return params.toString();
}

export function toggleOption(filters, section, id) {
  const current = filters[section] || [];
  return {
    ...filters,
    [section]: current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
  };
}

export const countActiveFilters = (filters) =>
  FILTER_SECTIONS.reduce((sum, section) => sum + (filters[section]?.length || 0), 0);
