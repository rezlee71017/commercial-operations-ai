// "Bought together": association rules over order baskets (count, confidence, lift). Deterministic.
export type Pair = { a: string; b: string; count: number; confidence: number; lift: number };

export function associationPairs(baskets: string[][], minCount = 3): Pair[] {
  const single = new Map<string, number>(), pair = new Map<string, number>();
  for (const basket of baskets) {
    const items = [...new Set(basket)].sort();
    items.forEach((a, i) => {
      single.set(a, (single.get(a) ?? 0) + 1);
      for (const b of items.slice(i + 1)) pair.set(`${a}|${b}`, (pair.get(`${a}|${b}`) ?? 0) + 1);
    });
  }
  return [...pair].flatMap(([key, count]) => {
    const [a, b] = key.split("|");
    const confidence = count / single.get(a)!;
    const lift = confidence / (single.get(b)! / baskets.length);
    return count >= minCount && lift > 1 ? [{ a, b, count, confidence, lift }] : [];
  }).sort((x, y) => y.count - x.count || y.lift - x.lift);
}

// Used while orders are too few to show a pattern: one product plus two that work with it.
export function compatPacks(links: [string, string][], limit = 3) {
  const near = new Map<string, string[]>();
  for (const [a, b] of links) near.set(a, [...(near.get(a) ?? []), b]);
  const used = new Set<string>();
  const packs: { ids: string[]; orders: number }[] = [];
  for (const [a, others] of [...near].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))) {
    const ids = [a, ...[...new Set(others)].filter((id) => id !== a && !used.has(id)).slice(0, 2)];
    if (used.has(a) || ids.length < 3) continue;
    ids.forEach((id) => used.add(id));
    packs.push({ ids, orders: 0 });
    if (packs.length >= limit) break;
  }
  return packs;
}

export function starterPacks(baskets: string[][], limit = 3) {
  const used = new Set<string>();
  const packs: { ids: string[]; orders: number }[] = [];
  for (const p of associationPairs(baskets)) {
    if (packs.length >= limit) break;
    if (used.has(p.a) || used.has(p.b)) continue;
    const both = baskets.filter((b) => b.includes(p.a) && b.includes(p.b));
    const third = new Map<string, number>();
    for (const b of both) for (const id of b) if (id !== p.a && id !== p.b && !used.has(id)) third.set(id, (third.get(id) ?? 0) + 1);
    const best = [...third].sort((x, y) => y[1] - x[1])[0];
    const ids = best && best[1] >= 2 ? [p.a, p.b, best[0]] : [p.a, p.b];
    ids.forEach((id) => used.add(id));
    packs.push({ ids, orders: p.count });
  }
  return packs;
}
