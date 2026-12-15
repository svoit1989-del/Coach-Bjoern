# Phase 0 – Repo-Analyse für Multiuser (V3-MU)

Stand: 15.12.2026 · Basis: `main` @ 48a0ec7

## 1. Dateien

| Datei | Zeilen | Rolle |
|---|---|---|
| `index.html` | 3876 | Haupt-App (Dashboard, Training, Tagescheck, Garmin, Kraft, Athlet, Im/Export, Sheet-Sync) |
| `ernaehrung.html` | 2973 | Ernährungsseite; teilt sich localStorage mit `index.html` (gleicher Origin) |
| `garmin-ocr.js` | 602 | Garmin-Screenshot-OCR, **kein** Storage, keine Hardcodes |
| `off-test.html` | 162 | Testseite OpenFoodFacts, ohne Storage |

Kein Service Worker, kein statisches Manifest: Das Manifest wird zur Laufzeit als Blob erzeugt (`index.html` Z. 11–35).

## 2. Sync – wichtigster Befund

Der Sync läuft **nicht** über eine Apps-Script-Web-App, sondern direkt über die **Google Sheets API v4 mit OAuth**
(Google Identity Services, Scope `spreadsheets`):

- `index.html` Z. 2080–2260: `getSheetsConfig`, `initGisTokenClient`, `withSheetsToken`, `sheetsApi`
- `ernaehrung.html` Z. 2670–2720: eigene Kopie derselben Logik (`sheetsCfg`, `initGis`, `withToken`)
- Client-ID und Sheet-ID gibt man **in der App** ein (`coach_bjoern_sheets`), das Access-Token wird lokal zwischengespeichert (`coach_bjoern_sheets_token`, ca. 1 h gültig).

Folge: Zugriff hat nur, wer sich mit einem Google-Konto anmeldet, das für das Sheet freigegeben ist. Das trennt
die Daten schon heute **stärker** als ein Endpunkt mit geteiltem Token.

## 3. Secrets im öffentlichen Repo

| Was | Ergebnis |
|---|---|
| Sheet-ID | nicht im Code (nur Platzhalter `docs.google.com/spreadsheets/d/...`) |
| OAuth-Client-ID | nicht im Code (Platzhalter) – ist ohnehin kein Geheimnis |
| Apps-Script-URL | existiert nicht |
| Trello o. ä. | nicht gefunden |
| Claude-API-Key (`ernaehrung.html`) | nicht im Code; nur lokal unter `coach_bjoern_food_ai` |

→ Nach heutigem Stand muss nichts rotiert werden. (Geprüft ist nur der aktuelle Stand, die Git-Historie nicht.)

## 4. localStorage-Keys

Direkte `localStorage`-Zugriffe: rund 60 Stellen in `index.html`, 6 in `ernaehrung.html` (dort zentral über `load/save`).
Mehrere Stellen iterieren über `localStorage.key(i)` und filtern nach Präfix (Z. 1579, 1779, 2392, 3296, 3500, `ernaehrung.html` 1987).

### Feste Keys

| Key | Benutzt in | Inhalt |
|---|---|---|
| `coach_bjoern_v21` (`STORAGE_KEY`) | index, ernaehrung | Formular-Snapshot (u. a. Gewicht, maxHR, Paces) |
| `coach_bjoern_custom_plan` | index, ernaehrung | importierter Plan |
| `coach_bjoern_plan_start` | index, ernaehrung | `{kw, year}` → `PLAN_START_KW/YEAR` |
| `coach_bjoern_plan_id` / `_plan_sig` | index | zuletzt geladener Plan aus Tab „Plaene“ |
| `coach_bjoern_coach_notes` | index | Coach-Notizen aus Tab „Coach“ |
| `coach_bjoern_tc_cols` | index | dynamische Tagescheck-Abfragen |
| `coach_bjoern_cap_range` | index | UI-Einstellung |
| `coach_bjoern_whatif_weight` | index, ernaehrung | Gewichtsprognose |
| `coach_bjoern_sheets` | index, ernaehrung | `{clientId, sheetId, lastSync}` |
| `coach_bjoern_sheets_token` | index, ernaehrung | OAuth-Token (darf **nie** ins Backup) |
| `coach_bjoern_memory` | index | Alt-Key, wird beim Start gelöscht |
| `coach_bjoern_food_*` (log, cache, goals, pending, extras, extras_list, favs, snapshot, libsync, libpending, water, coffee, recipemap, ai) | ernaehrung (log/goals/snapshot auch index) | Ernährung; `food_ai` = API-Key, nicht ins Backup |
| `coach_bjoern_meals` | ernaehrung | Mahlzeiten/Rezepte |

