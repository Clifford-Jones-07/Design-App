"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { isActivePath, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "./nav-config";

interface NavListProps {
  /** When true, labels always show (mobile drawer). Otherwise they follow the sidebar state. */
  alwaysExpanded?: boolean;
  onNavigate?: () => void;
}

export function NavList({ alwaysExpanded, onNavigate }: NavListProps) {
  const pathname = usePathname();

  const renderItem = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    const label = (
      <span className={cn("truncate", !alwaysExpanded && "sr-only sidebar-expanded:not-sr-only")}>
        {item.label}
      </span>
    );
    const soon = item.comingSoon && (
      <span
        className={cn(
          "ml-auto rounded-full bg-surface-sunken px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle",
          !alwaysExpanded && "hidden sidebar-expanded:inline",
        )}
      >
        Soon
      </span>
    );
    const classes = cn(
      "group flex h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors [&_svg]:size-5 [&_svg]:shrink-0",
      !alwaysExpanded && "justify-center sidebar-expanded:justify-start",
      active ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
      item.comingSoon && "cursor-not-allowed opacity-60 hover:bg-transparent hover:text-ink-muted",
    );

    return (
      <li key={item.href}>
        {item.comingSoon ? (
          <span className={classes} aria-disabled="true" title={`${item.label} — coming soon`}>
            <Icon aria-hidden />
            {label}
            {soon}
          </span>
        ) : (
          <Link
            href={item.href}
            className={classes}
            aria-current={active ? "page" : undefined}
            title={item.label}
            onClick={onNavigate}
          >
            <Icon aria-hidden />
            {label}
          </Link>
        )}
      </li>
    );
  };

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6">
      <ul className="flex flex-col gap-1">{PRIMARY_NAV.map(renderItem)}</ul>
      <ul className="mt-auto flex flex-col gap-1 border-t border-line pt-3">{SECONDARY_NAV.map(renderItem)}</ul>
    </nav>
  );
}
