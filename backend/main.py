"""Tandir boshqaruv paneli — API va statik fayllar."""
import csv
import io
import os
from contextlib import asynccontextmanager
import datetime as dt
from datetime import date, datetime, timedelta
from typing import Literal, Optional

from urllib.parse import quote

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import auth
from .db import ROOT, get_settings, init_db, session


@asynccontextmanager
async def lifespan(_app):
    init_db(seed=os.environ.get("SEED_DEMO", "1") == "1")
    with session() as con:
        auth.ensure_admin(con)
    yield


app = FastAPI(title="Tandir API", version="1.0", lifespan=lifespan)

# ---------------- Kirish (login) himoyasi ----------------
PUBLIC_PATHS = {"/login.html", "/api/auth/login", "/menu.html", "/api/public/menu"}  # mijoz menyusi loginsiz
ADMIN_ONLY = {"/moliya.html", "/api/transactions", "/api/export/finance.csv"}


@app.middleware("http")
async def require_login(request: Request, call_next):
    path = request.url.path
    user = auth.user_from_token(request.cookies.get(auth.COOKIE_NAME))
    request.state.user = user
    if path == "/login.html" and user:
        return RedirectResponse("/", status_code=303)
    if path in PUBLIC_PATHS or path.startswith("/assets/"):
        resp = await call_next(request)
        resp.headers["Cache-Control"] = "no-cache"
        return resp
    is_api = path.startswith("/api/") or path in ("/docs", "/openapi.json", "/redoc")
    if not user:
        if is_api:
            return JSONResponse({"detail": "Avval tizimga kiring"}, status_code=401)
        nxt = path + (f"?{request.url.query}" if request.url.query else "")
        return RedirectResponse(f"/login.html?next={quote(nxt)}", status_code=303)
    if path in ADMIN_ONLY and user["role"] != "admin":
        if is_api:
            return JSONResponse({"detail": "Bu amal faqat administrator uchun"}, status_code=403)
        return RedirectResponse("/", status_code=303)
    resp = await call_next(request)
    resp.headers.setdefault("Cache-Control", "no-cache")
    return resp

STATUSES = ["Yangi", "Tayyorlanmoqda", "Yo'lda", "Yakunlandi"]
PAYMENTS = [  # (bazadagi nomi, ko'rinadigan nomi, rangi)
    ("Naqd", "Naqd", "#E09F3E"), ("Click", "Click", "#2F5DA8"),
    ("Karta", "Karta (terminal)", "#5B7FC0"), ("Payme", "Payme", "#1E3F78"),
]
WEEKDAYS = ["dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba"]
CATEGORIES = ["Xom ashyo", "Ish haqi", "Ijara", "Kuryerlar haqi", "Kommunal", "Qadoq", "Boshqa"]
MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust",
          "sentabr", "oktabr", "noyabr", "dekabr"]

Status = Literal["Yangi", "Tayyorlanmoqda", "Yo'lda", "Yakunlandi"]
Pay = Literal["Naqd", "Click", "Payme", "Karta"]


# ---------------- Yordamchilar ----------------
def initials(name: str) -> str:
    return "".join(p[0] for p in name.replace(".", " ").split()[:2]).upper()


def scalar(con, sql, args=()):
    return con.execute(sql, args).fetchone()[0]


def courier_debt(con, cid: int) -> int:
    """Kuryer qo'lidagi naqd: yetkazib bergan naqd buyurtmalar − kassaga topshirgani (butun davr)."""
    cash = scalar(con, "SELECT COALESCE(SUM(sum),0) FROM orders WHERE courier_id=? AND pay='Naqd' AND status='Yakunlandi'", (cid,))
    given = scalar(con, "SELECT COALESCE(SUM(sum),0) FROM handovers WHERE courier_id=?", (cid,))
    return cash - given


def day_stats(con, day: date, until: Optional[str] = None) -> dict:
    """Bir kunlik savdo ko'rsatkichlari; until='HH:MM:SS' berilsa, shu vaqtgacha."""
    sql = ("SELECT COUNT(*) AS n, COALESCE(SUM(sum),0) AS revenue, "
           "COALESCE(SUM(CASE WHEN pay='Naqd' THEN sum END),0) AS cash, "
           "COALESCE(SUM(CASE WHEN type='Yetkazish' THEN 1 END),0) AS delivery "
           "FROM orders WHERE date(created_at)=?")
    args = [day.isoformat()]
    if until:
        sql += " AND time(created_at)<=?"
        args.append(until)
    r = con.execute(sql, args).fetchone()
    return {"revenue": r["revenue"], "orders": r["n"], "cash": r["cash"], "online": r["revenue"] - r["cash"],
            "delivery": r["delivery"], "pickup": r["n"] - r["delivery"],
            "avgCheck": round(r["revenue"] / r["n"]) if r["n"] else 0}


