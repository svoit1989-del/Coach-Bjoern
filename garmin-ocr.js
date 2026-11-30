/* ============================================================
 * GARMIN-SCREENSHOT-IMPORT (OCR im Browser)
 * ------------------------------------------------------------
 * Liest Screenshots aus der Garmin Connect App per Tesseract.js
 * (laeuft komplett lokal im Browser, keine Daten verlassen das Geraet
 * ausser dem einmaligen Laden von Tesseract + Sprachdaten vom CDN)
 * und traegt die erkannten Werte in die Formulare der Coach-Bjoern-App ein:
 *   - Training (Laufen + Radfahren)
 *   - Garmin-Tageswerte (Schlaf, Body Battery, Ruhepuls, HFV, ...)
 * Die Werte werden nur vorausgefuellt – gespeichert wird erst,
 * wenn man wie gewohnt auf "Einheit speichern" / "Garmin-Daten speichern" tippt.
 * ============================================================ */
(function (root) {
  "use strict";

  // Optional ueberschreibbar via window.GARMIN_OCR_CONFIG = { tesseractUrl, workerPath, corePath, langPath }
  // (z.B. um Tesseract selbst zu hosten). Standard: jsDelivr-CDN.
  var CFG = (root && root.GARMIN_OCR_CONFIG) || {};
  var TESSERACT_URL = CFG.tesseractUrl || "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

  // ------------------------------------------------------------
  // Hilfsfunktionen
  // ------------------------------------------------------------
  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[’'`´]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  // Typische OCR-Verwechsler innerhalb von Zahlen korrigieren (O->0, l/I->1, S->5 ...)
  function fixDigits(s) {
    return String(s || "").replace(/(\d|^|\s)([OoDQ])(?=[\d:.,])/g, "$10")
      .replace(/(\d[:.,]?)([OoDQ])/g, "$10")
      .replace(/(\d[:.,]?)([lI|])/g, "$11")
      .replace(/([lI|])(?=[:.,]?\d)/g, "1");
  }
  function num(s) {
    if (s == null) return NaN;
    s = String(s).trim();
    // Tausenderpunkt (6.200) vs. Dezimalkomma (10,02)
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    return parseFloat(s.replace(",", "."));
  }
  function pad2(n) { n = String(n); return n.length < 2 ? "0" + n : n; }
  function inRange(v, min, max) { return !isNaN(v) && v >= min && v <= max; }

  // ------------------------------------------------------------
  // Werte-Extraktoren: bekommen einen Textschnipsel, liefern Wert oder null
  // ------------------------------------------------------------
  var X = {
    distance: function (t) {
      var m = t.match(/(\d{1,3}[.,]\d{1,2})\s*(?:km)?(?!\s*\/|\d|:)/i);
      if (!m) return null;
      var v = num(m[1]); return inRange(v, 0.1, 400) ? String(Math.round(v * 100) / 100) : null;
    },
    duration: function (t) {
      var m = t.match(/(?:^|[^\d:])(\d{1,2}):(\d{2}):(\d{2})(?![\d:])/);
      if (m) return pad2(m[1]) + ":" + m[2] + ":" + m[3];
      m = t.match(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?![\d:])(?!\s*(?:\/|min\s*\/))/);
      if (m && +m[2] < 60) return "00:" + pad2(m[1]) + ":" + m[2];
      m = t.match(/(\d{1,2})\s*(?:h|std)\.?\s*(\d{1,2})\s*(?:min|m)\b/i);
      if (m) return pad2(m[1]) + ":" + pad2(m[2]) + ":00";
      return null;
    },
    pace: function (t) {
      var m = t.match(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?![\d:])/);
      if (!m || +m[2] >= 60 || +m[1] < 2 || +m[1] > 15) return null;
      return m[1] + ":" + m[2];
    },
    intRange: function (min, max) {
      return function (t) {
        var re = /(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,]\d+)?/g, m;
        while ((m = re.exec(t))) {
          // Uhrzeiten / Paces nicht als Zahl lesen
          var after = t.charAt(m.index + m[0].length), before = t.charAt(m.index - 1);
          if (after === ":" || before === ":") continue;
          var v = Math.round(num(m[0]));
          if (inRange(v, min, max)) return String(v);
        }
        return null;
      };
    },
    decRange: function (min, max) {
      return function (t) {
        var re = /\d+(?:[.,]\d+)?/g, m;
        while ((m = re.exec(t))) {
          if (t.charAt(m.index + m[0].length) === ":" || t.charAt(m.index - 1) === ":") continue;
          var v = num(m[0]);
          if (inRange(v, min, max)) return String(Math.round(v * 10) / 10);
        }
        return null;
      };
    },
    sleep: function (t) {
      var m = t.match(/(\d{1,2})\s*(?:h|std)\.?\s*(\d{1,2})\s*(?:min|m)\b/i);
      if (m && +m[2] < 60) return pad2(m[1]) + ":" + pad2(m[2]);
      m = t.match(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?![\d:])/);
      if (m && +m[1] <= 14 && +m[2] < 60) return pad2(m[1]) + ":" + m[2];
      m = t.match(/(\d{1,2})\s*(?:h|std)\b/i);
      if (m) return pad2(m[1]) + ":00";
      return null;
    },
    hrvStatus: function (t) {
      var n = norm(t);
      if (/unausgeglichen|unbalanced/.test(n)) return "unausgeglichen";
      if (/ausgeglichen|balanced/.test(n)) return "ausgeglichen";
      if (/niedrig|\blow\b/.test(n)) return "niedrig";
      if (/schlecht|\bpoor\b/.test(n)) return "schlecht";
      return null;
    },
    trainingStatus: function (t) {
      var n = norm(t);
      if (/unproduktiv|unproductive/.test(n)) return "unproduktiv";
      if (/spitzenform|\bpeaking\b/.test(n)) return "spitzenform";
      if (/produktiv|productive/.test(n)) return "produktiv";
      if (/erhaltend|maintaining/.test(n)) return "erhaltend";
      if (/detraining/.test(n)) return "detraining";
      if (/\berholung\b|\brecovery\b/.test(n)) return "erholung";
      return null;
    }
  };

  // ------------------------------------------------------------
  // Feld-Definitionen
  // label:   Regex auf normalisiertem Text (Umlaute -> ae/oe/ue)
  // exclude: Labels, die NICHT gemeint sind (z.B. Max. statt Ø)
  // ------------------------------------------------------------
  var NOT_MAX = /\bmax|hoechst|min\.|minimal|\bbeste/;
  var TRAINING_FIELDS = [
    { id: "runKm", name: "Kilometer", label: /\bdistanz\b|\bdistance\b|\bstrecke\b/, x: X.distance },
    { id: "runTime", name: "Zeit", label: /^(?:ges(?:amt)?\.?\s*)?zeit$|\bgesamtzeit\b|\bbewegungszeit\b|\bdauer\b|^time$|^zeit\b/, exclude: /runde|bodenkontakt|kontakt|verstrich|erholung|schnellste|bestzeit/, x: X.duration },
    { id: "runPace", name: "Pace", label: /pace|tempo/, exclude: /max|beste|runde|bewegung|gap|steigung|schnellste/, x: X.pace, disc: "run" },
    { id: "runHF", name: "Herzfrequenz Ø", label: /herzfrequenz|\bhf\b|heart rate|puls/, exclude: /max|ruhe|zone|schwelle/, x: X.intRange(50, 220) },
    { id: "runCadence", name: "Kadenz", label: /laufkadenz|\bkadenz\b|cadence|schrittfrequenz/, exclude: NOT_MAX, x: X.intRange(100, 240), disc: "run" },
    { id: "runBKT", name: "Bodenkontaktzeit", label: /bodenkontakt|ground contact|\bbkz\b/, exclude: /balance|ausgleich|\bmax/, x: X.intRange(150, 450), disc: "run" },
    { id: "runVertical", name: "Vertikale Bewegung", label: /vertikale bewegung|vertical osc|vertikale osz/, exclude: /verhaeltnis|ratio/, x: X.decRange(2, 20), disc: "run" },
    { id: "runElevation", name: "Hoehenmeter (Lauf)", label: /anstieg|aufstieg|hoehengewinn|elev(ation)? gain|\btotal ascent\b|hoehenmeter/, exclude: /max|min|abstieg/, x: X.intRange(0, 9000), disc: "run" },
    { id: "bikeSpeed", name: "Geschwindigkeit Ø", label: /geschwindigkeit|\bspeed\b/, exclude: NOT_MAX, x: X.decRange(5, 80), disc: "bike" },
    { id: "bikeCadence", name: "Trittfrequenz", label: /trittfrequenz|bike cadence|kurbel/, exclude: NOT_MAX, x: X.intRange(30, 160), disc: "bike" },
    { id: "bikeElevation", name: "Hoehenmeter (Rad)", label: /anstieg|aufstieg|hoehengewinn|elev(ation)? gain|\btotal ascent\b|hoehenmeter/, exclude: /max|min|abstieg/, x: X.intRange(0, 9000), disc: "bike" },
    { id: "bikePower", name: "Leistung Ø", label: /leistung|\bpower\b|watt/, exclude: /max|normal|\bnp\b|schwelle|ftp|gewicht|w\/kg|20 min/, x: X.intRange(30, 900), disc: "bike" },
    { id: "runKcal", name: "Kalorien", label: /kalorien|calories|\bkcal\b|verbrauch/, exclude: /ruhe|resting|netto|aufnahme/, x: X.intRange(10, 9999) },
    { id: "runTeAerob", name: "Trainingseffekt aerob", label: /\baerob/, exclude: /anaerob/, x: X.decRange(0, 5) },
    { id: "runTeAnaerob", name: "Trainingseffekt anaerob", label: /anaerob/, x: X.decRange(0, 5) }
  ];

  var DAILY_FIELDS = [
    { id: "garminSleep", name: "Schlaf", label: /^schlaf$|schlafdauer|schlafzeit|^sleep$|sleep duration|geschlafen/, exclude: /score|wertung|beduerfnis|qualitaet|phase|tief|leicht|rem|wach/, x: X.sleep },
    { id: "garminSleepScore", name: "Schlafscore", label: /schlafscore|schlafwertung|sleep score|schlaf-score/, x: X.intRange(0, 100) },
    { id: "bodyBattery", name: "Body Battery", label: /body ?battery/, exclude: /aufgeladen|verbraucht|charged|drained|niedrigst|lowest/, x: X.intRange(0, 100) },
    { id: "garminRHR", name: "Ruhepuls", label: /ruhe-? ?herzfrequenz|ruhepuls|ruhe-hf|resting heart|\brhr\b/, exclude: /7[- ]?tage|7-day/, x: X.intRange(30, 110) },
    { id: "garminHRV", name: "HFV-Status", label: /hfv|hrv/, x: X.hrvStatus, type: "select" },
    { id: "garminTrainingStatus", name: "Trainingsstatus", label: /trainingsstatus|training status/, x: X.trainingStatus, type: "select" },
    { id: "garminLtHr", name: "Laktatschwelle HF", label: /laktatschwelle|lactate threshold/, x: X.intRange(100, 210) },
    { id: "garminLtPace", name: "Laktatschwelle Pace", label: /laktatschwelle|lactate threshold/, x: X.pace },
    { id: "garminEndurance", name: "Ausdauerwert", label: /ausdauerwert|endurance score/, x: X.intRange(1000, 20000) },
    { id: "garminHill", name: "Bergwert", label: /bergwert|hill score/, x: X.intRange(1, 150) }
  ];

  // ------------------------------------------------------------
  // OCR-Ergebnis -> "Segmente" (zusammenhaengende Textbloecke mit Position)
  // ------------------------------------------------------------
  function segmentsFromOcr(data) {
    var words = [];
    if (data && data.words && data.words.length) words = data.words;
    else if (data && data.blocks) {
      data.blocks.forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { (l.words || []).forEach(function (w) { words.push(w); }); }); }); });
    }
    if (!words.length) return segmentsFromText(data && data.text || "");

    // Woerter nach Zeile gruppieren, innerhalb der Zeile bei grossen Luecken trennen
    words = words.filter(function (w) { return w.text && w.text.trim() && w.bbox; })
      .map(function (w) { return { text: w.text.trim(), x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }; })
      .sort(function (a, b) { return (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0; });
    var rows = [];
    words.forEach(function (w) {
      var cy = (w.y0 + w.y1) / 2, h = w.y1 - w.y0, row = null;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i], rcy = (r.y0 + r.y1) / 2, rh = r.y1 - r.y0;
        if (Math.abs(cy - rcy) < Math.max(h, rh) * 0.55) { row = r; break; }
      }
      if (!row) { row = { y0: w.y0, y1: w.y1, words: [] }; rows.push(row); }
      row.words.push(w); row.y0 = Math.min(row.y0, w.y0); row.y1 = Math.max(row.y1, w.y1);
    });
    var segs = [];
    rows.forEach(function (r) {
      r.words.sort(function (a, b) { return a.x0 - b.x0; });
      var cur = null;
      r.words.forEach(function (w) {
        var h = Math.max(8, w.y1 - w.y0);
        if (cur && w.x0 - cur.x1 < h * 1.6) {
          cur.text += " " + w.text; cur.x1 = Math.max(cur.x1, w.x1); cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1);
        } else {
          cur = { text: w.text, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 }; segs.push(cur);
        }
      });
    });
    return segs;
  }
  // Fallback ohne Positionsdaten: jede Zeile ein Segment, untereinander
  function segmentsFromText(text) {
    return String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean)
      .map(function (l, i) { return { text: l, x0: 0, x1: 1000, y0: i * 30, y1: i * 30 + 20 }; });
  }

  // Nachbar-Segmente eines Label-Segments, sortiert nach Naehe:
  // gleiche Zeile rechts, dann direkt darueber/darunter (gleiche Spalte)
  function neighbours(seg, segs, pref) {
    var below = pref === "above" ? 0.4 : 0.2, above = pref === "above" ? 0.2 : 0.4;
    var h = Math.max(8, seg.y1 - seg.y0), cy = (seg.y0 + seg.y1) / 2, out = [];
    segs.forEach(function (s) {
      if (s === seg) return;
      var scy = (s.y0 + s.y1) / 2, sh = Math.max(8, s.y1 - s.y0);
      var sameRow = Math.abs(scy - cy) < Math.max(h, sh) * 0.6;
      var overlap = Math.min(s.x1, seg.x1) - Math.max(s.x0, seg.x0);
      var colOverlap = overlap > -h * 0.5 || Math.abs((s.x0 + s.x1) / 2 - (seg.x0 + seg.x1) / 2) < h * 3;
      var dist;
      if (sameRow && s.x0 >= seg.x1 - 2) dist = Math.min(0.15, (s.x0 - seg.x1) / h * 0.01); // rechts daneben (Zeilen-Layout: Label ... Wert)
      else if (!sameRow && colOverlap && scy > cy) dist = (s.y0 - seg.y1) / h + below;  // darunter
      else if (!sameRow && colOverlap && scy < cy) dist = (seg.y0 - s.y1) / h + above;  // darueber (grosse Zahl ueber Label)
      else return;
      if (dist < 4.5) out.push({ seg: s, dist: dist });
    });
    out.sort(function (a, b) { return a.dist - b.dist; });
    return out.map(function (o) { return o.seg; });
  }

  // Layout-Erkennung: steht der Wert eher UEBER dem Label (Kachel-Ansicht)
  // oder DARUNTER? Abstimmung ueber alle eindeutig erkannten Labels.
  function detectLayout(fields, segs) {
    var up = 0, down = 0;
    segs.forEach(function (s, i) {
      var n = norm(s.text);
      fields.forEach(function (f) {
        var m = n.match(f.label);
        if (!m || (f.exclude && f.exclude.test(n)) || /\d/.test(n)) return;
        var nb = neighbours(s, segs, null), a = null, b = null, cy = (s.y0 + s.y1) / 2;
        nb.forEach(function (o) { var oc = (o.y0 + o.y1) / 2; if (Math.abs(oc - cy) < (s.y1 - s.y0)) return; if (oc < cy && !a) a = o; if (oc > cy && !b) b = o; });
        var va = a && f.x(fixDigits(a.text)) != null, vb = b && f.x(fixDigits(b.text)) != null;
        if (va && !vb) up++; else if (vb && !va) down++;
      });
    });
    return up > down ? "above" : "below";
  }

  function findField(field, segs, pref) {
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i], n = norm(s.text);
      var m = n.match(field.label);
      if (!m) continue;
      if (field.exclude && field.exclude.test(n)) continue;
      // 1) Wert im selben Segment hinter dem Label
      var rest = fixDigits(s.text.slice(Math.min(s.text.length, m.index + m[0].length)));
      var v = field.x(rest);
      if (v != null) return v;
      // 2) Nachbarn (rechts / darunter / darueber)
      var nb = neighbours(s, segs, pref);
      for (var j = 0; j < nb.length; j++) {
        var nt = norm(nb[j].text);
        // Nachbar, der selbst ein anderes Label ist, ueberspringen (ausser er enthaelt Zahlen)
        if (!/\d/.test(nt) && field.type !== "select") continue;
        v = field.x(fixDigits(nb[j].text));
        if (v != null) return v;
      }
    }
    return null;
  }

  // Einheiten-basierter Fallback, wenn Label nicht erkannt wurde
  function unitFallback(text, res) {
    var t = fixDigits(text);
    var m;
    if (!res.runPace && (m = t.match(/(\d{1,2}:\d{2})\s*(?:min)?\s*\/\s*km/i))) res.runPace = X.pace(" " + m[1]);
    if (!res.bikeSpeed && (m = t.match(/(\d{1,2}[.,]\d)\s*km\s*\/\s*h/i))) res.bikeSpeed = String(num(m[1]));
    if (!res.runKm && (m = t.match(/(\d{1,3}[.,]\d{1,2})\s*km(?!\s*\/)/i))) res.runKm = String(num(m[1]));
    if (!res.runCadence && (m = t.match(/(\d{3})\s*(?:spm|schr(?:itte)?\.?\s*\/\s*min)/i))) res.runCadence = m[1];
    if (!res.runBKT && (m = t.match(/(\d{3})\s*ms\b/i))) res.runBKT = m[1];
    if (!res.runVertical && (m = t.match(/(\d{1,2}[.,]\d)\s*cm\b/i))) res.runVertical = String(num(m[1]));
    if (!res.bikeCadence && (m = t.match(/(\d{2,3})\s*(?:rpm|u\s*\/\s*min)/i))) res.bikeCadence = m[1];
    if (!res.bikePower && (m = t.match(/(\d{2,4})\s*w\b(?!\s*\/)/i))) res.bikePower = m[1];
    if (!res.runHF && (m = t.match(/(\d{2,3})\s*(?:bpm|s\s*\/\s*min|schl)/i)) && inRange(+m[1], 50, 220)) res.runHF = m[1];
  }

  function detectDiscipline(text, res) {
    var n = norm(text);
    var bikeScore = 0, runScore = 0;
    if (/radfahren|rennrad|radsport|cycling|\bride\b|mountainbike|gravel|indoor-?rad/.test(n)) bikeScore += 3;
    if (/\blauf|laufen|\brun\b|running|trail/.test(n)) runScore += 3;
    if (/km\s*\/\s*h/.test(n)) bikeScore++;
    if (/trittfrequenz|leistung|\brpm\b/.test(n)) bikeScore++;
    if (/\/\s*km|laufkadenz|spm|bodenkontakt|vertikale/.test(n)) runScore++;
    if (res.bikeSpeed || res.bikeCadence || res.bikePower) bikeScore++;
    if (res.runPace || res.runBKT || res.runVertical) runScore++;
    return bikeScore > runScore ? "bike" : "run";
  }

  // ------------------------------------------------------------
  // Haupt-Parser (rein, ohne DOM – auch in Node testbar)
  // mode: "training" | "daily"
  // input: Array von OCR-Ergebnissen ({text, words/blocks}) oder Text
  // ------------------------------------------------------------
  function parse(mode, inputs) {
    if (!Array.isArray(inputs)) inputs = [inputs];
    var res = {}, allText = "";
    var fields = mode === "daily" ? DAILY_FIELDS : TRAINING_FIELDS;
    inputs.forEach(function (inp) {
      var data = typeof inp === "string" ? { text: inp } : inp;
      var segs = segmentsFromOcr(data);
      var pref = detectLayout(fields, segs);
      allText += "\n" + (data.text || segs.map(function (s) { return s.text; }).join("\n"));
      fields.forEach(function (f) {
        if (res[f.id] != null) return;
        var v = findField(f, segs, pref);
        if (v != null) res[f.id] = v;
      });
    });

    if (mode === "daily") {
      if (!res.garminTrainingStatus && /trainingsstatus|training status/.test(norm(allText))) {
        var ts = X.trainingStatus(allText); if (ts) res.garminTrainingStatus = ts;
      }
      if (!res.garminHRV && /hfv|hrv/.test(norm(allText))) {
        var hs = X.hrvStatus(allText); if (hs) res.garminHRV = hs;
      }
      return { values: res, discipline: null, text: allText.trim() };
    }

    unitFallback(allText, res);
    var raw = {}; Object.keys(res).forEach(function (k) { raw[k] = res[k]; });
    var disc = detectDiscipline(allText, res);
    // Disziplinfremde Felder entfernen, Hoehenmeter richtig zuordnen
    if (disc === "bike") {
      ["runPace", "runCadence", "runBKT", "runVertical"].forEach(function (k) { delete res[k]; });
      if (res.runElevation && !res.bikeElevation) res.bikeElevation = res.runElevation;
      delete res.runElevation;
    } else {
      ["bikeSpeed", "bikeCadence", "bikePower"].forEach(function (k) { delete res[k]; });
      if (res.bikeElevation && !res.runElevation) res.runElevation = res.bikeElevation;
      delete res.bikeElevation;
    }
    // Fehlende Pace / Geschwindigkeit aus km + Zeit berechnen
    var km = num(res.runKm), sec = durSec(res.runTime);
    if (km > 0 && sec > 0) {
      if (disc === "run" && !res.runPace) { var p = Math.round(sec / km); res.runPace = Math.floor(p / 60) + ":" + pad2(p % 60); }
      if (disc === "bike" && !res.bikeSpeed) res.bikeSpeed = String(Math.round(km / (sec / 3600) * 10) / 10);
    }
    return { values: res, raw: raw, discipline: disc, text: allText.trim() };
  }
  function durSec(t) {
    if (!t) return 0;
    var p = String(t).split(":").map(Number);
    return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
  }

  // ============================================================
  // BROWSER-TEIL: Tesseract laden, Bild vorbereiten, UI
  // ============================================================
  var _tessPromise = null, _worker = null, _pendingReject = null;
  function loadTesseract() {
    if (root.Tesseract) return Promise.resolve(root.Tesseract);
    if (_tessPromise) return _tessPromise;
    _tessPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = TESSERACT_URL; s.async = true;
      s.onload = function () { resolve(root.Tesseract); };
      s.onerror = function () { _tessPromise = null; reject(new Error("Tesseract konnte nicht geladen werden (Internet?)")); };
      document.head.appendChild(s);
    });
    return _tessPromise;
  }
  function getWorker(onProgress) {
    if (_worker) return Promise.resolve(_worker);
    return loadTesseract().then(function (T) {
      var opts = {};
      ["workerPath", "corePath", "langPath"].forEach(function (k) { if (CFG[k]) opts[k] = CFG[k]; });
      if (CFG.langPath) opts.gzip = true;
      return T.createWorker(["deu", "eng"], 1, Object.assign(opts, {
        logger: function (m) { if (onProgress && m && m.status) onProgress(m); },
        // Fehler im Worker (z.B. Sprachdaten nicht ladbar) an die UI weiterreichen statt haengen zu bleiben
        errorHandler: function (e) { _worker = null; if (_pendingReject) _pendingReject(e instanceof Error ? e : new Error(String(e))); }
      }));
    }).then(function (w) { _worker = w; return w; });
  }

  // Bild hochskalieren, Graustufen, Dark-Mode invertieren, Kontrast erhoehen
  function prepareImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var scale = img.width < 1400 ? Math.min(3, 1400 / img.width) : 1;
        var w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        var ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, w, h);
        var id = ctx.getImageData(0, 0, w, h), d = id.data, sum = 0, i;
        for (i = 0; i < d.length; i += 4) { var g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = g; sum += g; }
        var dark = sum / (d.length / 4) < 128;
        for (i = 0; i < d.length; i += 4) {
          var v = d[i]; if (dark) v = 255 - v;
          v = (v - 128) * 1.5 + 128; v = v < 0 ? 0 : v > 255 ? 255 : v;
          d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
        }
        ctx.putImageData(id, 0, 0);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Bild konnte nicht gelesen werden")); };
      img.src = url;
    });
  }

  function recognizeFiles(files, onStatus) {
    var results = [];
    return getWorker(function (m) {
      if (m.status === "loading language traineddata" || m.status === "initializing tesseract") onStatus("Texterkennung wird geladen …");
    }).then(function (worker) {
      var chain = Promise.resolve();
      files.forEach(function (f, idx) {
        chain = chain.then(function () {
          onStatus("Lese Screenshot " + (idx + 1) + " von " + files.length + " …");
          return prepareImage(f).then(function (canvas) { return worker.recognize(canvas); })
            .then(function (r) { results.push(r.data); });
        });
      });
      return chain.then(function () { return results; });
    });
  }

  // ---------------- UI ----------------
  var CSS = "" +
    ".gocr-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin:10px 0 4px;padding:11px;border-radius:10px;border:1px dashed #29b6f6;background:rgba(41,182,246,0.08);color:#29b6f6;font-weight:700;font-size:0.88rem;cursor:pointer;}" +
    ".gocr-panel{margin:8px 0 4px;padding:12px;border-radius:10px;background:var(--surface-2,#1e1e1e);border:1px solid #1a3a5c;font-size:0.85rem;}" +
    ".gocr-status{color:#29b6f6;font-size:0.8rem;}" +
    ".gocr-row{display:grid;grid-template-columns:22px 1fr 1fr;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.06);}" +
    ".gocr-row input[type=text]{margin:0;padding:6px 8px;font-size:0.85rem;}" +
    ".gocr-row input[type=checkbox]{width:18px;height:18px;accent-color:var(--accent,#4caf50);}" +
    ".gocr-row .old{display:block;font-size:0.68rem;color:var(--muted,#888);}" +
    ".gocr-actions{display:flex;gap:8px;margin-top:10px;}" +
    ".gocr-actions button{flex:1;margin:0;}" +
    ".gocr-raw{margin-top:8px;font-size:0.72rem;color:var(--muted,#888);}" +
    ".gocr-raw pre{white-space:pre-wrap;max-height:180px;overflow:auto;background:rgba(0,0,0,0.25);padding:6px;border-radius:6px;}";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function fieldDefs(mode) { return mode === "daily" ? DAILY_FIELDS : TRAINING_FIELDS; }

  function labelForSelect(id, val) {
    var el = document.getElementById(id); if (!el || !el.options) return val;
    for (var i = 0; i < el.options.length; i++) if (el.options[i].value === val) return el.options[i].text;
    return val;
  }

  function renderReview(panel, mode, parsed) {
    var defs = fieldDefs(mode), rows = "";
    var seen = {};
    defs.forEach(function (f) {
      if (seen[f.id]) return; seen[f.id] = 1;
      var v = parsed.values[f.id];
      if (v == null) return;
      var el = document.getElementById(f.id);
      var old = el ? el.value : "";
      var shown = f.type === "select" ? labelForSelect(f.id, v) : v;
      rows += '<div class="gocr-row"><input type="checkbox" data-gocr-on="' + f.id + '" checked>' +
        '<span>' + esc(f.name) + (old ? '<span class="old">bisher: ' + esc(f.type === "select" ? labelForSelect(f.id, old) : old) + '</span>' : '') + '</span>' +
        (f.type === "select"
          ? '<span data-gocr-val="' + f.id + '" data-val="' + esc(v) + '"><b>' + esc(shown) + '</b></span>'
          : '<input type="text" data-gocr-val="' + f.id + '" value="' + esc(v) + '">') +
        '</div>';
    });
    var discLine = mode === "training" && parsed.discipline
      ? '<div style="margin-bottom:6px;">Erkannt als: <b>' + (parsed.discipline === "bike" ? "&#128692; Radfahren" : "&#127939; Laufen") + '</b> ' +
        '<a href="#" data-gocr-switch style="color:#29b6f6;font-size:0.78rem;">wechseln</a></div>'
      : "";
    panel.innerHTML =
      (rows
        ? discLine + '<div style="margin-bottom:4px;color:var(--muted,#888);font-size:0.78rem;">Bitte pr&uuml;fen &ndash; nur angehakte Werte werden eingetragen.</div>' + rows
        : '<div style="color:var(--warning,#ffa726);">Keine Werte erkannt. Tipp: Screenshot der Garmin-&Uuml;bersicht bzw. „Statistik“ verwenden, nicht zoomen.</div>') +
      '<div class="gocr-actions">' +
      (rows ? '<button type="button" class="btn" data-gocr-apply>&Uuml;bernehmen</button>' : '') +
      '<button type="button" class="btn secondary" data-gocr-close>Schlie&szlig;en</button></div>' +
      '<details class="gocr-raw"><summary>Erkannter Text</summary><pre>' + esc(parsed.text) + '</pre></details>';

    var sw = panel.querySelector("[data-gocr-switch]");
    if (sw) sw.onclick = function (e) {
      e.preventDefault();
      var other = parsed.discipline === "bike" ? "run" : "bike";
      // Werte auf die andere Disziplin umschluesseln und neu bewerten
      parsed = reassign(parsed, other);
      renderReview(panel, mode, parsed);
    };
    panel.querySelector("[data-gocr-close]").onclick = function () { panel.remove(); };
    var ap = panel.querySelector("[data-gocr-apply]");
    if (ap) ap.onclick = function () { applyValues(panel, mode, parsed); };
  }

  // Disziplin manuell erzwingen: Hoehenmeter/HF uebertragen, Pace<->Speed umrechnen
  function reassign(parsed, disc) {
    var v = parsed.raw || parsed.values, out = {};
    Object.keys(v).forEach(function (k) { out[k] = v[k]; });
    if (disc === "bike") {
      if (out.runElevation) { out.bikeElevation = out.runElevation; delete out.runElevation; }
      ["runPace", "runCadence", "runBKT", "runVertical"].forEach(function (k) { delete out[k]; });
      var km = num(out.runKm), sec = durSec(out.runTime);
      if (!out.bikeSpeed && km > 0 && sec > 0) out.bikeSpeed = String(Math.round(km / (sec / 3600) * 10) / 10);
    } else {
      if (out.bikeElevation) { out.runElevation = out.bikeElevation; delete out.bikeElevation; }
      ["bikeSpeed", "bikeCadence", "bikePower"].forEach(function (k) { delete out[k]; });
      var km2 = num(out.runKm), sec2 = durSec(out.runTime);
      if (!out.runPace && km2 > 0 && sec2 > 0) { var p = Math.round(sec2 / km2); out.runPace = Math.floor(p / 60) + ":" + pad2(p % 60); }
    }
    return { values: out, raw: parsed.raw, discipline: disc, text: parsed.text };
  }

  function applyValues(panel, mode, parsed) {
    if (mode === "training" && parsed.discipline && typeof root.setTrainingDiscipline === "function") {
      root.setTrainingDiscipline(parsed.discipline);
    }
    var n = 0;
    panel.querySelectorAll("[data-gocr-on]").forEach(function (cb) {
      if (!cb.checked) return;
      var id = cb.getAttribute("data-gocr-on");
      var src = panel.querySelector('[data-gocr-val="' + id + '"]');
      var val = src.tagName === "INPUT" ? src.value.trim() : src.getAttribute("data-val");
      var el = document.getElementById(id);
      if (!el || val === "") return;
      if (el.type === "number") val = String(val).replace(",", ".");
      el.value = val;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      n++;
    });
    panel.remove();
    if (typeof root.showToast === "function") root.showToast(n + " Werte übernommen – bitte prüfen & speichern");
    var target = document.getElementById(mode === "daily" ? "garminSleep" : "runKm");
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleFiles(files, mode, anchor) {
    files = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    var old = anchor.parentNode.querySelector(".gocr-panel"); if (old) old.remove();
    var panel = document.createElement("div"); panel.className = "gocr-panel";
    panel.innerHTML = '<div class="gocr-status">Vorbereiten …</div>';
    anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    var status = function (t) { var s = panel.querySelector(".gocr-status"); if (s) s.textContent = t; };
    new Promise(function (resolve, reject) {
      _pendingReject = reject;
      recognizeFiles(files, status).then(resolve, reject);
    }).then(function (datas) {
      _pendingReject = null;
      renderReview(panel, mode, parse(mode, datas));
    }).catch(function (err) {
      _pendingReject = null;
      panel.innerHTML = '<div style="color:var(--danger,#ef5350);">Fehler: ' + esc(err && err.message || err) + '</div>' +
        '<div class="gocr-actions"><button type="button" class="btn secondary" data-gocr-close>Schlie&szlig;en</button></div>';
      panel.querySelector("[data-gocr-close]").onclick = function () { panel.remove(); };
    });
  }

  function addButton(mode, afterEl, text) {
    if (!afterEl) return;
    var input = document.createElement("input");
    input.type = "file"; input.accept = "image/*"; input.multiple = true; input.style.display = "none";
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "gocr-btn";
    btn.innerHTML = "&#128247; " + text;
    btn.onclick = function () { input.click(); };
    input.onchange = function () { handleFiles(input.files, mode, btn); input.value = ""; };
    afterEl.parentNode.insertBefore(btn, afterEl.nextSibling);
    afterEl.parentNode.insertBefore(input, btn.nextSibling);
    return btn;
  }

  function init() {
    if (document.getElementById("gocr-style")) return;
    var st = document.createElement("style"); st.id = "gocr-style"; st.textContent = CSS; document.head.appendChild(st);

    // Training: Button direkt unter "Training vom"-Datum
    var trainBtn = addButton("training", document.getElementById("runDate"), "Garmin-Screenshot einlesen");
    // Garmin-Tageswerte: Button unter dem Datum der Garmin-Karte
    var dailyBtn = addButton("daily", document.getElementById("garminDate"), "Garmin-Screenshots einlesen");

    // Screenshot aus der Zwischenablage einfuegen (Strg+V / Einfuegen) – je nach aktivem Tab
    document.addEventListener("paste", function (e) {
      var items = (e.clipboardData && e.clipboardData.files) || [];
      if (!items.length) return;
      var active = document.querySelector(".tab-page.active");
      if (!active) return;
      if (active.id === "training" && trainBtn) { e.preventDefault(); handleFiles(items, "training", trainBtn); }
      else if (dailyBtn && active.contains(dailyBtn)) { e.preventDefault(); handleFiles(items, "daily", dailyBtn); }
    });
  }

  var api = { parse: parse, segmentsFromText: segmentsFromText, init: init, _X: X };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GarminOCR = api;
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})(typeof window !== "undefined" ? window : globalThis);
