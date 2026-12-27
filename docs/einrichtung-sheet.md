# Coach Bjoern – Sheet und Sync einrichten (V3-MU)

Jede Person hat **ihr eigenes Google Sheet** mit **eigenem Sync-Script und eigenem Token**.
Die App (gleiche URL für alle) spricht nur mit dem Script, das in ihrem Profil steht.

```
Handy  ──(Token + Profil-ID)──▶  Apps-Script-Web-App  ──▶  eigenes Sheet
```

- Ohne passenden Token lehnt das Script jede Anfrage ab.
- Das Script läuft als Besitzer:in des Sheets und ist an genau dieses Sheet gebunden.
- Beim ersten erfolgreichen Sync merkt es sich die Profil-ID. Ein anderes Profil wird danach abgewiesen, auch mit gültigem Token.

## 1. Vorlage einmalig erstellen (Stefan)

1. Neues Google Sheet „Coach Björn – Vorlage“ anlegen.
2. **Erweiterungen → Apps Script**, den Inhalt von `apps-script/Code.gs` einfügen und speichern.
3. Sheet neu laden. Im Menü **Coach Bjoern → Einrichten** legt das Script alle Tabs an:
   Training, Tagescheck, Garmin, Ernaehrung, Kraft, Plaene, Coach, **Profil**, **Historie**.
4. **Coach Bjoern → Vorlage leeren**: Damit werden Token und Profil-ID vergessen, sodass jede Kopie einen eigenen Token bekommt.

Alternativ kann Stefans bisheriges Sheet als Vorlage dienen: Datei → Kopie erstellen, Script einfügen, „Vorlage leeren“.

## 2. Sheet für eine Person anlegen

Am besten mit **ihrem eigenen Google-Konto**:

1. Vorlage öffnen → **Datei → Kopie erstellen**. Das Script wird mitkopiert.
2. In der Kopie: **Coach Bjoern → Einrichten**. Der angezeigte Token ist ihr Token.
3. **Bereitstellen → Neue Bereitstellung → Typ: Web-App**
   - Ausführen als: **Ich**
   - Zugriff: **Jeder**. Das ist nötig, damit die App ohne Google-Login zugreifen kann. Geschützt wird der Zugang durch den Token.
   - Google fragt einmal nach der Berechtigung für das Sheet → erlauben.
4. Die **Web-App-URL** (`https://script.google.com/macros/s/…/exec`) kopieren.

## 3. App auf ihrem Handy einrichten

Variante A – direkt auf ihrem Handy:
App-URL öffnen → Assistent → „Neu einrichten“ → Schritt „Dein Google Sheet“: URL und Token eintragen → „Verbindung testen“.

Variante B – per QR (Stefan bereitet vor):
1. Auf Stefans Handy: Profil → Entwicklermodus → „+ Neues Testprofil“, Name, Farbe und Sheet-URL/Token eintragen.
2. Profil → „Profil-QR“, dabei „Sync-Token mitgeben“ ankreuzen.
3. Sie scannt den QR mit der Kamera, die App öffnet sich mit den Einstellungen, danach füllt sie den Fragebogen aus.
4. Auf Stefans Handy das Testprofil wieder verlassen (Profil → Entwicklermodus → eigenes Profil wählen).

Nach dem Fragebogen: **Im/Export → Verbinden & synchronisieren** schreibt alles ins Sheet (Tabs Profil und Historie, `status = neu`).

## 4. Freigabe für den Coach

Damit Coach Björn in Stefans Claude-Account ihr Sheet lesen und den Plan schreiben kann:
ihr Sheet → **Teilen** → Stefans Google-Konto als **Bearbeiter**.

Hinweis: Damit kann Stefan ihr Sheet technisch öffnen, inklusive der Gesundheitsangaben aus dem Fragebogen. Das vorher mit ihr klären (siehe Konzept, Abschnitt 3).

## 5. Umstellung von Stefans bestehendem Setup

Nach dem Update läuft Stefans App mit der bisherigen **Google-Anmeldung (OAuth)** weiter. Die Migration übernimmt Client-ID und Sheet-ID ins Profil.
Wechsel auf das Script, wenn es passt:

1. In Stefans Sheet `Code.gs` einfügen → Einrichten → als Web-App bereitstellen (wie oben).
2. App → Profil → Google Sheet → Verbindung „Apps Script“, URL und Token eintragen → speichern.
3. Im/Export → Verbinden & synchronisieren.

## 6. Pflege

| Situation | Was tun |
|---|---|
| Token weitergegeben/verloren | Coach Bjoern → **Neuen Token erzeugen**, in der App neu eintragen |
| Neues Handy mit Backup oder QR | Profil-ID wird übernommen, Sync läuft sofort |
| Neues Handy ohne Backup/QR | Coach Bjoern → **Profil-Bindung lösen**, dann in der App einrichten |
| Script-Code geändert | Bereitstellen → Bereitstellungen verwalten → Bearbeiten → **Neue Version**. Die URL bleibt gleich. |

## 7. Vertrag zwischen App und Coach (Prompt V8)

Der Prompt steht in `docs/prompt-v8.md`. Der Wert `-` im Tab Profil bedeutet: Angabe gelöscht.

| Tab | Wer schreibt | Inhalt |
|---|---|---|
| Profil | App (Fragebogen, Profil-Einstellungen) **und** Coach (`status`) | `Bereich \| Schluessel \| Wert \| Stand`; Änderungen werden mit Datum angehängt, der aktuelle Wert ist die **letzte Zeile je Schlüssel** |
| Historie | App | Wettkämpfe/Bestzeiten |
| Plaene, Coach | Coach | wie bisher (V7) |

- `status`: `neu` (Fragebogen fertig) → Coach führt das Erstgespräch → Coach hängt `Status | status | bestaetigt | <Datum>` an.
  „Ziele aktualisieren“ in der App setzt `review`.
- Die App übernimmt einen vom Coach gesetzten Status beim nächsten „Plan & Coach-Notizen laden“ oder Sync.
- Wichtige Schlüssel: `name`, `disziplinen`, `garmin`, `ernaehrung`, `wettkampf_N`, `pace_10k_*`, `zielgewicht`,
  Fragebogen A–F (`geburtsjahr`, `sportarten`, `einheiten_woche`, `stunden_woche`, `beschwerden`, `verletzungen`,
  `aerztliche_freigabe`, `hauptziel_art`, `hauptziel`, `wettkampf_name`, `wettkampf_datum`, `verfuegbarkeit` (z. B. `Di-abends`),
  `max_dauer_min`, `equipment`, `feedback_laenge`, `feedback_ton`, `email`, …).
