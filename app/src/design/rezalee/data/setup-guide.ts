// General first-use steps per category. Not product manuals.
const STEPS: Record<string, string> = {
  Laptops: "Charge fully, run system updates, then turn on disk encryption and backups.",
  Phones: "Update the system, set a screen lock, then move your data.",
  Tablets: "Update the system, set a screen lock and sign in to your apps.",
  Monitors: "Connect with the cable that supports the native resolution, then set it in display settings.",
  Speakers: "Place away from walls, connect, then start at low volume.",
  Routers: "Change the default admin password and update the firmware before adding devices.",
  "Smart cameras": "Change the default password, update firmware and check the view before mounting.",
  Storage: "Format for your operating system before first use and keep a second copy of important files.",
  "Power banks": "Charge fully before the first trip and check the port your device needs.",
  Chargers: "Check that the wattage and connector match your device.",
}
export const setupSteps = (categories: string[]) =>
  [...new Set(categories)].map(category => ({ category, step: STEPS[category] ?? "Check the box contents, charge or connect it, and update it if it has firmware." }))
