import type { StorefrontState } from "./persistence"

export type RezaleeRoute =
  | { type: "store"; view: StorefrontState["view"]; category: string; query?: string; maxPrice?: number }
  | { type: "product"; productId: string }
  | { type: "compare" }
  | { type: "account" }
  | { type: "unknown" }

export function resolveRezaleeRoute(pathname: string, search = ""): RezaleeRoute {
  const params = new URLSearchParams(search)
  if (pathname === "/") return { type: "store", view: "Discover", category: "All", query: "" }
  if (pathname === "/shop") {
    const maxPriceParam = Number(params.get("maxPrice"))
    return { type: "store", view: "Explore", category: params.get("category") || "All", query: params.get("query") ?? undefined, ...(Number.isFinite(maxPriceParam) && maxPriceParam > 0 ? { maxPrice: maxPriceParam } : {}) }
  }
  if (pathname === "/bundles") return { type: "store", view: "Build a bundle", category: "All" }
  if (pathname === "/compare") return { type: "compare" }
  if (pathname === "/account") return { type: "account" }
  if (pathname.startsWith("/product/")) return { type: "product", productId: decodeURIComponent(pathname.slice("/product/".length)) }
  return { type: "unknown" }
}

export function routeForStoreView(view: StorefrontState["view"]): string {
  return view === "Discover" ? "/" : view === "Explore" ? "/shop" : "/bundles"
}
