import { Award, BookOpen, Briefcase, Compass, GraduationCap, LogOut, Search } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useContext, useState } from "react";
import { AuthContext } from "@/context/auth-context";
import TwoFactorAuthDialog from "../common/TwoFactorAuthDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { to: "/courses", label: "Explore", icon: Compass },
  { to: "/student-courses", label: "My learning", icon: BookOpen },
  { to: "/certificates", label: "Certificates", icon: Award },
  { to: "/jobs", label: "Jobs", icon: Briefcase },
];

const navClass = ({ isActive }) =>
  cn(
    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
    isActive ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
  );

function StudentViewCommonHeader() {
  const navigate = useNavigate();
  const { resetCredentials, auth } = useContext(AuthContext);
  const [query, setQuery] = useState("");
  const userName = auth?.user?.userName || "";
  const initial = userName.trim().charAt(0).toUpperCase() || "?";

  function handleLogout() {
    resetCredentials();
    sessionStorage.clear();
  }

  function handleSearch(event) {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/courses?q=${encodeURIComponent(trimmed)}` : "/courses");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="page-wrap flex items-center gap-3 py-3">
        <Link to="/home" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-10 w-10 rotate-[-6deg] items-center justify-center rounded-2xl bg-primary text-white shadow-lift">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="hidden text-lg font-extrabold tracking-tight sm:inline">
            Elearn<span className="text-primary">Adda</span>
          </span>
        </Link>

        <nav className="ml-4 hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} className={navClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <form onSubmit={handleSearch} className="ml-auto hidden min-w-0 max-w-xs flex-1 md:block">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What do you want to learn?"
              className="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground/80 focus:border-primary focus:ring-4 focus:ring-primary/10"
              aria-label="Search courses"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {auth?.authenticate ? <TwoFactorAuthDialog /> : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-bold text-white ring-2 ring-white shadow-soft outline-none focus-visible:ring-primary"
              aria-label="Account menu"
            >
              {initial}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2">
              <DropdownMenuLabel className="px-2 py-1.5">
                <p className="text-xs font-medium text-muted-foreground">Signed in as</p>
                <p className="truncate text-sm font-bold">{userName || "Student"}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {NAV_LINKS.map((link) => (
                <DropdownMenuItem
                  key={link.to}
                  onSelect={() => navigate(link.to)}
                  className="cursor-pointer gap-2 rounded-lg"
                >
                  <link.icon className="h-4 w-4 text-muted-foreground" />
                  {link.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleLogout} className="cursor-pointer gap-2 rounded-lg text-rose-600 focus:text-rose-600">
                <LogOut className="h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Small screens: links scroll sideways under the logo */}
      <nav className="page-wrap flex gap-1 overflow-x-auto pb-2.5 lg:hidden">
        {NAV_LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} className={navClass}>
            <link.icon className="h-3.5 w-3.5" />
            {link.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}

export default StudentViewCommonHeader;
