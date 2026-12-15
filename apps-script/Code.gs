/**
 * Coach Bjoern – Sync-Endpunkt (V3-MU)
 *
 * Gehoert zur Vorlage "Coach Bjoern – Vorlage" und wird mit dem Sheet kopiert.
 * Das Script ist an GENAU EIN Sheet gebunden (SpreadsheetApp.getActive()) und
 * laeuft als dessen Besitzer:in – es kann also physisch nur dieses Sheet lesen
 * und schreiben. Jede Anfrage muss den Token mitschicken.
 *
 * Einrichtung (einmal pro Person, Details: docs/einrichtung-sheet.md):
 *   1. Menue "Coach Bjoern" > "Einrichten" ausfuehren (erzeugt Token, legt Tabs an)
 *   2. Bereitstellen > Neue Bereitstellung > Web-App
 *        Ausfuehren als: Ich   ·   Zugriff: Jeder
 *   3. Web-App-URL + Token in der App unter Profil > Google Sheet eintragen
 *
 * Die App spricht dieselben Operationen, die sie frueher direkt gegen die
 * Sheets-REST-API geschickt hat; die Antworten haben dieselbe Form.
 */

var TABS = {
  "Training":   ["Datum","Einheit","Disziplin","km","Zeit","Pace","Geschwindigkeit km/h","HF","Kadenz spm","Trittfrequenz rpm","BKT ms","Vertikal cm","Hoehenmeter","Leistung W","RPE","Gefuehl","Thule kg gesamt","Notizen","kcal Verbrauch","Fokus","TE aerob","TE anaerob"],
  "Tagescheck": ["Datum","Gewicht kg","Energie","Motivation","Stress","Muskelkater","Notizen"],
  "Garmin":     ["Datum","Body Battery","Schlaf","Ruhepuls","HRV","Trainingsstatus","Schlafscore","Laktatschwelle HF","Laktatschwelle Pace","Ausdauerwert","Bergwert"],
  "Ernaehrung": ["Datum"],
  "Kraft":      ["Datum","Uebung","Soll","Ist"],
  "Plaene":     ["KW","Jahr","Phase","Fokus","Ziel","Coach-Nachricht","Wetter","Hydration","Ernaehrung","Einheiten","Abgeschlossen","Plan-ID","JSON"],
  "Coach":      ["Bereich","Schluessel","Wert","Stand"],
  "Profil":     ["Bereich","Schluessel","Wert","Stand"],
  "Historie":   ["Datum","Disziplin","Distanz","Zeit","Notiz"]
};

// ---------- Menue & Einrichtung ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Coach Bjoern")
    .addItem("Einrichten (Token erzeugen, Tabs anlegen)", "setupCoachBjoern")
    .addItem("Token anzeigen", "showToken")
    .addItem("Neuen Token erzeugen", "rotateToken")
    .addItem("Profil-Bindung loesen (neues Handy ohne Backup)", "unbindProfile")
    .addItem("Vorlage leeren (alle Daten loeschen)", "clearForTemplate")
    .addToUi();
}

function setupCoachBjoern() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("CB_TOKEN")) props.setProperty("CB_TOKEN", newToken_());
  ensureTabs_();
  showToken();
}

function showToken() {
  var t = PropertiesService.getScriptProperties().getProperty("CB_TOKEN") || "(noch keiner – erst Einrichten)";
  var pid = PropertiesService.getScriptProperties().getProperty("CB_PROFILE_ID") || "(wird beim ersten Sync gesetzt)";
  SpreadsheetApp.getUi().alert("Coach Bjoern – Zugang",
    "Token:\n" + t + "\n\nProfil-ID: " + pid + "\n\nToken nur in die App auf dem eigenen Handy eintragen, nicht weitergeben.",
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function rotateToken() {
  PropertiesService.getScriptProperties().setProperty("CB_TOKEN", newToken_());
  showToken();
}

function unbindProfile() {
  PropertiesService.getScriptProperties().deleteProperty("CB_PROFILE_ID");
  SpreadsheetApp.getUi().alert("Bindung geloest – das naechste Profil mit gueltigem Token wird gebunden.");
}

// Fuer die Vorlage: alle Daten unterhalb der Kopfzeile loeschen, Token/Profil vergessen
function clearForTemplate() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert("Alle Daten loeschen?", "Loescht alle Zeilen ab Zeile 2 in allen Tabs und vergisst Token und Profil-ID.", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  SpreadsheetApp.getActive().getSheets().forEach(function (sh) {
    if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, sh.getMaxColumns()).clearContent();
  });
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty("CB_TOKEN");
  props.deleteProperty("CB_PROFILE_ID");
}

function newToken_() {
  return Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "").slice(0, 16);
}

function ensureTabs_() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); sh.setFrozenRows(1); }
    var head = TABS[name];
    var cur = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (cur.every(function (v) { return v === ""; })) sh.getRange(1, 1, 1, head.length).setValues([head]);
  });
}

