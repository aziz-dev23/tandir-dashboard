// NAMUNA MA'LUMOTLAR.
// Backend tayyor bo'lganda shu faylni API'dan (fetch) keladigan ma'lumot bilan almashtirasiz.
// Ma'lumot tuzilmasi (field nomlari) o'zgarmasa, app.js ga tegmasa ham bo'ladi.

window.DATA = {
  business: { name: "Tandir", tagline: "Pishiriq va fastfood", branch: "Chilonzor filiali" },
  user: { name: "Dilnoza M.", role: "Kassir", initials: "DM" },

  today: {
    date: "Bugun, 1-dekabr",
    asOf: "18:45",
    revenue: 3660000,
    revenueChange: "+12% kechaning shu vaqtiga nisbatan",
    cash: 1420000,
    online: 2240000,
    orders: 52,
    delivery: 31,
    pickup: 21,
    statusCounts: { "Yangi": 3, "Tayyorlanmoqda": 5, "Yo'lda": 4, "Yakunlandi": 40 },
    // [soat, naqd, onlayn] — ming so'mda
    hourly: [[10,120,180],[11,160,240],[12,260,420],[13,240,380],[14,120,180],[15,80,140],[16,90,150],[17,140,220],[18,210,330]],
    payments: [
      { name: "Naqd", sum: 1420000, color: "#E09F3E" },
      { name: "Click", sum: 900000, color: "#2F5DA8" },
      { name: "Karta (terminal)", sum: 700000, color: "#5B7FC0" },
      { name: "Payme", sum: 640000, color: "#1E3F78" }
    ]
  },

  courierFee: 15000, // bitta yetkazish uchun

  couriers: [
    { id: "j", name: "Jasur T.", initials: "JT", phone: "+998 90 ***-41-07", status: "Yo'lda", orders: 10, online: 340000, cash: 386000, given: 200000 },
    { id: "b", name: "Bekzod R.", initials: "BR", phone: "+998 93 ***-22-58", status: "Bo'sh", orders: 8, online: 310000, cash: 292000, given: 292000 },
    { id: "s", name: "Sardor A.", initials: "SA", phone: "+998 97 ***-65-13", status: "Yo'lda", orders: 7, online: 260000, cash: 248000, given: 100000 },
    { id: "o", name: "Otabek N.", initials: "ON", phone: "+998 99 ***-80-34", status: "Bo'sh", orders: 6, online: 230000, cash: 174000, given: 0 }
  ],

  handovers: [
    { time: "17:20", courier: "Bekzod R.", sum: 292000, note: "To'liq topshirdi" },
    { time: "15:05", courier: "Jasur T.", sum: 200000, note: "Qisman" },
    { time: "14:40", courier: "Sardor A.", sum: 100000, note: "Qisman" }
  ],

  orders: [
    { id: 1052, time: "18:42", name: "Aziz", phone: "12-34", items: "Somsa ×6, choy", type: "Yetkazish", courier: "", pay: "Click", sum: 54000, status: "Yangi" },
    { id: 1051, time: "18:37", name: "Malika", phone: "45-10", items: "Lavash ×2, kola", type: "Olib ketish", courier: "", pay: "Naqd", sum: 62000, status: "Tayyorlanmoqda" },
    { id: 1050, time: "18:30", name: "Rustam", phone: "77-02", items: "Non ×10", type: "Yetkazish", courier: "Jasur T.", pay: "Naqd", sum: 40000, status: "Yo'lda" },
    { id: 1049, time: "18:21", name: "Nodira", phone: "31-88", items: "Hot-dog ×3, fri", type: "Yetkazish", courier: "Sardor A.", pay: "Payme", sum: 87000, status: "Yo'lda" },
    { id: 1048, time: "18:12", name: "Bobur", phone: "90-45", items: "Burger, fri, sok", type: "Olib ketish", courier: "", pay: "Karta", sum: 68000, status: "Yakunlandi" },
    { id: 1047, time: "18:09", name: "Shahlo", phone: "64-21", items: "Somsa ×4, ayron", type: "Yetkazish", courier: "", pay: "Naqd", sum: 44000, status: "Yangi" },
    { id: 1046, time: "18:03", name: "Javohir", phone: "12-99", items: "Pitsa (o'rta)", type: "Yetkazish", courier: "", pay: "Click", sum: 95000, status: "Tayyorlanmoqda" },
    { id: 1045, time: "17:58", name: "Gulnora", phone: "08-63", items: "Tort (1 kg)", type: "Olib ketish", courier: "", pay: "Payme", sum: 120000, status: "Yangi" },
    { id: 1044, time: "17:51", name: "Ulug'bek", phone: "53-17", items: "Lavash ×3", type: "Yetkazish", courier: "", pay: "Naqd", sum: 81000, status: "Tayyorlanmoqda" },
    { id: 1043, time: "17:46", name: "Kamola", phone: "29-40", items: "Kruassan ×6, qahva", type: "Olib ketish", courier: "", pay: "Karta", sum: 72000, status: "Tayyorlanmoqda" },
    { id: 1042, time: "17:40", name: "Sherzod", phone: "71-55", items: "Burger ×2, fri", type: "Yetkazish", courier: "Jasur T.", pay: "Click", sum: 98000, status: "Yo'lda" },
    { id: 1041, time: "17:34", name: "Dilfuza", phone: "46-02", items: "Non ×6, somsa ×2", type: "Olib ketish", courier: "", pay: "Naqd", sum: 38000, status: "Tayyorlanmoqda" },
    { id: 1040, time: "17:28", name: "Akmal", phone: "85-73", items: "Hot-dog ×2, sok", type: "Yetkazish", courier: "Sardor A.", pay: "Naqd", sum: 52000, status: "Yo'lda" },
    { id: 1039, time: "17:15", name: "Zarina", phone: "18-36", items: "Somsa ×10", type: "Yetkazish", courier: "Bekzod R.", pay: "Payme", sum: 90000, status: "Yakunlandi" }
  ],

  finance: {
    month: "Noyabr 2026",
    income: { cash: 51200000, online: 77200000 },
    balances: { register: 6240000, bank: 18900000 },
    expenses: [
      { name: "Xom ashyo (un, go'sht, yog')", sum: 48200000 },
      { name: "Ish haqi", sum: 26500000 },
      { name: "Ijara", sum: 8000000 },
      { name: "Kuryerlar haqi", sum: 5900000 },
      { name: "Kommunal xizmatlar", sum: 3450000 },
      { name: "Qadoq va paketlar", sum: 2600000 }
    ],
    journal: [
      { date: "30.11", note: "Kunlik tushum (naqd)", category: "Savdo", account: "Kassa", income: 1980000, expense: 0 },
      { date: "30.11", note: "Kunlik tushum (onlayn)", category: "Savdo", account: "Hisob raqam", income: 2960000, expense: 0 },
      { date: "30.11", note: "Un, 10 qop", category: "Xom ashyo", account: "Kassa", income: 0, expense: 2400000 },
      { date: "29.11", note: "Mol go'shti, 25 kg", category: "Xom ashyo", account: "Kassa", income: 0, expense: 2250000 },
      { date: "28.11", note: "Kuryerlar haqi (haftalik)", category: "Kuryerlar haqi", account: "Kassa", income: 0, expense: 1470000 },
      { date: "27.11", note: "Elektr energiya", category: "Kommunal", account: "Hisob raqam", income: 0, expense: 1150000 },
      { date: "25.11", note: "Qadoq va paketlar", category: "Qadoq", account: "Hisob raqam", income: 0, expense: 640000 },
      { date: "20.11", note: "Ijara (noyabr)", category: "Ijara", account: "Hisob raqam", income: 0, expense: 8000000 }
    ]
  }
};
