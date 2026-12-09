// Klien Supabase ringkas (tanpa library luar) — Auth, REST, RPC, Storage
(function () {
  // Web: HR & pekerja di domain sama → sesi berasingan supaya tak bertindih
  const LS_SESSION = !(window.AndroidBridge && window.AndroidBridge.isAndroid) && /[?&]mode=hr/.test(location.search) ? "srk_session_hr" : "srk_session";

  function errMsg(body, status) {
    if (!body) return "Ralat " + status;
    const m = body.msg || body.error_description || body.message || body.error || ("Ralat " + status);
    return translate(String(m));
  }

  function translate(m) {
    const map = [
      [/Invalid login credentials/i, "E-mel atau kata laluan salah"],
      [/User already registered/i, "E-mel ini sudah didaftarkan"],
      [/Email not confirmed/i, "E-mel belum disahkan. Semak peti masuk e-mel anda."],
      [/Password should be at least/i, "Kata laluan mesti sekurang-kurangnya 6 aksara"],
      [/Unable to validate email/i, "Format e-mel tidak sah"],
      [/Failed to fetch|NetworkError|Load failed/i, "Tiada sambungan internet"],
      [/rate limit/i, "Terlalu banyak cubaan. Cuba sebentar lagi."],
      [/JWT expired/i, "Sesi tamat. Sila log masuk semula."],
    ];
    for (const [re, t] of map) if (re.test(m)) return t;
    return m;
  }

  class SB {
    constructor(url, key) {
      this.url = url.replace(/\/+$/, "");
      this.key = key;
      try { this.session = JSON.parse(localStorage.getItem(LS_SESSION) || "null"); } catch (_) { this.session = null; }
    }

    get user() { return this.session && this.session.user; }

    _save(s) {
      if (s && s.access_token) {
        s.expires_at = s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600);
        this.session = s;
        localStorage.setItem(LS_SESSION, JSON.stringify(s));
      } else {
        this.session = null;
        localStorage.removeItem(LS_SESSION);
      }
    }

    async _fetch(path, opts = {}, auth = true) {
      const headers = Object.assign({ apikey: this.key }, opts.headers || {});
      if (auth) {
        await this._ensureFresh();
        if (this.session) headers.Authorization = "Bearer " + this.session.access_token;
      }
      let res;
      try {
        res = await fetch(this.url + path, Object.assign({}, opts, { headers }));
      } catch (e) {
        throw new Error(translate(e.message || "Failed to fetch"));
      }
      const text = await res.text();
      let body = null;
      try { body = text ? JSON.parse(text) : null; } catch (_) { body = text; }
      if (!res.ok) {
        const e = new Error(errMsg(body, res.status));
        e.status = res.status;
        throw e;
      }
      return body;
    }

    async _ensureFresh() {
      const s = this.session;
      if (!s) return;
      if (s.expires_at - 60 > Date.now() / 1000) return;
      if (this._refreshing) return this._refreshing;
      this._refreshing = (async () => {
        try {
          const r = await fetch(this.url + "/auth/v1/token?grant_type=refresh_token", {
            method: "POST",
            headers: { apikey: this.key, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: s.refresh_token }),
          });
          if (r.ok) this._save(await r.json());
          else if (r.status >= 400 && r.status < 500) this._save(null);
        } catch (_) { /* luar talian — cuba lagi nanti */ }
        finally { this._refreshing = null; }
      })();
      return this._refreshing;
    }

    // ---------- Auth ----------
    async signUp(email, password, data) {
      const body = await this._fetch("/auth/v1/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, data }),
      }, false);
      if (body && body.access_token) this._save(body);
      return body;
    }

    async signIn(email, password) {
      const body = await this._fetch("/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      }, false);
      this._save(body);
      return body;
    }

    async signOut() {
      try { await this._fetch("/auth/v1/logout", { method: "POST" }); } catch (_) {}
      this._save(null);
    }

    // ---------- REST ----------
    select(table, query = "") {
      return this._fetch(`/rest/v1/${table}?${query}`, { headers: { Accept: "application/json" } });
    }
    insert(table, row) {
      return this._fetch(`/rest/v1/${table}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(row),
      });
    }
    insertIgnore(table, rows, onConflict) {
      return this._fetch(`/rest/v1/${table}?on_conflict=${onConflict}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(rows),
      });
    }
    upsert(table, rows, onConflict) {
      return this._fetch(`/rest/v1/${table}?on_conflict=${onConflict}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(rows),
      });
    }
        update(table, query, patch) {
      return this._fetch(`/rest/v1/${table}?${query}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
    }
    remove(table, query) {
      return this._fetch(`/rest/v1/${table}?${query}`, { method: "DELETE" });
    }
    rpc(fn, args = {}) {
      return this._fetch(`/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
    }

    // ---------- Storage ----------
    upload(bucket, path, blob, contentType) {
      return this._fetch(`/storage/v1/object/${bucket}/${path}`, {
        method: "POST",
        headers: { "Content-Type": contentType, "x-upsert": "false" },
        body: blob,
      });
    }
    async signedUrl(bucket, path, expiresIn = 3600) {
      const b = await this._fetch(`/storage/v1/object/sign/${bucket}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn }),
      });
      const u = b.signedURL || b.signedUrl;
      return u.startsWith("http") ? u : this.url + "/storage/v1" + u;
    }
  }

  window.SB = SB;
})();
