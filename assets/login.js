// Kirish sahifasi
(function () {
  "use strict";
  const form = document.getElementById("loginForm");
  const err = document.getElementById("loginError");

  // Kirgandan keyin qaytiladigan sahifa (faqat shu saytning ichidagi yo'l)
  function nextUrl() {
    const n = new URLSearchParams(location.search).get("next") || "/";
    return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/";
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    if (!username || !password) {
      err.textContent = "Login va parolni kiriting";
      err.hidden = false;
      return;
    }
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    err.hidden = true;
    try {
      const r = await fetch("api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Kirib bo'lmadi");
      location.replace(nextUrl());
    } catch (ex) {
      err.textContent = ex.message === "Failed to fetch" ? "Server bilan aloqa yo'q" : ex.message;
      err.hidden = false;
      form.elements.password.value = "";
      form.elements.password.focus();
    } finally {
      btn.disabled = false;
    }
  });
})();
