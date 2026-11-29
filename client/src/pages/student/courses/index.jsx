import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CourseCard from "@/components/common/course-card";
import EmptyState from "@/components/common/empty-state";
import CatalogFilterPanel from "@/components/student-view/catalog/filter-panel";
import CatalogFilterBar from "@/components/student-view/catalog/filter-bar";
import ActiveFilters from "@/components/student-view/catalog/active-filters";
import { courseCategories, languageOptions, sortOptions } from "@/config";
import { AuthContext } from "@/context/auth-context";
import { StudentContext } from "@/context/student-context";
import { checkCoursePurchaseInfoService, fetchStudentViewCourseListService } from "@/services";
import {
  countActiveFilters,
  readCatalogParams,
  toApiQuery,
  toggleOption,
  writeCatalogParams,
} from "@/lib/catalog-params";

const SEARCH_DEBOUNCE_MS = 350;
const labelOf = (options, id) => options.find((o) => o.id === id)?.label;

function StudentViewCoursesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { filters, q, sort } = useMemo(() => readCatalogParams(searchParams), [searchParams]);
  const [searchInput, setSearchInput] = useState(q);
  const [facets, setFacets] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const { studentViewCoursesList, setStudentViewCoursesList, loadingState, setLoadingState } =
    useContext(StudentContext);
  const { auth } = useContext(AuthContext);
  const navigate = useNavigate();
  const latestRequest = useRef(0);

  const update = (next) =>
    setSearchParams(writeCatalogParams({ filters, q, sort, ...next }), { replace: true });

  // Keep the box in sync when the URL changes from outside (Back button, chip removal)
  useEffect(() => setSearchInput(q), [q]);

  // Search as you type, but only once typing pauses
  useEffect(() => {
    const value = searchInput.trim();
    if (value === q) return undefined;
    const timer = setTimeout(() => update({ q: value, sort: undefined }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const apiQuery = toApiQuery({ filters, q, sort });

  useEffect(() => {
    // Ignore responses that arrive after a newer request was sent
    const requestId = ++latestRequest.current;
    setLoadingState(true);
    setError("");
    fetchStudentViewCourseListService(apiQuery)
      .then((response) => {
        if (requestId !== latestRequest.current) return;
        if (response?.success) {
          setStudentViewCoursesList(response.data);
          setFacets(response.facets || null);
          setTotal(response.total ?? response.data.length);
        } else {
          setError("Could not load courses.");
        }
      })
      .catch(() => requestId === latestRequest.current && setError("Could not load courses."))
      .finally(() => requestId === latestRequest.current && setLoadingState(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiQuery, retryCount]);

  async function handleCourseNavigate(courseId) {
    const response = await checkCoursePurchaseInfoService(courseId, auth?.user?._id);
    if (response?.success) {
      navigate(response.data ? `/course-progress/${courseId}` : `/course/details/${courseId}`);
    }
  }

  const handleToggle = (section, id) => update({ filters: toggleOption(filters, section, id) });
  const handleClearSection = (section) => update({ filters: { ...filters, [section]: [] } });
  const clearAll = () => {
    setSearchInput("");
    update({ filters: {}, q: "", sort: undefined });
  };

  const activeCount = countActiveFilters(filters);
  const results = studentViewCoursesList || [];
  const visibleSorts = sortOptions.filter((o) => !o.searchOnly || q);

  const filterPanel = (
    <CatalogFilterPanel
      filters={filters}
      facets={facets}
      onToggle={handleToggle}
      onClearSection={handleClearSection}
    />
  );

  return (
    <div className="page-wrap py-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Course catalog</h1>
          <p className="mt-1 text-muted-foreground">Find a course by topic, level, price and language</p>
        </div>
        <form className="relative w-full md:max-w-sm" role="search" onSubmit={(e) => e.preventDefault()}>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search courses, topics or instructors"
            aria-label="Search courses"
            className="pl-9 pr-9"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-slate-100"
              aria-label="Clear search text"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>

      {/* Header is 64px tall on large screens, plus a 46px link row below lg */}
      <div className="sticky top-[110px] z-20 -mx-4 mb-4 border-b bg-background/90 px-4 py-3 backdrop-blur lg:top-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="hidden md:block">
            <CatalogFilterBar
              filters={filters}
              facets={facets}
              onToggle={handleToggle}
              onClearSection={handleClearSection}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 rounded-full md:hidden"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters{activeCount > 0 ? ` (${activeCount})` : ""}
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Sort by</span>
            <select
              value={sort === "relevance" && !q ? "popular" : sort}
              onChange={(e) => update({ sort: e.target.value })}
              className="h-10 rounded-full border border-slate-200 bg-white px-3 text-sm font-medium"
              aria-label="Sort courses"
            >
              {visibleSorts.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div>
        <main className="min-w-0">
          <p className="mb-3 text-sm font-medium text-muted-foreground" aria-live="polite">
            {loadingState ? "Loading…" : `${total} ${total === 1 ? "course" : "courses"}`}
          </p>

          <ActiveFilters
            filters={filters}
            q={q}
            onRemove={handleToggle}
            onClearSearch={() => {
              setSearchInput("");
              update({ q: "", sort: undefined });
            }}
            onClearAll={clearAll}
          />

          {error ? (
            <EmptyState title="Something went wrong" description={error} actionLabel="Try again" onAction={() => setRetryCount((n) => n + 1)} />
          ) : loadingState && !results.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-72 rounded-2xl" />
              ))}
            </div>
          ) : results.length > 0 ? (
            // While a new request runs, old results stay visible but dimmed (no layout jump)
            <div
              className={`grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${loadingState ? "opacity-60" : ""}`}
            >
              {results.map((course) => (
                <CourseCard
                  key={course._id}
                  image={course.image}
                  title={course.title}
                  instructorName={course.instructorName}
                  pricing={course.pricing}
                  level={course.level}
                  category={labelOf(courseCategories, course.category)}
                  language={labelOf(languageOptions, course.primaryLanguage)}
                  lectures={course.curriculum?.length || 0}
                  students={course.studentCount ?? course.students?.length ?? 0}
                  rating={course.averageRating ?? 0}
                  reviewCount={course.reviewCount ?? 0}
                  onClick={() => handleCourseNavigate(course._id)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={SearchX}
              title="No courses match"
              description={
                q
                  ? `Nothing found for “${q}” with these filters. Try fewer filters or another word.`
                  : "Try removing a filter or two."
              }
              actionLabel="Clear search and filters"
              onAction={clearAll}
            />
          )}
        </main>
      </div>

      <Dialog open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Filters</DialogTitle>
          </DialogHeader>
          {filterPanel}
          <div className="sticky bottom-0 flex gap-2 border-t bg-background pt-3">
            <Button variant="outline" className="flex-1" onClick={clearAll} disabled={!activeCount && !q}>
              Clear all
            </Button>
            <Button className="flex-1" onClick={() => setMobileFiltersOpen(false)}>
              Show {total} {total === 1 ? "course" : "courses"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default StudentViewCoursesPage;