def hourly_stats(con, day: date, until: Optional[str] = None) -> dict:
    """Soat -> {"revenue", "orders"}; until='HH:MM:SS' berilsa, shu vaqtgacha."""
    sql = ("SELECT CAST(strftime('%H', created_at) AS INTEGER) AS h, COUNT(*) AS n, SUM(sum) AS t "
           "FROM orders WHERE date(created_at)=?")
    args = [day.isoformat()]
    if until:
        sql += " AND time(created_at)<=?"
        args.append(until)
    return {r["h"]: {"revenue": r["t"], "orders": r["n"]} for r in con.execute(sql + " GROUP BY h", args)}


def hourly_by_type(con, day: date) -> list:
    """0–23 soat uchun: jami, yetkazish va olib ketish bo'yicha tushum va buyurtmalar soni."""
    out = [{"revenue": 0, "orders": 0, "delivery": {"revenue": 0, "orders": 0}, "pickup": {"revenue": 0, "orders": 0}}
           for _ in range(24)]
    for r in con.execute("SELECT CAST(strftime('%H', created_at) AS INTEGER) AS h, type, COUNT(*) AS n, SUM(sum) AS t "
                         "FROM orders WHERE date(created_at)=? GROUP BY h, type", (day.isoformat(),)):
        cell = out[r["h"]]
        part = cell["delivery" if r["type"] == "Yetkazish" else "pickup"]
        part["revenue"] += r["t"]; part["orders"] += r["n"]
        cell["revenue"] += r["t"]; cell["orders"] += r["n"]
    return out


def pct_change(now_value: float, before: float) -> Optional[float]:
    return round((now_value - before) / before * 100, 1) if before else None


def trend(p: Optional[float]) -> str:
    if p is None:
        return "none"
    return "up" if p >= 1 else "down" if p <= -1 else "same"


def parse_month(month: Optional[str]) -> date:
    if not month:
        return date.today().replace(day=1)
    try:
        return datetime.strptime(month, "%Y-%m").date()
    except ValueError:
        raise HTTPException(400, "month formati: YYYY-MM")


def month_bounds(m: date):
    nxt = (m.replace(day=28) + timedelta(days=4)).replace(day=1)
    return m.isoformat(), nxt.isoformat(), nxt


