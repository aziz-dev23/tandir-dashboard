"""SQLite ulanishi, jadvallar va namuna (demo) ma'lumotlar."""
import os
import random
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / os.environ.get("DATABASE_PATH", "data/tandir.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS couriers (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  name     TEXT NOT NULL,
  phone    TEXT NOT NULL DEFAULT '',
  active   INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL,            -- 'YYYY-MM-DD HH:MM:SS' (mahalliy vaqt)
  customer    TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT '',
  items       TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('Yetkazish', 'Olib ketish')),
  courier_id  INTEGER REFERENCES couriers(id),
  pay         TEXT NOT NULL CHECK (pay IN ('Naqd', 'Click', 'Payme', 'Karta')),
  sum         INTEGER NOT NULL CHECK (sum >= 0),
  status      TEXT NOT NULL CHECK (status IN ('Yangi', 'Tayyorlanmoqda', 'Yo''lda', 'Yakunlandi'))
);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE TABLE IF NOT EXISTS handovers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL,
  courier_id  INTEGER NOT NULL REFERENCES couriers(id),
  sum         INTEGER NOT NULL CHECK (sum > 0),
  note        TEXT NOT NULL DEFAULT '',
  received_by TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS transactions (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  date      TEXT NOT NULL,              -- 'YYYY-MM-DD'
  note      TEXT NOT NULL,
  category  TEXT NOT NULL,
  account   TEXT NOT NULL CHECK (account IN ('Kassa', 'Hisob raqam')),
  income    INTEGER NOT NULL DEFAULT 0 CHECK (income >= 0),
  expense   INTEGER NOT NULL DEFAULT 0 CHECK (expense >= 0)
);
CREATE INDEX IF NOT EXISTS tx_date ON transactions(date);
CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  price       INTEGER NOT NULL CHECK (price >= 0),
  active      INTEGER NOT NULL DEFAULT 1,   -- menyuda bormi (0 = butunlay olib tashlangan)
  stopped     INTEGER NOT NULL DEFAULT 0,   -- stopda: mijozga ko'rinmaydi
  stop_reason TEXT,
  stopped_at  TEXT,
  stopped_by  TEXT,
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id),
  product_id  INTEGER NOT NULL REFERENCES products(id),
  name        TEXT NOT NULL,                -- buyurtma paytidagi nom va narx saqlanadi
  price       INTEGER NOT NULL,
  qty         INTEGER NOT NULL CHECK (qty > 0)
);
CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS price_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  old_price   INTEGER NOT NULL,
  new_price   INTEGER NOT NULL,
  user_name   TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS menu_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  action      TEXT NOT NULL CHECK (action IN ('remove', 'restore')),
  user_name   TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stop_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  action      TEXT NOT NULL CHECK (action IN ('stop', 'unstop')),
  reason      TEXT,
  user_name   TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'kassir')),
  password_hash TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  last_login    TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,           -- tokenning o'zi emas, faqat SHA-256 xeshi saqlanadi
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
"""

DEFAULT_SETTINGS = {
    "business_name": "Tandir",
    "business_tagline": "Pishiriq va fastfood",
    "business_branch": "Chilonzor filiali",
    "user_name": "Dilnoza M.",
    "user_role": "Kassir",
    "courier_fee": "15000",
    # Tizim ishga tushgan kundagi boshlang'ich qoldiqlar
    "opening_register": "2000000",
    "opening_bank": "5000000",
}


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


@contextmanager
def session():
    con = connect()
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def init_db(seed: bool = True) -> None:
    with session() as con:
        con.executescript(SCHEMA)
        for k, v in DEFAULT_SETTINGS.items():
            con.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
        empty = con.execute("SELECT COUNT(*) FROM couriers").fetchone()[0] == 0
        if seed and empty:
            seed_demo(con)
        if seed and con.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
            seed_products(con)


def get_settings(con) -> dict:
    return {r["key"]: r["value"] for r in con.execute("SELECT key, value FROM settings")}


# ---------------- Namuna ma'lumotlar ----------------
MENU = [
    ("Somsa", 9000), ("Non", 4000), ("Lavash", 27000), ("Hot-dog", 22000), ("Burger", 35000),
    ("Pitsa (o'rta)", 95000), ("Kruassan", 9000), ("Tort (1 kg)", 120000), ("Fri", 15000),
]
DRINKS = [("choy", 3000), ("kola", 8000), ("sok", 10000), ("ayron", 6000), ("qahva", 18000)]
NAMES = ["Aziz", "Malika", "Rustam", "Nodira", "Bobur", "Shahlo", "Javohir", "Gulnora", "Ulug'bek",
         "Kamola", "Sherzod", "Dilfuza", "Akmal", "Zarina", "Farrux", "Madina", "Sanjar", "Laylo"]
COURIERS = [("Jasur T.", "+998 90 214-41-07"), ("Bekzod R.", "+998 93 518-22-58"),
            ("Sardor A.", "+998 97 302-65-13"), ("Otabek N.", "+998 99 147-80-34")]
HOUR_WEIGHTS = {10: 3, 11: 4, 12: 8, 13: 8, 14: 4, 15: 3, 16: 3, 17: 5, 18: 7, 19: 7, 20: 5, 21: 3}


def _random_order(rnd: random.Random):
    dish, price = rnd.choice(MENU)
    qty = rnd.choice([1, 1, 2, 2, 3, 4, 6]) if price < 40000 else 1
    parts, total = [dish + (f" ×{qty}" if qty > 1 else "")], price * qty
    if rnd.random() < 0.5:
        drink, dp = rnd.choice(DRINKS)
        parts.append(drink)
        total += dp
    return ", ".join(parts), total


def seed_demo(con: sqlite3.Connection) -> None:
    """Oxirgi ~2 oy uchun o'ylab topilgan buyurtma, xarajat va topshirishlar."""
    rnd = random.Random(42)
    courier_ids = [con.execute("INSERT INTO couriers(name, phone) VALUES (?, ?)", c).lastrowid for c in COURIERS]
    fee = int(DEFAULT_SETTINGS["courier_fee"])

    now = datetime.now()
    today = now.date()
    start = (today.replace(day=1) - timedelta(days=40)).replace(day=1)
    hours, weights = list(HOUR_WEIGHTS), list(HOUR_WEIGHTS.values())

    day = start
    while day <= today:
        stamps = sorted(datetime.combine(day, time(rnd.choices(hours, weights)[0], rnd.randint(0, 59), rnd.randint(0, 59)))
                        for _ in range(rnd.randint(45, 65)))
        for ts in stamps:  # vaqt tartibida, shunda raqamlar ham ketma-ket bo'ladi
            if ts > now:
                continue
            items, total = _random_order(rnd)
            delivery = rnd.random() < 0.6
            age = (now - ts).total_seconds() / 60
            if age > 45:
                status = "Yakunlandi"
            elif age > 25:
                status = "Yo'lda" if delivery else "Yakunlandi"
            elif age > 8:
                status = "Tayyorlanmoqda"
            else:
                status = "Yangi"
            courier = rnd.choice(courier_ids) if delivery and status in ("Yo'lda", "Yakunlandi") else None
            pay = rnd.choices(["Naqd", "Click", "Karta", "Payme"], [40, 25, 19, 16])[0]
            con.execute(
                "INSERT INTO orders(created_at, customer, phone, items, type, courier_id, pay, sum, status) VALUES (?,?,?,?,?,?,?,?,?)",
                (ts.strftime("%Y-%m-%d %H:%M:%S"), rnd.choice(NAMES),
                 f"+998 {rnd.choice([90, 91, 93, 94, 97, 99])} {rnd.randint(100, 999)}-{rnd.randint(10, 99)}-{rnd.randint(10, 99)}",
                 items, "Yetkazish" if delivery else "Olib ketish", courier, pay, total, status))

        _seed_expenses(con, rnd, day, fee)
        if day < today:  # o'tgan kunlar: kun oxirida kuryerlar hamma naqdni topshirgan
            for cid in courier_ids:
                cash = con.execute(
                    "SELECT COALESCE(SUM(sum),0) FROM orders WHERE courier_id=? AND pay='Naqd' AND date(created_at)=?",
                    (cid, day.isoformat())).fetchone()[0]
                if cash:
                    con.execute("INSERT INTO handovers(created_at, courier_id, sum, note, received_by) VALUES (?,?,?,?,?)",
                                (f"{day} 22:30:00", cid, cash, "Kun yakuni", DEFAULT_SETTINGS["user_name"]))
        day += timedelta(days=1)

    # Bugun: kuryerlarning bir qismi naqd pulni kassaga topshirgan
    for cid in courier_ids:
        cash = con.execute(
            "SELECT COALESCE(SUM(sum),0) FROM orders WHERE courier_id=? AND pay='Naqd' AND status='Yakunlandi' "
            "AND date(created_at)=? AND time(created_at) < '16:00:00'", (cid, today.isoformat())).fetchone()[0]
        share = rnd.choice([0, 0.5, 1])
        if cash and share:
            con.execute("INSERT INTO handovers(created_at, courier_id, sum, note, received_by) VALUES (?,?,?,?,?)",
                        (f"{today} {rnd.randint(14, 16)}:{rnd.randint(10, 59)}:00", cid, int(cash * share) // 1000 * 1000,
                         "To'liq topshirdi" if share == 1 else "Qisman", DEFAULT_SETTINGS["user_name"]))


