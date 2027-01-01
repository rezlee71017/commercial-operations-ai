import type { ComponentProps } from "react"
import { ResponsiveContainer } from "recharts"

/** ResponsiveContainer with a starting size, so Recharts does not warn about -1 before the box is measured. */
export default function ChartBox({ height = "100%", ...props }: ComponentProps<typeof ResponsiveContainer>) {
  return <ResponsiveContainer width="100%" minWidth={0} height={height} initialDimension={{ width: 520, height: typeof height === "number" ? height : 260 }} {...props} />
}
