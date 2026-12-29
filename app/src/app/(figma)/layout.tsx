import type { Metadata } from "next"
import "@/design/rezalee/rezalee.css"
import RezaleeApp from "@/design/rezalee/RezaleeApp"

export const metadata: Metadata = {
  title: "Rezalee: shopping intelligence and commercial operations",
  description: "AI-assisted product discovery, comparison, bundles and human-approved merchant operations",
  icons: { icon: "/rezalee-favicon.svg" },
}

// Separate root layout: the storefront owns its own <html> and CSS, so nothing leaks from the legacy dashboards.
export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      {/* One app instance for every store route: moving between pages must not remount or reload it. */}
      <body><RezaleeApp />{children}</body>
    </html>
  )
}
