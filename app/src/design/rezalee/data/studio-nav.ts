/** The seller workspace: six sections, each with its views. Every address used before still opens its view. */
export type WorkspaceTab = "Overview" | "Products" | "Data quality" | "Product analysis" | "Demand" | "Bundles" | "Promotions" | "Customer list" | "Customers" | "Feedback" | "Orders" | "Seller agent" | "Approvals" | "Analytics" | "Rules" | "Settings"

export const sections = [
  { id: "Overview", icon: "grid", tabs: ["Overview"] },
  { id: "Catalog", icon: "search", tabs: ["Products", "Data quality", "Product analysis"] },
  { id: "Growth", icon: "spark", tabs: ["Demand", "Bundles", "Promotions"] },
  { id: "Customers", icon: "user", tabs: ["Customer list", "Customers", "Feedback"] },
  { id: "Orders & service", icon: "bag", tabs: ["Orders"] },
  { id: "Intelligence", icon: "shield", tabs: ["Seller agent", "Approvals", "Analytics", "Rules", "Settings"] },
] as const satisfies ReadonlyArray<{ id: string; icon: string; tabs: readonly WorkspaceTab[] }>

export const tabLabel: Partial<Record<WorkspaceTab, string>> = { Customers: "Segments & campaigns", Orders: "Orders, quotes & returns", Demand: "Demand & offers" }

const slugs: Record<WorkspaceTab, string> = {
  Overview: "", Products: "products", "Data quality": "data-quality", "Product analysis": "product-analysis", Demand: "demand", Bundles: "bundles", Promotions: "promotions",
  "Customer list": "customer-list", Customers: "customers", Feedback: "feedback", Orders: "orders", "Seller agent": "assistant", Approvals: "approvals", Analytics: "analytics", Rules: "rules", Settings: "settings",
}

export const pathForTab = (tab: WorkspaceTab) => (slugs[tab] ? `/studio/${slugs[tab]}` : "/studio")

export function tabForPath(pathname: string): WorkspaceTab {
  const slug = pathname.split("/").filter(Boolean)[1] ?? ""
  return (Object.keys(slugs) as WorkspaceTab[]).find(tab => slugs[tab] === slug) ?? "Overview"
}

export const sectionOf = (tab: WorkspaceTab) => sections.find(section => (section.tabs as readonly WorkspaceTab[]).includes(tab))!
