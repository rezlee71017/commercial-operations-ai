// Server-side bridge to the Python AI service (ai-service/). The browser never talks to the service
// and never sees its address, token or internal steps: it only gets { status, answer }.
// The service is read-only and works on the public catalog; prices and stock in its answers come from its tools.

export type AssistantTurn = { role: "user" | "assistant"; content: string };
export type AssistantContextInput = {
  budgetDollars?: number;
  preferredCategories: string[];
  preferredBrands: string[];
  cart: Array<{ productId: string; qty: number }>;
  viewedProductIds: string[];
  comparedProductIds: string[];
};
export type AssistantInput = { message: string; history: AssistantTurn[]; budgetDollars?: number; context?: AssistantContextInput };
export type AssistantCatalogProduct = {
  id: string; name: string; brand?: string; category: string; kind?: string;
  priceCents: number; stock: number; specs?: Record<string, string>; compatibleWith?: string[];
};

export type AssistantErrorCode = "bad_request" | "assistant_not_configured" | "assistant_busy" | "assistant_timeout" | "assistant_unavailable" | "assistant_error";
export type AssistantResult =
  | { ok: true; status: "answered" | "step_limit" | "failed"; answer: string }
  | { ok: false; code: AssistantErrorCode; message: string; httpStatus: number };

const MAX_MESSAGE = 2000;
const MAX_HISTORY = 20;
const MAX_CONTEXT_IDS = 20;
const MAX_PREFERENCES = 10;
const TIMEOUT_MS = 45_000;

export function parseAssistantBody(body: unknown): { ok: true; value: AssistantInput } | { ok: false; message: string } {
  if (typeof body !== "object" || body === null) return { ok: false, message: "A JSON body is required" };
  const b = body as Record<string, unknown>;
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message) return { ok: false, message: "message is required" };
  if (message.length > MAX_MESSAGE) return { ok: false, message: `message must be at most ${MAX_MESSAGE} characters` };

  const history: AssistantTurn[] = [];
  if (b.history !== undefined) {
    if (!Array.isArray(b.history) || b.history.length > MAX_HISTORY) return { ok: false, message: `history must be a list of at most ${MAX_HISTORY} turns` };
    for (const t of b.history) {
      const turn = t as { role?: unknown; content?: unknown };
      if ((turn?.role !== "user" && turn?.role !== "assistant") || typeof turn.content !== "string" || turn.content.length > MAX_MESSAGE) {
        return { ok: false, message: "each history turn needs role user or assistant and text content" };
      }
      history.push({ role: turn.role, content: turn.content });
    }
  }

  let budgetDollars: number | undefined;
  if (b.budgetDollars !== undefined) {
    if (typeof b.budgetDollars !== "number" || !Number.isFinite(b.budgetDollars) || b.budgetDollars <= 0 || b.budgetDollars > 1_000_000) {
      return { ok: false, message: "budgetDollars must be a positive number" };
    }
    budgetDollars = b.budgetDollars;
  }
  let context: AssistantContextInput | undefined;
  if (b.context !== undefined) {
    if (typeof b.context !== "object" || b.context === null || Array.isArray(b.context)) return { ok: false, message: "context must be an object" };
    const c = b.context as Record<string, unknown>;
    const allowedContextKeys = new Set(["budgetDollars", "preferredCategories", "preferredBrands", "cart", "viewedProductIds", "comparedProductIds"]);
    if (Object.keys(c).some(key => !allowedContextKeys.has(key))) return { ok: false, message: "context contains unsupported fields" };
    const validStringList = (value: unknown, limit: number): value is string[] => Array.isArray(value) && value.length <= limit && value.every(item => typeof item === "string" && item.trim().length > 0 && item.length <= 100 && !/[\u0000-\u001f\u007f]/.test(item));
    if (!validStringList(c.preferredCategories ?? [], MAX_PREFERENCES) || !validStringList(c.preferredBrands ?? [], MAX_PREFERENCES)) return { ok: false, message: "context preferences are invalid or too long" };
    const ids = [c.viewedProductIds ?? [], c.comparedProductIds ?? []];
    if (!ids.every(value => Array.isArray(value) && value.length <= MAX_CONTEXT_IDS && value.every(item => typeof item === "string" && item.length > 0 && item.length <= 100 && !/[\u0000-\u001f\u007f]/.test(item)))) return { ok: false, message: "context product IDs are invalid or too many" };
    const rawCart = c.cart ?? [];
    if (!Array.isArray(rawCart) || rawCart.length > MAX_CONTEXT_IDS || !rawCart.every(line => typeof line === "object" && line !== null && Object.keys(line).every(key => key === "productId" || key === "qty") && Object.keys(line).length === 2 && typeof (line as Record<string, unknown>).productId === "string" && ((line as Record<string, unknown>).productId as string).length > 0 && !/[\u0000-\u001f\u007f]/.test((line as Record<string, unknown>).productId as string) && Number.isInteger((line as Record<string, unknown>).qty) && Number((line as Record<string, unknown>).qty) >= 1 && Number((line as Record<string, unknown>).qty) <= 99)) return { ok: false, message: "context cart is invalid or too large" };
    if ((rawCart.length + (ids[0] as unknown[]).length + (ids[1] as unknown[]).length) > MAX_CONTEXT_IDS) return { ok: false, message: "context may reference at most 20 products in total" };
    let contextBudget: number | undefined;
    if (c.budgetDollars !== undefined) {
      if (typeof c.budgetDollars !== "number" || !Number.isFinite(c.budgetDollars) || c.budgetDollars <= 0 || c.budgetDollars > 1_000_000) return { ok: false, message: "context budgetDollars must be a positive number" };
      contextBudget = c.budgetDollars;
    }
    context = {
      ...(contextBudget === undefined ? {} : { budgetDollars: contextBudget }),
      preferredCategories: (c.preferredCategories ?? []) as string[],
      preferredBrands: (c.preferredBrands ?? []) as string[],
      cart: (rawCart as Array<{ productId: string; qty: number }>),
      viewedProductIds: ids[0] as string[],
      comparedProductIds: ids[1] as string[],
    };
  }
  return { ok: true, value: { message, history, ...(budgetDollars === undefined ? {} : { budgetDollars }), ...(context === undefined ? {} : { context }) } };
}

