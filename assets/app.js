// Tandir — boshqaruv paneli. Har bir sahifa <body data-page="..."> orqali o'z qismini chizadi.
// Ma'lumot backend'dan (/api/data) olinadi. Backend ishlamasa, data.js dagi namuna ma'lumot ko'rsatiladi.
(function () {
  "use strict";
  let D = window.DATA;
  let online = false; // backend ulanganmi

  // ---------- Yordamchi funksiyalar ----------
  const $ = (sel) => document.querySelector(sel);
  const fmt = (n) => Math.round(n || 0).toLocaleString("ru-RU").replace(/\s/g, " ");
  // Foydalanuvchi ma'lumotini HTML ichiga xavfsiz qo'yish
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (part, total) => (total ? (part / total) * 100 : 0);
  const monthParam = () => new URLSearchParams(location.search).get("month");

  const STATUS = {
    "Yangi": ["#E8EEF9", "#2F5DA8"],
    "Tayyorlanmoqda": ["#FBF0DC", "#7A4E0C"],
    "Yo'lda": ["#FCE9E1", "#B23A0B"],
    "Yakunlandi": ["#E3F2EA", "#1F7A4D"],
    "Bo'sh": ["#F0EEE9", "#4A463F"],
    "Stopda": ["#FCE9E1", "#B23A0B"],
    "Mavjud": ["#E3F2EA", "#1F7A4D"],
    "Narx": ["#E8EEF9", "#2F5DA8"],
    "O'chirildi": ["#F0EEE9", "#4A463F"],
    "Qaytarildi": ["#E3F2EA", "#1F7A4D"]
  };
  const PAY_COLOR = { Naqd: "#E09F3E", Click: "#2F5DA8", Payme: "#1E3F78", Karta: "#5B7FC0" };
  const pill = (status) => {
    const [bg, fg] = STATUS[status] || ["#F0EEE9", "#4A463F"];
    return `<span class="pill" style="background:${bg};color:${fg}">${esc(status)}</span>`;
  };

  // Ikonkalar (stroke SVG). Yangi ikonka kerak bo'lsa shu yerga qo'shing.
  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v3h-4a2 2 0 0 0 0 4h4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/>',
    box: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    bread: '<path d="M4 14a8 8 0 0 1 16 0v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 10l1 4M15 10l-1 4M12 9v5"/>'
  };
  const icon = (name, size = 20, color = "currentColor") =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

  function toast(text) {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- Brauzer xatolarini serverga yozish (nosozlikni topish uchun) ----------
  function reportError(msg, where) {
    try {
      fetch("api/client-log", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: String(msg).slice(0, 500), where: String(where || "").slice(0, 300), page: location.pathname, ua: navigator.userAgent }) });
    } catch (e) { /* jim */ }
  }
  window.addEventListener("error", (e) => reportError(e.message, `${e.filename}:${e.lineno}:${e.colno}`));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason && (e.reason.stack || e.reason.message || e.reason), "promise"));

  // ---------- Backend bilan ishlash ----------
  // Sessiya tugagan bo'lsa kirish sahifasiga o'tkazish
  function toLogin() {
    location.replace("login.html?next=" + encodeURIComponent(location.pathname + location.search));
    return new Promise(() => {}); // sahifa almashguncha kutib turadi
  }

  async function load() {
    try {
      const m = monthParam();
      const r = await fetch("api/data" + (m ? `?month=${encodeURIComponent(m)}` : ""), { cache: "no-store" });
      if (r.status === 401) return toLogin();
      if (!r.ok) throw new Error(r.status);
      D = await r.json();
      online = true;
    } catch (e) {
      D = window.DATA;
      online = false;
    }
  }

  async function api(path, method = "GET", body) {
    if (!online) throw new Error("Backend ulanmagan: ./run.sh orqali ishga tushiring");
    const r = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    if (r.status === 401) return toLogin();
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const d = data.detail;
      throw new Error(Array.isArray(d) ? "Maydonlarni to'g'ri to'ldiring" : d || `Xato (${r.status})`);
    }
    return data;
  }

  // Ma'lumotni qayta yuklab, sahifani yangilash
  async function refresh() { await load(); draw(); }

  // Fayl yuklab olish (Excel uchun CSV)
  function download(path) {
    if (!online) { toast("Eksport uchun backend kerak"); return; }
    location.href = path;
  }

  // ---------- Forma oynasi ----------
  // fields: [{ name, label, type: "text"|"number"|"tel"|"date"|"select", options: [[qiymat, nom]], value, required }]
  function openForm({ title, fields, submit = "Saqlash", onSubmit, note = "", danger = false }) {
    const field = (f) => {
      const req = f.required === false ? "" : " required";
      if (f.type === "select") {
        return `<label>${esc(f.label)}<select name="${f.name}"${req}>${f.options.map(([v, l]) =>
          `<option value="${esc(v)}"${String(v) === String(f.value ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      }
      const extra = f.type === "number" ? ' min="1" step="1" inputmode="numeric"' : "";
      return `<label>${esc(f.label)}<input name="${f.name}" type="${f.type || "text"}" value="${esc(f.value ?? "")}"${extra}${req}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""}></label>`;
    };
    const dlg = document.createElement("dialog");
    dlg.className = "modal";
    dlg.innerHTML = `<form><h2>${esc(title)}</h2>${note ? `<p class="muted" style="margin:0;font-size:14px">${note}</p>` : ""}${fields.map(field).join("")}
      <p class="error" role="alert" hidden></p>
      <div class="actions"><button type="button" class="btn" data-close>Bekor qilish</button><button type="submit" class="btn ${danger ? "primary danger-solid" : "primary"}">${esc(submit)}</button></div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
    const form = dlg.querySelector("form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const values = {};
      fields.forEach((f) => {
        const v = form.elements[f.name].value.trim();
        values[f.name] = f.type === "number" ? Number(v) : v;
      });
      const btn = form.querySelector("[type=submit]");
      const err = form.querySelector(".error");
      btn.disabled = true;
      try {
        await onSubmit(values);
        dlg.close();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
    dlg.showModal();
  }

  // Tizimdan chiqish
  document.addEventListener("click", async (e) => {
    if (!e.target.closest('[data-action="logout"]')) return;
    try { await fetch("api/auth/logout", { method: "POST" }); } finally { location.replace("login.html"); }
  });

  // Hali ishlamaydigan tugmalar uchun
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-soon]");
    if (b) { e.preventDefault(); toast("Bu funksiya keyingi bosqichda qo'shiladi"); }
  });

  // Hisob-kitoblar
  const courierDebt = (c) => (c.debt ?? c.cash - c.given);
  const totalCourierDebt = () => D.couriers.reduce((a, c) => a + courierDebt(c), 0);

  // ---------- Chap menyu ----------
  function renderSidebar(page) {
    const newOrders = D.today.statusCounts["Yangi"];
    const links = [
      ["index.html", "dashboard", "Bosh panel", "grid"],
      ["buyurtmalar.html", "orders", "Buyurtmalar", "receipt", newOrders],
      ["kuryerlar.html", "couriers", "Kuryerlar", "truck"],
      ["moliya.html", "finance", "Moliya", "wallet"]
    ].filter(([, key]) => key !== "finance" || D.finance); // kassirga Moliya ko'rinmaydi
    $("#sidebar").innerHTML = `
      <div class="logo"><div class="logo-mark">${icon("bread", 22, "#fff")}</div>
        <div><b>${esc(D.business.name)}</b><small>${esc(D.business.tagline)}</small></div></div>
      ${links.map(([href, key, label, ic, badge]) => `
        <a class="nav${key === page ? " active" : ""}" href="${href}"${key === page ? ' aria-current="page"' : ""}>${icon(ic)}${label}${badge ? `<span class="pill badge">${badge}</span>` : ""}</a>`).join("")}
      <div class="divider"></div>
      <a class="nav${page === "stop" ? " active" : ""}" href="stop.html"${page === "stop" ? ' aria-current="page"' : ""}>${icon("box")}Menyu va stop${D.stopCount ? `<span class="pill badge" style="background:var(--bad);color:#fff" title="Stopdagi mahsulotlar">${D.stopCount}</span>` : ""}</a>
      <a class="nav" href="#" data-soon>${icon("gear")}Sozlamalar</a>
      <div class="user"><div class="avatar">${esc(D.user.initials)}</div>
        <div><b style="font-size:14px">${esc(D.user.name)}</b><small>${esc(D.user.role)} · ${esc(D.business.branch)}</small></div>
        ${online ? `<button type="button" class="icon-btn logout" data-action="logout" aria-label="Chiqish" title="Chiqish">${icon("logout", 18)}</button>` : ""}</div>`;
    const foot = $(".foot");
    if (foot) foot.textContent = online
      ? "Ma'lumotlar bazadan olinmoqda. Hozirgi buyurtmalar namuna uchun yaratilgan."
      : "Backend ulanmagan: namuna ma'lumotlar ko'rsatilmoqda (o'zgarishlar saqlanmaydi).";
  }

  // ---------- Solishtirish yordamchilari ----------
  const pctText = (p) => (p == null ? "—" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toFixed(1).replace(".", ",")}%`);
  const chgClass = (p) => (p == null || Math.abs(p) < 1 ? "" : p > 0 ? "chg-up" : "chg-down");
  const change = (now, before) => (before ? ((now - before) / before) * 100 : null);
  function trendBadge(trend, p) {
    const map = {
      up: `▲ Oshdi ${pctText(p)}`,
      down: `▼ Kamaydi ${pctText(p)}`,
      same: "● O'zgarmadi",
      none: "Solishtirish uchun ma'lumot yo'q"
    };
    return `<span class="trend ${trend}">${esc(map[trend] || "")}</span>`;
  }

  // Bugun va o'tgan haftaning shu kuni (hozirgi vaqtgacha)
  function drawCompare(C) {
    const card = $("#compareCard");
    if (!card) return;
    card.hidden = !C;
    if (!C) return;
    const T = C.today, L = C.lastWeek.sameTime, Y = C.yesterday.sameTime, F = C.lastWeek.fullDay;
    const lwName = C.lastWeek.label.replace("O'tgan ", "");
    $("#compareTitle").textContent = "O'tgan hafta bilan solishtirish";
    $("#compareSub").textContent = `Bugun va ${C.lastWeek.label.toLowerCase()} (${C.lastWeek.date}) · ikkalasi ham soat ${C.asOf} gacha`;
    $("#lwHead").textContent = `${C.lastWeek.label} (${C.lastWeek.date})`;
    const p = C.lastWeek.changePct;
    $("#trendBadge").innerHTML = trendBadge(p == null ? "none" : Math.abs(p) < 1 ? "same" : p > 0 ? "up" : "down", p);

    const rows = [
      ["Tushum", "revenue", true],
      ["Buyurtmalar soni", "orders", false],
      ["O'rtacha chek", "avgCheck", true],
      ["Naqd", "cash", true],
      ["Onlayn", "online", true],
      ["Yetkazish", "delivery", false],
      ["Olib ketish", "pickup", false]
    ];
    $("#compareRows").innerHTML = rows.map(([label, k, money], i) => {
      const d = T[k] - L[k];
      const pc = change(T[k], L[k]);
      const py = change(T[k], Y[k]);
      const val = (v) => (money ? fmt(v) : v);
      return `<tr><td class="${i === 0 ? "strong" : ""}">${label}</td>
        <td class="num right strong">${val(T[k])}</td>
        <td class="num right muted">${val(L[k])}</td>
        <td class="num right ${chgClass(pc)}">${d > 0 ? "+" : d < 0 ? "−" : ""}${money ? fmt(Math.abs(d)) : Math.abs(d)}</td>
        <td class="num right strong ${chgClass(pc)}">${pctText(pc)}</td>
        <td class="num right ${chgClass(py)}">${pctText(py)}</td></tr>`;
    }).join("");

    // Qisqa tahlil
    const parts = [];
    if (p == null) {
      parts.push(`${C.lastWeek.label} soat ${C.asOf} gacha savdo bo'lmagan, solishtirib bo'lmaydi.`);
    } else {
      const diff = T.revenue - L.revenue;
      const verb = Math.abs(p) < 1 ? "deyarli o'zgarmadi" : p > 0 ? `${pctText(p)} <b class="chg-up">oshdi</b>` : `${pctText(p)} <b class="chg-down">kamaydi</b>`;
      parts.push(`Soat ${esc(C.asOf)} gacha tushum ${esc(C.lastWeek.label.toLowerCase())}ga nisbatan ${verb}${Math.abs(p) < 1 ? "" : ` (${diff > 0 ? "+" : "−"}${fmt(Math.abs(diff))} so'm)`}.`);
      const po = change(T.orders, L.orders), pa = change(T.avgCheck, L.avgCheck);
      if (po != null && pa != null && Math.abs(p) >= 1) {
        const byOrders = Math.abs(po) >= Math.abs(pa);
        parts.push(byOrders
          ? `Asosiy sabab: buyurtmalar soni ${Math.abs(T.orders - L.orders)} taga ${T.orders >= L.orders ? "ko'p" : "kam"} (${pctText(po)}), o'rtacha chek ${pctText(pa)}.`
          : `Asosiy sabab: o'rtacha chek ${pctText(pa)} (${fmt(T.avgCheck)} vs ${fmt(L.avgCheck)} so'm), buyurtmalar soni ${pctText(po)}.`);
      }
      if (F.revenue > L.revenue && L.revenue) {
        const forecast = T.revenue * (F.revenue / L.revenue);
        parts.push(`${esc(lwName[0].toUpperCase() + lwName.slice(1))} kuni bo'yi ${fmt(F.revenue)} so'm bo'lgan; shu sur'atda bugun taxminan <b>${fmt(Math.round(forecast / 1000) * 1000)} so'm</b> bo'ladi.`);
      }
    }
    if (C.yesterday.changePct != null) parts.push(`Kechaga nisbatan (shu vaqtgacha): <span class="${chgClass(C.yesterday.changePct)}">${pctText(C.yesterday.changePct)}</span>.`);
    $("#compareSummary").innerHTML = parts.join(" ");
  }

  // ---------- Prognoz grafigi: kun bo'yi yig'ilib boruvchi tushum ----------
  const FC = { today: "#C2410C", lw: "#6B665E", grid: "#E7E4DE", surface: "#FFFFFF" };
  const mlnShort = (k) => (k >= 1000 ? `${(k / 1000).toFixed(1).replace(".", ",").replace(",0", "")} mln` : `${Math.round(k)} ming`);
  const hh = (x) => `${String(Math.floor(x)).padStart(2, "0")}:${String(Math.round((x % 1) * 60)).padStart(2, "0")}`;

  function forecastSeries(t) {
    const C = t.compare, lw = t.hourlyLastWeek || [];
    if (!C || !lw.length || !t.hourly.length) return null;
    const hours = t.hourly.map(([h]) => h);
    const [nh, nm] = C.asOf.split(":").map(Number);
    const now = nh + nm / 60;
    const start = hours[0], end = hours[hours.length - 1] + 1;
    // Bugun (ming so'mda): soat oxirlaridagi yig'indi, oxirgi nuqta — hozir
    const today = [[start, 0]];
    let cum = 0;
    t.hourly.forEach(([h, c, o]) => {
      cum += c + o;
      if (h + 1 <= now) today.push([h + 1, cum]);
    });
    const todayNow = C.today.revenue / 1000;
    if (now > start) today.push([Math.min(now, end), todayNow]);
    // O'tgan hafta: butun kun
    const lwPts = [[start, 0]];
    let lc = 0;
    lw.forEach((v, i) => { lc += v; lwPts.push([hours[i] + 1, lc]); });
    // Prognoz: bugungi tushum × (o'tgan haftaning shu soatgacha yig'indisi / hozirgi vaqtgacha yig'indisi)
    const lwNow = C.lastWeek.sameTime.revenue / 1000;
    const fc = [];
    if (lwNow > 0 && now < end) {
      fc.push([now, todayNow]);
      lwPts.forEach(([x, y]) => { if (x > now) fc.push([x, (todayNow * y) / lwNow]); });
    }
    return { start, end, now, today, lw: lwPts, fc, lwLabel: `${C.lastWeek.label} (${C.lastWeek.date})` };
  }

  function drawForecast(t) {
    const box = $("#forecastBox"), el = $("#forecastChart");
    if (!box) return;
    const S = forecastSeries(t);
    box.hidden = !S;
    if (!S) return;


    const W = Math.max(300, el.clientWidth || 800), H = 260;
    const narrow = W < 560; // tor ekranda o'ngdagi yozuvlar o'rniga qiymatlar legendada
    const m = { l: 52, r: narrow ? 16 : 112, t: 14, b: 28 };
    const endVal = (pts) => (pts.length ? fmt(Math.round(pts[pts.length - 1][1]) * 1000) : "");
    $("#forecastLegend").innerHTML = [
      [FC.today, "", "Bugun", S.today], [FC.today, "5 4", "Prognoz", S.fc], [FC.lw, "2 4", S.lwLabel, S.lw]
    ].filter(([, , , pts]) => pts.length).map(([c, d, l, pts]) => `<span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="${c}" stroke-width="2" stroke-dasharray="${d}" stroke-linecap="round"/></svg>${esc(l)}${narrow ? ` <b class="num" style="color:var(--ink)">${endVal(pts)}</b>` : ""}</span>`).join("");
    const all = [...S.today, ...S.lw, ...S.fc].map(([, y]) => y);
    const yMax = Math.max(1, ...all) * 1.08;
    const x = (v) => m.l + ((v - S.start) / (S.end - S.start)) * (W - m.l - m.r);
    const y = (v) => H - m.b - (v / yMax) * (H - m.t - m.b);
    const path = (pts) => pts.map(([a, b], i) => `${i ? "L" : "M"}${x(a).toFixed(1)},${y(b).toFixed(1)}`).join("");

    // Y o'qi: 4 ta "yumaloq" chiziq
    const step = [100, 250, 500, 1000, 2000, 2500, 5000, 10000].find((s) => yMax / s <= 5) || 20000;
    let grid = "";
    for (let v = 0; v <= yMax; v += step) {
      grid += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${FC.grid}" stroke-width="1"/>
        <text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v ? mlnShort(v) : "0"}</text>`;
    }
    const every = W < 640 ? 3 : W < 900 ? 2 : 1;
    let xt = "";
    for (let h = S.start; h <= S.end; h++) {
      if ((h - S.start) % every === 0 || h === S.end) xt += `<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${h}:00</text>`;
    }

    // O'ng tomondagi yozuvlar (bir-birini bosmasligi uchun suriladi)
    const lwEnd = S.lw[S.lw.length - 1], fcEnd = S.fc[S.fc.length - 1], tdEnd = S.today[S.today.length - 1];
    const labels = [];
    if (fcEnd) labels.push({ yv: fcEnd[1], txt: "Prognoz", val: fcEnd[1] });
    labels.push({ yv: lwEnd[1], txt: S.lwLabel.replace(/ \(.*/, ""), val: lwEnd[1] });
    labels.sort((a, b) => y(a.yv) - y(b.yv));
    let lastY = -Infinity;
    const endLabels = narrow ? "" : labels.map((L) => {
      let ly = Math.max(y(L.yv), lastY + 32);
      lastY = ly;
      return `<text x="${W - m.r + 10}" y="${ly - 3}">${esc(L.txt)}</text><text class="val" x="${W - m.r + 10}" y="${ly + 12}">${fmt(Math.round(L.val) * 1000)}</text>`;
    }).join("");

    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Bugungi tushum ${fmt(tdEnd[1] * 1000)} so'm; kun oxiriga prognoz ${fcEnd ? fmt(fcEnd[1] * 1000) : "—"} so'm; ${esc(S.lwLabel)} kun bo'yi ${fmt(lwEnd[1] * 1000)} so'm">
      ${grid}${xt}
      <line x1="${x(S.now)}" x2="${x(S.now)}" y1="${m.t}" y2="${H - m.b}" stroke="${FC.lw}" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="${x(S.now)}" y="${m.t - 2}" text-anchor="middle">Hozir ${hh(S.now)}</text>
      <path d="${path(S.lw)}" fill="none" stroke="${FC.lw}" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round" stroke-linejoin="round"/>
      ${S.fc.length ? `<path d="${path(S.fc)}" fill="none" stroke="${FC.today}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>` : ""}
      <path d="${path(S.today)}" fill="none" stroke="${FC.today}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${x(tdEnd[0])}" cy="${y(tdEnd[1])}" r="5" fill="${FC.today}" stroke="${FC.surface}" stroke-width="2"/>
      <text class="val" x="${x(tdEnd[0]) - 8}" y="${y(tdEnd[1]) - 10}" text-anchor="end">${fmt(tdEnd[1] * 1000)}</text>
      ${fcEnd ? `<circle cx="${x(fcEnd[0])}" cy="${y(fcEnd[1])}" r="4" fill="${FC.surface}" stroke="${FC.today}" stroke-width="2"/>` : ""}
      ${endLabels}
      <g class="fc-hover" style="display:none"><line y1="${m.t}" y2="${H - m.b}" stroke="${FC.ink || "#1D1B18"}" stroke-width="1" opacity=".35"/></g>
      <rect class="fc-hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>
    </svg><div class="fc-tip" hidden></div>`;

    // Hover: eng yaqin soat chegarasi bo'yicha qiymatlar
    const svg = el.querySelector("svg"), hover = el.querySelector(".fc-hover"), tip = el.querySelector(".fc-tip");
    const at = (pts, h) => (pts.find(([a]) => Math.abs(a - h) < 1e-6) || [])[1];
    const show = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const h = Math.min(S.end, Math.max(S.start + 1, Math.round(S.start + ((px - m.l) / (W - m.l - m.r)) * (S.end - S.start))));
      hover.style.display = "";
      hover.firstElementChild.setAttribute("x1", x(h)); hover.firstElementChild.setAttribute("x2", x(h));
      const td = h <= S.now ? at(S.today, h) : null, fc = h > S.now ? at(S.fc, h) : null, lv = at(S.lw, h);
      const row = (c, d, l, v) => v == null ? "" : `<div><span style="display:inline-flex;align-items:center;gap:6px"><svg width="16" height="6" aria-hidden="true"><line x1="1" y1="3" x2="15" y2="3" stroke="${c}" stroke-width="2" stroke-dasharray="${d}"/></svg>${esc(l)}</span><span class="num">${fmt(v * 1000)}</span></div>`;
      tip.innerHTML = `<b>${h}:00 gacha</b>${row(FC.today, "", "Bugun", td)}${row(FC.today, "5 4", "Prognoz", fc == null ? null : Math.round(fc))}${row(FC.lw, "2 4", S.lwLabel, lv)}`;
      tip.hidden = false;
      const left = (x(h) / W) * r.width;
      tip.style.left = `${Math.min(r.width - tip.offsetWidth, Math.max(0, left + 12 + tip.offsetWidth > r.width ? left - tip.offsetWidth - 12 : left + 12))}px`;
    };
    const hide = () => { hover.style.display = "none"; tip.hidden = true; };
    svg.querySelector(".fc-hit").addEventListener("mousemove", show);
    svg.querySelector(".fc-hit").addEventListener("mouseleave", hide);
  }

  // ---------- Soatlik grafik ustidagi trend va prognoz chizig'i ----------
  let hourlyLineArgs = [null, 1];

  // Har soat uchun qiymat (ming so'm): o'tgan soatlar — haqiqiy, qolganlari — prognoz
  function hourlyTrend(t) {
    const C = t.compare, lw = t.hourlyLastWeek || [];
    if (!C || !t.hourly.length) return null;
    const [nh, nm] = C.asOf.split(":").map(Number);
    const now = nh + nm / 60;
    const lwNow = C.lastWeek.sameTime.revenue;
    const ratio = lwNow > 0 ? C.today.revenue / lwNow : null; // bugun o'tgan haftaga nisbatan qanday sur'atda
    const pts = [];
    for (let i = 0; i < t.hourly.length; i++) {
      const [h, c, o] = t.hourly[i];
      const actual = c + o;
      if (h + 1 <= now) { pts.push({ h, v: actual, done: true }); continue; }
      if (ratio == null || lw[i] == null) break; // prognoz uchun ma'lumot yo'q
      const left = h <= now ? 1 - (now - h) : 1; // joriy soatning qolgan qismi
      pts.push({ h, v: actual + lw[i] * ratio * left, done: false });
    }
    return pts.length > 1 ? pts : null;
  }

  // Monoton kubik spline (Fritsch–Carlson): silliq, lekin nuqtalardan "oshib ketmaydi"
  function splineSegments(P) {
    const n = P.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
    for (let i = 0; i < n; i++) {
      if (i === 0) m.push(d[0]);
      else if (i === n - 1) m.push(d[n - 2]);
      else m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
    }
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    return P.slice(0, -1).map((p, i) => {
      const q = P[i + 1], dx = (q[0] - p[0]) / 3;
      return `C${(p[0] + dx).toFixed(1)},${(p[1] + m[i] * dx).toFixed(1)} ${(q[0] - dx).toFixed(1)},${(q[1] - m[i + 1] * dx).toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`;
    });
  }

  function drawHourlyLine(pts, max) {
    const box = $("#bars");
    if (!box) return;
    box.querySelector(".trend-line")?.remove();
    const bars = box.querySelectorAll(".bar");
    if (!pts || bars.length < pts.length) return;
    const W = box.clientWidth, H = box.clientHeight;
    const P = pts.map((p, i) => [bars[i].offsetLeft + bars[i].offsetWidth / 2, H - (p.v / max) * H]);
    const segs = splineSegments(P);
    let solid = "", dashed = "";
    segs.forEach((c, i) => {
      if (pts[i + 1].done) solid += (solid ? "" : `M${P[i][0].toFixed(1)},${P[i][1].toFixed(1)}`) + c;
      else dashed += (dashed ? "" : `M${P[i][0].toFixed(1)},${P[i][1].toFixed(1)}`) + c;
    });
    const ink = "#1D1B18";
    box.insertAdjacentHTML("beforeend", `<svg class="trend-line" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${solid ? `<path d="${solid}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/><path d="${solid}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      ${dashed ? `<path d="${dashed}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/><path d="${dashed}" fill="none" stroke="${ink}" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round"/>` : ""}
      ${P.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${pts[i].done ? ink : "#fff"}" stroke="${pts[i].done ? "#fff" : ink}" stroke-width="2"/>`).join("")}
    </svg>`);
  }

  // ---------- Soatma-soat solishtirish jadvali ----------
  function drawHours(C) {
    const card = $("#hoursCard");
    if (!card) return;
    card.hidden = !(C && C.hours && C.hours.length);
    if (card.hidden) return;
    const lwLabel = `${C.lastWeek.label} (${C.lastWeek.date})`;
    const lwSame = C.lastWeek.sameTime.revenue;
    const ratio = lwSame > 0 ? C.today.revenue / lwSame : null;
    $("#hoursLwHead").textContent = lwLabel;
    $("#hoursSub").textContent = `Har bir soat: bugun va ${C.lastWeek.label.toLowerCase()}. Joriy soat ikkala kunda ham ${C.asOf} gacha olinadi.`;

    const real = C.hours.filter((r) => r.state !== "future");
    const maxDiff = Math.max(1, ...real.map((r) => Math.abs(r.today.revenue - r.lastWeek.revenue)));
    const signed = (d) => `${d > 0 ? "+" : d < 0 ? "−" : ""}${fmt(Math.abs(d))}`;

    $("#hoursRows").innerHTML = C.hours.map((r) => {
      const label = `${String(r.h).padStart(2, "0")}:00–${String(r.h + 1).padStart(2, "0")}:00`;
      if (r.state === "future") {
        const fc = ratio == null ? null : Math.round((r.lastWeekFull.revenue * ratio) / 1000) * 1000;
        return `<tr class="is-future"><td class="num">${label}</td><td class="num right">—</td><td class="num right">—</td>
          <td class="num right">${fmt(r.lastWeekFull.revenue)} <span style="font-size:12px">(${r.lastWeekFull.orders} ta)</span></td>
          <td class="center">${fc == null ? "—" : `Prognoz: <b class="num" style="color:var(--ink)">${fmt(fc)}</b>`}</td><td class="right">—</td><td class="right">—</td></tr>`;
      }
      const d = r.today.revenue - r.lastWeek.revenue;
      const w = ((Math.abs(d) / maxDiff) * 50).toFixed(1);
      const bar = d ? `<span class="hb-bar ${d > 0 ? "up" : "down"}" style="width:${w}%"></span>` : "";
      return `<tr class="${r.state === "now" ? "is-now" : ""}">
        <td class="num strong">${label}${r.state === "now" ? `<span class="now-tag">hozir · ${esc(C.asOf)} gacha</span>` : ""}</td>
        <td class="num right strong">${fmt(r.today.revenue)}</td>
        <td class="num right">${r.today.orders} <span class="muted" style="font-size:12px">/ ${r.lastWeek.orders}</span></td>
        <td class="num right muted">${fmt(r.lastWeek.revenue)}</td>
        <td><div class="hb" title="Farq: ${signed(d)} so'm"><span class="hb-track">${bar}</span><span class="num hb-val ${chgClass(r.changePct ?? (d ? Math.sign(d) * 100 : 0))}">${signed(d)}</span></div></td>
        <td class="num right strong ${chgClass(r.changePct)}">${r.changePct == null ? (r.today.revenue ? "yangi" : "—") : pctText(r.changePct)}</td>
        <td class="num right ${chgClass(r.yesterdayPct)}">${r.yesterdayPct == null ? "—" : pctText(r.yesterdayPct)}</td></tr>`;
    }).join("");

    const tT = real.reduce((a, r) => a + r.today.revenue, 0), tL = real.reduce((a, r) => a + r.lastWeek.revenue, 0);
    const oT = real.reduce((a, r) => a + r.today.orders, 0), oL = real.reduce((a, r) => a + r.lastWeek.orders, 0);
    const pT = change(tT, tL);
    $("#hoursFoot").innerHTML = `<tr><td>Jami (${esc(C.asOf)} gacha)</td><td class="num right">${fmt(tT)}</td><td class="num right">${oT} <span class="muted" style="font-size:12px">/ ${oL}</span></td>
      <td class="num right">${fmt(tL)}</td><td class="center num ${chgClass(pT)}">${signed(tT - tL)}</td><td class="num right ${chgClass(pT)}">${pctText(pT)}</td><td class="num right ${chgClass(C.yesterday.changePct)}">${pctText(C.yesterday.changePct)}</td></tr>`;

    // Xulosa: so'mdagi farq bo'yicha (kichik bazadagi katta foizlar chalg'itmasligi uchun)
    const withDiff = real.map((r) => ({ r, d: r.today.revenue - r.lastWeek.revenue }));
    const best = withDiff.reduce((a, x) => (x.d > (a?.d ?? 0) ? x : a), null);
    const worst = withDiff.reduce((a, x) => (x.d < (a?.d ?? 0) ? x : a), null);
    const up = withDiff.filter((x) => x.d > 0).length, down = withDiff.filter((x) => x.d < 0).length;
    const hl = (x) => `${String(x.r.h).padStart(2, "0")}:00`;
    const parts = [`${real.length} soatdan <b class="chg-up">${up} tasida o'sish</b>, <b class="chg-down">${down} tasida pasayish</b>.`];
    if (best) parts.push(`Eng katta o'sish: <b>${hl(best)}</b> (${signed(best.d)} so'm).`);
    if (worst) parts.push(`Eng katta pasayish: <b>${hl(worst)}</b> (${signed(worst.d)} so'm).`);
    const fut = C.hours.filter((r) => r.state === "future");
    if (fut.length && ratio != null) {
      const rest = fut.reduce((a, r) => a + r.lastWeekFull.revenue, 0) * ratio;
      parts.push(`Qolgan ${fut.length} soatda yana taxminan <b>${fmt(Math.round(rest / 1000) * 1000)} so'm</b> kutilmoqda.`);
    }
    $("#hoursSummary").innerHTML = parts.join(" ");
  }

  // ---------- Chiziqli grafik: bugun va bir hafta oldin (0–23 soat) ----------
  const LC = { today: "#2F5DA8", week: "#E09F3E", grid: "#EEEBE6", surface: "#FFFFFF" };
  const lcHidden = {}; // grafik id -> yashirilgan seriyalar
  const eyeIcon = (on) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${on ? "" : '<path d="M4 4l16 16"/>'}</svg>`;
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= raw) || 10 * p;
  }

  // series: [{ key, label, color, values: [24], until: soat yoki null, area }]
  function lineChart(id, { series, now, unit, height = 240 }) {
    const el = document.getElementById(id), legend = document.getElementById(id.replace("Chart", "Legend"));
    if (!el) return;
    const hidden = (lcHidden[id] ||= new Set());
    const valFmt = (v) => (unit === "ta" ? `${Math.round(v)} ta` : `${fmt(v)} so'm`);

    legend.innerHTML = series.map((s) => `<button type="button" data-lc="${id}" data-key="${s.key}" aria-pressed="${!hidden.has(s.key)}">
      <span class="lg-dot" style="background:${s.color}"></span>${esc(s.label)}${eyeIcon(!hidden.has(s.key))}</button>`).join("");

    const W = Math.max(300, el.clientWidth || 700), H = height;
    const m = { l: unit === "ta" ? 34 : 74, r: 12, t: 26, b: 26 };
    const shown = series.filter((s) => !hidden.has(s.key));
    const pts = (s) => s.values.map((v, h) => [h, v]).filter(([h]) => s.until == null || h <= s.until);
    const maxV = Math.max(1, ...shown.flatMap((s) => pts(s).map(([, v]) => v)));
    const step = unit === "ta" ? Math.max(1, niceStep(maxV / 5)) : niceStep(maxV / 5);
    const top = Math.ceil(maxV / step) * step;
    const x = (h) => m.l + (h / 23) * (W - m.l - m.r);
    const y = (v) => H - m.b - (v / top) * (H - m.t - m.b);

    let grid = "";
    for (let v = 0; v <= top + 1e-9; v += step) {
      grid += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${LC.grid}"/>
        <text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${unit === "ta" ? v : fmt(v)}</text>`;
    }
    const every = W < 520 ? 3 : W < 760 ? 2 : 1;
    for (let h = 0; h <= 23; h++) {
      grid += `<line x1="${x(h)}" x2="${x(h)}" y1="${m.t}" y2="${H - m.b}" stroke="${LC.grid}"/>`;
      if (h % every === 0) grid += `<text x="${x(h)}" y="${H - 8}" text-anchor="middle">${h}</text>`;
    }

    const drawn = shown.map((s) => {
      const P = pts(s).map(([h, v]) => [x(h), y(v)]);
      if (P.length < 2) return "";
      const d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}` + splineSegments(P).join("");
      const area = s.area ? `<path d="${d}L${P[P.length - 1][0].toFixed(1)},${y(0)}L${P[0][0].toFixed(1)},${y(0)}Z" fill="${s.color}" opacity=".12"/>` : "";
      const dots = P.filter((_, i) => pts(s)[i][1] > 0).map(([px, py]) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="${s.color}" stroke="${LC.surface}" stroke-width="1.5"/>`).join("");
      return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
    }).join("");

    const nowX = x(Math.min(23, now)), nowTxt = hh(now);
    const nowMark = `<line x1="${nowX}" x2="${nowX}" y1="${m.t}" y2="${H - m.b}" stroke="${LC.today}" stroke-width="2"/>
      <rect x="${nowX - 24}" y="${m.t - 22}" width="48" height="20" rx="10" fill="${LC.today}"/>
      <text x="${nowX}" y="${m.t - 8}" text-anchor="middle" style="fill:#fff;font-weight:600">${nowTxt}</text>`;

    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(series.map((s) => s.label).join(" va "))} soatlar bo'yicha">
      ${grid}${drawn}${nowMark}
      <line class="lc-cross" y1="${m.t}" y2="${H - m.b}" stroke="#1D1B18" stroke-opacity=".3" style="display:none"/>
      <rect class="lc-hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>
    </svg><div class="lc-tip" hidden></div>`;

    const svg = el.querySelector("svg"), cross = el.querySelector(".lc-cross"), tip = el.querySelector(".lc-tip");
    const hit = el.querySelector(".lc-hit");
    hit.addEventListener("mousemove", (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const h = Math.max(0, Math.min(23, Math.round(((px - m.l) / (W - m.l - m.r)) * 23)));
      cross.style.display = ""; cross.setAttribute("x1", x(h)); cross.setAttribute("x2", x(h));
      const rows = shown.filter((s) => s.until == null || h <= s.until)
        .map((s) => `<div><span class="lg-dot" style="background:${s.color}"></span>${esc(s.label)}<span class="num">${valFmt(s.values[h])}</span></div>`).join("");
      const a = series[0].values[h], b = series[1]?.values[h];
      const p = series[0].until != null && h > series[0].until ? null : change(a, b);
      tip.innerHTML = `<b>${String(h).padStart(2, "0")}:00–${String(h + 1).padStart(2, "0")}:00${h === Math.floor(now) ? " (hozir)" : ""}</b>${rows || "<div>Ma'lumot yo'q</div>"}${p != null && shown.length > 1 ? `<div style="margin-top:4px">Farq<span class="num ${chgClass(p)}">${pctText(p)}</span></div>` : ""}`;
      tip.hidden = false;
      const left = (x(h) / W) * r.width;
      tip.style.top = "30px";
      tip.style.left = `${left + 14 + tip.offsetWidth > r.width ? left - tip.offsetWidth - 14 : left + 14}px`;
    });
    hit.addEventListener("mouseleave", () => { cross.style.display = "none"; tip.hidden = true; });
  }

  // Legenda: seriyani yashirish / ko'rsatish
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lc]");
    if (!b) return;
    const set = (lcHidden[b.dataset.lc] ||= new Set());
    set.has(b.dataset.key) ? set.delete(b.dataset.key) : set.add(b.dataset.key);
    drawDayCharts(D.today);
  });

  function drawDayCharts(t) {
    const C = t.compare, card = $("#dayCard"), row = $("#channelRow");
    if (!card) return;
    const ok = !!(C && C.day24);
    card.hidden = row.hidden = !ok;
    if (!ok) return;
    const { today, weekAgo, now } = C.day24;
    const until = Math.floor(now);
    const wdLabel = "Bir hafta oldin";
    const pick = (arr, f) => arr.map(f);
    const sum = (arr, f) => arr.reduce((a, c) => a + f(c), 0);
    const lwSame = C.lastWeek.sameTime, tdSame = C.today;
    const ratio = lwSame.revenue > 0 ? tdSame.revenue / lwSame.revenue : null;
    const forecast = ratio == null ? null : Math.round((C.lastWeek.fullDay.revenue * ratio) / 1000) * 1000;
    const p = C.lastWeek.changePct;
    const stat = (label, value, extra = "") => `<div class="st"><span>${label}</span><b class="num">${value}</b>${extra}</div>`;

    $("#dayStats").innerHTML =
      stat("Bugungi tushum", `${fmt(tdSame.revenue)}`, p == null ? "" : `<small class="${chgClass(p)}">${pctText(p)} · ${esc(C.lastWeek.label.toLowerCase())}ga nisbatan</small>`) +
      stat(`${esc(C.lastWeek.label)} shu vaqtgacha`, fmt(lwSame.revenue)) +
      stat("Kun oxiriga prognoz", forecast == null ? "—" : fmt(forecast)) +
      stat("O'rtacha chek", fmt(tdSame.avgCheck), `<small class="${chgClass(change(tdSame.avgCheck, lwSame.avgCheck))}">${pctText(change(tdSame.avgCheck, lwSame.avgCheck))}</small>`) +
      stat("Buyurtmalar", `${tdSame.orders} <small class="muted">/ ${lwSame.orders}</small>`);

    lineChart("dayChart", { now, unit: "som", height: 260, series: [
      { key: "t", label: "Tushum bugun", color: LC.today, values: pick(today, (c) => c.revenue), until },
      { key: "w", label: `Tushum ${wdLabel.toLowerCase()}`, color: LC.week, values: pick(weekAgo, (c) => c.revenue), area: true }
    ] });

    const pk = (arr) => ({ rev: sum(arr, (c) => c.pickup.revenue), n: sum(arr, (c) => c.pickup.orders) });
    const dl = (arr) => ({ rev: sum(arr, (c) => c.delivery.revenue), n: sum(arr, (c) => c.delivery.orders) });
    const P = pk(today), PW = pk(weekAgo), Dv = dl(today), DW = dl(weekAgo);
    const onRoad = D.couriers.filter((c) => c.status === "Yo'lda").length;
    $("#pickupStats").innerHTML =
      stat("Tushum", fmt(P.rev)) + stat("Buyurtmalar", `${P.n} ta`) +
      stat("O'rtacha chek", fmt(P.n ? P.rev / P.n : 0)) + stat("Bir hafta oldin kun bo'yi", fmt(PW.rev));
    $("#deliveryStats").innerHTML =
      stat("Buyurtmalar", `${Dv.n} ta`) + stat("Tushum", fmt(Dv.rev)) +
      stat("O'rtacha chek", fmt(Dv.n ? Dv.rev / Dv.n : 0)) + stat("Hozir yo'lda", `${onRoad} kuryer`);

    lineChart("pickupChart", { now, unit: "som", height: 220, series: [
      { key: "t", label: "Tushum bugun", color: LC.today, values: pick(today, (c) => c.pickup.revenue), until },
      { key: "w", label: `Tushum ${wdLabel.toLowerCase()}`, color: LC.week, values: pick(weekAgo, (c) => c.pickup.revenue), area: true }
    ] });
    lineChart("deliveryChart", { now, unit: "ta", height: 220, series: [
      { key: "t", label: "Buyurtmalar bugun", color: LC.today, values: pick(today, (c) => c.delivery.orders), until },
      { key: "w", label: `Buyurtmalar ${wdLabel.toLowerCase()}`, color: LC.week, values: pick(weekAgo, (c) => c.delivery.orders), area: true }
    ] });
  }

  // ---------- Bosh panel ----------
  function setupDashboard() {
    return function draw() {
      const t = D.today;
      const debt = totalCourierDebt();
      $("#date").textContent = `${t.date} · ${t.asOf} holatiga`;
      $("#kpis").innerHTML = `
        <div class="card"><div class="kpi-label">Bugungi tushum</div><div class="kpi-value num">${fmt(t.revenue)} <small>so'm</small></div>${t.trend
          ? `<div class="kpi-note" style="margin-top:6px">${trendBadge(t.trend, t.compare?.lastWeek?.changePct)}</div><div class="kpi-note" style="margin-top:6px">${esc((t.compare?.lastWeek?.label || "").toLowerCase())}ning shu vaqtiga nisbatan</div>`
          : `<div class="kpi-note up">${esc(t.revenueChange)}</div>`}</div>
        <div class="card"><div class="kpi-label"><span class="dot" style="background:var(--cash)"></span>Naqd pul</div><div class="kpi-value num">${fmt(t.cash)}</div><div class="kpi-note">Kuryerlarda <span class="num">${fmt(debt)}</span> so'm</div></div>
        <div class="card"><div class="kpi-label"><span class="dot" style="background:var(--online)"></span>Onlayn to'lov</div><div class="kpi-value num">${fmt(t.online)}</div><div class="kpi-note">Click, Payme va karta</div></div>
        <div class="card"><div class="kpi-label">Buyurtmalar</div><div class="kpi-value num">${t.orders}</div><div class="kpi-note">Yetkazish ${t.delivery} · olib ketish ${t.pickup} · o'rtacha chek <span class="num">${fmt(t.orders ? t.revenue / t.orders : 0)}</span></div></div>`;

      const lw = t.hourlyLastWeek || [];
      $("#lwLegend").hidden = !lw.length;
      const trendPts = hourlyTrend(t);
      $("#trendLegend").hidden = !trendPts;
      $("#fcLegend").hidden = !trendPts || !trendPts.some((p) => !p.done);
      const max = Math.max(1, ...t.hourly.map(([, c, o]) => c + o), ...lw, ...(trendPts || []).map((p) => p.v)) * 1.03;
      $("#bars").innerHTML = t.hourly.length ? t.hourly.map(([h, c, o], i) => `
        <div class="bar" title="${h}:00 — naqd ${fmt(c * 1000)}, onlayn ${fmt(o * 1000)}${lw.length ? `; o'tgan hafta ${fmt(lw[i] * 1000)}` : ""}${trendPts && !trendPts[i].done ? `; prognoz ${fmt(Math.round(trendPts[i].v) * 1000)}` : ""}">
          <div class="on" style="height:${pct(o, max).toFixed(1)}%"></div>
          <div class="cash" style="height:${pct(c, max).toFixed(1)}%"></div>
          ${lw[i] ? `<div class="lw" style="bottom:${pct(lw[i], max).toFixed(1)}%"></div>` : ""}
        </div>`).join("") : `<p class="muted" style="margin:auto">Bugun hali savdo yo'q</p>`;
      hourlyLineArgs = [trendPts, max];
      for (const [name, fn] of [["bugun va bir hafta oldin", () => drawDayCharts(t)], ["soatlik trend chizig'i", () => drawHourlyLine(trendPts, max)], ["solishtirish", () => drawCompare(t.compare)], ["soatma-soat solishtirish", () => drawHours(t.compare)], ["prognoz grafigi", () => drawForecast(t)]]) {
        try { fn(); } catch (ex) {
          reportError(ex && (ex.stack || ex.message), name);
          toast(`"${name}" chizilmadi: ${ex.message}`);
        }
      }
      if (!drawForecast.bound) { // oyna o'lchami o'zgarsa grafikni qayta chizish
        drawForecast.bound = true;
        let rt;
        window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { drawDayCharts(D.today); drawForecast(D.today); drawHourlyLine(...hourlyLineArgs); }, 150); });
      }
      $("#barLabels").innerHTML = t.hourly.map(([h]) => `<div class="num">${h}:00</div>`).join("");

      const total = t.payments.reduce((a, p) => a + p.sum, 0);
      $("#payments").innerHTML = t.payments.map((p) => `
        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span class="strong">${esc(p.name)}</span>
            <span class="num">${fmt(p.sum)} <span class="muted">· ${pct(p.sum, total).toFixed(1)}%</span></span></div>
          <div class="meter"><div style="width:${pct(p.sum, total).toFixed(1)}%;background:${p.color}"></div></div>
        </div>`).join("");
      $("#debtNotice").innerHTML = debt > 0
        ? `<b>Kuryerlarda ${fmt(debt)} so'm naqd.</b> Ish oxirida kassaga topshirilishi kerak.`
        : `<b>Hamma naqd pul kassada.</b>`;

      $("#courierRows").innerHTML = D.couriers.map((c) => {
        const d = courierDebt(c);
        return `<tr><td class="strong" style="white-space:nowrap">${esc(c.name)}</td><td class="num right">${c.orders}</td>
          <td class="num right">${fmt(c.cash)}</td><td class="num right strong" style="color:${d > 0 ? "var(--bad)" : "var(--soft)"}">${d > 0 ? fmt(d) : "—"}</td><td>${pill(c.status)}</td></tr>`;
      }).join("");

      $("#recent").innerHTML = D.orders.slice(0, 5).map((o) => `
        <div class="list-item"><div><div class="strong" style="font-size:14px">#${o.id} · ${esc(o.items)}</div>
          <div class="muted" style="font-size:13px">${esc(o.time)} · ${esc(o.type)} · ${esc(o.pay)}</div></div>
          <div class="right" style="flex:none"><div class="num strong" style="font-size:14px">${fmt(o.sum)}</div>${pill(o.status)}</div></div>`).join("")
        || `<p class="muted">Bugun hali buyurtma yo'q</p>`;
    };
  }

  // ---------- Buyurtmalar ----------
  function setupOrders() {
    const state = { status: "all", pay: "all", q: "" };
    const opts = () => D.options || { statuses: Object.keys(D.today.statusCounts), payments: ["Naqd", "Click", "Payme", "Karta"] };

    // Yangi buyurtma: mahsulotlar menyudan tanlanadi, stopdagilarni tanlab bo'lmaydi
    async function newOrder() {
      let P;
      try { P = await api("api/products"); } catch (ex) { toast(ex.message); return; }
      const products = P.products;
      const cart = new Map(); // product_id -> soni
      const ui = { q: "", cat: "all" };
      const cats = [...new Set(products.map((p) => p.category))];

      const dlg = document.createElement("dialog");
      dlg.className = "modal wide";
      dlg.innerHTML = `<form novalidate>
        <h2>Yangi buyurtma</h2>
        <div class="of-grid">
          <label>Mijoz ismi<input name="customer" required maxlength="80" autocomplete="off"></label>
          <label>Telefon<input name="phone" type="tel" maxlength="30" placeholder="+998 90 123-45-67" autocomplete="off"></label>
          <label>Turi<select name="type"><option>Yetkazish</option><option>Olib ketish</option></select></label>
          <label>To'lov<select name="pay">${opts().payments.map((p) => `<option>${esc(p)}</option>`).join("")}</select></label>
        </div>
        <div class="of-picker">
          <div class="of-tools">
            <input type="search" class="of-search" placeholder="Mahsulot qidirish" aria-label="Mahsulot qidirish">
            <div class="chips of-cats"></div>
          </div>
          <div class="of-list"></div>
        </div>
        <div class="of-cart" aria-live="polite"></div>
        <p class="error" role="alert" hidden></p>
        <div class="actions"><button type="button" class="btn" data-close>Bekor qilish</button><button type="submit" class="btn primary">Qo'shish</button></div>
      </form>`;
      document.body.appendChild(dlg);
      const $d = (sel) => dlg.querySelector(sel);
      const form = $d("form"), err = $d(".error");

      function drawList() {
        $d(".of-cats").innerHTML = [["all", "Hammasi"], ...cats.map((c) => [c, c])].map(([k, l]) =>
          `<button type="button" class="chip${ui.cat === k ? " on" : ""}" data-ocat="${esc(k)}" aria-pressed="${ui.cat === k}">${esc(l)}</button>`).join("");
        const q = ui.q.trim().toLowerCase();
        const list = products.filter((p) => (ui.cat === "all" || p.category === ui.cat) && (!q || p.name.toLowerCase().includes(q)));
        $d(".of-list").innerHTML = cats.filter((c) => list.some((p) => p.category === c)).map((c) => `<div class="of-cat">${esc(c)}</div>` +
          list.filter((p) => p.category === c).map((p) => {
            const n = cart.get(p.id) || 0;
            return `<div class="of-item${p.stopped ? " is-stopped" : ""}${n ? " in-cart" : ""}">
              <div><div class="strong">${esc(p.name)}</div><div class="muted" style="font-size:13px">${p.stopped ? `Stopda · ${esc(p.stopReason || "")}` : `<span class="num">${fmt(p.price)}</span> so'm`}</div></div>
              ${p.stopped ? pill("Stopda") : `<div class="qty">
                <button type="button" data-dec="${p.id}" aria-label="${esc(p.name)}: kamaytirish"${n ? "" : " disabled"}>−</button>
                <b class="num" aria-label="soni">${n}</b>
                <button type="button" data-inc="${p.id}" aria-label="${esc(p.name)}: qo'shish"${n >= 99 ? " disabled" : ""}>+</button></div>`}
            </div>`;
          }).join("")).join("") || `<p class="muted" style="padding:16px">Hech narsa topilmadi</p>`;
      }
      function drawCart() {
        const lines = [...cart].map(([id, n]) => [products.find((p) => p.id === id), n]);
        const total = lines.reduce((a, [p, n]) => a + p.price * n, 0);
        $d(".of-cart").innerHTML = lines.length
          ? lines.map(([p, n]) => `<div class="line"><span>${esc(p.name)} × ${n}</span><span class="num">${fmt(p.price * n)}</span></div>`).join("") +
            `<div class="of-total"><span>Jami</span><span class="num">${fmt(total)} so'm</span></div>`
          : `<span class="muted">Hali mahsulot tanlanmagan. Yuqoridagi ro'yxatdan "+" bosing.</span>`;
        $d("[type=submit]").disabled = !lines.length;
      }

      dlg.addEventListener("click", (e) => {
        const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]"), c = e.target.closest("[data-ocat]");
        if (inc) { const id = +inc.dataset.inc; cart.set(id, Math.min(99, (cart.get(id) || 0) + 1)); }
        if (dec) { const id = +dec.dataset.dec, n = (cart.get(id) || 0) - 1; n > 0 ? cart.set(id, n) : cart.delete(id); }
        if (c) ui.cat = c.dataset.ocat;
        if (inc || dec || c) { const sc = $d(".of-list").scrollTop; drawList(); drawCart(); $d(".of-list").scrollTop = sc; }
      });
      $d(".of-search").addEventListener("input", (e) => { ui.q = e.target.value; drawList(); });
      $d(".of-search").addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
      $d("[data-close]").addEventListener("click", () => dlg.close());
      dlg.addEventListener("close", () => dlg.remove());
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const customer = form.elements.customer.value.trim();
        if (!customer) { err.textContent = "Mijoz ismini kiriting"; err.hidden = false; form.elements.customer.focus(); return; }
        if (!cart.size) { err.textContent = "Kamida bitta mahsulot tanlang"; err.hidden = false; return; }
        const btn = $d("[type=submit]");
        btn.disabled = true; err.hidden = true;
        try {
          const r = await api("api/orders", "POST", {
            customer, phone: form.elements.phone.value.trim(), type: form.elements.type.value, pay: form.elements.pay.value,
            items: [...cart].map(([product_id, qty]) => ({ product_id, qty }))
          });
          dlg.close();
          await refresh();
          toast(`#${r.id} buyurtma qo'shildi · ${fmt(r.sum)} so'm`);
        } catch (ex) {
          err.textContent = ex.message; err.hidden = false; btn.disabled = false;
          // stop holati o'zgargan bo'lishi mumkin — ro'yxatni yangilaymiz
          try { const fresh = await api("api/products"); fresh.products.forEach((f) => { const p = products.find((x) => x.id === f.id); if (p) Object.assign(p, f); });
            products.filter((p) => p.stopped).forEach((p) => cart.delete(p.id)); drawList(); drawCart(); } catch (_) { /* jim */ }
        }
      });
      drawList(); drawCart();
      dlg.showModal();
      form.elements.customer.focus();
    }

    function editOrder(o) {
      const fields = [{ name: "status", label: "Holat", type: "select", value: o.status, options: opts().statuses.map((s) => [s, s]) }];
      if (o.type === "Yetkazish") {
        fields.push({ name: "courier_id", label: "Kuryer", type: "select", required: false, value: o.courierId ?? "",
          options: [["", "Tayinlanmagan"], ...D.couriers.map((c) => [c.id, `${c.name} (${c.status.toLowerCase()})`])] });
      }
      openForm({
        title: `#${o.id} · ${o.items}`,
        fields,
        onSubmit: async (v) => {
          const body = { status: v.status };
          if ("courier_id" in v) body.courier_id = v.courier_id ? Number(v.courier_id) : null;
          await api(`api/orders/${o.id}`, "PATCH", body);
          await refresh();
          toast(`#${o.id} buyurtma yangilandi`);
        }
      });
    }

    document.addEventListener("click", (e) => {
      const s = e.target.closest("[data-status]");
      const p = e.target.closest("[data-pay]");
      const ed = e.target.closest("[data-edit-order]");
      const act = e.target.closest("[data-action]");
      if (s) { state.status = s.dataset.status; draw(); }
      if (p) { state.pay = p.dataset.pay; draw(); }
      if (ed) {
        const o = D.orders.find((x) => String(x.id) === ed.dataset.editOrder);
        if (!online) toast("Tahrirlash uchun backend kerak"); else if (o) editOrder(o);
      }
      if (act?.dataset.action === "new-order") { if (online) newOrder(); else toast("Buyurtma qo'shish uchun backend kerak"); }
      if (act?.dataset.action === "export-orders") download("api/export/orders.csv");
    });
    $("#search").addEventListener("input", (e) => { state.q = e.target.value; draw(); });
    if (location.hash === "#new") {
      history.replaceState(null, "", location.pathname);
      setTimeout(() => (online ? newOrder() : toast("Buyurtma qo'shish uchun backend kerak")), 0);
    }

    function draw() {
      const t = D.today;
      $("#ordersSub").textContent = `Bugun ${t.orders} ta · yetkazish ${t.delivery} · olib ketish ${t.pickup}`;
      const statusChips = [["all", "Hammasi", t.orders], ...Object.entries(t.statusCounts).map(([k, n]) => [k, k, n])];
      const payChips = [["all", "Barcha to'lov"], ["naqd", "Naqd"], ["online", "Onlayn"]];
      $("#statusChips").innerHTML = statusChips.map(([k, label, n]) =>
        `<button type="button" class="chip${state.status === k ? " on" : ""}" data-status="${esc(k)}" aria-pressed="${state.status === k}">${esc(label)}<span>${n}</span></button>`).join("");
      $("#payChips").innerHTML = payChips.map(([k, label]) =>
        `<button type="button" class="chip${state.pay === k ? " on" : ""}" data-pay="${k}" aria-pressed="${state.pay === k}">${label}</button>`).join("");

      const q = state.q.trim().toLowerCase();
      const rows = D.orders
        .filter((o) => state.status === "all" || o.status === state.status)
        .filter((o) => state.pay === "all" || (state.pay === "naqd") === (o.pay === "Naqd"))
        .filter((o) => !q || `${o.id} ${o.name} ${o.phone} ${o.items}`.toLowerCase().includes(q));

      $("#orderRows").innerHTML = rows.map((o) => {
        const courier = o.courier || (o.type === "Yetkazish" ? "Tayinlanmagan" : "—");
        return `<tr>
          <td class="num strong">#${o.id}</td><td class="num muted">${esc(o.time)}</td>
          <td><div class="strong" style="white-space:nowrap">${esc(o.name)}</div><div class="num muted" style="font-size:13px;white-space:nowrap">${esc(o.phone)}</div></td>
          <td>${esc(o.items)}</td><td style="white-space:nowrap">${esc(o.type)}</td>
          <td style="white-space:nowrap${o.courier ? "" : ";color:var(--soft)"}">${esc(courier)}</td>
          <td><span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap"><span class="dot" style="width:8px;height:8px;border-radius:50%;background:${PAY_COLOR[o.pay]}"></span>${esc(o.pay)}</span></td>
          <td class="num right strong">${fmt(o.sum)}</td><td>${pill(o.status)}</td>
          <td><button type="button" class="icon-btn" aria-label="#${o.id} buyurtmani o'zgartirish" data-edit-order="${o.id}">${icon("more", 18)}</button></td></tr>`;
      }).join("");
      $("#emptyOrders").hidden = rows.length > 0;
      $("#ordersInfo").innerHTML = `Ko'rsatilmoqda: ${rows.length} ta · tanlangan summa <b class="num" style="color:var(--ink)">${fmt(rows.reduce((a, o) => a + o.sum, 0))} so'm</b>`;
    }
    return draw;
  }

  // ---------- Kuryerlar ----------
  function setupCouriers() {
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-settle]");
      const act = e.target.closest("[data-action]");
      if (act?.dataset.action === "export-couriers") download("api/export/couriers.csv");
      if (act?.dataset.action === "new-courier") {
        if (!online) { toast("Kuryer qo'shish uchun backend kerak"); return; }
        openForm({
          title: "Yangi kuryer",
          submit: "Qo'shish",
          fields: [{ name: "name", label: "Ism", placeholder: "Ali V." }, { name: "phone", label: "Telefon", type: "tel", required: false }],
          onSubmit: async (v) => { await api("api/couriers", "POST", v); await refresh(); toast(`${v.name} qo'shildi`); }
        });
      }
      if (!b) return;
      const c = D.couriers.find((x) => String(x.id) === b.dataset.settle);
      const d = courierDebt(c);
      if (!online) { toast("Pul qabul qilish uchun backend kerak"); return; }
      openForm({
        title: `${c.name}dan pul qabul qilish`,
        submit: "Qabul qilish",
        fields: [{ name: "sum", label: `Summa (qarz: ${fmt(d)} so'm)`, type: "number", value: d }],
        onSubmit: async (v) => {
          const r = await api(`api/couriers/${c.id}/settle`, "POST", { sum: v.sum });
          await refresh();
          toast(`${c.name}dan ${fmt(r.sum)} so'm qabul qilindi`);
        }
      });
    });

    return function draw() {
      const debt = totalCourierDebt();
      const owing = D.couriers.filter((c) => courierDebt(c) > 0).length;
      const delivered = D.couriers.reduce((a, c) => a + c.orders, 0);
      const onRoad = D.couriers.filter((c) => c.status === "Yo'lda").length;
      $("#kpis").innerHTML = `
        <div class="card warn"><div class="kpi-label" style="font-weight:600">Kuryerlar qo'lidagi naqd</div><div class="kpi-value num">${fmt(debt)} <small>so'm</small></div><div class="kpi-note">${owing ? `${owing} ta kuryer hali topshirmagan` : "Hamma pul kassada"}</div></div>
        <div class="card"><div class="kpi-label">Bugun olib ketilgan</div><div class="kpi-value num">${delivered}</div><div class="kpi-note">Yo'lda va yetkazilgan buyurtmalar</div></div>
        <div class="card"><div class="kpi-label">Kuryerlar haqi</div><div class="kpi-value num">${fmt(delivered * D.courierFee)}</div><div class="kpi-note">${fmt(D.courierFee)} so'm × ${delivered} yetkazish</div></div>
        <div class="card"><div class="kpi-label">Smenada</div><div class="kpi-value num">${D.couriers.length}</div><div class="kpi-note">${onRoad} tasi yo'lda · ${D.couriers.length - onRoad} tasi bo'sh</div></div>`;

      $("#courierCards").innerHTML = D.couriers.map((c) => {
        const d = courierDebt(c);
        return `<article class="card courier">
          <div class="courier-head"><div class="initials">${esc(c.initials)}</div>
            <div><b style="font-size:16px">${esc(c.name)}</b><div class="num muted" style="font-size:13px">${esc(c.phone)}</div></div>${pill(c.status)}</div>
          <div class="stats">
            <div><span>Buyurtmalar</span><b class="num">${c.orders}</b></div>
            <div><span>Kuryer haqi</span><b class="num">${fmt(c.orders * D.courierFee)}</b></div>
            <div><span><i class="dot" style="width:8px;height:8px;background:var(--cash)"></i>Naqd yig'di</span><b class="num">${fmt(c.cash)}</b></div>
            <div><span><i class="dot" style="width:8px;height:8px;background:var(--online)"></i>Onlayn</span><b class="num">${fmt(c.online)}</b></div>
          </div>
          <div><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px;color:var(--soft);margin-bottom:6px"><span>Bugun kassaga topshirdi</span><span class="num">${fmt(c.given)} / ${fmt(c.cash)}</span></div>
            <div class="meter" style="height:8px"><div style="width:${pct(c.given, c.cash).toFixed(0)}%;background:var(--ok)"></div></div></div>
          <div class="courier-foot">${d > 0
            ? `<div><div class="muted" style="font-size:13px">Qarz</div><div class="num strong" style="font-size:18px;color:var(--bad)">${fmt(d)} so'm</div></div>
               <button type="button" class="btn primary" data-settle="${esc(c.id)}">Pul qabul qilish</button>`
            : `<div class="done">${icon("check")}Hisob-kitob yopilgan</div>`}</div>
        </article>`;
      }).join("");

      $("#handoverRows").innerHTML = D.handovers.map((h) =>
        `<tr><td class="num muted">${esc(h.time)}</td><td class="strong">${esc(h.courier)}</td><td class="num right strong">${fmt(h.sum)}</td><td>${esc(h.receivedBy || D.user.name)}</td><td class="muted">${esc(h.note)}</td></tr>`).join("")
        || `<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">Bugun hali pul topshirilmagan</td></tr>`;
    };
  }

  // ---------- Menyu va stop ----------
  function setupStop() {
    let P = { products: [], log: [], reasons: [] };
    const state = { filter: "all", q: "" };
    const isAdmin = () => D.user && D.user.roleKey === "admin";
    const fetchProducts = async () => { P = await api("api/products"); };
    const reloadAll = () => refresh(); // ma'lumot va mahsulotlar qayta yuklanadi

    document.addEventListener("click", (e) => {
      const st = e.target.closest("[data-stop]"), un = e.target.closest("[data-unstop]");
      const chip = e.target.closest("[data-sfilter]"), act = e.target.closest("[data-action]");
      if (chip) { state.filter = chip.dataset.sfilter; draw(); }
      if (st) {
        const p = P.products.find((x) => String(x.id) === st.dataset.stop);
        openForm({
          title: `${p.name} — stopga qo'yish`,
          submit: "Stopga qo'yish",
          fields: [{ name: "reason", label: "Sabab", type: "select", options: P.reasons.map((r) => [r, r]) }],
          onSubmit: async (v) => {
            await api(`api/products/${p.id}/stop`, "POST", v);
            await reloadAll();
            toast(`${p.name} stopga qo'yildi — mijozlarga ko'rinmaydi`);
          }
        });
      }
      if (un) {
        const p = P.products.find((x) => String(x.id) === un.dataset.unstop);
        un.disabled = true;
        api(`api/products/${p.id}/unstop`, "POST").then(reloadAll)
          .then(() => toast(`${p.name} stopdan chiqarildi — mijozlarga yana ko'rinadi`))
          .catch((ex) => { toast(ex.message); un.disabled = false; });
      }
      const rm = e.target.closest("[data-remove]"), rs = e.target.closest("[data-restore]");
      if (rm) {
        const p = P.products.find((x) => String(x.id) === rm.dataset.remove);
        openForm({
          title: `"${p.name}" ni menyudan o'chirasizmi?`,
          note: "Mahsulot mijoz menyusida va buyurtma formasida ko'rinmaydi. Eski buyurtmalar va hisobotlar o'zgarmaydi. Keyin \"Menyudan o'chirilganlar\" bo'limidan qaytarish mumkin.",
          fields: [],
          submit: "O'chirish",
          danger: true,
          onSubmit: async () => {
            await api(`api/products/${p.id}`, "DELETE");
            await reloadAll();
            toast(`${p.name} menyudan o'chirildi`);
          }
        });
      }
      if (rs) {
        const p = (P.removed || []).find((x) => String(x.id) === rs.dataset.restore);
        rs.disabled = true;
        api(`api/products/${p.id}/restore`, "POST").then(reloadAll)
          .then(() => toast(`${p.name} menyuga qaytarildi`))
          .catch((ex) => { toast(ex.message); rs.disabled = false; });
      }
      const pr = e.target.closest("[data-price]");
      if (pr) {
        const p = P.products.find((x) => String(x.id) === pr.dataset.price);
        openForm({
          title: `${p.name} — narxni o'zgartirish`,
          submit: "Saqlash",
          fields: [{ name: "price", label: `Yangi narx (hozir: ${fmt(p.price)} so'm)`, type: "number", value: p.price }],
          onSubmit: async (v) => {
            if (!Number.isInteger(v.price) || v.price <= 0) throw new Error("Narx musbat butun son bo'lsin");
            if (v.price === p.price) throw new Error("Yangi narx eskisi bilan bir xil");
            const r = await api(`api/products/${p.id}/price`, "PATCH", { price: v.price });
            await reloadAll();
            toast(`${p.name}: ${fmt(r.oldPrice)} → ${fmt(r.price)} so'm`);
          }
        });
      }
      if (act?.dataset.action === "new-product") {
        const cats = [...new Set(P.products.map((p) => p.category))];
        openForm({
          title: "Yangi mahsulot",
          submit: "Qo'shish",
          fields: [
            { name: "name", label: "Nomi" },
            { name: "category", label: "Kategoriya", type: "select", options: cats.map((c) => [c, c]) },
            { name: "price", label: "Narxi (so'm)", type: "number" }
          ],
          onSubmit: async (v) => { await api("api/products", "POST", v); await reloadAll(); toast(`${v.name} menyuga qo'shildi`); }
        });
      }
    });
    $("#stopSearch").addEventListener("input", (e) => { state.q = e.target.value; draw(); });

    function draw() {
      $("#newProductBtn").hidden = !online || !isAdmin();
      const all = P.products, stopped = all.filter((p) => p.stopped);
      $("#stopKpis").innerHTML = `
        <div class="card"><div class="kpi-label">Menyuda</div><div class="kpi-value num">${all.length}</div><div class="kpi-note">mahsulot</div></div>
        <div class="card${stopped.length ? " warn" : ""}"><div class="kpi-label" style="font-weight:600">Stopda</div><div class="kpi-value num">${stopped.length} <small>/ ${all.length}</small></div><div class="kpi-note">${stopped.length ? "Mijozlarga ko'rinmaydi" : "Hammasi mavjud"}</div></div>
        <div class="card good"><div class="kpi-label" style="font-weight:600">Mijozga ko'rinadi</div><div class="kpi-value num">${all.length - stopped.length}</div><div class="kpi-note"><a href="menu.html" target="_blank" rel="noopener">Mijoz menyusini ko'rish</a></div></div>`;
      $("#stopChips").innerHTML = [["all", "Hammasi", all.length], ["stopped", "Stopda", stopped.length], ["ok", "Mavjud", all.length - stopped.length]]
        .map(([k, l, n]) => `<button type="button" class="chip${state.filter === k ? " on" : ""}" data-sfilter="${k}" aria-pressed="${state.filter === k}">${l}<span>${n}</span></button>`).join("");

      const q = state.q.trim().toLowerCase();
      const list = all.filter((p) => (state.filter === "all" || (state.filter === "stopped") === p.stopped) && (!q || p.name.toLowerCase().includes(q)));
      const cats = [...new Set(list.map((p) => p.category))];
      $("#stopCards").innerHTML = cats.map((c) => `<section class="card"><h2 style="margin-bottom:4px">${esc(c)}</h2>
        ${list.filter((p) => p.category === c).map((p) => `<div class="prod${p.stopped ? " is-stopped" : ""}">
          <div><div class="strong prod-name">${esc(p.name)}</div>
            <div class="prod-meta${p.stopped ? " stop" : ""}">${p.stopped
              ? `Stopda: ${esc(p.stopReason)} · ${esc((p.stoppedAt || "").slice(11, 16))} dan · ${esc(p.stoppedBy)}`
              : `<span class="num">${fmt(p.price)}</span> so'm`}${isAdmin() ? ` <button type="button" class="link-btn" data-price="${p.id}" aria-label="${esc(p.name)}: narxni o'zgartirish" title="Narxni o'zgartirish">✎ narx</button>` : ""}</div></div>
          <div class="prod-actions">${p.stopped ? pill("Stopda") : ""}${isAdmin() ? `<button type="button" class="icon-btn small-icon" data-remove="${p.id}" aria-label="${esc(p.name)}: menyudan o'chirish" title="Menyudan o'chirish">${icon("trash", 17)}</button>` : ""}
          ${p.stopped
            ? `<button type="button" class="btn small" data-unstop="${p.id}">Stopdan chiqarish</button>`
            : `<button type="button" class="btn small danger" data-stop="${p.id}">Stopga qo'yish</button>`}</div>
        </div>`).join("")}</section>`).join("") || `<p class="muted">Hech narsa topilmadi.</p>`;

      const removed = P.removed || [];
      $("#removedCard").hidden = !removed.length;
      $("#removedList").innerHTML = removed.map((p) => `<div class="prod">
        <div><div class="strong">${esc(p.name)}</div><div class="prod-meta">${esc(p.category)} · <span class="num">${fmt(p.price)}</span> so'm</div></div>
        ${isAdmin() ? `<div class="prod-actions"><button type="button" class="btn small" data-restore="${p.id}">Qaytarish</button></div>` : ""}</div>`).join("");

      $("#stopLog").innerHTML = P.log.map((l) => `<tr><td class="num muted">${esc(l.time)}</td><td class="strong">${esc(l.product)}</td>
        <td>${pill({ price: "Narx", stop: "Stopda", unstop: "Mavjud", remove: "O'chirildi", restore: "Qaytarildi" }[l.action] || l.action)}</td>
        <td class="muted">${l.action === "price"
          ? `<span class="num">${fmt(l.oldPrice)} → <b style="color:var(--ink)">${fmt(l.newPrice)}</b></span> so'm <span class="${l.newPrice > l.oldPrice ? "chg-up" : "chg-down"}">(${pctText(change(l.newPrice, l.oldPrice))})</span>`
          : l.action === "remove" ? "Menyudan o'chirildi" : l.action === "restore" ? "Menyuga qaytarildi" : esc(l.reason || "—")}</td><td>${esc(l.user)}</td></tr>`).join("")
        || `<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">Bugun stop o'zgarmagan</td></tr>`;
    }

    return async function drawPage() {
      if (online) { try { await fetchProducts(); } catch (ex) { toast(ex.message); } }
      draw();
    };
  }

  // ---------- Moliya ----------
  function setupFinance() {
    let tab = "all";
    const goMonth = (m) => {
      if (!online || !m) return;
      history.pushState(null, "", `?month=${m}`);
      refresh();
    };
    window.addEventListener("popstate", refresh);

    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tab]");
      const act = e.target.closest("[data-action]");
      if (b) { tab = b.dataset.tab; drawJournal(); }
      const a = act?.dataset.action;
      if (a === "month-prev") goMonth(D.finance.prev);
      if (a === "month-next") goMonth(D.finance.next);
      if (a === "export-finance") download(`api/export/finance.csv?month=${D.finance.key || ""}`);
      if (a === "new-expense") {
        if (!online) { toast("Xarajat qo'shish uchun backend kerak"); return; }
        const cats = (D.options?.categories || []).map((c) => [c, c]);
        openForm({
          title: "Xarajat qo'shish",
          submit: "Qo'shish",
          fields: [
            { name: "date", label: "Sana", type: "date", value: new Date().toLocaleDateString("sv-SE") },
            { name: "note", label: "Izoh", placeholder: "Un, 10 qop" },
            { name: "category", label: "Kategoriya", type: "select", options: cats },
            { name: "account", label: "Qayerdan to'landi", type: "select", options: [["Kassa", "Kassa (naqd)"], ["Hisob raqam", "Hisob raqam"]] },
            { name: "amount", label: "Summa (so'm)", type: "number" }
          ],
          onSubmit: async (v) => {
            await api("api/transactions", "POST", { ...v, kind: "expense" });
            await refresh();
            toast("Xarajat qo'shildi");
          }
        });
      }
    });

    function drawJournal() {
      const F = D.finance;
      $("#journalTabs").innerHTML = [["all", "Hammasi"], ["in", "Kirim"], ["out", "Chiqim"]].map(([k, l]) =>
        `<button type="button" class="chip${tab === k ? " on" : ""}" data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join("");
      $("#journal").innerHTML = F.journal
        .filter((r) => tab === "all" || (tab === "in" ? r.income > 0 : r.expense > 0))
        .map((r) => `<tr><td class="num muted">${esc(r.date)}</td><td class="strong">${esc(r.note)}</td>
          <td><span class="pill" style="background:var(--line-soft);color:var(--muted)">${esc(r.category)}</span></td>
          <td style="white-space:nowrap">${esc(r.account)}</td>
          <td class="num right strong" style="color:var(--ok)">${r.income ? "+" + fmt(r.income) : ""}</td>
          <td class="num right strong" style="color:var(--bad)">${r.expense ? "−" + fmt(r.expense) : ""}</td></tr>`).join("")
        || `<tr><td colspan="6" class="muted" style="text-align:center;padding:24px">Bu oyda yozuv yo'q</td></tr>`;
    }

    return function draw() {
      const F = D.finance;
      const other = F.income.other || 0;
      const income = F.income.cash + F.income.online + other;
      const expense = F.expenses.reduce((a, e) => a + e.sum, 0);
      const profit = income - expense;
      const biggest = F.expenses.reduce((a, e) => (!a || e.sum > a.sum ? e : a), null);
      const debt = totalCourierDebt();
      const mln = (n) => (n / 1e6).toFixed(1).replace(".", ",") + " mln";

      $("#month").textContent = F.month;
      $("#financeSub").textContent = `${F.month} · ${F.state || "oy yopilgan"}`;
      const [prevBtn, nextBtn] = document.querySelectorAll(".month .icon-btn");
      prevBtn.disabled = !online || !F.prev;
      nextBtn.disabled = !online || !F.next;

      $("#kpis").innerHTML = `
        <div class="card"><div class="kpi-label">Daromad</div><div class="kpi-value num" style="font-size:28px">${fmt(income)}</div><div class="kpi-note">Naqd ${mln(F.income.cash)} · onlayn ${mln(F.income.online)}</div></div>
        <div class="card"><div class="kpi-label">Xarajat</div><div class="kpi-value num" style="font-size:28px">${fmt(expense)}</div><div class="kpi-note">${biggest ? `Eng kattasi: ${esc(biggest.name.split(" (")[0].toLowerCase())}, ${pct(biggest.sum, expense).toFixed(0)}%` : "Xarajat yo'q"}</div></div>
        <div class="card${profit >= 0 ? " good" : " warn"}"><div class="kpi-label" style="font-weight:600">Sof foyda</div><div class="kpi-value num" style="font-size:28px">${fmt(profit)}</div><div class="kpi-note">Rentabellik ${pct(profit, income).toFixed(1).replace(".", ",")}%</div></div>
        <div class="card"><div class="kpi-label">Pul qoldig'i (hozir)</div><div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;font-size:14px">
          <div style="display:flex;justify-content:space-between;gap:8px"><span>Kassa (naqd)</span><b class="num">${fmt(F.balances.register)}</b></div>
          <div style="display:flex;justify-content:space-between;gap:8px"><span>Hisob raqam</span><b class="num">${fmt(F.balances.bank)}</b></div>
          <div style="display:flex;justify-content:space-between;gap:8px;color:var(--bad)"><span>Kuryerlarda</span><b class="num">${fmt(debt)}</b></div></div></div>`;

      const profitColor = profit >= 0 ? "#134A2E" : "var(--bad)";
      $("#pnl").innerHTML = `
        <tr><td class="strong">Daromad</td><td class="num right strong">${fmt(income)}</td></tr>
        <tr><td class="muted" style="padding-left:28px">Naqd savdo</td><td class="num right muted">${fmt(F.income.cash)}</td></tr>
        <tr><td class="muted" style="padding-left:28px">Onlayn savdo (Click, Payme, karta)</td><td class="num right muted">${fmt(F.income.online)}</td></tr>
        ${other ? `<tr><td class="muted" style="padding-left:28px">Boshqa kirimlar</td><td class="num right muted">${fmt(other)}</td></tr>` : ""}
        <tr><td class="strong">Xarajatlar</td><td class="num right strong">−${fmt(expense)}</td></tr>
        ${F.expenses.map((e) => `<tr><td class="muted" style="padding-left:28px">${esc(e.name)}</td><td class="num right muted">−${fmt(e.sum)}</td></tr>`).join("")}
        <tr><td class="strong" style="font-size:16px;border:0;color:${profitColor}">Sof foyda</td><td class="num right strong" style="font-size:16px;border:0;color:${profitColor}">${fmt(profit)}</td></tr>`;

      const maxExp = Math.max(1, ...F.expenses.map((e) => e.sum));
      $("#expBars").innerHTML = F.expenses.map((e) => `
        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span class="strong">${esc(e.name)}</span><span class="num muted">${pct(e.sum, expense).toFixed(1).replace(".", ",")}%</span></div>
          <div class="meter"><div style="width:${pct(e.sum, maxExp).toFixed(1)}%;background:var(--accent)"></div></div>
        </div>`).join("") || `<p class="muted">Bu oyda xarajat yo'q</p>`;
      drawJournal();
    };
  }

  // ---------- Ishga tushirish ----------
  const page = document.body.dataset.page;
  const setups = { dashboard: setupDashboard, orders: setupOrders, couriers: setupCouriers, finance: setupFinance, stop: setupStop };
  let drawPage = () => {};
  function draw() { renderSidebar(page); drawPage(); }

  // HTML ichidagi data-icon="..." joylarga ikonka qo'yish
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon, +(el.dataset.size || 18)));
  });

  load().then(() => {
    drawPage = (setups[page] || (() => () => {}))();
    draw();
    // Bosh panel va buyurtmalar har daqiqada yangilanib turadi
    if (online && (page === "dashboard" || page === "orders")) {
      setInterval(() => { if (!document.querySelector("dialog[open]")) refresh(); }, 60000);
    }
  });
})();
