// Smoke test end-to-end: node tests/e2e/smoke.mjs
// Menjalankan aplikasi asli di Chrome dengan Supabase TIRUAN (di memori) dan Chart.js stub.
// Ini menguji logika UI + alur data; BUKAN pengganti uji terhadap Supabase sungguhan.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');

const root = path.resolve(new URL('../..', import.meta.url).pathname);
const sql = fs.readFileSync(path.join(root, 'supabase/schema.sql'), 'utf8');
const exercises = [...sql.matchAll(/^\s*\('([^']+)','(\w+)',(null|'\w+'),(true|false),'(.*)'\),?\s*$/gm)].map((m) => ({ name: m[1], equipment: m[2], main_lift: m[3] === 'null' ? null : m[3].replace(/'/g, ''), is_compound: m[4] === 'true', cue: m[5] }));
const muscles = [...sql.matchAll(/\('([^']+)','(\w+)','(primary|secondary)'\)/g)].map((m) => [m[1], m[2], m[3]]).filter((m) => exercises.some((e) => e.name === m[0]));
assert.ok(exercises.length === 44, `seed gerakan harus 44, dapat ${exercises.length}`);
const mock = fs.readFileSync(path.join(root, 'tests/e2e/mock-supabase.js'), 'utf8').replace('__SEED__', JSON.stringify({ exercises, muscles }));
const fakeChart = `window.__charts=[];window.Chart=class{static defaults={font:{},color:'',borderColor:''};constructor(c,cfg){this.cfg=cfg;window.__charts.push({title:c.getAttribute('aria-label'),cfg});}destroy(){}};`;

const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const ext = path.extname(f);
  res.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'text/plain' });
  res.end(fs.readFileSync(f));
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `export const SUPABASE_URL='https://fake.supabase.co';export const SUPABASE_ANON_KEY='${'k'.repeat(40)}';export const isConfigured=()=>true;` }));
await page.route('**/cdn.jsdelivr.net/npm/@supabase/**', (r) => r.fulfill({ contentType: 'text/javascript', body: mock }));
await page.route('**/cdn.jsdelivr.net/npm/chart.js**', (r) => r.fulfill({ contentType: 'text/javascript', body: fakeChart }));

