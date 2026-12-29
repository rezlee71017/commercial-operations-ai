import localFont from "next/font/local"

// Self-hosted: the build and the site must not depend on reaching Google Fonts.
export const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
})
