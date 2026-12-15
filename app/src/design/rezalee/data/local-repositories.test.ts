import { describe, expect, it } from "vitest"
import { createLocalRepository, type KeyValueStorage } from "./local-repositories"

type Item = { id: string; value: number }
function createStorage(): KeyValueStorage {
  const values = new Map<string, string>()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value) }, removeItem: key => { values.delete(key) } }
}

describe("versioned local repositories", () => {
  it("persists, updates and removes records by stable ID", async () => {
    const storage = createStorage()
    const first = createLocalRepository<Item>("tests", [], storage)
    await first.upsert({ id: "a", value: 1 })
    await first.upsert({ id: "b", value: 2 })
    await first.upsert({ id: "a", value: 3 })
    const second = createLocalRepository<Item>("tests", [], storage)
    expect(await second.list()).toEqual([{ id: "a", value: 3 }, { id: "b", value: 2 }])
    await second.remove("b")
    expect(await first.get("b")).toBeNull()
  })

  it("uses seeded data when no versioned record exists and clears to seed", async () => {
    const storage = createStorage()
    const seed = [{ id: "sample", value: 7 }]
    const repo = createLocalRepository("seeded", seed, storage)
    expect(await repo.list()).toEqual(seed)
    await repo.upsert({ id: "other", value: 8 })
    await repo.clear()
    expect(await repo.list()).toEqual(seed)
  })

  it("recovers safely from malformed storage", async () => {
    const storage = createStorage()
    storage.setItem("rezalee.data.v1.bad", "not-json")
    const repo = createLocalRepository<Item>("bad", [{ id: "safe", value: 1 }], storage)
    expect(await repo.list()).toEqual([{ id: "safe", value: 1 }])
  })
})
