import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { listBlueprints } from "@/blueprints/registry";
import { AppShell } from "@/components/layout/app-shell";
import { THEME_BOOT_SCRIPT } from "@/lib/utils/theme";

export const metadata: Metadata = {
  title: { default: "Material-to-Draft Studio", template: "%s · Material-to-Draft Studio" },
  description: "Turn reference images and materials on hand into draft product previews.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4ede1" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1814" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  // Registry is read on the server; validated blueprints are passed to the client shell.
  const blueprints = listBlueprints();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <AppShell blueprints={blueprints}>{children}</AppShell>
      </body>
    </html>
  );
}
