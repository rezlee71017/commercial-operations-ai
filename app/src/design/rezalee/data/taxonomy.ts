import type { MerchantProduct } from "../types"

/**
 * One vocabulary for the whole store: chat commands, shopping missions and product cards
 * all speak in "slots". A slot groups catalog kinds that solve the same need.
 */
export type Slot = { id: string; label: string; kinds: string[]; words: string[] }

const slot = (id: string, label: string, kinds: string[], words: string): Slot => ({ id, label, kinds, words: words.split("|") })

// Order matters: more specific phrases come first so "monitor arm" is not read as "monitor".
export const SLOTS: Slot[] = [
  slot("smart-hub", "Smart hub", ["Smart hubs"], "smart hub|home hub|matter hub"),
  slot("robot-vacuum", "Robot vacuum", ["Robot vacuums"], "robot vacuum|robot cleaner|vacuum"),
  slot("coffee-maker", "Coffee maker", ["Coffee makers"], "coffee maker|coffee machine|espresso machine|espresso"),
  slot("air-fryer", "Air fryer", ["Air fryers"], "air fryer|airfryer"),
  slot("tv", "TV", ["TVs"], "tv|tvs|television"),
  slot("projector", "Projector", ["Projectors"], "projector"),
  slot("controller", "Controller", ["Controllers"], "controller|gamepad"),
  slot("console", "Console", ["Consoles"], "console|gaming console"),
  slot("mouse-pad", "Mouse pad", ["Mouse pads"], "mouse pad|desk mat"),
  slot("chair", "Gaming chair", ["Gaming chairs"], "gaming chair|chair"),
  slot("camera", "Camera", ["Cameras"], "camera|action cam|mirrorless"),
  slot("drone", "Drone", ["Drones"], "drone"),
  slot("pc-part", "PC component", ["PC components"], "graphics card|gpu|processor|cpu|motherboard|ram|psu|cooler"),
  slot("monitor-arm", "Monitor arm", ["Monitor arms"], "monitor arm|monitor mount"),
  slot("laptop-stand", "Laptop stand", ["Laptop stands"], "laptop stand|laptop riser|stand|riser"),
  slot("laptop-sleeve", "Laptop sleeve", ["Laptop sleeves"], "laptop sleeve|sleeve|laptop bag|laptop case"),
  slot("laptop-charger", "Laptop charger", ["Laptop chargers"], "laptop charger"),
  slot("tablet-keyboard", "Tablet keyboard", ["Tablet keyboards"], "tablet keyboard|keyboard case"),
  slot("monitor", "Monitor", ["Monitors"], "monitor|display|screen|external screen"),
  slot("laptop", "Laptop", ["Laptops"], "laptop|notebook|ultrabook|computer"),
  slot("keyboard", "Keyboard", ["Keyboards", "Gaming keyboards"], "mechanical keyboard|keyboard"),
  slot("mouse", "Mouse", ["Mice", "Gaming mice"], "wireless mouse|mouse|mice|trackball"),
  slot("dock", "Dock or hub", ["Docks and hubs"], "docking station|dock|usb-c hub|usb c hub|usb hub|hub"),
  slot("webcam", "Webcam", ["Webcams"], "webcam|web cam|web camera"),
  slot("headphones", "Headphones", ["Headphones"], "headphones|headphone|headset|headsets"),
  slot("earbuds", "Earbuds", ["Earbuds"], "earbuds|earbud|ear buds|earphones|buds"),
  slot("speaker", "Speaker", ["Speakers"], "speaker|speakers|soundbar"),
  slot("phone", "Phone", ["Phones"], "phone|phones|smartphone|mobile phone|mobile"),
  slot("tablet", "Tablet", ["Tablets"], "tablet|tablets"),
  slot("charger", "Charger", ["Chargers", "Laptop chargers"], "charger|chargers|wall charger|power adapter"),
  slot("power-bank", "Power bank", ["Power banks"], "power bank|powerbank|battery pack|portable battery"),
  slot("cable", "Cable", ["Cables"], "cable|cables|usb cable|cord"),
  slot("microphone", "Microphone", ["Microphones"], "microphone|microphones|mic|mics"),
  slot("lighting", "Light", ["Lighting"], "ring light|softbox|key light|video light|light|lighting"),
  slot("tripod", "Tripod", ["Tripods"], "tripod|tripods"),
  slot("stabilizer", "Stabilizer", ["Stabilizers"], "stabilizer|gimbal"),
  slot("security-camera", "Security camera", ["Smart cameras"], "security camera|smart camera|home camera|indoor camera|doorbell|cctv"),
  slot("sensor", "Smart sensor", ["Smart sensors"], "sensor|sensors|motion detector"),
  slot("smart-plug", "Smart plug", ["Smart plugs"], "smart plug|plug"),
  slot("smart-light", "Smart light", ["Smart lighting"], "smart light|smart bulb|bulb"),
  slot("dash-cam", "Dash cam", ["Dash cams"], "dash cam|dashcam|car camera"),
  slot("phone-mount", "Phone mount", ["Phone mounts"], "phone mount|phone holder|car mount"),
  slot("router", "Router", ["Routers"], "router|routers|wifi router|wi-fi router"),
  slot("travel-adapter", "Travel adapter", ["Travel adapters"], "travel adapter|plug adapter"),
  slot("organizer", "Organizer", ["Travel organizers", "Car organizers"], "organizer|organiser|cable bag|pouch"),
  slot("storage", "Storage", ["Storage", "NAS"], "ssd|hard drive|storage|memory card|nas"),
  slot("smartwatch", "Smartwatch", ["Smartwatches"], "smartwatch|smart watch|watch"),
  slot("fitness-band", "Fitness band", ["Fitness bands"], "fitness band|fitness tracker|band"),
]

