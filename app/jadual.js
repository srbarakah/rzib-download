/* ClockIn — baca jadual kerja dari PDF (tanpa AI)
 * PDF yang dijana komputer (export Excel/Sheets) mengandungi kedudukan setiap perkataan.
 * Kita guna kedudukan itu untuk tentukan petak: baris = stesen, lajur = hari.
 */
(function () {
  "use strict";
  const DAYS = ["ISNIN", "SELASA", "RABU", "KHAMIS", "JUMAAT", "SABTU", "AHAD", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
  const DATE_RE = /(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/;
  let lib = null;

  async function loadLib() {
    if (lib) return lib;
    lib = await import("./pdfjs/pdf.min.js");
    lib.GlobalWorkerOptions.workerSrc = new URL("./pdfjs/pdf.worker.min.js", document.baseURI).href;
    return lib;
  }

  const clean = (t) => t.replace(/\s+/g, " ").trim();
  const iso = (d, m, y) => {
    y = +y; if (y < 100) y += 2000;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };

  // satu halaman → satu jadual
  function parsePage(items, pageH, shiftKeys) {
    // 1. kotak setiap teks (y dari atas)
    const T = items.filter((it) => it.str && it.str.trim()).map((it) => {
      const h = Math.abs(it.transform[3]) || it.height || 10;
      const x = it.transform[4], base = pageH - it.transform[5];
      return { s: it.str, x0: x, x1: x + it.width, y0: base - h * 0.8, y1: base + h * 0.2, h };
    });
    // 2. baris tajuk hari (yang ada tarikh)
    const dated = T.filter((t) => DATE_RE.test(t.s));
    if (dated.length < 2) return null;
    const hy = dated.map((t) => t.y0).sort((a, b) => a - b)[Math.floor(dated.length / 2)];
    // teks tajuk boleh bergabung ("STATION ISNIN (07/12/26) SELASA ...") → pecah ikut perkataan,
    // kedudukan dianggar ikut nisbah aksara
    const head = [];
    T.filter((t) => Math.abs(t.y0 - hy) < 3).forEach((t) => {
      const n = t.s.length || 1, w = t.x1 - t.x0;
      for (const m of t.s.matchAll(/\S+/g))
        head.push({ ...t, s: m[0], x0: t.x0 + (w * m.index) / n, x1: t.x0 + (w * (m.index + m[0].length)) / n });
    });
    head.sort((a, b) => a.x0 - b.x0);
    const cols = [];
    head.forEach((t) => {
      const up = t.s.toUpperCase();
      const isDay = DAYS.some((d) => up.includes(d));
      const m = t.s.match(DATE_RE);
      const last = cols[cols.length - 1];
      if (isDay || (m && (!last || last.date))) cols.push({ x0: t.x0, x1: t.x1, date: null });
      const c = cols[cols.length - 1];
      if (!c) return;
      c.x1 = Math.max(c.x1, t.x1);
      if (m && !c.date) c.date = iso(m[1], m[2], m[3]);
    });
    const days = cols.filter((c) => c.date);
    if (days.length < 2) return null;
    // sempadan lajur: tengah antara tajuk bersebelahan
    const bound = days.map((c, i) => (i === 0 ? c.x0 - 6 : (days[i - 1].x1 + c.x0) / 2));
    const colOf = (x) => { let k = -1; bound.forEach((b, i) => { if (x >= b) k = i; }); return k; };

    // 3. tajuk jadual → syif (SIANG / MALAM ...)
    const above = T.filter((t) => t.y1 < hy - 1).map((t) => t.s).join(" ");
    const title = clean(above);
    const up = title.toUpperCase();
    const shift = (shiftKeys || []).find((k) => up.includes(k.label.toUpperCase())) || null;

    // 4. teks badan → baris teks ikut lajur
    const body = T.filter((t) => t.y0 > hy + 4).map((t) => ({ ...t, s: t.s.replace(/^[\s\-–•]+/, "").replace(/[\s\-–]+$/, "") }))
      .filter((t) => t.s);
    const lines = [];
    body.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).forEach((t) => {
      const c = colOf(t.x0 + 1);
      const ln = lines.find((l) => l.c === c && Math.abs(l.y0 - t.y0) < t.h * 0.4);
      if (ln) { ln.parts.push(t); ln.y1 = Math.max(ln.y1, t.y1); }
      else lines.push({ c, y0: t.y0, y1: t.y1, parts: [t] });
    });
    lines.forEach((l) => { l.text = clean(l.parts.sort((a, b) => a.x0 - b.x0).map((p) => p.s).join(" ")); });
    if (!lines.length) return null;

    // 5. gabung baris yang bertindih secara menegak → satu baris jadual (stesen)
    const hs = lines.map((l) => l.y1 - l.y0).sort((a, b) => a - b);
    const GAP = hs[Math.floor(hs.length / 2)] * 0.36;
    const iv = lines.map((l) => [l.y0, l.y1]).sort((a, b) => a[0] - b[0]);
    const bands = [];
    iv.forEach(([a, b]) => {
      const last = bands[bands.length - 1];
      if (last && a < last[1] + GAP) last[1] = Math.max(last[1], b);
      else bands.push([a, b]);
    });
    const bandOf = (y) => bands.findIndex(([a, b]) => y >= a - 0.1 && y <= b + 0.1);

    const rows = bands.map(() => ({ station: [], cells: days.map(() => []) }));
    lines.sort((a, b) => a.y0 - b.y0).forEach((l) => {
      const r = rows[bandOf(l.y0)];
      if (!r) return;
      if (l.c < 0) r.station.push(l.text);
      else {
        // satu baris boleh ada beberapa nama ("- Iqbal - Farah") jika ditulis sebaris
        l.text.split(/\s+[-–]\s+/).forEach((n) => { n = clean(n); if (n) r.cells[l.c].push(n); });
      }
    });
    const out = rows.map((r) => {
      const station = clean(r.station.join(" "));
      return {
        station, off: /^(cuti|off|rest ?day|rehat)\b/i.test(station),
        cells: r.cells.map((list) => list.map((raw) => {
          const m = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
          return m ? { name: clean(m[1]), note: clean(m[2]) } : { name: raw, note: "" };
        })),
      };
    }).filter((r) => r.station || r.cells.some((c) => c.length));
    return { title, shift: shift && shift.key, dates: days.map((d) => d.date), rows: out };
  }

  async function parsePdf(buf, shiftKeys) {
    const pdfjs = await loadLib();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    const tables = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const t = parsePage(tc.items, vp.height, shiftKeys);
      if (t) tables.push(t);
    }
    return tables;
  }

  window.JADUAL = { parsePdf };
})();
