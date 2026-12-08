import {
  BookMarked,
  LayoutDashboard,
  PenLine,
  Settings,
  Users,
  AudioLines,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/voice", label: "My Voice", icon: AudioLines },
  { href: "/prospects", label: "Prospects", icon: Users },
  { href: "/composer", label: "Composer", icon: PenLine },
  { href: "/library", label: "Library", icon: BookMarked },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
