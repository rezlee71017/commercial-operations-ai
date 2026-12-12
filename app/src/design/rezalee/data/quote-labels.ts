const CUSTOMER_RULE_LABELS: Record<string, string> = {
  items_valid: "Valid items",
  products_exist: "Products in catalog",
  stock_available: "Stock available",
  compatibility: "Compatibility",
  discount_limit: "Seller discount policy",
  min_margin: "Seller margin policy",
  within_budget: "Within your budget",
  Margin: "Commercial policy",
}

export function customerRuleLabel(rule: string): string {
  return CUSTOMER_RULE_LABELS[rule] ?? rule
}
