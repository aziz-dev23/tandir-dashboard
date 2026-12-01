# Tandir — pishiriq sexi va fastfood uchun boshqaruv paneli

Yetkazib berish xizmati bor kichik pishiriq sexi yoki fastfood uchun web panel (MVP, frontend).

**Demo (faqat ko'rinish):** https://aziz-dev23.github.io/tandir-dashboard/ — GitHub Pages backend'ni ishga tushira olmaydi, shuning uchun u yerda `assets/data.js` dagi namuna ma'lumotlar ko'rinadi, saqlash va login ishlamaydi. To'liq versiya uchun pastdagi "Ishga tushirish" bo'limiga qarang.

## Imkoniyatlar

| Sahifa | Nima ko'rsatadi |
|---|---|
| **Bosh panel** (`index.html`) | Bugungi savdo o'tgan haftaning shu kuni bilan solishtiriladi (shu vaqtgacha): oshdi/kamaydi belgisi, ko'rsatkichlar jadvali, qisqa tahlil va kun oxiriga prognoz grafigi (bugun / prognoz / o'tgan hafta, yig'ilib boruvchi tushum). Bugungi tushum, naqd va onlayn alohida, soatlar bo'yicha grafik, to'lov turlari (Naqd, Click, Payme, karta), kuryerlar holati, so'nggi buyurtmalar |
| **Buyurtmalar** (`buyurtmalar.html`) | Buyurtmalar jadvali, holat va to'lov turi bo'yicha filtr, qidiruv, tanlanganlar summasi |
| **Kuryerlar** (`kuryerlar.html`) | Har bir kuryer: nechta buyurtma olib ketdi, qancha naqd va onlayn yig'di, kassaga qancha topshirdi, qarzi. "Pul qabul qilish" tugmasi, topshirish tarixi |
| **Menyu va stop** (`stop.html`) | Mahsulotlar ro'yxati; bir tugma bilan stopga qo'yish (sabab bilan) va qaytarish; narxni o'zgartirish va menyudan o'chirish/qaytarish (admin); bugungi o'zgarishlar tarixi |
| **Mijoz menyusi** (`menu.html`, loginsiz) | Faqat mavjud mahsulotlar — stopdagilar server tomonidan chiqarib tashlanadi; 30 soniyada yangilanadi |
| **Moliya** (`moliya.html`) | Oylik daromad, xarajat, sof foyda, pul qoldig'i, foyda va zarar hisoboti, xarajatlar tuzilmasi, kirim-chiqim jurnali |

## Texnologiyalar

- **Frontend:** oddiy HTML, CSS va JavaScript (build kerak emas)
- **Backend:** Python, FastAPI, SQLite

```
tandir-dashboard/
├── index.html, buyurtmalar.html, kuryerlar.html, moliya.html
├── assets/
│   ├── style.css   ← ranglar va dizayn
│   ├── data.js     ← zaxira namuna ma'lumot (backend ishlamasa ko'rsatiladi)
│   └── app.js      ← sahifalarni chizish, /api bilan ishlash
├── backend/
│   ├── main.py     ← API va sahifalarni berish
│   └── db.py       ← SQLite jadvallari va namuna ma'lumotlar
├── data/tandir.db  ← baza (avtomatik yaratiladi, gitga kirmaydi)
├── .env            ← sozlamalar (namuna: .env.example)
├── requirements.txt
└── run.sh
```

## Ishga tushirish

```bash
cp .env.example .env    # birinchi marta
./run.sh
```

`run.sh` `.venv` ni faollashtiradi (yo'q bo'lsa yaratadi), `.env` ni o'qiydi, kerak bo'lsa paketlarni o'rnatadi va serverni ishga tushiradi.

- Panel: http://127.0.0.1:8000
- API hujjati (Swagger): http://127.0.0.1:8000/docs

Baza bo'sh bo'lsa (`SEED_DEMO=1`), oxirgi ~2 oy uchun namuna buyurtma va xarajatlar yaratiladi. Toza boshlash uchun `data/tandir.db` ni o'chiring.

### Login

Panelga faqat login qilgan foydalanuvchi kira oladi. Birinchi ishga tushishda `.env` dagi `ADMIN_USERNAME` / `ADMIN_PASSWORD` bilan administrator yaratiladi (bu faqat bir marta, foydalanuvchi yo'q bo'lganda ishlaydi).

| Rol | Nimani ko'radi |
|---|---|
| `admin` | Hammasi |
| `kassir` | Bosh panel, buyurtmalar, kuryerlar (Moliya yopiq) |

Foydalanuvchilarni boshqarish (`.venv` faol holda):

```bash
python -m backend.auth list                                  # ro'yxat
python -m backend.auth add dilnoza "Dilnoza M." --role kassir  # yangi foydalanuvchi
python -m backend.auth passwd admin                          # parolni almashtirish
python -m backend.auth disable dilnoza                       # o'chirib qo'yish
```

Parollar PBKDF2 (600 000 iteratsiya) bilan xeshlanadi, sessiya `httpOnly` cookie'da, bazada faqat token xeshi saqlanadi. 5 marta noto'g'ri paroldan keyin 5 daqiqa blok.

### .env sozlamalari

| O'zgaruvchi | Ma'nosi |
|---|---|
| `HOST`, `PORT` | Server manzili |
| `DATABASE_PATH` | SQLite fayl yo'li |
| `SEED_DEMO` | `1` — bo'sh bazani namuna bilan to'ldirish |
| `RELOAD` | `1` — kod o'zgarsa server qayta yuklanadi |
| `ADMIN_USERNAME`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Birinchi administrator |
| `SESSION_HOURS` | Sessiya muddati (soat) |
| `COOKIE_SECURE` | HTTPS'da `1` |

### API

| Metod | Yo'l | Vazifa |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout` | Kirish / chiqish |
| GET | `/api/auth/me` | Joriy foydalanuvchi |
| GET | `/api/public/menu` | Mijoz menyusi (loginsiz, stopdagilarsiz) |
| GET | `/api/products` | Mahsulotlar va bugungi stop tarixi |
| POST | `/api/products/{id}/stop`, `/unstop` | Stopga qo'yish / chiqarish |
| POST | `/api/products` | Mahsulot qo'shish (admin) |
| DELETE | `/api/products/{id}` | Menyudan o'chirish (admin); yozuv saqlanadi, qaytarish mumkin |
| POST | `/api/products/{id}/restore` | Menyuga qaytarish (admin) |
| PATCH | `/api/products/{id}/price` | Narxni o'zgartirish (admin); tarixga yoziladi, eski buyurtmalar o'zgarmaydi |
| GET | `/api/data?month=YYYY-MM` | Barcha sahifalar uchun ma'lumot |
| POST | `/api/orders` | Yangi buyurtma: `items: [{product_id, qty}]`; narx va summa serverda menyudan hisoblanadi, stopdagilar rad etiladi |
| PATCH | `/api/orders/{id}` | Holat / kuryerni o'zgartirish |
| POST | `/api/couriers` | Kuryer qo'shish |
| POST | `/api/couriers/{id}/settle` | Kuryerdan pul qabul qilish |
| POST | `/api/transactions` | Xarajat (yoki kirim) qo'shish |
| GET | `/api/export/orders.csv`, `couriers.csv`, `finance.csv` | Excel uchun eksport |

## Holati

- ✅ Dizayn, 4 sahifa, telefonga moslashgan
- ✅ Backend: SQLite baza, buyurtma qo'shish va holatini o'zgartirish, kuryer qo'shish, pul qabul qilish, xarajat qo'shish, oylar bo'yicha moliya, Excel (CSV) eksport
- ✅ Login, sessiyalar, admin/kassir rollari
- ⏳ Foydalanuvchilarni panel ichidan boshqarish (hozircha terminal orqali)
- ✅ Menyu va stop-list, mijoz menyusi
- ✅ Buyurtma formasida mahsulot menyudan tanlanadi (stopdagilarni tanlab bo'lmaydi)
- ✅ Narxni o'zgartirish, mahsulotni menyudan o'chirish va qaytarish (admin), o'zgarishlar tarixi
- ⏳ Sozlamalar sahifasi
- ⏳ Kuryer uchun telefon ilovasi / Telegram bot

Namuna ma'lumotlardagi barcha raqam va ismlar **o'ylab topilgan**.