// ---------- Web-App ----------
function doGet() {
  // Verraet nichts ueber den Inhalt
  return json_({ ok: true, service: "coach-bjoern-sync" });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, code: "bad", error: "Ungueltige Anfrage" }); }

  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty("CB_TOKEN");
  if (!token || !safeEquals_(String(req.token || ""), token)) {
    return json_({ ok: false, code: "auth", error: "Token ungueltig" });
  }
  // Erstes Profil, das sich mit gueltigem Token meldet, wird an das Sheet gebunden.
  var pid = props.getProperty("CB_PROFILE_ID");
  if (req.profileId) {
    if (!pid) props.setProperty("CB_PROFILE_ID", String(req.profileId));
    else if (pid !== String(req.profileId)) return json_({ ok: false, code: "profile", error: "Sheet gehoert zu Profil " + pid });
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    return json_({ ok: true, result: run_(req) });
  } catch (err) {
    return json_({ ok: false, code: "error", error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function run_(req) {
  var ss = SpreadsheetApp.getActive();
  switch (req.op) {
    case "ping":
      return { sheetName: ss.getName(), profileId: PropertiesService.getScriptProperties().getProperty("CB_PROFILE_ID") };
    case "meta":
      return { sheets: ss.getSheets().map(function (s) { return { properties: { title: s.getName() } }; }) };
    case "addSheets":
      (req.titles || []).forEach(function (t) {
        if (!ss.getSheetByName(t)) ss.insertSheet(String(t)).setFrozenRows(1);
      });
      return {};
    case "get":
      return { range: req.range, values: read_(req.range, !!req.unformatted) };
    case "update":
      write_(req.range, req.values || []);
      return {};
    case "batchUpdate":
      (req.data || []).forEach(function (d) { write_(d.range, d.values || []); });
      return {};
    case "append":
      append_(req.range, req.values || []);
      return {};
    case "clear":
      clear_(req.range);
      return {};
  }
  throw new Error("Unbekannte Operation: " + req.op);
}

// ---------- A1-Bereiche ----------
// Unterstuetzt 'Tab'!A1, 'Tab'!A2:D, 'Tab'!A1:ZZ, 'Tab'!A2:H10
function parse_(range) {
  var m = String(range).match(/^'?(.*?)'?!([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/);
  if (!m) throw new Error("Bereich nicht lesbar: " + range);
  var sh = SpreadsheetApp.getActive().getSheetByName(m[1].replace(/''/g, "'"));
  if (!sh) throw new Error("Tab fehlt: " + m[1]);
  return {
    sheet: sh,
    c1: col_(m[2]), r1: m[3] ? +m[3] : 1,
    c2: m[4] ? col_(m[4]) : col_(m[2]),
    r2: m[5] ? +m[5] : (m[4] ? null : (m[3] ? +m[3] : null))   // null = bis zum Ende
  };
}
function col_(letters) {
  var n = 0;
  for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n;
}

function read_(range, unformatted) {
  var a = parse_(range), sh = a.sheet;
  var lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  var r2 = a.r2 == null ? lastRow : Math.min(a.r2, lastRow);
  var c2 = Math.min(a.c2, lastCol);
  if (r2 < a.r1 || c2 < a.c1) return [];
  var rg = sh.getRange(a.r1, a.c1, r2 - a.r1 + 1, c2 - a.c1 + 1);
  var disp = rg.getDisplayValues();
  var vals = unformatted ? rg.getValues() : disp;
  // Wie die REST-API: Datumswerte als Text, leere Zellen/Zeilen am Ende abschneiden
  var out = vals.map(function (row, i) {
    var r = row.map(function (v, j) { return (v instanceof Date) ? disp[i][j] : v; });
    while (r.length && (r[r.length - 1] === "" || r[r.length - 1] === null)) r.pop();
    return r;
  });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}

// RAW wie in der REST-API: Text bleibt Text (kein Umwandeln in Datum/Zahl, keine Formeln)
function raw_(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return v;
  v = String(v);
  return v === "" ? "" : "'" + v;
}

function write_(range, values) {
  if (!values.length) return;
  var a = parse_(range), w = 0;
  values.forEach(function (r) { w = Math.max(w, r.length); });
  if (!w) return;
  var rows = values.map(function (r) { var o = r.map(raw_); while (o.length < w) o.push(""); return o; });
  ensureSize_(a.sheet, a.r1 + rows.length - 1, a.c1 + w - 1);
  a.sheet.getRange(a.r1, a.c1, rows.length, w).setValues(rows);
}

function append_(range, values) {
  if (!values.length) return;
  var a = parse_(range);
  var start = Math.max(a.sheet.getLastRow() + 1, 2);
  var col = String.fromCharCode(64 + a.c1); // Anhaengen erfolgt immer ab Spalte A
  write_("'" + a.sheet.getName().replace(/'/g, "''") + "'!" + col + start, values);
}

function clear_(range) {
  var a = parse_(range), sh = a.sheet;
  var r2 = a.r2 == null ? sh.getMaxRows() : Math.min(a.r2, sh.getMaxRows());
  var c2 = Math.min(a.c2, sh.getMaxColumns());
  if (r2 >= a.r1 && c2 >= a.c1) sh.getRange(a.r1, a.c1, r2 - a.r1 + 1, c2 - a.c1 + 1).clearContent();
}

function ensureSize_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}

function safeEquals_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