# ---------------- Asosiy ma'lumot (frontend window.DATA bilan bir xil tuzilma) ----------------
def build_data(con, month: Optional[str], user: Optional[dict] = None) -> dict:
    s = get_settings(con)
    now = datetime.now()
    today = now.date().isoformat()
    yesterday = (now.date() - timedelta(days=1)).isoformat()

    orders = [dict(r) for r in con.execute(
        "SELECT o.*, c.name AS courier_name FROM orders o LEFT JOIN couriers c ON c.id=o.courier_id "
        "WHERE date(o.created_at)=? ORDER BY o.created_at DESC, o.id DESC", (today,))]
    revenue = sum(o["sum"] for o in orders)
    cash = sum(o["sum"] for o in orders if o["pay"] == "Naqd")
    delivery = sum(1 for o in orders if o["type"] == "Yetkazish")

    # Solishtirish: o'tgan haftaning shu kuni va kecha (ikkalasi ham hozirgi vaqtgacha)
    now_t = now.strftime("%H:%M:%S")
    today_stats = day_stats(con, now.date(), now_t)
    week_day = now.date() - timedelta(days=7)
    lw_same, lw_full = day_stats(con, week_day, now_t), day_stats(con, week_day)
    yd_same = day_stats(con, now.date() - timedelta(days=1), now_t)
    lw_pct = pct_change(revenue, lw_same["revenue"])
    yd_pct = pct_change(revenue, yd_same["revenue"])
    wd_name = WEEKDAYS[week_day.weekday()]
    if lw_pct is None:
        revenue_change = f"O'tgan {wd_name} shu vaqtgacha savdo bo'lmagan"
    else:
        revenue_change = f"{lw_pct:+.0f}% o'tgan {wd_name}ning shu vaqtiga nisbatan"

    hourly, hourly_lw = {}, {}
    for o in orders:
        h = int(o["created_at"][11:13])
        c, on = hourly.get(h, (0, 0))
        hourly[h] = (c + o["sum"], on) if o["pay"] == "Naqd" else (c, on + o["sum"])
    for r in con.execute("SELECT CAST(strftime('%H', created_at) AS INTEGER) AS h, SUM(sum) AS t FROM orders "
                         "WHERE date(created_at)=? GROUP BY h", (week_day.isoformat(),)):
        hourly_lw[r["h"]] = round(r["t"] / 1000)
    all_hours = set(hourly) | set(hourly_lw)
    hours = range(min(all_hours), max(all_hours) + 1) if all_hours else []
    hourly_list = [[h, round(hourly.get(h, (0, 0))[0] / 1000), round(hourly.get(h, (0, 0))[1] / 1000)] for h in hours]
    hourly_lw_list = [hourly_lw.get(h, 0) for h in hours]

    # Soatma-soat solishtirish (joriy soat ikkala kunda ham shu daqiqagacha olinadi)
    zero = {"revenue": 0, "orders": 0}
    h_today = hourly_stats(con, now.date())
    h_lw, h_lw_now = hourly_stats(con, week_day), hourly_stats(con, week_day, now_t)
    h_yd, h_yd_now = hourly_stats(con, now.date() - timedelta(days=1)), hourly_stats(con, now.date() - timedelta(days=1), now_t)
    hour_rows = []
    for h in hours:
        state = "done" if h < now.hour else "now" if h == now.hour else "future"
        lw_h = (h_lw_now if state == "now" else h_lw).get(h, zero)
        yd_h = (h_yd_now if state == "now" else h_yd).get(h, zero)
        hour_rows.append({"h": h, "state": state, "today": h_today.get(h, zero),
                          "lastWeek": lw_h, "lastWeekFull": h_lw.get(h, zero), "yesterday": yd_h,
                          "changePct": None if state == "future" else pct_change(h_today.get(h, zero)["revenue"], lw_h["revenue"]),
                          "yesterdayPct": None if state == "future" else pct_change(h_today.get(h, zero)["revenue"], yd_h["revenue"])})

    # Kuryerlar
    couriers = []
    for c in con.execute("SELECT * FROM couriers WHERE active=1 ORDER BY id"):
        mine = [o for o in orders if o["courier_id"] == c["id"]]
        done = [o for o in mine if o["status"] == "Yakunlandi"]
        c_cash = sum(o["sum"] for o in done if o["pay"] == "Naqd")
        debt = courier_debt(con, c["id"])
        couriers.append({
            "id": c["id"], "name": c["name"], "initials": initials(c["name"]), "phone": c["phone"],
            "status": "Yo'lda" if any(o["status"] == "Yo'lda" for o in mine) else "Bo'sh",
            "orders": len(mine), "cash": c_cash,
            "online": sum(o["sum"] for o in done if o["pay"] != "Naqd"),
            "given": max(0, c_cash - debt), "debt": debt,
        })
    handovers = [{"time": r["created_at"][11:16], "courier": r["name"], "sum": r["sum"], "note": r["note"],
                  "receivedBy": r["received_by"]}
                 for r in con.execute("SELECT h.*, c.name FROM handovers h JOIN couriers c ON c.id=h.courier_id "
                                      "WHERE date(h.created_at)=? ORDER BY h.created_at DESC, h.id DESC", (today,))]

    return {
        "source": "api",
        "business": {"name": s["business_name"], "tagline": s["business_tagline"], "branch": s["business_branch"]},
        "user": ({"name": user["name"], "role": user["roleLabel"], "roleKey": user["role"],
                  "username": user["username"], "initials": user["initials"]} if user else
                 {"name": s["user_name"], "role": s["user_role"], "initials": initials(s["user_name"])}),
        "today": {
            "date": f"Bugun, {now.day}-{MONTHS[now.month - 1]}",
            "asOf": now.strftime("%H:%M"),
            "revenue": revenue, "revenueChange": revenue_change,
            "cash": cash, "online": revenue - cash,
            "orders": len(orders), "delivery": delivery, "pickup": len(orders) - delivery,
            "statusCounts": {st: sum(1 for o in orders if o["status"] == st) for st in STATUSES},
            "hourly": hourly_list,
            "hourlyLastWeek": hourly_lw_list,
            "trend": trend(lw_pct),
            "compare": {
                "asOf": now.strftime("%H:%M"),
                "today": today_stats,
                "lastWeek": {"label": f"O'tgan {wd_name}", "date": f"{week_day.day}-{MONTHS[week_day.month - 1]}",
                             "sameTime": lw_same, "fullDay": lw_full, "changePct": lw_pct},
                "yesterday": {"label": "Kecha", "sameTime": yd_same, "changePct": yd_pct},
                "hours": hour_rows,
                # 0–23 soat, chiziqli grafiklar uchun
                "day24": {"today": hourly_by_type(con, now.date()), "weekAgo": hourly_by_type(con, week_day),
                          "now": round(now.hour + now.minute / 60, 3)},
            },
            "payments": [{"name": label, "sum": sum(o["sum"] for o in orders if o["pay"] == key), "color": color}
                         for key, label, color in PAYMENTS],
        },
        "courierFee": int(s["courier_fee"]),
        "couriers": couriers,
        "handovers": handovers,
        "orders": [{"id": o["id"], "time": o["created_at"][11:16], "name": o["customer"], "phone": o["phone"],
                    "items": o["items"], "type": o["type"], "courier": o["courier_name"] or "",
                    "courierId": o["courier_id"], "pay": o["pay"], "sum": o["sum"], "status": o["status"]}
                   for o in orders],
        # Moliya faqat administratorga
        "finance": build_finance(con, s, month) if user is None or user["role"] == "admin" else None,
        "stopCount": scalar(con, "SELECT COUNT(*) FROM products WHERE active=1 AND stopped=1"),
        "options": {"statuses": STATUSES, "payments": [p[0] for p in PAYMENTS], "categories": CATEGORIES},
    }