export const slotById = (id: string) => SLOTS.find(s => s.id === id)
export const slotOfKind = (kind: string) => SLOTS.find(s => s.kinds.includes(kind))
export const productsInSlot = (id: string, products: MerchantProduct[]) => {
  const s = slotById(id)
  return s ? products.filter(p => s.kinds.includes(p.kind)) : []
}
export const isAvailable = (p: MerchantProduct) => p.isSynthetic === true || p.stock > 0

/* ---------- forgiving text normalisation ---------- */

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
}
const VOCAB = [...new Set([
  ...SLOTS.flatMap(s => s.words.flatMap(w => w.split(" "))),
  "compare", "remove", "delete", "budget", "cheaper", "cheapest", "review", "checkout", "setup",
])].filter(w => w.length >= 5)

/** True when the words differ by one typo (insert, delete, replace or swap). */
function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  const [long, short] = a.length > b.length ? [a, b] : [b, a]
  return long.slice(i + 1) === short.slice(i)
}

// Real words that sit one letter away from a vocabulary word and must not be "corrected".
const KEEP = new Set(["review", "setup", "mouse", "house", "phone", "phones", "sound", "light", "right", "night", "stand", "brand", "cable", "table", "watch", "match", "speak", "under", "money", "white", "black", "could", "would", "about", "total", "price", "hours"])

export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\b(\d+(?:\.\d+)?)\s*k\b/g, (_, n) => String(Math.round(Number(n) * 1000)))
    .replace(/\ba (?:couple|pair) of\b/g, "2")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, w => NUMBER_WORDS[w])
    .replace(/[a-z]{5,}/g, word => {
      if (VOCAB.includes(word) || KEEP.has(word)) return word
      return VOCAB.find(v => v.length >= 6 && v[0] === word[0] && oneTypo(word, v)) ?? word
    })
    .replace(/\s+/g, " ")
    .trim()
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Every slot named in the text, in the order it appears. Longer phrases win over shorter ones. */
export function findSlots(text: string): Array<{ slot: string; index: number; length: number }> {
  const found: Array<{ slot: string; index: number; length: number }> = []
  const candidates = SLOTS.flatMap(s => s.words.map(word => ({ id: s.id, word }))).sort((a, b) => b.word.length - a.word.length)
  for (const { id, word } of candidates) {
    const re = new RegExp(`(?<![a-z0-9-])${esc(word)}(?:e?s)?(?![a-z0-9])`, "g")
    for (const m of text.matchAll(re)) {
      const index = m.index
      if (found.some(f => index < f.index + f.length && index + m[0].length > f.index)) continue
      found.push({ slot: id, index, length: m[0].length })
    }
  }
  return found.sort((a, b) => a.index - b.index)
}