### Datums-Keys

`date_entry_<prefix>_<YYYY-MM-DD>` mit `prefix` ∈ `runDate`, `todayDate`, `garminDate`, `nutritionDate`, `strengthDate`.

### Fremde Keys auf demselben Origin

GitHub Pages: `svoit1989-del.github.io/Coach-Bjoern` und `/FamilyFlow` teilen sich **einen** localStorage.
FamilyFlow nutzt `ff_*`, kollidiert also nicht. Trotzdem darf die Migration nur `coach_bjoern_*` und `date_entry_*` anfassen.

## 5. Athleten-Hardcodes

| Stelle | Inhalt | Ziel im Profil |
|---|---|---|
| index Z. 298, 2960 | „Guten Morgen, Stefan“ | `name` |
| index Z. 582–584 | Avatar „S“, Name, Tagline „Triathlon-Aufbau · Fokus: 10km-Pace & Gewicht“ | `name`, `tagline` |
| index Z. 587 | „Weg nach Oberhof“ | `goals[0]` |
| index Z. 670–675 | Schwimmen-Platzhalter „Triathlon-Vorbereitung“ | `disciplines` |
| index Z. 726–727, 3772–3773 | 10-km-Pace aktuell 4:55 / Ziel 4:35 | `pace10kNow` / `pace10kGoal` |
| index Z. 1022, 1078 | ICS `PRODID …//Stefan//DE`, UID `@stefan` | `profileId` |
| index Z. 3283 | `RACE_DATE = 2027-05-22` Rennsteiglauf HM | `goals[]` |
| index Z. 3344, 3473 | Rennsteig-Texte in Grafik/Prognose | `goals[0].name` |
| index Z. 553 | „Dr.-Feil-Protokoll“ | `nutritionMode` |
| index Z. 2088, 2671, 2698, 2881 | Wade links/rechts als Default-Abfrage, Tagesspruch „Wade“ | Fallback nur ohne Coach-Tab; neutral formulieren |
| index Z. 328 | Kachel „Wade“ | Beschwerde-Ampel (Name aus erster Skala-Abfrage) |
| index Z. 818–871 | Beispielplan / Übungsliste | bleibt als neutraler Demo-Plan |
| ernaehrung Z. 2601 | Zielgewicht-Fallback 69 kg | Profil/`food_goals`, ohne Fallback |
| ernaehrung Z. 2440 | Hinweis „Dr.-Feil-Strategie“ | nur bei `nutritionMode = drfeil` |

Wetterort Thurnau steht **nicht** im Code: Das Wetter kommt als Text im Plan-JSON (`d.weather`) vom Coach.

## 6. Folgen für das Konzept

> **Entscheidung (15.12.2026):** Der Sync wird auf eine Apps-Script-Web-App mit Token umgebaut (Konzept 5.5).
> OAuth bleibt als Übergang erhalten, bis Stefans Script bereitsteht. Umsetzung: `cb-core.js` (Sync-Schicht),
> `apps-script/Code.gs`, Anleitung in `docs/einrichtung-sheet.md`.

Ursprüngliche Einschätzung:

1. **Phase 4 (Apps Script + Token) entfällt bzw. wird ersetzt**, falls OAuth bleibt: Jede Person meldet sich mit dem eigenen Google-Konto an und sieht nur Sheets, die für sie freigegeben sind. Die Client-ID kann für beide gleich sein. Im Testmodus des Cloud-Projekts muss ihr Konto als Testnutzer eingetragen werden.
2. Profil-Felder `syncUrl/syncToken` → werden zu `sheetId` (+ gemeinsame `clientId`).
3. Kein Service Worker → Phase 7 „SW-Version hochzählen“ entfällt; stattdessen `APP_VERSION` für Backup/Migration.
4. Sheet-Logik existiert doppelt (index + ernaehrung) → beide brauchen denselben `store`-Helper. Am besten als gemeinsame Datei `store.js`.
