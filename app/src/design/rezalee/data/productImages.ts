// image-manifest.json lists the products that have their own picture in app/public/products/<id>.webp.
// It is written by the Image Studio (/images) and the import scripts.
import manifest from "./image-manifest.json"

const available = new Set<string>(manifest)

export function productImage(productId: string): string | undefined {
  return available.has(productId) ? `/products/${productId}.webp` : undefined
}

const fallbackByCategory: Record<string, string> = {
  "Audio & Sound": "/products/fallback/audio-sound.svg",
  "Mobile & Power": "/products/fallback/mobile-power.svg",
  "Computing & Workspace": "/products/fallback/computing-workspace.svg",
  "Smart Home & Security": "/products/fallback/smart-home.svg",
  "Automotive Gadgets": "/products/fallback/automotive.svg",
  "Travel & Portable Tech": "/products/fallback/travel.svg",
  "Creator & Photography": "/products/fallback/creator.svg",
  "Wearables": "/products/fallback/wearables.svg",
  "Networking & Storage": "/products/fallback/networking.svg",
  "Smart Home Appliances": "/products/fallback/smart-home.svg",
  Monitors: "/products/fallback/computing-workspace.svg", Gaming: "/products/fallback/computing-workspace.svg",
  Phones: "/products/fallback/phones.svg", Tablets: "/products/fallback/tablets.svg", Laptops: "/products/fallback/laptops.svg",
}

export function productFallback(category: string): string {
  return fallbackByCategory[category] ?? "/products/fallback/computing-workspace.svg"
}