def build_finance(con, s: dict, month: Optional[str]) -> dict:
    m = parse_month(month)
    start, end, nxt = month_bounds(m)
    this_month = date.today().replace(day=1)
    rng = (start, end)

    inc_cash = scalar(con, "SELECT COALESCE(SUM(sum),0) FROM orders WHERE pay='Naqd' AND created_at>=? AND created_at<?", rng)
    inc_online = scalar(con, "SELECT COALESCE(SUM(sum),0) FROM orders WHERE pay!='Naqd' AND created_at>=? AND created_at<?", rng)
    inc_other = scalar(con, "SELECT COALESCE(SUM(income),0) FROM transactions WHERE date>=? AND date<?", rng)
    expenses = [{"name": r["category"], "sum": r["total"]} for r in con.execute(
        "SELECT category, SUM(expense) AS total FROM transactions WHERE expense>0 AND date>=? AND date<? "
        "GROUP BY category ORDER BY total DESC", rng)]

    journal = [dict(r) for r in con.execute(
        "SELECT date, note, category, account, income, expense FROM transactions WHERE date>=? AND date<?", rng)]
    for r in con.execute(
            "SELECT date(created_at) AS d, SUM(CASE WHEN pay='Naqd' THEN sum ELSE 0 END) AS c, "
            "SUM(CASE WHEN pay!='Naqd' THEN sum ELSE 0 END) AS o FROM orders "
            "WHERE created_at>=? AND created_at<? GROUP BY d", rng):
        if r["c"]:
            journal.append({"date": r["d"], "note": "Kunlik tushum (naqd)", "category": "Savdo", "account": "Kassa", "income": r["c"], "expense": 0})
        if r["o"]:
            journal.append({"date": r["d"], "note": "Kunlik tushum (onlayn)", "category": "Savdo", "account": "Hisob raqam", "income": r["o"], "expense": 0})
    journal.sort(key=lambda r: (r["date"], r["income"] > 0), reverse=True)
    for r in journal:
        r["date"] = f"{r['date'][8:10]}.{r['date'][5:7]}"

    # Hozirgi qoldiqlar (butun davr bo'yicha)
    debt_total = sum(courier_debt(con, r[0]) for r in con.execute("SELECT id FROM couriers"))
    register = (int(s["opening_register"])
                + scalar(con, "SELECT COALESCE(SUM(sum),0) FROM orders WHERE pay='Naqd'")
                - debt_total
                + scalar(con, "SELECT COALESCE(SUM(income-expense),0) FROM transactions WHERE account='Kassa'"))
    bank = (int(s["opening_bank"])
            + scalar(con, "SELECT COALESCE(SUM(sum),0) FROM orders WHERE pay!='Naqd'")
            + scalar(con, "SELECT COALESCE(SUM(income-expense),0) FROM transactions WHERE account='Hisob raqam'"))

    return {
        "month": f"{MONTHS[m.month - 1].capitalize()} {m.year}",
        "key": m.strftime("%Y-%m"),
        "prev": (m - timedelta(days=1)).strftime("%Y-%m"),
        "next": nxt.strftime("%Y-%m") if nxt <= this_month else None,
        "state": "joriy oy" if m == this_month else "oy yopilgan",
        "income": {"cash": inc_cash, "online": inc_online, "other": inc_other},
        "balances": {"register": register, "bank": bank},
        "expenses": expenses,
        "journal": journal,
    }


