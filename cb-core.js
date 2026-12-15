/* ============================================================
   Coach Bjoern – Kern fuer Multiuser (V3-MU)
   - store:   localStorage mit Namespace "cb:<profileId>:"
   - Profil:  "cb:profile" = aktives Profil (einziger Key ohne Namespace)
   - Migration: Alt-Keys (coach_bjoern_*, date_entry_*) -> Profil "Stefan"
   - Sync:    Google Sheet ueber Apps-Script-Web-App (Token) oder,
              als Uebergang, direkt per OAuth/Sheets-API.
   Wird von index.html und ernaehrung.html VOR deren Skripten geladen.
   ============================================================ */
(function () {
  "use strict";

  var CB = window.CB = window.CB || {};
  CB.APP_VERSION = "8.0.0";

  var PROFILE_KEY = "cb:profile";
  var LEGACY_RE = /^(coach_bjoern_|date_entry_)/;
  // Keys, die nie in ein Backup gehoeren (Zugangsdaten)
  CB.SECRET_KEYS = ["coach_bjoern_sheets_token", "coach_bjoern_food_ai"];

  // ---------- Hilfen ----------
  function newId() {
    var b = new Uint8Array(4);
    (window.crypto || window.msCrypto).getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  CB.newId = newId;
  CB.newToken = function () {
    var b = new Uint8Array(24);
    window.crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  };
  CB.today = function () {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  };
  CB.esc = function (t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  // ---------- Profil ----------
  CB.DISCIPLINES = [
    { id: "run", label: "Laufen" },
    { id: "bike", label: "Radfahren" },
    { id: "swim", label: "Schwimmen" },
    { id: "strength", label: "Kraft / Stabi" }
  ];

  CB.defaultProfile = function () {
    return {
      profileId: newId(),
      name: "",
      createdAt: new Date().toISOString(),
      appVersion: CB.APP_VERSION,
      setupDone: false,
      theme: { accent: "#4caf50" },
      tagline: "",
      disciplines: ["run", "strength"],
      hasGarmin: false,
      nutritionMode: "basic",          // drfeil | basic | off
      goals: [],                       // [{ name, date, place, distance }]
      pace10kNow: "",
      pace10kGoal: "",
      goalWeight: "",
      weatherLocation: { name: "", lat: "", lon: "" },
      sync: { mode: "script", url: "", token: "", clientId: "", sheetId: "" },
      status: "",                      // neu | review | bestaetigt
      profilDatum: "",
      sport: {},                       // Fragebogen "Dein Sportprofil" (Abschnitte A-F)
      history: [],                     // [{ date, discipline, distance, time, note }]
      devMode: false
    };
  };

  var _profile;
  function readProfile() {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch (e) { return null; }
  }
  CB.profile = function () {
    if (_profile === undefined) _profile = readProfile();
    return _profile;
  };
  CB.saveProfile = function (p) {
    p.appVersion = CB.APP_VERSION;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    var idChanged = !_profile || _profile.profileId !== p.profileId;
    _profile = p;
    if (idChanged) _keyCache = null;
    try { window.dispatchEvent(new CustomEvent("cb:profile", { detail: p })); } catch (e) {}
  };
  CB.updateProfile = function (patch) {
    var p = CB.profile() || CB.defaultProfile();
    Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
    CB.saveProfile(p);
    return p;
  };
  CB.hasDiscipline = function (id) {
    var p = CB.profile();
    return !p || !p.disciplines || p.disciplines.indexOf(id) !== -1;
  };
  CB.mainGoal = function () {
    var p = CB.profile();
    if (!p || !p.goals || !p.goals.length) return null;
    var today = CB.today();
    var future = p.goals.filter(function (g) { return g.date && g.date >= today; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return future[0] || p.goals[0];
  };

  // ---------- store (Namespace) ----------
  function prefix() {
    var p = CB.profile();
    return p ? "cb:" + p.profileId + ":" : "cb:_none:";
  }
  var _keyCache = null;
  function keyList() {
    if (_keyCache) return _keyCache;
    var pre = prefix(), out = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(pre) === 0) out.push(k.slice(pre.length));
    }
    _keyCache = out;
    return out;
  }
  function touched(k, removed) {
    if (!_keyCache) return;
    var i = _keyCache.indexOf(k);
    if (removed) { if (i !== -1) _keyCache.splice(i, 1); }
    else if (i === -1) _keyCache.push(k);
  }

  var store = window.store = {
    prefix: prefix,
    getRaw: function (k) { return localStorage.getItem(prefix() + k); },
    setRaw: function (k, v) { localStorage.setItem(prefix() + k, String(v)); touched(k, false); },
    remove: function (k) { localStorage.removeItem(prefix() + k); touched(k, true); },
    get: function (k, def) {
      try { var v = JSON.parse(localStorage.getItem(prefix() + k)); return v == null ? def : v; } catch (e) { return def; }
    },
    set: function (k, v) { store.setRaw(k, JSON.stringify(v)); },
    keys: function () { return keyList().slice(); },
    // Ersatz fuer die Schleifen "for (i < localStorage.length) localStorage.key(i)"
    length: function () { return keyList().length; },
    key: function (i) { return keyList()[i]; },
    // Alles, was zu diesem Profil gehoert, als Objekt (fuer Backup)
    dump: function (withSecrets) {
      var o = {};
      keyList().forEach(function (k) {
        if (!withSecrets && CB.SECRET_KEYS.indexOf(k) !== -1) return;
        o[k] = localStorage.getItem(prefix() + k);
      });
      return o;
    }
  };

  // ---------- Migration Altdaten -> Profil "Stefan" ----------
  function legacyKeys() {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && LEGACY_RE.test(k)) out.push(k);
    }
    return out;
  }

  function legacyJson(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }

  function migrateLegacy() {
    var keys = legacyKeys();
    if (!keys.length) return null;
    var p = CB.defaultProfile();
    var form = legacyJson("coach_bjoern_v21") || {};
    var sheets = legacyJson("coach_bjoern_sheets") || {};
    p.name = "Stefan";
    p.setupDone = true;
    p.status = "bestaetigt";      // hat bereits einen laufenden Coach
    p.tagline = "Triathlon-Aufbau · Fokus: 10km-Pace & Gewicht";
    p.disciplines = ["run", "bike", "strength", "swim"];
    p.hasGarmin = true;
    p.nutritionMode = "drfeil";
    p.goals = [{ name: "Rennsteiglauf Halbmarathon", date: "2027-05-22", place: "Oberhof → Schmiedefeld", distance: "21.1" }];
    p.pace10kNow = form.current10kPace || "4:55";
    p.pace10kGoal = form.goal10kPace || "4:35";
    p.goalWeight = form.goalWeight || "69";
    p.weatherLocation = { name: "Thurnau", lat: "50.026", lon: "11.392" };
    // Bestehende OAuth-Verbindung weiter nutzen, bis das Apps Script bereitsteht
    p.sync = { mode: (sheets.clientId && sheets.sheetId) ? "oauth" : "script", url: "", token: "",
               clientId: sheets.clientId || "", sheetId: sheets.sheetId || "" };
    p.migratedAt = new Date().toISOString();

    var pre = "cb:" + p.profileId + ":", moved = 0, failed = [];
    keys.forEach(function (k) {
      var v = localStorage.getItem(k);
      // erst alten Key entfernen (Platz schaffen), bei Fehler zuruecklegen
      localStorage.removeItem(k);
      try { localStorage.setItem(pre + k, v); moved++; }
      catch (e) { try { localStorage.setItem(k, v); } catch (e2) {} failed.push(k); }
    });
    if (failed.length) {
      // Nicht halb migrieren: alles zurueck
      keys.forEach(function (k) {
        var v = localStorage.getItem(pre + k);
        if (v != null) { localStorage.removeItem(pre + k); try { localStorage.setItem(k, v); } catch (e) {} }
      });
      CB.migrationError = "Speicher voll – Umstellung abgebrochen, Daten unveraendert (" + failed.length + " Eintraege).";
      return null;
    }
    CB.saveProfile(p);
    localStorage.setItem("cb:migration", JSON.stringify({ at: p.migratedAt, profileId: p.profileId, keys: moved, backupOffered: false }));
    return p;
  }

  // Beim Laden sofort ausfuehren, damit die App-Skripte schon den Namespace nutzen.
  (function boot() {
    if (!CB.profile()) {
      var p = migrateLegacy();
      if (p) CB.justMigrated = true;
    }
    if (!CB.profile()) {
      // Frisches Geraet: vorlaeufiges Profil, der Assistent fuellt es.
      var np = CB.defaultProfile();
      CB.saveProfile(np);
      CB.needsSetup = true;
    } else if (!CB.profile().setupDone) {
      CB.needsSetup = true;
    }
  })();

  CB.migrationInfo = function () { try { return JSON.parse(localStorage.getItem("cb:migration")); } catch (e) { return null; } };
  CB.markBackupOffered = function () {
    var m = CB.migrationInfo(); if (!m) return;
    m.backupOffered = true; localStorage.setItem("cb:migration", JSON.stringify(m));
  };

  // ---------- Backup ----------
  CB.buildBackup = function (withSecrets) {
    var p = JSON.parse(JSON.stringify(CB.profile()));
    if (!withSecrets && p.sync) { p.sync.token = ""; }
    return {
      type: "coach-bjoern-backup",
      appVersion: CB.APP_VERSION,
      profileId: p.profileId,
      name: p.name,
      date: new Date().toISOString(),
      profile: p,
      data: store.dump(!!withSecrets)
    };
  };
  CB.downloadJson = function (obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  CB.downloadBackup = function (withSecrets) {
    var b = CB.buildBackup(withSecrets);
    var nm = (b.name || "profil").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    CB.downloadJson(b, "coach-bjoern-backup-" + nm + "-" + CB.today() + ".json");
  };
  // Liefert { ok, needsConfirm, message } – bei fremdem Profil erst nach confirm importieren
  CB.checkBackup = function (b) {
    if (!b || b.type !== "coach-bjoern-backup" || !b.data) return { ok: false, message: "Keine Coach-Bjoern-Sicherung." };
    var p = CB.profile();
    // Frisches Geraet (Assistent noch offen): keine Warnung, das Backup wird zum Profil
    if (p && p.setupDone && b.profileId && b.profileId !== p.profileId) {
      return { ok: true, needsConfirm: true,
        message: "Dieses Backup gehoert zu " + (b.name || "einem anderen Profil") + " (" + b.profileId + "), aktiv ist " +
                 (p.name || "ein anderes Profil") + " (" + p.profileId + "). Trotzdem in dieses Profil importieren?" };
    }
    return { ok: true, needsConfirm: false };
  };
  CB.importBackup = function (b, opts) {
    opts = opts || {};
    var n = 0, cur = CB.profile();
    if (opts.restoreProfile && b.profile) {
      var np = b.profile;
      // Frisches Geraet: Profil-ID aus dem Backup uebernehmen (Sheet ist an sie gebunden).
      // Eingerichtetes Geraet: Namespace bleibt.
      if (cur.setupDone || !np.profileId) np.profileId = cur.profileId;
      if (cur.sync && (!np.sync || !np.sync.token)) np.sync = Object.assign({}, np.sync || {}, { token: (cur.sync || {}).token || "" });
      if (!np.sync || (!np.sync.url && cur.sync && cur.sync.url)) np.sync = cur.sync;
      np.setupDone = true;
      CB.saveProfile(np);
    }
    Object.keys(b.data).forEach(function (k) {
      if (CB.SECRET_KEYS.indexOf(k) !== -1 && !opts.withSecrets) return;
      store.setRaw(k, b.data[k]); n++;
    });
    return n;
  };

  // ---------- Profil-Uebertragung (QR / Link) ----------
  // Enthaelt nur Einrichtungsdaten, keine Trainingsdaten.
  CB.profileSetupPayload = function (p, withToken) {
    p = p || CB.profile();
    var o = {
      v: 1, profileId: p.profileId, name: p.name, theme: p.theme, disciplines: p.disciplines, hasGarmin: p.hasGarmin,
      nutritionMode: p.nutritionMode, goals: p.goals, weatherLocation: p.weatherLocation,
      sync: { mode: p.sync.mode, url: p.sync.url, token: withToken ? p.sync.token : "", clientId: p.sync.clientId, sheetId: p.sync.sheetId }
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  CB.parseSetupPayload = function (s) {
    s = String(s || "").trim();
    var m = s.match(/[#&?]setup=([A-Za-z0-9_-]+)/);
    if (m) s = m[1];
    if (s.charAt(0) === "{") return JSON.parse(s);
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return JSON.parse(decodeURIComponent(escape(atob(s))));
  };
  CB.setupLink = function (withToken) {
    var base = location.href.split("#")[0].replace(/ernaehrung\.html.*$/, "");
    return base + "#setup=" + CB.profileSetupPayload(null, withToken);
  };

  // ---------- Theme ----------
  // index.html faerbt ihren Akzent ein (setAccent), ernaehrung.html behaelt Orange
  // und nutzt nur --profile-accent fuer das Namensschild.
  CB.applyTheme = function (setAccent) {
    var p = CB.profile();
    var c = (p && p.theme && p.theme.accent) || "#4caf50";
    document.documentElement.style.setProperty("--profile-accent", c);
    if (setAccent) document.documentElement.style.setProperty("--accent", c);
  };

  // ============================================================
  // SYNC – eine Schnittstelle, zwei Wege
  //   mode "script": Apps-Script-Web-App (an das eigene Sheet gebunden, Token)
  //   mode "oauth":  direkt Sheets-API mit Google-Anmeldung (Uebergang)
  // request(token, method, path, body) nimmt dieselben Pfade wie die
  // Sheets-REST-API und liefert dieselbe Antwortform – die App muss
  // daher nur an einer Stelle umschalten.
  // ============================================================
  var sync = CB.sync = {};
  sync.cfg = function () { var p = CB.profile(); return (p && p.sync) || {}; };
  sync.mode = function () { return sync.cfg().mode || "script"; };
  sync.usesOAuth = function () { return sync.mode() === "oauth"; };
  sync.configured = function () {
    var c = sync.cfg();
    return sync.usesOAuth() ? !!(c.clientId && c.sheetId) : !!(c.url && c.token);
  };
  sync.describe = function () {
    var c = sync.cfg();
    if (!sync.configured()) return "nicht eingerichtet";
    return sync.usesOAuth() ? "Google-Anmeldung (Sheet " + c.sheetId.slice(0, 6) + "…)" : "Apps Script";
  };

  function scriptOp(method, path, body) {
    var m;
    if (method === "GET" && /^\?fields=/.test(path)) return { op: "meta" };
    if (method === "POST" && path === ":batchUpdate") {
      var titles = ((body && body.requests) || []).map(function (r) { return r.addSheet && r.addSheet.properties && r.addSheet.properties.title; }).filter(Boolean);
      return { op: "addSheets", titles: titles };
    }
    if (method === "POST" && path === "/values:batchUpdate") return { op: "batchUpdate", data: (body && body.data) || [] };
    m = path.match(/^\/values\/([^:?]+)(:append|:clear)?(\?.*)?$/);
    if (m) {
      var range = decodeURIComponent(m[1]), q = m[3] || "";
      if (m[2] === ":append") return { op: "append", range: range, values: body.values };
      if (m[2] === ":clear") return { op: "clear", range: range };
      if (method === "PUT") return { op: "update", range: range, values: body.values };
      if (method === "GET") return { op: "get", range: range, unformatted: /UNFORMATTED_VALUE/.test(q) };
    }
    throw new Error("Sync: unbekannte Operation " + method + " " + path);
  }

  sync.callScript = async function (payload) {
    var c = sync.cfg(), p = CB.profile();
    payload.token = c.token;
    payload.profileId = p && p.profileId;
    payload.appVersion = CB.APP_VERSION;
    var resp, data;
    try {
      // text/plain vermeidet den CORS-Preflight, den Apps Script nicht beantwortet
      resp = await fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow" });
    } catch (e) { throw new Error("Keine Verbindung zum Sync-Script (Internet? URL?)"); }
    try { data = await resp.json(); } catch (e) { throw new Error("Sync-Script antwortet nicht im erwarteten Format (URL pruefen, Bereitstellung 'Jeder' gewaehlt?)"); }
    if (!data || !data.ok) {
      var msg = (data && data.error) || ("HTTP " + resp.status);
      if (data && data.code === "auth") msg = "Sync abgelehnt: Token passt nicht zum Sheet.";
      if (data && data.code === "profile") msg = "Sync abgelehnt: Dieses Sheet gehoert zu einem anderen Profil.";
      throw new Error(msg);
    }
    return data.result || {};
  };

  sync.request = async function (token, method, path, body) {
    if (!sync.usesOAuth()) return sync.callScript(scriptOp(method, path, body));
    var c = sync.cfg();
    var url = "https://sheets.googleapis.com/v4/spreadsheets/" + c.sheetId + path;
    var opts = { method: method, headers: { "Authorization": "Bearer " + token } };
    if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    var resp = await fetch(url, opts), data = null;
    try { data = await resp.json(); } catch (e) {}
    if (!resp.ok) {
      var msg = (data && data.error && data.error.message) || ("HTTP " + resp.status);
      var err = new Error(msg); err.status = resp.status;
      throw err;
    }
    return data || {};
  };
  // Nur zum Pruefen der Einrichtung (Script: Token + Profil)
  sync.ping = function () { return sync.callScript({ op: "ping" }); };
})();
