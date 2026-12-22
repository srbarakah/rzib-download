/* ClockIn — app pekerja & admin */
(function () {
  "use strict";

  // ===================================================================
  //  Utiliti
  // ===================================================================
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $("#app");
  const isAndroid = !!(window.AndroidBridge && window.AndroidBridge.isAndroid);
  const testMode = /[?&]test=1/.test(location.search);
  // "pekerja" = app punch; "hr" = app HR sahaja
  const MODE = isAndroid && window.AndroidBridge.appMode ? window.AndroidBridge.appMode()
    : (/[?&]mode=hr/.test(location.search) ? "hr" : "pekerja");
  const IS_HR = MODE === "hr";
  const APP_NAME = IS_HR ? "ClockIn HR" : "ClockIn";
  const canPunch = !IS_HR;   // web: punch guna gambar + GPS (tanpa cap jari)
  const isWeb = !isAndroid && !testMode;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  // Skrin sentiasa hidup (kiosk): Android → bridge, web/iOS → Wake Lock API
  async function keepAwake(on) {
    if (isAndroid && window.AndroidBridge.keepScreenOn) return window.AndroidBridge.keepScreenOn(on);
    try {
      if (on && "wakeLock" in navigator) {
        if (!S.wake || S.wake.released) S.wake = await navigator.wakeLock.request("screen");
        if (!S.wakeHook) { S.wakeHook = true; document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && isKiosk()) keepAwake(true); }); }
      } else if (!on && S.wake) { await S.wake.release(); S.wake = null; }
    } catch (_) {}
  }
  if (IS_HR) {
    const r = document.documentElement.style;
    r.setProperty("--brand", "#1E3A8A"); r.setProperty("--brand-d", "#172554"); r.setProperty("--brand-l", "#DBEAFE");
  }
  document.title = APP_NAME;
  if (IS_HR) document.body.classList.add("hr");

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const HARI = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];
  const BULAN = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtTime = (d, sec) => `${pad(d.getHours())}:${pad(d.getMinutes())}${sec ? ":" + pad(d.getSeconds()) : ""}`;
  const fmtDate = (d) => `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  const fmtDateShort = (d) => `${HARI[d.getDay()].slice(0, 3)} ${d.getDate()} ${BULAN[d.getMonth()]}`;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const minutesOf = (hhmm) => { const [h, m] = String(hhmm || "00:00").split(":").map(Number); return h * 60 + (m || 0); };
  const initials = (n) => (n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const fmtDur = (min) => (min == null ? "—" : `${Math.floor(min / 60)}j ${pad(Math.round(min % 60))}m`);

  function distance(lat1, lng1, lat2, lng2) {
    const R = 6371000, toR = (x) => (x * Math.PI) / 180;
    const a = Math.sin(toR(lat2 - lat1) / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(toR(lng2 - lng1) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  let toastTimer;
  window.toast = function (msg, kind) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast " + (kind || "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add("hidden"), 3200);
  };

  // ---------- Ikon ----------
  const I = {
    fp: '<svg viewBox="0 0 24 24"><path d="M17.81 4.47c-.08 0-.16-.02-.23-.06C15.66 3.42 14 3 12.01 3c-1.98 0-3.86.47-5.57 1.41-.24.13-.54.04-.68-.2-.13-.24-.04-.55.2-.68C7.82 2.52 9.86 2 12.01 2c2.13 0 3.99.47 6.03 1.52.25.13.34.43.21.67-.09.18-.26.28-.44.28zM3.5 9.72c-.1 0-.2-.03-.29-.09-.23-.16-.28-.47-.12-.7.99-1.4 2.25-2.5 3.75-3.27C9.98 4.04 14 4.03 17.15 5.65c1.5.77 2.76 1.86 3.75 3.25.16.22.11.54-.12.7-.23.16-.54.11-.7-.12-.9-1.26-2.04-2.25-3.39-2.94-2.87-1.47-6.54-1.47-9.4.01-1.36.7-2.5 1.7-3.4 2.96-.08.14-.23.21-.39.21zm6.25 12.07c-.13 0-.26-.05-.35-.15-.87-.87-1.34-1.43-2.01-2.64-.69-1.23-1.05-2.73-1.05-4.34 0-2.97 2.54-5.39 5.66-5.39s5.66 2.42 5.66 5.39c0 .28-.22.5-.5.5s-.5-.22-.5-.5c0-2.42-2.09-4.39-4.66-4.39-2.57 0-4.66 1.97-4.66 4.39 0 1.44.32 2.77.93 3.85.64 1.15 1.08 1.64 1.85 2.42.19.2.19.51 0 .71-.11.1-.24.15-.37.15zm7.17-1.85c-1.19 0-2.24-.3-3.1-.89-1.49-1.01-2.38-2.65-2.38-4.39 0-.28.22-.5.5-.5s.5.22.5.5c0 1.41.72 2.74 1.94 3.56.71.48 1.54.71 2.54.71.24 0 .64-.03 1.04-.1.27-.05.53.13.58.41.05.27-.13.53-.41.58-.57.11-1.07.12-1.21.12zM14.91 22c-.04 0-.09-.01-.13-.02-1.59-.44-2.63-1.03-3.72-2.1-1.4-1.39-2.17-3.24-2.17-5.22 0-1.62 1.38-2.94 3.08-2.94 1.7 0 3.08 1.32 3.08 2.94 0 1.07.93 1.94 2.08 1.94s2.08-.87 2.08-1.94c0-3.77-3.25-6.83-7.25-6.83-2.84 0-5.44 1.58-6.61 4.03-.39.81-.59 1.76-.59 2.8 0 .78.07 2.01.67 3.61.1.26-.03.55-.29.64-.26.1-.55-.04-.64-.29-.49-1.31-.73-2.61-.73-3.96 0-1.2.23-2.29.68-3.24 1.33-2.79 4.28-4.6 7.51-4.6 4.55 0 8.25 3.51 8.25 7.83 0 1.62-1.38 2.94-3.08 2.94s-3.08-1.32-3.08-2.94c0-1.07-.93-1.94-2.08-1.94s-2.08.87-2.08 1.94c0 1.71.66 3.31 1.87 4.51.95.94 1.86 1.46 3.27 1.85.27.07.42.35.35.61-.05.23-.26.38-.47.38z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 010-5 2.5 2.5 0 010 5z"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z"/><path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z"/></svg>',
    today: '<svg viewBox="0 0 24 24"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/></svg>',
    users: '<svg viewBox="0 0 24 24"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/></svg>',
    cog: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>',
    cup: '<svg viewBox="0 0 24 24"><path d="M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.89 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM2 21h18v-2H2v2z"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M10.09 15.59L11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67l-2.58 2.59zM19 3H5a2 2 0 00-2 2v4h2V5h14v14H5v-4H3v4a2 2 0 002 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>',
  };

  // ===================================================================
  //  Keadaan
  // ===================================================================
  const S = {
    sb: null, cfgFromFile: false, me: null, settings: null, tab: "today",
    clockTimer: null, stream: null,
  };

  // Mod Kiosk: satu peranti pejabat, log masuk HR, semua staf pilih nama & selfie
  const KIOSK_KEY = "clockin_kiosk";
  const isKiosk = () => !IS_HR && localStorage.getItem(KIOSK_KEY) === "1";
  // Waktu kerja tetap? (OFF = jadual tak tetap, tiada kiraan lewat/balik awal)
  const useWH = () => !S.settings || S.settings.use_work_hours !== false;
  const breakLimit = () => (S.settings && S.settings.break_minutes) || 60;
  // Jam bekerja sehari (sasaran)
  const useDaily = () => !!(S.settings && S.settings.use_daily_hours);
  const dailyMin = () => Math.round(((S.settings && S.settings.daily_hours) || 8) * 60);
  const inclBreak = () => !!(S.settings && S.settings.hours_include_break);
  // Pantau keluar kawasan semasa bekerja
  const monitorOn = () => !!(S.settings && S.settings.away_monitor && S.settings.office_lat != null && S.settings.office_lng != null);
  const awayMin = () => (S.settings && S.settings.away_minutes) || 5;
  // Rehat = JUMLAH sehari (boleh pecah beberapa kali, bila-bila masa)
  const breakAllow = () => Math.max(0, breakLimit() - (S.breakUsed || 0));
  const breakUsedMin = (rows) => {   // jumlah rehat yang sudah selesai (minit)
    let t = 0, o = null;
    rows.forEach((r) => { if (r.type === "break_out" && !o) o = r; else if (r.type === "break_in" && o) { t += (new Date(r.ts) - new Date(o.ts)) / 60000; o = null; } });
    return t;
  };
  const breakGrace = () => (S.settings && S.settings.break_grace != null ? S.settings.break_grace : 10);
  const hms = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`; };
  const fmtHM = (min) => (min == null ? "" : `${Math.floor(min / 60)}:${pad(Math.round(min % 60) === 60 ? 59 : Math.round(min % 60))}`);
  const TYPE = {
    in: { label: "Mula Kerja", short: "MULA KERJA", done: "Mula kerja" },
    out: { label: "Tamat Kerja", short: "TAMAT KERJA", done: "Tamat kerja" },
    break_out: { label: "Mula Rehat", short: "MULA REHAT", done: "Mula rehat" },
    break_in: { label: "Tamat Rehat", short: "TAMAT REHAT", done: "Tamat rehat" },
  };

  // ---------- Jadual kerja ----------
  const DEF_SHIFTS = [{ key: "siang", label: "Siang", start: "08:00", end: "18:00" }, { key: "malam", label: "Malam", start: "14:00", end: "00:00" }];
  const SHIFTS = () => (S.settings && Array.isArray(S.settings.shifts) && S.settings.shifts.length ? S.settings.shifts : DEF_SHIFTS);
  const shiftOf = (k) => SHIFTS().find((x) => x.key === k) || { key: k, label: k, start: null, end: null };
  const hm = (t) => (t ? String(t).slice(0, 5) : "");
  const endTxt = (t) => (hm(t) === "00:00" ? "12:00 malam" : hm(t));
  const shiftTxt = (r) => `${shiftOf(r.shift).label} ${hm(r.start_time)}–${endTxt(r.end_time)}`;
  // Gabung syif dalam satu hari (cth. Siang + Malam = 08:00 – 12:00 malam, satu tempoh kerja)
  const endMin = (t) => { const m = minutesOf(t); return m === 0 ? 1440 : m; };
  function dayShift(rs) {
    const w = (rs || []).filter((r) => !r.off && r.start_time);
    if (!w.length) return null;
    const st = w.reduce((a, r) => Math.min(a, minutesOf(r.start_time)), 1440);
    const en = w.reduce((a, r) => Math.max(a, endMin(r.end_time)), 0);
    const labels = [...new Set(w.sort((a, b) => minutesOf(a.start_time) - minutesOf(b.start_time)).map((r) => shiftOf(r.shift).label))];
    const stations = [...new Set(w.map((r) => r.station).filter(Boolean))];
    const t = (m) => (m >= 1440 ? "12:00 malam" : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    return { start: st, label: labels.join(" + "), time: `${t(st)}–${t(en)}`, start_txt: t(st), stations, notes: w.map((r) => r.note).filter(Boolean) };
  }
  // Rehat hanya untuk staf dua syif? (tetapan syarikat). Tiada jadual → ikut biasa
  const canBreak = (rs) => {
    if (!S.settings || !S.settings.break_double_only) return true;
    const w = (rs || []).filter((r) => !r.off);
    if (!w.length) return true;
    return new Set(w.map((r) => r.shift)).size >= 2;
  };
  const dayTxt = (rs) => { const d = dayShift(rs); return d ? `${d.label} ${d.time}` : ""; };
  const normName = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const IGNORE_NAME = /^(pt|p t|part ?time|kosong|tiada|nil)$/i;
  const weekStart = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
  // ---------- MC / Cuti ----------
  const LEAVE = { mc: { l: "MC", i: "🤒" }, cuti: { l: "Cuti", i: "🏖️" }, kecemasan: { l: "Cuti kecemasan", i: "🚨" }, lain: { l: "Lain-lain", i: "📝" } };
  const leaveTxt = (lv) => `${(LEAVE[lv.kind] || LEAVE.lain).i} ${(LEAVE[lv.kind] || LEAVE.lain).l}${lv.note ? " · " + lv.note : ""}`;
  async function fetchLeaves(from, to, userId) {
    let q = `select=*,profiles(name,staff_no)&date_from=lte.${dateKey(to)}&date_to=gte.${dateKey(from)}&order=date_from.desc&limit=2000`;
    if (userId) q += `&user_id=eq.${userId}`;
    return S.sb.select("leaves", q);
  }
  const leaveMap = (list) => { const m = new Map(); (list || []).forEach((l) => m.set(l.user_id, l)); return m; };

  function leaveModal(p, done) {
    const today = dateKey(new Date());
    let kind = "mc";
    openModal(`<h2>Tanda MC / Cuti</h2><p class="muted" style="margin:0">${esc(p.name)}</p>
      <div class="lv-kinds">${Object.entries(LEAVE).map(([k, v]) => `<button data-k="${k}" class="${k === kind ? "on" : ""}">${v.i}<b>${v.l}</b></button>`).join("")}</div>
      <div class="grid2"><div><label class="f">Dari</label><input class="in" type="date" id="lv-from" value="${today}" /></div>
        <div><label class="f">Hingga</label><input class="in" type="date" id="lv-to" value="${today}" /></div></div>
      <label class="f">Catatan (pilihan)</label><input class="in" id="lv-note" placeholder="Cth: demam, klinik Bandar" />
      <div class="grid2 mt"><button class="btn ghost" id="lv-x">Batal</button><button class="btn" id="lv-go">Simpan</button></div>`);
    $$(".lv-kinds button").forEach((b) => (b.onclick = () => { kind = b.dataset.k; $$(".lv-kinds button").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#lv-from").onchange = () => { if ($("#lv-to").value < $("#lv-from").value) $("#lv-to").value = $("#lv-from").value; };
    $("#lv-x").onclick = closeModal;
    $("#lv-go").onclick = async () => {
      const from = $("#lv-from").value, to = $("#lv-to").value || from;
      if (!from) return toast("Pilih tarikh", "err");
      if (to < from) return toast("Tarikh 'hingga' mesti selepas 'dari'", "err");
      try {
        await guard(() => S.sb.insert("leaves", { user_id: p.id, kind, date_from: from, date_to: to, note: $("#lv-note").value.trim() || null }));
        toast(`${LEAVE[kind].l} ditanda untuk ${p.name}`, "ok"); closeModal(); if (done) done();
      } catch (_) {}
    };
  }

  async function fetchSchedules(from, to, userId) {
    let q = `select=*&work_date=gte.${dateKey(from)}&work_date=lte.${dateKey(to)}&order=work_date.asc,shift.asc&limit=10000`;
    if (userId) q += `&user_id=eq.${userId}`;
    return S.sb.select("schedules", q);
  }

  function deviceId() {
    if (isAndroid) return window.AndroidBridge.deviceId();
    let id = localStorage.getItem("srk_web_device");
    if (!id) { id = "web-" + Math.random().toString(36).slice(2, 12); localStorage.setItem("srk_web_device", id); }
    return id;
  }

  function stopTimers() {
    clearInterval(S.clockTimer); S.clockTimer = null;
    clearInterval(S.kioskTimer); S.kioskTimer = null;
    stopCamera();
  }

  // ---------- Modal ----------
  function openModal(html, onClose) {
    $("#modal-body").innerHTML = html;
    $("#modal").classList.remove("hidden");
    S.onModalClose = onClose || null;
  }
  function closeModal() {
    $("#modal").classList.add("hidden");
    $("#modal-body").innerHTML = "";
    stopCamera();
    const cb = S.onModalClose; S.onModalClose = null;
    if (cb) cb();
  }
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" && !S.modalLocked) closeModal(); });

  window.__onBack = function () {
    if (isKiosk() && S.me) {   // kiosk: butang Back tidak menutup app
      if (!$("#modal").classList.contains("hidden") && !S.modalLocked) closeModal();
      return true;
    }
    if (!$("#modal").classList.contains("hidden")) { if (!S.modalLocked) closeModal(); return true; }
    if (IS_HR && S.me && navBack()) return true;
    return false;
  };

  async function guard(fn) {
    try { return await fn(); }
    catch (e) {
      if (e.status === 401) { await S.sb.signOut(); toast("Sesi tamat. Sila log masuk semula.", "err"); renderAuth(); return; }
      toast(e.message || String(e), "err");
      throw e;
    }
  }

  // ===================================================================
  //  Mula
  // ===================================================================
  // Kod jemputan dari link (app pekerja sahaja)
  function applyInvite(code) {
    if (IS_HR || !code) return;
    if (S.sb && S.sb.session) { toast("Anda sudah log masuk. Log keluar dulu untuk daftar akaun baharu.", "err"); return; }
    if (!S.sb) { S.pendingInvite = code; return; }
    renderAuth("signup");
    const i = $("#a-inv");
    if (i) { i.value = code; i.dispatchEvent(new Event("input")); }
  }
  window.__onInvite = (c) => applyInvite(c);

  function boot() {
    const fileCfg = window.APP_CONFIG || {};
    let cfg = null;
    if (fileCfg.SUPABASE_URL && fileCfg.SUPABASE_KEY) { cfg = fileCfg; S.cfgFromFile = true; }
    else { try { cfg = JSON.parse(localStorage.getItem("srk_cfg") || "null"); } catch (_) {} }
    if (!cfg) return renderSetup();
    S.sb = new SB(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
    const inv = isAndroid ? (window.AndroidBridge.takeInviteCode ? window.AndroidBridge.takeInviteCode() : "")
      : ((location.search.match(/[?&]k=([A-Za-z0-9]{6})/) || [])[1] || "").toUpperCase();   // web: ?k=KOD
    if (!S.sb.session) { if (inv && !IS_HR) return applyInvite(inv); return renderAuth(); }
    if (inv && !IS_HR) setTimeout(() => toast("Anda sudah log masuk. Log keluar dulu untuk daftar akaun baharu.", "err"), 800);
    loadMe();
  }

  function renderSetup() {
    stopTimers();
    app.innerHTML = `
      <div class="auth">
        <div class="logo">${I.fp}</div>
        <h1>Sambung ke pelayan</h1>
        <p class="lead">Masukkan maklumat projek Supabase syarikat anda. Ini hanya perlu dibuat sekali.</p>
        <div class="card">
          <label class="f">Project URL</label>
          <input class="in" id="c-url" placeholder="https://xxxx.supabase.co" autocapitalize="off" autocorrect="off" />
          <label class="f">Anon / Publishable key</label>
          <input class="in" id="c-key" placeholder="eyJ... atau sb_publishable_..." autocapitalize="off" autocorrect="off" />
          <button class="btn mt" id="c-save">Sambung</button>
        </div>
      </div>`;
    $("#c-save").onclick = async () => {
      const url = $("#c-url").value.trim().replace(/\/+$/, "");
      const key = $("#c-key").value.trim();
      if (!/^https:\/\/.+/.test(url) || key.length < 20) return toast("URL atau key tidak lengkap", "err");
      const b = $("#c-save"); b.disabled = true; b.textContent = "Menyemak...";
      try {
        const r = await fetch(url + "/auth/v1/settings", { headers: { apikey: key } });
        if (!r.ok) throw new Error("Key tidak sah (" + r.status + ")");
        localStorage.setItem("srk_cfg", JSON.stringify({ SUPABASE_URL: url, SUPABASE_KEY: key }));
        boot();
      } catch (e) {
        toast(e.message.includes("fetch") ? "Tak dapat sambung. Semak URL & internet." : e.message, "err");
        b.disabled = false; b.textContent = "Sambung";
      }
    };
  }

  // ===================================================================
  //  Log masuk / Daftar
  // ===================================================================
  function renderAuth(mode = "login") {
    stopTimers();
    app.innerHTML = `
      <div class="auth">
        <div class="logo">${I.fp}</div>
        <h1>${APP_NAME}</h1>
        <p class="lead">${IS_HR ? "Panel HR — urus kehadiran pekerja" : "Sistem kehadiran cap jari pekerja"}</p>
        <div class="seg"><button data-m="login" class="${mode === "login" ? "on" : ""}">Log Masuk</button><button data-m="signup" class="${mode === "signup" ? "on" : ""}">Daftar</button></div>
        <div class="card mt">
          ${mode === "signup" ? (IS_HR ? `
            <label class="f">Nama syarikat</label><input class="in" id="a-co" autocomplete="organization" placeholder="Cth: Kedai Runcit Maju Sdn Bhd" />
            <label class="f">Nama anda</label><input class="in" id="a-name" autocomplete="name" />` : `
            <label class="f">Kod jemputan syarikat</label>
            <input class="in code-in" id="a-inv" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Cth: RZB7K2" />
            <div class="small" id="a-inv-msg" style="margin-top:6px;min-height:18px"></div>
            <label class="f">Nama penuh</label><input class="in" id="a-name" autocomplete="name" />
            <label class="f">No. pekerja (pilihan)</label><input class="in" id="a-no" autocapitalize="characters" />`) : ""}
          <label class="f">E-mel</label><input class="in" id="a-email" type="email" autocomplete="email" autocapitalize="off" />
          <label class="f">Kata laluan</label><input class="in" id="a-pass" type="password" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" />
          <button class="btn mt" id="a-go">${mode === "signup" ? "Daftar Akaun" : "Log Masuk"}</button>
          ${mode === "signup" && !IS_HR ? `<p class="small muted center" style="margin:12px 0 0">Minta kod jemputan daripada HR syarikat anda.</p>` : ""}
          ${IS_HR ? `<p class="small muted center" style="margin:12px 0 0">${mode === "signup" ? "Satu akaun HR = satu syarikat. Selepas daftar, anda akan dapat kod jemputan untuk pekerja." : "Hanya akaun HR boleh log masuk di sini."}</p>` : ""}
        </div>
        ${isWeb && isIOS && !isStandalone ? `<div class="ios-tip">📲 <span><b>Pasang di skrin utama</b><small>Tekan butang <b>Kongsi</b> <svg class="ios-share" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg> di Safari, kemudian pilih <b>Add to Home Screen</b>. App akan dibuka penuh skrin macam app biasa.</small></span></div>` : ""}
        ${!IS_HR && mode === "login" ? `<button class="kiosk-link" id="a-kiosk">🖥️ <span><b>Mod Kiosk</b><small>Satu telefon/tablet pejabat untuk semua staf</small></span><i>›</i></button>` : ""}
        ${!S.cfgFromFile ? `<button class="btn sm ghost" id="a-cfg" style="margin:8px auto 0;border:0">Tukar pelayan</button>` : ""}
      </div>`;
    $$(".seg button").forEach((b) => (b.onclick = () => renderAuth(b.dataset.m)));
    // semak kod jemputan secara langsung
    let invOk = null, invTimer;
    if ($("#a-inv")) $("#a-inv").oninput = (e) => {
      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      e.target.value = v; invOk = null;
      const msg = $("#a-inv-msg"); msg.textContent = ""; msg.style.color = "";
      clearTimeout(invTimer);
      if (v.length !== 6) return;
      msg.textContent = "Menyemak..."; msg.style.color = "var(--muted)";
      invTimer = setTimeout(async () => {
        try {
          const name = await S.sb.rpc("check_invite", { p_code: v });
          if (name) { invOk = v; msg.innerHTML = `✓ Syarikat: <b>${esc(name)}</b>`; msg.style.color = "var(--ok)"; }
          else { msg.textContent = "✗ Kod jemputan tidak sah"; msg.style.color = "var(--err)"; }
        } catch (err) { msg.textContent = err.message; msg.style.color = "var(--err)"; }
      }, 250);
    };
    if ($("#a-cfg")) $("#a-cfg").onclick = () => { localStorage.removeItem("srk_cfg"); renderSetup(); };
    if ($("#a-kiosk")) $("#a-kiosk").onclick = renderKioskLogin;
    $("#a-go").onclick = async () => {
      const email = $("#a-email").value.trim().toLowerCase();
      const pass = $("#a-pass").value;
      if (!email || !pass) return toast("Isi e-mel dan kata laluan", "err");
      const b = $("#a-go"); b.disabled = true;
      try {
        if (mode === "signup") {
          const name = $("#a-name").value.trim();
          if (!name) { b.disabled = false; return toast("Isi nama penuh", "err"); }
          let meta;
          if (IS_HR) {
            const co = $("#a-co").value.trim();
            if (!co) { b.disabled = false; return toast("Isi nama syarikat", "err"); }
            meta = { mode: "hr", name, company_name: co };
          } else {
            const code = $("#a-inv").value.trim().toUpperCase();
            if (code.length !== 6) { b.disabled = false; return toast("Isi kod jemputan 6 aksara daripada HR", "err"); }
            if (invOk !== code) {
              const nm = await S.sb.rpc("check_invite", { p_code: code });
              if (!nm) { b.disabled = false; return toast("Kod jemputan tidak sah. Minta kod terkini daripada HR.", "err"); }
            }
            meta = { mode: "staff", name, staff_no: $("#a-no").value.trim(), invite_code: code };
          }
          const r = await S.sb.signUp(email, pass, meta);
          if (!r || !r.access_token) {
            b.disabled = false;
            return openModal(`<h2>Sahkan e-mel anda</h2><p class="muted">Kami telah hantar pautan pengesahan ke <b>${esc(email)}</b>. Klik pautan itu, kemudian kembali dan log masuk.</p><button class="btn mt" onclick="document.dispatchEvent(new Event('closemodal'))">Faham</button>`, () => renderAuth("login"));
          }
        } else {
          await S.sb.signIn(email, pass);
        }
        loadMe();
      } catch (e) {
        toast(e.message, "err"); b.disabled = false;
      }
    };
  }
  document.addEventListener("closemodal", closeModal);

  // ===================================================================
  //  Muat profil
  // ===================================================================
  async function loadMe() {
    stopTimers();
    app.innerHTML = `<div class="auth"><div class="spin"></div></div>`;
    try {
      const uid = S.sb.user.id;
      const me = await S.sb.select("profiles", `id=eq.${uid}&select=*`);
      S.me = me[0];
      if (!S.me) throw new Error("Profil tidak dijumpai. Pastikan setup.sql telah dijalankan.");
      const co = await S.sb.select("companies", `id=eq.${S.me.company_id}&select=*`);
      S.settings = co[0] || {};
      if (isKiosk()) {
        if (S.me.role !== "admin" || !S.me.active) {
          localStorage.removeItem(KIOSK_KEY); await S.sb.signOut(); S.me = null;
          toast("Mod Kiosk perlukan akaun HR. Log masuk dengan e-mel HR.", "err");
          return renderKioskLogin();
        }
        unblackout();
        return renderKiosk();
      }
      if (!S.me.active) return renderBlocked("pending");
      if (isLockedForMe()) return renderLocked();
      unblackout();
      watchLock();
      if (canPunch) {
        const r = await S.sb.rpc("bind_device", { p_device: deviceId() });
        S.deviceStatus = r;
        if (r === "mismatch") return renderBlocked("device");
      }
      if (IS_HR) {
        if (S.me.role !== "admin") return renderBlocked("nothr");
        go(S.tab || "today");
      } else renderStaff();
    } catch (e) {
      if (e.status === 401 || /JWT|sesi/i.test(e.message)) { await S.sb.signOut(); return renderAuth(); }
      app.innerHTML = `
        <div class="auth center">
          <div class="big-ico err">${I.x}</div>
          <h1 style="font-size:20px">Tak dapat muat data</h1>
          <p class="lead">${esc(e.message)}</p>
          <button class="btn" id="r-retry">Cuba lagi</button>
          <button class="btn ghost mt" id="r-out">Log keluar</button>
        </div>`;
      $("#r-retry").onclick = loadMe;
      $("#r-out").onclick = logout;
    }
  }

  function renderBlocked(kind) {
    if (kind === "nothr") {
      app.innerHTML = `
        <div class="auth center">
          <div class="big-ico">${I.lock}</div>
          <h1 style="font-size:21px">Bukan akaun HR</h1>
          <p class="lead">Akaun <b>${esc(S.me.email)}</b> ialah akaun pekerja. Sila guna app <b>ClockIn</b> untuk punch.</p>
          <button class="btn" id="b-out">Log keluar</button>
        </div>`;
      $("#b-out").onclick = logout;
      return;
    }
    const pending = kind === "pending";
    app.innerHTML = `
      <div class="auth center">
        <div class="big-ico">${pending ? I.lock : I.phone}</div>
        <h1 style="font-size:21px">${pending ? "Akaun tidak aktif" : "Telefon tidak dikenali"}</h1>
        <p class="lead">${pending
          ? `Hai ${esc(S.me.name)}, akaun anda telah dinyahaktifkan oleh HR. Hubungi HR syarikat anda.`
          : "Akaun ini telah diikat pada telefon lain. Minta HR tekan <b>Reset telefon</b> pada akaun anda, kemudian tekan Semak semula."}</p>
        <button class="btn" id="b-re">Semak semula</button>
        <button class="btn ghost mt" id="b-out">Log keluar</button>
      </div>`;
    $("#b-re").onclick = loadMe;
    $("#b-out").onclick = logout;
  }

  async function logout() {
    stopTimers();
    localStorage.removeItem(KIOSK_KEY);
    keepAwake(false);
    await S.sb.signOut();
    S.me = null; S.tab = "today";
    renderAuth();
  }

  // ===================================================================
  //  Data bantu
  // ===================================================================
  async function fetchAttendance({ from, to, userId, limit = 5000 }) {
    let q = `select=*,profiles(name,staff_no)&order=ts.asc&limit=${limit}`;
    if (from) q += `&ts=gte.${encodeURIComponent(from.toISOString())}`;
    if (to) q += `&ts=lt.${encodeURIComponent(to.toISOString())}`;
    if (userId) q += `&user_id=eq.${userId}`;
    return S.sb.select("attendance", q);
  }

  // Ringkasan harian: setiap (pekerja, hari) → masuk pertama, keluar terakhir, jam, lewat
  function summarize(rows) {
    const st = S.settings || {};
    const ws = minutesOf(st.work_start || "09:00"), we = minutesOf(st.work_end || "18:00");
    const map = new Map();
    for (const r of rows) {
      const d = new Date(r.ts);
      const k = r.user_id + "|" + dateKey(d);
      if (!map.has(k)) map.set(k, { user_id: r.user_id, date: dateKey(d), name: r.profiles?.name || "", staff_no: r.profiles?.staff_no || "", rows: [] });
      map.get(k).rows.push(r);
    }
    const out = [];
    for (const g of map.values()) {
      g.rows.sort((a, b) => new Date(a.ts) - new Date(b.ts));
      const ins = g.rows.filter((r) => r.type === "in"), outs = g.rows.filter((r) => r.type === "out");
      g.in = ins[0] || null;
      g.out = outs.length ? outs[outs.length - 1] : null;
      if (g.out && g.in && new Date(g.out.ts) < new Date(g.in.ts)) g.out = null;
      // jam kerja = jumlah pasangan masuk→keluar
      let mins = 0, open = null, any = false;
      for (const r of g.rows) {
        if (r.type === "in" && !open) open = new Date(r.ts);
        else if (r.type === "out" && open) { mins += (new Date(r.ts) - open) / 60000; open = null; any = true; }
      }
      g.openIn = open && g.date === dateKey(new Date()) ? open : null;   // sedang bekerja sekarang
      g.grossDone = mins;
      // rehat = pasangan keluar rehat → habis rehat (rehat yang belum tamat dikira hingga sekarang)
      // had rehat ialah JUMLAH sehari: setiap rehat dapat baki daripada had
      let brk = 0, bOpenRow = null;
      g.breaks = [];
      for (const r of g.rows) {
        if (r.type === "break_out" && !bOpenRow) bOpenRow = r;
        else if (r.type === "break_in" && bOpenRow) {
          const m = (new Date(r.ts) - new Date(bOpenRow.ts)) / 60000;
          g.breaks.push({ out: bOpenRow, in: r, min: m, over: Math.max(0, m - Math.max(0, breakLimit() - brk)), reason: r.reason || "" });
          brk += m; bOpenRow = null;
        }
      }
      g.breakDone = brk;   // rehat yang sudah selesai
      g.onBreak = !!bOpenRow && g.date === dateKey(new Date());
      g.breakStart = g.onBreak ? new Date(bOpenRow.ts) : null;
      if (g.onBreak) {
        const m = (Date.now() - g.breakStart) / 60000;
        g.breaks.push({ out: bOpenRow, in: null, min: m, over: Math.max(0, m - Math.max(0, breakLimit() - brk)), reason: "", ongoing: true });
        brk += m;
      }
      g.breakMin = g.breaks.length ? brk : null;
      g.breakOver = Math.round(g.breaks.reduce((a, b) => a + b.over, 0));
      g.breakReasons = g.breaks.filter((b) => b.reason).map((b) => b.reason);
      g.breakOuts = g.rows.filter((r) => r.type === "break_out");
      g.breakIns = g.rows.filter((r) => r.type === "break_in");
      // jam kerja: termasuk rehat = masuk→keluar; tidak termasuk = tolak rehat
      g.minutes = any ? Math.max(0, inclBreak() ? mins : mins - (brk && !g.onBreak ? brk : 0)) : null;
      g.shortMin = g.otMin = null;
      if (useDaily() && g.minutes != null && g.out) {
        g.shortMin = Math.max(0, Math.round(dailyMin() - g.minutes));
        g.otMin = Math.max(0, Math.round(g.minutes - dailyMin()));
      }
      g.lateMin = g.earlyMin = null;
      if (useWH()) {
        if (g.in) { const d = new Date(g.in.ts); g.lateMin = Math.max(0, d.getHours() * 60 + d.getMinutes() - ws); }
        if (g.out) { const d = new Date(g.out.ts); g.earlyMin = Math.max(0, we - (d.getHours() * 60 + d.getMinutes())); }
      }
      out.push(g);
    }
    out.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? 1 : -1));
    return out;
  }

  function statusBadges(g) {
    const b = [];
    if (!g.in) b.push(`<span class="badge b-err">Tiada mula kerja</span>`);
    else if (!useWH()) b.push(`<span class="badge b-ok">Hadir</span>`);
    else if (g.lateMin > 0) b.push(`<span class="badge b-warn">Lewat ${g.lateMin}m</span>`);
    else b.push(`<span class="badge b-ok">Tepat masa</span>`);
    if (g.out && g.earlyMin > 0) b.push(`<span class="badge b-warn">Balik awal ${g.earlyMin}m</span>`);
    if (g.shortMin > 0) b.push(`<span class="badge b-warn">Kurang ${fmtDur(g.shortMin)}</span>`);
    else if (g.otMin > 0) b.push(`<span class="badge b-brand">Lebih masa ${fmtDur(g.otMin)}</span>`);
    else if (g.shortMin === 0) b.push(`<span class="badge b-ok">Cukup jam</span>`);
    if (g.breakMin != null) {
      const t = `${g.onBreak ? "Sedang rehat" : "Rehat"} ${fmtDur(g.breakMin)}`;
      b.push(g.breakOver ? `<span class="badge b-err">${t} (lebih ${g.breakOver}m)</span>` : `<span class="badge ${g.onBreak ? "b-brand" : "b-mute"}">${t}</span>`);
      if (g.breakReasons && g.breakReasons.length) b.push(`<span class="badge b-mute">📝 ada alasan</span>`);
    }
    return b.join(" ");
  }

  // ===================================================================
  //  Skrin pekerja (punch)
  // ===================================================================
  function shell({ title, sub, body, tabs, right, back, hero }) {
    app.innerHTML = `
      <div class="screen">
        <div class="topbar ${hero ? "hero" : ""}"><div class="row">
          ${back ? `<button class="icon-btn" id="t-back" aria-label="Kembali"><svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg></button>` : ""}
          <div class="grow"><div class="co">${esc(sub)}</div><div class="who">${esc(title)}</div>${hero ? `<div class="hero-date">${esc(hero)}</div>` : ""}</div>
          ${!IS_HR && S.me ? `<button class="icon-btn bell-btn" id="t-bell" aria-label="Notis">${I.bell}<span class="bell-dot hidden" id="bell-dot"></span></button>` : ""}
          ${right || `<button class="icon-btn" id="t-out" aria-label="Log keluar">${I.out}</button>`}
        </div></div>
        ${IS_HR && S.settings && S.settings.app_locked ? `<div class="lockbar">🔒 App pekerja sedang <b>DISEKAT</b><button id="lb-open">Buka semula</button></div>` : ""}
        <div class="content ${tabs ? "" : "no-tabs"}" id="content">${body}</div>
        ${tabs || ""}
      </div>`;
    const o = $("#t-out");
    if (o) o.onclick = () => confirmBox("Log keluar?", "Anda perlu log masuk semula untuk punch.", "Log keluar", logout);
    if ($("#t-bell")) $("#t-bell").onclick = () => openNoticeList();
    if ($("#lb-open")) $("#lb-open").onclick = () => unlockApp();
    if ($("#t-back")) $("#t-back").onclick = back;
  }

  // ===================================================================
  //  Notis (pekerja)
  // ===================================================================
  async function loadNotices() {
    try {
      const [list, reads] = await Promise.all([
        S.sb.select("notices", "select=*&order=created_at.desc&limit=30"),
        S.sb.select("notice_reads", `select=notice_id&user_id=eq.${S.me.id}`),
      ]);
      const done = new Set(reads.map((r) => r.notice_id));
      S.notices = list.map((n) => ({ ...n, read: done.has(n.id) }));
    } catch (_) { S.notices = S.notices || []; }
    const unread = S.notices.filter((n) => !n.read).length;
    const d = $("#bell-dot");
    if (d) { d.textContent = unread > 9 ? "9+" : unread; d.classList.toggle("hidden", !unread); }
    return S.notices;
  }
  async function markRead(ids) {
    if (!ids.length) return;
    try { await S.sb.insertIgnore("notice_reads", ids.map((id) => ({ notice_id: id })), "notice_id,user_id"); } catch (_) {}
    (S.notices || []).forEach((n) => { if (ids.includes(n.id)) n.read = true; });
    const unread = (S.notices || []).filter((n) => !n.read).length;
    const d = $("#bell-dot"); if (d) { d.textContent = unread; d.classList.toggle("hidden", !unread); }
  }
  const noticeHtml = (n) => `
    <div class="notice ${n.important ? "imp" : ""}">
      <div class="flex between"><b>${esc(n.title)}</b>${n.important ? '<span class="badge b-err">Penting</span>' : ""}</div>
      ${n.body ? `<div class="nb">${esc(n.body).replace(/\n/g, "<br>")}</div>` : ""}
      <div class="small muted">${fmtDateShort(new Date(n.created_at))} · ${fmtTime(new Date(n.created_at))}</div>
    </div>`;
  // notis penting yang belum dibaca → popup satu demi satu
  function popupImportant(after) {
    const n = (S.notices || []).find((x) => x.important && !x.read);
    if (!n || !$("#modal").classList.contains("hidden")) return after && after();
    S.modalLocked = true;
    openModal(`<div class="center"><div class="big-ico" style="background:var(--err-l)">${I.bell.replace("<svg", '<svg style="fill:var(--err)"')}</div>
      <div class="small" style="color:var(--err);font-weight:800;letter-spacing:.05em">NOTIS PENTING DARIPADA HR</div></div>
      ${noticeHtml(n)}<button class="btn mt" id="nt-ok">Faham</button>`, () => { S.modalLocked = false; });
    $("#nt-ok").onclick = async () => { S.modalLocked = false; closeModal(); await markRead([n.id]); popupImportant(after); };
  }
  async function openNoticeList() {
    openModal(`<h2>Notis daripada HR</h2><div id="nt-list"><div class="spin"></div></div><button class="btn ghost mt" id="nt-close">Tutup</button>`);
    $("#nt-close").onclick = closeModal;
    const list = await loadNotices();
    const box = $("#nt-list"); if (!box) return;
    box.innerHTML = list.length ? list.map((n) => `<div class="${n.read ? "" : "unread"}">${noticeHtml(n)}</div>`).join("") : `<div class="empty">Tiada notis.</div>`;
    markRead(list.filter((n) => !n.read).map((n) => n.id));
  }

  // ===================================================================
  //  Sekat app pekerja
  // ===================================================================
  function renderLocked() {
    stopTimers();
    syncMonitor("stop");
    closeModal();
    document.body.classList.add("blackout");
    app.innerHTML = "";
    if (isAndroid && window.AndroidBridge.setBarsColor) window.AndroidBridge.setBarsColor("#000000");
    // semak setiap 15 saat — bila HR buka semula, app kembali seperti biasa
    clearInterval(S.lockPoll);
    S.lockPoll = setInterval(async () => {
      try {
        const co = await S.sb.select("companies", `id=eq.${S.me.company_id}&select=app_locked`);
        if (co[0] && !co[0].app_locked) { unblackout(); loadMe(); }
      } catch (_) {}
    }, 15000);
  }
  function unblackout() {
    clearInterval(S.lockPoll); S.lockPoll = null;
    if (document.body.classList.contains("blackout")) {
      document.body.classList.remove("blackout");
      if (isAndroid && window.AndroidBridge.setBarsColor) window.AndroidBridge.setBarsColor("");
    }
  }
  // app pekerja yang sedang dibuka: semak sekatan setiap 20 saat
  function watchLock() {
    clearInterval(S.lockWatch);
    if (IS_HR) return;
    S.lockWatch = setInterval(async () => {
      if (!S.me || S.me.role === "admin" || document.body.classList.contains("blackout")) return;
      try {
        const co = await S.sb.select("companies", `id=eq.${S.me.company_id}&select=app_locked`);
        if (co[0] && co[0].app_locked) { S.settings.app_locked = true; renderLocked(); }
      } catch (_) {}
    }, 20000);
  }
  const isLockedForMe = () => !IS_HR && S.settings && S.settings.app_locked && S.me && S.me.role !== "admin";

  async function setLock(locked, message) {
    const r = await guard(() => S.sb.update("companies", `id=eq.${S.me.company_id}`, { app_locked: locked, lock_message: locked ? message : null }));
    S.settings = r[0] || Object.assign(S.settings, { app_locked: locked, lock_message: message });
    toast(locked ? "Semua pekerja telah disekat" : "App pekerja dibuka semula", "ok");
    go(S.tab);
  }
  function lockApp() {
    openModal(`<div class="center"><div class="big-ico err">${I.lock}</div><h2>Sekat semua pekerja?</h2></div>
      <div class="warnbox">
        <b>⚠️ AMARAN</b>
        <ul>
          <li>App semua pekerja akan terus jadi <b>skrin hitam kosong</b>.</li>
          <li>Pekerja <b>tidak boleh punch</b> — termasuk yang sedang bekerja atau berehat.</li>
          <li>App kembali seperti biasa sebaik sahaja anda tekan <b>Buka semula</b>.</li>
        </ul>
      </div>
      <div class="grid2 mt"><button class="btn ghost" id="lk-no">Batal</button><button class="btn" id="lk-yes" style="background:var(--err)">🔒 Ya, sekat</button></div>`);
    $("#lk-no").onclick = closeModal;
    $("#lk-yes").onclick = async () => { closeModal(); try { await setLock(true, null); } catch (_) {} };
  }
  function unlockApp() {
    confirmBox("Buka semula app pekerja?", "Semua pekerja akan dapat membuka app dan punch seperti biasa.", "Buka semula", () => setLock(false, null).catch(() => {}));
  }

  function confirmBox(title, text, okLabel, onOk, danger) {
    openModal(`<h2>${esc(title)}</h2><p class="muted">${text}</p>
      <div class="grid2 mt"><button class="btn ghost" id="cf-no">Batal</button><button class="btn ${danger ? "danger" : ""}" id="cf-yes">${esc(okLabel)}</button></div>`);
    $("#cf-no").onclick = closeModal;
    $("#cf-yes").onclick = () => { closeModal(); onOk(); };
  }

  function renderStaff() {
    stopTimers();
    shell({ title: S.me.name || "Pekerja", sub: S.settings.company_name || APP_NAME, body: `<div id="punch-area"><div class="spin"></div></div>` });
    renderPunchArea($("#punch-area"));
    loadNotices().then(() => setTimeout(() => popupImportant(), 600));
  }

  async function renderPunchArea(el) {
    clearInterval(S.clockTimer); S.clockTimer = null;
    const now = new Date();
    let rows = [];
    try {
      const [r, st, sc] = await guard(() => Promise.all([
        fetchAttendance({ from: addDays(startOfDay(now), -30), userId: S.me.id, limit: 500 }),
        S.sb.select("companies", `id=eq.${S.me.company_id}&select=*`),   // sentiasa ambil tetapan terkini dari HR
        fetchSchedules(startOfDay(now), startOfDay(now), S.me.id).catch(() => []),
      ]));
      rows = r; S.mySchedToday = sc || [];
      if (st && st[0]) S.settings = st[0];
      if (isLockedForMe()) return renderLocked();
    } catch (_) { el.innerHTML = `<div class="empty">Tak dapat muat rekod. <br><br><button class="btn sm soft" id="pa-re">Cuba lagi</button></div>`; $("#pa-re").onclick = () => renderPunchArea(el); return; }
    if (!rows) return;
    const todayKey = dateKey(now);
    const todays = rows.filter((r) => dateKey(new Date(r.ts)) === todayKey);
    const last = todays[todays.length - 1];
    // in → (break_out → break_in)* → out
    const lt = last && last.type;
    const next = !lt || lt === "out" ? "in" : lt === "break_out" ? "break_in" : "out";

    const g = summarize(todays.map((r) => ({ ...r, profiles: { name: S.me.name } })))[0];
    const st = S.settings;
    const hasOffice = st.office_lat != null && st.office_lng != null;

    // keadaan semasa
    const state = !lt ? "idle" : lt === "out" ? "done" : lt === "break_out" ? "break" : "work";
    const sinceTxt = (r) => (r ? fmtTime(new Date(r.ts)) : "");
    const banner = {
      idle: { c: "b-mute", ic: I.today, t: "Belum mula kerja", s: "Tekan Mula Kerja bila sampai di tempat kerja" },
      work: { c: "b-ok", ic: I.fp, t: "Sedang bekerja", s: `Mula ${sinceTxt(g && (g.openIn ? { ts: g.openIn } : g.in))}` },
      break: { c: "b-warn", ic: I.cup, t: "Sedang rehat", s: `Mula rehat ${sinceTxt(last)}` },
      done: { c: "b-brand", ic: I.ok, t: "Kerja tamat hari ini", s: `Tamat kerja ${sinceTxt(last)} · terima kasih!` },
    }[state];
    const ICON = { in: "▶", out: "■", break_out: "☕", break_in: "↩" };
    const timeline = todays.map((r, i) => {
      let extra = "";
      if (r.type === "break_in") {
        const prev = todays.slice(0, i).reverse().find((x) => x.type === "break_out");
        if (prev) {
          const m = (new Date(r.ts) - new Date(prev.ts)) / 60000;
          const allow = Math.max(0, breakLimit() - breakUsedMin(todays.slice(0, todays.indexOf(prev)))), over = m > allow;
          extra = `<span class="badge ${over ? "b-err" : "b-ok"}">${Math.round(m)} minit${over ? " · lebih " + Math.round(m - allow) + "m" : ""}</span>`;
        }
      }
      return `<div class="tl-item tl-${r.type}"><span class="tl-dot">${ICON[r.type]}</span><b>${fmtTime(new Date(r.ts))}</b><span>${TYPE[r.type].done}</span>${extra}
        ${r.reason ? `<div class="small" style="color:#7F1D1D;margin:2px 0 0 36px">📝 ${esc(r.reason)}</div>` : ""}</div>`;
    }).join("");

    el.innerHTML = `
      <div class="card">
        <div class="status ${banner.c}" id="st-box">${banner.ic}<div class="grow"><b>${banner.t}</b><div id="st-sub">${banner.s}</div></div>
          ${state === "work" || state === "break" ? `<div class="st-count"><div class="l" id="st-cl"></div><div class="n" id="st-cn">--:--:--</div></div>` : ""}</div>
        <div class="clock"><div class="t" id="clk">${fmtTime(now, true)}</div><div class="d">${fmtDate(now)}</div></div>
        ${state === "work" ? (canBreak(S.mySchedToday) ? `
          <div class="act2">
            <button class="act act-brk" id="act-brk">${I.cup}<b>Mula Rehat</b></button>
            <button class="act act-out" id="act-out">${I.out}<b>Tamat Kerja</b></button>
          </div>` : `
          <div class="act2" style="grid-template-columns:1fr"><button class="act act-out" id="act-out">${I.out}<b>Tamat Kerja</b></button></div>
          <p class="center small muted" style="margin:8px 0 0">Syif tunggal hari ini — tiada waktu rehat</p>`)
        : `<div class="punch-wrap"><button class="punch ${state === "break" ? "brk" : ""}" id="punch-btn">${I.fp}<b>${state === "break" ? "Tamat Rehat" : "Mula Kerja"}</b></button></div>
`}
        ${state === "work" && monitorOn() ? `<p class="center small" style="margin:10px 0 0;color:var(--brand)">📍 Lokasi dipantau — keluar kawasan lebih ${awayMin()} minit perlu tunjuk sebab</p>` : ""}
        <p class="center small muted" style="margin:10px 0 4px">
          ${canPunch ? (state === "done" ? "Perlu sambung kerja? Tekan Mula Kerja semula" : (isWeb ? "Tekan butang, kemudian ambil gambar & sahkan lokasi" : "Tekan butang & imbas cap jari anda")) : "Punch hanya boleh dibuat dalam app Android"}
          ${useWH() ? `· Waktu kerja ${esc((st.work_start || "09:00").slice(0, 5))}–${esc((st.work_end || "18:00").slice(0, 5))}` : ""}
        </p>
        ${todays.length ? `<div class="sec-title" style="margin:16px 0 8px">Garis masa hari ini</div><div class="timeline">${timeline}</div>` : ""}
        <div class="grid2 mt">
          <div class="metric"><div class="k">Jam bekerja</div><div class="v" id="m-work">0j 00m</div></div>
          <div class="metric ${g && g.breakOver ? "bad" : ""}"><div class="k">Jumlah rehat${g && g.breakOver ? " · lebih had" : ""}</div><div class="v" id="m-brk">${g && g.breakMin != null ? fmtDur(g.breakMin) : "0j 00m"}</div></div>
        </div>
        ${useDaily() ? `<div class="mt"><div class="flex between small"><b>Sasaran ${fmtDur(dailyMin())}</b><span id="wk-txt"></span></div>
          <div class="bar"><div id="wk-bar"></div></div>
          <div class="small muted" style="margin-top:4px">${inclBreak() ? "Termasuk rehat" : "Tidak termasuk rehat"}</div></div>` : ""}
      </div>
      <div class="card" id="loc-card">
        ${hasOffice ? `
          <div class="flex between">
            <div class="flex">${I.pin.replace("<svg", '<svg width="22" height="22" fill="var(--brand)"')}<div><b>Lokasi pejabat</b><div class="small muted">Radius dibenarkan: ${st.radius_m} m</div></div></div>
            <button class="btn sm soft" id="loc-chk">Semak</button>
          </div>
          <div id="loc-res" class="small muted" style="margin-top:10px">Tekan Semak untuk lihat jarak anda dari pejabat.</div>`
        : `<div class="small muted center">⚠️ Lokasi pejabat belum ditetapkan oleh HR — punch dibenarkan dari mana-mana.</div>`}
      </div>
      <div id="my-sched"></div>
      <div class="sec-title">Sejarah 30 hari</div>
      <div id="hist"></div>`;
    renderMySchedule($("#my-sched"));

    const setCount = (label, val, cls) => {
      const l = $("#st-cl"), n = $("#st-cn"), box = $("#st-box");
      if (!l || !n) return;
      l.textContent = label; n.textContent = val;
      if (cls && box) box.className = "status " + cls;
    };
    const tickBreak = () => {
      if (state !== "break" || !g || !g.breakStart) return;
      const left = breakAllow() * 60 - (Date.now() - g.breakStart) / 1000;
      if (left > 300) setCount("Baki masa rehat", hms(left), "b-warn");
      else if (left > 0) setCount("⏰ Hampir tamat", hms(left), "b-warn pulse");
      else setCount("LEWAT — tekan Tamat Rehat", "+" + hms(-left), "b-err pulse");
    };
    const tickWork = () => {
      let m = g ? g.grossDone : 0;
      if (g && g.openIn) m += (Date.now() - g.openIn) / 60000;
      if (g && !inclBreak()) m -= g.breakDone + (g.onBreak ? (Date.now() - g.breakStart) / 60000 : 0);
      m = Math.max(0, m);
      const mw = $("#m-work"); if (mw) mw.textContent = fmtDur(m);
      if (state === "work") {
        if (useDaily()) {
          const left = (dailyMin() - m) * 60;
          if (left > 0) setCount("Baki masa kerja", hms(left), "b-ok");
          else setCount("✓ Cukup jam · lebih masa", "+" + hms(-left), "b-brand");
        } else setCount("Masa bekerja", hms(m * 60), "b-ok");
      }
      const mb = $("#m-brk"); if (mb && g && g.onBreak) mb.textContent = fmtDur(g.breakDone + (Date.now() - g.breakStart) / 60000);
      const tx = $("#wk-txt"), bar = $("#wk-bar");
      if (!tx || !bar) return;
      const pct = Math.min(100, (m / dailyMin()) * 100);
      bar.style.width = pct + "%";
      bar.className = m >= dailyMin() ? "done" : "";
      tx.innerHTML = m >= dailyMin() ? `<b style="color:var(--ok)">${fmtDur(m)} ✓</b>` : `${fmtDur(m)} · baki ${fmtDur(dailyMin() - m)}`;
    };
    S.breakUsed = g ? g.breakDone : 0;
    tickWork();
    tickBreak();
    if (g && g.onBreak) scheduleBreakReminders(g.breakStart.getTime()); else S.breakStartedAt = null;
    syncMonitor(state);
    if (pendingAway().length) setTimeout(() => askAwayReasons(reload), 300);
    clearInterval(S.clockTimer);   // hentikan pemasa skrin lama supaya tidak bertindih
    S.clockTimer = setInterval(() => { const c = $("#clk"); if (c) c.textContent = fmtTime(new Date(), true); tickBreak(); tickWork(); }, 1000);
    const need = () => { if (!canPunch) { toast("Sila guna app Android untuk punch", "err"); return false; } return true; };
    const reload = () => renderPunchArea(el);
    if ($("#act-brk")) $("#act-brk").onclick = () => {
      if (!need()) return;
      if (isAndroid && window.AndroidBridge.requestNotifications) window.AndroidBridge.requestNotifications();
      punchFlow("break_out", reload);
    };
    if ($("#act-out")) $("#act-out").onclick = () => {
      if (!need()) return;
      const worked = $("#m-work") ? $("#m-work").textContent : "";
      confirmBox("Tamat kerja sekarang?", `Anda akan direkod <b>tamat kerja</b> pada ${fmtTime(new Date())}.<br>Jam bekerja hari ini: <b>${worked}</b>.<br><br>Jika anda hanya mahu berehat, tekan <b>Mula Rehat</b>.`,
        "Ya, tamat kerja", () => punchFlow("out", reload), true);
    };
    const chk = $("#loc-chk");
    const checkLoc = () => {
      const res = $("#loc-res");
      if (!res || !navigator.geolocation) return;
      res.innerHTML = "Mengesan lokasi...";
      navigator.geolocation.getCurrentPosition((p) => {
        const d = distance(st.office_lat, st.office_lng, p.coords.latitude, p.coords.longitude);
        const ok = d <= st.radius_m;
        if (!$("#loc-res")) return;
        $("#loc-res").innerHTML = `<span class="badge ${ok ? "b-ok" : "b-err"}">${ok ? "Dalam kawasan" : "Luar kawasan"}</span>
          Anda <b>${Math.round(d)} m</b> dari pejabat · GPS ±${Math.round(p.coords.accuracy)} m`;
      }, (e) => { if ($("#loc-res")) $("#loc-res").textContent = e.code === 1 ? "Kebenaran lokasi ditolak." : "Lokasi tidak dapat dikesan. Hidupkan GPS."; },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    };
    if (chk) { chk.onclick = checkLoc; if (canPunch) checkLoc(); }
    if ($("#punch-btn")) $("#punch-btn").onclick = () => { if (need()) punchFlow(next, reload); };

    const days = summarize(rows.map((r) => ({ ...r, profiles: { name: S.me.name } })));
    $("#hist").innerHTML = days.length
      ? `<div class="list">${days.map((d) => `
          <div class="item">
            <div class="grow"><div class="t1">${fmtDateShort(parseKey(d.date))}</div><div class="t2">${statusBadges(d)}</div></div>
            <div class="times"><b>${d.in ? fmtTime(new Date(d.in.ts)) : "--:--"}</b> → <b>${d.out ? fmtTime(new Date(d.out.ts)) : "--:--"}</b><div class="muted">${fmtDur(d.minutes)} kerja</div></div>
          </div>`).join("")}</div>`
      : `<div class="list"><div class="empty">Belum ada rekod.</div></div>`;
  }

  async function renderMySchedule(box) {
    if (!box) return;
    const mon = weekStart(new Date());
    let rows;
    try { rows = await fetchSchedules(mon, addDays(mon, 6), S.me.id); } catch (_) { return; }
    if (!rows || !rows.length || !box.isConnected) return;
    const today = dateKey(new Date());
    box.innerHTML = `<div class="sec-title">Jadual saya minggu ini</div><div class="list">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
      const d = addDays(mon, i), k = dateKey(d);
      const rs = rows.filter((r) => r.work_date === k);
      const off = rs.some((r) => r.off), work = rs.filter((r) => !r.off);
      const ds = dayShift(work);
      const txt = off ? '<span class="badge b-warn">Cuti</span>' : ds ? `<div><b>${esc(ds.time)}</b> <span class="muted">${esc(ds.label)}</span></div>${ds.stations.length ? `<div class="muted">${esc(ds.stations.join(", "))}${ds.notes.length ? ` (${esc(ds.notes.join(", "))})` : ""}</div>` : ""}` : '<span class="muted">—</span>';
      return `<div class="item ${k === today ? "sched-today" : ""}"><div style="width:62px;flex:none"><b>${HARI[d.getDay()].slice(0, 3)}</b><div class="small muted">${d.getDate()} ${BULAN[d.getMonth()]}</div></div><div class="grow small">${txt}</div></div>`;
    }).join("")}</div>`;
  }

  // ===================================================================
  //  Aliran punch: cap jari → GPS → selfie → hantar
  // ===================================================================
  function syncMonitor(state) {
    if (!isAndroid || !window.AndroidBridge.startMonitor) return;
    const st = S.settings;
    if (monitorOn() && state === "work") window.AndroidBridge.startMonitor(st.office_lat, st.office_lng, st.radius_m, awayMin());
    else window.AndroidBridge.stopMonitor();
  }
  function pendingAway() {
    if (!isAndroid || !window.AndroidBridge.getAwayEvents) return [];
    try { return JSON.parse(window.AndroidBridge.getAwayEvents()) || []; } catch (_) { return []; }
  }
  // Paksa pekerja tulis sebab bagi setiap peristiwa luar kawasan
  function askAwayReasons(onDone) {
    const list = pendingAway();
    if (!list.length) return onDone && onDone();
    const ev = list[0];
    const start = new Date(ev.start), end = ev.end ? new Date(ev.end) : null;
    const mins = Math.max(1, Math.round(((end || new Date()) - start) / 60000));
    S.modalLocked = true;
    openModal(`<div class="center"><div class="big-ico err">${I.pin}</div>
        <h2>Anda keluar dari kawasan kerja</h2>
        <p class="muted" style="margin:6px 0 0">${fmtDateShort(start)} · <b>${fmtTime(start)} → ${end ? fmtTime(end) : "sekarang"}</b> (${mins} minit)<br>
        Sejauh <b>${ev.maxd} m</b> dari pejabat (had ${S.settings.radius_m} m)</p></div>
      ${list.length > 1 ? `<p class="small center" style="color:var(--err);margin:8px 0 0">${list.length} peristiwa perlu dijelaskan</p>` : ""}
      <label class="f">Sebab keluar dari kawasan kerja</label>
      <textarea class="in" id="aw-why" rows="4" style="resize:none" placeholder="Cth: Hantar barang kepada pelanggan, beli bekalan pejabat..."></textarea>
      <button class="btn mt" id="aw-go">Hantar sebab</button>
      <p class="small muted center" style="margin:10px 0 0">Sebab wajib diisi sebelum anda boleh punch.</p>`, () => { S.modalLocked = false; });
    $("#aw-go").onclick = async () => {
      const v = $("#aw-why").value.trim();
      if (v.length < 5) return toast("Sila tulis sebab yang jelas (sekurang-kurangnya 5 aksara)", "err");
      const b = $("#aw-go"); b.disabled = true; b.textContent = "Menghantar...";
      try {
        await S.sb.insert("away_events", {
          start_ts: start.toISOString(), end_ts: end ? end.toISOString() : null, minutes: mins,
          max_distance_m: ev.maxd, lat: ev.lat ?? null, lng: ev.lng ?? null, reason: v,
        });
        window.AndroidBridge.removeAwayEvent(ev.start);
        S.modalLocked = false; closeModal();
        toast("Sebab dihantar kepada HR", "ok");
        askAwayReasons(onDone);
      } catch (e) {
        b.disabled = false; b.textContent = "Hantar sebab";
        toast(e.message, "err");
      }
    };
  }

  function scheduleBreakReminders(startMs) {
    S.breakStartedAt = startMs;
    if (!isAndroid || !window.AndroidBridge.scheduleReminder) return;
    const end = startMs + breakAllow() * 60000;
    window.AndroidBridge.scheduleReminder(1, end - 5 * 60000, "⏰ Rehat tamat 5 minit lagi",
      `Masa rehat anda tamat pada ${fmtTime(new Date(end))}. Bersedia untuk tekan Tamat Rehat.`);
    window.AndroidBridge.scheduleReminder(2, end, "Masa rehat sudah tamat",
      `Sila tekan Tamat Rehat sekarang. Lewat lebih ${breakGrace()} minit perlu tunjuk sebab.`);
  }
  function cancelBreakReminders() {
    S.breakStartedAt = null;
    if (!isAndroid || !window.AndroidBridge.cancelReminder) return;
    window.AndroidBridge.cancelReminder(1); window.AndroidBridge.cancelReminder(2);
  }

  function punchFlow(type, done) {
    if (pendingAway().length) return askAwayReasons(() => punchFlow(type, done));
    const st = S.settings;
    const ctx = { type };
    // Habis rehat lewat > had + tempoh ihsan → wajib alasan
    let needReason = false;
    if (type === "break_in" && S.breakStartedAt) {
      const lateMin = (Date.now() - S.breakStartedAt) / 60000 - breakAllow();
      needReason = lateMin > breakGrace();
      ctx.lateMin = Math.round(lateMin);
    }
    // Cara pengesahan: cap jari → kunci skrin (PIN/corak/wajah) → tiada (wajib gambar)
    const allowAlt = st.allow_no_fingerprint !== false;
    let verify = "fingerprint";
    if (isAndroid) {
      const bs = window.AndroidBridge.biometricStatus();
      if (bs !== "ok" && allowAlt) {
        const cs = window.AndroidBridge.credentialStatus ? window.AndroidBridge.credentialStatus() : "none";
        verify = cs === "ok" ? "pin" : "none";
      } else if (bs !== "ok") verify = "blocked:" + bs;
    } else if (isWeb) verify = allowAlt ? "none" : "blocked:web";
    ctx.verify = verify;
    const needCam = st.require_selfie !== false || verify === "none";
    const steps = (needReason ? ["why"] : []).concat(["fp", "gps"]).concat(needCam ? ["cam"] : []).concat(["send"]);
    const label = TYPE[type].label;
    S.modalLocked = true;

    const frame = (i, inner) => `
      <div class="flex between"><h2>${label}</h2><button class="icon-btn" style="background:#F1F5F9;color:#334155" id="pf-x">${I.x.replace("<svg", '<svg width="20" height="20" fill="#334155"')}</button></div>
      <div class="steps">${steps.map((_, j) => `<div class="${j < i ? "done" : j === i ? "on" : ""}"></div>`).join("")}</div>
      ${inner}`;
    const show = (i, inner) => {
      openModal(frame(i, inner), () => { S.modalLocked = false; });
      $("#pf-x").onclick = () => { S.modalLocked = false; closeModal(); };
    };
    const fail = (i, title, msg, retry, extra) => {
      show(i, `<div class="center"><div class="big-ico err">${I.x}</div><h3 style="margin:0 0 6px">${esc(title)}</h3><p class="muted">${msg}</p></div>
        ${extra || ""}<button class="btn mt" id="pf-retry">Cuba lagi</button>`);
      $("#pf-retry").onclick = retry;
    };

    // --- 1. Cap jari ---
    function stepFp() {
      const i = steps.indexOf("fp");
      if (verify === "blocked:none_enrolled") {
        fail(i, "Cap jari belum didaftar", "Daftarkan cap jari anda dalam Tetapan telefon dahulu, kemudian cuba lagi.", stepFp,
          `<button class="btn soft mt" id="pf-set">Buka Tetapan</button>`);
        $("#pf-set").onclick = () => window.AndroidBridge.openFingerprintSettings();
        return;
      }
      if (verify === "blocked:web")
        return fail(i, "Cap jari diperlukan", "Syarikat anda mewajibkan cap jari. Sila punch guna app ClockIn di telefon Android.", stepFp);
      if (verify.startsWith("blocked"))
        return fail(i, "Cap jari diperlukan", "Syarikat anda mewajibkan cap jari, tetapi telefon ini tiada sensor cap jari. Hubungi HR.", stepFp);
      if (verify === "none") {
        // tiada cap jari & tiada kunci skrin — teruskan, gambar wajib
        show(i, `<div class="center"><div class="big-ico" style="background:var(--warn-l)">${I.lock.replace("<svg", '<svg style="fill:var(--warn)"')}</div>
          <h3 style="margin:0 0 6px">${isWeb ? "Punch melalui web" : "Telefon tanpa cap jari"}</h3>
          <p class="muted">${isWeb ? "Versi web tidak boleh imbas cap jari." : "Telefon ini tiada cap jari atau kunci skrin."} Anda perlu <b>ambil gambar</b> sebagai pengesahan. HR akan nampak rekod ini.</p></div>
          <button class="btn mt" id="pf-fp">Teruskan</button>
          ${isWeb ? "" : '<button class="btn soft mt" id="pf-set">Tetapkan kunci skrin telefon</button>'}`);
        $("#pf-fp").onclick = () => { ctx.bioAt = new Date(); stepGps(); };
        if ($("#pf-set")) $("#pf-set").onclick = () => window.AndroidBridge.openFingerprintSettings();
        return;
      }
      const isPin = verify === "pin";
      show(i, `<div class="center"><div class="big-ico">${isPin ? I.lock : I.fp}</div><h3 style="margin:0 0 6px">${isPin ? "Sahkan dengan kunci skrin" : "Imbas cap jari"}</h3>
        <p class="muted">${isPin ? "Masukkan PIN, corak atau kata laluan telefon anda (atau imbas wajah)." : "Letakkan jari anda pada sensor telefon."}</p></div>
        <button class="btn mt" id="pf-fp">${isPin ? "Sahkan sekarang" : "Imbas sekarang"}</button>`);
      const go = () => {
        window.__bioResult = (ok, msg) => {
          window.__bioResult = null;
          if (ok) { ctx.bioAt = new Date(); if (msg === "pin" || msg === "fingerprint") ctx.verify = msg; stepGps(); }
          else fail(i, isPin ? "Tidak disahkan" : "Cap jari tidak disahkan", esc(msg || "Dibatalkan"), stepFp);
        };
        if (isAndroid) {
          if (isPin && window.AndroidBridge.authenticateWith) window.AndroidBridge.authenticateWith(label, S.me.name || "", true);
          else window.AndroidBridge.authenticate(label, S.me.name || "");
        }
        else setTimeout(() => window.__bioResult(confirm("[MOD UJIAN] Anggap cap jari berjaya?"), "fingerprint"), 50);
      };
      $("#pf-fp").onclick = go;
      go();
    }

    // --- 2. Lokasi ---
    function stepGps() {
      const i = steps.indexOf("gps");
      show(i, `<div class="center"><div class="big-ico">${I.pin}</div><h3 style="margin:0 0 6px">Mendapatkan lokasi...</h3>
        <p class="muted">Pastikan GPS/Lokasi telefon dihidupkan.</p><div class="spin"></div></div>`);
      if (!navigator.geolocation) return fail(i, "Lokasi tidak disokong", "Peranti ini tidak menyokong GPS.", stepGps);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude: lat, longitude: lng, accuracy } = pos.coords;
          ctx.lat = lat; ctx.lng = lng; ctx.acc = accuracy;
          if (st.office_lat != null && st.office_lng != null) {
            const d = distance(st.office_lat, st.office_lng, lat, lng);
            ctx.dist = d;
            if (d > st.radius_m) {
              return fail(i, "Di luar kawasan pejabat",
                `Anda berada <b>${Math.round(d)} m</b> dari pejabat. Had dibenarkan ialah ${st.radius_m} m.<br><span class="small">Ketepatan GPS: ±${Math.round(accuracy)} m. Cuba ke kawasan lapang atau tunggu GPS stabil.</span>`,
                stepGps);
            }
          }
          if (steps.includes("cam")) stepCam(); else stepSend();
        },
        (err) => {
          const denied = err.code === 1;
          fail(i, denied ? "Kebenaran lokasi ditolak" : "Lokasi tidak dapat dikesan",
            denied ? "Benarkan akses Lokasi untuk app ini dalam Tetapan." : "Hidupkan GPS dan cuba di kawasan lapang.",
            stepGps, denied && isAndroid ? `<button class="btn soft mt" id="pf-set">Buka Tetapan App</button>` : "");
          if ($("#pf-set")) $("#pf-set").onclick = () => window.AndroidBridge.openAppSettings();
        },
        { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 }
      );
    }

    // --- 3. Gambar (kamera depan / belakang) ---
    async function stepCam() {
      const i = steps.indexOf("cam");
      const front = (S.camFacing || "user") === "user";
      show(i, `<h3 style="margin:0 0 10px">Ambil gambar</h3>
        <div class="cam ${front ? "" : "back"}"><video id="pf-v" playsinline autoplay muted></video>${front ? '<div class="oval"></div>' : ""}
          <button class="cam-flip" id="pf-flip">🔄 ${front ? "Kamera belakang" : "Kamera depan"}</button></div>
        <button class="btn mt" id="pf-snap">${I.cam.replace("<svg", '<svg width="20" height="20" fill="#fff"')} Ambil gambar</button>`);
      $("#pf-flip").onclick = () => { stopCamera(); S.camFacing = front ? "environment" : "user"; stepCam(); };
      try {
        S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: S.camFacing || "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
        $("#pf-v").srcObject = S.stream;
      } catch (e) {
        stopCamera();
        const denied = /NotAllowed|Permission/i.test(e.name + e.message);
        fail(i, "Kamera tidak dapat dibuka", denied ? "Benarkan akses Kamera untuk app ini dalam Tetapan." : esc(e.message), stepCam,
          denied && isAndroid ? `<button class="btn soft mt" id="pf-set">Buka Tetapan App</button>` : "");
        if ($("#pf-set")) $("#pf-set").onclick = () => window.AndroidBridge.openAppSettings();
        return;
      }
      $("#pf-snap").onclick = async () => {
        const v = $("#pf-v");
        if (!v.videoWidth) return toast("Kamera belum sedia", "err");
        ctx.photo = await captureSelfie(v, type, front);
        stopCamera();
        show(i, `<h3 style="margin:0 0 10px">Semak gambar</h3>
          <img class="selfie-full" src="${URL.createObjectURL(ctx.photo)}" />
          <div class="grid2 mt"><button class="btn ghost" id="pf-again">Ambil semula</button><button class="btn" id="pf-use">Hantar</button></div>`);
        $("#pf-again").onclick = stepCam;
        $("#pf-use").onclick = stepSend;
      };
    }

    // --- 4. Hantar ---
    async function stepSend() {
      const i = steps.indexOf("send");
      show(i, `<div class="center"><div class="spin"></div><h3 style="margin:0 0 6px">Merekod kehadiran...</h3><p class="muted">Jangan tutup app.</p></div>`);
      try {
        let path = null;
        if (ctx.photo) {
          const n = new Date();
          path = `${S.me.id}/${dateKey(n)}/${n.getTime()}_${type}.jpg`;
          await S.sb.upload("selfies", path, ctx.photo, "image/jpeg");
        }
        const res = await S.sb.insert("attendance", {
          type, lat: ctx.lat ?? null, lng: ctx.lng ?? null, accuracy_m: ctx.acc ?? null,
          selfie_path: path, device_id: deviceId(), verify: ctx.verify || "fingerprint",
          ...(ctx.reason ? { reason: ctx.reason } : {}),
        });
        if (type === "break_out") scheduleBreakReminders(new Date(res[0].ts).getTime());
        if (type === "break_in" || type === "out") cancelBreakReminders();
        syncMonitor(type === "in" || type === "break_in" ? "work" : "stop");
        const row = res[0];
        const t = new Date(row.ts);
        let note = "";
        if (type === "in" && useWH()) {
          const late = t.getHours() * 60 + t.getMinutes() - minutesOf(st.work_start);
          note = late > 0 ? `<span class="badge b-warn">Lewat ${late} minit</span>` : `<span class="badge b-ok">Tepat masa</span>`;
        }
        show(steps.length, `<div class="center"><div class="big-ico ok">${I.ok}</div>
          <h3 style="margin:0 0 4px">${TYPE[type].done} direkod</h3>
          <div style="font-size:38px;font-weight:800">${fmtTime(t, true)}</div>
          <p class="muted" style="margin:4px 0 8px">${fmtDate(t)}${row.distance_m != null ? ` · ${Math.round(row.distance_m)} m dari pejabat` : ""}</p>${note}</div>
          <button class="btn mt" id="pf-done">Selesai</button>`);
        $("#pf-x").remove();
        $("#pf-done").onclick = () => { S.modalLocked = false; closeModal(); done && done(); };
      } catch (e) {
        if (e.status === 401) { S.modalLocked = false; closeModal(); await S.sb.signOut(); return renderAuth(); }
        fail(i, "Gagal merekod", esc(e.message), stepSend);
      }
    }

    // --- 0. Alasan lewat balik rehat ---
    function stepWhy() {
      const i = steps.indexOf("why");
      show(i, `<div class="center"><div class="big-ico err">${I.lock}</div>
        <h3 style="margin:0 0 6px">Anda lewat ${ctx.lateMin} minit</h3>
        <p class="muted" style="margin:0">Had rehat ${breakLimit()} minit sehari. Sila nyatakan sebab anda lewat (tunjuk sebab).</p></div>
        <label class="f">Alasan</label>
        <textarea class="in" id="pf-why" rows="4" style="resize:none" placeholder="Cth: Kereta rosak, ke klinik, urusan bank...">${esc(ctx.reason || "")}</textarea>
        <button class="btn mt" id="pf-why-go">Teruskan</button>`);
      $("#pf-why-go").onclick = () => {
        const v = $("#pf-why").value.trim();
        if (v.length < 5) return toast("Sila tulis alasan yang jelas (sekurang-kurangnya 5 aksara)", "err");
        ctx.reason = v;
        stepFp();
      };
    }

    if (needReason) stepWhy(); else stepFp();
  }

  function stopCamera() {
    if (S.stream) { S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; }
  }

  function captureSelfie(video, type, mirror, who) {
    const W = 480, H = Math.round((W * 4) / 3);   // saiz kecil supaya jimat storan (~35 KB)
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    const vw = video.videoWidth, vh = video.videoHeight;
    const scale = Math.max(W / vw, H / vh);
    const dw = vw * scale, dh = vh * scale;
    g.save(); if (mirror) { g.translate(W, 0); g.scale(-1, 1); }   // kamera depan: cermin seperti di skrin
    g.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
    g.restore();
    // tera air: nama, jenis, masa
    const n = new Date();
    g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(0, H - 92, W, 92);
    g.fillStyle = "#fff"; g.font = "bold 26px sans-serif";
    g.fillText(`${TYPE[type].short} · ${fmtTime(n, true)}`, 18, H - 54);
    g.font = "20px sans-serif";
    g.fillText(`${(who || S.me.name || "").slice(0, 32)} · ${fmtDateShort(n)} ${n.getFullYear()}`, 18, H - 22);
    return new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.62));
  }

  // ===================================================================
  //  Mod Kiosk — satu peranti, semua staf pilih nama → selfie
  // ===================================================================
  function renderKioskLogin() {
    stopTimers();
    app.innerHTML = `
      <div class="auth">
        <div class="logo">🖥️</div>
        <h1>Mod Kiosk</h1>
        <p class="lead">Untuk telefon atau tablet di pejabat. Semua staf punch di peranti ini — pilih nama &amp; ambil selfie.</p>
        <div class="card">
          <div class="kiosk-note">Log masuk dengan <b>akaun HR</b> (sama seperti app ClockIn HR). Hanya perlu sekali.</div>
          <label class="f">E-mel HR</label><input class="in" id="k-email" type="email" autocomplete="email" autocapitalize="off" />
          <label class="f">Kata laluan</label><input class="in" id="k-pass" type="password" autocomplete="current-password" />
          <button class="btn mt" id="k-go">Aktifkan Mod Kiosk</button>
        </div>
        <button class="btn sm ghost" id="k-back" style="margin:8px auto 0;border:0">‹ Kembali ke log masuk staf</button>
      </div>`;
    $("#k-back").onclick = () => renderAuth();
    $("#k-go").onclick = async () => {
      const email = $("#k-email").value.trim().toLowerCase(), pass = $("#k-pass").value;
      if (!email || !pass) return toast("Isi e-mel dan kata laluan HR", "err");
      const b = $("#k-go"); b.disabled = true; b.textContent = "Menyemak...";
      try {
        await S.sb.signIn(email, pass);
        localStorage.setItem(KIOSK_KEY, "1");
        loadMe();
      } catch (e) { toast(e.message, "err"); b.disabled = false; b.textContent = "Aktifkan Mod Kiosk"; }
    };
  }

  const K_STATE = {
    idle: { t: "Belum mula", c: "ks-idle" }, work: { t: "Sedang bekerja", c: "ks-work" },
    break: { t: "Sedang rehat", c: "ks-break" }, done: { t: "Tamat kerja", c: "ks-done" },
  };
  const kState = (last) => !last ? "idle" : last.type === "out" ? "done" : last.type === "break_out" ? "break" : "work";

  function renderKiosk() {
    stopTimers();
    keepAwake(true);
    app.innerHTML = `
      <div class="kiosk">
        <div class="k-top">
          <div class="grow"><div class="k-co">${esc(S.settings.company_name || APP_NAME)}</div>
            <div class="k-clock" id="k-clk">${fmtTime(new Date(), true)}</div><div class="k-date" id="k-date">${fmtDate(new Date())}</div></div>
          <button class="icon-btn k-exit" id="k-exit" aria-label="Tetapan kiosk">${I.cog}</button>
        </div>
        <div class="k-search"><input class="in" id="k-q" placeholder="🔍  Cari nama anda..." autocomplete="off" /></div>
        <div class="k-hint">Tekan nama anda untuk punch</div>
        <div class="k-grid" id="k-grid"><div class="spin"></div></div>
      </div>`;
    S.clockTimer = setInterval(() => {
      const c = $("#k-clk"); if (c) c.textContent = fmtTime(new Date(), true);
      const d = $("#k-date"); if (d) d.textContent = fmtDate(new Date());
    }, 1000);
    $("#k-q").oninput = drawKiosk;
    $("#k-exit").onclick = kioskMenu;
    kioskLoad();
    S.kioskTimer = setInterval(() => { if ($("#modal").classList.contains("hidden")) kioskLoad(); }, 30000);
  }

  async function kioskLoad() {
    const today = startOfDay(new Date());
    try {
      const [people, rows, co, sch] = await Promise.all([
        S.sb.select("profiles", "active=eq.true&role=eq.staff&select=id,name,staff_no&order=name.asc"),
        S.sb.select("attendance", `select=id,user_id,type,ts&ts=gte.${encodeURIComponent(today.toISOString())}&order=ts.asc&limit=5000`),
        S.sb.select("companies", `id=eq.${S.me.company_id}&select=*`),
        fetchSchedules(today, today).catch(() => []),
      ]);
      S.kLeave = leaveMap(await fetchLeaves(today, today).catch(() => []));
      if (co && co[0]) S.settings = co[0];
      const sched = new Map();
      (sch || []).forEach((r) => { if (r.user_id) { if (!sched.has(r.user_id)) sched.set(r.user_id, []); sched.get(r.user_id).push(r); } });
      const last = new Map(), rowsBy = new Map();
      rows.forEach((r) => { last.set(r.user_id, r); if (!rowsBy.has(r.user_id)) rowsBy.set(r.user_id, []); rowsBy.get(r.user_id).push(r); });
      S.kiosk = { people, last, rowsBy, sched, day: dateKey(today) };
      drawKiosk();
    } catch (e) {
      if (e.status === 401) { await S.sb.signOut(); localStorage.removeItem(KIOSK_KEY); return renderKioskLogin(); }
      const g = $("#k-grid");
      if (g && !S.kiosk) { g.innerHTML = `<div class="empty">Tak dapat muat senarai staf.<br>${esc(e.message)}<br><br><button class="btn sm soft" id="k-re">Cuba lagi</button></div>`; $("#k-re").onclick = kioskLoad; }
    }
  }

  function drawKiosk() {
    const g = $("#k-grid");
    if (!g || !S.kiosk) return;
    const q = ($("#k-q") ? $("#k-q").value : "").trim().toLowerCase();
    // ada jadual hari ini → tunjuk staf yang bertugas sahaja (bukan cuti), + yang sedang bekerja/rehat
    const hasSched = S.kiosk.sched.size > 0;
    const onDuty = (p) => {
      const rs = S.kiosk.sched.get(p.id) || [];
      const st = kState(S.kiosk.last.get(p.id));
      if (st === "work" || st === "break") return true;
      if (S.kLeave && S.kLeave.has(p.id)) return false;
      if (rs.length && !rs.some((r) => r.off)) return true;
      return st === "work" || st === "break";
    };
    const filtered = hasSched && !S.kioskAll;
    const list = S.kiosk.people.filter((p) => (!filtered || onDuty(p)) && (!q || (p.name || "").toLowerCase().includes(q) || (p.staff_no || "").toLowerCase().includes(q)));
    const hint = $(".k-hint");
    if (hint) hint.textContent = filtered ? `Staf bertugas hari ini (${list.length}) · tekan nama anda` : "Tekan nama anda untuk punch";
    const more = hasSched ? `<button class="k-all" id="k-all">${S.kioskAll ? "Tunjuk staf bertugas hari ini sahaja" : "Nama tiada? Tunjuk semua staf"}</button>` : "";
    g.innerHTML = (list.length ? list.map((p) => {
      const st = K_STATE[kState(S.kiosk.last.get(p.id))];
      return `<button class="k-card" data-u="${p.id}"><div class="avatar">${esc(initials(p.name))}</div>
        <div class="k-name">${esc(p.name)}</div>${p.staff_no ? `<div class="k-no">${esc(p.staff_no)}</div>` : ""}
        <div class="k-st ${st.c}"><i></i>${st.t}</div>${kSchedTxt(p.id, true)}</button>`;
    }).join("") : `<div class="empty" style="grid-column:1/-1">${S.kiosk.people.length ? "Nama tidak dijumpai." : "Belum ada staf. HR boleh tambah staf dalam app ClockIn HR → tab Pekerja."}</div>`) + more;
    if ($("#k-all")) $("#k-all").onclick = () => { S.kioskAll = !S.kioskAll; drawKiosk(); };
    $$(".k-card", g).forEach((b) => (b.onclick = () => kioskPerson(S.kiosk.people.find((p) => p.id === b.dataset.u))));
  }

  function kSchedTxt(uid, short) {
    const rs = ((S.kiosk && S.kiosk.sched.get(uid)) || []).slice().sort((a, b) => minutesOf(a.start_time) - minutesOf(b.start_time));
    if (!rs.length) return "";
    if (rs.some((r) => r.off)) return `<div class="k-sch off">Cuti hari ini</div>`;
    const d = dayShift(rs);
    if (!d) return "";
    return `<div class="k-sch">${short ? esc(d.time) : `${esc(d.label)} · <b>${esc(d.time)}</b>${d.stations.length ? "<br>" + esc(d.stations.join(", ")) : ""}`}</div>`;
  }

  function kioskMenu() {
    openModal(`<h2>Tetapan kiosk</h2>
      <p class="muted" style="margin:0 0 6px">Log masuk sebagai <b>${esc(S.me.email || "")}</b></p>
      <button class="btn soft mt" id="km-re">↻ Muat semula senarai staf</button>
      <label class="f" style="margin-top:18px">Keluar Mod Kiosk — masukkan kata laluan HR</label>
      <input class="in" id="km-pass" type="password" autocomplete="current-password" />
      <button class="btn danger mt" id="km-out">Keluar Mod Kiosk</button>
      <button class="btn ghost mt" id="km-x">Tutup</button>`);
    $("#km-x").onclick = closeModal;
    $("#km-re").onclick = () => { closeModal(); kioskLoad(); toast("Senarai dikemas kini", "ok"); };
    $("#km-out").onclick = async () => {
      const pass = $("#km-pass").value;
      if (!pass) return toast("Masukkan kata laluan HR", "err");
      const b = $("#km-out"); b.disabled = true;
      try {
        await S.sb.signIn(S.me.email, pass);
        closeModal();
        await logout();
        toast("Mod Kiosk dimatikan", "ok");
      } catch (_) { b.disabled = false; toast("Kata laluan salah", "err"); }
    };
  }

  // Pilih tindakan untuk staf yang ditekan
  function kioskPerson(p) {
    if (!p) return;
    const last = S.kiosk.last.get(p.id);
    const state = kState(last);
    const st = K_STATE[state];
    let info = st.t;
    if (state === "work" || state === "break") info += ` · sejak ${fmtTime(new Date(last.ts))}`;
    if (state === "done") info += ` · ${fmtTime(new Date(last.ts))}`;
    let over = "";
    if (state === "break") {
      const used = breakUsedMin(S.kiosk.rowsBy.get(p.id) || []);
      const m = used + Math.max(0, (Date.now() - new Date(last.ts)) / 60000);
      over = m > breakLimit() ? `<div class="badge b-err" style="margin-top:6px">Rehat hari ini ${Math.round(m)} minit · lebih ${Math.round(m - breakLimit())}m</div>`
        : `<div class="badge b-ok" style="margin-top:6px">Rehat hari ini ${Math.round(m)} / ${breakLimit()} minit</div>`;
    }
    const btn = (t, ic, label, cls) => `<button class="k-act ${cls}" data-t="${t}">${ic}<b>${label}</b></button>`;
    const brkOk = canBreak(S.kiosk.sched.get(p.id));
    const acts = state === "work" ? (brkOk ? btn("break_out", I.cup, "Mula Rehat", "ka-brk") : "") + btn("out", I.out, "Tamat Kerja", "ka-out")
      : state === "break" ? btn("break_in", I.fp, "Tamat Rehat", "ka-brk")
      : btn("in", I.fp, "Mula Kerja", "ka-in");
    openModal(`<div class="center">
        <div class="avatar k-big">${esc(initials(p.name))}</div>
        <h2 style="margin:10px 0 2px">${esc(p.name)}</h2>
        <div class="k-st ${st.c}" style="justify-content:center"><i></i>${esc(info)}</div>${over}
        ${kSchedTxt(p.id) ? `<div class="k-today"><small>Jadual hari ini</small>${kSchedTxt(p.id)}</div>` : ""}
      </div>
      <div class="k-acts">${acts}</div>
      ${state === "work" && !brkOk ? `<p class="center small muted" style="margin:8px 0 0">Syif tunggal hari ini — tiada waktu rehat</p>` : ""}
      <button class="btn ghost mt" id="kp-x">Bukan saya</button>`);
    $("#kp-x").onclick = closeModal;
    const idle = setTimeout(() => { if ($("#kp-x")) closeModal(); }, 45000);
    $$(".k-act").forEach((b) => (b.onclick = () => {
      clearTimeout(idle);
      const t = b.dataset.t;
      if (t === "out") return confirmBox(`Tamat kerja, ${p.name.split(" ")[0]}?`, `Anda akan direkod <b>tamat kerja</b> pada ${fmtTime(new Date())}.<br><br>Jika hanya mahu berehat, tekan <b>Mula Rehat</b>.`,
        "Ya, tamat kerja", () => kioskPunch(p, "out", last), true);
      kioskPunch(p, t, last);
    }));
  }

  function kioskPunch(p, type, last) {
    const st = S.settings;
    const ctx = {};
    let needReason = false;
    if (type === "break_in" && last && last.type === "break_out") {
      const used = breakUsedMin((S.kiosk.rowsBy.get(p.id) || []).filter((r) => r.id !== last.id));
      const lateMin = (Date.now() - new Date(last.ts)) / 60000 - Math.max(0, breakLimit() - used);
      needReason = lateMin > breakGrace();
      ctx.lateMin = Math.round(lateMin);
    }
    const hasOffice = st.office_lat != null && st.office_lng != null;
    const steps = (needReason ? ["why"] : []).concat(hasOffice ? ["gps"] : []).concat(["cam", "send"]);
    const label = TYPE[type].label;
    let idle;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => { if (S.modalLocked && !$("#pf-busy")) { S.modalLocked = false; closeModal(); } }, 60000); };
    S.modalLocked = true;
    const show = (i, inner) => {
      arm();
      openModal(`<div class="flex between"><div><h2 style="margin:0">${label}</h2><div class="small muted">${esc(p.name)}</div></div>
          <button class="icon-btn" style="background:#F1F5F9;color:#334155" id="pf-x">${I.x.replace("<svg", '<svg width="20" height="20" fill="#334155"')}</button></div>
        <div class="steps">${steps.map((_, j) => `<div class="${j < i ? "done" : j === i ? "on" : ""}"></div>`).join("")}</div>${inner}`,
        () => { S.modalLocked = false; clearTimeout(idle); });
      $("#pf-x").onclick = () => { S.modalLocked = false; closeModal(); };
    };
    const fail = (i, title, msg, retry) => {
      show(i, `<div class="center"><div class="big-ico err">${I.x}</div><h3 style="margin:0 0 6px">${esc(title)}</h3><p class="muted">${msg}</p></div>
        <button class="btn mt" id="pf-retry">Cuba lagi</button>`);
      $("#pf-retry").onclick = retry;
    };
    const next = (cur) => { const n = steps[steps.indexOf(cur) + 1]; ({ gps: stepGps, cam: stepCam, send: stepSend })[n](); };

    function stepWhy() {
      const i = steps.indexOf("why");
      show(i, `<div class="center"><div class="big-ico err">${I.lock}</div>
        <h3 style="margin:0 0 6px">Lewat ${ctx.lateMin} minit</h3>
        <p class="muted" style="margin:0">Had rehat ${breakLimit()} minit sehari. Sila nyatakan sebab lewat (tunjuk sebab).</p></div>
        <label class="f">Alasan</label>
        <textarea class="in" id="pf-why" rows="3" style="resize:none" placeholder="Cth: Kereta rosak, ke klinik, urusan bank..."></textarea>
        <button class="btn mt" id="pf-why-go">Teruskan</button>`);
      $("#pf-why-go").onclick = () => {
        const v = $("#pf-why").value.trim();
        if (v.length < 5) return toast("Sila tulis alasan yang jelas (sekurang-kurangnya 5 aksara)", "err");
        ctx.reason = v; next("why");
      };
    }
    function stepGps() {
      const i = steps.indexOf("gps");
      show(i, `<div class="center"><div class="big-ico">${I.pin}</div><h3 style="margin:0 0 6px">Menyemak lokasi peranti...</h3><div class="spin"></div></div>`);
      if (!navigator.geolocation) return fail(i, "Lokasi tidak disokong", "Peranti ini tidak menyokong GPS.", stepGps);
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        ctx.lat = lat; ctx.lng = lng; ctx.acc = accuracy;
        const d = distance(st.office_lat, st.office_lng, lat, lng);
        if (d > st.radius_m) return fail(i, "Peranti di luar kawasan pejabat", `Peranti kiosk ini <b>${Math.round(d)} m</b> dari pejabat (had ${st.radius_m} m). GPS ±${Math.round(accuracy)} m.`, stepGps);
        next("gps");
      }, (err) => fail(i, err.code === 1 ? "Kebenaran lokasi ditolak" : "Lokasi tidak dapat dikesan",
        err.code === 1 ? "Benarkan akses Lokasi untuk app ini dalam Tetapan telefon." : "Hidupkan GPS peranti kiosk.", stepGps),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 120000 });
    }
    async function stepCam() {
      const i = steps.indexOf("cam");
      show(i, `<h3 style="margin:0 0 10px">Selfie — pandang kamera</h3>
        <div class="cam"><video id="pf-v" playsinline autoplay muted></video><div class="oval"></div></div>
        <button class="btn mt" id="pf-snap">${I.cam.replace("<svg", '<svg width="20" height="20" fill="#fff"')} Ambil gambar</button>`);
      try {
        S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
        $("#pf-v").srcObject = S.stream;
      } catch (e) {
        stopCamera();
        return fail(i, "Kamera tidak dapat dibuka", /NotAllowed|Permission/i.test(e.name + e.message) ? "Benarkan akses Kamera untuk app ini dalam Tetapan telefon." : esc(e.message), stepCam);
      }
      $("#pf-snap").onclick = async () => {
        const v = $("#pf-v");
        if (!v.videoWidth) return toast("Kamera belum sedia", "err");
        ctx.photo = await captureSelfie(v, type, true, p.name);
        stopCamera();
        show(i, `<h3 style="margin:0 0 10px">Semak gambar</h3><img class="selfie-full" src="${URL.createObjectURL(ctx.photo)}" />
          <div class="grid2 mt"><button class="btn ghost" id="pf-again">Ambil semula</button><button class="btn" id="pf-use">Hantar</button></div>`);
        $("#pf-again").onclick = stepCam;
        $("#pf-use").onclick = () => next("cam");
      };
    }
    async function stepSend() {
      const i = steps.indexOf("send");
      show(i, `<div class="center" id="pf-busy"><div class="spin"></div><h3 style="margin:0 0 6px">Merekod kehadiran...</h3></div>`);
      try {
        const n = new Date();
        const path = `${S.me.id}/kiosk/${dateKey(n)}/${n.getTime()}_${p.id.slice(0, 8)}_${type}.jpg`;
        await S.sb.upload("selfies", path, ctx.photo, "image/jpeg");
        const res = await S.sb.insert("attendance", {
          user_id: p.id, type, source: "kiosk", verify: "selfie", selfie_path: path, device_id: deviceId(),
          lat: ctx.lat ?? null, lng: ctx.lng ?? null, accuracy_m: ctx.acc ?? null,
          ...(ctx.reason ? { reason: ctx.reason } : {}),
        });
        const row = res[0], t = new Date(row.ts);
        S.kiosk.last.set(p.id, row);
        let note = "";
        if (type === "in" && useWH()) {
          const late = t.getHours() * 60 + t.getMinutes() - minutesOf(st.work_start);
          note = late > 0 ? `<span class="badge b-warn">Lewat ${late} minit</span>` : `<span class="badge b-ok">Tepat masa</span>`;
        }
        if (type === "break_out") {
          const left = Math.max(0, breakLimit() - breakUsedMin(S.kiosk.rowsBy.get(p.id) || []));
          note = `<span class="badge ${left ? "b-ok" : "b-err"}">Baki rehat hari ini ${Math.round(left)} minit${left ? ` · tamat ${fmtTime(new Date(t.getTime() + left * 60000))}` : ""}</span>`;
        }
        show(steps.length, `<div class="center"><div class="big-ico ok">${I.ok}</div>
          <h3 style="margin:0 0 2px">${TYPE[type].done} direkod</h3>
          <div class="muted">${esc(p.name)}</div>
          <div style="font-size:40px;font-weight:800;margin:4px 0">${fmtTime(t, true)}</div>${note}</div>
          <button class="btn mt" id="pf-done">Selesai</button>`);
        $("#pf-x").remove();
        clearTimeout(idle);
        const finish = () => { clearTimeout(auto); S.modalLocked = false; closeModal(); S.kioskAll = false; if ($("#k-q")) $("#k-q").value = ""; drawKiosk(); kioskLoad(); };
        const auto = setTimeout(finish, 3500);
        $("#pf-done").onclick = finish;
      } catch (e) {
        if (e.status === 401) { S.modalLocked = false; closeModal(); await S.sb.signOut(); localStorage.removeItem(KIOSK_KEY); return renderKioskLogin(); }
        fail(i, "Gagal merekod", esc(e.message), stepSend);
      }
    }
    if (needReason) stepWhy(); else if (hasOffice) stepGps(); else stepCam();
  }

  // ===================================================================
  //  Admin
  // ===================================================================
  // Navigasi HR: 4 tab harian + halaman dalam "Lagi"
  const TABS = [
    ["today", "Utama", '<svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>'],
    ["jadual", "Jadual", I.today],
    ["staff", "Pekerja", I.users],
    ["records", "Laporan", I.list],
    ["more", "Lagi", '<svg viewBox="0 0 24 24"><path d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>'],
  ];
  const SUBPAGES = { breaks: "Amaran", notices: "Notis kepada Pekerja", settings: "Tetapan" };

  function greet() {
    const h = new Date().getHours();
    return h < 12 ? "Selamat pagi" : h < 15 ? "Selamat tengah hari" : h < 19 ? "Selamat petang" : "Selamat malam";
  }

  // Sejarah navigasi: tab bawah → Back ke Utama; halaman dalam → Back ke halaman sebelumnya
  S.stack = [];
  function navTab(tab) {
    if (tab === S.tab) return;
    S.stack = tab === "today" ? [] : ["today"];
    go(tab);
  }
  function navPush(tab) {
    if (tab === S.tab) return;
    S.stack.push(S.tab);
    go(tab);
  }
  function navBack() {
    if (!S.stack.length) return false;
    go(S.stack.pop());
    return true;
  }

  function go(tab) {
    stopTimers();
    clearInterval(S.dashTimer); S.dashTimer = null;
    S.tab = tab;
    const isSub = !!SUBPAGES[tab];
    const active = isSub ? "more" : tab;
    const tabs = `<nav class="tabs">${TABS.map(([k, l, ic]) => `<button data-t="${k}" class="${k === active ? "on" : ""}">${ic}<span>${l}</span>${k === "more" ? '<span class="tab-dot hidden" id="more-dot"></span>' : ""}</button>`).join("")}</nav>`;
    const co = S.settings.company_name || APP_NAME;
    const titles = { jadual: "Jadual Kerja", today: `${greet()}, ${(S.me.name || "").split(" ")[0]}`, staff: "Pekerja", records: "Laporan", more: "Lagi", ...SUBPAGES };
    shell({
      title: titles[tab], sub: co, body: `<div class="spin"></div>`, tabs,
      hero: tab === "today" ? fmtDate(new Date()) : "",
      back: isSub ? () => navBack() || go("more") : null,
      right: tab === "today" ? `<button class="icon-btn" id="t-refresh" aria-label="Muat semula">${I.refresh}</button>` : `<span></span>`,
    });
    $$(".tabs button").forEach((b) => (b.onclick = () => navTab(b.dataset.t)));
    if ($("#t-refresh")) $("#t-refresh").onclick = () => { const b = $("#t-refresh"); b.classList.add("spinning"); adminToday($("#content"), true).finally(() => b.classList.remove("spinning")); };
    const c = $("#content");
    ({ today: adminToday, staff: adminStaff, records: adminRecords, more: adminMore, breaks: adminBreaks, notices: adminNotices, settings: adminSettings, jadual: adminJadual })[tab](c);
  }

  async function updatePendingDot() {
    try {
      const p = await S.sb.select("profiles", "active=eq.false&select=id");
      const d = $("#pend-dot");
      if (d && p.length) { d.textContent = p.length; d.classList.remove("hidden"); }
    } catch (_) {}
  }

  // ---------- Hari Ini ----------
  async function adminToday(el, quiet) {
    const today = startOfDay(new Date());
    // muat semula sendiri setiap 30 saat selagi page Utama dibuka
    if (!S.dashTimer) S.dashTimer = setInterval(() => {
      if (S.tab === "today" && $("#modal").classList.contains("hidden") && $("#content")) adminToday($("#content"), true);
    }, 30000);
    const res = await guard(() => Promise.all([
      S.sb.select("profiles", "active=eq.true&select=*&order=name.asc"),
      fetchAttendance({ from: today, to: addDays(today, 1) }),
      fetchAway(today, addDays(today, 1)).catch(() => []),
      fetchSchedules(today, today).catch(() => []),
      fetchLeaves(today, today).catch(() => []),
    ])).catch(() => null);
    if (!res) { if (!quiet) el.innerHTML = `<div class="empty">Gagal memuat. Tekan ↻ untuk cuba lagi.</div>`; return; }
    if (S.tab !== "today" || !el.isConnected) return;
    const [peopleAll, rows, away, sch, lvs] = res;
    const lvBy = leaveMap(lvs);
    const schBy = new Map();
    (sch || []).forEach((r) => { if (r.user_id) { if (!schBy.has(r.user_id)) schBy.set(r.user_id, []); schBy.get(r.user_id).push(r); } });
    const nowM = new Date().getHours() * 60 + new Date().getMinutes();
    const people = peopleAll.filter((p) => p.role !== "admin" || rows.some((r) => r.user_id === p.id));
    const sum = summarize(rows);
    const byUser = new Map(sum.map((g) => [g.user_id, g]));
    const hasSch = !!(sch && sch.length);
    const statusOf = (p) => {
      const g = byUser.get(p.id);
      if (!g || !g.in) {
        const rs = schBy.get(p.id) || [];
        if (lvBy.has(p.id)) return { k: "leave", t: leaveTxt(lvBy.get(p.id)), tm: "" };
        if (rs.some((r) => r.off)) return { k: "off", t: "Cuti (jadual)", tm: "" };
        const d = dayShift(rs);
        if (d) return d.start <= nowM
          ? { k: "late", t: `${d.label} ${d.start_txt}`, tm: `+${fmtDur(nowM - d.start)}` }
          : { k: "soon", t: `${d.label} ${d.time}`, tm: "" };
        return { k: hasSch ? "none" : "absent", t: "Belum hadir", tm: "" };
      }
      if (g.onBreak) return { k: g.breakOver ? "over" : "break", t: `Rehat ${fmtDur((Date.now() - g.breakStart) / 60000)}`, tm: fmtTime(g.breakStart) };
      if (g.openIn) return { k: "work", t: "Bekerja", tm: fmtTime(g.openIn) };
      return { k: "done", t: `Tamat · ${fmtDur(g.minutes)}`, tm: g.out ? fmtTime(new Date(g.out.ts)) : "" };
    };
    const all = people.map((p) => ({ p, st: statusOf(p) })).filter((x) => x.st.k !== "none");   // tiada jadual & tiada punch → sembunyi
    const cnt = (...ks) => all.filter((x) => ks.includes(x.st.k)).length;
    const present = cnt("work", "break", "over", "done");
    const total = all.filter((x) => x.st.k !== "off" && x.st.k !== "leave").length;
    const working = cnt("work"), onBreak = cnt("break", "over"), done = cnt("done");
    const late = cnt("late"), absent = cnt("absent");
    const overBreak = cnt("over");
    const awayN = (away || []).length;
    const pct = total ? present / total : 0;
    const R = 46, C = 2 * Math.PI * R;
    // kumpulan (satu dipaparkan pada satu masa)
    const SEG = [
      ["late", "Belum punch", ["late"]], ["absent", "Belum hadir", ["absent"]], ["work", "Bekerja", ["work", "over", "break"]],
      ["soon", "Akan masuk", ["soon"]], ["done", "Tamat", ["done"]], ["off", "Cuti / MC", ["leave", "off"]],
    ].map(([k, l, ks]) => ({ k, l, ks, n: cnt(...ks) })).filter((x) => x.n);
    if (!SEG.some((x) => x.k === S.dashSeg)) S.dashSeg = (SEG[0] || {}).k;
    const seg = SEG.find((x) => x.k === S.dashSeg);
    const list = seg ? all.filter((x) => seg.ks.includes(x.st.k)).sort((a, b) => a.p.name.localeCompare(b.p.name)) : [];

    el.innerHTML = `
      <div class="dash-card">
        <div class="ring">
          <svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="${R}" class="ring-bg"/><circle cx="55" cy="55" r="${R}" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
          <div class="ring-txt"><b>${present}<small>/${total}</small></b><span>${hasSch ? "bertugas" : "hadir"}</span></div>
        </div>
        <div class="dash-stats">
          <div><i class="dot-g"></i><b>${working}</b><span>Bekerja</span></div>
          <div><i class="dot-y"></i><b>${onBreak}</b><span>Rehat</span></div>
          <div><i class="dot-b"></i><b>${done}</b><span>Tamat</span></div>
          <div><i class="${hasSch ? "dot-o" : "dot-x"}"></i><b>${hasSch ? late : absent}</b><span>${hasSch ? "Belum punch" : "Belum"}</span></div>
        </div>
      </div>

      ${overBreak || awayN || S.settings.app_locked ? `<div class="alerts">
        ${S.settings.app_locked ? `<button class="alert a-red" data-go="settings">🔒 App pekerja disekat</button>` : ""}
        ${overBreak ? `<button class="alert a-red" data-go="breaks">☕ ${overBreak} lebih masa rehat</button>` : ""}
        ${awayN ? `<button class="alert a-amber" data-go="away">📍 ${awayN} keluar kawasan</button>` : ""}
      </div>` : ""}

      <div class="sec-title flex between"><span>Hari ini</span><span class="live"><i></i>Langsung · ${fmtTime(new Date())}</span></div>
      ${SEG.length ? `<div class="dseg">${SEG.map((x) => `<button data-s="${x.k}" class="ds-${x.k} ${x.k === S.dashSeg ? "on" : ""}">${x.l}<b>${x.n}</b></button>`).join("")}</div>` : ""}
      <div class="plist sm">${list.length ? list.map(({ p, st }) => `
        <div class="prow" data-u="${p.id}">
          <div class="avatar av-${st.k}">${esc(initials(p.name))}</div>
          <div class="grow t1">${esc(p.name)}</div>
          <div class="pst"><span>${esc(st.t)}</span>${st.tm ? `<b class="${st.k === "late" ? "late" : ""}">${esc(st.tm)}</b>` : ""}</div>
        </div>`).join("") : `<div class="empty">${people.length ? "Tiada rekod hari ini." : "Belum ada pekerja. Pergi ke tab <b>Pekerja</b> untuk kongsi link jemputan."}</div>`}</div>`;

    $$(".dseg button", el).forEach((b) => (b.onclick = () => { S.dashSeg = b.dataset.s; adminToday(el, true); }));
    $$(".alert", el).forEach((b) => (b.onclick = () => { if (b.dataset.go === "away") S.amaranSeg = "away"; else if (b.dataset.go === "breaks") S.amaranSeg = "rehat"; navPush(b.dataset.go === "away" ? "breaks" : b.dataset.go); }));
    $$(".prow[data-u]", el).forEach((it) => (it.onclick = () => {
      const g = byUser.get(it.dataset.u);
      const p = people.find((x) => x.id === it.dataset.u);
      if (g) return dayDetail(g);
      const lv = lvBy.get(p.id);
      openModal(`<h2>${esc(p.name)}</h2><p class="muted" style="margin:0 0 12px">Belum punch hari ini</p>
        ${lv ? `<div class="card" style="background:var(--bg);box-shadow:none"><b>${esc(leaveTxt(lv))}</b><div class="small muted">${fmtDateShort(parseKey(lv.date_from))}${lv.date_to !== lv.date_from ? " – " + fmtDateShort(parseKey(lv.date_to)) : ""}</div></div>
          <button class="btn danger mt" id="pa-del">Batalkan ${esc((LEAVE[lv.kind] || LEAVE.lain).l)}</button>`
          : `<button class="btn mt" id="pa-lv">🤒 Tanda MC / Cuti</button>`}
        <button class="btn ghost mt" id="pa-x">Tutup</button>`);
      $("#pa-x").onclick = closeModal;
      if ($("#pa-lv")) $("#pa-lv").onclick = () => leaveModal(p, () => adminToday(el, true));
      if ($("#pa-del")) $("#pa-del").onclick = async () => {
        try { await guard(() => S.sb.remove("leaves", `id=eq.${lv.id}`)); toast("Dibatalkan", "ok"); closeModal(); adminToday(el, true); } catch (_) {}
      };
    }));
  }

  // ---------- Lagi ----------
  async function adminMore(el) {
    const s = S.settings;
    el.innerHTML = `
      <div class="menu">
        <button data-go="breaks"><span class="mi mi-red">${I.cup}</span><div class="grow"><b>Amaran</b><small>Rehat lebih had &amp; keluar kawasan</small></div><i>›</i></button>
        <button data-go="notices"><span class="mi mi-blue">${I.bell}</span><div class="grow"><b>Notis kepada pekerja</b><small>Hantar pengumuman &amp; semak bacaan</small></div><i>›</i></button>
        <button data-go="settings"><span class="mi mi-gray">${I.cog}</span><div class="grow"><b>Tetapan</b><small>Lokasi, waktu kerja, rehat, pengesahan</small></div><i>›</i></button>
      </div>
      <div class="menu">
        <button id="m-lock"><span class="mi ${s.app_locked ? "mi-green" : "mi-red"}">${I.lock}</span><div class="grow"><b>${s.app_locked ? "Buka semula app pekerja" : "Sekat app pekerja"}</b><small>${s.app_locked ? "App pekerja sedang disekat (skrin hitam)" : "Jadikan app semua pekerja skrin hitam"}</small></div>
          <span class="badge ${s.app_locked ? "b-err" : "b-ok"}">${s.app_locked ? "DISEKAT" : "Aktif"}</span></button>
      </div>
      <div class="menu">
        <div class="acct"><div class="avatar">${esc(initials(S.me.name))}</div><div class="grow"><b>${esc(S.me.name || "")}</b><small>${esc(S.me.email || "")}</small></div></div>
        <button id="m-out"><span class="mi mi-gray">${I.out}</span><div class="grow"><b>Log keluar</b></div><i>›</i></button>
      </div>
      <p class="small muted center">${esc(APP_NAME)} · versi ${isAndroid ? esc(window.AndroidBridge.appVersion()) : "web"}</p>`;
    $$(".menu button[data-go]", el).forEach((b) => (b.onclick = () => navPush(b.dataset.go)));
    $("#m-lock").onclick = () => (s.app_locked ? unlockApp() : lockApp());
    $("#m-out").onclick = () => confirmBox("Log keluar?", "Anda perlu log masuk semula untuk mengurus pekerja.", "Log keluar", logout);
  }

  // Butiran satu hari: semua punch + selfie + peta
  async function dayDetail(g) {
    openModal(`<h2>${esc(g.name)}</h2><p class="muted" style="margin:0 0 10px">${fmtDate(parseKey(g.date))} · ${fmtDur(g.minutes)}</p>
      <div>${statusBadges(g)}</div>
      <div id="dd-list" class="mt"><div class="spin"></div></div>
      <button class="btn ghost mt" id="dd-close">Tutup</button>`);
    $("#dd-close").onclick = closeModal;
    const items = await Promise.all(g.rows.map(async (r) => {
      let url = null, err = "";
      if (r.selfie_path) { try { url = await S.sb.signedUrl("selfies", r.selfie_path); } catch (e) { err = e.message || String(e); } }
      return { r, url, err };
    }));
    const box = $("#dd-list");
    if (!box) return;
    box.innerHTML = items.map(({ r, url, err }) => `
      <div class="card" style="background:var(--bg);box-shadow:none">
        <div class="flex between"><b>${(TYPE[r.type] || TYPE.in).short} · ${fmtTime(new Date(r.ts), true)}
          ${r.source === "kiosk" ? '<span class="badge b-mute">🖥️ Kiosk</span>' : r.source === "manual" ? '<span class="badge b-mute">✍️ Manual HR</span>' : r.verify === "pin" ? '<span class="badge b-mute">🔐 PIN</span>' : r.verify === "none" ? '<span class="badge b-warn">⚠️ tanpa pengesahan</span>' : ""}</b>
          ${r.distance_m != null ? `<span class="badge b-brand">${Math.round(r.distance_m)} m</span>` : ""}</div>
        ${url ? `<img class="selfie-full mt" src="${url}" />` : r.selfie_path ? `<p class="small" style="color:var(--err)">Gambar tak dapat dibuka: ${esc(err)}</p>` : `<p class="small muted">Tiada gambar</p>`}
        ${r.lat != null ? `<a class="btn sm soft mt" style="width:100%;text-decoration:none" href="https://www.google.com/maps?q=${r.lat},${r.lng}" target="_blank">${I.pin.replace("<svg", '<svg width="16" height="16" fill="currentColor"')} Lihat di peta (±${Math.round(r.accuracy_m || 0)} m)</a>` : ""}
        ${r.reason ? `<p class="small" style="background:var(--err-l);color:#7F1D1D;padding:8px 10px;border-radius:10px;margin:8px 0 0">📝 <b>Alasan lewat:</b> ${esc(r.reason)}</p>` : ""}
        ${r.note ? `<p class="small muted">${esc(r.note)}</p>` : ""}
      </div>`).join("");
  }

  // ---------- Pekerja ----------
  async function adminStaff(el) {
    const people = await guard(() => S.sb.select("profiles", "select=*&order=active.asc,name.asc")).catch(() => null);
    if (!people) { el.innerHTML = `<div class="empty">Gagal memuat.</div>`; return; }
    const pending = people.filter((p) => !p.active);
    const active = people.filter((p) => p.active);
    const row = (p) => `
      <div class="item" data-u="${p.id}">
        <div class="avatar">${esc(initials(p.name))}</div>
        <div class="grow"><div class="t1">${esc(p.name)} ${p.role === "admin" ? '<span class="badge b-brand">Admin</span>' : ""}</div>
          <div class="t2">${esc(p.staff_no ? p.staff_no + " · " : "")}${p.has_account === false ? "Tiada app · punch di kiosk" : esc(p.email)}</div></div>
        ${!p.active ? `<button class="btn sm" data-approve="${p.id}">Aktifkan</button>` : p.has_account === false ? '<span class="badge b-mute">🖥️ Kiosk</span>' : p.device_id || p.role === "admin" ? "" : '<span class="badge b-mute">Belum log masuk</span>'}
      </div>`;
    const code = S.settings.invite_code || "------";
    el.innerHTML = `
      <div class="card invite">
        <div class="small" style="font-weight:700;opacity:.85">KOD JEMPUTAN PEKERJA</div>
        <div class="inv-code">${esc(code)}</div>
        <div class="small" style="opacity:.85">Kongsi link jemputan kepada pekerja. Mereka muat turun app &amp; daftar dari link itu — akaun terus aktif di bawah ${esc(S.settings.company_name || "syarikat anda")}.</div>
        <button class="btn mt" id="inv-share" style="background:#fff;color:var(--brand-d)">📤 Kongsi link jemputan</button>
        <div class="grid2" style="margin-top:8px">
          <button class="btn sm" id="inv-copy" style="background:rgba(255,255,255,.15);width:100%">Salin link</button>
          <button class="btn sm" id="inv-new" style="background:rgba(255,255,255,.15);width:100%">Jana kod baharu</button>
        </div>
      </div>
      <div class="sec-title flex between"><span>Aktif (${active.length})</span><button class="btn sm soft" id="st-add">＋ Tambah staf</button></div>
      <div class="list">${active.length ? active.map(row).join("") : `<div class="empty">Belum ada pekerja. Kongsi kod jemputan di atas atau tekan Tambah staf.</div>`}</div>
      ${pending.length ? `<div class="sec-title">Tidak aktif (${pending.length})</div><div class="list">${pending.map(row).join("")}</div>` : ""}
      <div class="card kiosk-help">
        <h3>🖥️ Mod Kiosk — satu peranti untuk semua staf</h3>
        <ol class="small">
          <li>Tekan <b>＋ Tambah staf</b> untuk staf yang tiada app.</li>
          <li>Pasang app <b>ClockIn</b> (hijau) di telefon/tablet pejabat.</li>
          <li>Di skrin log masuk, tekan <b>Mod Kiosk</b> &amp; log masuk dengan e-mel HR ini.</li>
          <li>Staf pilih nama → ambil selfie → siap.</li>
        </ol>
        <button class="btn sm soft" id="st-kshare" style="width:100%">📤 Kongsi link muat turun app</button>
      </div>`;
    const joinUrl = ((window.APP_CONFIG && window.APP_CONFIG.JOIN_URL) || "") + "?k=" + code;
    $("#inv-copy").onclick = () => {
      if (navigator.clipboard) navigator.clipboard.writeText(joinUrl).then(() => toast("Link disalin", "ok"), () => toast(joinUrl));
      else toast(joinUrl);
    };
    $("#inv-share").onclick = () => {
      const msg = `Assalamualaikum 👋\nAnda dijemput menyertai sistem kehadiran *${S.settings.company_name || ""}*.\n\nTekan link ini untuk muat turun app & daftar:\n${joinUrl}\n\n(Kod jemputan: ${code})`;
      if (isAndroid && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg);
      else if (navigator.share) navigator.share({ text: msg }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(msg).then(() => toast("Mesej jemputan disalin", "ok"));
    };
    $("#inv-new").onclick = () => confirmBox("Jana kod jemputan baharu?", `Kod lama <b>${esc(code)}</b> tidak boleh digunakan lagi untuk daftar. Pekerja sedia ada tidak terjejas.`, "Jana kod baharu", async () => {
      try {
        const c = await guard(() => S.sb.rpc("regenerate_invite_code"));
        S.settings.invite_code = c; toast("Kod baharu: " + c, "ok"); adminStaff(el);
      } catch (_) {}
    });
    $("#st-add").onclick = () => staffAdd(() => adminStaff(el));
    $("#st-kshare").onclick = () => {
      const url = (window.APP_CONFIG && window.APP_CONFIG.JOIN_URL) || "";
      const msg = `Muat turun app ClockIn untuk peranti kiosk pejabat:\n${url}\n\nSelepas pasang, tekan "Mod Kiosk" di skrin log masuk dan log masuk dengan akaun HR.`;
      if (isAndroid && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg);
      else if (navigator.clipboard) navigator.clipboard.writeText(msg).then(() => toast("Disalin", "ok"));
    };
    $$("[data-approve]", el).forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation();
      b.disabled = true;
      try { await guard(() => S.sb.update("profiles", `id=eq.${b.dataset.approve}`, { active: true })); toast("Akaun diaktifkan", "ok"); adminStaff(el); }
      catch (_) { b.disabled = false; }
    }));
    $$(".item[data-u]", el).forEach((it) => (it.onclick = () => staffEdit(people.find((p) => p.id === it.dataset.u), () => adminStaff(el))));
  }

  function staffAdd(refresh) {
    openModal(`<h2>Tambah staf</h2>
      <p class="muted" style="margin:0">Untuk staf yang <b>tiada app</b>. Nama akan muncul di peranti Mod Kiosk (dan dalam jadual nanti).</p>
      <label class="f">Nama penuh</label><input class="in" id="sa-name" autocomplete="off" />
      <label class="f">No. pekerja (pilihan)</label><input class="in" id="sa-no" autocapitalize="characters" autocomplete="off" />
      <p class="small muted" style="margin:8px 0 0">Jika staf ini daftar app ClockIn kemudian dengan <b>No. pekerja yang sama</b>, rekodnya akan bersambung secara automatik.</p>
      <div class="grid2 mt"><button class="btn ghost" id="sa-x">Batal</button><button class="btn" id="sa-go">Tambah</button></div>`);
    $("#sa-x").onclick = closeModal;
    $("#sa-go").onclick = async () => {
      const name = $("#sa-name").value.trim();
      if (name.length < 2) return toast("Isi nama staf", "err");
      const b = $("#sa-go"); b.disabled = true;
      try {
        await guard(() => S.sb.rpc("add_staff", { p_name: name, p_staff_no: $("#sa-no").value.trim() }));
        toast(`${name} ditambah`, "ok"); closeModal(); refresh();
      } catch (_) { b.disabled = false; }
    };
  }

  function staffEdit(p, refresh) {
    const self = p.id === S.me.id;
    const noApp = p.has_account === false;
    openModal(`
      <h2>${esc(p.name)}</h2><p class="muted" style="margin:0">${noApp ? "🖥️ Tiada app — punch di peranti kiosk" : esc(p.email)}</p>
      <label class="f">Nama</label><input class="in" id="se-name" value="${esc(p.name)}" />
      <label class="f">No. pekerja</label><input class="in" id="se-no" value="${esc(p.staff_no || "")}" />
      <div class="flex between mt"><div><b>Akaun aktif</b><div class="small muted">Boleh punch</div></div>
        <label class="switch"><input type="checkbox" id="se-active" ${p.active ? "checked" : ""} ${self ? "disabled" : ""}/><span></span></label></div>
      ${noApp ? `<button class="btn danger mt" id="se-del">Padam staf ini</button>` : `
      <div class="flex between mt"><div><b>Akses HR</b><div class="small muted">Boleh guna app ClockIn HR</div></div>
        <label class="switch"><input type="checkbox" id="se-admin" ${p.role === "admin" ? "checked" : ""} ${self ? "disabled" : ""}/><span></span></label></div>`}
      ${noApp ? "" : `<div class="card mt" style="background:var(--bg);box-shadow:none">
        <div class="flex between"><div><b>Telefon berdaftar</b><div class="small muted">${p.device_id ? "Diikat pada satu telefon" : "Belum diikat"}</div></div>
        ${p.device_id ? `<button class="btn sm danger" id="se-reset">Reset telefon</button>` : ""}</div>
        <p class="small muted" style="margin:8px 0 0">Reset bila pekerja tukar telefon. Telefon seterusnya yang log masuk akan diikat.</p>
      </div>`}
      <div class="card mt" style="background:var(--bg);box-shadow:none">
        <div class="flex between"><b>MC / Cuti</b><button class="btn sm soft" id="se-lv">＋ Tanda</button></div>
        <div id="se-lvs" class="small muted" style="margin-top:6px">Memuat...</div>
      </div>
      <div class="grid2 mt"><button class="btn ghost" id="se-cancel">Batal</button><button class="btn" id="se-save">Simpan</button></div>`);
    $("#se-cancel").onclick = closeModal;
    $("#se-lv").onclick = () => leaveModal(p, () => staffEdit(p, refresh));
    fetchLeaves(addDays(new Date(), -90), addDays(new Date(), 365), p.id).then((ls) => {
      const box = $("#se-lvs"); if (!box) return;
      box.innerHTML = ls.length ? ls.slice(0, 8).map((l) => `<div class="flex between lv-row"><span><b style="color:var(--ink)">${esc(leaveTxt(l))}</b><br>${fmtDateShort(parseKey(l.date_from))}${l.date_to !== l.date_from ? " – " + fmtDateShort(parseKey(l.date_to)) : ""}</span><button class="btn sm ghost" data-lv="${l.id}">Padam</button></div>`).join("") : "Tiada rekod 90 hari lepas.";
      $$("[data-lv]", box).forEach((b) => (b.onclick = async () => { try { await guard(() => S.sb.remove("leaves", `id=eq.${b.dataset.lv}`)); staffEdit(p, refresh); } catch (_) {} }));
    }).catch(() => { const box = $("#se-lvs"); if (box) box.textContent = "—"; });
    if ($("#se-del")) $("#se-del").onclick = () => confirmBox(`Padam ${p.name}?`, "Semua rekod kehadiran staf ini juga akan dipadam. Tindakan ini tidak boleh dibatalkan.<br><br>Jika hanya mahu hentikan sementara, matikan <b>Akaun aktif</b>.", "Ya, padam",
      () => guard(() => S.sb.remove("profiles", `id=eq.${p.id}`)).then(() => { toast("Staf dipadam", "ok"); refresh(); }).catch(() => {}), true);
    if ($("#se-reset")) $("#se-reset").onclick = () => {
      guard(() => S.sb.update("profiles", `id=eq.${p.id}`, { device_id: null }))
        .then(() => { toast("Telefon direset", "ok"); closeModal(); refresh(); }).catch(() => {});
    };
    $("#se-save").onclick = async () => {
      const patch = { name: $("#se-name").value.trim() || p.name, staff_no: $("#se-no").value.trim() };
      if (!self) { patch.active = $("#se-active").checked; if ($("#se-admin")) patch.role = $("#se-admin").checked ? "admin" : "staff"; }
      try { await guard(() => S.sb.update("profiles", `id=eq.${p.id}`, patch)); toast("Disimpan", "ok"); closeModal(); if (self) S.me.name = patch.name; refresh(); } catch (_) {}
    };
  }

  // ---------- Jadual kerja (HR) ----------
  async function adminJadual(el) {
    if (!S.jWeek) S.jWeek = weekStart(new Date());
    const mon = S.jWeek, sun = addDays(mon, 6);
    el.innerHTML = `<div class="spin"></div>`;
    const res = await guard(() => Promise.all([fetchSchedules(mon, sun), S.sb.select("profiles", "select=id,name,staff_no,active&order=name.asc")])).catch(() => null);
    if (!res || S.tab !== "jadual") { if (res === null) el.innerHTML = `<div class="empty">Gagal memuat.</div>`; return; }
    const [rows, people] = res;
    const pName = new Map(people.map((p) => [p.id, p.name]));
    const unl = [...new Set(rows.filter((r) => !r.user_id).map((r) => r.name))];
    const todayK = dateKey(new Date());
    if (!S.jDay || S.jDay < dateKey(mon) || S.jDay > dateKey(sun)) S.jDay = todayK >= dateKey(mon) && todayK <= dateKey(sun) ? todayK : dateKey(mon);
    const view = S.jView || "day";
    const sh = SHIFTS();

    let body = "";
    if (!rows.length) body = `<div class="list"><div class="empty">Belum ada jadual untuk minggu ini.<br>Tekan <b>Upload jadual PDF</b> di atas.</div></div>`;
    else if (view === "day") {
      const dr = rows.filter((r) => r.work_date === S.jDay);
      const chip = (r) => `<span class="nm ${r.user_id ? "" : "nm-x"}">${esc(r.user_id ? pName.get(r.user_id) || r.name : r.name)}${r.note ? ` <small>${esc(r.note)}</small>` : ""}</span>`;
      const blocks = sh.map((x) => {
        const list = dr.filter((r) => r.shift === x.key && !r.off);
        if (!list.length) return "";
        const st = [];
        list.forEach((r) => { let g = st.find((s) => s.n === (r.station || "")); if (!g) st.push(g = { n: r.station || "", l: [] }); g.l.push(r); });
        const ppl = new Set(list.map((r) => r.user_id || r.name)).size;
        return `<div class="card jd-shift"><div class="flex between"><h3 style="margin:0">${x.key === "malam" ? "🌙" : "☀️"} ${esc(x.label)} <span class="muted small">${hm(x.start)}–${endTxt(x.end)}</span></h3><span class="badge b-brand">${ppl} orang</span></div>
          ${st.map((g) => `<div class="jd-st"><div class="jd-sn">${esc(g.n || "—")}</div><div class="jd-nm">${g.l.map(chip).join("")}</div></div>`).join("")}</div>`;
      }).join("");
      const off = dr.filter((r) => r.off);
      body = `<div class="dchips">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDays(mon, i), k = dateKey(d);
          return `<button data-d="${k}" class="${k === S.jDay ? "on" : ""} ${k === todayK ? "today" : ""}"><small>${HARI[d.getDay()].slice(0, 3)}</small><b>${d.getDate()}</b></button>`; }).join("")}</div>
        ${blocks || `<div class="list"><div class="empty">Tiada jadual pada hari ini.</div></div>`}
        ${off.length ? `<div class="card jd-off"><h3 style="margin:0 0 8px">🏖️ Cuti (${off.length})</h3><div class="jd-nm">${off.map(chip).join("")}</div></div>` : ""}`;
    } else {
      // ikut staf: grid 7 hari
      const who = new Map();
      rows.forEach((r) => { const k = r.user_id || "n:" + r.name; if (!who.has(k)) who.set(k, { name: r.user_id ? pName.get(r.user_id) || r.name : r.name, linked: !!r.user_id, rs: [] }); who.get(k).rs.push(r); });
      const list = [...who.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
      const cell = (rs) => {
        if (rs.some((r) => r.off)) return `<td class="c-off">C</td>`;
        const ks = [...new Set(rs.map((r) => r.shift))];
        if (!ks.length) return `<td></td>`;
        return `<td class="${ks.length > 1 ? "c-2" : ks[0] === "malam" ? "c-m" : "c-s"}">${ks.map((k) => shiftOf(k).label[0]).join("+")}</td>`;
      };
      body = `<div class="card" style="padding:8px 4px"><table class="jd-grid"><thead><tr><th></th>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<th>${HARI[addDays(mon, i).getDay()].slice(0, 2)}<br><small>${addDays(mon, i).getDate()}</small></th>`).join("")}</tr></thead>
        <tbody>${list.map(([k, w]) => `<tr data-w="${esc(k)}"><td class="jd-who ${w.linked ? "" : "nm-x"}">${esc(w.name)}</td>${[0, 1, 2, 3, 4, 5, 6].map((i) => cell(w.rs.filter((r) => r.work_date === dateKey(addDays(mon, i))))).join("")}</tr>`).join("")}</tbody></table>
        <p class="small muted" style="margin:8px 8px 4px">${sh.map((x) => `<b>${esc(x.label[0])}</b> = ${esc(x.label)} ${hm(x.start)}–${endTxt(x.end)}`).join(" · ")} · <b>S+M</b> = dua syif ${hm(sh[0].start)}–${endTxt(sh[sh.length - 1].end)} · <b>C</b> = Cuti · tekan nama untuk butiran</p></div>`;
      S.jWho = who;
    }

    el.innerHTML = `
      <div class="card jd-up">
        <button class="btn" id="jd-up">📄 Upload jadual PDF</button>
        <input type="file" id="jd-file" accept="application/pdf,.pdf" multiple hidden />
        <p class="small muted" style="margin:8px 0 0">Boleh pilih fail <b>siang &amp; malam</b> sekali gus. PDF mesti dari Excel / Google Sheets (bukan gambar atau scan).</p>
        <div class="flex between small" style="margin-top:10px"><span>⏰ ${sh.map((x) => `${esc(x.label)} ${hm(x.start)}–${endTxt(x.end)}`).join(" · ")}${S.settings.break_double_only ? `<br>☕ Rehat ${breakLimit()} minit untuk dua syif sahaja` : ""}</span><button class="btn sm soft" id="jd-shift">Ubah</button></div>
      </div>
      <div class="wk-nav"><button id="jd-prev">‹</button><div><b>${mon.getDate()} ${BULAN[mon.getMonth()]} – ${sun.getDate()} ${BULAN[sun.getMonth()]} ${sun.getFullYear()}</b><small>${rows.length ? `${new Set(rows.filter((r) => !r.off).map((r) => r.user_id || r.name)).size} staf dalam jadual` : "Tiada jadual"}</small></div><button id="jd-next">›</button></div>
      ${unl.length ? `<button class="alert a-amber" id="jd-unl" style="width:100%;margin-bottom:12px">⚠️ ${unl.length} nama belum ada dalam senarai staf — tekan untuk tambah</button>` : ""}
      ${rows.length ? `<div class="seg" id="jd-view" style="margin-bottom:12px"><button data-v="day" class="${view === "day" ? "on" : ""}">Ikut hari</button><button data-v="staff" class="${view === "staff" ? "on" : ""}">Ikut staf</button></div>` : ""}
      ${body}
      ${rows.length ? `<button class="btn danger mt" id="jd-del">Padam jadual minggu ini</button>` : ""}`;

    const re = () => adminJadual(el);
    $("#jd-prev").onclick = () => { S.jWeek = addDays(mon, -7); re(); };
    $("#jd-next").onclick = () => { S.jWeek = addDays(mon, 7); re(); };
    $("#jd-up").onclick = () => $("#jd-file").click();
    $("#jd-file").onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) jadualImport(f, re); };
    $("#jd-shift").onclick = () => shiftEdit(re);
    $$("#jd-view button").forEach((b) => (b.onclick = () => { S.jView = b.dataset.v; re(); }));
    $$(".dchips button").forEach((b) => (b.onclick = () => { S.jDay = b.dataset.d; re(); }));
    if ($("#jd-unl")) $("#jd-unl").onclick = () => nameMatch(unl, people, async (map) => {
      for (const [n, uid] of map) {
        if (uid === undefined) continue;
        const q = `name=eq.${encodeURIComponent(n)}&work_date=gte.${dateKey(mon)}&work_date=lte.${dateKey(sun)}`;
        if (uid === null) await S.sb.remove("schedules", q); else await S.sb.update("schedules", q, { user_id: uid });
      }
      await saveAliases(map);
      toast("Padanan disimpan", "ok"); re();
    }, new Map());
    $$(".jd-grid tr[data-w]").forEach((tr) => (tr.onclick = () => {
      const w = S.jWho.get(tr.dataset.w);
      openModal(`<h2>${esc(w.name)}</h2><p class="muted" style="margin:0 0 10px">${mon.getDate()} ${BULAN[mon.getMonth()]} – ${sun.getDate()} ${BULAN[sun.getMonth()]}</p>
        <div class="list">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDays(mon, i), rs = w.rs.filter((r) => r.work_date === dateKey(d));
          return `<div class="item"><div style="width:62px;flex:none"><b>${HARI[d.getDay()].slice(0, 3)}</b><div class="small muted">${d.getDate()} ${BULAN[d.getMonth()]}</div></div><div class="grow small">${
            rs.some((r) => r.off) ? '<span class="badge b-warn">Cuti</span>' : dayShift(rs) ? `<div><b>${esc(dayShift(rs).time)}</b> <span class="muted">${esc(dayShift(rs).label)}</span></div><div class="muted">${esc(dayShift(rs).stations.join(", "))}</div>` : '<span class="muted">—</span>'}</div></div>`; }).join("")}</div>
        <button class="btn ghost mt" id="jw-x">Tutup</button>`);
      $("#jw-x").onclick = closeModal;
    }));
    if ($("#jd-del")) $("#jd-del").onclick = () => confirmBox("Padam jadual minggu ini?", `Semua jadual ${mon.getDate()} ${BULAN[mon.getMonth()]} – ${sun.getDate()} ${BULAN[sun.getMonth()]} akan dipadam. Rekod kehadiran tidak terjejas.`, "Padam", async () => {
      try { await guard(() => S.sb.remove("schedules", `work_date=gte.${dateKey(mon)}&work_date=lte.${dateKey(sun)}`)); toast("Jadual dipadam", "ok"); re(); } catch (_) {}
    }, true);
  }

  function shiftEdit(done) {
    const sh = SHIFTS().map((x) => ({ ...x }));
    openModal(`<h2>Masa syif</h2><p class="muted" style="margin:0">Nama syif mesti sama dengan perkataan dalam tajuk jadual (cth. "JADUAL OPERASI KERJA <b>SIANG</b>").</p>
      ${sh.map((x, i) => `<div class="card mt" style="background:var(--bg);box-shadow:none"><label class="f" style="margin-top:0">Nama syif</label><input class="in" id="sh-l${i}" value="${esc(x.label)}" />
        <div class="grid2"><div><label class="f">Mula</label><input class="in" type="time" id="sh-s${i}" value="${hm(x.start)}" /></div><div><label class="f">Tamat</label><input class="in" type="time" id="sh-e${i}" value="${hm(x.end)}" /></div></div></div>`).join("")}
      <p class="small muted">Tamat 00:00 = 12 tengah malam. Masa baharu digunakan untuk jadual yang diupload selepas ini.</p>
      <div class="flex between mt"><div><b>Rehat untuk dua syif sahaja</b><div class="small muted">Staf satu syif tiada waktu rehat. Staf dua syif (cth. 08:00–12:00 malam) dapat rehat ${breakLimit()} minit.</div></div>
        <label class="switch"><input type="checkbox" id="sh-bdo" ${S.settings.break_double_only ? "checked" : ""}/><span></span></label></div>
      <div class="grid2 mt"><button class="btn ghost" id="sh-x">Batal</button><button class="btn" id="sh-go">Simpan</button></div>`);
    $("#sh-x").onclick = closeModal;
    $("#sh-go").onclick = async () => {
      const next = sh.map((x, i) => ({ key: x.key, label: $(`#sh-l${i}`).value.trim() || x.label, start: $(`#sh-s${i}`).value || x.start, end: $(`#sh-e${i}`).value || x.end }));
      const bdo = $("#sh-bdo").checked;
      try { await guard(() => S.sb.update("companies", `id=eq.${S.me.company_id}`, { shifts: next, break_double_only: bdo })); S.settings.shifts = next; S.settings.break_double_only = bdo; toast("Disimpan", "ok"); closeModal(); done(); } catch (_) {}
    };
  }

  async function saveAliases(map) {
    const rows = [];
    for (const [n, uid] of map) if (uid !== undefined) rows.push({ company_id: S.me.company_id, alias: normName(n), user_id: uid });
    if (rows.length) await S.sb.upsert("schedule_aliases", rows, "company_id,alias");
  }

  // Padankan nama dalam jadual dengan staf. cb(Map nama → user_id | null(abaikan) | undefined(biar))
  function nameMatch(names, people, cb, auto) {
    const act = people.filter((p) => p.active !== false);
    const opts = (sel) => `<option value="">— Belum dipadankan —</option><option value="__new" ${sel === "__new" ? "selected" : ""}>➕ Tambah sebagai staf baharu</option><option value="__skip" ${sel === "__skip" ? "selected" : ""}>🚫 Abaikan (bukan staf)</option>
      <optgroup label="Staf">${act.map((p) => `<option value="${p.id}" ${sel === p.id ? "selected" : ""}>${esc(p.name)}${p.staff_no ? " · " + esc(p.staff_no) : ""}</option>`).join("")}</optgroup>`;
    const un = names.filter((n) => !(auto && auto.has(n)));
    const ok = names.filter((n) => auto && auto.has(n));
    openModal(`<h2>Padankan nama</h2>
      <p class="muted" style="margin:0 0 8px">Pilih staf bagi setiap nama dalam jadual. Padanan akan <b>diingat</b> untuk minggu seterusnya.</p>
      ${un.length ? `<div class="sec-title" style="margin-top:6px;color:var(--err)">⚠️ Belum dipadankan (${un.length})</div>` : ""}
      ${un.map((n, i) => `<div class="nmatch"><b>${esc(n)}</b><select class="in" data-n="${esc(n)}">${opts(auto ? "__new" : "")}</select></div>`).join("")}
      ${ok.length ? `<details class="mt"><summary class="small" style="font-weight:700">✓ ${ok.length} nama dipadankan automatik (tekan untuk semak)</summary>
        ${ok.map((n) => `<div class="nmatch"><b>${esc(n)}</b><select class="in" data-n="${esc(n)}">${opts(auto.get(n) || "__skip")}</select></div>`).join("")}</details>` : ""}
      <div class="grid2 mt"><button class="btn ghost" id="nm-x">Batal</button><button class="btn" id="nm-go">Simpan</button></div>`);
    $("#nm-x").onclick = closeModal;
    $("#nm-go").onclick = async () => {
      const b = $("#nm-go"); b.disabled = true; b.textContent = "Menyimpan...";
      const map = new Map();
      try {
        for (const sel of $$("select[data-n]")) {
          const n = sel.dataset.n, v = sel.value;
          if (v === "__new") map.set(n, await S.sb.rpc("add_staff", { p_name: n, p_staff_no: "" }));
          else if (v === "__skip") map.set(n, null);
          else map.set(n, v || undefined);
        }
        closeModal();
        await cb(map);
      } catch (e) { b.disabled = false; b.textContent = "Simpan"; toast(e.message, "err"); }
    };
  }

  async function jadualImport(files, done) {
    S.modalLocked = true;
    openModal(`<div class="center"><div class="spin"></div><h3>Membaca jadual...</h3><p class="muted small">${files.map((f) => esc(f.name)).join("<br>")}</p></div>`, () => { S.modalLocked = false; });
    const fail = (msg) => { S.modalLocked = false; openModal(`<div class="center"><div class="big-ico err">${I.x}</div><h3>Tak dapat baca jadual</h3><p class="muted">${msg}</p></div><button class="btn mt" id="ji-x">Tutup</button>`); $("#ji-x").onclick = closeModal; };
    let tables = [];
    try {
      for (const f of files) {
        const t = await window.JADUAL.parsePdf(await f.arrayBuffer(), SHIFTS());
        if (!t.length) return fail(`<b>${esc(f.name)}</b>: tiada jadual dijumpai. Pastikan PDF dari Excel/Google Sheets (bukan gambar), dengan tarikh di baris tajuk (cth. ISNIN (07/12/26)).`);
        t.forEach((x) => (x.file = f.name));
        tables = tables.concat(t);
      }
    } catch (e) { return fail(esc(e.message || String(e))); }
    S.modalLocked = false;
    // syif tidak dikenal dari tajuk → HR pilih
    for (const t of tables) {
      if (t.shift) continue;
      t.shift = await new Promise((res) => {
        openModal(`<h2>Jadual syif apa?</h2><p class="muted">${esc(t.file)}<br><small>${esc(t.title || "(tiada tajuk)")}</small></p>
          ${SHIFTS().map((x) => `<button class="btn mt" data-k="${x.key}">${esc(x.label)} (${hm(x.start)}–${endTxt(x.end)})</button>`).join("")}`, () => res(null));
        $$("[data-k]").forEach((b) => (b.onclick = () => { const k = b.dataset.k; S.onModalClose = null; closeModal(); res(k); }));
      });
      if (!t.shift) return;
    }
    // senarai entri
    const entries = [];
    tables.forEach((t) => t.rows.forEach((r) => r.cells.forEach((cell, i) => cell.forEach((c) => {
      if (!c.name || IGNORE_NAME.test(c.name.trim())) return;
      entries.push({ date: t.dates[i], shift: t.shift, station: r.off ? null : r.station, name: c.name, note: c.note, off: r.off });
    }))));
    if (!entries.length) return fail("Jadual dijumpai tetapi tiada nama dibaca.");
    // padanan automatik
    let people, aliases;
    try { [people, aliases] = await Promise.all([S.sb.select("profiles", "select=id,name,staff_no,active&order=name.asc"), S.sb.select("schedule_aliases", "select=alias,user_id")]); }
    catch (e) { return fail(esc(e.message)); }
    const al = new Map(aliases.map((a) => [a.alias, a.user_id]));
    const names = [...new Set(entries.map((e) => e.name))].sort((a, b) => a.localeCompare(b));
    const auto = new Map();
    names.forEach((n) => {
      const k = normName(n);
      if (al.has(k)) return auto.set(n, al.get(k));
      const act = people.filter((p) => p.active !== false);
      let m = act.filter((p) => normName(p.name) === k || (p.staff_no && normName(p.staff_no) === k));
      if (!m.length) m = act.filter((p) => normName(p.name).split(" ")[0] === k);
      if (m.length === 1) auto.set(n, m[0].id);
    });
    const dates = [...new Set(entries.map((e) => e.date))].sort();
    const sum = tables.map((t) => `<b>${esc(shiftOf(t.shift).label)}</b> · ${t.rows.length} baris · ${fmtDateShort(parseKey(t.dates[0]))} – ${fmtDateShort(parseKey(t.dates[t.dates.length - 1]))}`).join("<br>");
    // ringkasan dahulu
    await new Promise((res) => {
      openModal(`<div class="center"><div class="big-ico ok">${I.ok}</div><h2 style="margin:6px 0">Jadual berjaya dibaca</h2></div>
        <div class="card" style="background:var(--bg);box-shadow:none"><p class="small" style="margin:0">${sum}</p>
        <p class="small" style="margin:8px 0 0">${names.length} nama · ${entries.filter((e) => !e.off).length} slot kerja · ${entries.filter((e) => e.off).length} cuti</p>
        ${auto.size ? `<p class="small" style="margin:8px 0 0">✓ ${auto.size} nama sudah ada dalam senarai staf</p>` : ""}
        ${names.length > auto.size ? `<p class="small" style="margin:6px 0 0">➕ <b>${names.length - auto.size}</b> nama baharu akan <b>ditambah sebagai staf</b> secara automatik</p>` : ""}</div>
        <p class="small muted">Jadual sedia ada bagi syif &amp; tarikh yang sama akan diganti.</p>
        <button class="btn mt" id="ji-go">Simpan jadual</button>
        <div class="grid2 mt"><button class="btn ghost" id="ji-x">Batal</button><button class="btn soft" id="ji-chk">Semak nama dulu</button></div>`, () => res(false));
      $("#ji-x").onclick = closeModal;
      $("#ji-go").onclick = () => { S.onModalClose = null; closeModal(); res("auto"); };
      $("#ji-chk").onclick = () => { S.onModalClose = null; closeModal(); res("check"); };
    }).then(async (go) => {
      if (!go) return;
      const doSave = async (map) => {
        S.modalLocked = true;
        openModal(`<div class="center"><div class="spin"></div><h3>Menyimpan jadual...</h3></div>`, () => { S.modalLocked = false; });
        try {
          await saveAliases(map);
          for (const t of tables) await S.sb.remove("schedules", `shift=eq.${encodeURIComponent(t.shift)}&work_date=gte.${t.dates[0]}&work_date=lte.${t.dates[t.dates.length - 1]}`);
          const out = entries.filter((e) => map.get(e.name) !== null).map((e) => {
            const x = shiftOf(e.shift);
            return { company_id: S.me.company_id, work_date: e.date, shift: e.shift, start_time: e.off ? null : x.start, end_time: e.off ? null : x.end,
              user_id: map.get(e.name) || null, name: e.name, station: e.station, note: e.note || null, off: e.off };
          });
          for (let i = 0; i < out.length; i += 400) await S.sb.insert("schedules", out.slice(i, i + 400));
          S.modalLocked = false; closeModal();
          S.jWeek = weekStart(parseKey(dates[0])); S.jDay = null;
          toast(`Jadual disimpan (${out.length} slot)`, "ok");
          done();
        } catch (e) { S.modalLocked = false; closeModal(); toast(e.message, "err"); }
      };
      if (go === "check") return nameMatch(names, people, doSave, auto);
      // automatik: nama yang belum ada → tambah sebagai staf
      const map = new Map(auto);
      const fresh = names.filter((n) => !auto.has(n));
      S.modalLocked = true;
      openModal(`<div class="center"><div class="spin"></div><h3>Menambah ${fresh.length} staf baharu...</h3></div>`, () => { S.modalLocked = false; });
      try {
        for (const n of fresh) map.set(n, await S.sb.rpc("add_staff", { p_name: n, p_staff_no: "" }));
      } catch (e) { S.modalLocked = false; closeModal(); return toast(e.message, "err"); }
      S.modalLocked = false;
      await doSave(map);
    });
  }

  // ---------- Notis ----------
  async function adminNotices(el) {
    el.innerHTML = `
      <div class="card">
        <h3>📢 Hantar notis kepada semua pekerja</h3>
        <label class="f" style="margin-top:0">Tajuk</label>
        <input class="in" id="nt-t" maxlength="80" placeholder="Cth: Mesyuarat bulanan" />
        <label class="f">Mesej</label>
        <textarea class="in" id="nt-b" rows="4" style="resize:none" placeholder="Cth: Semua staf diminta hadir di bilik mesyuarat pada Jumaat, 9 pagi."></textarea>
        <div class="flex between mt"><div><b>Penting</b><div class="small muted">Muncul sebagai popup — pekerja wajib tekan "Faham"</div></div>
          <label class="switch"><input type="checkbox" id="nt-imp" /><span></span></label></div>
        <button class="btn mt" id="nt-send">Hantar notis</button>
      </div>
      <div class="sec-title">Notis dihantar</div>
      <div id="nt-out"><div class="spin"></div></div>`;
    $("#nt-send").onclick = () => {
      const title = $("#nt-t").value.trim(), body = $("#nt-b").value.trim(), important = $("#nt-imp").checked;
      if (!title) return toast("Isi tajuk notis", "err");
      confirmBox("Hantar notis?", `Notis <b>${esc(title)}</b> akan dihantar kepada semua pekerja ${esc(S.settings.company_name || "")}${important ? " sebagai <b>notis penting</b>" : ""}.`, "Hantar", async () => {
        try { await guard(() => S.sb.insert("notices", { title, body, important })); toast("Notis dihantar", "ok"); adminNotices(el); } catch (_) {}
      });
    };
    const res = await guard(() => Promise.all([
      S.sb.select("notices", "select=*&order=created_at.desc&limit=50"),
      S.sb.select("notice_reads", "select=notice_id,user_id"),
      S.sb.select("profiles", "select=id,name,role&active=eq.true&order=name.asc"),
    ])).catch(() => null);
    const out = $("#nt-out");
    if (!res) { out.innerHTML = `<div class="card small">Jadual notis belum wujud. Jalankan SQL kemas kini v3.4 dalam Supabase.</div>`; return; }
    const [list, reads, people] = res;
    const staff = people.filter((p) => p.role !== "admin");
    const by = new Map(); reads.forEach((r) => { if (!by.has(r.notice_id)) by.set(r.notice_id, new Set()); by.get(r.notice_id).add(r.user_id); });
    out.innerHTML = list.length ? `<div class="list">${list.map((n) => {
      const got = by.get(n.id) || new Set(); const cnt = staff.filter((p) => got.has(p.id)).length;
      return `<div class="item" data-n="${n.id}" style="align-items:flex-start">
        <div class="grow"><div class="t1">${n.important ? "🔴 " : ""}${esc(n.title)}</div>
          <div class="t2">${fmtDateShort(new Date(n.created_at))} · ${fmtTime(new Date(n.created_at))}</div></div>
        <span class="badge ${cnt >= staff.length && staff.length ? "b-ok" : "b-mute"}">Dibaca ${cnt}/${staff.length}</span></div>`;
    }).join("")}</div>` : `<div class="list"><div class="empty">Belum ada notis.</div></div>`;
    $$(".item[data-n]", out).forEach((it) => (it.onclick = () => {
      const n = list.find((x) => x.id === +it.dataset.n); const got = by.get(n.id) || new Set();
      const yes = staff.filter((p) => got.has(p.id)), no = staff.filter((p) => !got.has(p.id));
      openModal(`${noticeHtml(n)}
        <div class="sec-title">Sudah baca (${yes.length})</div><div class="small">${yes.map((p) => esc(p.name)).join(", ") || "—"}</div>
        <div class="sec-title">Belum baca (${no.length})</div><div class="small" style="color:var(--err)">${no.map((p) => esc(p.name)).join(", ") || "—"}</div>
        <div class="grid2 mt"><button class="btn danger" id="nt-del">Padam</button><button class="btn ghost" id="nt-cl">Tutup</button></div>`);
      $("#nt-cl").onclick = closeModal;
      $("#nt-del").onclick = () => { closeModal(); confirmBox("Padam notis?", "Notis ini akan hilang daripada app semua pekerja.", "Padam", async () => {
        try { await guard(() => S.sb.remove("notices", `id=eq.${n.id}`)); toast("Notis dipadam", "ok"); adminNotices(el); } catch (_) {}
      }, true); };
    }));
  }

  // ---------- Rehat Lebih Had ----------
  function overBreakRows(sum) {
    const list = [];
    for (const g of sum) for (const b of g.breaks || []) if (b.over > 0) list.push({ g, b });
    list.sort((x, y) => new Date(y.b.out.ts) - new Date(x.b.out.ts));
    return list;
  }

  async function adminBreaks(el) {
    const seg = S.amaranSeg || "rehat";
    el.innerHTML = `<div class="seg" style="margin-bottom:12px"><button data-s="rehat" class="${seg === "rehat" ? "on" : ""}">☕ Rehat lebih had</button><button data-s="away" class="${seg === "away" ? "on" : ""}">📍 Luar kawasan</button></div><div id="am-body"></div>`;
    $$(".seg button", el).forEach((b) => (b.onclick = () => { S.amaranSeg = b.dataset.s; adminBreaks(el); }));
    const body = $("#am-body", el);
    if (seg === "away") return adminAway(body);
    return adminBreaksList(body);
  }

  async function fetchAway(from, to, userId) {
    let q = `select=*,profiles(name,staff_no)&order=start_ts.desc&limit=2000&start_ts=gte.${encodeURIComponent(from.toISOString())}&start_ts=lt.${encodeURIComponent(to.toISOString())}`;
    if (userId) q += `&user_id=eq.${userId}`;
    try { return await S.sb.select("away_events", q); }
    catch (e) { if (/away_events|schema cache|does not exist/i.test(e.message)) return null; throw e; }
  }

  async function adminAway(el) {
    const now = new Date();
    const f = S.awayFilter || { from: dateKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: dateKey(now) };
    S.awayFilter = f;
    el.innerHTML = `
      ${!monitorOn() ? `<div class="card small" style="background:var(--warn-l);color:#92400E">Pemantauan luar kawasan belum dihidupkan. Pergi ke <b>Tetapan → Pantau keluar kawasan</b>.</div>` : ""}
      <div class="card">
        <div class="chips" id="aw-chips">${periodChips()}</div>
        <div class="grid2">
          <div><label class="f">Dari</label><input class="in" type="date" id="aw-from" value="${f.from}" /></div>
          <div><label class="f">Hingga</label><input class="in" type="date" id="aw-to" value="${f.to}" /></div>
        </div>
        <button class="btn mt" id="aw-go2">Papar</button>
      </div>
      <div id="aw-out"></div>`;
    bindChips("#aw-chips", "#aw-from", "#aw-to", () => run());
    const run = async () => {
      f.from = $("#aw-from").value; f.to = $("#aw-to").value;
      if (!f.from || !f.to || f.from > f.to) return toast("Julat tarikh tidak sah", "err");
      const out = $("#aw-out");
      out.innerHTML = `<div class="spin"></div>`;
      const list = await guard(() => fetchAway(parseKey(f.from), addDays(parseKey(f.to), 1))).catch(() => undefined);
      if (list === undefined) { out.innerHTML = ""; return; }
      if (list === null) { out.innerHTML = `<div class="card small">Jadual <b>away_events</b> belum wujud. Jalankan SQL kemas kini v2.5 dalam Supabase.</div>`; return; }
      const per = new Map();
      list.forEach((e) => { const p = per.get(e.user_id) || { name: e.profiles?.name || "", n: 0, min: 0 }; p.n++; p.min += e.minutes || 0; per.set(e.user_id, p); });
      const tops = [...per.values()].sort((a, b) => b.n - a.n);
      out.innerHTML = `
        <div class="grid4" style="grid-template-columns:1fr 1fr">
          <div class="stat"><div class="n" style="color:var(--err)">${list.length}</div><div class="l">Kali keluar kawasan</div></div>
          <div class="stat"><div class="n">${tops.length}</div><div class="l">Pekerja terlibat</div></div>
        </div>
        ${tops.length ? `<div class="sec-title">Ikut pekerja</div><div class="list">${tops.map((p) => `
          <div class="item"><div class="avatar" style="background:var(--err-l);color:var(--err)">${esc(initials(p.name))}</div>
            <div class="grow"><div class="t1">${esc(p.name)}</div><div class="t2">Jumlah ${fmtDur(p.min)} di luar kawasan</div></div>
            <span class="badge b-err">${p.n} kali</span></div>`).join("")}</div>` : ""}
        <div class="sec-title">Senarai (${list.length})</div>
        <div class="list">${list.length ? list.map((e) => { const a = new Date(e.start_ts), b = e.end_ts ? new Date(e.end_ts) : null; return `
          <div class="item" style="align-items:flex-start">
            <div class="grow">
              <div class="t1">${esc(e.profiles?.name || "")}</div>
              <div class="t2">${fmtDateShort(a)} · ${fmtTime(a)} → ${b ? fmtTime(b) : "belum kembali"} · ${e.max_distance_m ?? "?"} m</div>
              <div class="small" style="margin-top:6px;color:#7F1D1D">📝 ${esc(e.reason)}</div>
              ${e.lat != null ? `<a class="small" href="https://www.google.com/maps?q=${e.lat},${e.lng}" target="_blank">Lihat lokasi di peta</a>` : ""}
            </div>
            <span class="badge b-err">${e.minutes ?? "?"} min</span>
          </div>`; }).join("") : `<div class="empty">👍 Tiada pekerja keluar kawasan dalam tempoh ini.</div>`}</div>`;
    };
    $("#aw-go2").onclick = run;
    run();
  }

  async function adminBreaksList(el) {
    const now = new Date();
    const f = S.brkFilter || { from: dateKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: dateKey(now) };
    S.brkFilter = f;
    el.innerHTML = `
      <div class="card">
        <div class="chips" id="bk-chips">${periodChips()}</div>
        <div class="grid2">
          <div><label class="f">Dari</label><input class="in" type="date" id="bk-from" value="${f.from}" /></div>
          <div><label class="f">Hingga</label><input class="in" type="date" id="bk-to" value="${f.to}" /></div>
        </div>
        <button class="btn mt" id="bk-go">Papar</button>
      </div>
      <div id="bk-out"></div>`;
    bindChips("#bk-chips", "#bk-from", "#bk-to", () => run());
    const run = async () => {
      f.from = $("#bk-from").value; f.to = $("#bk-to").value;
      if (!f.from || !f.to || f.from > f.to) return toast("Julat tarikh tidak sah", "err");
      const out = $("#bk-out");
      out.innerHTML = `<div class="spin"></div>`;
      const rows = await guard(() => fetchAttendance({ from: parseKey(f.from), to: addDays(parseKey(f.to), 1) })).catch(() => null);
      if (!rows) { out.innerHTML = ""; return; }
      const list = overBreakRows(summarize(rows));
      const per = new Map();
      list.forEach(({ g, b }) => { const p = per.get(g.user_id) || { name: g.name, n: 0, min: 0 }; p.n++; p.min += b.over; per.set(g.user_id, p); });
      const tops = [...per.values()].sort((a, b) => b.n - a.n);
      out.innerHTML = `
        <div class="grid4" style="grid-template-columns:1fr 1fr">
          <div class="stat"><div class="n" style="color:var(--err)">${list.length}</div><div class="l">Kali lebih had</div></div>
          <div class="stat"><div class="n">${tops.length}</div><div class="l">Pekerja terlibat</div></div>
        </div>
        ${tops.length ? `<div class="sec-title">Ikut pekerja</div><div class="list">${tops.map((p) => `
          <div class="item"><div class="avatar" style="background:var(--err-l);color:var(--err)">${esc(initials(p.name))}</div>
            <div class="grow"><div class="t1">${esc(p.name)}</div><div class="t2">Jumlah lebih ${fmtDur(p.min)}</div></div>
            <span class="badge b-err">${p.n} kali</span></div>`).join("")}</div>` : ""}
        <div class="sec-title">Senarai (${list.length})</div>
        <div class="list">${list.length ? list.map(({ g, b }, i) => `
          <div class="item" data-i="${i}" style="align-items:flex-start">
            <div class="grow">
              <div class="t1">${esc(g.name)}</div>
              <div class="t2">${fmtDateShort(parseKey(g.date))} · ${fmtTime(new Date(b.out.ts))} → ${b.in ? fmtTime(new Date(b.in.ts)) : "belum tamat"}</div>
              ${b.reason ? `<div class="small" style="margin-top:6px;color:#7F1D1D">📝 ${esc(b.reason)}</div>` : b.over > breakGrace() && b.in ? `<div class="small muted" style="margin-top:6px">Tiada alasan</div>` : ""}
            </div>
            <div class="times"><span class="badge b-err">+${Math.round(b.over)}m</span><div class="muted" style="margin-top:4px">${fmtDur(b.min)}</div></div>
          </div>`).join("") : `<div class="empty">👍 Tiada rehat melebihi had dalam tempoh ini.</div>`}</div>`;
      $$(".item[data-i]", out).forEach((it) => (it.onclick = () => dayDetail(list[+it.dataset.i].g)));
    };
    $("#bk-go").onclick = run;
    run();
  }

  // ---------- Pilihan tempoh pantas ----------
  function periodRange(k) {
    const t = startOfDay(new Date());
    const dow = (t.getDay() + 6) % 7;               // Isnin = 0
    if (k === "today") return [t, t];
    if (k === "week") return [addDays(t, -dow), t];
    if (k === "lastweek") return [addDays(t, -dow - 7), addDays(t, -dow - 1)];
    if (k === "month") return [new Date(t.getFullYear(), t.getMonth(), 1), t];
    if (k === "lastmonth") return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)];
  }
  function periodChips() {
    return [["today", "Hari ini"], ["week", "Minggu ini"], ["lastweek", "Minggu lepas"], ["month", "Bulan ini"], ["lastmonth", "Bulan lepas"]]
      .map(([k, l]) => `<button class="chip" data-p="${k}">${l}</button>`).join("");
  }
  function bindChips(box, fromSel, toSel, after) {
    $$(box + " .chip").forEach((c) => (c.onclick = () => {
      const [a, b] = periodRange(c.dataset.p);
      $(fromSel).value = dateKey(a); $(toSel).value = dateKey(b);
      $$(box + " .chip").forEach((x) => x.classList.toggle("on", x === c));
      after();
    }));
  }

  // ---------- Rekod & Laporan ----------
  // ---------- Laporan ----------
  const BULAN_PENUH = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
  // Tarikh tutup gaji (1–28); kosong = akhir bulan
  const closeDay = () => { const c = S.settings && S.settings.payroll_close_day; return c >= 1 && c <= 31 ? c : null; };
  const dim = (y, m) => new Date(y, m + 1, 0).getDate();                 // bilangan hari dalam bulan
  const onDay = (y, m, c) => new Date(y, m, Math.min(c, dim(y, m)));     // cth. 31 hb → 30 Nov / 28 Feb
  const dmy = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  function repRange(r) {
    if (r.custom) return [parseKey(r.custom.from), parseKey(r.custom.to)];
    const d = startOfDay(r.anchor);
    if (r.mode === "day") return [d, d];
    if (r.mode === "week") { const m = addDays(d, -((d.getDay() + 6) % 7)); return [m, addDays(m, 6)]; }
    const c = closeDay();
    if (!c) return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)];
    // kitaran closing: tarikh closing bulan lepas hingga tarikh closing bulan ini (cth. 27/11 – 27/12)
    const endM = d.getDate() > onDay(d.getFullYear(), d.getMonth(), c).getDate() ? d.getMonth() + 1 : d.getMonth();
    return [onDay(d.getFullYear(), endM - 1, c), onDay(d.getFullYear(), endM, c)];
  }
  function repLabel(r) {
    const [a, b] = repRange(r);
    if (r.custom) return `${dmy(a)} – ${dmy(b)}`;
    if (r.mode === "day") return dateKey(a) === dateKey(new Date()) ? `Hari ini · ${fmtDateShort(a)}` : fmtDate(a);
    if (r.mode === "week") return `${a.getDate()} ${BULAN[a.getMonth()]} – ${b.getDate()} ${BULAN[b.getMonth()]} ${b.getFullYear()}`;
    if (closeDay()) return `${dmy(a)} – ${dmy(b)}`;
    return `${BULAN_PENUH[a.getMonth()]} ${a.getFullYear()}`;
  }
  function repShift(r, dir) {
    const d = new Date(r.anchor);
    if (r.mode === "day") d.setDate(d.getDate() + dir);
    else if (r.mode === "week") d.setDate(d.getDate() + 7 * dir);
    else { const y = d.getFullYear(), m = d.getMonth() + dir; r.anchor = closeDay() ? onDay(y, m, closeDay()) : new Date(y, m, 1); return; }
    r.anchor = d;
  }

  async function adminRecords(el) {
    const r = S.rep || (S.rep = { mode: "month", anchor: new Date(), custom: null });
    const [from, to] = repRange(r);
    const isFuture = (() => { if (r.custom) return true; const n = { ...r, anchor: new Date(r.anchor) }; repShift(n, 1); return repRange(n)[0] > new Date(); })();
    el.innerHTML = `
      <div class="rep-head">
        <div class="seg" id="rp-mode">
          <button data-m="day" class="${!r.custom && r.mode === "day" ? "on" : ""}">Hari</button>
          <button data-m="week" class="${!r.custom && r.mode === "week" ? "on" : ""}">Minggu</button>
          <button data-m="month" class="${!r.custom && r.mode === "month" ? "on" : ""}">Bulan</button>
          <button data-m="custom" class="${r.custom ? "on" : ""}">Tarikh</button>
        </div>
        <div class="rep-nav">
          <button id="rp-prev" ${r.custom ? "disabled" : ""}>‹</button>
          <div class="grow center"><b>${esc(repLabel(r))}</b>${r.custom ? `<button class="rp-x" id="rp-custom">Tukar tarikh</button>` : !r.custom && r.mode === "month" ? `<div class="small muted">${closeDay() ? `Closing ${closeDay()} hb setiap bulan` : "Closing akhir bulan"}</div>` : ""}</div>
          <button id="rp-next" ${r.custom || isFuture ? "disabled" : ""}>›</button>
        </div>
      </div>
      <div id="rp-body"><div class="spin"></div></div>`;
    const pickDates = () => {
      openModal(`<h2>Pilih tarikh laporan</h2>
        <p class="small muted" style="margin:0">Contoh: 26 Nov hingga 25 Dis untuk syarikat yang tutup gaji 25 hb.</p>
        <div class="grid2"><div><label class="f">Dari</label><input class="in" type="date" id="rc-f" value="${dateKey(from)}" /></div>
        <div><label class="f">Hingga</label><input class="in" type="date" id="rc-t" value="${dateKey(to)}" /></div></div>
        <div class="grid2 mt"><button class="btn ghost" id="rc-no">Batal</button><button class="btn" id="rc-ok">Papar</button></div>`);
      $("#rc-no").onclick = closeModal;
      $("#rc-ok").onclick = () => {
        const f = $("#rc-f").value, t = $("#rc-t").value;
        if (!f || !t || f > t) return toast("Julat tarikh tidak sah", "err");
        r.custom = { from: f, to: t }; closeModal(); adminRecords(el);
      };
    };
    $$("#rp-mode button", el).forEach((b) => (b.onclick = () => {
      if (b.dataset.m === "custom") return pickDates();
      r.mode = b.dataset.m; r.custom = null; r.anchor = new Date(); adminRecords(el);
    }));
    $("#rp-prev").onclick = () => { repShift(r, -1); adminRecords(el); };
    $("#rp-next").onclick = () => { repShift(r, 1); adminRecords(el); };
    if ($("#rp-custom")) $("#rp-custom").onclick = pickDates;

    const res = await guard(() => Promise.all([
      fetchAttendance({ from, to: addDays(to, 1) }),
      S.sb.select("profiles", "select=id,name,staff_no,role,active&order=name.asc"),
    ])).catch(() => null);
    const body = $("#rp-body");
    if (!body || S.tab !== "records") return;
    if (!res) { body.innerHTML = `<div class="empty">Gagal memuat laporan.</div>`; return; }
    const [rows, people] = res;
    const sum = summarize(rows);
    const totalMin = sum.reduce((a, g) => a + (g.minutes || 0), 0);
    const daysPresent = sum.filter((g) => g.in).length;
    const daysWithMin = sum.filter((g) => g.minutes != null).length;
    const overN = sum.reduce((a, g) => a + (g.breaks || []).filter((b) => b.over > 0).length, 0);
    const byUser = new Map();
    for (const g of sum) {
      const u = byUser.get(g.user_id) || { days: 0, min: 0, mDays: 0, over: 0, short: 0, ot: 0, list: [] };
      u.ot += g.otMin || 0;
      if (g.in) u.days++;
      if (g.minutes != null) { u.min += g.minutes; u.mDays++; }
      u.over += (g.breaks || []).filter((b) => b.over > 0).length;
      if (g.shortMin > 0) u.short++;
      u.list.push(g); byUser.set(g.user_id, u);
    }
    const staff = people.filter((p) => byUser.has(p.id) || (p.active && p.role !== "admin"));
    staff.sort((a, b) => (byUser.get(b.id)?.min || 0) - (byUser.get(a.id)?.min || 0) || a.name.localeCompare(b.name));
    const f = { from: dateKey(from), to: dateKey(to) };

    body.innerHTML = `
      <div class="rep-sum">
        <div><span>Jumlah jam kerja</span><b>${fmtDur(totalMin)}</b></div>
        <div><span>Hari hadir</span><b>${daysPresent}</b></div>
        <div><span>Purata sehari</span><b>${daysWithMin ? fmtDur(totalMin / daysWithMin) : "—"}</b></div>
        <div class="${overN ? "bad" : ""}"><span>Lebih rehat</span><b>${overN} kali</b></div>
      </div>
      <div class="sec-title">Ikut pekerja</div>
      <div class="plist">${staff.length ? staff.map((p) => {
        const u = byUser.get(p.id);
        const extra = !u ? "Tiada rekod" : [`${u.days} hari`, u.over ? `<span style="color:var(--err)">${u.over} lebih rehat</span>` : u.mDays ? `purata ${fmtDur(u.min / u.mDays)}` : "", u.ot ? `<span style="color:var(--brand)">OT ${fmtDur(u.ot)}</span>` : "", u.short ? `<span style="color:var(--warn)">${u.short} kurang jam</span>` : ""].filter(Boolean).join(" · ");
        return `<div class="prow" data-u="${p.id}">
          <div class="avatar ${u ? "" : "av-absent"}">${esc(initials(p.name))}</div>
          <div class="grow"><div class="t1">${esc(p.name)}</div><div class="t2"><span>${extra}</span></div></div>
          <div class="pt">${u ? `<b>${fmtDur(u.min)}</b>` : ""}</div><span class="chev">›</span>
        </div>`;
      }).join("") : `<div class="empty">Tiada pekerja.</div>`}</div>
      <button class="btn mt xls" id="ex-xlsx">${I.list.replace("<svg", '<svg width="20" height="20" fill="#fff"')} Muat turun Excel</button>
      <p class="small muted center" style="margin:8px 0 0">2 tab: Ringkasan &amp; Harian — boleh dibuka dalam Excel atau Google Sheets</p>`;

    $$(".prow[data-u]", body).forEach((it) => (it.onclick = () => {
      const p = people.find((x) => x.id === it.dataset.u), u = byUser.get(p.id);
      if (!u) return toast(`${p.name} tiada rekod dalam tempoh ini`);
      const days = [...u.list].sort((a, b) => (a.date < b.date ? 1 : -1));
      openModal(`
        <div class="flex between"><div><h2 style="margin:0">${esc(p.name)}</h2><div class="small muted">${esc(repLabel(r))}</div></div><button class="icon-btn" id="ed-x" style="background:#F1F3F8">${I.x.replace("<svg", '<svg width="18" height="18" fill="#475069"')}</button></div>
        <div class="rep-sum mt" style="grid-template-columns:repeat(${useDaily() ? 4 : 3},1fr)">
          <div><span>Jam kerja</span><b>${fmtDur(u.min)}</b></div>
          <div><span>Hari hadir</span><b>${u.days}</b></div>
          ${useDaily() ? `<div><span>Lebih masa</span><b>${fmtDur(u.ot)}</b></div>` : ""}
          <div class="${u.over ? "bad" : ""}"><span>Lebih rehat</span><b>${u.over}</b></div>
        </div>
        <div class="dlist mt">${days.map((g, i) => {
          const bad = g.breakOver || g.shortMin > 0 || !g.in;
          return `<div class="drow ${bad ? "bad" : ""}" data-i="${i}">
            <div class="dd"><b>${parseKey(g.date).getDate()}</b><small>${HARI[parseKey(g.date).getDay()].slice(0, 3)}</small></div>
            <div class="grow"><div class="t1">${g.in ? fmtTime(new Date(g.in.ts)) : "--:--"} → ${g.out ? fmtTime(new Date(g.out.ts)) : "--:--"}</div>
              <div class="t2">${g.breakMin != null ? `Rehat ${fmtDur(g.breakMin)}${g.breakOver ? ` <span style="color:var(--err)">(+${g.breakOver}m)</span>` : ""}` : "Tiada rehat"}${g.shortMin > 0 ? ` · <span style="color:var(--warn)">kurang ${fmtDur(g.shortMin)}</span>` : ""}${g.otMin > 0 ? ` · <span style="color:var(--brand)">OT ${fmtDur(g.otMin)}</span>` : ""}</div>
              ${(g.breakReasons || []).length ? `<div class="small" style="color:#7F1D1D;margin-top:2px">📝 ${esc(g.breakReasons.join(" | "))}</div>` : ""}</div>
            <div class="pt"><b>${fmtDur(g.minutes)}</b></div></div>`;
        }).join("")}</div>`);
      $("#ed-x").onclick = closeModal;
      $$(".drow", $("#modal-body")).forEach((d) => (d.onclick = () => { const g = days[+d.dataset.i]; closeModal(); dayDetail(g); }));
    }));

    $("#ex-xlsx").onclick = async () => {
      const b = $("#ex-xlsx"); b.disabled = true;
      let away = [];
      try { away = (await fetchAway(from, addDays(to, 1))) || []; } catch (_) {}
      let lvs = [];
      try { lvs = (await fetchLeaves(parseKey(f.from), parseKey(f.to))) || []; } catch (_) {}
      try { exportXlsx(rows, sum, f, "", away, lvs); } catch (e) { toast("Gagal jana laporan: " + e.message, "err"); }
      b.disabled = false;
    };
  }

  // ---------- Laporan Excel ----------
  function exportXlsx(raw, sum, f, who, away, leaves) {
    const co = (S.settings && S.settings.company_name) || APP_NAME;
    // masa sebenar Excel (pecahan hari) dipapar sebagai [h]:mm — boleh guna formula
    const tm = (m) => (m == null ? "" : { v: Math.round(m) / 1440, s: "hm" });
    const period = `${fmtDate(parseKey(f.from))} hingga ${fmtDate(parseKey(f.to))}`;
    const head = (title, cols) => [[{ v: `${co} — ${title}`, s: "t" }], [period], [], cols.map((c) => ({ v: c, s: "h" }))];
    const H = 4;

    // luar kawasan ikut pekerja + tarikh
    const awayBy = new Map();
    (away || []).forEach((e) => { const k = e.user_id + "|" + dateKey(new Date(e.start_ts)); if (!awayBy.has(k)) awayBy.set(k, []); awayBy.get(k).push(e); });

    // catatan ringkas untuk satu hari
    const notes = (g) => {
      const n = [];
      if (!g.in) n.push("Tiada mula kerja");
      if (g.in && !g.out && g.date !== dateKey(new Date())) n.push("Tiada tamat kerja");
      (g.breaks || []).filter((b) => b.over > 0).forEach((b) => n.push(`Lebih rehat ${Math.round(b.over)} min${b.reason ? ` (${b.reason})` : ""}`));
      if (g.shortMin > 0) n.push(`Kurang jam ${fmtHM(g.shortMin)}`);
      if (g.lateMin > 0) n.push(`Lewat ${g.lateMin} min`);
      (awayBy.get(g.user_id + "|" + g.date) || []).forEach((e) => n.push(`Luar kawasan ${e.minutes ?? "?"} min (${e.reason})`));
      return n.join("; ");
    };

    // 1. Ringkasan ikut pekerja
    const per = new Map();
    for (const g of sum) {
      const a = per.get(g.user_id) || { name: g.name, staff_no: g.staff_no, days: 0, min: 0, mDays: 0, over: 0, short: 0, away: 0, ot: 0 };
      a.ot += g.otMin || 0;
      if (g.in) a.days++;
      if (g.minutes != null) { a.min += g.minutes; a.mDays++; }
      a.over += (g.breaks || []).filter((b) => b.over > 0).length;
      if (g.shortMin > 0) a.short++;
      per.set(g.user_id, a);
    }
    (away || []).forEach((e) => { const a = per.get(e.user_id); if (a) a.away++; });
    // MC / Cuti: kira hari dalam tempoh laporan
    const lvDays = [];
    (leaves || []).forEach((l) => {
      for (let d = parseKey(l.date_from > f.from ? l.date_from : f.from); dateKey(d) <= (l.date_to < f.to ? l.date_to : f.to); d = addDays(d, 1)) {
        lvDays.push({ user_id: l.user_id, date: dateKey(d), l });
        let a = per.get(l.user_id);
        if (!a) { a = { name: (l.profiles && l.profiles.name) || "?", staff_no: (l.profiles && l.profiles.staff_no) || "", days: 0, min: 0, mDays: 0, over: 0, short: 0, away: 0, ot: 0 }; per.set(l.user_id, a); }
        a.lv = (a.lv || 0) + 1;
      }
    });
    const people = [...per.values()].sort((x, y) => x.name.localeCompare(y.name));
    const cols1 = ["No Pekerja", "Nama", "Hari Hadir", "Jumlah Jam", "Purata Sehari"]
      .concat(useDaily() ? ["Lebih Masa (OT)", "Kurang Jam (hari)"] : []).concat(["MC / Cuti (hari)", "Lebih Rehat (kali)", "Luar Kawasan (kali)"]);
    const red = (n) => (n ? { v: n, s: "r" } : 0);
    const rows1 = head("Ringkasan Kehadiran", cols1)
      .concat(people.map((a) => [a.staff_no, a.name, a.days, tm(a.min), a.mDays ? tm(a.min / a.mDays) : ""]
        .concat(useDaily() ? [tm(a.ot), red(a.short)] : []).concat([a.lv || 0, red(a.over), red(a.away)])));
    const merges1 = [];
    if (useDaily()) { rows1.push([], [`Sasaran ${fmtHM(dailyMin())} jam sehari (${inclBreak() ? "termasuk" : "tidak termasuk"} rehat). Jumlah Jam dalam format jam:minit.`]); merges1.push(`A${rows1.length}:${XLSX_LITE.colName(cols1.length - 1)}${rows1.length}`); }

    // 2. Harian — disusun ikut nama, kemudian tarikh
    const lvRows = lvDays.filter((x) => !sum.some((g) => g.user_id === x.user_id && g.date === x.date))
      .map((x) => ({ user_id: x.user_id, date: x.date, name: per.get(x.user_id).name, leave: x.l }));
    const daily = [...sum, ...lvRows].sort((a, b) => a.name.localeCompare(b.name) || (a.date < b.date ? -1 : 1));
    const rows2 = head("Kehadiran Harian", ["Tarikh", "Hari", "Nama", "Mula Kerja", "Tamat Kerja", "Rehat (min)", "Jam Kerja"].concat(useDaily() ? ["Lebih Masa (OT)"] : []).concat(["Catatan"]));
    let last = null;
    daily.forEach((g) => {
      if (last && last !== g.user_id) rows2.push([]);
      last = g.user_id;
      const d = parseKey(g.date);
      if (g.leave) {
        rows2.push([g.date, HARI[d.getDay()], g.name, "", "", "", ""].concat(useDaily() ? [""] : []).concat([{ v: `${(LEAVE[g.leave.kind] || LEAVE.lain).l}${g.leave.note ? " — " + g.leave.note : ""}`, s: "b" }]));
        return;
      }
      const n = notes(g);
      rows2.push([g.date, HARI[d.getDay()], g.name, g.in ? fmtTime(new Date(g.in.ts)) : "", g.out ? fmtTime(new Date(g.out.ts)) : "",
        g.breakMin != null ? Math.round(g.breakMin) : "", tm(g.minutes)].concat(useDaily() ? [g.otMin > 0 ? tm(g.otMin) : ""] : []).concat([n ? { v: n, s: "r" } : ""]));
    });
    if (!daily.length) rows2.push(["Tiada rekod dalam tempoh ini."]);

    // tajuk & tempoh digabung merentas lajur supaya lajur pertama tidak jadi lebar
    const top = (n) => [`A1:${XLSX_LITE.colName(n - 1)}1`, `A2:${XLSX_LITE.colName(n - 1)}2`];
    const sheets = [
      { name: "Ringkasan", freeze: H, widths: [12, 26, 11, 13, 14].concat(useDaily() ? [16, 17] : []).concat([15, 17, 18]), rows: rows1, merges: top(cols1.length).concat(merges1) },
      { name: "Harian", freeze: H, widths: [12, 9, 24, 11, 11, 11, 11].concat(useDaily() ? [14] : []).concat([60]), rows: rows2, merges: top(useDaily() ? 9 : 8) },
    ];
    const bytes = XLSX_LITE.build(sheets);
    const name = `Kehadiran_${co.replace(/[^A-Za-z0-9]+/g, "_")}_${f.from}_${f.to}.xlsx`;
    const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (isAndroid && window.AndroidBridge.shareBase64) return window.AndroidBridge.shareBase64(name, XLSX_LITE.toBase64(bytes), mime);
    const blob = new Blob([bytes], { type: mime });
    // iPhone/iPad: buka menu Kongsi (WhatsApp, Fail, Mel...) jika boleh
    if (isIOS && navigator.canShare) {
      const file = new File([blob], name, { type: mime });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: name }).catch((e) => { if (e && e.name !== "AbortError") dl(); });
        return bytes;
      }
    }
    function dl() {
      const el = document.createElement("a");
      el.href = URL.createObjectURL(blob);
      el.download = name; document.body.appendChild(el); el.click(); el.remove();
    }
    dl();
    return bytes;
  }
  window.__exportXlsx = exportXlsx; // untuk ujian

  function csv(rows) {
    const cell = (v) => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  }
  function saveFile(name, content) {
    if (isAndroid) return window.AndroidBridge.shareFile(name, content, "text/csv");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function exportSummary(sum, f) {
    const rows = [["Tarikh", "Hari", "No Pekerja", "Nama", "Masuk", "Keluar", "Jam Kerja", "Minit Kerja", "Lewat (minit)", "Balik Awal (minit)", "Keluar Rehat", "Habis Rehat", "Minit Rehat", "Lebih Rehat (minit)", "Jarak Masuk (m)", "Status"]];
    [...sum].sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? -1 : 1)).forEach((g) => {
      const d = parseKey(g.date);
      rows.push([g.date, HARI[d.getDay()], g.staff_no, g.name,
        g.in ? fmtTime(new Date(g.in.ts)) : "", g.out ? fmtTime(new Date(g.out.ts)) : "",
        g.minutes != null ? fmtDur(g.minutes) : "", g.minutes != null ? Math.round(g.minutes) : "",
        g.in && g.lateMin != null ? g.lateMin : "", g.out && g.earlyMin != null ? g.earlyMin : "",
        g.breakOuts.map((r) => fmtTime(new Date(r.ts))).join(" / "), g.breakIns.map((r) => fmtTime(new Date(r.ts))).join(" / "),
        g.breakMin != null ? Math.round(g.breakMin) : "", g.breakOver || "",
        g.in && g.in.distance_m != null ? Math.round(g.in.distance_m) : "",
        !g.in ? "Tiada mula kerja" : !useWH() ? "Hadir" : g.lateMin > 0 ? "Lewat" : "Tepat masa"]);
    });
    saveFile(`Kehadiran_${f.from}_hingga_${f.to}.csv`, csv(rows));
  }
  function exportRaw(list, f) {
    const rows = [["Tarikh", "Masa", "No Pekerja", "Nama", "Jenis", "Latitud", "Longitud", "Ketepatan GPS (m)", "Jarak Pejabat (m)", "Ada Gambar", "Catatan"]];
    list.forEach((r) => {
      const d = new Date(r.ts);
      rows.push([dateKey(d), fmtTime(d, true), r.profiles?.staff_no || "", r.profiles?.name || "", (TYPE[r.type] || TYPE.in).done,
        r.lat ?? "", r.lng ?? "", r.accuracy_m != null ? Math.round(r.accuracy_m) : "", r.distance_m != null ? Math.round(r.distance_m) : "",
        r.selfie_path ? "Ya" : "Tidak", r.note || ""]);
    });
    saveFile(`Punch_${f.from}_hingga_${f.to}.csv`, csv(rows));
  }

  // ---------- Tetapan ----------
  function adminSettings(el) {
    const s = S.settings;
    const grp = (id, ic, title, sub, inner, open) => `<details class="grp" ${open ? "open" : ""}><summary><span class="mi mi-gray">${ic}</span><div class="grow"><b>${title}</b><small>${sub}</small></div><i>›</i></summary><div class="grp-b">${inner}</div></details>`;
    el.innerHTML = `
      ${grp("co", I.users, "Syarikat", esc(s.company_name || ""), `
        <label class="f" style="margin-top:0">Nama syarikat</label><input class="in" id="st-co" value="${esc(s.company_name || "")}" />`)}
      ${grp("loc", I.pin, "Lokasi pejabat", s.office_lat != null ? `Radius ${s.radius_m} m${s.away_monitor ? " · dipantau" : ""}` : "Belum ditetapkan", `
        <button class="btn soft" id="st-here">${I.pin.replace("<svg", '<svg width="18" height="18" fill="currentColor"')} Guna lokasi saya sekarang</button>
        <div class="grid2">
          <div><label class="f">Latitud</label><input class="in" id="st-lat" inputmode="decimal" value="${s.office_lat ?? ""}" /></div>
          <div><label class="f">Longitud</label><input class="in" id="st-lng" inputmode="decimal" value="${s.office_lng ?? ""}" /></div>
        </div>
        <label class="f">Radius dibenarkan (meter)</label><input class="in" type="number" id="st-rad" min="20" value="${s.radius_m ?? 150}" />
        <p class="small muted" id="st-map" style="margin:8px 0 0">${s.office_lat != null ? `<a href="https://www.google.com/maps?q=${s.office_lat},${s.office_lng}" target="_blank">Lihat lokasi di peta</a>` : "Kosongkan latitud/longitud untuk matikan semakan lokasi."}</p>
        <div class="hr-line"></div>
        <div class="flex between"><div><b>Pantau keluar kawasan</b><div class="small muted">Semasa bekerja. Pekerja wajib tunjuk sebab jika keluar radius terlalu lama.</div></div>
          <label class="switch"><input type="checkbox" id="st-aw" ${s.away_monitor ? "checked" : ""}/><span></span></label></div>
        <label class="f">Amaran selepas berada di luar (minit)</label>
        <input class="in" type="number" id="st-awm" min="1" value="${awayMin()}" />`, s.office_lat == null)}
      ${grp("wh", I.today, "Waktu & jam bekerja", useDaily() ? `${(s.daily_hours || 8)} jam sehari · ${inclBreak() ? "termasuk" : "tanpa"} rehat` : useWH() ? `${(s.work_start || "").slice(0, 5)}–${(s.work_end || "").slice(0, 5)}` : "Jadual bebas", `
        <div class="flex between"><div><b>Waktu kerja tetap</b><div class="small muted">OFF jika pekerja ikut jadual sendiri — tiada kiraan lewat / balik awal</div></div>
          <label class="switch"><input type="checkbox" id="st-wh" ${useWH() ? "checked" : ""}/><span></span></label></div>
        <div class="grid2" id="st-wh-box" style="${useWH() ? "" : "display:none"}">
          <div><label class="f">Mula kerja</label><input class="in" type="time" id="st-ws" value="${esc((s.work_start || "09:00").slice(0, 5))}" /></div>
          <div><label class="f">Tamat kerja</label><input class="in" type="time" id="st-we" value="${esc((s.work_end || "18:00").slice(0, 5))}" /></div>
        </div>
        <div class="hr-line"></div>
        <div class="flex between"><div><b>Jam bekerja sehari</b><div class="small muted">Sasaran jam kerja setiap hari</div></div>
          <label class="switch"><input type="checkbox" id="st-dh" ${useDaily() ? "checked" : ""}/><span></span></label></div>
        <div id="st-dh-box" style="${useDaily() ? "" : "display:none"}">
          <label class="f">Jumlah jam sehari</label>
          <input class="in" type="number" id="st-dhv" min="1" max="24" step="0.5" value="${s.daily_hours || 8}" />
        </div>
        <label class="f">Kiraan jam bekerja</label>
        <div class="seg" id="st-ib">
          <button data-v="0" class="${inclBreak() ? "" : "on"}">Tidak termasuk rehat</button>
          <button data-v="1" class="${inclBreak() ? "on" : ""}">Termasuk rehat</button>
        </div>
        <p class="small muted" style="margin:8px 0 0" id="st-ib-txt"></p>`)}
      ${grp("brk", I.cup, "Rehat", `${breakLimit()} minit sehari · fleksibel · alasan jika lewat ${breakGrace()} minit`, `
        <label class="f" style="margin-top:0">Jumlah rehat sehari (minit)</label>
        <input class="in" type="number" id="st-brk" min="5" value="${breakLimit()}" />
        <p class="small muted" style="margin:8px 0 0">Rehat fleksibel: pekerja boleh rehat bila-bila masa dan boleh pecah beberapa kali, asalkan jumlah sehari tidak melebihi had. Notifikasi 5 minit sebelum baki tamat.</p>
        <label class="f">Lewat lebih (minit) → wajib tulis alasan</label>
        <input class="in" type="number" id="st-grace" min="0" value="${breakGrace()}" />`)}
      ${grp("rep", I.list, "Laporan", closeDay() ? `Closing ${closeDay()} hb setiap bulan` : "Closing akhir bulan", `
        <label class="f" style="margin-top:0">Tarikh closing bulanan</label>
        <select class="in" id="st-close">
          <option value="">Akhir bulan</option>
          ${Array.from({ length: 31 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${closeDay() === d ? "selected" : ""}>${d} hb</option>`).join("")}
        </select>
        <p class="small muted" style="margin:8px 0 0" id="st-close-eg"></p>`)}
      ${grp("ver", I.fp, "Pengesahan punch", `${s.require_selfie !== false ? "Gambar wajib" : "Tanpa gambar"} · ${s.allow_no_fingerprint === false ? "cap jari sahaja" : "cap jari / PIN"}`, `
        <div class="flex between"><div><b>Wajib ambil gambar</b><div class="small muted">Kamera depan atau belakang, setiap kali punch</div></div>
          <label class="switch"><input type="checkbox" id="st-selfie" ${s.require_selfie !== false ? "checked" : ""}/><span></span></label></div>
        <div class="hr-line"></div>
        <div class="flex between"><div><b>Benarkan telefon tanpa cap jari</b><div class="small muted">Guna PIN / corak / wajah. Jika tiada kunci skrin, gambar diwajibkan &amp; rekod ditanda.</div></div>
          <label class="switch"><input type="checkbox" id="st-nofp" ${s.allow_no_fingerprint === false ? "" : "checked"}/><span></span></label></div>`)}
      <div class="save-bar"><button class="btn" id="st-save">Simpan tetapan</button></div>`;
    const closeEg = () => {
      const v = parseInt($("#st-close").value, 10), t = new Date();
      $("#st-close-eg").textContent = v
        ? `Contoh: laporan bulan ini = ${dmy(onDay(t.getFullYear(), t.getMonth() - (t.getDate() > v ? 0 : 1), v))} hingga ${dmy(onDay(t.getFullYear(), t.getMonth() + (t.getDate() > v ? 1 : 0), v))}`
        : `Contoh: laporan bulan ini = 01/${pad(t.getMonth() + 1)}/${t.getFullYear()} hingga ${dim(t.getFullYear(), t.getMonth())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}`;
    };
    $("#st-close").onchange = closeEg; closeEg();
    $("#st-dh").onchange = (e) => { $("#st-dh-box").style.display = e.target.checked ? "" : "none"; };
    let ib = inclBreak();
    const ibTxt = () => { $("#st-ib-txt").textContent = ib
      ? "Contoh: masuk 9:00, keluar 18:00, rehat 1 jam → dikira 9 jam."
      : "Contoh: masuk 9:00, keluar 18:00, rehat 1 jam → dikira 8 jam."; };
    ibTxt();
    $$("#st-ib button").forEach((b) => (b.onclick = () => { ib = b.dataset.v === "1"; $$("#st-ib button").forEach((x) => x.classList.toggle("on", x === b)); ibTxt(); }));
    $("#st-wh").onchange = (e) => { $("#st-wh-box").style.display = e.target.checked ? "" : "none"; };
    $("#st-here").onclick = () => {
      const b = $("#st-here"); b.disabled = true; b.textContent = "Mengesan lokasi...";
      navigator.geolocation.getCurrentPosition((p) => {
        $("#st-lat").value = p.coords.latitude.toFixed(6);
        $("#st-lng").value = p.coords.longitude.toFixed(6);
        b.disabled = false; b.textContent = `Lokasi diambil (±${Math.round(p.coords.accuracy)} m) — tekan Simpan`;
      }, (e) => { b.disabled = false; b.textContent = "Guna lokasi saya sekarang"; toast("Gagal dapat lokasi: " + e.message, "err"); },
      { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
    };
    $("#st-save").onclick = async () => {
      const lat = $("#st-lat").value.trim(), lng = $("#st-lng").value.trim();
      const patch = {
        company_name: $("#st-co").value.trim() || "Syarikat Saya",
        work_start: $("#st-ws").value || "09:00",
        work_end: $("#st-we").value || "18:00",
        use_work_hours: $("#st-wh").checked,
        break_minutes: Math.max(5, parseInt($("#st-brk").value, 10) || 60),
        break_grace: Math.max(0, parseInt($("#st-grace").value, 10) || 0),
        use_daily_hours: $("#st-dh").checked,
        away_monitor: $("#st-aw").checked,
        payroll_close_day: $("#st-close").value ? parseInt($("#st-close").value, 10) : null,
        allow_no_fingerprint: $("#st-nofp").checked,
        away_minutes: Math.max(1, parseInt($("#st-awm").value, 10) || 5),
        daily_hours: Math.min(24, Math.max(1, parseFloat($("#st-dhv").value) || 8)),
        hours_include_break: ib,
        office_lat: lat === "" ? null : Number(lat),
        office_lng: lng === "" ? null : Number(lng),
        radius_m: Math.max(20, parseInt($("#st-rad").value, 10) || 150),
        require_selfie: $("#st-selfie").checked,
        updated_at: new Date().toISOString(),
      };
      if ((patch.office_lat === null) !== (patch.office_lng === null) || Number.isNaN(patch.office_lat) || Number.isNaN(patch.office_lng))
        return toast("Latitud & longitud mesti diisi kedua-duanya", "err");
      try {
        const r = await guard(() => S.sb.update("companies", `id=eq.${S.me.company_id}`, patch));
        S.settings = r[0] || Object.assign(S.settings, patch);
        toast("Tetapan disimpan", "ok");
        go("settings");
      } catch (_) {}
    };
  }

  boot();
})();
