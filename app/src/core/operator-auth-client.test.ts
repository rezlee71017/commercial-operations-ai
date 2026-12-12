import { describe, expect, it } from "vitest"
import { withOperatorToken } from "./operator-auth-client"

describe("operator request headers", () => {
  it("adds a bearer token only when one is provided", () => {
    expect(withOperatorToken({ Accept: "application/json" }, " secret ")).toEqual({
      Accept: "application/json",
      Authorization: "Bearer secret",
    })
    expect(withOperatorToken({ Accept: "application/json" }, "")).toEqual({ Accept: "application/json" })
  })
})