# ---------------- API ----------------
class OrderItemIn(BaseModel):
    product_id: int
    qty: int = Field(ge=1, le=99)


class OrderIn(BaseModel):
    customer: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=30)
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)
    type: Literal["Yetkazish", "Olib ketish"]
    pay: Pay


class OrderPatch(BaseModel):
    status: Optional[Status] = None
    courier_id: Optional[int] = None


class CourierIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    phone: str = Field(default="", max_length=30)


class SettleIn(BaseModel):
    sum: Optional[int] = Field(default=None, gt=0)


class TransactionIn(BaseModel):
    date: Optional[dt.date] = None
    note: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=60)
    account: Literal["Kassa", "Hisob raqam"]
    kind: Literal["expense", "income"] = "expense"
    amount: int = Field(gt=0, le=10_000_000_000)


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)


@app.post("/api/auth/login")
def login(body: LoginIn, request: Request):
    key = f"{body.username.strip().lower()}|{request.client.host if request.client else ''}"
    wait = auth.check_locked(key)
    if wait:
        raise HTTPException(429, f"Juda ko'p urinish. {wait // 60 + 1} daqiqadan keyin qayta urinib ko'ring")
    with session() as con:
        user = auth.authenticate(con, body.username, body.password)
        if not user:
            auth.register_fail(key)
            raise HTTPException(401, "Login yoki parol noto'g'ri")
        auth.clear_fails(key)
        token = auth.create_session(con, user["id"])
    resp = JSONResponse({"user": user})
    resp.set_cookie(auth.COOKIE_NAME, token, max_age=auth.session_hours() * 3600, httponly=True,
                    samesite="lax", secure=os.environ.get("COOKIE_SECURE", "0") == "1", path="/")
    return resp


@app.post("/api/auth/logout")
def logout(request: Request):
    auth.delete_session(request.cookies.get(auth.COOKIE_NAME))
    resp = JSONResponse({"ok": True})
    resp.delete_cookie(auth.COOKIE_NAME, path="/")
    return resp


class ClientLogIn(BaseModel):
    message: str = Field(max_length=500)
    where: str = Field(default="", max_length=300)
    page: str = Field(default="", max_length=200)
    ua: str = Field(default="", max_length=300)


@app.post("/api/client-log", status_code=204)
def client_log(body: ClientLogIn, request: Request):
    """Brauzerdagi JavaScript xatolarini server logiga yozadi."""
    user = request.state.user["username"] if request.state.user else "-"
    print(f"[brauzer xatosi] {user} {body.page} | {body.where} | {body.message} | {body.ua}", flush=True)
    return Response(status_code=204)


@app.get("/api/auth/me")
def me(request: Request):
    return {"user": request.state.user}


@app.get("/api/data")
def get_data(request: Request, month: Optional[str] = Query(None, description="Moliya oyi, YYYY-MM")):
    with session() as con:
        return build_data(con, month, request.state.user)


@app.post("/api/orders", status_code=201)
def create_order(body: OrderIn):
    """Mahsulotlar menyudan olinadi: narx va summa serverda hisoblanadi, stopdagilar qabul qilinmaydi."""
    qty = {}
    for it in body.items:  # bir mahsulot ikki marta kelsa, qo'shiladi
        qty[it.product_id] = qty.get(it.product_id, 0) + it.qty
    with session() as con:
        rows = {r["id"]: r for r in con.execute(
            f"SELECT * FROM products WHERE id IN ({','.join('?' * len(qty))})", list(qty))}
        missing = [pid for pid in qty if pid not in rows or not rows[pid]["active"]]
        if missing:
            raise HTTPException(400, "Menyuda yo'q mahsulot tanlangan. Formani qayta oching")
        stopped = [rows[pid]["name"] for pid in qty if rows[pid]["stopped"]]
        if stopped:
            raise HTTPException(400, f"Stopda: {', '.join(stopped)}. Ularni buyurtmadan olib tashlang")
        lines = [(rows[pid], n) for pid, n in qty.items()]
        total = sum(p["price"] * n for p, n in lines)
        text = ", ".join(p["name"] + (f" ×{n}" if n > 1 else "") for p, n in lines)
        oid = con.execute(
            "INSERT INTO orders(created_at, customer, phone, items, type, pay, sum, status) VALUES (?,?,?,?,?,?,?, 'Yangi')",
            (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), body.customer.strip(), body.phone.strip(),
             text[:300], body.type, body.pay, total)).lastrowid
        con.executemany("INSERT INTO order_items(order_id, product_id, name, price, qty) VALUES (?,?,?,?,?)",
                        [(oid, p["id"], p["name"], p["price"], n) for p, n in lines])
    return {"id": oid, "sum": total, "items": text}


