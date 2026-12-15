// Screenshots of every page at phone width, with a fake signed-in session and
// made-up data, so design work can be checked without touching the real database.
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.argv[2] || 'http://127.0.0.1:8080';
const OUT = process.argv[3] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const REF = 'ytalluctuccinghqaotw';
const now = Date.now(), day = 864e5;
const iso = t => new Date(t).toISOString();
const names = ['Дилноза Каримова', 'Фаррух Рахимов', 'Мадина Юсупова', 'Бахтиёр Назаров', 'Зарина Холова', 'Сухроб Алиев'];
const statuses = ['course', 'new', 'course', 'done', 'course', 'paused'];
const patients = names.map((n, i) => ({ id: `p${i}`, full_name: n, phone: '+992 90 000 00 0' + i, note: i % 2 ? 'Боли в пояснице' : '', status: statuses[i],
  next_visit: iso(now + (i - 1) * day), paid: i % 3 === 0, paid_amount: i % 3 === 0 ? 300 : 0, therapy_sessions: i, created_at: iso(now - i * 5 * day), updated_at: iso(now), access_token: 'tok' + i, calendar_name: n }));
const meridians = ['LU', 'PC', 'HT', 'SI', 'TE', 'LI', 'SP', 'LR', 'ST', 'GB', 'KI', 'BL'];
const result = { values: Object.fromEntries(meridians.flatMap((m, k) => [[m + '_L', 8 + (k * 7) % 30], [m + '_R', 10 + (k * 11) % 30]])) };
const diagnostics = [0, 1, 2].map(i => ({ id: 'd' + i, patient_id: 'p0', created_at: iso(now - i * 7 * day), result_json: result }));
const messages = [
  { id: 'm1', patient_id: 'p0', author: 'patient', message: 'Здравствуйте, можно перенести сеанс на четверг?', created_at: iso(now - 3600e3) },
  { id: 'm2', patient_id: 'p0', author: 'doctor', message: 'Да, четверг в 15:00 свободен.', created_at: iso(now - 1800e3) }];
const therapy = [1, 2].map(i => ({ id: 's' + i, patient_id: 'p0', session_number: i, session_date: iso(now - i * 3 * day), note: 'Спина, шея', created_at: iso(now - i * 3 * day) }));
const payments = [{ id: 'pay1', patient_id: 'p0', amount: 300, method: 'manual', comment: 'Курс', payment_date: iso(now - day), created_at: iso(now - day) }];
const appointments = patients.slice(0, 4).map((p, i) => ({ id: 'a' + i, patient_id: p.id, start_at: iso(now + (i - 1) * day / 2), end_at: iso(now + (i - 1) * day / 2 + 3600e3), status: i === 0 ? 'came' : 'planned', calendar_title: p.full_name }));
const calendar_events = patients.slice(0, 5).map((p, i) => ({ id: 'c' + i, title: 'Массаж ' + p.full_name, start_at: iso(now + i * day / 3), end_at: iso(now + i * day / 3 + 3600e3) }));
const tables = { patients, diagnostics, messages, therapy_sessions: therapy, payments, appointments, treatment_points: [], calendar_events, app_admins: [] };
const portal = { patient: patients[0], diagnostics, messages, therapy_sessions: therapy, appointments: appointments.slice(0, 1) };
const session = { access_token: 'x', refresh_token: 'y', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: Math.floor(now / 1000) + 3600 * 24 * 365,
  user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'demo@example.com' } };

const browser = await chromium.launch();
async function shoot(name, path, { width = 390, height = 844, signedIn = true, after } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'ru-RU', timezoneId: 'Asia/Dushanbe' });
  if (signedIn) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(session)]);
  await ctx.route(`https://${REF}.supabase.co/**`, async route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: session.user });
    if (u.pathname.startsWith('/auth/')) return route.fulfill({ json: session });
    if (u.pathname.startsWith('/rest/v1/rpc/patient_portal')) return route.fulfill({ json: portal });
    if (u.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: null });
    if (u.pathname.startsWith('/rest/v1/')) {
      const t = u.pathname.split('/')[3];
      if (route.request().method() !== 'GET') return route.fulfill({ json: [] });
      return route.fulfill({ json: tables[t] || [] });
    }
    if (u.pathname.startsWith('/realtime/')) return route.abort();
    return route.fulfill({ json: [] });
  });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss());
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  if (after) { try { await after(page); } catch (e) { errs.push('step: ' + String(e).slice(0, 160)); } await page.waitForTimeout(1200); }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(name, errs.length ? 'ERR ' + errs.join(' | ') : 'ok');
  await ctx.close();
}
const click = sel => async p => { await p.click(sel, { timeout: 5000 }); };
await shoot('01-home', '/index.html', { signedIn: false });
await shoot('02-crm-list', '/crm/index.html');
await shoot('03-crm-patient', '/crm/index.html', { after: click('.pat-row') });
await shoot('04-crm-analytics', '/crm/index.html', { after: click('[data-nav=analytics]') });
await shoot('05-crm-inbox', '/crm/index.html', { after: click('[data-nav=inbox]') });
await shoot('06-crm-desktop', '/crm/index.html', { width: 1280, height: 800, after: click('.pat-row') });
await shoot('07-crm-login', '/crm/index.html', { signedIn: false });
await shoot('08-doctor-home', '/doctor/index.html');
await shoot('09-doctor-history', '/doctor/index.html', { after: p => p.evaluate(() => showPage('history')) });
await shoot('10-doctor-settings', '/doctor/index.html', { after: p => p.evaluate(() => showPage('settings')) });
await shoot('11-patient', '/patient/index.html?t=tok0');
await shoot('12-patient-bad', '/patient/index.html');
await shoot('13-posture', '/posture/index.html', { after: async p => {
  await p.waitForFunction(() => getComputedStyle(document.getElementById('loading')).display === 'none' || /❌/.test(document.getElementById('loading-text').textContent), null, { timeout: 60000 }).catch(() => {});
  console.log('posture model:', await p.evaluate(() => getComputedStyle(document.getElementById('loading')).display === 'none' ? 'loaded' : document.getElementById('loading-text').textContent));
} });
await browser.close();
