// Curated seed catalog for the Rezalee API. Sample catalog records are flagged isSynthetic by the seed loader. Money is integer cents.

import { homeTechProducts, HOME_TECH_CATEGORY } from "./home-tech"

export type RezleeProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  kind: string;
  priceCents: number;
  costCents: number;
  stock: number;
  imageUrl: string;
  specs: Record<string, string>;
  strengths: string[];
  limitation: string;
  compatibleWith: string[];
};

export const rezleeCategories: string[] = [
  "Audio & Sound",
  "Mobile & Power",
  "Computing & Workspace",
  "Smart Home & Security",
  "Automotive Gadgets",
  "Travel & Portable Tech",
  "Creator & Photography",
  "Wearables",
  "Networking & Storage",
  "Phones",
  "Tablets",
  "Laptops",
  HOME_TECH_CATEGORY
];

const coreProducts: RezleeProduct[] = [
  {
    "id": "a1",
    "name": "QuietForm H1",
    "brand": "SONORA",
    "category": "Audio & Sound",
    "kind": "Headphones",
    "priceCents": 12900,
    "costCents": 8256,
    "stock": 24,
    "imageUrl": "/products/a1.webp",
    "specs": {
      "Noise cancellation": "Hybrid ANC",
      "Battery life": "40 hours",
      "Connectivity": "Bluetooth 5.3 · USB-C",
      "Weight": "250 g",
      "Microphone": "Dual beamforming",
      "Multipoint": "2 devices"
    },
    "strengths": [
      "Hybrid ANC for focus",
      "Two-device multipoint",
      "Within a $150 budget"
    ],
    "limitation": "No 3.5 mm wired input",
    "compatibleWith": [
      "m1",
      "t1"
    ]
  },
  {
    "id": "a2",
    "name": "Studio Wireless 2",
    "brand": "NORD",
    "category": "Audio & Sound",
    "kind": "Headphones",
    "priceCents": 8900,
    "costCents": 5785,
    "stock": 18,
    "imageUrl": "/products/a2.webp",
    "specs": {
      "Noise cancellation": "Passive isolation",
      "Battery life": "50 hours",
      "Connectivity": "Bluetooth 5.2 · 3.5 mm",
      "Weight": "235 g",
      "Microphone": "Single microphone",
      "Multipoint": "Not supported"
    },
    "strengths": [
      "Value-oriented audio profile",
      "Extended battery profile",
      "Wired input available"
    ],
    "limitation": "No active noise cancellation",
    "compatibleWith": [
      "m1",
      "t1"
    ]
  },
  {
    "id": "a3",
    "name": "Space One Pro",
    "brand": "AERIS",
    "category": "Audio & Sound",
    "kind": "Headphones",
    "priceCents": 19900,
    "costCents": 13134,
    "stock": 0,
    "imageUrl": "/products/a3.webp",
    "specs": {
      "Noise cancellation": "Adaptive ANC",
      "Battery life": "60 hours",
      "Connectivity": "Bluetooth 5.3 · 3.5 mm",
      "Weight": "275 g",
      "Microphone": "4-microphone array",
      "Multipoint": "2 devices"
    },
    "strengths": [
      "Adaptive ANC",
      "Extended battery profile"
    ],
    "limitation": "Out of stock; above $150",
    "compatibleWith": [
      "m1"
    ]
  },
  {
    "id": "a4",
    "name": "Pocket Buds",
    "brand": "SONORA",
    "category": "Audio & Sound",
    "kind": "Earbuds",
    "priceCents": 6900,
    "costCents": 4623,
    "stock": 31,
    "imageUrl": "/products/a4.webp",
    "specs": {
      "Noise cancellation": "ANC",
      "Battery life": "7 hours · 28 with case",
      "Connectivity": "Bluetooth 5.3",
      "Weight": "5 g per bud",
      "Protection": "IPX4"
    },
    "strengths": [
      "Compact format",
      "Splash-resistant design"
    ],
    "limitation": "Shorter continuous battery than headphones",
    "compatibleWith": []
  },
  {
    "id": "a5",
    "name": "ClearCast Mini",
    "brand": "NORD",
    "category": "Audio & Sound",
    "kind": "Earbuds",
    "priceCents": 4900,
    "costCents": 3332,
    "stock": 42,
    "imageUrl": "/products/a5.webp",
    "specs": {
      "Noise cancellation": "None",
      "Battery life": "6 hours · 24 with case",
      "Connectivity": "Bluetooth 5.2",
      "Weight": "4.2 g per bud",
      "Protection": "IPX5"
    },
    "strengths": [
      "Lowest earbud price",
      "IPX5 rating"
    ],
    "limitation": "No active noise cancellation",
    "compatibleWith": []
  },
  {
    "id": "a6",
    "name": "Reference Over-Ear",
    "brand": "AERIS",
    "category": "Audio & Sound",
    "kind": "Headphones",
    "priceCents": 24900,
    "costCents": 17181,
    "stock": 7,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Noise cancellation": "Hybrid ANC",
      "Battery life": "45 hours",
      "Connectivity": "Bluetooth 5.3 · 3.5 mm · USB-C",
      "Weight": "290 g",
      "Microphone": "Beamforming array",
      "Multipoint": "2 devices"
    },
    "strengths": [
      "Studio-leaning sound profile",
      "Wired + wireless"
    ],
    "limitation": "Heavier than average travel headphones",
    "compatibleWith": []
  },
  {
    "id": "a7",
    "name": "Commute Buds SE",
    "brand": "SONORA",
    "category": "Audio & Sound",
    "kind": "Earbuds",
    "priceCents": 9900,
    "costCents": 6930,
    "stock": 19,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Noise cancellation": "Hybrid ANC",
      "Battery life": "8 hours · 32 with case",
      "Connectivity": "Bluetooth 5.3",
      "Weight": "5.5 g per bud",
      "Protection": "IPX4",
      "Multipoint": "2 devices"
    },
    "strengths": [
      "Strong ANC for price",
      "Multipoint"
    ],
    "limitation": "Case is larger than true wireless minimal designs",
    "compatibleWith": []
  },
  {
    "id": "a8",
    "name": "Desk Speaker Duo",
    "brand": "NORD",
    "category": "Audio & Sound",
    "kind": "Speakers",
    "priceCents": 11900,
    "costCents": 8449,
    "stock": 12,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Power": "2 × 20 W",
      "Connectivity": "Bluetooth 5.0 · 3.5 mm · USB",
      "Drivers": "Full-range + passive radiator",
      "Finish": "Matte black"
    },
    "strengths": [
      "Compact desktop pair",
      "Multiple inputs"
    ],
    "limitation": "Not battery powered",
    "compatibleWith": []
  },
  {
    "id": "a9",
    "name": "Portable Boom 12",
    "brand": "VOLT",
    "category": "Audio & Sound",
    "kind": "Speakers",
    "priceCents": 7900,
    "costCents": 5688,
    "stock": 15,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Power": "12 W",
      "Battery life": "12 hours",
      "Connectivity": "Bluetooth 5.1",
      "Protection": "IPX7",
      "Weight": "480 g"
    },
    "strengths": [
      "IPX7 water resistance",
      "Long playback"
    ],
    "limitation": "Mono output only",
    "compatibleWith": []
  },
  {
    "id": "a10",
    "name": "Studio Monitor Pair",
    "brand": "AERIS",
    "category": "Audio & Sound",
    "kind": "Speakers",
    "priceCents": 32900,
    "costCents": 21056,
    "stock": 4,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Power": "2 × 50 W",
      "Connectivity": "XLR · TRS · RCA",
      "Drivers": "5-inch woofer + silk tweeter",
      "Response": "50 Hz – 20 kHz"
    },
    "strengths": [
      "Near-field monitoring focus",
      "Balanced inputs"
    ],
    "limitation": "Requires external power and stands",
    "compatibleWith": []
  },
  {
    "id": "a11",
    "name": "Neckband Sport",
    "brand": "SONORA",
    "category": "Audio & Sound",
    "kind": "Earbuds",
    "priceCents": 4500,
    "costCents": 2880,
    "stock": 28,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Noise cancellation": "None",
      "Battery life": "14 hours",
      "Connectivity": "Bluetooth 5.0",
      "Protection": "IPX5",
      "Form": "Neckband"
    },
    "strengths": [
      "Long continuous battery",
      "Secure for movement"
    ],
    "limitation": "Neckband form factor",
    "compatibleWith": []
  },
  {
    "id": "a12",
    "name": "Open-Ear Clip",
    "brand": "NORD",
    "category": "Audio & Sound",
    "kind": "Earbuds",
    "priceCents": 11900,
    "costCents": 7616,
    "stock": 9,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Noise cancellation": "Open-ear design",
      "Battery life": "6 hours · 24 with case",
      "Connectivity": "Bluetooth 5.3",
      "Weight": "8 g per side",
      "Awareness": "Full environmental"
    },
    "strengths": [
      "Situational awareness",
      "Comfortable long wear"
    ],
    "limitation": "No isolation from noise",
    "compatibleWith": []
  },
  {
    "id": "a13",
    "name": "Gaming Headset X",
    "brand": "KEYSTONE",
    "category": "Audio & Sound",
    "kind": "Headphones",
    "priceCents": 8900,
    "costCents": 5696,
    "stock": 21,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Noise cancellation": "Passive",
      "Battery life": "Wired only",
      "Connectivity": "3.5 mm · USB",
      "Microphone": "Detachable boom",
      "Surround": "Virtual 7.1 (USB)"
    },
    "strengths": [
      "Detachable mic",
      "Virtual surround via USB"
    ],
    "limitation": "No wireless option",
    "compatibleWith": []
  },
  {
    "id": "a14",
    "name": "Soundbar Mini",
    "brand": "AERIS",
    "category": "Audio & Sound",
    "kind": "Speakers",
    "priceCents": 15900,
    "costCents": 10176,
    "stock": 6,
    "imageUrl": "/products/fallback/audio-sound.svg",
    "specs": {
      "Channels": "2.1 virtual",
      "Connectivity": "HDMI ARC · Optical · Bluetooth",
      "Power": "80 W peak",
      "Width": "60 cm"
    },
    "strengths": [
      "Compact TV companion",
      "Multiple inputs"
    ],
    "limitation": "No dedicated subwoofer included",
    "compatibleWith": []
  },
  {
    "id": "m1",
    "name": "Nano 65 GaN",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 3900,
    "costCents": 2496,
    "stock": 26,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "65 W",
      "Ports": "2 USB-C · 1 USB-A",
      "Protocol": "USB PD 3.0",
      "Input": "100–240 V"
    },
    "strengths": [
      "Three charging ports",
      "USB PD support"
    ],
    "limitation": "65 W shared across ports",
    "compatibleWith": [
      "a1",
      "a2",
      "a3",
      "m2",
      "m3",
      "t1",
      "c2"
    ]
  },
  {
    "id": "m2",
    "name": "Reserve 20K",
    "brand": "NORD",
    "category": "Mobile & Power",
    "kind": "Power banks",
    "priceCents": 5900,
    "costCents": 3835,
    "stock": 4,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Capacity": "20,000 mAh",
      "Output": "30 W USB-C",
      "Ports": "1 USB-C · 1 USB-A",
      "Weight": "345 g"
    },
    "strengths": [
      "30 W portable power",
      "High-capacity portable power"
    ],
    "limitation": "345 g adds travel weight",
    "compatibleWith": [
      "m1",
      "m3",
      "t1"
    ]
  },
  {
    "id": "m3",
    "name": "Flex USB-C 100",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Cables",
    "priceCents": 1500,
    "costCents": 990,
    "stock": 40,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Power": "100 W",
      "Length": "2 m",
      "Connectors": "USB-C to USB-C",
      "Data": "480 Mbps"
    },
    "strengths": [
      "100 W charging",
      "2 m reach"
    ],
    "limitation": "Not a video-output cable",
    "compatibleWith": [
      "m1",
      "m2",
      "t1",
      "c2"
    ]
  },
  {
    "id": "m4",
    "name": "GaN 100 Desk",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 5900,
    "costCents": 3953,
    "stock": 14,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "100 W",
      "Ports": "3 USB-C · 1 USB-A",
      "Protocol": "USB PD 3.1",
      "Input": "100–240 V"
    },
    "strengths": [
      "100 W single-port capable",
      "Four ports total"
    ],
    "limitation": "Larger footprint than Nano 65",
    "compatibleWith": []
  },
  {
    "id": "m5",
    "name": "Slim 10K Mag",
    "brand": "NORD",
    "category": "Mobile & Power",
    "kind": "Power banks",
    "priceCents": 4900,
    "costCents": 3332,
    "stock": 22,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Capacity": "10,000 mAh",
      "Output": "15 W MagSafe-compatible + 20 W USB-C",
      "Weight": "210 g",
      "Thickness": "12 mm"
    },
    "strengths": [
      "Magnetic attachment",
      "Slim profile"
    ],
    "limitation": "Lower capacity than Reserve 20K",
    "compatibleWith": []
  },
  {
    "id": "m6",
    "name": "Car PD 45",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 2900,
    "costCents": 2001,
    "stock": 33,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "45 W",
      "Ports": "2 USB-C",
      "Protocol": "USB PD 3.0",
      "Form": "Car cigarette lighter"
    },
    "strengths": [
      "Dual USB-C car charging",
      "Compact"
    ],
    "limitation": "Requires 12 V car socket",
    "compatibleWith": []
  },
  {
    "id": "m7",
    "name": "Braided USB-C 1.5",
    "brand": "NORD",
    "category": "Mobile & Power",
    "kind": "Cables",
    "priceCents": 1200,
    "costCents": 840,
    "stock": 55,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Power": "60 W",
      "Length": "1.5 m",
      "Connectors": "USB-C to USB-C",
      "Data": "480 Mbps",
      "Jacket": "Braided nylon"
    },
    "strengths": [
      "Durable braid",
      "Good everyday length"
    ],
    "limitation": "60 W max, not 100 W",
    "compatibleWith": []
  },
  {
    "id": "m8",
    "name": "Wall GaN 30",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 2400,
    "costCents": 1704,
    "stock": 38,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "30 W",
      "Ports": "1 USB-C",
      "Protocol": "USB PD 3.0",
      "Fold": "Foldable pins"
    },
    "strengths": [
      "Travel-friendly foldable pins",
      "Small size"
    ],
    "limitation": "Single port only",
    "compatibleWith": []
  },
  {
    "id": "m9",
    "name": "Reserve 27K",
    "brand": "AERIS",
    "category": "Mobile & Power",
    "kind": "Power banks",
    "priceCents": 7900,
    "costCents": 5688,
    "stock": 8,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Capacity": "27,000 mAh",
      "Output": "45 W USB-C",
      "Ports": "2 USB-C · 1 USB-A",
      "Weight": "420 g",
      "Display": "Percentage display"
    },
    "strengths": [
      "High capacity",
      "On-device percentage"
    ],
    "limitation": "Heavier for daily carry",
    "compatibleWith": []
  },
  {
    "id": "m10",
    "name": "Lightning to USB-C",
    "brand": "NORD",
    "category": "Mobile & Power",
    "kind": "Cables",
    "priceCents": 1800,
    "costCents": 1152,
    "stock": 27,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Power": "20 W",
      "Length": "1 m",
      "Connectors": "USB-C to Lightning",
      "Data": "USB 2.0",
      "Certification": "MFi-style claim; certification not independently verified"
    },
    "strengths": [
      "Common phone connector",
      "Reliable length"
    ],
    "limitation": "20 W max for Lightning devices",
    "compatibleWith": []
  },
  {
    "id": "m11",
    "name": "Multi-Port Hub Charger",
    "brand": "KEYSTONE",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 6900,
    "costCents": 4416,
    "stock": 11,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "65 W total",
      "Ports": "2 USB-C · 2 USB-A",
      "Protocol": "USB PD 3.0",
      "Form": "Desktop brick"
    },
    "strengths": [
      "Four ports for desk use",
      "Decent total power"
    ],
    "limitation": "Not GaN-compact",
    "compatibleWith": []
  },
  {
    "id": "m12",
    "name": "Wireless Pad 15W",
    "brand": "SONORA",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 3200,
    "costCents": 2048,
    "stock": 25,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "15 W max",
      "Standard": "Qi",
      "Indicators": "LED status",
      "Cable": "USB-C included"
    },
    "strengths": [
      "Simple wireless top-up",
      "Low desk clutter"
    ],
    "limitation": "Slower than wired PD",
    "compatibleWith": []
  },
  {
    "id": "m13",
    "name": "Travel Adapter Universal",
    "brand": "VOLT",
    "category": "Mobile & Power",
    "kind": "Chargers",
    "priceCents": 3500,
    "costCents": 2240,
    "stock": 17,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Output": "No built-in charging",
      "Ports": "2 USB-A · 1 USB-C passthrough",
      "Regions": "US · EU · UK · AU",
      "Safety": "Fuse protected"
    },
    "strengths": [
      "Multi-region travel",
      "Fuse protection"
    ],
    "limitation": "Does not convert voltage",
    "compatibleWith": []
  },
  {
    "id": "m14",
    "name": "USB-C to HDMI 4K",
    "brand": "KEYSTONE",
    "category": "Mobile & Power",
    "kind": "Cables",
    "priceCents": 2800,
    "costCents": 1792,
    "stock": 20,
    "imageUrl": "/products/fallback/mobile-power.svg",
    "specs": {
      "Resolution": "4K 60 Hz",
      "Length": "1.8 m",
      "Connectors": "USB-C to HDMI",
      "HDR": "Supported"
    },
    "strengths": [
      "4K display out",
      "Common docking use"
    ],
    "limitation": "Requires DisplayPort Alt Mode host",
    "compatibleWith": []
  },
  {
    "id": "w1",
    "name": "Type 75",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Keyboards",
    "priceCents": 9900,
    "costCents": 6336,
    "stock": 16,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Layout": "75% · 84 keys",
      "Connectivity": "USB-C · Bluetooth",
      "Switches": "Tactile mechanical",
      "Platforms": "Windows · macOS"
    },
    "strengths": [
      "Compact mechanical layout",
      "Windows and macOS"
    ],
    "limitation": "No number pad",
    "compatibleWith": [
      "w2",
      "w3"
    ]
  },
  {
    "id": "w2",
    "name": "Glide Anywhere",
    "brand": "NORD",
    "category": "Computing & Workspace",
    "kind": "Mice",
    "priceCents": 4900,
    "costCents": 3185,
    "stock": 22,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Sensor": "4,000 DPI",
      "Connectivity": "Bluetooth · USB receiver",
      "Buttons": "6",
      "Platforms": "Windows · macOS"
    },
    "strengths": [
      "Two connection modes",
      "Six configurable buttons"
    ],
    "limitation": "Right-handed shape",
    "compatibleWith": [
      "w1",
      "w3"
    ]
  },
  {
    "id": "w3",
    "name": "Hub Pro 7",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Docks and hubs",
    "priceCents": 7900,
    "costCents": 5214,
    "stock": 13,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Ports": "HDMI 4K · 3 USB-A · 2 USB-C · SD · Ethernet",
      "Power": "Pass-through 100 W",
      "Form": "Compact aluminum"
    },
    "strengths": [
      "Single-cable expansion",
      "100 W pass-through"
    ],
    "limitation": "Requires USB-C host with DP Alt Mode",
    "compatibleWith": [
      "w1",
      "w2"
    ]
  },
  {
    "id": "w4",
    "name": "Laptop Lume 14",
    "brand": "AERIS",
    "category": "Computing & Workspace",
    "kind": "Laptops",
    "priceCents": 100000,
    "costCents": 67000,
    "stock": 4,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Display": "14-inch 2.2K",
      "Processor": "NovaCore octa-core",
      "RAM": "16 GB",
      "Storage": "512 GB SSD",
      "Weight": "1.35 kg",
      "Battery": "Up to 12 hours (illustrative)"
    },
    "strengths": [
      "Balanced portable work machine",
      "Good battery claim"
    ],
    "limitation": "Illustrative configuration; verify before purchase",
    "compatibleWith": []
  },
  {
    "id": "w5",
    "name": "Laptop Lume 16",
    "brand": "AERIS",
    "category": "Computing & Workspace",
    "kind": "Laptops",
    "priceCents": 140000,
    "costCents": 95200,
    "stock": 2,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Display": "16-inch 3K",
      "Processor": "VantaCore performance series",
      "RAM": "32 GB",
      "Storage": "1 TB SSD",
      "Weight": "1.85 kg",
      "Battery": "Up to 10 hours (illustrative)"
    },
    "strengths": [
      "Larger screen for creative work",
      "More RAM"
    ],
    "limitation": "Heavier than 14-inch models",
    "compatibleWith": []
  },
  {
    "id": "w6",
    "name": "Laptop Nimbus Air 13",
    "brand": "NORD",
    "category": "Computing & Workspace",
    "kind": "Laptops",
    "priceCents": 90000,
    "costCents": 62100,
    "stock": 7,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Display": "13.3-inch FHD",
      "Processor": "NovaCore efficiency series",
      "RAM": "8 GB",
      "Storage": "256 GB SSD",
      "Weight": "1.1 kg",
      "Battery": "Up to 14 hours (illustrative)"
    },
    "strengths": [
      "Lightest laptop in catalog",
      "Long battery claim"
    ],
    "limitation": "8 GB RAM may limit heavy multitasking",
    "compatibleWith": []
  },
  {
    "id": "w7",
    "name": "Ergo Split Keys",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Keyboards",
    "priceCents": 12900,
    "costCents": 9030,
    "stock": 9,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Layout": "Split ergonomic",
      "Connectivity": "USB-C · Bluetooth",
      "Switches": "Low-profile tactile",
      "Platforms": "Windows · macOS · Linux"
    },
    "strengths": [
      "Ergonomic split design",
      "Multi-OS"
    ],
    "limitation": "Learning curve for split layout",
    "compatibleWith": []
  },
  {
    "id": "w8",
    "name": "Precision Trackball",
    "brand": "NORD",
    "category": "Computing & Workspace",
    "kind": "Mice",
    "priceCents": 5900,
    "costCents": 4189,
    "stock": 11,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Sensor": "Trackball",
      "Connectivity": "USB · Bluetooth",
      "Buttons": "5",
      "Platforms": "Windows · macOS"
    },
    "strengths": [
      "Minimal desk movement",
      "Precise cursor control"
    ],
    "limitation": "Different muscle memory than mice",
    "compatibleWith": []
  },
  {
    "id": "w9",
    "name": "Laptop Sleeve 14",
    "brand": "SONORA",
    "category": "Computing & Workspace",
    "kind": "Laptop sleeves",
    "priceCents": 3500,
    "costCents": 2520,
    "stock": 30,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Fits": "Up to 14-inch",
      "Material": "Neoprene + felt",
      "Pockets": "Front accessory pocket",
      "Closure": "Zipper"
    },
    "strengths": [
      "Light protection",
      "Accessory pocket"
    ],
    "limitation": "Not a hard-shell case",
    "compatibleWith": []
  },
  {
    "id": "w10",
    "name": "Laptop Sleeve 16",
    "brand": "SONORA",
    "category": "Computing & Workspace",
    "kind": "Laptop sleeves",
    "priceCents": 3900,
    "costCents": 2496,
    "stock": 18,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Fits": "Up to 16-inch",
      "Material": "Neoprene + felt",
      "Pockets": "Front accessory pocket",
      "Closure": "Zipper"
    },
    "strengths": [
      "Fits larger laptops",
      "Soft lining"
    ],
    "limitation": "Bulkier than 14-inch sleeve",
    "compatibleWith": []
  },
  {
    "id": "w11",
    "name": "Monitor Arm Single",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Stands",
    "priceCents": 8900,
    "costCents": 5696,
    "stock": 10,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Capacity": "Up to 9 kg",
      "Mount": "VESA 75/100",
      "Adjust": "Height · tilt · swivel · rotate",
      "Clamp": "Desk clamp included"
    },
    "strengths": [
      "Full range of motion",
      "Desk space recovery"
    ],
    "limitation": "Requires VESA-compatible monitor",
    "compatibleWith": []
  },
  {
    "id": "w12",
    "name": "Laptop Stand Aluminum",
    "brand": "NORD",
    "category": "Computing & Workspace",
    "kind": "Stands",
    "priceCents": 4500,
    "costCents": 2880,
    "stock": 24,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Material": "Aluminum",
      "Adjust": "6 angles",
      "Ventilation": "Open design",
      "Fits": "Up to 17-inch"
    },
    "strengths": [
      "Cooling airflow",
      "Multiple angles"
    ],
    "limitation": "Does not raise keyboard height enough for all users",
    "compatibleWith": []
  },
  {
    "id": "w13",
    "name": "Webcam 4K Pro",
    "brand": "AERIS",
    "category": "Computing & Workspace",
    "kind": "Webcams",
    "priceCents": 12900,
    "costCents": 8256,
    "stock": 8,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Resolution": "4K 30 fps · 1080p 60 fps",
      "FOV": "90°",
      "Microphone": "Dual stereo",
      "Mount": "Clip + tripod thread"
    },
    "strengths": [
      "4K option",
      "Built-in mics"
    ],
    "limitation": "Requires good lighting for best results",
    "compatibleWith": []
  },
  {
    "id": "w14",
    "name": "Webcam FHD Quiet",
    "brand": "NORD",
    "category": "Computing & Workspace",
    "kind": "Webcams",
    "priceCents": 5900,
    "costCents": 3776,
    "stock": 19,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Resolution": "1080p 30 fps",
      "FOV": "78°",
      "Microphone": "Single with noise reduction",
      "Mount": "Clip"
    },
    "strengths": [
      "Affordable 1080p",
      "Noise-reduced mic"
    ],
    "limitation": "No 4K or 60 fps",
    "compatibleWith": []
  },
  {
    "id": "w15",
    "name": "USB-C Dock Mini",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Docks and hubs",
    "priceCents": 4900,
    "costCents": 3136,
    "stock": 15,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Ports": "HDMI · 2 USB-A · USB-C · SD",
      "Power": "Pass-through 60 W",
      "Form": "Pocketable"
    },
    "strengths": [
      "Very portable",
      "Essential ports"
    ],
    "limitation": "Fewer ports than Hub Pro 7",
    "compatibleWith": []
  },
  {
    "id": "w16",
    "name": "Mechanical Tenkeyless",
    "brand": "KEYSTONE",
    "category": "Computing & Workspace",
    "kind": "Keyboards",
    "priceCents": 7900,
    "costCents": 5056,
    "stock": 14,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Layout": "TKL · 87 keys",
      "Connectivity": "USB-C only",
      "Switches": "Linear mechanical",
      "Platforms": "Windows · macOS"
    },
    "strengths": [
      "Classic TKL size",
      "Linear switches"
    ],
    "limitation": "No Bluetooth option",
    "compatibleWith": []
  },
  {
    "id": "s1",
    "name": "Sense Cam Indoor",
    "brand": "AERIS",
    "category": "Smart Home & Security",
    "kind": "Smart cameras",
    "priceCents": 6900,
    "costCents": 4416,
    "stock": 18,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Resolution": "1080p",
      "Night": "Infrared",
      "Audio": "Two-way",
      "Storage": "Local + cloud (illustrative)",
      "Power": "USB-C"
    },
    "strengths": [
      "Two-way audio",
      "Night vision"
    ],
    "limitation": "Indoor use only",
    "compatibleWith": []
  },
  {
    "id": "s2",
    "name": "Sense Cam Outdoor",
    "brand": "AERIS",
    "category": "Smart Home & Security",
    "kind": "Smart cameras",
    "priceCents": 9900,
    "costCents": 6435,
    "stock": 9,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Resolution": "2K",
      "Night": "Color night vision",
      "Audio": "Two-way",
      "Weather": "IP66",
      "Power": "Wired"
    },
    "strengths": [
      "Weather-resistant",
      "Higher resolution"
    ],
    "limitation": "Requires outdoor power access",
    "compatibleWith": []
  },
  {
    "id": "s3",
    "name": "Door Sense",
    "brand": "NORD",
    "category": "Smart Home & Security",
    "kind": "Smart sensors",
    "priceCents": 2900,
    "costCents": 1914,
    "stock": 27,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Type": "Contact sensor",
      "Protocol": "Zigbee 3.0",
      "Battery": "2 years claim",
      "Alerts": "App push"
    },
    "strengths": [
      "Long battery claim",
      "Simple install"
    ],
    "limitation": "Requires compatible hub",
    "compatibleWith": []
  },
  {
    "id": "s4",
    "name": "Smart Plug Duo",
    "brand": "VOLT",
    "category": "Smart Home & Security",
    "kind": "Smart plugs",
    "priceCents": 3500,
    "costCents": 2345,
    "stock": 32,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Count": "2 plugs",
      "Protocol": "Wi-Fi",
      "Power": "15 A each",
      "Scheduling": "App + voice (illustrative)"
    },
    "strengths": [
      "No hub required",
      "Scheduling"
    ],
    "limitation": "Uses Wi-Fi bandwidth",
    "compatibleWith": []
  },
  {
    "id": "s5",
    "name": "Temp & Humidity Sense",
    "brand": "NORD",
    "category": "Smart Home & Security",
    "kind": "Smart sensors",
    "priceCents": 2400,
    "costCents": 1632,
    "stock": 21,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Metrics": "Temperature · humidity",
      "Protocol": "Zigbee 3.0",
      "Battery": "18 months claim",
      "Display": "E-ink optional"
    },
    "strengths": [
      "Dual metrics",
      "Low power"
    ],
    "limitation": "Hub required for full automation",
    "compatibleWith": []
  },
  {
    "id": "s6",
    "name": "Motion Guard",
    "brand": "AERIS",
    "category": "Smart Home & Security",
    "kind": "Smart sensors",
    "priceCents": 3900,
    "costCents": 2691,
    "stock": 14,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Type": "PIR motion",
      "Range": "8 m",
      "Protocol": "Zigbee 3.0",
      "Night": "Works in dark"
    },
    "strengths": [
      "Reliable PIR",
      "Dark operation"
    ],
    "limitation": "Pets may trigger false alerts",
    "compatibleWith": []
  },
  {
    "id": "s7",
    "name": "Smart Bulb Color 2-pack",
    "brand": "VOLT",
    "category": "Smart Home & Security",
    "kind": "Smart lighting",
    "priceCents": 4500,
    "costCents": 3150,
    "stock": 25,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Type": "A19 color",
      "Protocol": "Wi-Fi",
      "Brightness": "800 lm",
      "Features": "Scenes · schedules"
    },
    "strengths": [
      "No hub needed",
      "Full color"
    ],
    "limitation": "Two bulbs only in pack",
    "compatibleWith": []
  },
  {
    "id": "s8",
    "name": "Doorbell Cam",
    "brand": "AERIS",
    "category": "Smart Home & Security",
    "kind": "Smart cameras",
    "priceCents": 11900,
    "costCents": 8449,
    "stock": 6,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Resolution": "1536p",
      "Night": "Infrared",
      "Audio": "Two-way",
      "Power": "Existing doorbell or battery",
      "Storage": "Local + cloud (illustrative)"
    },
    "strengths": [
      "Doorbell form factor",
      "Two-way talk"
    ],
    "limitation": "Installation may require wiring knowledge",
    "compatibleWith": []
  },
  {
    "id": "s9",
    "name": "Leak Guard",
    "brand": "NORD",
    "category": "Smart Home & Security",
    "kind": "Smart sensors",
    "priceCents": 3200,
    "costCents": 2304,
    "stock": 16,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Type": "Water leak",
      "Protocol": "Zigbee 3.0",
      "Battery": "2 years claim",
      "Alerts": "Immediate push"
    },
    "strengths": [
      "Early leak detection",
      "Long battery"
    ],
    "limitation": "Requires hub and placement near risk areas",
    "compatibleWith": []
  },
  {
    "id": "s10",
    "name": "Smart Switch Dimmer",
    "brand": "VOLT",
    "category": "Smart Home & Security",
    "kind": "Smart lighting",
    "priceCents": 4800,
    "costCents": 3072,
    "stock": 12,
    "imageUrl": "/products/fallback/smart-home.svg",
    "specs": {
      "Type": "In-wall dimmer",
      "Protocol": "Wi-Fi",
      "Load": "LED · CFL · incandescent",
      "Neutral": "Required"
    },
    "strengths": [
      "Replaces existing switch",
      "Dimmer support"
    ],
    "limitation": "Neutral wire usually required",
    "compatibleWith": []
  },
  {
    "id": "v1",
    "name": "Dash Cam Dual",
    "brand": "AERIS",
    "category": "Automotive Gadgets",
    "kind": "Dash cams",
    "priceCents": 12900,
    "costCents": 8256,
    "stock": 11,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Resolution": "Front 1440p · Rear 1080p",
      "Night": "WDR",
      "Storage": "MicroSD up to 128 GB",
      "Power": "Cigarette lighter"
    },
    "strengths": [
      "Front + rear coverage",
      "WDR night"
    ],
    "limitation": "MicroSD not included",
    "compatibleWith": []
  },
  {
    "id": "v2",
    "name": "Phone Mount Mag",
    "brand": "NORD",
    "category": "Automotive Gadgets",
    "kind": "Phone mounts",
    "priceCents": 2900,
    "costCents": 1885,
    "stock": 34,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Type": "Magnetic vent mount",
      "Magnets": "Strong N52 (illustrative)",
      "Compatibility": "Most phones with metal plate or MagSafe-style",
      "Rotate": "360°"
    },
    "strengths": [
      "Quick attach/detach",
      "360° rotation"
    ],
    "limitation": "Vent mount may not fit all vents",
    "compatibleWith": []
  },
  {
    "id": "v3",
    "name": "OBD Reader Basic",
    "brand": "VOLT",
    "category": "Automotive Gadgets",
    "kind": "OBD tools",
    "priceCents": 3900,
    "costCents": 2574,
    "stock": 15,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Protocol": "OBD-II",
      "Connectivity": "Bluetooth",
      "App": "Companion app support; app name not recorded",
      "Codes": "Read + clear"
    },
    "strengths": [
      "Bluetooth convenience",
      "Code reading"
    ],
    "limitation": "Basic diagnostics only",
    "compatibleWith": []
  },
  {
    "id": "v4",
    "name": "Car Vacuum Compact",
    "brand": "NORD",
    "category": "Automotive Gadgets",
    "kind": "Car care",
    "priceCents": 4500,
    "costCents": 3015,
    "stock": 13,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Power": "12 V",
      "Suction": "Not recorded",
      "Cord": "4 m",
      "Attachments": "3 nozzles"
    },
    "strengths": [
      "Long cord",
      "Multiple nozzles"
    ],
    "limitation": "Requires car 12 V power while running",
    "compatibleWith": []
  },
  {
    "id": "v5",
    "name": "Tire Inflator Portable",
    "brand": "VOLT",
    "category": "Automotive Gadgets",
    "kind": "Car care",
    "priceCents": 5900,
    "costCents": 4012,
    "stock": 10,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Power": "12 V · rechargeable",
      "Max pressure": "150 PSI",
      "Display": "Digital",
      "Modes": "Car · bike · ball"
    },
    "strengths": [
      "Rechargeable option",
      "Digital readout"
    ],
    "limitation": "Not for heavy truck tires",
    "compatibleWith": []
  },
  {
    "id": "v6",
    "name": "Dash Cam Single",
    "brand": "AERIS",
    "category": "Automotive Gadgets",
    "kind": "Dash cams",
    "priceCents": 7900,
    "costCents": 5451,
    "stock": 17,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Resolution": "1440p",
      "Night": "WDR",
      "Storage": "MicroSD up to 128 GB",
      "Power": "Cigarette lighter",
      "GPS": "Optional module"
    },
    "strengths": [
      "Lower price than dual",
      "Good resolution"
    ],
    "limitation": "Front only; GPS sold separately",
    "compatibleWith": []
  },
  {
    "id": "v7",
    "name": "Seat Gap Organizer",
    "brand": "SONORA",
    "category": "Automotive Gadgets",
    "kind": "Car organizers",
    "priceCents": 1800,
    "costCents": 1260,
    "stock": 40,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Material": "PU leather + felt",
      "Pockets": "Multiple",
      "Fit": "Most front seats",
      "Charge": "Pass-through holes"
    },
    "strengths": [
      "Keeps small items accessible",
      "Charge cable friendly"
    ],
    "limitation": "Cosmetic rather than structural",
    "compatibleWith": []
  },
  {
    "id": "v8",
    "name": "Wireless Car Charger Mount",
    "brand": "VOLT",
    "category": "Automotive Gadgets",
    "kind": "Phone mounts",
    "priceCents": 4900,
    "costCents": 3479,
    "stock": 19,
    "imageUrl": "/products/fallback/automotive.svg",
    "specs": {
      "Charging": "15 W Qi",
      "Mount": "Air vent or dash",
      "Auto": "Auto-clamp",
      "Compatibility": "Qi phones"
    },
    "strengths": [
      "Charges while mounted",
      "Auto clamp"
    ],
    "limitation": "Requires 12 V power for charging",
    "compatibleWith": []
  },
  {
    "id": "t1",
    "name": "Travel Adapter Pro",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Travel adapters",
    "priceCents": 4500,
    "costCents": 2880,
    "stock": 20,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Regions": "US · EU · UK · AU · more",
      "USB": "2 USB-A · 1 USB-C 30 W",
      "Safety": "Surge + fuse",
      "Form": "Compact cube"
    },
    "strengths": [
      "Built-in 30 W USB-C",
      "Wide region coverage"
    ],
    "limitation": "Does not convert voltage",
    "compatibleWith": [
      "m1",
      "m2",
      "m3"
    ]
  },
  {
    "id": "t2",
    "name": "Mobile Wi-Fi Go",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Portable routers",
    "priceCents": 7900,
    "costCents": 5135,
    "stock": 3,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Network": "4G LTE",
      "WiFi": "Wi-Fi 5",
      "Battery": "3,000 mAh",
      "SIM": "Nano-SIM required"
    },
    "strengths": [
      "Portable Wi-Fi network"
    ],
    "limitation": "Data plan not included",
    "compatibleWith": []
  },
  {
    "id": "t3",
    "name": "Packing Cubes Set",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Travel organizers",
    "priceCents": 3200,
    "costCents": 2112,
    "stock": 28,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Pieces": "4 cubes",
      "Material": "Nylon",
      "Sizes": "S · M · L · XL",
      "Closure": "Mesh + zipper"
    },
    "strengths": [
      "Organize luggage",
      "Mesh visibility"
    ],
    "limitation": "Not waterproof",
    "compatibleWith": []
  },
  {
    "id": "t4",
    "name": "Neck Pillow Memory",
    "brand": "NORD",
    "category": "Travel & Portable Tech",
    "kind": "Travel comfort",
    "priceCents": 2900,
    "costCents": 1943,
    "stock": 22,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Fill": "Memory foam",
      "Cover": "Removable · washable",
      "Form": "U-shape",
      "Carry": "Clip included"
    },
    "strengths": [
      "Supportive foam",
      "Washable cover"
    ],
    "limitation": "Bulkier than inflatable options",
    "compatibleWith": []
  },
  {
    "id": "t5",
    "name": "Portable SSD 1TB",
    "brand": "KEYSTONE",
    "category": "Travel & Portable Tech",
    "kind": "Storage",
    "priceCents": 9900,
    "costCents": 6732,
    "stock": 12,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Capacity": "1 TB",
      "Interface": "USB-C 10 Gbps",
      "Speed": "Up to 1050 MB/s (illustrative)",
      "Form": "Pocket SSD"
    },
    "strengths": [
      "Fast transfers",
      "Compact"
    ],
    "limitation": "Illustrative speed profile; verify host-device performance",
    "compatibleWith": []
  },
  {
    "id": "t6",
    "name": "Luggage Scale Digital",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Travel tools",
    "priceCents": 1800,
    "costCents": 1242,
    "stock": 35,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Max": "50 kg",
      "Display": "LCD",
      "Power": "CR2032",
      "Units": "kg · lb"
    },
    "strengths": [
      "Avoid overweight fees",
      "Simple"
    ],
    "limitation": "Battery not rechargeable",
    "compatibleWith": []
  },
  {
    "id": "t7",
    "name": "Universal SIM Adapter",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Travel tools",
    "priceCents": 900,
    "costCents": 630,
    "stock": 50,
    "imageUrl": "/products/t7.webp",
    "specs": {
      "Sizes": "Nano · Micro · Standard",
      "Material": "Metal + plastic",
      "Tool": "Ejector pin included"
    },
    "strengths": [
      "All common SIM sizes",
      "Inexpensive"
    ],
    "limitation": "Physical adapter only, no eSIM",
    "compatibleWith": []
  },
  {
    "id": "t8",
    "name": "Portable Monitor 15.6",
    "brand": "AERIS",
    "category": "Travel & Portable Tech",
    "kind": "Monitors",
    "priceCents": 18900,
    "costCents": 13419,
    "stock": 5,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Size": "15.6-inch FHD",
      "Ports": "USB-C · mini HDMI",
      "Weight": "780 g",
      "Stand": "Smart case included"
    },
    "strengths": [
      "Second screen for travel",
      "USB-C single cable"
    ],
    "limitation": "Brightness lower than desktop monitors",
    "compatibleWith": []
  },
  {
    "id": "t9",
    "name": "Noise Plug Set",
    "brand": "SONORA",
    "category": "Travel & Portable Tech",
    "kind": "Travel comfort",
    "priceCents": 1200,
    "costCents": 864,
    "stock": 45,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Type": "Foam earplugs",
      "SNR": "33 dB",
      "Pairs": "10 pairs",
      "Case": "Carry case included"
    },
    "strengths": [
      "Inexpensive hearing protection",
      "Multiple pairs"
    ],
    "limitation": "Disposable style",
    "compatibleWith": []
  },
  {
    "id": "t10",
    "name": "Cable Organizer Kit",
    "brand": "ROAM",
    "category": "Travel & Portable Tech",
    "kind": "Travel organizers",
    "priceCents": 1500,
    "costCents": 960,
    "stock": 38,
    "imageUrl": "/products/fallback/travel.svg",
    "specs": {
      "Pieces": "Ties · pouch · clips",
      "Material": "Elastic + fabric",
      "Capacity": "Small electronics cables"
    },
    "strengths": [
      "Reduces cable chaos",
      "Reusable"
    ],
    "limitation": "Does not charge or convert",
    "compatibleWith": []
  },
  {
    "id": "c1",
    "name": "Creator Mic USB",
    "brand": "SONORA",
    "category": "Creator & Photography",
    "kind": "Microphones",
    "priceCents": 7900,
    "costCents": 5056,
    "stock": 17,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Pattern": "Cardioid",
      "Connection": "USB-C",
      "Audio": "24-bit / 48 kHz",
      "Monitoring": "3.5 mm headphone out"
    },
    "strengths": [
      "Direct headphone monitoring",
      "USB-C connection"
    ],
    "limitation": "No XLR output",
    "compatibleWith": [
      "c2",
      "c3"
    ]
  },
  {
    "id": "c2",
    "name": "Softbox Light Mini",
    "brand": "AERIS",
    "category": "Creator & Photography",
    "kind": "Lighting",
    "priceCents": 5900,
    "costCents": 3835,
    "stock": 14,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Power": "USB-C powered",
      "Temperature": "3200–5600 K",
      "Mount": "Desktop stand",
      "Diffusion": "Softbox included"
    },
    "strengths": [
      "Adjustable color temperature",
      "Soft diffusion"
    ],
    "limitation": "Lower output than studio lights",
    "compatibleWith": [
      "c1",
      "c3"
    ]
  },
  {
    "id": "c3",
    "name": "Desk Tripod Flex",
    "brand": "NORD",
    "category": "Creator & Photography",
    "kind": "Tripods",
    "priceCents": 3500,
    "costCents": 2310,
    "stock": 23,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Height": "Up to 30 cm",
      "Head": "Ball head",
      "Mount": "1/4-20",
      "Legs": "Flexible"
    },
    "strengths": [
      "Flexible legs for odd angles",
      "Compact"
    ],
    "limitation": "Desktop height only",
    "compatibleWith": [
      "c1",
      "c2"
    ]
  },
  {
    "id": "c4",
    "name": "Lav Mic Wireless",
    "brand": "SONORA",
    "category": "Creator & Photography",
    "kind": "Microphones",
    "priceCents": 9900,
    "costCents": 6633,
    "stock": 9,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Type": "Wireless lavalier",
      "Range": "50 m (illustrative)",
      "Battery": "6 hours",
      "Output": "3.5 mm · USB-C receiver"
    },
    "strengths": [
      "Wireless freedom",
      "Phone + camera friendly"
    ],
    "limitation": "Range depends on environment",
    "compatibleWith": []
  },
  {
    "id": "c5",
    "name": "Ring Light 10-inch",
    "brand": "AERIS",
    "category": "Creator & Photography",
    "kind": "Lighting",
    "priceCents": 4500,
    "costCents": 3060,
    "stock": 16,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Size": "10-inch",
      "Temperature": "3200–5600 K",
      "Power": "USB",
      "Mount": "Phone holder + stand"
    },
    "strengths": [
      "Even facial lighting",
      "Phone-friendly"
    ],
    "limitation": "Small diameter for full-body",
    "compatibleWith": []
  },
  {
    "id": "c6",
    "name": "Action Mount Kit",
    "brand": "NORD",
    "category": "Creator & Photography",
    "kind": "Mounts",
    "priceCents": 3900,
    "costCents": 2691,
    "stock": 18,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Pieces": "Handle · chest · helmet · suction",
      "Compatibility": "Common action camera thread",
      "Material": "Plastic + rubber"
    },
    "strengths": [
      "Multiple mounting options",
      "Action-oriented"
    ],
    "limitation": "Camera not included",
    "compatibleWith": []
  },
  {
    "id": "c7",
    "name": "SD Card 128GB V30",
    "brand": "KEYSTONE",
    "category": "Creator & Photography",
    "kind": "Storage",
    "priceCents": 2400,
    "costCents": 1680,
    "stock": 40,
    "imageUrl": "/products/c7.webp",
    "specs": {
      "Capacity": "128 GB",
      "Speed": "V30 · U3",
      "Type": "microSDXC + adapter",
      "Write": "Up to 90 MB/s (illustrative)"
    },
    "strengths": [
      "Good for 4K video",
      "Adapter included"
    ],
    "limitation": "Illustrative speed profile; verify host-device performance",
    "compatibleWith": []
  },
  {
    "id": "c8",
    "name": "Gimbal Mini 3-axis",
    "brand": "AERIS",
    "category": "Creator & Photography",
    "kind": "Stabilizers",
    "priceCents": 12900,
    "costCents": 9159,
    "stock": 7,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Axes": "3-axis",
      "Payload": "Up to 280 g",
      "Battery": "8 hours (illustrative)",
      "Modes": "Follow · lock · selfie"
    },
    "strengths": [
      "Smooth handheld video",
      "Multiple modes"
    ],
    "limitation": "Payload limit excludes heavier phones/cases",
    "compatibleWith": []
  },
  {
    "id": "c9",
    "name": "Background Stand Kit",
    "brand": "NORD",
    "category": "Creator & Photography",
    "kind": "Studio gear",
    "priceCents": 6900,
    "costCents": 4968,
    "stock": 8,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Width": "Up to 2 m",
      "Height": "Up to 2 m",
      "Material": "Aluminum",
      "Includes": "Clips · carry bag"
    },
    "strengths": [
      "Portable backdrop support",
      "Carry bag"
    ],
    "limitation": "Backdrop fabric sold separately",
    "compatibleWith": []
  },
  {
    "id": "c10",
    "name": "Shotgun Mic Compact",
    "brand": "SONORA",
    "category": "Creator & Photography",
    "kind": "Microphones",
    "priceCents": 8900,
    "costCents": 5696,
    "stock": 11,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Pattern": "Supercardioid",
      "Connection": "3.5 mm",
      "Power": "Plug-in power",
      "Shock": "Mount included"
    },
    "strengths": [
      "Directional for video",
      "Shock mount"
    ],
    "limitation": "Requires camera with plug-in power",
    "compatibleWith": []
  },
  {
    "id": "c11",
    "name": "LED Panel 12-inch",
    "brand": "AERIS",
    "category": "Creator & Photography",
    "kind": "Lighting",
    "priceCents": 9900,
    "costCents": 6336,
    "stock": 6,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Size": "12-inch panel",
      "Temperature": "3200–5600 K",
      "Power": "AC · battery option",
      "Brightness": "High-output LED array"
    },
    "strengths": [
      "Higher output than mini softbox",
      "Battery option"
    ],
    "limitation": "Battery sold separately",
    "compatibleWith": []
  },
  {
    "id": "c12",
    "name": "Phone Cage Rig",
    "brand": "KEYSTONE",
    "category": "Creator & Photography",
    "kind": "Mounts",
    "priceCents": 5500,
    "costCents": 3520,
    "stock": 13,
    "imageUrl": "/products/fallback/creator.svg",
    "specs": {
      "Fit": "Most modern phones",
      "Cold shoes": "2",
      "Handles": "Side grip",
      "Mount": "1/4-20 bottom"
    },
    "strengths": [
      "Modular phone video",
      "Cold shoe accessories"
    ],
    "limitation": "Adds bulk to phone",
    "compatibleWith": []
  },
  {
    "id": "r1",
    "name": "Pulse Band Pro",
    "brand": "NORD",
    "category": "Wearables",
    "kind": "Fitness bands",
    "priceCents": 7900,
    "costCents": 5056,
    "stock": 20,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Display": "AMOLED 1.4-inch",
      "Sensors": "Heart · SpO2 · sleep",
      "Battery": "Up to 14 days (illustrative)",
      "Water": "5 ATM"
    },
    "strengths": [
      "Long battery claim",
      "Core health metrics"
    ],
    "limitation": "Not a medical device",
    "compatibleWith": []
  },
  {
    "id": "r2",
    "name": "Watch Air Lite",
    "brand": "AERIS",
    "category": "Wearables",
    "kind": "Smartwatches",
    "priceCents": 14900,
    "costCents": 9685,
    "stock": 9,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Display": "1.3-inch always-on",
      "Sensors": "Heart · GPS · SpO2",
      "Battery": "Up to 2 days (illustrative)",
      "Water": "5 ATM"
    },
    "strengths": [
      "Built-in GPS",
      "Always-on option"
    ],
    "limitation": "Shorter battery than band",
    "compatibleWith": []
  },
  {
    "id": "r3",
    "name": "Sleep Ring Sense",
    "brand": "SONORA",
    "category": "Wearables",
    "kind": "Rings",
    "priceCents": 19900,
    "costCents": 13134,
    "stock": 5,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Sensors": "Heart · temp · movement",
      "Battery": "Up to 7 days (illustrative)",
      "App": "Sleep scoring",
      "Sizes": "Multiple"
    },
    "strengths": [
      "Discreet form",
      "Sleep focus"
    ],
    "limitation": "Limited daytime features",
    "compatibleWith": []
  },
  {
    "id": "r4",
    "name": "Kids Tracker Clip",
    "brand": "NORD",
    "category": "Wearables",
    "kind": "Trackers",
    "priceCents": 4900,
    "costCents": 3283,
    "stock": 16,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Form": "Clip-on",
      "Sensors": "Steps · activity",
      "Battery": "Up to 30 days (illustrative)",
      "Alerts": "Parent app"
    },
    "strengths": [
      "Simple for children",
      "Long battery"
    ],
    "limitation": "No GPS on device",
    "compatibleWith": []
  },
  {
    "id": "r5",
    "name": "Sport Watch Rugged",
    "brand": "AERIS",
    "category": "Wearables",
    "kind": "Smartwatches",
    "priceCents": 17900,
    "costCents": 12172,
    "stock": 7,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Display": "1.4-inch MIP",
      "Sensors": "GPS · heart · barometer",
      "Battery": "Up to 20 days (illustrative)",
      "Water": "10 ATM"
    },
    "strengths": [
      "Long battery + rugged",
      "Outdoor metrics"
    ],
    "limitation": "Lower resolution display",
    "compatibleWith": []
  },
  {
    "id": "r6",
    "name": "Posture Clip",
    "brand": "SONORA",
    "category": "Wearables",
    "kind": "Trackers",
    "priceCents": 3900,
    "costCents": 2691,
    "stock": 14,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Type": "Posture reminder",
      "Form": "Clip",
      "Battery": "Up to 10 days (illustrative)",
      "Alerts": "Vibration"
    },
    "strengths": [
      "Simple posture feedback",
      "Discrete"
    ],
    "limitation": "Single-purpose device",
    "compatibleWith": []
  },
  {
    "id": "r7",
    "name": "Band Sport Colors",
    "brand": "NORD",
    "category": "Wearables",
    "kind": "Fitness bands",
    "priceCents": 5900,
    "costCents": 4130,
    "stock": 25,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Display": "Color TFT",
      "Sensors": "Heart · steps",
      "Battery": "Up to 10 days (illustrative)",
      "Water": "5 ATM",
      "Bands": "Interchangeable"
    },
    "strengths": [
      "Color screen",
      "Swappable bands"
    ],
    "limitation": "Fewer sensors than Pro",
    "compatibleWith": []
  },
  {
    "id": "r8",
    "name": "Hybrid Watch Classic",
    "brand": "AERIS",
    "category": "Wearables",
    "kind": "Smartwatches",
    "priceCents": 12900,
    "costCents": 9159,
    "stock": 11,
    "imageUrl": "/products/fallback/wearables.svg",
    "specs": {
      "Display": "Analog + hidden digital",
      "Sensors": "Steps · sleep · notifications",
      "Battery": "Up to 6 months (illustrative)",
      "Water": "5 ATM"
    },
    "strengths": [
      "Traditional look",
      "Very long battery"
    ],
    "limitation": "Limited smart features",
    "compatibleWith": []
  },
  {
    "id": "n1",
    "name": "Mesh Wi-Fi Duo",
    "brand": "KEYSTONE",
    "category": "Networking & Storage",
    "kind": "Routers",
    "priceCents": 15900,
    "costCents": 10176,
    "stock": 8,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Standard": "Wi-Fi 6",
      "Nodes": "2-pack",
      "Coverage": "Up to 3,000 sq ft (illustrative)",
      "Ports": "Gigabit Ethernet"
    },
    "strengths": [
      "Mesh coverage",
      "Wi-Fi 6"
    ],
    "limitation": "Requires solid backhaul placement",
    "compatibleWith": []
  },
  {
    "id": "n2",
    "name": "USB-C SSD 2TB",
    "brand": "KEYSTONE",
    "category": "Networking & Storage",
    "kind": "Storage",
    "priceCents": 14900,
    "costCents": 9685,
    "stock": 10,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Capacity": "2 TB",
      "Interface": "USB-C 10 Gbps",
      "Speed": "Up to 1050 MB/s (illustrative)",
      "Form": "Pocket"
    },
    "strengths": [
      "Large portable capacity",
      "Fast interface"
    ],
    "limitation": "Illustrative speed profile; verify host-device performance",
    "compatibleWith": []
  },
  {
    "id": "n3",
    "name": "NAS 2-Bay Starter",
    "brand": "AERIS",
    "category": "Networking & Storage",
    "kind": "NAS",
    "priceCents": 22900,
    "costCents": 15114,
    "stock": 4,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Bays": "2",
      "RAID": "0 · 1 · JBOD",
      "Network": "1 GbE",
      "Apps": "Backup · media server apps"
    },
    "strengths": [
      "Home backup focus",
      "RAID 1 option"
    ],
    "limitation": "Drives not included",
    "compatibleWith": []
  },
  {
    "id": "n4",
    "name": "Wi-Fi 6 Router",
    "brand": "NORD",
    "category": "Networking & Storage",
    "kind": "Routers",
    "priceCents": 9900,
    "costCents": 6633,
    "stock": 12,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Standard": "Wi-Fi 6",
      "Bands": "Dual-band",
      "Ports": "4× Gigabit",
      "Features": "OFDMA · MU-MIMO"
    },
    "strengths": [
      "Modern Wi-Fi 6",
      "Solid port count"
    ],
    "limitation": "Single unit, not mesh",
    "compatibleWith": []
  },
  {
    "id": "n5",
    "name": "USB Hub 7-port",
    "brand": "KEYSTONE",
    "category": "Networking & Storage",
    "kind": "Hubs",
    "priceCents": 3500,
    "costCents": 2380,
    "stock": 22,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Ports": "7 USB-A 3.0",
      "Power": "External adapter",
      "Data": "5 Gbps shared"
    },
    "strengths": [
      "Many ports",
      "Powered"
    ],
    "limitation": "USB-A only, no USB-C",
    "compatibleWith": []
  },
  {
    "id": "n6",
    "name": "Ethernet Adapter USB-C",
    "brand": "NORD",
    "category": "Networking & Storage",
    "kind": "Adapters",
    "priceCents": 2800,
    "costCents": 1932,
    "stock": 26,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Speed": "1 Gbps",
      "Connector": "USB-C to RJ45",
      "Chipset": "Ethernet controller"
    },
    "strengths": [
      "Stable wired connection",
      "Simple"
    ],
    "limitation": "Requires USB-C host",
    "compatibleWith": []
  },
  {
    "id": "n7",
    "name": "microSD 256GB V30",
    "brand": "KEYSTONE",
    "category": "Networking & Storage",
    "kind": "Storage",
    "priceCents": 3900,
    "costCents": 2730,
    "stock": 30,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Capacity": "256 GB",
      "Speed": "V30 · U3",
      "Type": "microSDXC + adapter",
      "Write": "Up to 90 MB/s (illustrative)"
    },
    "strengths": [
      "Higher capacity card",
      "Adapter included"
    ],
    "limitation": "Illustrative speed profile; verify host-device performance",
    "compatibleWith": []
  },
  {
    "id": "n8",
    "name": "Range Extender Wi-Fi 6",
    "brand": "NORD",
    "category": "Networking & Storage",
    "kind": "Extenders",
    "priceCents": 5900,
    "costCents": 4189,
    "stock": 14,
    "imageUrl": "/products/fallback/networking.svg",
    "specs": {
      "Standard": "Wi-Fi 6",
      "Mode": "Extender · AP",
      "Ports": "1 Ethernet",
      "Setup": "WPS + app"
    },
    "strengths": [
      "Easy coverage boost",
      "AP mode option"
    ],
    "limitation": "Halves throughput in pure extender mode",
    "compatibleWith": []
  },
  {
    "id": "ph1",
    "name": "Novaq Phone 01",
    "brand": "NOVAQ",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 33400,
    "costCents": 20708,
    "stock": 3,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.3-inch OLED",
      "Chipset": "NovaCore 9-series",
      "RAM": "8 GB",
      "Storage": "256 GB",
      "Battery": "4550 mAh",
      "Main camera": "64 MP",
      "Weight": "177 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph2",
    "name": "Vanta Phone 02",
    "brand": "VANTA",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 41900,
    "costCents": 25978,
    "stock": 8,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.6-inch AMOLED",
      "Chipset": "NovaCore 10-series",
      "RAM": "10 GB",
      "Storage": "384 GB",
      "Battery": "4900 mAh",
      "Main camera": "80 MP",
      "Weight": "186 g"
    },
    "strengths": [
      "Multi-day usage profile"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph3",
    "name": "Orbital Phone 03",
    "brand": "ORBITAL",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 50400,
    "costCents": 31248,
    "stock": 14,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.7-inch OLED",
      "Chipset": "NovaCore 11-series",
      "RAM": "12 GB",
      "Storage": "512 GB",
      "Battery": "5250 mAh",
      "Main camera": "96 MP",
      "Weight": "195 g"
    },
    "strengths": [
      "Balanced daily performance"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph4",
    "name": "Kite Phone 04",
    "brand": "KITE",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 58900,
    "costCents": 36518,
    "stock": 22,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.4-inch AMOLED",
      "Chipset": "NovaCore 12-series",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "5600 mAh",
      "Main camera": "48 MP",
      "Weight": "204 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph5",
    "name": "Mira Phone 05",
    "brand": "MIRA",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 67400,
    "costCents": 41788,
    "stock": 31,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.3-inch OLED",
      "Chipset": "NovaCore 8-series",
      "RAM": "8 GB",
      "Storage": "256 GB",
      "Battery": "4200 mAh",
      "Main camera": "64 MP",
      "Weight": "213 g"
    },
    "strengths": [
      "Multi-day usage profile"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph6",
    "name": "Solstice Phone 06",
    "brand": "SOLSTICE",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 75900,
    "costCents": 47058,
    "stock": 0,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.2-inch AMOLED",
      "Chipset": "NovaCore 9-series",
      "RAM": "10 GB",
      "Storage": "384 GB",
      "Battery": "4550 mAh",
      "Main camera": "80 MP",
      "Weight": "168 g"
    },
    "strengths": [
      "Balanced daily performance"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph7",
    "name": "Novaq Phone 07",
    "brand": "NOVAQ",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 84400,
    "costCents": 52328,
    "stock": 3,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.7-inch OLED",
      "Chipset": "NovaCore 10-series",
      "RAM": "12 GB",
      "Storage": "512 GB",
      "Battery": "4900 mAh",
      "Main camera": "96 MP",
      "Weight": "177 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph8",
    "name": "Vanta Phone 08",
    "brand": "VANTA",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 24900,
    "costCents": 15438,
    "stock": 8,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.6-inch AMOLED",
      "Chipset": "NovaCore 11-series",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "5250 mAh",
      "Main camera": "48 MP",
      "Weight": "186 g"
    },
    "strengths": [
      "Multi-day usage profile"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph9",
    "name": "Orbital Phone 09",
    "brand": "ORBITAL",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 33400,
    "costCents": 20708,
    "stock": 14,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.3-inch OLED",
      "Chipset": "NovaCore 12-series",
      "RAM": "8 GB",
      "Storage": "256 GB",
      "Battery": "5600 mAh",
      "Main camera": "64 MP",
      "Weight": "195 g"
    },
    "strengths": [
      "Balanced daily performance"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph10",
    "name": "Kite Phone 10",
    "brand": "KITE",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 41900,
    "costCents": 25978,
    "stock": 22,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.4-inch AMOLED",
      "Chipset": "NovaCore 8-series",
      "RAM": "10 GB",
      "Storage": "384 GB",
      "Battery": "4200 mAh",
      "Main camera": "80 MP",
      "Weight": "204 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph11",
    "name": "Mira Phone 11",
    "brand": "MIRA",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 50400,
    "costCents": 31248,
    "stock": 31,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.7-inch OLED",
      "Chipset": "NovaCore 9-series",
      "RAM": "12 GB",
      "Storage": "512 GB",
      "Battery": "4550 mAh",
      "Main camera": "96 MP",
      "Weight": "213 g"
    },
    "strengths": [
      "Multi-day usage profile"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph12",
    "name": "Solstice Phone 12",
    "brand": "SOLSTICE",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 58900,
    "costCents": 36518,
    "stock": 0,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.2-inch AMOLED",
      "Chipset": "NovaCore 10-series",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "4900 mAh",
      "Main camera": "48 MP",
      "Weight": "168 g"
    },
    "strengths": [
      "Balanced daily performance"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph13",
    "name": "Novaq Phone 13",
    "brand": "NOVAQ",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 67400,
    "costCents": 41788,
    "stock": 3,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.3-inch OLED",
      "Chipset": "NovaCore 11-series",
      "RAM": "8 GB",
      "Storage": "256 GB",
      "Battery": "5250 mAh",
      "Main camera": "64 MP",
      "Weight": "177 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph14",
    "name": "Vanta Phone 14",
    "brand": "VANTA",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 75900,
    "costCents": 47058,
    "stock": 8,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.6-inch AMOLED",
      "Chipset": "NovaCore 12-series",
      "RAM": "10 GB",
      "Storage": "384 GB",
      "Battery": "5600 mAh",
      "Main camera": "80 MP",
      "Weight": "186 g"
    },
    "strengths": [
      "Multi-day usage profile"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph15",
    "name": "Orbital Phone 15",
    "brand": "ORBITAL",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 84400,
    "costCents": 52328,
    "stock": 14,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.7-inch OLED",
      "Chipset": "NovaCore 8-series",
      "RAM": "12 GB",
      "Storage": "512 GB",
      "Battery": "4200 mAh",
      "Main camera": "96 MP",
      "Weight": "195 g"
    },
    "strengths": [
      "Balanced daily performance"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "ph16",
    "name": "Kite Phone 16",
    "brand": "KITE",
    "category": "Phones",
    "kind": "Phones",
    "priceCents": 24900,
    "costCents": 15438,
    "stock": 22,
    "imageUrl": "/products/fallback/phones.svg",
    "specs": {
      "Display": "6.4-inch AMOLED",
      "Chipset": "NovaCore 9-series",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "4550 mAh",
      "Main camera": "48 MP",
      "Weight": "204 g"
    },
    "strengths": [
      "Bright high-resolution display"
    ],
    "limitation": "Illustrative specification profile; verify regional bands and accessories before purchase.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5"
    ]
  },
  {
    "id": "tb1",
    "name": "Orbital Tablet 01",
    "brand": "ORBITAL",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 43900,
    "costCents": 27218,
    "stock": 5,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.3-inch IPS",
      "Chipset": "TabCore 7",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "7900 mAh",
      "Resolution": "2240 × 1360",
      "Weight": "495 g"
    },
    "strengths": [
      "Portable productivity form"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb2",
    "name": "Kite Tablet 02",
    "brand": "KITE",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 54900,
    "costCents": 34038,
    "stock": 11,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.0-inch OLED",
      "Chipset": "TabCore 8",
      "RAM": "8 GB",
      "Storage": "192 GB",
      "Battery": "8800 mAh",
      "Resolution": "2480 × 1520",
      "Weight": "550 g"
    },
    "strengths": [
      "Pen-ready creative workflow"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb3",
    "name": "Mira Tablet 03",
    "brand": "MIRA",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 65900,
    "costCents": 40858,
    "stock": 18,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "10.1-inch IPS",
      "Chipset": "TabCore 9",
      "RAM": "10 GB",
      "Storage": "256 GB",
      "Battery": "9700 mAh",
      "Resolution": "2000 × 1200",
      "Weight": "605 g"
    },
    "strengths": [
      "Large-screen reading and media"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb4",
    "name": "Solstice Tablet 04",
    "brand": "SOLSTICE",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 76900,
    "costCents": 47678,
    "stock": 26,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.0-inch OLED",
      "Chipset": "TabCore 6",
      "RAM": "4 GB",
      "Storage": "64 GB",
      "Battery": "7000 mAh",
      "Resolution": "2240 × 1360",
      "Weight": "660 g"
    },
    "strengths": [
      "Portable productivity form"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb5",
    "name": "Novaq Tablet 05",
    "brand": "NOVAQ",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 32900,
    "costCents": 20398,
    "stock": 2,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "12.5-inch IPS",
      "Chipset": "TabCore 7",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "7900 mAh",
      "Resolution": "2480 × 1520",
      "Weight": "440 g"
    },
    "strengths": [
      "Pen-ready creative workflow"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb6",
    "name": "Vanta Tablet 06",
    "brand": "VANTA",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 43900,
    "costCents": 27218,
    "stock": 5,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.0-inch OLED",
      "Chipset": "TabCore 8",
      "RAM": "8 GB",
      "Storage": "192 GB",
      "Battery": "8800 mAh",
      "Resolution": "2000 × 1200",
      "Weight": "495 g"
    },
    "strengths": [
      "Large-screen reading and media"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb7",
    "name": "Orbital Tablet 07",
    "brand": "ORBITAL",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 54900,
    "costCents": 34038,
    "stock": 11,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.3-inch IPS",
      "Chipset": "TabCore 9",
      "RAM": "10 GB",
      "Storage": "256 GB",
      "Battery": "9700 mAh",
      "Resolution": "2240 × 1360",
      "Weight": "550 g"
    },
    "strengths": [
      "Portable productivity form"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb8",
    "name": "Kite Tablet 08",
    "brand": "KITE",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 65900,
    "costCents": 40858,
    "stock": 18,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.0-inch OLED",
      "Chipset": "TabCore 6",
      "RAM": "4 GB",
      "Storage": "64 GB",
      "Battery": "7000 mAh",
      "Resolution": "2480 × 1520",
      "Weight": "605 g"
    },
    "strengths": [
      "Pen-ready creative workflow"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb9",
    "name": "Mira Tablet 09",
    "brand": "MIRA",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 76900,
    "costCents": 47678,
    "stock": 26,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "10.1-inch IPS",
      "Chipset": "TabCore 7",
      "RAM": "6 GB",
      "Storage": "128 GB",
      "Battery": "7900 mAh",
      "Resolution": "2000 × 1200",
      "Weight": "660 g"
    },
    "strengths": [
      "Large-screen reading and media"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "tb10",
    "name": "Solstice Tablet 10",
    "brand": "SOLSTICE",
    "category": "Tablets",
    "kind": "Tablets",
    "priceCents": 32900,
    "costCents": 20398,
    "stock": 2,
    "imageUrl": "/products/fallback/tablets.svg",
    "specs": {
      "Display": "11.0-inch OLED",
      "Chipset": "TabCore 8",
      "RAM": "8 GB",
      "Storage": "192 GB",
      "Battery": "8800 mAh",
      "Resolution": "2240 × 1360",
      "Weight": "440 g"
    },
    "strengths": [
      "Portable productivity form"
    ],
    "limitation": "Illustrative specification profile; stylus and keyboard availability varies by model.",
    "compatibleWith": [
      "m1",
      "m3",
      "a4",
      "a5",
      "ac14"
    ]
  },
  {
    "id": "lp1",
    "name": "Kite Laptop 01",
    "brand": "KITE",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 82900,
    "costCents": 51398,
    "stock": 4,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch IPS",
      "Processor": "NovaSilicon 6-series",
      "RAM": "16 GB",
      "Storage": "512 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "55 Wh",
      "Weight": "1.33 kg"
    },
    "strengths": [
      "Multitasking-focused configuration"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp2",
    "name": "Mira Laptop 02",
    "brand": "MIRA",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 100900,
    "costCents": 62558,
    "stock": 7,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 7-series",
      "RAM": "24 GB",
      "Storage": "768 GB SSD",
      "Graphics": "Entry discrete GPU",
      "Battery": "62 Wh",
      "Weight": "1.51 kg"
    },
    "strengths": [
      "Creator-oriented performance tier"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp3",
    "name": "Solstice Laptop 03",
    "brand": "SOLSTICE",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 118900,
    "costCents": 73718,
    "stock": 12,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "13-inch IPS",
      "Processor": "NovaSilicon 8-series",
      "RAM": "32 GB",
      "Storage": "1024 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "69 Wh",
      "Weight": "1.69 kg"
    },
    "strengths": [
      "Portable work profile"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp4",
    "name": "Novaq Laptop 04",
    "brand": "NOVAQ",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 136900,
    "costCents": 84878,
    "stock": 19,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 9-series",
      "RAM": "8 GB",
      "Storage": "256 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "76 Wh",
      "Weight": "1.87 kg"
    },
    "strengths": [
      "Multitasking-focused configuration"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp5",
    "name": "Vanta Laptop 05",
    "brand": "VANTA",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 154900,
    "costCents": 96038,
    "stock": 25,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "15-inch IPS",
      "Processor": "NovaSilicon 5-series",
      "RAM": "16 GB",
      "Storage": "512 GB SSD",
      "Graphics": "Entry discrete GPU",
      "Battery": "48 Wh",
      "Weight": "2.05 kg"
    },
    "strengths": [
      "Creator-oriented performance tier"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp6",
    "name": "Orbital Laptop 06",
    "brand": "ORBITAL",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 64900,
    "costCents": 40238,
    "stock": 0,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 6-series",
      "RAM": "24 GB",
      "Storage": "768 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "55 Wh",
      "Weight": "1.15 kg"
    },
    "strengths": [
      "Portable work profile"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp7",
    "name": "Kite Laptop 07",
    "brand": "KITE",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 82900,
    "costCents": 51398,
    "stock": 4,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch IPS",
      "Processor": "NovaSilicon 7-series",
      "RAM": "32 GB",
      "Storage": "1024 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "62 Wh",
      "Weight": "1.33 kg"
    },
    "strengths": [
      "Multitasking-focused configuration"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp8",
    "name": "Mira Laptop 08",
    "brand": "MIRA",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 100900,
    "costCents": 62558,
    "stock": 7,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 8-series",
      "RAM": "8 GB",
      "Storage": "256 GB SSD",
      "Graphics": "Entry discrete GPU",
      "Battery": "69 Wh",
      "Weight": "1.51 kg"
    },
    "strengths": [
      "Creator-oriented performance tier"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp9",
    "name": "Solstice Laptop 09",
    "brand": "SOLSTICE",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 118900,
    "costCents": 73718,
    "stock": 12,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "13-inch IPS",
      "Processor": "NovaSilicon 9-series",
      "RAM": "16 GB",
      "Storage": "512 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "76 Wh",
      "Weight": "1.69 kg"
    },
    "strengths": [
      "Portable work profile"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp10",
    "name": "Novaq Laptop 10",
    "brand": "NOVAQ",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 136900,
    "costCents": 84878,
    "stock": 19,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 5-series",
      "RAM": "24 GB",
      "Storage": "768 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "48 Wh",
      "Weight": "1.87 kg"
    },
    "strengths": [
      "Multitasking-focused configuration"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp11",
    "name": "Vanta Laptop 11",
    "brand": "VANTA",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 154900,
    "costCents": 96038,
    "stock": 25,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "15-inch IPS",
      "Processor": "NovaSilicon 6-series",
      "RAM": "32 GB",
      "Storage": "1024 GB SSD",
      "Graphics": "Entry discrete GPU",
      "Battery": "55 Wh",
      "Weight": "2.05 kg"
    },
    "strengths": [
      "Creator-oriented performance tier"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "lp12",
    "name": "Orbital Laptop 12",
    "brand": "ORBITAL",
    "category": "Laptops",
    "kind": "Laptops",
    "priceCents": 64900,
    "costCents": 40238,
    "stock": 0,
    "imageUrl": "/products/fallback/laptops.svg",
    "specs": {
      "Display": "14-inch OLED",
      "Processor": "NovaSilicon 7-series",
      "RAM": "8 GB",
      "Storage": "256 GB SSD",
      "Graphics": "Integrated graphics",
      "Battery": "62 Wh",
      "Weight": "1.15 kg"
    },
    "strengths": [
      "Portable work profile"
    ],
    "limitation": "Illustrative specification profile; confirm operating-system and regional configuration.",
    "compatibleWith": [
      "ac1",
      "ac2",
      "ac3",
      "ac4",
      "ac5",
      "ac6",
      "ac7",
      "ac12",
      "ac13",
      "mn1",
      "mn2"
    ]
  },
  {
    "id": "mn1",
    "name": "Mira Monitor 01",
    "brand": "MIRA",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 21400,
    "costCents": 13268,
    "stock": 6,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "VA",
      "Size": "25.9-inch",
      "Resolution": "2560 × 1440",
      "Refresh rate": "90 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "High-refresh productivity"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn2",
    "name": "Solstice Monitor 02",
    "brand": "SOLSTICE",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 30900,
    "costCents": 19158,
    "stock": 9,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "IPS",
      "Size": "28.0-inch",
      "Resolution": "3840 × 2160",
      "Refresh rate": "120 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "Expanded desktop workspace"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn3",
    "name": "Novaq Monitor 03",
    "brand": "NOVAQ",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 40400,
    "costCents": 25048,
    "stock": 16,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "OLED",
      "Size": "30.1-inch",
      "Resolution": "1920 × 1080",
      "Refresh rate": "150 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "Sharp workspace display"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn4",
    "name": "Vanta Monitor 04",
    "brand": "VANTA",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 11900,
    "costCents": 7378,
    "stock": 1,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "IPS",
      "Size": "23.8-inch",
      "Resolution": "2560 × 1440",
      "Refresh rate": "60 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "High-refresh productivity"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn5",
    "name": "Orbital Monitor 05",
    "brand": "ORBITAL",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 21400,
    "costCents": 13268,
    "stock": 6,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "VA",
      "Size": "25.9-inch",
      "Resolution": "3840 × 2160",
      "Refresh rate": "90 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "Expanded desktop workspace"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn6",
    "name": "Kite Monitor 06",
    "brand": "KITE",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 30900,
    "costCents": 19158,
    "stock": 9,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "IPS",
      "Size": "28.0-inch",
      "Resolution": "1920 × 1080",
      "Refresh rate": "120 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "Sharp workspace display"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn7",
    "name": "Mira Monitor 07",
    "brand": "MIRA",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 40400,
    "costCents": 25048,
    "stock": 16,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "OLED",
      "Size": "30.1-inch",
      "Resolution": "2560 × 1440",
      "Refresh rate": "150 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "High-refresh productivity"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "mn8",
    "name": "Solstice Monitor 08",
    "brand": "SOLSTICE",
    "category": "Computing & Workspace",
    "kind": "Monitors",
    "priceCents": 11900,
    "costCents": 7378,
    "stock": 1,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Panel": "IPS",
      "Size": "23.8-inch",
      "Resolution": "3840 × 2160",
      "Refresh rate": "60 Hz",
      "Inputs": "HDMI · DisplayPort",
      "Stand": "Tilt adjustable"
    },
    "strengths": [
      "Expanded desktop workspace"
    ],
    "limitation": "Illustrative specification profile; check host output and cable requirements.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "n5"
    ]
  },
  {
    "id": "ac1",
    "name": "Solstice Docking Station",
    "brand": "SOLSTICE",
    "category": "Computing & Workspace",
    "kind": "Docking Station",
    "priceCents": 12900,
    "costCents": 7998,
    "stock": 5,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Ports": "2 USB-C · 2 USB-A · HDMI",
      "Power delivery": "100 W pass-through",
      "Video": "Up to dual display",
      "Host": "USB-C with DP Alt Mode"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac2",
    "name": "Novaq Mechanical Keyboard",
    "brand": "NOVAQ",
    "category": "Computing & Workspace",
    "kind": "Mechanical Keyboard",
    "priceCents": 7900,
    "costCents": 4898,
    "stock": 10,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Layout": "75% compact",
      "Switches": "Tactile mechanical",
      "Connection": "USB-C · Bluetooth",
      "Keycaps": "PBT profile"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "tb1",
      "tb2"
    ]
  },
  {
    "id": "ac3",
    "name": "Vanta Wireless Mouse",
    "brand": "VANTA",
    "category": "Computing & Workspace",
    "kind": "Wireless Mouse",
    "priceCents": 3900,
    "costCents": 2418,
    "stock": 17,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Sensor": "Adjustable optical",
      "DPI": "800–3200",
      "Connection": "2.4 GHz · Bluetooth",
      "Battery": "Rechargeable USB-C"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac4",
    "name": "Orbital USB-C Monitor Cable",
    "brand": "ORBITAL",
    "category": "Computing & Workspace",
    "kind": "USB-C Monitor Cable",
    "priceCents": 1800,
    "costCents": 1116,
    "stock": 28,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Length": "1.8 m",
      "Video": "DisplayPort Alt Mode",
      "Power": "100 W rated",
      "Data": "USB 3.2"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "ph1",
      "ph2",
      "tb1",
      "tb2"
    ]
  },
  {
    "id": "ac5",
    "name": "Kite Laptop Stand",
    "brand": "KITE",
    "category": "Computing & Workspace",
    "kind": "Laptop Stand",
    "priceCents": 3200,
    "costCents": 1984,
    "stock": 0,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Material": "Aluminum alloy",
      "Height": "6-position adjustable",
      "Fit": "13–16-inch laptops",
      "Cooling": "Open-frame airflow"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac6",
    "name": "Mira Webcam 4K",
    "brand": "MIRA",
    "category": "Computing & Workspace",
    "kind": "Webcam 4K",
    "priceCents": 6900,
    "costCents": 4278,
    "stock": 5,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Resolution": "4K 30 fps · 1080p 60 fps",
      "Connection": "USB-C",
      "Field of view": "90°",
      "Privacy": "Physical shutter"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac7",
    "name": "Solstice USB-C Hub",
    "brand": "SOLSTICE",
    "category": "Computing & Workspace",
    "kind": "USB-C Hub",
    "priceCents": 2900,
    "costCents": 1798,
    "stock": 10,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Ports": "HDMI · USB-A × 3 · USB-C",
      "Video": "4K 60 Hz",
      "Power": "100 W pass-through",
      "Host": "USB-C"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "tb1",
      "tb2"
    ]
  },
  {
    "id": "ac8",
    "name": "Novaq Monitor Arm",
    "brand": "NOVAQ",
    "category": "Computing & Workspace",
    "kind": "Monitor Arm",
    "priceCents": 5900,
    "costCents": 3658,
    "stock": 17,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Fit": "17–32-inch displays",
      "Mount": "VESA 75/100",
      "Adjustment": "Tilt · swivel · height",
      "Desk clamp": "Up to 70 mm"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "mn1",
      "mn2",
      "mn3",
      "mn4",
      "mn5",
      "mn6",
      "mn7",
      "mn8"
    ]
  },
  {
    "id": "ac9",
    "name": "Vanta Laptop Sleeve",
    "brand": "VANTA",
    "category": "Computing & Workspace",
    "kind": "Laptop Sleeve",
    "priceCents": 2500,
    "costCents": 1550,
    "stock": 28,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Fit": "13–14-inch laptop",
      "Material": "Recycled woven fabric",
      "Closure": "Water-resistant zip",
      "Padding": "Impact foam"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac10",
    "name": "Orbital Wireless Presenter",
    "brand": "ORBITAL",
    "category": "Computing & Workspace",
    "kind": "Wireless Presenter",
    "priceCents": 2200,
    "costCents": 1364,
    "stock": 0,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Connection": "2.4 GHz USB receiver",
      "Range": "Up to 15 m",
      "Controls": "Next · back · blank",
      "Power": "AAA battery"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac11",
    "name": "Kite Ethernet Dock",
    "brand": "KITE",
    "category": "Computing & Workspace",
    "kind": "Ethernet Dock",
    "priceCents": 4900,
    "costCents": 3038,
    "stock": 5,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Network": "2.5 GbE",
      "Host": "USB-C",
      "Ports": "USB-A × 2 · HDMI",
      "Power": "USB bus powered"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3"
    ]
  },
  {
    "id": "ac12",
    "name": "Mira Portable SSD",
    "brand": "MIRA",
    "category": "Computing & Workspace",
    "kind": "Portable SSD",
    "priceCents": 7900,
    "costCents": 4898,
    "stock": 10,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Capacity": "1 TB",
      "Interface": "USB-C 10 Gbps",
      "Read": "Up to 1000 MB/s",
      "Protection": "Rubberized shell"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "tb1",
      "tb2"
    ]
  },
  {
    "id": "ac13",
    "name": "Solstice Laptop Charger 100W",
    "brand": "SOLSTICE",
    "category": "Computing & Workspace",
    "kind": "Laptop Charger 100W",
    "priceCents": 4500,
    "costCents": 2790,
    "stock": 17,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Output": "100 W USB-C PD",
      "Ports": "1 USB-C",
      "Input": "100–240 V",
      "Cable": "2 m included"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "lp1",
      "lp2",
      "lp3",
      "lp4",
      "lp5"
    ]
  },
  {
    "id": "ac14",
    "name": "Novaq Tablet Keyboard Case",
    "brand": "NOVAQ",
    "category": "Computing & Workspace",
    "kind": "Tablet Keyboard Case",
    "priceCents": 6500,
    "costCents": 4030,
    "stock": 28,
    "imageUrl": "/products/fallback/computing-workspace.svg",
    "specs": {
      "Fit": "11-inch tablet family",
      "Connection": "Bluetooth",
      "Layout": "Compact keyboard",
      "Stand": "Multi-angle folio"
    },
    "strengths": [
      "Designed to complement compatible personal technology."
    ],
    "limitation": "Check connector, size and host-device compatibility before ordering.",
    "compatibleWith": [
      "tb1",
      "tb2",
      "tb3",
      "tb4",
      "tb5",
      "tb6",
      "tb7",
      "tb8",
      "tb9",
      "tb10"
    ]
  }
];

export const rezleeProducts: RezleeProduct[] = [...coreProducts, ...homeTechProducts]
