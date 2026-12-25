/* ============================================================
   Coach Bjoern – gemeinsame Oberflaeche fuer Multiuser
   Dialoge, Migrations-Hinweis. Wird nach cb-core.js geladen.
   ============================================================ */
(function () {
  "use strict";
  var CB = window.CB;
  var UI = CB.ui = CB.ui || {};

  var css = [
    ".cb-ov{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:16px 10px;}",
    ".cb-dlg{background:#1b1d20;color:#f5f6f7;border-radius:16px;max-width:560px;width:100%;padding:18px 16px;box-shadow:0 10px 40px rgba(0,0,0,.5);font-family:inherit;border-top:4px solid var(--profile-accent,#4caf50);}",
    ".cb-dlg h2{margin:0 0 8px;font-size:1.15rem;} .cb-dlg h3{margin:16px 0 6px;font-size:.95rem;color:var(--profile-accent,#4caf50);}",
    ".cb-dlg p,.cb-dlg .cb-hint{font-size:.85rem;color:#b9bec4;margin:4px 0 8px;line-height:1.4;}",
    ".cb-dlg label{display:block;font-size:.8rem;color:#b9bec4;margin:10px 0 3px;}",
    ".cb-dlg input:not([type=checkbox]):not([type=radio]):not([type=color]),.cb-dlg select,.cb-dlg textarea{width:100%;box-sizing:border-box;background:#26292d;color:#f5f6f7;border:1px solid #3a3e44;border-radius:8px;padding:9px;font-size:.95rem;font-family:inherit;}",
    ".cb-dlg .cb-row{display:flex;gap:8px;flex-wrap:wrap;} .cb-dlg .cb-row>*{flex:1 1 120px;}",
    ".cb-dlg label.cb-chk{text-transform:none;letter-spacing:0;}",
    ".cb-dlg .cb-chk{display:inline-flex;align-items:center;gap:6px;margin:4px 10px 4px 0;font-size:.9rem;color:#f5f6f7;}",
    ".cb-dlg .cb-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;} .cb-dlg .cb-btns button{flex:1 1 140px;}",
    ".cb-btn{border:0;border-radius:10px;padding:11px 14px;font-weight:700;font-size:.95rem;cursor:pointer;background:var(--profile-accent,#4caf50);color:#0b1a0b;}",
    ".cb-btn.sec{background:#2f3338;color:#f5f6f7;} .cb-btn.warn{background:#e53935;color:#fff;}",
    ".cb-steps{display:flex;gap:4px;margin:0 0 10px;} .cb-steps span{flex:1;height:4px;border-radius:2px;background:#3a3e44;} .cb-steps span.on{background:var(--profile-accent,#4caf50);}",
    ".cb-req:after{content:' *';color:#ff7043;}",
    ".cb-err{color:#ff7043;font-size:.82rem;margin-top:6px;min-height:1em;}",
    ".cb-tbl{width:100%;border-collapse:collapse;font-size:.8rem;} .cb-tbl td{padding:2px;} .cb-tbl input{padding:6px !important;font-size:.82rem !important;}",
    ".cb-grid{display:grid;grid-template-columns:auto repeat(3,1fr);gap:4px;font-size:.78rem;align-items:center;} .cb-grid div{text-align:center;color:#b9bec4;}",
    ".cb-old{font-size:.78rem;color:#8f959c;margin-top:3px;} .cb-old b{color:#cfd3d8;font-weight:600;} .cb-old.cleared b{text-decoration:line-through;color:#ff7043;}",
    ".cb-clr{background:none;border:0;color:#ff7043;font-size:.78rem;cursor:pointer;padding:0 4px;}",
    ".cb-sec{border-top:1px solid #2f3338;padding:6px 0;} .cb-sec summary{cursor:pointer;font-weight:700;color:var(--profile-accent,#4caf50);padding:6px 0;font-size:.95rem;}",
    ".cb-badge{display:inline-flex;align-items:center;gap:6px;background:var(--profile-accent,#4caf50);color:#0b1a0b;border-radius:999px;padding:2px 10px;font-weight:800;font-size:.75rem;}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  UI.open = function (html, opts) {
    opts = opts || {};
    var ov = document.createElement("div");
    ov.className = "cb-ov";
    ov.innerHTML = '<div class="cb-dlg" role="dialog" aria-modal="true">' + html + '</div>';
    if (opts.dismiss) ov.addEventListener("click", function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    return ov;
  };
  UI.close = function (el) { var ov = el && el.closest ? el.closest(".cb-ov") : null; if (ov) ov.remove(); };
  UI.toast = function (msg) {
    if (typeof window.showToast === "function") return window.showToast(msg);
    var t = document.getElementById("toast");
    if (t) { t.textContent = msg; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 2500); }
    else alert(msg);
  };

  // ---------- Migrations-Hinweis (Phase 1) ----------
  UI.maybeShowMigration = function () {
    if (CB.migrationError) {
      UI.open('<h2>Umstellung nicht moeglich</h2><p>' + CB.esc(CB.migrationError) + '</p>' +
        '<div class="cb-btns"><button class="cb-btn" data-x="close">OK</button></div>')
        .querySelector("[data-x=close]").onclick = function () { UI.close(this); };
      return;
    }
    var m = CB.migrationInfo();
    if (!m || m.backupOffered) return;
    var p = CB.profile();
    var ov = UI.open(
      '<h2>Coach Bjoern ist jetzt mehrbenutzerfaehig</h2>' +
      '<p>Deine bisherigen Daten (' + m.keys + ' Eintraege) liegen jetzt im Profil <b>' + CB.esc(p.name) +
      '</b>. Es ist nichts verloren gegangen, die App funktioniert wie gewohnt.</p>' +
      '<p>Lade zur Sicherheit jetzt ein Backup herunter. Zugangsdaten (Anmelde-Token, KI-Schluessel) sind darin nicht enthalten.</p>' +
      '<div class="cb-btns"><button class="cb-btn" data-x="dl">Backup herunterladen</button>' +
      '<button class="cb-btn sec" data-x="later">Spaeter</button></div>');
    ov.querySelector("[data-x=dl]").onclick = function () {
      CB.downloadBackup(false); CB.markBackupOffered(); UI.close(this); UI.toast("Backup gespeichert");
    };
    ov.querySelector("[data-x=later]").onclick = function () { CB.markBackupOffered(); UI.close(this); };
  };
})();