@app.patch("/api/orders/{order_id}")
def update_order(order_id: int, body: OrderPatch):
    with session() as con:
        order = con.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
        if not order:
            raise HTTPException(404, "Buyurtma topilmadi")
        courier_id = order["courier_id"]
        if "courier_id" in body.model_fields_set:
            if body.courier_id is not None:
                if order["type"] != "Yetkazish":
                    raise HTTPException(400, "Olib ketish buyurtmasiga kuryer biriktirilmaydi")
                if not scalar(con, "SELECT COUNT(*) FROM couriers WHERE id=? AND active=1", (body.courier_id,)):
                    raise HTTPException(400, "Kuryer topilmadi")
            courier_id = body.courier_id
        status = body.status or order["status"]
        if order["type"] == "Yetkazish" and status in ("Yo'lda", "Yakunlandi") and courier_id is None:
            raise HTTPException(400, "Yetkazish uchun avval kuryer tanlang")
        con.execute("UPDATE orders SET status=?, courier_id=? WHERE id=?", (status, courier_id, order_id))
    return {"ok": True}


@app.post("/api/couriers", status_code=201)
def create_courier(body: CourierIn):
    with session() as con:
        cid = con.execute("INSERT INTO couriers(name, phone) VALUES (?, ?)", (body.name.strip(), body.phone.strip())).lastrowid
    return {"id": cid}


@app.post("/api/couriers/{courier_id}/settle")
def settle(courier_id: int, body: SettleIn, request: Request):
    with session() as con:
        if not scalar(con, "SELECT COUNT(*) FROM couriers WHERE id=?", (courier_id,)):
            raise HTTPException(404, "Kuryer topilmadi")
        debt = courier_debt(con, courier_id)
        if debt <= 0:
            raise HTTPException(400, "Bu kuryerda qarz yo'q")
        amount = body.sum or debt
        if amount > debt:
            raise HTTPException(400, f"Qarzdan ko'p summa: qarz {debt}")
        con.execute("INSERT INTO handovers(created_at, courier_id, sum, note, received_by) VALUES (?,?,?,?,?)",
                    (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), courier_id, amount,
                     "To'liq topshirdi" if amount == debt else "Qisman", request.state.user["name"]))
    return {"sum": amount, "left": debt - amount}


@app.post("/api/transactions", status_code=201)
def create_transaction(body: TransactionIn):
    amount_cols = (body.amount, 0) if body.kind == "income" else (0, body.amount)
    with session() as con:
        tid = con.execute(
            "INSERT INTO transactions(date, note, category, account, income, expense) VALUES (?,?,?,?,?,?)",
            ((body.date or date.today()).isoformat(), body.note.strip(), body.category.strip(), body.account, *amount_cols)).lastrowid
    return {"id": tid}


# ---------------- Menyu va stop-list ----------------
STOP_REASONS = ["Tugadi", "Xom ashyo yo'q", "Uskuna nosoz", "Sifat muammosi", "Boshqa"]


def product_row(r) -> dict:
    return {"id": r["id"], "name": r["name"], "category": r["category"], "price": r["price"],
            "active": bool(r["active"]), "stopped": bool(r["stopped"]), "stopReason": r["stop_reason"],
            "stoppedAt": r["stopped_at"], "stoppedBy": r["stopped_by"]}


@app.get("/api/public/menu")
def public_menu():
    """Mijozlar uchun menyu: faqat mavjud mahsulotlar. Stopdagilar umuman qaytarilmaydi."""
    with session() as con:
        rows = con.execute("SELECT name, category, price FROM products WHERE active=1 AND stopped=0 "
                           "ORDER BY sort, id").fetchall()
        s = get_settings(con)
    cats = {}
    for r in rows:
        cats.setdefault(r["category"], []).append({"name": r["name"], "price": r["price"]})
    resp = JSONResponse({"business": {"name": s["business_name"], "tagline": s["business_tagline"],
                                      "branch": s["business_branch"]},
                         "categories": [{"name": k, "items": v} for k, v in cats.items()],
                         "updatedAt": datetime.now().strftime("%H:%M")})
    resp.headers["Cache-Control"] = "no-store"  # stop darhol ko'rinishi uchun
    return resp


