import { BookOpen, Star, Users } from "lucide-react";

function Price({ pricing }) {
  if (pricing == null || pricing === "") {
    return <p className="text-sm font-semibold text-primary">Continue →</p>;
  }
  const amount = Number(pricing || 0);
  return amount === 0 ? (
    <p className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-700">Free</p>
  ) : (
    <p className="text-xl font-extrabold tracking-tight">${amount.toFixed(0)}</p>
  );
}

function CourseCard({
  image,
  title,
  instructorName,
  pricing,
  level,
  lectures,
  students,
  category,
  language,
  rating,
  reviewCount,
  onClick,
}) {
  const initial = (instructorName || "?").trim().charAt(0).toUpperCase();

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full w-full flex-col rounded-3xl border border-border/70 bg-white p-3 text-left shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {/* Image sits inset inside the card with its own rounded corners */}
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-secondary">
        {image ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-primary/40">
            <BookOpen className="h-10 w-10" />
          </div>
        )}
        {level ? (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold capitalize text-foreground shadow-sm backdrop-blur">
            {level}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-4">
        {category ? (
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-primary">{category}</p>
        ) : null}
        <h3 className="line-clamp-2 text-[1.05rem] font-bold leading-snug">{title}</h3>

        <div className="mt-2.5 flex items-center gap-2 text-sm text-muted-foreground">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-primary">
            {initial}
          </span>
          <span className="truncate">
            {instructorName}
            {language ? ` · ${language}` : null}
          </span>
        </div>

        {rating != null ? (
          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            {reviewCount ? (
              <>
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span className="font-bold text-foreground">{Number(rating).toFixed(1)}</span>
                <span>({reviewCount})</span>
              </>
            ) : (
              <span>No ratings yet</span>
            )}
          </p>
        ) : null}

        {/* Spacer: pushes the price row to the bottom so cards in a row line up */}
        <div className="min-h-4 flex-1" />
        <div className="flex items-center justify-between border-t border-dashed pt-3.5">
          <Price pricing={pricing} />
          <p className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
            {lectures != null ? (
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5" />
                {lectures} lectures
              </span>
            ) : null}
            {students != null ? (
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {students}
              </span>
            ) : null}
          </p>
        </div>
      </div>
    </button>
  );
}

export default CourseCard;
