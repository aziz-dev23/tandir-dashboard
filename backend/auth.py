"""Foydalanuvchilar, parollar va sessiyalar.

Terminaldan boshqarish (loyiha papkasida, .venv faol holda):
    python -m backend.auth list
    python -m backend.auth add <login> "<Ism>" [--role admin|kassir]
    python -m backend.auth passwd <login>
    python -m backend.auth disable <login>
    python -m backend.auth enable <login>
"""
import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta
from typing import Optional

from .db import session

ROLES = {"admin": "Administrator", "kassir": "Kassir"}
COOKIE_NAME = "tandir_session"
PBKDF2_ITERATIONS = 600_000
MIN_PASSWORD_LEN = 8


def session_hours() -> int:
    return int(os.environ.get("SESSION_HOURS", "12"))


# ---------------- Parollar ----------------
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iterations, salt, digest = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        calc = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations))
        return hmac.compare_digest(calc.hex(), digest)
    except (ValueError, TypeError):
        return False


# Mavjud bo'lmagan login uchun ham vaqt bir xil ketishi uchun (loginni taxmin qilishni qiyinlashtiradi)
_DUMMY_HASH = hash_password(secrets.token_hex(8))


# ---------------- Foydalanuvchilar ----------------
def create_user(con, username: str, name: str, password: str, role: str = "kassir") -> int:
    username = username.strip().lower()
    if role not in ROLES:
        raise ValueError(f"Rol noto'g'ri: {role}. Mumkin: {', '.join(ROLES)}")
    if not username or not name.strip():
        raise ValueError("Login va ism bo'sh bo'lmasin")
    if len(password) < MIN_PASSWORD_LEN:
        raise ValueError(f"Parol kamida {MIN_PASSWORD_LEN} belgi bo'lsin")
    if con.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
        raise ValueError(f"'{username}' logini band")
    return con.execute(
        "INSERT INTO users(username, name, role, password_hash, created_at) VALUES (?,?,?,?,?)",
        (username, name.strip(), role, hash_password(password), _now())).lastrowid


def set_password(con, username: str, password: str) -> None:
    if len(password) < MIN_PASSWORD_LEN:
        raise ValueError(f"Parol kamida {MIN_PASSWORD_LEN} belgi bo'lsin")
    row = con.execute("SELECT id FROM users WHERE username=?", (username.lower(),)).fetchone()
    if not row:
        raise ValueError("Foydalanuvchi topilmadi")
    con.execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(password), row["id"]))
    con.execute("DELETE FROM sessions WHERE user_id=?", (row["id"],))  # eski sessiyalar yopiladi


def ensure_admin(con) -> None:
    """Baza bo'sh bo'lsa, .env dagi ADMIN_* bilan birinchi administratorni yaratadi."""
    if con.execute("SELECT COUNT(*) FROM users").fetchone()[0]:
        return
    password = os.environ.get("ADMIN_PASSWORD", "")
    if len(password) < MIN_PASSWORD_LEN:
        print(f"[auth] Diqqat: foydalanuvchi yo'q. .env ga ADMIN_PASSWORD (kamida {MIN_PASSWORD_LEN} belgi) yozing.")
        return
    username = os.environ.get("ADMIN_USERNAME", "admin")
    create_user(con, username, os.environ.get("ADMIN_NAME", "Administrator"), password, "admin")
    print(f"[auth] Administrator yaratildi: {username}")


def public_user(row) -> dict:
    name = row["name"]
    return {"id": row["id"], "username": row["username"], "name": name, "role": row["role"],
            "roleLabel": ROLES.get(row["role"], row["role"]),
            "initials": "".join(p[0] for p in name.replace(".", " ").split()[:2]).upper()}


# ---------------- Kirish urinishlarini cheklash ----------------
MAX_FAILS, LOCK_SECONDS = 5, 300
_fails: dict = {}  # kalit -> (urinishlar, bloklangan_vaqt)


