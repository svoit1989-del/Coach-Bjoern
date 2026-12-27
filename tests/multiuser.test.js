// Abnahmetest Multiuser (Phasen 1-7). Aufruf im Repo-Ordner:  node tests/multiuser.test.js
// Braucht Playwright (require('playwright')) und Chromium. Startet einen eigenen Webserver
// und ersetzt das Apps Script durch tests/gasmock.js (SpreadsheetApp-Simulation).
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const load = require('./gasmock.js');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

function ok(name, cond, info) { assert.ok(cond, name + (info ? ' -> ' + JSON.stringify(info) : '')); console.log('  ok  ' + name); }

(async () => {
  await new Promise(r => server.listen(0, r));
  const BASE = 'http://localhost:' + server.address().port;
  const b = await chromium.launch();
  const errors = [];
  async function device(seed) {
    const ctx = await b.newContext({ acceptDownloads: true }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(BASE + '/tests/gasmock.js'); // gleicher Origin, leere Seite zum Befuellen
    await pg.evaluate(seed || (() => localStorage.clear()));
    return pg;
  }
  try {
    console.log('Phase 1: Migration');
    const S = await device(() => { localStorage.clear();
      localStorage.setItem('coach_bjoern_v21', JSON.stringify({ goal10kPace: '4:35', goalWeight: '69' }));
      localStorage.setItem('coach_bjoern_sheets', JSON.stringify({ clientId: 'cid', sheetId: 'SID' }));
      localStorage.setItem('coach_bjoern_sheets_token', JSON.stringify({ access_token: 'SECRET', expires: 1 }));
      localStorage.setItem('date_entry_todayDate_2026-12-14', JSON.stringify({ todayDate: '2026-12-14', currentWeight: '72.5' }));
      localStorage.setItem('ff_other_app', 'x'); });
    await S.goto(BASE + '/index.html'); await S.waitForTimeout(1200);
    const m = await S.evaluate(() => ({ keys: Object.keys(localStorage), p: CB.profile(), w: document.getElementById('currentWeightDisplay').textContent }));
    ok('keine Alt-Keys mehr', !m.keys.some(k => /^(coach_bjoern_|date_entry_)/.test(k)), m.keys);
    ok('fremde Keys unberuehrt', m.keys.includes('ff_other_app'));
    ok('Profil Stefan mit OAuth-Daten', m.p.name === 'Stefan' && m.p.sync.mode === 'oauth' && m.p.sync.sheetId === 'SID');
    ok('Daten weiter sichtbar', m.w === '72,5 kg', m.w);
    ok('Backup-Hinweis', await S.isVisible('.cb-ov [data-x=dl]'));
    const [dl] = await Promise.all([S.waitForEvent('download'), S.click('.cb-ov [data-x=dl]')]);
    const bkPath = path.join(require('os').tmpdir(), 'cb-test-backup.json'); await dl.saveAs(bkPath);
    const bk = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
    ok('Backup mit profileId, ohne Token', bk.profileId === m.p.profileId && !JSON.stringify(bk).includes('SECRET'));

    console.log('Update: nur neue Angaben');
    await S.evaluate(() => { document.querySelectorAll('.cb-ov').forEach(o => o.remove()); CB.editQuestionnaire(true); });
    await S.fill('#cbq_hauptziel', 'HM unter 1:45'); await S.click('[data-x=save]'); await S.waitForTimeout(300);
    ok('Ziele aktualisieren ohne Pflichtfelder', !(await S.isVisible('.cb-ov')) && (await S.evaluate(() => CB.profile().status)) === 'review');
    await S.evaluate(() => CB.editQuestionnaire(true));
    await S.fill('#cbq_motivation', 'Familie'); await S.click('[data-x=save]'); await S.waitForTimeout(300);
    let sp = await S.evaluate(() => CB.profile().sport);
    ok('leeres Feld behaelt alten Wert', sp.hauptziel === 'HM unter 1:45' && sp.motivation === 'Familie', sp);
    await S.evaluate(() => CB.editQuestionnaire(true));
    await S.click('[data-clr=cbq_motivation]'); await S.click('[data-x=save]'); await S.waitForTimeout(300);
    sp = await S.evaluate(() => CB.profile().sport);
    ok('x loescht nur diesen Wert', sp.motivation === '' && sp.hauptziel === 'HM unter 1:45', sp);

    console.log('Phase 2/3/5: frisches Geraet');
    const A = await device();
    await A.goto(BASE + '/index.html'); await A.waitForTimeout(1000);
    ok('Assistent startet', await A.isVisible('#cbWiz'));
    await A.click('[data-x=new]'); await A.fill('#cbName', 'Anna');
    await A.uncheck('#cbDisc input[value=strength]'); await A.click('[data-x=next]');
    const gas = load(path.join(ROOT, 'apps-script/Code.gs'), 'Sheet Anna'); gas.setupCoachBjoern();
    await A.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'application/json',
      body: gas.doPost({ postData: { contents: r.request().postData() } }).text }));
    await A.fill('#cbSyncUrl', 'https://script.google.com/macros/s/X/exec'); await A.fill('#cbSyncToken', gas.__props.CB_TOKEN);
    await A.click('#cbSyncTest'); await A.waitForTimeout(500);
    ok('Verbindungstest', /Verbunden/.test(await A.textContent('#cbSyncMsg')));
    await A.click('[data-x=next]');
    const fill = async (sel, v) => A.fill(sel, v);
    await fill('#cbq_geburtsjahr', '1991'); await A.click('[data-x=next]');
    await A.check('#cbq_sportarten input[value=Laufen]'); await fill('#cbq_einheiten_woche', '2'); await fill('#cbq_stunden_woche', '2');
    await fill('#cbq__history input[data-h=date]', '2025-09-14'); await fill('#cbq__history input[data-h=distance]', '10 km'); await A.click('[data-x=next]');
    await A.selectOption('#cbq_aerztliche_freigabe', 'ja'); await A.click('[data-x=next]');
    await A.selectOption('#cbq_hauptziel_art', 'Schneller werden'); await fill('#cbq_hauptziel', '10 km unter 55 min');
    await fill('#cbq_wettkampf_name', 'Stadtlauf'); await fill('#cbq_wettkampf_datum', '2027-06-20'); await A.click('[data-x=next]');
    await A.check('#cbq_verfuegbarkeit input[value=Di-abends]'); await fill('#cbq_max_dauer_min', '60'); await A.click('[data-x=next]');
    await A.click('[data-x=next]'); await A.waitForTimeout(2500);
    const a = await A.evaluate(() => ({ p: CB.profile(), greet: document.querySelector('.hero-greeting').textContent,
      strength: getComputedStyle(document.querySelector('.tab-btn[data-tab=strength]')).display, garmin: document.querySelector('.garmin-card').style.display }));
    ok('status = neu', a.p.status === 'neu');
    ok('Begruessung mit Name', /Anna$/.test(a.greet), a.greet);
    ok('Kraft-Tab ausgeblendet', a.strength === 'none');
    ok('Garmin ausgeblendet', a.garmin === 'none');
    await A.evaluate(() => sheetsFullSync()); await A.waitForTimeout(2500);
    const sheet = n => gas.__ss.getSheetByName(n).data.filter(r => r.some(v => v !== ''));
    const prof = sheet('Profil');
    ok('Fragebogen im Sheet', prof.some(r => r[1] === 'hauptziel' && r[2] === '10 km unter 55 min') && prof.some(r => r[1] === 'status' && r[2] === 'neu'));
    ok('Historie im Sheet', sheet('Historie').some(r => r[0] === '2025-09-14'));
    ok('Sheet an Profil gebunden', gas.__props.CB_PROFILE_ID === a.p.profileId);

    console.log('Phase 4: Token');
    ok('ohne Token abgelehnt', /"auth"/.test(gas.doPost({ postData: { contents: '{"op":"meta"}' } }).text));
    ok('fremdes Profil abgelehnt', /"profile"/.test(gas.doPost({ postData: { contents: JSON.stringify({ op: 'meta', token: gas.__props.CB_TOKEN, profileId: 'zzz' }) } }).text));
    gas.__ss.getSheetByName('Profil').data.push(['Status', 'status', 'bestaetigt', '2026-12-16']);
    await A.evaluate(() => sheetsLoadCoachData(false)); await A.waitForTimeout(2000);
    ok('Status vom Coach uebernommen', (await A.evaluate(() => CB.profile().status)) === 'bestaetigt');

    console.log('Loeschen im Sheet und Prompt V8');
    await A.evaluate(() => { const p = CB.profile(); p.sport.max_dauer_min = ''; p.goals = []; p.profileDirty = true; CB.saveProfile(p); sheetsFullSync(); });
    await A.waitForTimeout(2500);
    const last = k => gas.__ss.getSheetByName('Profil').data.filter(r => r[1] === k).pop()[2];
    ok('geloeschter Wert steht als - im Sheet', last('max_dauer_min') === '-' && last('wettkampf_1') === '-');
    ok('andere Werte unveraendert', last('hauptziel') === '10 km unter 55 min');
    const ex = fs.readFileSync(path.join(ROOT, 'docs/prompt-v8.md'), 'utf8').match(/```json\n([\s\S]*?)\n```/)[1];
    gas.__ss.getSheetByName('Plaene').data.push([3, 2027, 'Kennenlernen', 'f', 'z', '', '', '', '', '', 'nein', '2027-01-15', ex]);
    await A.evaluate(() => sheetsLoadCoachData(false)); await A.waitForTimeout(2000);
    const pl = await A.evaluate(() => ({ s: document.getElementById('planLoadStatus').textContent, w: trainingPlan[0], html: document.getElementById('planContainer').innerText,
      k: normalizeStrengthSession(trainingPlan[0].days[1]).exercises.map(e => e.name + ' ' + e.sets) }));
    ok('Beispielplan aus Prompt V8 wird geladen', /2027-01-15 \(KW 3\/2027/.test(pl.s) && pl.w.days.length === 3, pl.s);
    ok('Kraftuebungen aus exercises', pl.k.join() === 'Kniebeuge 2 x 10,Plank 2 x 20 s', pl.k);

    console.log('Phase 6: fremdes Backup');
    let msg = null; A.once('dialog', d => { msg = d.message(); d.dismiss(); });
    const [fc] = await Promise.all([A.waitForEvent('filechooser'), A.evaluate(() => CB.pickBackupFile())]);
    await fc.setFiles(bkPath); await A.waitForTimeout(500);
    ok('Warnung bei fremdem Backup', /gehoert zu Stefan/.test(msg || ''), msg);
    ok('nach Abbruch nichts importiert', (await A.evaluate(() => store.keys().filter(k => k.startsWith('date_entry')).length)) === 0);

    console.log('Phase 7: Trennung');
    ok('Stefan sieht nichts von Anna', !(await S.evaluate(() => JSON.stringify(localStorage))).includes('Anna'));
    ok('keine JS-Fehler', errors.length === 0, errors);
    console.log('\nAlle Pruefungen bestanden.');
  } catch (e) { console.error('\nFEHLER: ' + e.message); process.exitCode = 1; }
  finally { await b.close(); server.close(); }
})();