@app.get("/api/products")
def list_products():
    today = date.today().isoformat()
    with session() as con:
        products = [product_row(r) for r in con.execute("SELECT * FROM products WHERE active=1 ORDER BY sort, id")]
        log = [{"at": r["created_at"], "seq": r["id"], "time": r["created_at"][11:16], "product": r["name"], "action": r["action"],
                "reason": r["reason"], "user": r["user_name"]}
               for r in con.execute("SELECT l.*, p.name FROM stop_log l JOIN products p ON p.id=l.product_id "
                                    "WHERE date(l.created_at)=?", (today,))]
        log += [{"at": r["created_at"], "seq": r["id"], "time": r["created_at"][11:16], "product": r["name"], "action": "price",
                 "oldPrice": r["old_price"], "newPrice": r["new_price"], "user": r["user_name"]}
                for r in con.execute("SELECT l.*, p.name FROM price_log l JOIN products p ON p.id=l.product_id "
                                     "WHERE date(l.created_at)=?", (today,))]
        log += [{"at": r["created_at"], "seq": r["id"], "time": r["created_at"][11:16], "product": r["name"], "action": r["action"],
                 "user": r["user_name"]}
                for r in con.execute("SELECT l.*, p.name FROM menu_log l JOIN products p ON p.id=l.product_id "
                                     "WHERE date(l.created_at)=?", (today,))]
        removed = [product_row(r) for r in con.execute("SELECT * FROM products WHERE active=0 ORDER BY category, name")]
    log.sort(key=lambda x: (x["at"], x["seq"]), reverse=True)  # bir soniyada bo'lsa ham to'g'ri tartib
    return {"products": products, "removed": removed, "log": log, "reasons": STOP_REASONS}


def _require_admin(request: Request, what: str):
    if request.state.user["role"] != "admin":
        raise HTTPException(403, f"{what} faqat administrator uchun")


def _menu_log(con, pid: int, action: str, who: str):
    con.execute("INSERT INTO menu_log(product_id, action, user_name, created_at) VALUES (?,?,?,?)",
                (pid, action, who, datetime.now().strftime("%Y-%m-%d %H:%M:%S")))


@app.delete("/api/products/{pid}")
def remove_product(pid: int, request: Request):
    """Mahsulotni menyudan olib tashlash. Yozuv o'chirilmaydi: eski buyurtmalar va tarix saqlanadi, qaytarish mumkin."""
    _require_admin(request, "Mahsulotni o'chirish")
    with session() as con:
        _get_product(con, pid)
        con.execute("UPDATE products SET active=0, stopped=0, stop_reason=NULL, stopped_at=NULL, stopped_by=NULL WHERE id=?", (pid,))
        _menu_log(con, pid, "remove", request.state.user["name"])
    return {"ok": True}


@app.post("/api/products/{pid}/restore")
def restore_product(pid: int, request: Request):
    _require_admin(request, "Mahsulotni qaytarish")
    with session() as con:
        r = con.execute("SELECT * FROM products WHERE id=? AND active=0", (pid,)).fetchone()
        if not r:
            raise HTTPException(404, "O'chirilgan mahsulot topilmadi")
        con.execute("UPDATE products SET active=1 WHERE id=?", (pid,))
        _menu_log(con, pid, "restore", request.state.user["name"])
    return {"ok": True}


class PriceIn(BaseModel):
    price: int = Field(gt=0, le=100_000_000)


