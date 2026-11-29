import { GraduationCap } from "lucide-react";
import { Link } from "react-router-dom";

const COLUMNS = [
  {
    title: "Learn",
    links: [
      { to: "/courses", label: "Explore courses" },
      { to: "/student-courses", label: "My learning" },
      { to: "/certificates", label: "Certificates" },
    ],
  },
  {
    title: "Grow",
    links: [
      { to: "/jobs", label: "Job board" },
      { to: "/courses?sort=rating", label: "Top rated" },
      { to: "/courses?price=free", label: "Free courses" },
    ],
  },
];

function StudentViewFooter() {
  return (
    <footer className="mt-20 border-t border-border/60 bg-white">
      <div className="page-wrap grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Link to="/home" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 rotate-[-6deg] items-center justify-center rounded-xl bg-primary text-white">
              <GraduationCap className="h-4 w-4" />
            </span>
            <span className="text-lg font-extrabold tracking-tight">
              Elearn<span className="text-primary">Adda</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Practical, project-based courses with an AI tutor that knows your lessons. Learn at your pace.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <p className="mb-3 text-sm font-bold">{column.title}</p>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="transition-colors hover:text-primary">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border/60">
        <p className="page-wrap py-5 text-xs text-muted-foreground">
          © {new Date().getFullYear()} Elearn Adda. Made for curious minds.
        </p>
      </div>
    </footer>
  );
}

export default StudentViewFooter;
