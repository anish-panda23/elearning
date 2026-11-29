import {
  countActiveFilters,
  readCatalogParams,
  toApiQuery,
  toggleOption,
  writeCatalogParams,
} from "./catalog-params";

const read = (query) => readCatalogParams(new URLSearchParams(query));

describe("catalog URL params", () => {
  it("reads filters, search and sort from the URL", () => {
    expect(read("level=beginner,advanced&price=free&q=react&sort=rating")).toEqual({
      filters: { category: [], level: ["beginner", "advanced"], price: ["free"], primaryLanguage: [] },
      q: "react",
      sort: "rating",
    });
  });

  it("defaults to Most popular, or Best match while searching", () => {
    expect(read("").sort).toBe("popular");
    expect(read("q=node").sort).toBe("relevance");
  });

  it("drops unknown option ids from hand-edited URLs", () => {
    expect(read("level=beginner,wizard").filters.level).toEqual(["beginner"]);
  });

  it("writes a clean URL, leaving out empty sections and the default sort", () => {
    const params = writeCatalogParams({ filters: { level: ["beginner"], category: [] }, q: "", sort: "popular" });
    expect(params.toString()).toBe("level=beginner");
    expect(writeCatalogParams({ filters: {}, q: "react" }).toString()).toBe("q=react");
    expect(writeCatalogParams({ filters: {}, q: "", sort: "rating" }).toString()).toBe("sort=rating");
  });

  it("round-trips through the URL", () => {
    const state = read("category=data-science&price=20-50,over-50&q=python&sort=price-hightolow");
    expect(read(writeCatalogParams(state).toString())).toEqual(state);
  });

  it("builds the API query, never sending relevance without a search", () => {
    expect(toApiQuery(read("level=beginner&q=css"))).toBe("level=beginner&q=css&sortBy=relevance");
    expect(toApiQuery({ filters: {}, q: "", sort: "relevance" })).toBe("sortBy=popular");
  });

  it("toggles options and counts active filters", () => {
    let filters = toggleOption({}, "level", "beginner");
    filters = toggleOption(filters, "price", "free");
    expect(countActiveFilters(filters)).toBe(2);
    expect(toggleOption(filters, "level", "beginner").level).toEqual([]);
  });
});