@app.patch("/api/products/{pid}/price")
def change_price(pid: int, body: PriceIn, request: Request):
    """Narxni o'zgartirish (faqat administrator). Eski buyurtmalar o'z narxini saqlab qoladi."""
    user = request.state.user
    if user["role"] != "admin":
        raise HTTPException(403, "Narxni faqat administrator o'zgartira oladi")
    with session() as con:
        p = _get_product(con, pid)
        if p["price"] == body.price:
            raise HTTPException(400, "Yangi narx eskisi bilan bir xil")
        con.execute("UPDATE products SET price=? WHERE id=?", (body.price, pid))
        con.execute("INSERT INTO price_log(product_id, old_price, new_price, user_name, created_at) VALUES (?,?,?,?,?)",
                    (pid, p["price"], body.price, user["name"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
    return {"ok": True, "oldPrice": p["price"], "price": body.price}


class StopIn(BaseModel):
    reason: str = Field(min_length=1, max_length=100)


def _get_product(con, pid: int):
    r = con.execute("SELECT * FROM products WHERE id=? AND active=1", (pid,)).fetchone()
    if not r:
        raise HTTPException(404, "Mahsulot topilmadi")
    return r


@app.post("/api/products/{pid}/stop")
def stop_product(pid: int, body: StopIn, request: Request):
    who, now_s = request.state.user["name"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with session() as con:
        p = _get_product(con, pid)
        if p["stopped"]:
            raise HTTPException(400, "Bu mahsulot allaqachon stopda")
        con.execute("UPDATE products SET stopped=1, stop_reason=?, stopped_at=?, stopped_by=? WHERE id=?",
                    (body.reason.strip(), now_s, who, pid))
        con.execute("INSERT INTO stop_log(product_id, action, reason, user_name, created_at) VALUES (?,?,?,?,?)",
                    (pid, "stop", body.reason.strip(), who, now_s))
    return {"ok": True}


@app.post("/api/products/{pid}/unstop")
def unstop_product(pid: int, request: Request):
    who, now_s = request.state.user["name"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with session() as con:
        p = _get_product(con, pid)
        if not p["stopped"]:
            raise HTTPException(400, "Bu mahsulot stopda emas")
        con.execute("UPDATE products SET stopped=0, stop_reason=NULL, stopped_at=NULL, stopped_by=NULL WHERE id=?", (pid,))
        con.execute("INSERT INTO stop_log(product_id, action, reason, user_name, created_at) VALUES (?,?,?,?,?)",
                    (pid, "unstop", None, who, now_s))
    return {"ok": True}


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    category: str = Field(min_length=1, max_length=40)
    price: int = Field(ge=0, le=100_000_000)


@app.post("/api/products", status_code=201)
def create_product(body: ProductIn, request: Request):
    if request.state.user["role"] != "admin":
        raise HTTPException(403, "Mahsulot qo'shish faqat administrator uchun")
    with session() as con:
        sort = scalar(con, "SELECT COALESCE(MAX(sort),0)+1 FROM products")
        pid = con.execute("INSERT INTO products(name, category, price, sort) VALUES (?,?,?,?)",
                          (body.name.strip(), body.category.strip(), body.price, sort)).lastrowid
    return {"id": pid}


# ---------------- Excel (CSV) eksport ----------------
def csv_response(filename: str, header: list, rows) -> Response:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")  # Excel uchun ';' ajratgich
    w.writerow(header)
    w.writerows(rows)
    return Response(("﻿" + buf.getvalue()).encode("utf-8"), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@app.get("/api/export/orders.csv")
def export_orders(day: Optional[date] = None):
    day = day or date.today()
    with session() as con:
        rows = [tuple(r) for r in con.execute(
            "SELECT o.id, o.created_at, o.customer, o.phone, o.items, o.type, COALESCE(c.name,''), o.pay, o.sum, o.status "
            "FROM orders o LEFT JOIN couriers c ON c.id=o.courier_id WHERE date(o.created_at)=? ORDER BY o.created_at, o.id", (day.isoformat(),))]
    return csv_response(f"buyurtmalar-{day}.csv",
                        ["№", "Vaqt", "Mijoz", "Telefon", "Tarkibi", "Turi", "Kuryer", "To'lov", "Summa", "Holat"], rows)


@app.get("/api/export/couriers.csv")
def export_couriers():
    with session() as con:
        couriers = build_data(con, None)["couriers"]
    return csv_response(f"kuryerlar-{date.today()}.csv",
                        ["Kuryer", "Telefon", "Buyurtmalar", "Naqd yig'di", "Onlayn", "Qarz"],
                        [(c["name"], c["phone"], c["orders"], c["cash"], c["online"], c["debt"]) for c in couriers])


@app.get("/api/export/finance.csv")
def export_finance(month: Optional[str] = None):
    with session() as con:
        f = build_finance(con, get_settings(con), month)
    return csv_response(f"moliya-{f['key']}.csv", ["Sana", "Izoh", "Kategoriya", "Hisob", "Kirim", "Chiqim"],
                        [(r["date"], r["note"], r["category"], r["account"], r["income"], r["expense"]) for r in f["journal"]])


# ---------------- Sahifalar ----------------
# Faqat kerakli fayllar ochiq: .env, baza va backend kodi tashqariga berilmaydi.
PAGES = {"index.html", "buyurtmalar.html", "kuryerlar.html", "moliya.html", "login.html", "stop.html", "menu.html"}
app.mount("/assets", StaticFiles(directory=ROOT / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(ROOT / "index.html")


@app.get("/{page}", include_in_schema=False)
def page(page: str):
    if page not in PAGES:
        raise HTTPException(404, "Sahifa topilmadi")
    return FileResponse(ROOT / page)
