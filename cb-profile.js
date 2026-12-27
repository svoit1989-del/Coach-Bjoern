/* ============================================================
   Coach Bjoern – Profil, Einrichtungs-Assistent, Fragebogen
   "Dein Sportprofil" (Konzept 7.3, Stufe 1) und Sheet-Tabs
   "Profil" / "Historie". Nach cb-core.js und cb-ui.js laden.
   ============================================================ */
(function () {
  "use strict";
  var CB = window.CB, UI = CB.ui, esc = CB.esc;

  // ---------- Fragebogen-Definition ----------
  // type: text | number | textarea | select | multi | date | grid
  // req: Pflichtfeld. key = Schluessel im Sheet-Tab "Profil".
  var DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  var SLOTS = ["frueh", "mittags", "abends"];

  var Q = [
    { sec: "A", title: "Person", items: [
      { key: "geburtsjahr", label: "Geburtsjahr", type: "number", req: true, ph: "z. B. 1990" },
      { key: "groesse_cm", label: "Groesse (cm)", type: "number" },
      { key: "gewicht_kg", label: "Gewicht (kg, optional)", type: "number" },
      { key: "ruhepuls", label: "Ruhepuls (falls bekannt)", type: "number" },
      { key: "uhr", label: "Uhr / Tracker", type: "select", opts: ["keine", "Garmin", "Apple Watch", "Polar", "Coros", "Suunto", "Fitbit", "andere"] },
      { key: "email", label: "Mail-Adresse fuer die Wochenauswertung", type: "text", ph: "name@example.org" },
      { key: "kalender", label: "Kalendername (optional)", type: "text" }
    ]},
    { sec: "B", title: "Historie", items: [
      { key: "sportarten", label: "Welche Sportarten machst du heute oder hast du frueher gemacht?", type: "multi", req: true,
        opts: ["Laufen", "Radfahren", "Schwimmen", "Kraft", "Yoga / Pilates", "Mannschaftssport", "Wandern", "andere"] },
      { key: "sport_seit", label: "Seit wann (ungefaehr)?", type: "text", ph: "z. B. Laufen seit 2018, Rad seit 2023" },
      { key: "einheiten_woche", label: "Einheiten pro Woche (letzte 3 Monate)", type: "number", req: true },
      { key: "stunden_woche", label: "Stunden pro Woche (letzte 3 Monate)", type: "number", req: true },
      { key: "laengste_einheit", label: "Laengste Einheit je Sportart", type: "textarea", ph: "z. B. Lauf 12 km / 75 min, Rad 40 km" },
      { key: "pausen", label: "Laengere Pausen und warum", type: "textarea" },
      { key: "_history", label: "Wettkaempfe und Bestzeiten", type: "history" }
    ]},
    { sec: "C", title: "Gesundheit", hint: "Diese Angaben landen in deinem Sheet und sind fuer den Coach sichtbar.", items: [
      { key: "beschwerden", label: "Aktuelle Beschwerden", type: "textarea", ph: "keine" },
      { key: "verletzungen", label: "Fruehere Verletzungen", type: "textarea" },
      { key: "einschraenkungen", label: "Einschraenkungen", type: "textarea" },
      { key: "lebensphase", label: "Besondere Lebensphase", type: "textarea", ph: "z. B. Zeit nach einer Schwangerschaft, Schichtarbeit" },
      { key: "aerztliche_freigabe", label: "Aerztliche Freigabe fuer Sport vorhanden?", type: "select", req: true, opts: ["ja", "nein", "nicht noetig", "unklar"] }
    ]},
    { sec: "D", title: "Ziele", items: [
      { key: "hauptziel_art", label: "Hauptziel fuer die naechsten 3-6 Monate", type: "select", req: true,
        opts: ["Ersten Wettkampf finishen", "Schneller werden", "Fitness / Gesundheit", "Gewicht reduzieren", "Kraft aufbauen", "Wiedereinstieg", "Spass / Stress abbauen", "anderes"] },
      { key: "hauptziel", label: "Hauptziel in deinen Worten", type: "textarea", req: true },
      { key: "wettkampf_name", label: "Konkreter Wettkampf (optional)", type: "text", ph: "z. B. Stadtlauf 10 km" },
      { key: "wettkampf_datum", label: "Datum des Wettkampfs", type: "date" },
      { key: "nebenziele", label: "Nebenziele", type: "multi", opts: ["Fitness", "Gewicht", "Kraft", "Spass", "Stress abbauen", "Beweglichkeit", "Schlaf"] },
      { key: "erfolg", label: "Woran merkst du, dass es geklappt hat?", type: "textarea" },
      { key: "motivation", label: "Was motiviert dich?", type: "textarea" },
      { key: "no_go", label: "Was soll auf keinen Fall passieren?", type: "textarea" }
    ]},
    { sec: "E", title: "Rahmen", items: [
      { key: "verfuegbarkeit", label: "Wann kannst du trainieren?", type: "grid", req: true },
      { key: "max_dauer_min", label: "Maximale Dauer pro Einheit (Minuten)", type: "number", req: true },
      { key: "equipment", label: "Equipment", type: "multi",
        opts: ["Rollentrainer", "Laufband", "Hanteln", "Kettlebell", "Gymnastikband", "Kinderwagen / Jogger", "Fahrradanhaenger", "Schwimmbad", "Fitnessstudio"] },
      { key: "ort", label: "Wo trainierst du am liebsten?", type: "select", opts: ["draussen", "drinnen", "beides"] }
    ]},
    { sec: "F", title: "Vorlieben", items: [
      { key: "lieblingseinheiten", label: "Lieblingseinheiten", type: "textarea" },
      { key: "ungeliebt", label: "Ungeliebte Einheiten", type: "textarea" },
      { key: "feedback_laenge", label: "Feedback-Stil: Laenge", type: "select", opts: ["knapp", "ausfuehrlich"] },
      { key: "feedback_ton", label: "Feedback-Stil: Ton", type: "select", opts: ["motivierend", "sachlich"] },
      { key: "ernaehrungsansatz", label: "Ernaehrungsansatz", type: "text", ph: "z. B. ausgewogen, vegetarisch, Dr. Feil" },
      { key: "unvertraeglichkeiten", label: "Unvertraeglichkeiten", type: "text" }
    ]}
  ];
  CB.QUESTIONNAIRE = Q;

  // ---------- Formular-Bausteine ----------
  function oldText(v) { return Array.isArray(v) ? v.join(", ") : String(v); }
  // upd = Update-Modus: Textfelder bleiben leer (leer = unveraendert), der bisherige
  // Wert steht darunter, mit "x loeschen". Auswahl-Kaestchen zeigen den Stand direkt.
  function fieldHtml(it, val, upd) {
    var id = "cbq_" + it.key, lab = '<label for="' + id + '"' + (it.req ? ' class="cb-req"' : "") + '>' + esc(it.label) + '</label>';
    var v = val == null ? "" : val;
    if (upd && it.type !== "multi" && it.type !== "grid" && it.type !== "history") {
      var old = emptyVal(v) ? "" : oldText(v);
      var base = fieldHtml(Object.assign({}, it, { req: false, label: it.label }), "", false);
      if (it.type === "select") base = base.replace("– bitte waehlen –", old ? "– unveraendert –" : "– bitte waehlen –");
      return base + (old ? '<div class="cb-old" data-old-for="' + id + '">bisher: <b>' + esc(old) + '</b>' +
        ' <button type="button" class="cb-clr" data-clr="' + id + '">&times; loeschen</button></div>' : "");
    }
    switch (it.type) {
      case "number": return lab + '<input id="' + id + '" type="number" inputmode="decimal" data-nosave="1" value="' + esc(v) + '" placeholder="' + esc(it.ph || "") + '">';
      case "date": return lab + '<input id="' + id + '" type="date" data-nosave="1" value="' + esc(v) + '">';
      case "textarea": return lab + '<textarea id="' + id + '" rows="2" data-nosave="1" placeholder="' + esc(it.ph || "") + '">' + esc(v) + '</textarea>';
      case "select": return lab + '<select id="' + id + '" data-nosave="1"><option value="">– bitte waehlen –</option>' +
        it.opts.map(function (o) { return '<option' + (o === v ? " selected" : "") + '>' + esc(o) + '</option>'; }).join("") + '</select>';
      case "multi":
        var arr = Array.isArray(v) ? v : [];
        return lab + '<div id="' + id + '">' + it.opts.map(function (o) {
          return '<label class="cb-chk"><input type="checkbox" data-nosave="1" value="' + esc(o) + '"' + (arr.indexOf(o) !== -1 ? " checked" : "") + '>' + esc(o) + '</label>';
        }).join("") + '</div>';
      case "grid":
        var g = Array.isArray(v) ? v : [];
        var h = lab + '<div class="cb-grid" id="' + id + '"><div></div>' + SLOTS.map(function (s) { return "<div>" + s + "</div>"; }).join("");
        DAYS.forEach(function (d) {
          h += '<div style="text-align:left;color:#f5f6f7;">' + d + '</div>';
          SLOTS.forEach(function (s) { var k = d + "-" + s; h += '<div><input type="checkbox" data-nosave="1" value="' + k + '"' + (g.indexOf(k) !== -1 ? " checked" : "") + '></div>'; });
        });
        return h + '</div>';
      case "history": return lab + '<div class="cb-hint">Datum, Disziplin, Distanz, Zeit, Notiz – landet im Tab "Historie".</div><div id="cbq__history"></div>' +
        '<button type="button" class="cb-btn sec" id="cbHistAdd" style="margin-top:6px;width:100%;">+ Zeile</button>';
      default: return lab + '<input id="' + id + '" type="text" data-nosave="1" value="' + esc(v) + '" placeholder="' + esc(it.ph || "") + '">';
    }
  }
  function readField(root, it) {
    var el = root.querySelector("#cbq_" + it.key);
    if (!el) return undefined;
    if (el.getAttribute("data-cleared")) return null;   // bewusst geloescht
    if (it.type === "multi" || it.type === "grid") {
      return Array.prototype.filter.call(el.querySelectorAll("input[type=checkbox]"), function (c) { return c.checked; }).map(function (c) { return c.value; });
    }
    return String(el.value || "").trim();
  }
  function emptyVal(v) { return v == null || v === "" || (Array.isArray(v) && !v.length); }

  function historyRowHtml(h) {
    h = h || {};
    return '<tr><td><input type="date" data-nosave="1" data-h="date" value="' + esc(h.date || "") + '"></td>' +
      '<td><input data-nosave="1" data-h="discipline" placeholder="Lauf" value="' + esc(h.discipline || "") + '"></td>' +
      '<td><input data-nosave="1" data-h="distance" placeholder="10 km" value="' + esc(h.distance || "") + '"></td>' +
      '<td><input data-nosave="1" data-h="time" placeholder="0:52:10" value="' + esc(h.time || "") + '"></td>' +
      '<td><input data-nosave="1" data-h="note" placeholder="Notiz" value="' + esc(h.note || "") + '"></td></tr>';
  }
  function renderHistory(root, list) {
    var box = root.querySelector("#cbq__history"); if (!box) return;
    box.innerHTML = '<table class="cb-tbl"><tbody>' + (list.length ? list : [{}]).map(historyRowHtml).join("") + '</tbody></table>';
    root.querySelector("#cbHistAdd").onclick = function () {
      box.querySelector("tbody").insertAdjacentHTML("beforeend", historyRowHtml({}));
    };
  }
  function readHistory(root) {
    var rows = root.querySelectorAll("#cbq__history tr"), out = [];
    Array.prototype.forEach.call(rows, function (tr) {
      var o = {};
      Array.prototype.forEach.call(tr.querySelectorAll("input"), function (i) { o[i.getAttribute("data-h")] = i.value.trim(); });
      if (o.date || o.distance || o.time) out.push(o);
    });
    return out;
  }

  // ---------- Grundeinstellungen ----------
  var ACCENTS = ["#4caf50", "#29b6f6", "#ec407a", "#ff9800", "#ab47bc", "#26a69a"];
  function basicsHtml(p) {
    return '<label class="cb-req" for="cbName">Name</label><input id="cbName" data-nosave="1" value="' + esc(p.name) + '" placeholder="Vorname">' +
      '<label>Akzentfarbe</label><div class="cb-row" id="cbAccent">' + ACCENTS.map(function (c) {
        return '<label class="cb-chk" style="flex:0 0 auto;"><input type="radio" name="cbAccent" data-nosave="1" value="' + c + '"' + (p.theme.accent === c ? " checked" : "") +
          '><span style="display:inline-block;width:22px;height:22px;border-radius:50%;background:' + c + ';"></span></label>';
      }).join("") + '</div>' +
      '<label>Sportarten in der App</label><div id="cbDisc">' + CB.DISCIPLINES.map(function (d) {
        return '<label class="cb-chk"><input type="checkbox" data-nosave="1" value="' + d.id + '"' + (p.disciplines.indexOf(d.id) !== -1 ? " checked" : "") + '>' + d.label + '</label>';
      }).join("") + '</div>' +
      '<label class="cb-chk" style="margin-top:10px;"><input type="checkbox" id="cbGarmin" data-nosave="1"' + (p.hasGarmin ? " checked" : "") + '> Garmin-Werte erfassen</label>' +
      '<label for="cbNutri">Ernaehrung</label><select id="cbNutri" data-nosave="1">' +
        [["drfeil", "Dr.-Feil-Protokoll"], ["basic", "Einfaches Ernaehrungstagebuch"], ["off", "aus"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (p.nutritionMode === o[0] ? " selected" : "") + '>' + o[1] + '</option>';
        }).join("") + '</select>' +
      '<label for="cbTag">Kurzbeschreibung (optional)</label><input id="cbTag" data-nosave="1" value="' + esc(p.tagline) + '" placeholder="z. B. Laufeinstieg · Fokus 10 km">' +
      '<label for="cbWeather">Wetterort (optional)</label><input id="cbWeather" data-nosave="1" value="' + esc(p.weatherLocation && p.weatherLocation.name || "") + '" placeholder="Ort">';
  }
  function readBasics(root, p) {
    p.name = root.querySelector("#cbName").value.trim();
    var acc = root.querySelector("input[name=cbAccent]:checked"); if (acc) p.theme = { accent: acc.value };
    p.disciplines = Array.prototype.filter.call(root.querySelectorAll("#cbDisc input"), function (c) { return c.checked; }).map(function (c) { return c.value; });
    p.hasGarmin = root.querySelector("#cbGarmin").checked;
    p.nutritionMode = root.querySelector("#cbNutri").value;
    p.tagline = root.querySelector("#cbTag").value.trim();
    var w = root.querySelector("#cbWeather").value.trim();
    p.weatherLocation = Object.assign({}, p.weatherLocation || {}, { name: w });
    return p.name ? "" : "Bitte einen Namen eintragen.";
  }

  function syncHtml(p) {
    var s = p.sync || {};
    return '<p>Dein eigenes Google Sheet mit dem Coach-Bjoern-Script. Die URL und den Token bekommst du beim Bereitstellen ' +
      '(Anleitung: <code>docs/einrichtung-sheet.md</code>). Kann auch spaeter unter Profil eingetragen werden.</p>' +
      '<label for="cbSyncMode">Verbindung</label><select id="cbSyncMode" data-nosave="1">' +
        '<option value="script"' + (s.mode !== "oauth" ? " selected" : "") + '>Apps Script (empfohlen)</option>' +
        '<option value="oauth"' + (s.mode === "oauth" ? " selected" : "") + '>Google-Anmeldung (alt)</option></select>' +
      '<div id="cbSyncScript"><label for="cbSyncUrl">Script-URL</label><input id="cbSyncUrl" data-nosave="1" value="' + esc(s.url) + '" placeholder="https://script.google.com/macros/s/.../exec">' +
      '<label for="cbSyncToken">Token</label><input id="cbSyncToken" data-nosave="1" value="' + esc(s.token) + '" autocomplete="off"></div>' +
      '<div id="cbSyncOauth"><label for="cbSyncCid">OAuth Client-ID</label><input id="cbSyncCid" data-nosave="1" value="' + esc(s.clientId) + '">' +
      '<label for="cbSyncSid">Sheet-ID oder Sheet-URL</label><input id="cbSyncSid" data-nosave="1" value="' + esc(s.sheetId) + '"></div>' +
      '<button type="button" class="cb-btn sec" id="cbSyncTest" style="margin-top:10px;width:100%;">Verbindung testen</button><div class="cb-err" id="cbSyncMsg"></div>';
  }
  function wireSync(root) {
    var mode = root.querySelector("#cbSyncMode");
    function upd() {
      root.querySelector("#cbSyncScript").style.display = mode.value === "oauth" ? "none" : "";
      root.querySelector("#cbSyncOauth").style.display = mode.value === "oauth" ? "" : "none";
    }
    mode.onchange = upd; upd();
    root.querySelector("#cbSyncTest").onclick = function () {
      var p = CB.profile(), old = JSON.stringify(p.sync);
      readSync(root, p);
      var msg = root.querySelector("#cbSyncMsg");
      if (p.sync.mode === "oauth") { msg.textContent = "Google-Anmeldung wird beim ersten Sync geprueft."; p.sync = JSON.parse(old); return; }
      msg.style.color = "#b9bec4"; msg.textContent = "Teste ...";
      CB.saveProfile(p);
      CB.sync.ping().then(function (r) {
        msg.style.color = "#66d16a"; msg.textContent = "Verbunden mit Sheet \"" + (r.sheetName || "?") + "\".";
      }).catch(function (e) { msg.style.color = "#ff7043"; msg.textContent = e.message; })
        .then(function () { var q = CB.profile(); q.sync = JSON.parse(old); CB.saveProfile(q); });
    };
  }
  function readSync(root, p) {
    var sid = root.querySelector("#cbSyncSid").value.trim(), m = sid.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    p.sync = {
      mode: root.querySelector("#cbSyncMode").value,
      url: root.querySelector("#cbSyncUrl").value.trim(),
      token: root.querySelector("#cbSyncToken").value.trim(),
      clientId: root.querySelector("#cbSyncCid").value.trim(),
      sheetId: m ? m[1] : sid
    };
  }

  // ---------- Fragebogen-Seite ----------
  function sectionHtml(sec, p, upd) {
    var h = (sec.hint ? '<div class="cb-hint">' + esc(sec.hint) + '</div>' : "");
    sec.items.forEach(function (it) { h += fieldHtml(it, (p.sport || {})[it.key], upd); });
    return upd ? h : '<h3>' + sec.sec + ' &middot; ' + esc(sec.title) + '</h3>' + h;
  }
  // Liefert die fehlenden Pflichtfelder; changed sammelt geaenderte Schluessel.
  // upd: leeres Textfeld = alten Wert behalten, null (x loeschen) = Wert entfernen.
  function readSection(root, sec, p, upd, changed) {
    p.sport = p.sport || {};
    changed = changed || [];
    var missing = [];
    sec.items.forEach(function (it) {
      if (it.type === "history") {
        var hNew = readHistory(root);
        if (JSON.stringify(hNew) !== JSON.stringify(p.history || [])) changed.push("historie");
        p.history = hNew; return;
      }
      var old = p.sport[it.key], v = readField(root, it);
      if (v === null) v = (it.type === "multi" || it.type === "grid") ? [] : "";
      else if (upd && v === "" && it.type !== "multi" && it.type !== "grid") v = old == null ? "" : old;
      if (JSON.stringify(emptyVal(v) ? "" : v) !== JSON.stringify(emptyVal(old) ? "" : old)) changed.push(it.key);
      p.sport[it.key] = v;
      if (it.req && emptyVal(v)) missing.push(it.label);
    });
    return missing;
  }
  // Wettkampf aus Abschnitt D als Ziel uebernehmen
  function goalsFromSport(p) {
    var s = p.sport || {};
    if (s.wettkampf_name) {
      var g = (p.goals || []).filter(function (x) { return x.name !== s.wettkampf_name; });
      g.unshift({ name: s.wettkampf_name, date: s.wettkampf_datum || "", place: "", distance: "" });
      p.goals = g;
    }
  }

  // ---------- Einrichtungs-Assistent ----------
  // Schritte: 0 Willkommen, 1 Basis, 2 Sync, 3..8 Fragebogen A-F, 9 Fertig
  CB.startWizard = function (opts) {
    opts = opts || {};
    var p = JSON.parse(JSON.stringify(CB.profile()));
    var step = opts.step || 0, total = 3 + Q.length;
    var ov = UI.open('<div id="cbWiz"></div>');
    var root = ov.querySelector("#cbWiz");

    function bar() { var h = '<div class="cb-steps">'; for (var i = 0; i < total; i++) h += '<span' + (i <= step ? ' class="on"' : "") + '></span>'; return h + '</div>'; }
    function err(t) { var e = root.querySelector(".cb-err.main"); if (e) e.textContent = t || ""; }

    function render() {
      var h = bar();
      if (step === 0) {
        h += '<h2>Willkommen bei Coach Bjoern</h2><p>Diese App gehoert dir allein: Deine Daten bleiben auf diesem Geraet und in deinem eigenen Google Sheet.</p>' +
          '<div class="cb-btns" style="flex-direction:column;"><button class="cb-btn" data-x="new">Neu einrichten</button>' +
          '<button class="cb-btn sec" data-x="link">Einrichtungs-Code einfuegen</button>' +
          '<button class="cb-btn sec" data-x="backup">Backup-Datei laden</button></div>' +
          '<div id="cbWizExtra"></div><div class="cb-err main"></div>';
      } else if (step === 1) {
        h += '<h2>Deine App</h2>' + basicsHtml(p) + '<div class="cb-err main"></div>' + nav();
      } else if (step === 2) {
        h += '<h2>Dein Google Sheet</h2>' + syncHtml(p) + '<div class="cb-err main"></div>' + nav();
      } else if (step < total) {
        var sec = Q[step - 3];
        h += '<h2>Dein Sportprofil</h2><p>Kurz und ehrlich – alles spaeter unter Profil aenderbar. Pflichtfelder sind markiert.</p>' +
          sectionHtml(sec, p) + '<div class="cb-err main"></div>' + nav(step === 3 ? "Fragebogen spaeter" : "");
      }
      root.innerHTML = h;
      wire();
    }
    function nav(skipLabel) {
      return '<div class="cb-btns">' + (step > 1 ? '<button class="cb-btn sec" data-x="back">Zurueck</button>' : "") +
        '<button class="cb-btn" data-x="next">' + (step === total - 1 ? "Fertig" : "Weiter") + '</button></div>' +
        (skipLabel ? '<div style="text-align:center;margin-top:10px;"><a href="#" data-x="skip" style="color:#b9bec4;font-size:.82rem;">' + skipLabel + '</a></div>' : "");
    }
    function wire() {
      var b;
      if (step === 0) {
        root.querySelector("[data-x=new]").onclick = function () { step = 1; render(); };
        root.querySelector("[data-x=link]").onclick = function () {
          root.querySelector("#cbWizExtra").innerHTML = '<label>Code oder Link</label><textarea id="cbWizCode" rows="3" data-nosave="1"></textarea>' +
            '<button class="cb-btn" id="cbWizCodeOk" style="width:100%;margin-top:8px;">Uebernehmen</button>';
          root.querySelector("#cbWizCodeOk").onclick = function () {
            try { applySetupPayload(p, CB.parseSetupPayload(root.querySelector("#cbWizCode").value)); step = 1; render(); }
            catch (e) { err("Code nicht lesbar."); }
          };
        };
        root.querySelector("[data-x=backup]").onclick = function () { CB.pickBackupFile(function () { ov.remove(); location.reload(); }); };
        return;
      }
      if (step === 2) wireSync(root);
      if (step >= 3 && Q[step - 3].items.some(function (i) { return i.type === "history"; })) renderHistory(root, p.history || []);
      if ((b = root.querySelector("[data-x=back]"))) b.onclick = function () { collect(false); step--; render(); };
      if ((b = root.querySelector("[data-x=skip]"))) b.onclick = function (e) { e.preventDefault(); finish(false); };
      root.querySelector("[data-x=next]").onclick = function () {
        var problem = collect(true);
        if (problem) { err(problem); return; }
        if (step === total - 1) { finish(true); return; }
        step++; render(); root.parentNode.scrollTop = 0;
      };
    }
    function collect(validate) {
      if (step === 1) { var e = readBasics(root, p); return validate ? e : ""; }
      if (step === 2) { readSync(root, p); return ""; }
      var miss = readSection(root, Q[step - 3], p);
      return validate && miss.length ? "Bitte noch ausfuellen: " + miss.join(", ") : "";
    }
    function finish(withQuestionnaire) {
      p.setupDone = true;
      if (withQuestionnaire) {
        goalsFromSport(p);
        p.status = opts.review ? "review" : (p.status === "bestaetigt" && !opts.fresh ? "review" : "neu");
        p.profilDatum = CB.today();
        p.statusDirty = true;
        p.profileDirty = true;
      }
      CB.saveProfile(p);
      CB.needsSetup = false;
      ov.remove();
      UI.toast(withQuestionnaire ? "Sportprofil gespeichert" : "Eingerichtet – Fragebogen spaeter unter Profil");
      if (CB.onProfileSaved) CB.onProfileSaved(p);
      if (opts.reload !== false) setTimeout(function () { location.reload(); }, 600);
    }
    render();
    return ov;
  };

  // Nur den Fragebogen bearbeiten (Profilseite / "Ziele aktualisieren")
  // Fragebogen bearbeiten (Profilseite) bzw. "Ziele aktualisieren" (review).
  // Als Update: nur Neues eintragen, alles andere bleibt. Pflichtfelder werden nur
  // beim ersten Ausfuellen geprueft (Profil ohne Status), zusammen mit gespeicherten Werten.
  CB.editQuestionnaire = function (review) {
    var p = JSON.parse(JSON.stringify(CB.profile()));
    var hasAnswers = Object.keys(p.sport || {}).some(function (k) { return !emptyVal(p.sport[k]); });
    var upd = hasAnswers || review;
    var ov = UI.open('<h2>' + (review ? "Ziele aktualisieren" : "Dein Sportprofil") + '</h2>' +
      (upd ? '<p>Trag nur ein, was neu ist oder sich geaendert hat. Leere Felder bleiben wie bisher.' +
        (review ? ' Danach steht dein Profil auf <b>review</b> – Coach Bjoern fragt kurz nach.' : "") + '</p>' : "") +
      (upd ? Q.map(function (s) {
        var open = review ? s.sec === "D" : true;
        return '<details class="cb-sec"' + (open ? " open" : "") + '><summary>' + s.sec + ' &middot; ' + esc(s.title) + '</summary>' + sectionHtml(s, p, true) + '</details>';
      }).join("") : Q.map(function (s) { return sectionHtml(s, p, false); }).join("")) +
      '<div class="cb-err main"></div><div class="cb-btns"><button class="cb-btn sec" data-x="cancel">Abbrechen</button><button class="cb-btn" data-x="save">Speichern</button></div>');
    renderHistory(ov, p.history || []);
    // "x loeschen": bisherigen Wert beim Speichern entfernen (nochmal tippen = zuruecknehmen)
    Array.prototype.forEach.call(ov.querySelectorAll("[data-clr]"), function (b) {
      b.onclick = function () {
        var el = ov.querySelector("#" + b.getAttribute("data-clr")), box = b.parentNode;
        var on = !el.getAttribute("data-cleared");
        if (on) { el.setAttribute("data-cleared", "1"); el.value = ""; el.disabled = true; } else { el.removeAttribute("data-cleared"); el.disabled = false; }
        box.classList.toggle("cleared", on);
        b.innerHTML = on ? "zuruecknehmen" : "&times; loeschen";
      };
    });
    ov.querySelector("[data-x=cancel]").onclick = function () { ov.remove(); };
    ov.querySelector("[data-x=save]").onclick = function () {
      var miss = [], changed = [];
      Q.forEach(function (s) { miss = miss.concat(readSection(ov, s, p, upd, changed)); });
      if (!review && !p.status && miss.length) { ov.querySelector(".cb-err.main").textContent = "Bitte noch ausfuellen: " + miss.join(", "); return; }
      if (upd && !changed.length) { ov.remove(); UI.toast("Keine Aenderung"); return; }
      goalsFromSport(p);
      if (review) { p.status = "review"; p.statusDirty = true; }
      else if (!p.status) { p.status = "neu"; p.statusDirty = true; }
      p.profilDatum = CB.today();
      p.profileDirty = true;
      CB.saveProfile(p);
      ov.remove();
      var n = changed.length;
      UI.toast(review ? n + " Angabe(n) aktualisiert – Status review" : (upd ? n + " Angabe(n) aktualisiert" : "Sportprofil gespeichert"));
      if (CB.onProfileSaved) CB.onProfileSaved(p);
    };
  };

  function applySetupPayload(p, o) {
    // Gleiche Person auf neuem Geraet: Profil-ID uebernehmen, solange hier noch nichts eingerichtet ist
    if (o.profileId && !p.setupDone) p.profileId = o.profileId;
    ["name", "theme", "disciplines", "hasGarmin", "nutritionMode", "goals", "weatherLocation"].forEach(function (k) { if (o[k] != null) p[k] = o[k]; });
    if (o.sync) p.sync = Object.assign({}, p.sync, o.sync);
  }
  CB.applySetupPayload = applySetupPayload;

  // ---------- Backup-Datei waehlen ----------
  CB.pickBackupFile = function (done) {
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = "application/json,.json";
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var b; try { b = JSON.parse(r.result); } catch (e) { UI.toast("Datei ist kein gueltiges JSON"); return; }
        var chk = CB.checkBackup(b);
        if (!chk.ok) { UI.toast(chk.message); return; }
        if (chk.needsConfirm && !confirm(chk.message)) return;
        var cur = CB.profile();
        var fresh = !cur.setupDone;
        var n = CB.importBackup(b, { restoreProfile: fresh || confirm("Auch die Profil-Einstellungen aus dem Backup uebernehmen?") });
        UI.toast(n + " Eintraege importiert");
        if (done) done();
      };
      r.readAsText(f);
    };
    inp.click();
  };

  // ---------- Profil teilen (QR / Code) ----------
  CB.showShare = function () {
    var withTok = false;
    var ov = UI.open('<h2>Profil auf ein anderes Handy bringen</h2>' +
      '<p>Mit der Kamera des anderen Handys scannen – die App oeffnet sich mit diesen Einstellungen. Trainingsdaten sind nicht enthalten.</p>' +
      '<label class="cb-chk"><input type="checkbox" id="cbShareTok" data-nosave="1"> Sync-Token mitgeben (nur fuer das eigene Geraet der Person)</label>' +
      '<div id="cbQr" style="background:#fff;padding:10px;border-radius:10px;margin:10px auto;max-width:280px;"></div>' +
      '<label>Code zum Kopieren</label><textarea id="cbShareCode" rows="3" readonly data-nosave="1"></textarea>' +
      '<div class="cb-btns"><button class="cb-btn sec" data-x="copy">Code kopieren</button><button class="cb-btn" data-x="close">Schliessen</button></div>', { dismiss: true });
    function draw() {
      var link = CB.setupLink(withTok);
      ov.querySelector("#cbShareCode").value = link;
      var box = ov.querySelector("#cbQr");
      if (typeof window.qrcode !== "function") { box.textContent = "QR-Bibliothek nicht geladen"; return; }
      var qr = window.qrcode(0, "L"); qr.addData(link); qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    }
    ov.querySelector("#cbShareTok").onchange = function () { withTok = this.checked; draw(); };
    ov.querySelector("[data-x=copy]").onclick = function () {
      var t = ov.querySelector("#cbShareCode"); t.select();
      try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand("copy"); }
      UI.toast("Code kopiert");
    };
    ov.querySelector("[data-x=close]").onclick = function () { ov.remove(); };
    draw();
  };

  // Einrichtungs-Link (#setup=...) beim Start uebernehmen
  CB.handleSetupLink = function () {
    var m = location.hash.match(/setup=([A-Za-z0-9_-]+)/);
    if (!m) return false;
    history.replaceState(null, "", location.pathname + location.search);
    var o; try { o = CB.parseSetupPayload(m[1]); } catch (e) { UI.toast("Einrichtungs-Link nicht lesbar"); return false; }
    var p = CB.profile();
    if (p.setupDone && !confirm("Dieses Geraet ist schon fuer " + (p.name || "ein Profil") + " eingerichtet. Einstellungen von " + (o.name || "?") + " uebernehmen? Daten bleiben erhalten.")) return false;
    var np = JSON.parse(JSON.stringify(p));
    applySetupPayload(np, o);
    CB.saveProfile(np);
    CB.startWizard({ step: 1, fresh: true });
    return true;
  };

  // ---------- Profil-Dialog (Menuepunkt "Profil") ----------
  var STATUS_TXT = { "": "Fragebogen offen", neu: "neu – wartet auf Erstgespraech", review: "review – Coach fragt nach", bestaetigt: "bestaetigt" };
  CB.showProfile = function () {
    var p = JSON.parse(JSON.stringify(CB.profile()));
    var ov = UI.open('<h2>Profil <span class="cb-badge">' + esc(p.name || "?") + '</span></h2>' +
      '<p>Status Sportprofil: <b>' + esc(STATUS_TXT[p.status || ""] || p.status) + '</b>' + (p.profilDatum ? " &middot; Stand " + esc(p.profilDatum) : "") + '</p>' +
      '<div class="cb-btns" style="margin-top:4px;"><button class="cb-btn" data-x="quest">' + (p.status ? "Sportprofil bearbeiten" : "Fragebogen ausfuellen") + '</button>' +
      '<button class="cb-btn sec" data-x="review">Ziele aktualisieren</button></div>' +
      '<h3>App</h3>' + basicsHtml(p) +
      '<h3>Ziele / Wettkaempfe</h3><div id="cbGoals"></div><button type="button" class="cb-btn sec" id="cbGoalAdd" style="width:100%;margin-top:6px;">+ Ziel</button>' +
      '<div class="cb-row"><div><label>10 km aktuell</label><input id="cbP10n" data-nosave="1" value="' + esc(p.pace10kNow) + '" placeholder="5:30"></div>' +
      '<div><label>10 km Ziel</label><input id="cbP10g" data-nosave="1" value="' + esc(p.pace10kGoal) + '" placeholder="5:00"></div>' +
      '<div><label>Zielgewicht</label><input id="cbGw" data-nosave="1" type="number" step="0.1" value="' + esc(p.goalWeight) + '"></div></div>' +
      '<h3>Google Sheet</h3>' + syncHtml(p) +
      '<h3>Sichern &amp; teilen</h3><div class="cb-btns" style="margin-top:4px;"><button class="cb-btn sec" data-x="backup">Backup herunterladen</button>' +
      '<button class="cb-btn sec" data-x="restore">Backup laden</button><button class="cb-btn sec" data-x="share">Profil-QR</button></div>' +
      '<div class="cb-hint">Profil-ID ' + esc(p.profileId) + ' &middot; App ' + CB.APP_VERSION + '</div>' +
      '<label class="cb-chk"><input type="checkbox" id="cbDev" data-nosave="1"' + (p.devMode ? " checked" : "") + '> Entwicklermodus (Profilwechsel zum Testen)</label>' +
      '<div id="cbDevBox"></div>' +
      '<div class="cb-err main"></div><div class="cb-btns"><button class="cb-btn sec" data-x="cancel">Schliessen</button><button class="cb-btn" data-x="save">Speichern</button></div>', { dismiss: false });

    var goals = (p.goals || []).slice();
    function drawGoals() {
      ov.querySelector("#cbGoals").innerHTML = '<table class="cb-tbl"><tbody>' + (goals.length ? goals : [{}]).map(function (g) {
        return '<tr><td><input data-nosave="1" data-g="name" placeholder="Wettkampf" value="' + esc(g.name || "") + '"></td>' +
          '<td><input type="date" data-nosave="1" data-g="date" value="' + esc(g.date || "") + '"></td>' +
          '<td><input data-nosave="1" data-g="place" placeholder="Ort" value="' + esc(g.place || "") + '"></td>' +
          '<td style="width:60px;"><input data-nosave="1" data-g="distance" placeholder="km" value="' + esc(g.distance || "") + '"></td></tr>';
      }).join("") + '</tbody></table>';
    }
    function readGoals() {
      var out = [];
      Array.prototype.forEach.call(ov.querySelectorAll("#cbGoals tr"), function (tr) {
        var g = {}; Array.prototype.forEach.call(tr.querySelectorAll("input"), function (i) { g[i.getAttribute("data-g")] = i.value.trim(); });
        if (g.name) out.push(g);
      });
      return out;
    }
    drawGoals();
    ov.querySelector("#cbGoalAdd").onclick = function () { goals = readGoals(); goals.push({}); drawGoals(); };
    wireSync(ov);

    function devBox() {
      var box = ov.querySelector("#cbDevBox");
      if (!ov.querySelector("#cbDev").checked) { box.innerHTML = ""; return; }
      var list = CB.listProfiles();
      box.innerHTML = '<div class="cb-hint">Profile auf diesem Geraet:</div>' + list.map(function (x) {
        return '<button class="cb-btn sec" data-pid="' + esc(x.profileId) + '" style="width:100%;margin:3px 0;">' + esc(x.name || "(ohne Namen)") + ' &middot; ' + esc(x.profileId) + (x.profileId === p.profileId ? " (aktiv)" : "") + '</button>';
      }).join("") + '<button class="cb-btn sec" data-x="newprof" style="width:100%;margin-top:6px;">+ Neues Testprofil</button>';
      Array.prototype.forEach.call(box.querySelectorAll("[data-pid]"), function (b) {
        b.onclick = function () { CB.switchProfile(b.getAttribute("data-pid")); location.reload(); };
      });
      box.querySelector("[data-x=newprof]").onclick = function () { CB.createProfile(); location.reload(); };
    }
    ov.querySelector("#cbDev").onchange = devBox; devBox();

    ov.querySelector("[data-x=quest]").onclick = function () { ov.remove(); CB.editQuestionnaire(false); };
    ov.querySelector("[data-x=review]").onclick = function () { ov.remove(); CB.editQuestionnaire(true); };
    ov.querySelector("[data-x=backup]").onclick = function () { CB.downloadBackup(false); };
    ov.querySelector("[data-x=restore]").onclick = function () { CB.pickBackupFile(function () { location.reload(); }); };
    ov.querySelector("[data-x=share]").onclick = function () { CB.showShare(); };
    ov.querySelector("[data-x=cancel]").onclick = function () { ov.remove(); };
    ov.querySelector("[data-x=save]").onclick = function () {
      var e = readBasics(ov, p); if (e) { ov.querySelector(".cb-err.main").textContent = e; return; }
      readSync(ov, p);
      p.goals = readGoals();
      p.pace10kNow = ov.querySelector("#cbP10n").value.trim();
      p.pace10kGoal = ov.querySelector("#cbP10g").value.trim();
      p.goalWeight = ov.querySelector("#cbGw").value.trim();
      p.devMode = ov.querySelector("#cbDev").checked;
      p.profileDirty = true;
      var cur = CB.profile();
      // laufende Werte (Status kann inzwischen aus dem Sheet gekommen sein) nicht ueberschreiben
      p.status = cur.status; p.statusDirty = cur.statusDirty; p.sport = cur.sport; p.history = cur.history;
      CB.saveProfile(p);
      ov.remove();
      UI.toast("Profil gespeichert");
      if (CB.onProfileSaved) CB.onProfileSaved(p);
      setTimeout(function () { location.reload(); }, 500);
    };
  };

  // ---------- Entwicklermodus: mehrere Profile auf einem Geraet ----------
  CB.listProfiles = function () {
    var all = {}; try { all = JSON.parse(localStorage.getItem("cb:profiles")) || {}; } catch (e) {}
    var cur = CB.profile(); all[cur.profileId] = cur;
    return Object.keys(all).map(function (k) { return all[k]; });
  };
  function stash() {
    var all = {}; try { all = JSON.parse(localStorage.getItem("cb:profiles")) || {}; } catch (e) {}
    var cur = CB.profile(); all[cur.profileId] = cur;
    localStorage.setItem("cb:profiles", JSON.stringify(all));
    return all;
  }
  CB.switchProfile = function (id) {
    var all = stash(); if (!all[id]) return;
    CB.saveProfile(all[id]);
  };
  CB.createProfile = function () {
    stash();
    var np = CB.defaultProfile(); np.devMode = true;
    CB.saveProfile(np);
  };

  // ============================================================
  // SHEET: Tabs "Profil" und "Historie" (Phase 2b)
  // Profil: Bereich | Schluessel | Wert | Stand – Aenderungen werden mit Datum
  // angehaengt, alte Werte bleiben als Historie stehen. Aktuell = letzte Zeile.
  // ============================================================
  CB.PROFILE_TABS = {
    "Profil":   { keyCols: 2, headers: ["Bereich", "Schluessel", "Wert", "Stand"] },
    "Historie": { keyCols: 3, headers: ["Datum", "Disziplin", "Distanz", "Zeit", "Notiz"] }
  };

  function valStr(v) {
    if (Array.isArray(v)) return v.join(", ");
    if (v === true) return "ja";
    if (v === false) return "nein";
    return v == null ? "" : String(v);
  }
  // Liste [Bereich, Schluessel, Wert] fuer den Tab "Profil"
  CB.profileRows = function (p) {
    p = p || CB.profile();
    var rows = [
      ["App", "name", p.name],
      ["App", "profile_id", p.profileId],
      ["App", "disziplinen", valStr(p.disciplines)],
      ["App", "garmin", valStr(!!p.hasGarmin)],
      ["App", "ernaehrung", p.nutritionMode],
      ["App", "wetterort", (p.weatherLocation && p.weatherLocation.name) || ""],
      ["App", "pace_10k_aktuell", p.pace10kNow],
      ["App", "pace_10k_ziel", p.pace10kGoal],
      ["App", "zielgewicht", p.goalWeight],
      ["Status", "profil_datum", p.profilDatum]
    ];
    (p.goals || []).forEach(function (g, i) {
      rows.push(["Ziele", "wettkampf_" + (i + 1), [g.name, g.date, g.place, g.distance ? g.distance + " km" : ""].filter(Boolean).join(" | ")]);
    });
    Q.forEach(function (sec) {
      sec.items.forEach(function (it) {
        if (it.type === "history") return;
        var v = (p.sport || {})[it.key];
        if (!emptyVal(v)) rows.push([sec.sec + " " + sec.title, it.key, valStr(v)]);
      });
    });
    return rows.filter(function (r) { return r[2] !== "" && r[2] != null; }).map(function (r) { return [r[0], r[1], String(r[2])]; });
  };

  // api(token, method, path, body) = Sheets-REST-kompatibel (index: sheetsApi)
  CB.syncProfileSheet = async function (api, token) {
    var p = CB.profile(), today = CB.today(), n = 0;
    function rng(tab, a1) { return encodeURIComponent("'" + tab + "'!" + a1); }
    var res = await api(token, "GET", "/values/" + rng("Profil", "A2:D") + "?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING");
    var rows = res.values || [], latest = {};
    rows.forEach(function (r, i) {
      var k = String(r[1] || "").trim(); if (!k) return;
      latest[k] = { value: r[2] == null ? "" : String(r[2]), stand: String(r[3] || ""), row: i + 2 };
    });

    // 1) Status vom Coach uebernehmen (z. B. "bestaetigt"), solange lokal nichts offen ist
    if (latest.status && !p.statusDirty && latest.status.value && latest.status.value !== p.status) {
      p.status = latest.status.value;
      CB.saveProfile(p);
    }

    // 2) Geaenderte Werte anhaengen (am selben Tag: Zeile ersetzen)
    var out = CB.profileRows(p);
    if (p.statusDirty && p.status) out.push(["Status", "status", p.status]);
    else if (!latest.status && p.status) out.push(["Status", "status", p.status]);
    // Geloeschte Angaben: im Sheet mit "-" als aktueller Wert markieren, sonst liest der Coach den alten Wert weiter
    Q.forEach(function (sec) {
      sec.items.forEach(function (it) {
        var cur = latest[it.key], sp = p.sport || {};
        if (cur && cur.value && cur.value !== "-" && sp.hasOwnProperty(it.key) && emptyVal(sp[it.key])) out.push([sec.sec + " " + sec.title, it.key, "-"]);
      });
    });
    var nGoals = (p.goals || []).length;
    if (nGoals || p.profileDirty) Object.keys(latest).forEach(function (k) {
      var m = k.match(/^wettkampf_(\d+)$/);
      if (m && +m[1] > nGoals && latest[k].value !== "-") out.push(["Ziele", k, "-"]);
    });
    var updates = [], appends = [];
    out.forEach(function (r) {
      var cur = latest[r[1]];
      if (cur && cur.value === r[2]) return;
      var row = [r[0], r[1], r[2], today];
      if (cur && cur.stand === today) updates.push({ range: "'Profil'!A" + cur.row + ":D" + cur.row, values: [row] });
      else appends.push(row);
    });
    if (updates.length) await api(token, "POST", "/values:batchUpdate", { valueInputOption: "RAW", data: updates });
    if (appends.length) await api(token, "POST", "/values/" + rng("Profil", "A1") + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", { values: appends });
    n += updates.length + appends.length;

    // 3) Historie: fehlende Zeilen anhaengen, vorhandene (Datum|Disziplin|Distanz) aktualisieren
    var hist = (p.history || []).filter(function (h) { return h.date || h.distance; });
    if (hist.length) {
      var hr = (await api(token, "GET", "/values/" + rng("Historie", "A2:C"))).values || [], idx = {};
      hr.forEach(function (r, i) { idx[[r[0], r[1], r[2]].map(function (x) { return String(x || ""); }).join("|")] = i + 2; });
      var hu = [], ha = [];
      hist.forEach(function (h) {
        var row = [h.date || "", h.discipline || "", h.distance || "", h.time || "", h.note || ""];
        var k = row.slice(0, 3).join("|");
        if (idx[k]) hu.push({ range: "'Historie'!A" + idx[k] + ":E" + idx[k], values: [row] });
        else ha.push(row);
      });
      if (hu.length) await api(token, "POST", "/values:batchUpdate", { valueInputOption: "RAW", data: hu });
      if (ha.length) await api(token, "POST", "/values/" + rng("Historie", "A1") + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", { values: ha });
      n += hu.length + ha.length;
    }

    p = CB.profile();
    p.statusDirty = false; p.profileDirty = false;
    CB.saveProfile(p);
    return n;
  };
})();