let passed = 0;
const step = async (name, fn) => { try { await fn(); passed++; console.log('  ok  ', name); } catch (e) { console.error('  GAGAL', name, '\n    ', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/fail-${passed}.png` }); process.exitCode = 1; throw e; } };
const text = (sel) => page.locator(sel).first().innerText();
const db = (fn, arg) => page.evaluate(fn, arg);
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(250); await page.waitForSelector('#page .page-inner', { timeout: 5000 }); };

try {
  await page.goto(`http://localhost:${port}/`);

  await step('layar login tampil; validasi form berfungsi', async () => {
    await page.waitForSelector('text=Masuk');
    await page.click('button[type=submit]');
    assert.match(await text('.form-error'), /email/i);
  });

  await step('registrasi: validasi password, lalu akun dibuat -> onboarding', async () => {
    await page.click('text=Buat akun baru');
    await page.fill('input[name=name]', 'Budi Santoso'); await page.fill('input[name=email]', 'budi@test.id');
    await page.fill('input[name=password]', 'pendek'); await page.fill('input[name=password2]', 'pendek');
    await page.click('button[type=submit]');
    assert.match(await text('.form-error'), /minimal 8/);
    await page.fill('input[name=password]', 'rahasia123'); await page.fill('input[name=password2]', 'rahasia123');
    await page.click('button[type=submit]');
    await page.waitForSelector('text=Selamat datang, Budi Santoso');
  });

  await step('onboarding: validasi rentang, lalu simpan + program otomatis dibuat', async () => {
    const inputs = page.locator('.auth-card form input[type=text]');
    await inputs.nth(0).fill('7'); await inputs.nth(1).fill('175'); await inputs.nth(2).fill('70');
    await page.click('button:has-text("Simpan & lanjut")');
    assert.match(await text('.form-error'), /Usia/);
    await inputs.nth(0).fill('25');
    await page.click('.rc[data-v=intermediate]');
    await page.selectOption('select >> nth=1', '4');
    await page.click('button:has-text("Simpan & lanjut")');
    // langkah 2: 1RM acuan. Kosong ditolak; Bench 60 x 10 -> estimasi 80; tabel acuan intensitas tampil
    await page.waitForSelector('text=Masukkan 1RM Anda');
    await page.click('button:has-text("Simpan 1RM")');
    assert.match(await text('.form-error'), /minimal satu/);
    const bench = page.locator('.onerm-row:has-text("Bench Press")');
    await bench.locator('input').nth(0).fill('60'); await bench.locator('input').nth(1).fill('10');
    assert.match(await text('.onerm-row:has-text("Bench Press") small'), /80/);
    await page.click('button:has-text("Simpan 1RM")');
    await page.waitForSelector('text=Volume:');
    assert.match(await text('.tbl'), /% 1RM/);
    assert.match(await text('.tbl'), /Bench Press/);
    await page.click('button:has-text("Lanjut ke aplikasi")');
    await page.waitForSelector('.shell');
    assert.equal(await db(() => window.__db.one_rm_records.length), 1);
    const prof = await db(() => window.__db.profiles[0]);
    assert.equal(prof.onboarded, true); assert.equal(prof.age, 25); assert.equal(prof.experience, 'intermediate'); assert.equal(prof.days_per_week, 4);
    const progs = await db(() => window.__db.programs);
    assert.equal(progs.length, 1); assert.equal(progs[0].split_type, 'Upper / Lower');
    assert.equal(await db(() => window.__db.program_days.length), 4);
    assert.ok(await db(() => window.__db.program_exercises.length) >= 12);
    const st = await db(() => window.__db.user_settings[0]); assert.equal(st.active_program_id, progs[0].id);
    assert.equal(await db(() => window.__db.progress_records.length), 1);
  });

  await step('dashboard tampil tanpa error dan menampilkan program aktif + jadwal', async () => {
    await page.waitForSelector('text=Program aktif');
    assert.match(await text('#page'), /Upper \/ Lower/);
    assert.match(await text('#page'), /Jadwal latihan berikutnya/);
    assert.match(await text('#page'), /Upper Body 1/);
  });

  await step('1RM: estimasi Epley 60x10 = 80, peringatan, simpan, tabel 70% = 56', async () => {
    await go('#/1rm');
    await page.selectOption('select >> nth=0', { label: 'Bench Press' });
    const ins = page.locator('.tabs ~ .stack input');
    await ins.nth(0).fill('60'); await ins.nth(1).fill('10');
    await page.waitForSelector('.resultbox .big');
    assert.match(await text('.resultbox .big'), /^80/);
    assert.match(await text('.resultbox'), /tidak selalu sama|estimasi/i);
    await page.click('button:has-text("Simpan sebagai 1RM")');
    await page.waitForSelector('text=Terbaru');
    const rec = await db(() => window.__db.one_rm_records);
    assert.equal(rec.length, 2); assert.equal(rec[1].value_kg, 80); assert.equal(rec[1].method, 'estimated');  // 1 dari onboarding + 1 dari halaman ini
    assert.match(await text('.tbl tbody'), /70%\s+56 kg/);
  });

  await step('1RM: contoh prompt 60 kg x 70% = 42 (dibulatkan 42,5)', async () => {
    await page.click('text=Masukkan 1RM langsung');
    await page.locator('.tabs ~ .stack input').first().fill('60');
    await page.waitForSelector('.tbl tbody');
    assert.match(await text('.tbl tbody'), /70%\s+42 kg\s+42,5 kg/);
  });

  await step('Program: edit set/rep tersimpan ke DB; validasi menolak rep min > maks', async () => {
    await go('#/programs');
    await page.click('button:has-text("Lihat / ubah")');
    await page.waitForSelector('.exrow');
    const first = page.locator('.exrow').first();
    await first.locator('input[aria-label=Set]').fill('5'); await first.locator('input[aria-label=Set]').blur();
    await page.waitForTimeout(200);
    const row = (await db(() => window.__db.program_exercises)).find((r) => r.sets === 5);
    assert.ok(row, 'sets=5 tersimpan');
    await first.locator('input[aria-label="Rep min"]').fill('99'); await first.locator('input[aria-label="Rep min"]').blur();
    await page.waitForSelector('.toast.error');
    assert.equal((await db(() => window.__db.program_exercises)).filter((r) => r.rep_min === 99).length, 0);
    assert.match(await text('.volpanel'), /Volume mingguan per otot/);
  });

  await step('Program: tambah gerakan, tambah hari, buat program satu otot & manual', async () => {
    const before = await db(() => window.__db.program_exercises.length);
    await page.locator('.card:has(.addrow) button:has-text("Tambah gerakan")').first().click();
    await page.waitForTimeout(300);
    assert.equal(await db(() => window.__db.program_exercises.length), before + 1);
    await page.click('button:has-text("Kembali")');
    await page.click('button:has-text("Program baru")');
    await page.waitForSelector('text=1RM acuan');
    assert.match(await text('#page'), /Bench Press 80 kg/);
    // hari 1 = Push, hari 2 = Pull, hari 3 = fokus satu otot (punggung)
    await page.selectOption('select[aria-label="Jenis latihan hari 1"]', 'push');
    await page.selectOption('select[aria-label="Jenis latihan hari 2"]', 'pull');
    await page.selectOption('select[aria-label="Jenis latihan hari 3"]', 'single');
    await page.selectOption('select[aria-label="Otot hari 3"]', 'back');
    await page.click('button:has-text("Lihat rekomendasi")');
    await page.waitForSelector('text=Rekomendasi untuk Anda');
    const rec = await text('#page');
    assert.match(rec, /Push/); assert.match(rec, /Pull/); assert.match(rec, /Fokus Punggung/);
    assert.match(rec, /dari 1RM 80 kg/);                      // Bench: persen x 1RM dihitung
    assert.match(rec, /Gerakan utama untuk dada/);            // penjelasan gerakan
    assert.ok(await page.locator('.recex details summary:has-text("Cara melakukan")').count() > 3);
    await page.click('button:has-text("Simpan & aktifkan")');
    await page.waitForSelector('.exrow');
    assert.equal(await db(() => window.__db.programs.length), 2);
    assert.equal(await db(() => window.__db.user_settings[0].active_program_id), await db(() => window.__db.programs[1].id));
    // manual: buat kosong, lalu isi satu hari dengan rekomendasi Pull
    await page.click('button:has-text("Kembali")'); await page.click('button:has-text("Program baru")'); await page.click('.choice2 .rc:has-text("Manual")');
    await page.click('button:has-text("Buat program")');
    assert.match(await text('.form-error'), /wajib/);
    await page.fill('input[placeholder="mis. Program Saya"]', 'Program Manual'); await page.click('button:has-text("Buat program")');
    await page.waitForSelector('text=Belum ada gerakan di hari ini');
    assert.equal(await db(() => window.__db.programs.length), 3);
    await page.locator('.fillrow').first().locator('select').selectOption('pull');
    await page.locator('.fillrow').first().locator('button:has-text("Isi gerakan")').click();
    await page.waitForSelector('.exrow');
    assert.ok(await page.locator('.exrow').count() >= 5);
    assert.match(await text('.exrow'), /Gerakan/);
    // aktifkan kembali program otomatis pertama
    await page.click('button:has-text("Kembali")');
    await page.locator('.card:has-text("Upper / Lower") button:has-text("Aktifkan")').first().click();
    await page.waitForTimeout(300);
  });

  await step('Workout: mulai sesi, beban awal dari % 1RM, catat set, timer jalan', async () => {
    await go('#/workout');
    await page.locator('.daybox.next button:has-text("Mulai")').click();
    await page.waitForSelector('.exercise');
    const sess = await db(() => window.__db.workout_sessions);
    assert.equal(sess.length, 1); assert.equal(sess[0].finished_at, null);
    // gerakan pertama (Bench Press) punya pct dan 1RM 60 tersimpan? 1RM tersimpan untuk Bench = 80 (estimasi). pct x 80 dibulatkan.
    const w0 = await page.locator('.exercise').first().locator('.setrow input').first().inputValue();
    const bench = await db(() => { const b = window.__db.exercises.find((e) => e.name === 'Bench Press'); const we = window.__db.workout_exercises.find((x) => x.exercise_id === b.id); return we ? we.pct_1rm : null; });
    if (bench) { const expect = Math.round((80 * bench) / 2.5) * 2.5; assert.equal(Number(w0.replace(',', '.')), expect); }
    const row = page.locator('.exercise').first().locator('.setrow').first();
    await row.locator('button:has-text("Selesai")').click();
    await page.waitForSelector('.toast.error:has-text("Isi jumlah repetisi")');   // validasi: reps kosong
    await row.locator('input').nth(0).fill('40'); await row.locator('input').nth(1).fill('10'); await row.locator('input').nth(2).fill('2');
    await row.locator('button:has-text("Selesai")').click();
    await page.waitForSelector('#timerbar:not(.hidden)');
    const sets = await db(() => window.__db.workout_sets.filter((s) => s.completed));
    assert.equal(sets.length, 1); assert.equal(sets[0].weight_kg, 40); assert.equal(sets[0].reps, 10); assert.equal(sets[0].rir, 2);
    assert.match(await text('#timerbar .tb-time'), /^\d+:\d\d$/);
  });

  await step('Timer: jeda, lanjut, +15 detik, lewati', async () => {
    const t0 = await text('#timerbar .tb-time');
    await page.click('#timerbar button:has-text("+15d")');
    await page.click('#timerbar button:has-text("Jeda")');
    assert.match(await text('#timerbar'), /jeda/);
    const frozen = await text('#timerbar .tb-time'); await page.waitForTimeout(1300);
    assert.equal(await text('#timerbar .tb-time'), frozen);
    await page.click('#timerbar button:has-text("Lanjut")');
    await page.click('#timerbar button:has-text("Lewati")');
    await page.waitForSelector('#timerbar.hidden', { state: 'attached' });
    assert.ok(t0);
  });

  await step('Stopwatch gerakan: mulai otomatis saat set pertama, pindah gerakan menghentikan yang lama', async () => {
    const c1 = page.locator('.exercise').nth(0), c2 = page.locator('.exercise').nth(1);
    assert.ok(await c1.locator('.extimer.running').count() === 1);          // set selesai memulai gerakan 1
    assert.match(await text('.exercise >> nth=0 >> .extimer button'), /Selesai gerakan/);
    assert.match(await text('.exercise >> nth=1 >> .extimer button'), /Mulai gerakan/);
    await page.waitForTimeout(2300);
    const t1 = await c1.locator('.clock').innerText();
    assert.notEqual(t1, '0:00');
    await c2.locator('.extimer button').click();                             // mulai gerakan 2
    assert.ok(await c2.locator('.extimer.running').count() === 1);
    assert.ok(await c1.locator('.extimer.running').count() === 0);
    assert.match(await c1.locator('.extimer button').innerText(), /Lanjutkan/);
    const frozen = await c1.locator('.clock').innerText(); await page.waitForTimeout(2300);
    assert.equal(await c1.locator('.clock').innerText(), frozen);            // gerakan 1 berhenti
    assert.notEqual(await c2.locator('.clock').innerText(), '0:00');
    await c2.locator('.extimer button').click();                             // selesai gerakan 2
    assert.ok(await c2.locator('.extimer.running').count() === 0);
  });

  await step('Workout: set kedua 42,5x8 (koma desimal), tambah set, ubah set, hapus set', async () => {
    const card = page.locator('.exercise').first();
    const r2 = card.locator('.setrow').nth(1);
    await r2.locator('input').nth(0).fill('42,5'); await r2.locator('input').nth(1).fill('8'); await r2.locator('button:has-text("Selesai")').click();
    await page.waitForSelector('.toast', { state: 'attached' });
    assert.equal((await db(() => window.__db.workout_sets.find((s) => s.completed && s.weight_kg === 42.5)))?.reps, 8);
    const n = await card.locator('.setrow').count();
    await card.locator('button:has-text("+ Tambah set")').click(); await page.waitForTimeout(250);
    assert.equal(await page.locator('.exercise').first().locator('.setrow').count(), n + 1);
    await page.locator('.exercise').first().locator('.setrow').nth(1).locator('button:has-text("Ubah")').click(); await page.waitForTimeout(250);
    assert.equal((await db(() => window.__db.workout_sets.find((s) => s.weight_kg === 42.5))).completed, false);
    await page.locator('.exercise').first().locator('.setrow').nth(1).locator('button:has-text("Selesai")').click(); await page.waitForTimeout(250);
    await page.locator('.exercise').first().locator('.setrow').last().locator('button[aria-label^="Hapus set"]').click(); await page.waitForTimeout(250);
    assert.equal(await page.locator('.exercise').first().locator('.setrow').count(), n);
  });

  await step('Sesi aktif bertahan setelah berpindah halaman & muat ulang rute', async () => {
    await go('#/dashboard'); assert.match(await text('#page'), /Sesi latihan sedang berjalan/);
    await go('#/workout'); await page.waitForSelector('.exercise');
    assert.equal(await page.locator('.exercise').first().locator('.setrow').first().locator('input').first().inputValue(), '40');
    assert.equal(await page.locator('.exercise').first().locator('.setrow.done').count() >= 1, true);
  });

  await step('Selesaikan sesi: set belum dicentang dibuang, ringkasan tampil, catatan tersimpan', async () => {
    await page.fill('textarea', 'Terasa kuat hari ini'); await page.locator('textarea').blur(); await page.waitForTimeout(200);
    await page.click('button:has-text("Selesaikan")');
    await page.click('.modal button:has-text("Selesaikan")');
    await page.waitForSelector('text=Sesi selesai');
    const s = await db(() => window.__db.workout_sessions[0]);
    assert.ok(s.finished_at); assert.equal(s.notes, 'Terasa kuat hari ini');
    const sets = await db(() => window.__db.workout_sets);
    assert.ok(sets.length > 0 && sets.every((x) => x.completed), 'hanya set selesai yang tersisa');
    // hari berikutnya maju
    assert.match(await text('.daybox.next'), /Lower Body 1/);
  });

  await step('Progress tanpa data contoh: grafik memakai data aktual; muat data contoh via Pengaturan', async () => {
    await go('#/progress');
    await page.waitForSelector('.chartbox');
    const titles = await db(() => window.__charts.map((c) => c.title));
    assert.ok(titles.some((t) => /Total volume/.test(t)));
    const vol = await db(() => window.__charts.find((c) => /Total volume/.test(c.title)).cfg.data.datasets[0].data.reduce((a, b) => a + b, 0));
    assert.equal(vol, 40 * 10 + 42.5 * 8); // 740 dari set yang dicatat
    await go('#/settings');
    await page.click('button:has-text("Muat data contoh")');
    await page.waitForSelector('text=Data contoh sedang aktif');
    assert.equal(await db(() => window.__db.workout_sessions.filter((s) => s.is_demo).length), 24);
    assert.equal(await db(() => window.__db.workout_sets.filter((s) => s.completed).length) > 200, true);
  });

  await step('Progress dengan data contoh: semua grafik ada, filter rentang mengubah data, toggle demo', async () => {
    await go('#/progress'); await page.waitForSelector('.chartbox');
    const titles = await db(() => window.__charts.map((c) => c.title)).catch(() => []);
    for (const k of [/Total volume/, /Set per kelompok otot/, /Frekuensi/, /berat badan/i]) assert.ok(titles.some((t) => k.test(t)), `grafik ${k}`);
    const month = await db(() => window.__charts.find((c) => /Total volume/.test(c.title)).cfg.data.labels.length);
    await page.click('.tab:has-text("Tahunan")'); await page.waitForTimeout(500);
    const year = await db(() => window.__charts.filter((c) => /Total volume/.test(c.title)).pop().cfg.data.labels.length);
    assert.notEqual(month, year);
    const e1 = await db(() => window.__charts.find((c) => /Perkembangan|Beban tertinggi/.test(c.title))?.cfg.data.datasets[0].data.length);
    assert.ok(e1 > 0);
    await page.click('.tab:has-text("Estimasi 1RM")'); await page.waitForTimeout(300);
    assert.ok(await db(() => window.__charts.some((c) => /Estimasi 1RM/.test(c.title))));
    const demoSessions = await db(() => window.__db.workout_sessions.filter((s) => s.is_demo).length);
    await page.uncheck('text=Tampilkan data contoh >> input').catch(async () => { await page.locator('.check input').uncheck(); });
    await page.waitForTimeout(500);
    const volDemoOff = await db(() => window.__charts.filter((c) => /Total volume/.test(c.title)).pop().cfg.data.datasets[0].data.reduce((a, b) => a + b, 0));
    assert.equal(volDemoOff, 740); assert.equal(demoSessions, 24);
    await page.locator('.check input').check(); await page.waitForTimeout(400);
  });

  await step('Ekspor: CSV detail set (titik koma & koma), CSV ringkasan, laporan PDF dari tata letak cetak', async () => {
    const fs = await import('node:fs');
    await go('#/history');
    await page.locator('select[aria-label="Rentang waktu"]').selectOption('0');
    const grab = async (label) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(`button:has-text("${label}")`)]); return { name: d.suggestedFilename(), body: fs.readFileSync(await d.path(), 'utf8') }; };
    // CSV detail set, pemisah titik koma + desimal koma (Excel Indonesia)
    let f = await grab('Unduh CSV (detail set)');
    assert.match(f.name, /^strongfit-detail-set-\d{4}-\d{2}-\d{2}\.csv$/);
    assert.ok(f.body.startsWith('\ufeff'), 'BOM UTF-8');
    const lines = f.body.replace('\ufeff', '').trim().split('\r\n');
    assert.equal(lines[0], 'Tanggal;Waktu;Sesi;Gerakan;Otot utama;Set ke;Beban (kg);Repetisi;RIR;Volume (kg);Estimasi 1RM (kg);Data contoh');
    assert.ok(lines.length > 10, 'banyak baris (data asli + contoh)');
    assert.ok(lines.some((l) => /;Bench Press;Dada;2;42,5;8;.*;340;.*;Tidak$/.test(l)), 'baris set asli 42,5 x 8 volume 340');
    assert.ok(lines.some((l) => /;Ya$/.test(l)), 'data contoh ditandai');
    assert.ok(lines.every((l) => l.split(';').length >= 12));
    // pemisah koma + desimal titik
    await page.locator('select[aria-label="Pemisah CSV"]').selectOption(',');
    f = await grab('Unduh CSV (detail set)');
    assert.match(f.body, /,Bench Press,Dada,2,42\.5,8,/);
    // ringkasan per gerakan
    f = await grab('Unduh CSV (ringkasan gerakan)');
    assert.match(f.name, /^strongfit-ringkasan-gerakan-/);
    assert.match(f.body, /Gerakan,Otot utama,Jumlah set,Volume total \(kg\)/);
    assert.match(f.body, /Bench Press,Dada,/);
    // PDF: tata letak cetak berisi ringkasan, per gerakan, rincian sesi, disclaimer, tanda data contoh
    await page.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-report').innerText; }; });
    await page.click('button:has-text("Simpan laporan PDF")');
    await page.waitForFunction(() => window.__printed);
    const rp = await page.evaluate(() => window.__printed);
    for (const t of ['Laporan Latihan StrongFit', 'Ringkasan', 'Per gerakan', 'Rincian sesi', 'Bench Press', 'DATA CONTOH', 'bukan nasihat medis', '42,5 × 8']) assert.ok(rp.includes(t), `laporan memuat "${t}"`);
    await page.emulateMedia({ media: 'print' });
    const pdf = await page.pdf({ format: 'A4', printBackground: true });
    await page.emulateMedia({ media: 'screen' });
    fs.writeFileSync('/tmp/laporan-uji.pdf', pdf);
    assert.ok(pdf.length > 4000 && pdf.subarray(0, 4).toString() === '%PDF', 'PDF terbentuk');
    await page.evaluate(() => document.getElementById('print-report')?.remove());
    // tanpa data pada rentang: peringatan, tidak ada unduhan
    await page.locator('select[aria-label="Rentang waktu"]').selectOption('7');
    await page.evaluate(() => { window.__printed = null; });
  });

  await step('Riwayat: sesi + penanda DATA CONTOH, detail per set, hapus sesi dengan konfirmasi', async () => {
    await go('#/history');
    assert.match(await text('#page'), /DATA CONTOH/);
    await page.locator('.card:not(:has(.badge.demo)) button:has-text("Lihat detail")').first().click();
    assert.match(await text('.daybox'), /40 kg × 10/);
    await page.locator('button:has-text("Hapus sesi ini")').first().click();
    await page.click('.modal button:has-text("Batal")');
    assert.equal(await db(() => window.__db.workout_sessions.filter((s) => !s.is_demo).length), 1);
    await page.locator('button:has-text("Hapus sesi ini")').first().click(); await page.click('.modal button:has-text("Hapus")'); await page.waitForTimeout(300);
    assert.equal(await db(() => window.__db.workout_sessions.filter((s) => !s.is_demo).length), 0);
    assert.equal(await db(() => window.__db.workout_sets.filter((s) => !window.__db.workout_sessions.some((x) => x.id === s.session_id)).length), 0, 'cascade set');
  });

  await step('Dashboard memuat rekomendasi progressive overload dari data contoh (tidak otomatis menaikkan beban)', async () => {
    await go('#/dashboard');
    assert.match(await text('#page'), /Rekomendasi latihan berikutnya/);
    assert.match(await text('#page'), /tidak pernah berubah otomatis/);
    assert.match(await text('#page'), /Ringkasan progres/);
  });

  await step('Profil: validasi & simpan; pembulatan beban tersimpan; hapus data contoh', async () => {
    await go('#/settings');
    const age = page.locator('form input[type=text]').nth(1); await age.fill('200'); await page.click('button:has-text("Simpan profil")');
    assert.match(await text('.form-error'), /Usia/);
    await age.fill('26'); await page.click('button:has-text("Simpan profil")'); await page.waitForTimeout(300);
    assert.equal(await db(() => window.__db.profiles[0].age), 26);
    await page.locator('.card:has-text("Pengaturan latihan") select').selectOption('5');
    await page.click('button:has-text("Simpan pengaturan")'); await page.waitForTimeout(300);
    assert.equal(await db(() => window.__db.user_settings[0].rounding_kg), 5);
    await page.click('button:has-text("Hapus semua data contoh")'); await page.click('.modal button:has-text("Hapus data contoh")'); await page.waitForTimeout(400);
    assert.equal(await db(() => window.__db.workout_sessions.length), 0);
    assert.equal(await db(() => window.__db.one_rm_records.filter((r) => r.is_demo).length), 0);
    assert.equal(await db(() => window.__db.one_rm_records.length), 2, '1RM asli tidak ikut terhapus');
    assert.match(await text('.refs'), /doi:10\.1249/);
  });

  await step('Isolasi data: akun kedua tidak melihat data akun pertama', async () => {
    await page.click('.side button:has-text("Keluar")'); await page.click('.modal button:has-text("Keluar")');
    await page.waitForSelector('text=Masuk');
    await page.click('text=Buat akun baru');
    await page.fill('input[name=name]', 'Siti'); await page.fill('input[name=email]', 'siti@test.id');
    await page.fill('input[name=password]', 'rahasia123'); await page.fill('input[name=password2]', 'rahasia123'); await page.click('button[type=submit]');
    await page.waitForSelector('text=Selamat datang, Siti');
    const own = await db(() => ({ programs: window.__db.programs.filter((p) => p.user_id === window.__users.get('siti@test.id').id).length, rm: window.__db.one_rm_records.filter((r) => r.user_id === window.__users.get('siti@test.id').id).length }));
    assert.deepEqual(own, { programs: 0, rm: 0 });
  });

  await step('Login ulang akun pertama: data tetap ada; password salah ditolak; lupa password', async () => {
    await page.evaluate(() => { document.querySelector('#app'); });
    // keluar dari onboarding Siti dengan memuat ulang sesi: panggil signOut lewat klien tiruan
    await page.evaluate(async () => { const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'); await createClient().auth.signOut(); });
    await page.waitForSelector('text=Masuk');
    await page.fill('input[name=email]', 'budi@test.id'); await page.fill('input[name=password]', 'salah-sekali'); await page.click('button[type=submit]');
    assert.match(await text('.form-error'), /salah/);
    await page.click('text=Lupa password?'); await page.waitForSelector('text=Kirim tautan reset'); await page.fill('input[name=email]', 'budi@test.id'); await page.click('button[type=submit]');
    await page.waitForSelector('.form-info:not(:empty)'); assert.equal(await db(() => window.__resetEmail), 'budi@test.id');
    await page.click('text=Kembali ke halaman masuk'); await page.waitForSelector('input[name=password]');
    await page.fill('input[name=email]', 'budi@test.id'); await page.fill('input[name=password]', 'rahasia123'); await page.click('button[type=submit]');
    await page.waitForSelector('.shell'); assert.match(await text('#page'), /Halo, Budi/);
    assert.match(await text('#page'), /Upper \/ Lower/);
  });

  await step('Responsif HP: bottom nav tampil, sidebar tersembunyi, tanpa overflow horizontal', async () => {
    await page.setViewportSize({ width: 375, height: 760 });
    for (const h of ['#/dashboard', '#/programs', '#/workout', '#/1rm', '#/progress', '#/history', '#/settings']) {
      await go(h);
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      assert.ok(o.sw <= o.cw + 1, `overflow horizontal di ${h}: ${o.sw} > ${o.cw}`);
    }
    assert.equal(await page.locator('.bottom').isVisible(), true); assert.equal(await page.locator('.side').isVisible(), false);
    await page.screenshot({ path: '/tmp/mobile-settings.png' });
  });

  assert.deepEqual(errors, [], `error konsol:\n${errors.join('\n')}`);
  console.log(`\n${passed} langkah smoke test lulus, 0 error konsol`);
} catch (e) {
  console.error('\nSmoke test berhenti:', e.message.split('\n').slice(0, 3).join(' | '));
  if (errors.length) console.error('Error konsol:\n' + errors.slice(0, 8).join('\n'));
  process.exitCode = 1;
} finally { await browser.close(); server.close(); }
