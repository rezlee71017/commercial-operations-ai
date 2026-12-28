"""Seller analytics with pandas and scikit-learn. Every number is computed from the rows sent by the web app.
Orders carry no customer id, so customers are SIMULATED (seeded) and always labelled so."""
import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler


class ProductRow(BaseModel):
    id: str
    name: str
    category: str
    stock: int
    price_cents: int


class LineRow(BaseModel):
    order_id: str
    at: str
    product_id: str
    qty: int = Field(ge=1)
    revenue_cents: int = Field(ge=0)


class AnalyticsRequest(BaseModel):
    products: list[ProductRow] = Field(max_length=2000)
    lines: list[LineRow] = Field(max_length=30000)


def _daily(df: pd.DataFrame) -> pd.Series:
    s = df.groupby("day")["revenue_cents"].sum()
    return s.reindex(pd.date_range(s.index.min(), s.index.max()), fill_value=0)


def forecast(daily: pd.Series, test_days: int = 14) -> dict | None:
    """One-day-ahead backtest: 7-day moving average against the naive 'same as yesterday' baseline."""
    if len(daily) < test_days + 7:
        return None
    preds = {"naive": daily.shift(1), "moving_average_7": daily.shift(1).rolling(7).mean()}
    mae = {k: float((daily - v).abs().tail(test_days).mean()) for k, v in preds.items()}
    best = min(mae, key=mae.get)
    level = float(daily.iloc[-1] if best == "naive" else daily.tail(7).mean())
    return {"method": best, "next_7_days_cents": round(level * 7), "mae_cents": {k: round(v) for k, v in mae.items()}, "test_days": test_days}


def anomalies(daily: pd.Series) -> list[dict]:
    """Days far from the previous 14 days (robust z-score on median and MAD)."""
    out = []
    for i in range(14, len(daily)):
        past = daily.iloc[i - 14:i]
        mad = float((past - past.median()).abs().median())
        if mad and abs(z := 0.6745 * (daily.iloc[i] - past.median()) / mad) > 3.5:
            out.append({"date": daily.index[i].date().isoformat(), "revenue_cents": int(daily.iloc[i]), "z": round(float(z), 1)})
    return out[-5:]


def customers(df: pd.DataFrame, count: int = 120) -> dict:
    orders = df.groupby("order_id").agg(day=("day", "first"), spent=("revenue_cents", "sum")).sort_index()
    rng = np.random.default_rng(7)
    weight = rng.pareto(1.5, count) + 0.2
    orders["customer"] = rng.choice(count, len(orders), p=weight / weight.sum())
    end = orders["day"].max()
    rfm = orders.groupby("customer").agg(last=("day", "max"), frequency=("spent", "size"), monetary=("spent", "sum"))
    rfm["recency"] = (end - rfm.pop("last")).dt.days
    if len(rfm) < 8:
        return {"simulated": True, "points": [], "segments": [], "silhouette": None}
    x = StandardScaler().fit_transform(np.log1p(rfm[["recency", "frequency", "monetary"]]))
    fits = {k: KMeans(k, n_init=10, random_state=0).fit_predict(x) for k in range(2, 6)}
    scores = {k: float(silhouette_score(x, v)) for k, v in fits.items()}
    k = max(scores, key=scores.get)
    rfm["cluster"] = fits[k]
    g = rfm.groupby("cluster").agg(size=("recency", "size"), recency=("recency", "median"), frequency=("frequency", "median"), monetary=("monetary", "median"))
    mid = rfm[["recency", "frequency", "monetary"]].median()
    segments = []
    for r in g.sort_values("monetary", ascending=False).itertuples():
        if r.recency > mid.recency and r.frequency >= mid.frequency:
            name, action = "At risk", "Draft a win-back pack within margin rules"
        elif r.monetary >= mid.monetary and r.recency <= mid.recency:
            name, action = "Best customers", "Offer early access instead of discounts"
        elif r.recency <= mid.recency:
            name, action = "Recent, low spend", "Suggest one compatible add-on"
        else:
            name, action = "Cooling off", "Send restock and setup news"
        segments.append({"name": name, "action": action, "size": int(r.size), "recency_days": int(r.recency), "orders": float(r.frequency), "spend_cents": int(r.monetary)})
    names = {c: s["name"] for c, s in zip(g.sort_values("monetary", ascending=False).index, segments)}
    points = [{"recency_days": int(r.recency), "spend_cents": int(r.monetary), "segment": names[r.cluster]} for r in rfm.itertuples()]
    return {"simulated": True, "points": points, "segments": segments, "silhouette": round(scores[k], 2)}


def inventory(df: pd.DataFrame, products: pd.DataFrame, days: int = 30) -> list[dict]:
    recent = df[df["day"] > df["day"].max() - pd.Timedelta(days=days)]
    table = products.set_index("id").join(recent.groupby("product_id")["qty"].sum()).fillna({"qty": 0})
    table["days_cover"] = table["stock"] / (table["qty"] / days).replace(0, np.nan)
    risk = table[(table["qty"] > 0) & (table["days_cover"] < 45)].sort_values("days_cover").head(8)
    return [{"id": i, "name": r["name"], "stock": int(r["stock"]), "sold_30d": int(r["qty"]), "days_cover": round(float(r["days_cover"]), 1),
             "reorder_units": max(int(np.ceil(r["qty"] / days * 45 - r["stock"])), 0)} for i, r in risk.iterrows()]


def analyze(req: AnalyticsRequest) -> dict:
    if not req.lines:
        return {"empty": True}
    df = pd.DataFrame([x.model_dump() for x in req.lines])
    df["day"] = pd.to_datetime(df["at"], utc=True).dt.tz_localize(None).dt.normalize()
    products = pd.DataFrame([p.model_dump() for p in req.products])
    daily = _daily(df)
    cat = df.merge(products[["id", "category"]], left_on="product_id", right_on="id")
    end = df["day"].max()
    now = cat[cat["day"] > end - pd.Timedelta(days=30)].groupby("category")["revenue_cents"].sum()
    before = cat[(cat["day"] <= end - pd.Timedelta(days=30)) & (cat["day"] > end - pd.Timedelta(days=60))].groupby("category")["revenue_cents"].sum()
    change = [{"category": c, "revenue_cents": int(v), "previous_cents": int(before.get(c, 0)), "change_pct": round(float((v / before[c] - 1) * 100), 1) if before.get(c, 0) else None} for c, v in now.sort_values(ascending=False).items()]
    stock = inventory(df, products)
    actions = [{"title": f"Reorder {s['name']}", "evidence": f"{s['stock']} in stock, {s['sold_30d']} sold in 30 days, about {s['days_cover']} days left"} for s in stock[:3]]
    actions += [{"title": f"Review {c['category']}", "evidence": f"Revenue changed {c['change_pct']}% against the previous 30 days"} for c in change if (c["change_pct"] or 0) < -20][:3]
    return {"empty": False, "forecast": forecast(daily), "anomalies": anomalies(daily), "categories": change[:8],
            "customers": customers(df), "inventory": stock, "actions": actions,
            "daily": [{"date": d.date().isoformat(), "revenue_cents": int(v)} for d, v in daily.tail(90).items()]}


class AnalystRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    data: AnalyticsRequest