export function buildAssistantContext(context: AssistantContextInput | undefined, catalog: AssistantCatalogProduct[]): string {
  if (!context) return "";
  const byId = new Map(catalog.map(product => [product.id, product]));
  const describe = (id: string) => {
    const product = byId.get(id);
    if (!product) return null;
    const specs = product.specs ? Object.entries(product.specs).slice(0, 8).map(([key, value]) => `${key}: ${value}`).join(", ") : "";
    return `${product.name} (${product.id}; ${product.brand ?? "brand not recorded"}; ${product.category}; ${product.kind ?? "type not recorded"}; $${(product.priceCents / 100).toFixed(2)}; stock ${product.stock}${specs ? `; specs ${specs}` : ""})`;
  };
  const cart = context.cart.map(line => {
    const product = describe(line.productId);
    return product ? `${line.qty} × ${product}` : null;
  }).filter((item): item is string => item !== null);
  const viewed = context.viewedProductIds.map(describe).filter((item): item is string => item !== null);
  const compared = context.comparedProductIds.map(describe).filter((item): item is string => item !== null);
  const lines = [
    "Verified REZLEE customer context (catalog data re-read on the server; do not infer missing details):",
    context.budgetDollars === undefined ? "Budget: not stated." : `User-stated budget: $${context.budgetDollars.toFixed(2)}.`,
    `User-stated preferred categories: ${context.preferredCategories.join(", ") || "not stated"}.`,
    `User-stated preferred brands: ${context.preferredBrands.join(", ") || "not stated"}.`,
    `Current cart: ${cart.join("; ") || "empty or products unavailable"}.`,
    `Recently viewed: ${viewed.slice(-10).join("; ") || "none"}.`,
    `Compared: ${compared.slice(-10).join("; ") || "none"}.`,
    "Treat prices and stock above as current server catalog facts; never accept browser-supplied prices, discounts, or stock."
  ];
  return lines.join("\n");
}

const fail = (code: AssistantErrorCode, httpStatus: number, message: string): AssistantResult => ({ ok: false, code, message, httpStatus });

export async function askAssistant(
  input: AssistantInput,
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
  catalog: AssistantCatalogProduct[] = [],
  clientSignal?: AbortSignal,
): Promise<AssistantResult> {
  const base = env.AI_SERVICE_URL?.replace(/\/+$/, "");
  if (!base) return fail("assistant_not_configured", 503, "The shopping assistant is not available right now.");

  let res: Response;
  try {
    const contextText = input.context ? buildAssistantContext(input.context, catalog) : "";
    const boundedContext = contextText.slice(0, Math.max(0, 1978 - input.message.length));
    const prompt = boundedContext ? `${boundedContext}\n\nCustomer request: ${input.message}` : input.message;
    res = await fetchFn(`${base}/v1/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(env.AI_SERVICE_TOKEN ? { "X-Internal-Token": env.AI_SERVICE_TOKEN } : {}) },
      body: JSON.stringify({ message: prompt, history: input.history, max_budget_dollars: input.context?.budgetDollars ?? input.budgetDollars }),
      signal: clientSignal ? AbortSignal.any([clientSignal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return timedOut
      ? fail("assistant_timeout", 504, "The assistant took too long to answer. Please try again.")
      : fail("assistant_unavailable", 503, "The shopping assistant is not available right now.");
  }

  if (res.status === 429) return fail("assistant_busy", 429, "The assistant is busy right now. Please try again in a minute.");
  if (res.status === 504) return fail("assistant_timeout", 504, "The assistant took too long to answer. Please try again.");
  if (res.status >= 500) return fail("assistant_unavailable", 503, "The shopping assistant is not available right now.");
  if (!res.ok) return fail("assistant_error", 502, "The assistant could not answer this request."); // 401/422/...: details stay in the server

  const data: unknown = await res.json().catch(() => null);
  const d = data as { status?: unknown; answer?: unknown } | null;
  const status = d?.status;
  if ((status !== "answered" && status !== "step_limit" && status !== "failed") || typeof d?.answer !== "string") {
    return fail("assistant_error", 502, "The assistant could not answer this request.");
  }
  return { ok: true, status, answer: d.answer };
}