PRODUCTS = [  # (kategoriya, nomi, narxi)
    ("Pishiriqlar", "Somsa (go'shtli)", 9000), ("Pishiriqlar", "Somsa (kartoshkali)", 7000),
    ("Pishiriqlar", "Tandir non", 4000), ("Pishiriqlar", "Kruassan", 9000), ("Pishiriqlar", "Tort (1 kg)", 120000),
    ("Fastfood", "Lavash", 27000), ("Fastfood", "Lavash (pishloqli)", 31000), ("Fastfood", "Hot-dog", 22000),
    ("Fastfood", "Burger", 35000), ("Fastfood", "Chizburger", 39000), ("Fastfood", "Pitsa (o'rta)", 95000),
    ("Fastfood", "Fri", 15000),
    ("Ichimliklar", "Choy", 3000), ("Ichimliklar", "Kola 0,5 l", 8000), ("Ichimliklar", "Sok 1 l", 10000),
    ("Ichimliklar", "Ayron", 6000), ("Ichimliklar", "Qahva", 18000),
]


def seed_products(con) -> None:
    for i, (cat, name, price) in enumerate(PRODUCTS):
        con.execute("INSERT INTO products(name, category, price, sort) VALUES (?,?,?,?)", (name, cat, price, i))


def _seed_expenses(con, rnd: random.Random, day: date, fee: int) -> None:
    def add(note, category, account, amount):
        con.execute("INSERT INTO transactions(date, note, category, account, expense) VALUES (?,?,?,?,?)",
                    (day.isoformat(), note, category, account, amount))

    if day.day % 3 == 0:
        add(rnd.choice(["Un, 10 qop", "Mol go'shti, 25 kg", "Yog', 20 l", "Pishloq va kolbasa"]),
            "Xom ashyo", "Kassa", rnd.randint(15, 26) * 100_000)
    if day.day in (5, 20):
        add(f"Ish haqi ({'avans' if day.day == 5 else 'oylik'})", "Ish haqi", "Hisob raqam", 13_250_000)
    if day.day == 20:
        add("Ijara", "Ijara", "Hisob raqam", 8_000_000)
    if day.day in (10, 15, 27):
        note, amount = {10: ("Suv", 400_000), 15: ("Gaz", 1_300_000), 27: ("Elektr energiya", 1_150_000)}[day.day]
        add(note, "Kommunal", "Hisob raqam", amount)
    if day.day in (5, 15, 25):
        add("Qadoq va paketlar", "Qadoq", "Hisob raqam", rnd.randint(7, 10) * 100_000)
    if day.weekday() == 5:  # shanba: haftalik kuryerlar haqi
        week_start = day - timedelta(days=6)
        n = con.execute("SELECT COUNT(*) FROM orders WHERE courier_id IS NOT NULL AND date(created_at) BETWEEN ? AND ?",
                        (week_start.isoformat(), day.isoformat())).fetchone()[0]
        if n:
            add("Kuryerlar haqi (haftalik)", "Kuryerlar haqi", "Kassa", n * fee)
