import type { MerchantProduct } from "../types"
import { slotOfKind } from "./taxonomy"

/**
 * Every pair gets an answer derived from recorded specifications, with the reason.
 * New product types need no hand-written pairs: they are read from the same specification text.
 */
export type Fit = { state: "works" | "condition" | "no" | "independent" | "unknown"; reason: string }
export const FIT_LABEL: Record<Fit["state"], string> = { works: "Works together", condition: "Works if", no: "Will not work well", independent: "No link needed", unknown: "Not enough data" }

const HOSTS = ["laptop", "phone", "tablet"]
const specText = (p: MerchantProduct) => Object.entries(p.specs).map(([k, v]) => `${k}: ${v}`).join("; ")
const slot = (p: MerchantProduct) => slotOfKind(p.kind)?.id ?? p.kind
const ecosystems = (p: MerchantProduct) => (p.specs.Ecosystem ?? "").split("·").map(x => x.trim()).filter(x => x && !/^no smart/i.test(x))
const mainsWatts = (p: MerchantProduct) => Number(p.specs.Power?.match(/(\d+)\s*W/)?.[1] ?? 0)

/** Hub and ecosystem matching, plus the combined load of two heating appliances. */
function homeFit(a: MerchantProduct, b: MerchantProduct): Fit | null {
  const hub = slot(a) === "smart-hub" ? a : slot(b) === "smart-hub" ? b : null
  if (hub) {
    const device = hub === a ? b : a
    if (!device.specs.Ecosystem) return null
    const shared = ecosystems(device).filter(x => ecosystems(hub).includes(x))
    return shared.length ? { state: "works", reason: `Both support ${shared.join(" and ")}.` } : { state: "no", reason: `${device.name} shares no smart-home ecosystem with ${hub.name}.` }
  }
  const load = mainsWatts(a) + mainsWatts(b)
  if (mainsWatts(a) >= 800 && mainsWatts(b) >= 800 && load > 2990) return { state: "condition", reason: `they are on separate circuits or not run together (${load} W combined).` }
  return null
}
const watts = (p: MerchantProduct) => Math.max(0, ...[...specText(p).matchAll(/(\d+)\s*W\b/g)].map(m => Number(m[1])))

function hostFit(item: MerchantProduct, host: MerchantProduct): Fit | null {
  const s = slot(item), h = slot(host), text = specText(item)
  if (["charger", "laptop-charger", "power-bank"].includes(s)) {
    const output = watts(item)
    if (!output) return { state: "unknown", reason: `${item.name} has no recorded power output.` }
    if (h === "laptop") return output >= 45 ? { state: "condition", reason: `your laptop charges over USB-C (${output} W is enough for most).` } : { state: "no", reason: `${output} W is too little to charge a laptop properly.` }
    return { state: "condition", reason: `you have a USB-C cable that fits ${host.name}.` }
  }
  if (s === "monitor") return h === "phone" ? { state: "condition", reason: "the phone supports video output over USB-C." } : { state: "condition", reason: `${host.name} has an HDMI, DisplayPort or USB-C video output that matches the monitor.` }
  if (s === "monitor-arm" || s === "dash-cam" || s === "phone-mount") return null
  if (s === "dock" || s === "monitor-cable") return { state: "condition", reason: `${host.name} has a USB-C port${/video|hdmi|display/i.test(text) ? " with video output" : ""}.` }
  if (/bluetooth/i.test(text)) return { state: "works", reason: `${item.name} pairs with ${host.name} over Bluetooth.` }
  if (/2\.4 ?ghz|usb receiver/i.test(text)) return { state: "condition", reason: `${host.name} has a port for the USB receiver.` }
  if (/usb-c/i.test(text)) return { state: "condition", reason: `${host.name} has a free USB-C port.` }
  if (/\busb\b|usb-a/i.test(text)) return { state: "condition", reason: `${host.name} has a USB port or you add a hub.` }
  if (/3\.5 ?mm/i.test(text)) return { state: "condition", reason: `${host.name} has a headphone jack or an adapter.` }
  if (["laptop-sleeve", "laptop-stand"].includes(s)) return h === "laptop" ? { state: "condition", reason: "the size matches your laptop." } : null
  return null
}

export function checkFit(a: MerchantProduct, b: MerchantProduct): Fit {
  const recorded = a.compatibility?.[b.id] ?? b.compatibility?.[a.id]
  if (recorded === "confirmed") return { state: "works", reason: "The catalog records this pairing as confirmed." }
  if (recorded === "conflict") return { state: "no", reason: "The catalog records a conflict between these two." }
  const [x, y] = [slot(a), slot(b)]
  if (x === y) return { state: "independent", reason: "Two products of the same type: you normally need only one." }
  const home = homeFit(a, b)
  if (home) return home
  if (HOSTS.includes(x) && HOSTS.includes(y)) return { state: "independent", reason: "Both are devices of their own and work separately." }
  const pair = HOSTS.includes(y) ? hostFit(a, b) : HOSTS.includes(x) ? hostFit(b, a) : null
  if (pair) return pair
  const has = (id: string) => (x === id ? { item: a, other: b } : y === id ? { item: b, other: a } : null)
  const arm = has("monitor-arm")
  if (arm && slot(arm.other) === "monitor") return { state: "condition", reason: "the monitor has VESA 75 or 100 mounting holes." }
  const tripod = has("tripod")
  if (tripod && slot(tripod.other) === "webcam") return /tripod thread/i.test(specText(tripod.other))
    ? { state: "works", reason: "The webcam has a tripod thread." }
    : { state: "no", reason: "This webcam only clips on; it has no tripod thread." }
  const cable = has("monitor-cable")
  if (cable && slot(cable.other) === "monitor") return { state: "condition", reason: "the monitor accepts video over USB-C." }
  const dock = has("dock")
  if (dock && ["monitor", "keyboard", "mouse", "storage", "microphone", "webcam"].includes(slot(dock.other))) return { state: "condition", reason: "the dock has the port this item plugs into." }
  return { state: "independent", reason: "They do not connect to each other; each works with your computer or on its own." }
}
