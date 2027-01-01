import { Home, Images, Library, PenTool, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Not routable yet — rendered disabled with a "Soon" hint. */
  comingSoon?: boolean;
}

/** Primary navigation (spec 3.2: Studio, Library, Gallery, Settings + Dashboard home). */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/studio", label: "Studio", icon: PenTool },
  { href: "/library", label: "Library", icon: Library },
  { href: "/gallery", label: "Gallery", icon: Images },
];

export const SECONDARY_NAV: NavItem[] = [{ href: "/settings", label: "Settings", icon: Settings, comingSoon: true }];

export function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function titleForPath(pathname: string): string {
  return [...PRIMARY_NAV, ...SECONDARY_NAV].find((item) => isActivePath(pathname, item.href))?.label ?? "";
}
