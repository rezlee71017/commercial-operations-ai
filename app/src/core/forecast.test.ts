import { describe, expect, it } from "vitest";
import { forecastDemand } from "./forecast";

describe("demand forecast", () => {
  it("is exact on constant demand and keeps the steadiest method on a tie", () => {
    const result = forecastDemand(new Map([["a", Array(60).fill(2)]]));
    expect(result.dailyUnits.get("a")).toBeCloseTo(2);
    expect(result.method).toBe("mean28");
  });

  it("picks the method with the smallest backtest error", () => {
    const step = [...Array(40).fill(0), ...Array(20).fill(5)];
    const result = forecastDemand(new Map([["a", step]]));
    expect(result.method).toBe("mean7");
    expect(result.maeByMethod.mean7).toBeLessThan(result.maeByMethod.mean28);
  });

  it("copes with no products", () => {
    expect(forecastDemand(new Map()).maeByMethod.mean28).toBe(0);
  });
});
