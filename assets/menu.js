// Mijozlar uchun menyu. Server faqat mavjud (stopda bo'lmagan) mahsulotlarni beradi.
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => Math.round(n).toLocaleString("ru-RU").replace(/\s/g, " ");

  async function load() {
    try {
      const r = await fetch("api/public/menu", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const m = await r.json();
      document.getElementById("menuName").textContent = m.business.name;
      document.getElementById("menuTagline").textContent = `${m.business.tagline} · ${m.business.branch}`;
      document.getElementById("menuUpdated").textContent = `Yangilangan: ${m.updatedAt}`;
      document.getElementById("menuList").innerHTML = m.categories.length
        ? m.categories.map((c) => `<section class="menu-cat"><h2>${esc(c.name)}</h2>
            ${c.items.map((i) => `<div class="menu-item"><span>${esc(i.name)}</span><span class="menu-dots"></span><b class="num">${fmt(i.price)} so'm</b></div>`).join("")}
          </section>`).join("")
        : `<p class="muted">Hozircha menyuda mahsulot yo'q.</p>`;
    } catch (e) {
      document.getElementById("menuList").innerHTML = `<p class="muted">Menyuni yuklab bo'lmadi. Birozdan keyin qayta urinib ko'ring.</p>`;
    }
  }
  load();
  setInterval(load, 30000); // stop o'zgarsa, 30 soniya ichida yangilanadi
})();
