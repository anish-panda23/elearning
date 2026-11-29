import {
  Brain,
  Cloud,
  Code2,
  Gamepad2,
  GraduationCap,
  Lock,
  Server,
  Smartphone,
  Sparkles,
  Wrench,
} from "lucide-react";

// Each category gets its own icon and soft pastel colour, so pages feel friendly and easy to scan
const STYLES = {
  "web-development": { icon: Code2, tile: "bg-violet-100 text-violet-700", dot: "bg-violet-500" },
  "backend-development": { icon: Server, tile: "bg-sky-100 text-sky-700", dot: "bg-sky-500" },
  "data-science": { icon: Brain, tile: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-500" },
  "machine-learning": { icon: Brain, tile: "bg-teal-100 text-teal-700", dot: "bg-teal-500" },
  "artificial-intelligence": { icon: Sparkles, tile: "bg-fuchsia-100 text-fuchsia-700", dot: "bg-fuchsia-500" },
  "cloud-computing": { icon: Cloud, tile: "bg-blue-100 text-blue-700", dot: "bg-blue-500" },
  "cyber-security": { icon: Lock, tile: "bg-rose-100 text-rose-700", dot: "bg-rose-500" },
  "mobile-development": { icon: Smartphone, tile: "bg-amber-100 text-amber-700", dot: "bg-amber-500" },
  "game-development": { icon: Gamepad2, tile: "bg-orange-100 text-orange-700", dot: "bg-orange-500" },
  "software-engineering": { icon: Wrench, tile: "bg-indigo-100 text-indigo-700", dot: "bg-indigo-500" },
};

const FALLBACK = { icon: GraduationCap, tile: "bg-slate-100 text-slate-700", dot: "bg-slate-500" };

export const categoryStyle = (id) => STYLES[id] || FALLBACK;
