"use client";

import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ToastProvider } from "@/components/ui/toast";
import { useStoredValue } from "@/lib/utils/local-store";
import type { ProductBlueprint } from "@/types";
import { BlueprintProvider } from "./blueprint-context";
import { BlueprintSwitcher } from "./blueprint-switcher";
import { BrandMark } from "./brand-mark";
import { titleForPath } from "./nav-config";
import { NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";

type SidebarState = "auto" | "expanded" | "collapsed";
const SIDEBAR_KEY = "mtd-sidebar";
const isSidebarState = (v: string): v is SidebarState => v === "auto" || v === "expanded" || v === "collapsed";

/**
 * App shell (spec 3.2 / 3.3):
 *  - ≥ 1024px desktop: slim left sidebar, expanded by default, collapsible to icons.
 *  - 768–1023px tablet: icon rail by default, expandable.
 *  - < 768px: sidebar hidden; top bar hamburger opens a slide-in drawer.
 */
export function AppShell({ blueprints, children }: { blueprints: ProductBlueprint[]; children: ReactNode }) {
  const [sidebar, setSidebar] = useStoredValue<SidebarState>(SIDEBAR_KEY, "auto", isSidebarState);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  const toggleSidebar = () => {
    const expandedNow =
      sidebar === "expanded" || (sidebar === "auto" && window.matchMedia("(min-width: 64rem)").matches);
    setSidebar(expandedNow ? "collapsed" : "expanded");
  };

  return (
    <BlueprintProvider blueprints={blueprints}>
      <ToastProvider>
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>

        <div data-sidebar={sidebar} className="flex min-h-dvh">
          {/* Sidebar — tablet & desktop */}
          <aside
            aria-label="Sidebar"
            className="sticky top-0 hidden h-dvh w-rail shrink-0 flex-col gap-6 border-r border-line bg-surface/80 px-2.5 py-4 backdrop-blur transition-[width] duration-200 md:flex sidebar-expanded:w-sidebar sidebar-expanded:px-3"
          >
            <div className="flex h-10 items-center justify-center sidebar-expanded:justify-start sidebar-expanded:px-1">
              <BrandMark />
            </div>
            <NavList />
            <div className="flex flex-col items-center gap-1 border-t border-line pt-3 sidebar-expanded:flex-row sidebar-expanded:justify-between">
              <ThemeToggle />
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSidebar}
                aria-label="Toggle sidebar"
                title="Toggle sidebar"
              >
                <PanelLeftClose className="hidden sidebar-expanded:block" />
                <PanelLeftOpen className="sidebar-expanded:hidden" />
              </Button>
            </div>
          </aside>

          {/* Main column */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex h-topbar items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur sm:px-6">
              <Button
                variant="ghost"
                size="icon"
                className="-ml-2 md:hidden"
                aria-label="Open navigation"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <Menu />
              </Button>
              <BrandMark collapsible={false} className="md:hidden [&>span:last-child]:hidden sm:[&>span:last-child]:flex" />
              <p className="hidden font-mono text-xs uppercase tracking-[0.14em] text-ink-subtle md:block">
                {titleForPath(pathname)}
              </p>
              <div className="ml-auto flex items-center gap-2">
                <BlueprintSwitcher className="w-48 sm:w-60" />
              </div>
            </header>

            <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
              {children}
            </main>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        <Modal open={drawerOpen} onOpenChange={setDrawerOpen} title="Menu" placement="left">
          <div className="flex min-h-[70dvh] flex-col gap-4">
            <NavList alwaysExpanded onNavigate={() => setDrawerOpen(false)} />
            <div className="flex items-center justify-between border-t border-line pt-3 text-sm text-ink-muted">
              Appearance
              <ThemeToggle />
            </div>
          </div>
        </Modal>
      </ToastProvider>
    </BlueprintProvider>
  );
}
