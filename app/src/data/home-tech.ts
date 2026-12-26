// Connected home appliances (synthetic demo records). Merged into the main catalog.
import type { RezleeProduct } from "./rezlee-catalog"

export const HOME_TECH_CATEGORY = "Smart Home Appliances"
export const homeTechProducts: RezleeProduct[] = [
 {
  "id": "hb1",
  "name": "Nova Hub Mini",
  "brand": "NOVAQ",
  "category": "Smart Home Appliances",
  "kind": "Smart hubs",
  "priceCents": 4900,
  "costCents": 3038,
  "stock": 30,
  "imageUrl": "/products/kinds/hub.svg",
  "specs": {
   "Ecosystem": "Matter · Alexa · Google",
   "Radios": "Wi-Fi · Thread",
   "Devices supported": "50",
   "Power": "5 W"
  },
  "strengths": [
   "Low-cost Matter controller"
  ],
  "limitation": "No Zigbee radio",
  "compatibleWith": []
 },
 {
  "id": "hb2",
  "name": "Lumen Bridge Pro",
  "brand": "LUMEN",
  "category": "Smart Home Appliances",
  "kind": "Smart hubs",
  "priceCents": 9900,
  "costCents": 6336,
  "stock": 18,
  "imageUrl": "/products/kinds/hub.svg",
  "specs": {
   "Ecosystem": "Matter · Alexa · Google · Apple Home",
   "Radios": "Wi-Fi · Thread · Zigbee",
   "Devices supported": "200",
   "Power": "8 W"
  },
  "strengths": [
   "Works with every listed ecosystem"
  ],
  "limitation": "Needs a wired power outlet",
  "compatibleWith": []
 },
 {
  "id": "hb3",
  "name": "Orbital Home Panel",
  "brand": "ORBITAL",
  "category": "Smart Home Appliances",
  "kind": "Smart hubs",
  "priceCents": 15900,
  "costCents": 10494,
  "stock": 12,
  "imageUrl": "/products/kinds/hub.svg",
  "specs": {
   "Ecosystem": "Alexa · Google",
   "Radios": "Wi-Fi · Zigbee",
   "Devices supported": "120",
   "Power": "18 W"
  },
  "strengths": [
   "Built-in 8-inch touch screen"
  ],
  "limitation": "No Matter or Apple Home support",
  "compatibleWith": []
 },
 {
  "id": "rv1",
  "name": "Glide Sweep S2",
  "brand": "GLIDE",
  "category": "Smart Home Appliances",
  "kind": "Robot vacuums",
  "priceCents": 17900,
  "costCents": 11098,
  "stock": 22,
  "imageUrl": "/products/kinds/vacuum.svg",
  "specs": {
   "Suction": "2500 Pa",
   "Battery life": "100 min",
   "Navigation": "Gyroscope",
   "Ecosystem": "Alexa · Google",
   "Power": "30 W"
  },
  "strengths": [
   "Affordable daily cleaning"
  ],
  "limitation": "No room map",
  "compatibleWith": []
 },
 {
  "id": "rv2",
  "name": "Nova Clean L5",
  "brand": "NOVAQ",
  "category": "Smart Home Appliances",
  "kind": "Robot vacuums",
  "priceCents": 32900,
  "costCents": 21056,
  "stock": 15,
  "imageUrl": "/products/kinds/vacuum.svg",
  "specs": {
   "Suction": "5000 Pa",
   "Battery life": "160 min",
   "Navigation": "LiDAR mapping",
   "Ecosystem": "Matter · Alexa · Google",
   "Power": "45 W"
  },
  "strengths": [
   "Room maps and no-go zones"
  ],
  "limitation": "Dustbin is emptied by hand",
  "compatibleWith": []
 },
 {
  "id": "rv3",
  "name": "Orbital Dock Cleaner X",
  "brand": "ORBITAL",
  "category": "Smart Home Appliances",
  "kind": "Robot vacuums",
  "priceCents": 59900,
  "costCents": 39534,
  "stock": 7,
  "imageUrl": "/products/kinds/vacuum.svg",
  "specs": {
   "Suction": "8000 Pa",
   "Battery life": "180 min",
   "Navigation": "LiDAR and camera",
   "Ecosystem": "Matter · Alexa · Google · Apple Home",
   "Power": "60 W"
  },
  "strengths": [
   "Self-emptying dock and mopping"
  ],
  "limitation": "Large dock needs floor space",
  "compatibleWith": []
 },
 {
  "id": "ap1",
  "name": "AERIS Desk Air",
  "brand": "AERIS",
  "category": "Smart Home Appliances",
  "kind": "Air purifiers",
  "priceCents": 6900,
  "costCents": 4278,
  "stock": 35,
  "imageUrl": "/products/kinds/purifier.svg",
  "specs": {
   "Room size": "15 m²",
   "Filter": "HEPA H11",
   "Noise": "28 dB",
   "Ecosystem": "No smart control",
   "Power": "12 W"
  },
  "strengths": [
   "Small and quiet for a desk"
  ],
  "limitation": "Too small for a living room",
  "compatibleWith": []
 },
 {
  "id": "ap2",
  "name": "AERIS Room 300",
  "brand": "AERIS",
  "category": "Smart Home Appliances",
  "kind": "Air purifiers",
  "priceCents": 14900,
  "costCents": 9536,
  "stock": 20,
  "imageUrl": "/products/kinds/purifier.svg",
  "specs": {
   "Room size": "35 m²",
   "Filter": "HEPA H13",
   "Noise": "24 dB",
   "Ecosystem": "Alexa · Google",
   "Power": "35 W"
  },
  "strengths": [
   "Quiet night mode"
  ],
  "limitation": "Replacement filter costs extra",
  "compatibleWith": []
 },
 {
  "id": "ap3",
  "name": "Lumen Pure Max",
  "brand": "LUMEN",
  "category": "Smart Home Appliances",
  "kind": "Air purifiers",
  "priceCents": 27900,
  "costCents": 18414,
  "stock": 10,
  "imageUrl": "/products/kinds/purifier.svg",
  "specs": {
   "Room size": "60 m²",
   "Filter": "HEPA H13 and carbon",
   "Noise": "32 dB",
   "Ecosystem": "Matter · Alexa · Google · Apple Home",
   "Power": "55 W"
  },
  "strengths": [
   "Covers large rooms with air-quality sensor"
  ],
  "limitation": "Bulky",
  "compatibleWith": []
 },
 {
  "id": "kt1",
  "name": "Volt Quick Kettle",
  "brand": "VOLT",
  "category": "Smart Home Appliances",
  "kind": "Smart kettles",
  "priceCents": 3900,
  "costCents": 2418,
  "stock": 40,
  "imageUrl": "/products/kinds/kettle.svg",
  "specs": {
   "Capacity": "1.5 L",
   "Temperature presets": "None",
   "Ecosystem": "No smart control",
   "Power": "2200 W"
  },
  "strengths": [
   "Fast boiling at a low price"
  ],
  "limitation": "No temperature control",
  "compatibleWith": []
 },
 {
  "id": "kt2",
  "name": "Nova Temp Kettle",
  "brand": "NOVAQ",
  "category": "Smart Home Appliances",
  "kind": "Smart kettles",
  "priceCents": 6900,
  "costCents": 4416,
  "stock": 26,
  "imageUrl": "/products/kinds/kettle.svg",
  "specs": {
   "Capacity": "1.7 L",
   "Temperature presets": "5 presets",
   "Ecosystem": "Alexa · Google",
   "Power": "1800 W"
  },
  "strengths": [
   "Keeps water warm for tea and coffee"
  ],
  "limitation": "App needs Wi-Fi",
  "compatibleWith": []
 },
 {
  "id": "kt3",
  "name": "Orbital Gooseneck",
  "brand": "ORBITAL",
  "category": "Smart Home Appliances",
  "kind": "Smart kettles",
  "priceCents": 9500,
  "costCents": 6270,
  "stock": 14,
  "imageUrl": "/products/kinds/kettle.svg",
  "specs": {
   "Capacity": "0.9 L",
   "Temperature presets": "1-degree control",
   "Ecosystem": "Matter · Alexa · Google",
   "Power": "1200 W"
  },
  "strengths": [
   "Precise pour and temperature"
  ],
  "limitation": "Small capacity",
  "compatibleWith": []
 },
 {
  "id": "cf1",
  "name": "Volt Drip 12",
  "brand": "VOLT",
  "category": "Smart Home Appliances",
  "kind": "Coffee makers",
  "priceCents": 5900,
  "costCents": 3658,
  "stock": 28,
  "imageUrl": "/products/kinds/coffee.svg",
  "specs": {
   "Type": "Drip",
   "Water tank": "1.8 L",
   "Schedule": "24-hour timer",
   "Ecosystem": "No smart control",
   "Power": "900 W"
  },
  "strengths": [
   "Makes 12 cups"
  ],
  "limitation": "No app control",
  "compatibleWith": []
 },
 {
  "id": "cf2",
  "name": "Lumen Brew Link",
  "brand": "LUMEN",
  "category": "Smart Home Appliances",
  "kind": "Coffee makers",
  "priceCents": 14900,
  "costCents": 9536,
  "stock": 16,
  "imageUrl": "/products/kinds/coffee.svg",
  "specs": {
   "Type": "Drip with grinder",
   "Water tank": "1.5 L",
   "Schedule": "App schedule",
   "Ecosystem": "Alexa · Google",
   "Power": "1100 W"
  },
  "strengths": [
   "Grinds and brews on schedule"
  ],
  "limitation": "Grinder is audible",
  "compatibleWith": []
 },
 {
  "id": "cf3",
  "name": "Orbital Espresso S",
  "brand": "ORBITAL",
  "category": "Smart Home Appliances",
  "kind": "Coffee makers",
  "priceCents": 31900,
  "costCents": 21054,
  "stock": 8,
  "imageUrl": "/products/kinds/coffee.svg",
  "specs": {
   "Type": "Espresso",
   "Water tank": "2.0 L",
   "Schedule": "App warm-up",
   "Ecosystem": "Matter · Alexa · Google",
   "Power": "1450 W"
  },
  "strengths": [
   "Pressure profiles from the app"
  ],
  "limitation": "Needs regular descaling",
  "compatibleWith": []
 },
 {
  "id": "af1",
  "name": "Volt Crisp 3L",
  "brand": "VOLT",
  "category": "Smart Home Appliances",
  "kind": "Air fryers",
  "priceCents": 5500,
  "costCents": 3410,
  "stock": 33,
  "imageUrl": "/products/kinds/fryer.svg",
  "specs": {
   "Capacity": "3 L",
   "Programs": "6",
   "Ecosystem": "No smart control",
   "Power": "1300 W"
  },
  "strengths": [
   "Compact for one or two people"
  ],
  "limitation": "Small basket",
  "compatibleWith": []
 },
 {
  "id": "af2",
  "name": "Nova Crisp 5L",
  "brand": "NOVAQ",
  "category": "Smart Home Appliances",
  "kind": "Air fryers",
  "priceCents": 11900,
  "costCents": 7616,
  "stock": 21,
  "imageUrl": "/products/kinds/fryer.svg",
  "specs": {
   "Capacity": "5 L",
   "Programs": "10",
   "Ecosystem": "Alexa · Google",
   "Power": "1700 W"
  },
  "strengths": [
   "Recipes and alerts in the app"
  ],
  "limitation": "High power draw",
  "compatibleWith": []
 },
 {
  "id": "af3",
  "name": "Orbital Dual Zone",
  "brand": "ORBITAL",
  "category": "Smart Home Appliances",
  "kind": "Air fryers",
  "priceCents": 18900,
  "costCents": 12474,
  "stock": 9,
  "imageUrl": "/products/kinds/fryer.svg",
  "specs": {
   "Capacity": "8 L dual basket",
   "Programs": "12",
   "Ecosystem": "Matter · Alexa · Google",
   "Power": "2400 W"
  },
  "strengths": [
   "Two foods finish together"
  ],
  "limitation": "Takes a lot of counter space",
  "compatibleWith": []
 },
 {
  "id": "th1",
  "name": "Lumen Heat Basic",
  "brand": "LUMEN",
  "category": "Smart Home Appliances",
  "kind": "Smart thermostats",
  "priceCents": 7900,
  "costCents": 4898,
  "stock": 19,
  "imageUrl": "/products/kinds/thermostat.svg",
  "specs": {
   "Heating": "Gas boiler and electric",
   "Sensors": "Temperature",
   "Ecosystem": "Alexa · Google",
   "Power": "2 W"
  },
  "strengths": [
   "Simple weekly schedule"
  ],
  "limitation": "No humidity sensor",
  "compatibleWith": []
 },
 {
  "id": "th2",
  "name": "Nova Climate",
  "brand": "NOVAQ",
  "category": "Smart Home Appliances",
  "kind": "Smart thermostats",
  "priceCents": 16900,
  "costCents": 10816,
  "stock": 11,
  "imageUrl": "/products/kinds/thermostat.svg",
  "specs": {
   "Heating": "Gas, electric and heat pump",
   "Sensors": "Temperature · humidity · presence",
   "Ecosystem": "Matter · Alexa · Google · Apple Home",
   "Power": "3 W"
  },
  "strengths": [
   "Saves energy when nobody is home"
  ],
  "limitation": "Installation needs wiring knowledge",
  "compatibleWith": []
 }
]