def check_locked(key: str) -> int:
    """Bloklangan bo'lsa, qolgan soniyalarni qaytaradi."""
    fails, until = _fails.get(key, (0, 0))
    return max(0, int(until - time.time()))


def register_fail(key: str) -> None:
    fails, _ = _fails.get(key, (0, 0))
    fails += 1
    _fails[key] = (0, time.time() + LOCK_SECONDS) if fails >= MAX_FAILS else (fails, 0)


def clear_fails(key: str) -> None:
    _fails.pop(key, None)


# ---------------- Sessiyalar ----------------
def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def authenticate(con, username: str, password: str) -> Optional[dict]:
    row = con.execute("SELECT * FROM users WHERE username=? AND active=1", (username.strip().lower(),)).fetchone()
    if not row:
        verify_password(password, _DUMMY_HASH)
        return None
    return public_user(row) if verify_password(password, row["password_hash"]) else None


def create_session(con, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now() + timedelta(hours=session_hours())).strftime("%Y-%m-%d %H:%M:%S")
    con.execute("DELETE FROM sessions WHERE expires_at < ?", (_now(),))
    con.execute("INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)",
                (_token_hash(token), user_id, _now(), expires))
    con.execute("UPDATE users SET last_login=? WHERE id=?", (_now(), user_id))
    return token


def user_from_token(token: Optional[str]) -> Optional[dict]:
    if not token:
        return None
    with session() as con:
        row = con.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id "
            "WHERE s.token_hash=? AND s.expires_at > ? AND u.active=1", (_token_hash(token), _now())).fetchone()
        return public_user(row) if row else None


def delete_session(token: Optional[str]) -> None:
    if token:
        with session() as con:
            con.execute("DELETE FROM sessions WHERE token_hash=?", (_token_hash(token),))


# ---------------- Terminal buyruqlari ----------------
def _cli():
    import argparse
    import getpass

    from .db import init_db

    p = argparse.ArgumentParser(prog="python -m backend.auth", description="Tandir foydalanuvchilari")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="foydalanuvchilar ro'yxati")
    a = sub.add_parser("add", help="yangi foydalanuvchi")
    a.add_argument("username"); a.add_argument("name"); a.add_argument("--role", default="kassir", choices=list(ROLES))
    for cmd, hlp in (("passwd", "parolni almashtirish"), ("disable", "o'chirib qo'yish"), ("enable", "qayta yoqish")):
        sub.add_parser(cmd, help=hlp).add_argument("username")
    args = p.parse_args()

    def ask_password():
        pw = getpass.getpass("Yangi parol: ")
        if pw != getpass.getpass("Parolni takrorlang: "):
            raise SystemExit("Parollar mos emas")
        return pw

    init_db(seed=False)
    with session() as con:
        try:
            if args.cmd == "list":
                for r in con.execute("SELECT username, name, role, active, last_login FROM users ORDER BY id"):
                    print(f"{r['username']:<16} {r['name']:<20} {r['role']:<8} {'faol' if r['active'] else 'ochirilgan':<10} "
                          f"oxirgi kirish: {r['last_login'] or '—'}")
            elif args.cmd == "add":
                create_user(con, args.username, args.name, ask_password(), args.role)
                print("Qo'shildi")
            elif args.cmd == "passwd":
                set_password(con, args.username, ask_password())
                print("Parol almashtirildi")
            else:
                active = 1 if args.cmd == "enable" else 0
                n = con.execute("UPDATE users SET active=? WHERE username=?", (active, args.username.lower())).rowcount
                if not n:
                    raise ValueError("Foydalanuvchi topilmadi")
                if not active:
                    con.execute("DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE username=?)", (args.username.lower(),))
                print("Bajarildi")
        except ValueError as e:
            raise SystemExit(f"Xato: {e}")


if __name__ == "__main__":
    _cli()
