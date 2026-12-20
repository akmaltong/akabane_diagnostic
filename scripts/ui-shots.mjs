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
const result = { values: Object.fromEntries(meridians.flatMap((m, k) => [[m + '_L', 8 + (k * 7) % 30], [m + '_R', 10 + (k * 11) % 30]])),
  results: Array.from({ length: 24 }, (_, i) => ({ meridian_id: i + 1, reaction_time: [3, 6, 9, 5, 15, 6, 7, 2, 10, 6, 5, 12][i % 12] + (i % 2) })) };
const resultOld = { results: Array.from({ length: 24 }, (_, i) => ({ meridian_id: i + 1, reaction_time: [2, 9, 12, 16, 15, 3, 9, 2, 14, 10, 4, 18][i % 12] })) };
const diagnostics = [0, 1, 2].map(i => ({ id: 'd' + i, patient_id: 'p0', created_at: iso(now - i * 7 * day), result_json: i ? resultOld : result }));
const messages = [
  { id: 'm1', patient_id: 'p0', author: 'patient', message: 'Здравствуйте, можно перенести сеанс на четверг?', created_at: iso(now - 3600e3) },
  { id: 'm2', patient_id: 'p0', author: 'doctor', message: 'Да, четверг в 15:00 свободен.', created_at: iso(now - 1800e3) }];
const therapy = [1, 2].map(i => ({ id: 's' + i, patient_id: 'p0', session_number: i, session_date: iso(now - (3 - i) * 3 * day), note: 'Спина, шея', created_at: iso(now - (3 - i) * 3 * day),
  direction: i === 1 ? 'manual' : 'acupressure', details: { zones: ['Шея', 'Поясница'], technique: 'Шейно-воротниковая зона', reaction: 'Ушло напряжение в шее', client_note: 'Пейте больше воды, вечером тёплый душ' } }));
patients[0].course_plan = { total: 10, directions: ['manual', 'acupressure'], goal: 'Убрать боль в пояснице и наладить сон' };
patients[0].homework = [{ text: 'Дыхание животом 5 минут', freq: 'утром и вечером' }, { text: 'Самомассаж стоп', freq: 'перед сном' }];
patients[0].client_summary = 'Дилноза, вот итог нашей работы на сегодня.\nВ норме: 9 → 14 из 24.';
patients[0].client_summary_at = iso(now - day);
patients.forEach(p => { p.portal_pin_hash = null; p.pin_fails = 0; p.pin_locked_until = null; if (!p.course_plan) { p.course_plan = null; p.homework = null; p.client_summary = null; p.client_summary_at = null; } });
const patient_checkins = [0, 1, 2, 3, 4].map(i => ({ id: 'k' + i, patient_id: 'p0', created_at: iso(now - i * day), pain: 7 - i, sleep: 4 + i, energy: 3 + i, note: i ? '' : 'Утром тянет поясницу', homework_done: i % 2 ? [0] : [0, 1] }));
const booking_requests = [{ id: 'b1', patient_id: 'p1', slot_start: iso(Math.ceil((now + 2 * day) / 36e5) * 36e5), slot_minutes: 90, note: 'Лучше утром', status: 'new', created_at: iso(now - 3600e3) }];
const app_settings = [{ key: 'booking', value: { enabled: true, days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '19:00', step: 90, lead_hours: 12, horizon_days: 14 } }, { key: 'reminders', value: { enabled: false, day_before: true, hours_before: 2 } }, { key: 'push', value: {} }];
const payments = [{ id: 'pay1', patient_id: 'p0', amount: 300, method: 'manual', comment: 'Курс', payment_date: iso(now - day), created_at: iso(now - day) }];
const appointments = patients.slice(0, 4).map((p, i) => ({ id: 'a' + i, patient_id: p.id, start_at: iso(now + (i - 1) * day / 2), end_at: iso(now + (i - 1) * day / 2 + 3600e3), status: i === 0 ? 'came' : 'planned', calendar_title: p.full_name }));
const calendar_events = patients.slice(0, 5).map((p, i) => ({ id: 'c' + i, title: 'Массаж ' + p.full_name, start_at: iso(now + i * day / 3), end_at: iso(now + i * day / 3 + 3600e3) }));
const tables = { patients, diagnostics, messages, therapy_sessions: therapy, payments, appointments, treatment_points: [], calendar_events, app_admins: [], patient_checkins, booking_requests, app_settings, push_subscriptions: [] };
const slots = Array.from({ length: 10 }, (_, i) => iso(Math.ceil((now + day) / day) * day + Math.floor(i / 4) * day + (5 + (i % 4) * 1.5) * 36e5));
const portalV2 = { state: 'ok', patient: { full_name: patients[0].full_name, has_pin: false },
  appointments: appointments.map(a => ({ start_at: a.start_at, end_at: a.end_at, status: a.status })).slice(0, 3),
  diagnostics: diagnostics.map(d => ({ id: d.id, created_at: d.created_at, result_json: d.result_json })),
  messages: messages.map(m => ({ author: m.author, message: m.message, created_at: m.created_at })),
  sessions: therapy.map(t => ({ n: t.session_number, date: t.session_date, direction: t.direction, client_note: t.details.client_note })),
  plan: patients[0].course_plan, homework: patients[0].homework, summary: patients[0].client_summary, summary_at: patients[0].client_summary_at,
  checkins: patient_checkins, bookings: [], booking_enabled: true, push_key: null };
const portal = { patient: patients[0], diagnostics, messages, therapy_sessions: therapy, appointments: appointments.slice(0, 1) };
const session = { access_token: 'x', refresh_token: 'y', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: Math.floor(now / 1000) + 3600 * 24 * 365,
  user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'demo@example.com' } };

// Made-up stand-in for the closed book (the real text never goes into this repo).
const fakeBook = { id: 'demo', version: 1, book: 'Пример книги', chapter: 'Глава 5. Пример главы', intro: [], sections: [
  { n: 60, title: 'Вводный параграф', blocks: [{ t: 'step', n: '1', x: 'Первый пункт. Обычный текст для проверки вида.', id: 's1' }, { t: 'p', x: 'Абзац текста для проверки, как читается на телефоне.' }, { t: 'tbl', rows: [['Меридиан', 'Точка\nвхода', 'Тонизирующая\nточка', 'Седатирующая\nточка', 'Пособник'], ['Пример 1', 'Р.1', 'Р.9', 'Р.5', 'Р.9'], ['Пример 2', 'GI.1', 'GI.11', 'GI.2', 'GI.4']] }] },
  { n: 70, title: 'Мануальная терапия при примере поясничного отдела', blocks: [
    { t: 'p', x: 'Работа проводится в строго определённой последовательности.' },
    { t: 'step', n: '1', x: 'Расслабление мышц. Пример описания этапа.', id: 's1' },
    { t: 'item', n: '1', x: 'Первый приём. Положение на спине, описание приёма для проверки.', id: 's1-i1' },
    { t: 'img', f: 'a.jpg', w: 300, h: 200 }, { t: 'cap', x: 'Рисунок 1. Пример подписи.' },
    { t: 'item', n: '2', x: 'Второй приём. Положение на животе.', id: 's1-i2' },
    { t: 'step', n: '2', x: 'Тракция. Пример второго этапа.', id: 's2' },
    { t: 'item', n: '1', x: 'Приём тракции. Описание.', id: 's2-i1' }] },
  { n: 71, ch: 'Глава 2. Пример', title: 'Лечение примера при избытке энергии', blocks: [
    { t: 'step', n: '1', x: 'Воздействие на пример точек.', id: 's1' },
    { t: 'item', n: 'Р.5', pt: 1, x: '(седатируется) - пример описания места точки.', id: 's1-i1' },
    { t: 'item', n: 'GI.4', pt: 1, x: '(тонизируется) - другой пример описания.', id: 's1-i2' }] }] };
// Made-up stand-in for the acupressure book: § 19 signs per meridian and §§ 24–47 treatment sections.
const fakeAcu = { id: 'molostov-acupressure', version: 1, book: 'Пример книги', chapter: '', sections: [
  { n: 2, ch: 'Глава 1. Пример', title: 'Топография примера точек', blocks: [
    ...[1, 2, 3, 4, 5].map(i => ({ t: 'item', n: 'Р.' + i, pt: 1, id: 't' + i, x: '. Пример-' + i + ' (пример перевода) — пример описания места точки номер ' + i + '. Показания: пример.' })),
    { t: 'img', f: 'p.jpg', w: 300, h: 200 }, { t: 'cap', x: 'Рисунок 1. Пример рисунка меридиана.' }] },
  { n: 15, ch: 'Глава 1. Пример', title: 'Топография примера внеканальных точек', blocks: [
    { t: 'item', n: 'ВТ.1', pt: 1, id: 'v1', x: '. Пример-вт, «пример». Локализация: пример места.' }] },
  { n: 19, title: 'Пример диагностики', blocks: Array.from({ length: 12 }, (_, k) => [
    { t: 'p', x: 'АБВГДЕЖЗИКЛМ'[k] + '. Меридиан пример ' + (k + 1) + '.' },
    { t: 'p', x: 'Избыток энергии: пример признака один, пример признака два, пример признака три, ещё один длинный пример признака.' },
    { t: 'p', x: 'Недостаток энергии: пример признака четыре, пример признака пять, пример признака шесть.' }]).flat() },
  ...Array.from({ length: 24 }, (_, k) => ({ n: 24 + k, title: 'Лечение примера ' + (24 + k), blocks: [
    { t: 'p', x: 'Болезни, вызывающие пример: пример болезни (70%), другой пример (40%), третий пример (20%) и др. Дальше текст.' },
    { t: 'item', n: 'Р.5', pt: 1, id: 'x1', x: '(седатируется) - пример.' }] }))] };
// Made-up stand-ins for the Hecker books (the real text stays in the closed storage).
const fakeHkRu = { id: 'hecker-ru', version: 1, book: 'Пример русского разбора', chapter: 'Пример', ak: { 'Лёгкие': 3 }, sections: [
  { n: 1, ch: 'Пример главы', title: 'Пример контрольных точек', blocks: [
    { t: 'p', x: 'Пример абзаца с пояснением.' }, { t: 'h', x: 'Пример подзаголовка' },
    { t: 'tbl', rows: [['Точка', 'Канал'], ['LU-9', 'пример'], ['LI-4', 'пример']] }, { t: 'p', x: '• Пример пункта списка.' }] },
  { n: 2, ch: 'Пример главы', title: 'Пример лечения с отметками', treat: 1, blocks: [
    { t: 'h', x: 'Пример места боли' },
    { t: 'item', pt: 1, n: 'SI-3', x: 'дальняя точка', id: 'i1', hk: 2 },
    { t: 'item', pt: 1, n: 'BL-60', x: 'местная точка', id: 'i2', hk: 2 }] },
  { n: 3, ch: 'Замер Акабане и точки Хекера', title: 'Акабане: Лёгкие', treat: 1, ak: 0, blocks: [
    { t: 'h', x: 'Недостаток по замеру: тонизировать' },
    { t: 'item', pt: 1, n: 'LU-9', x: 'тонизировать · источник', id: 'i1', hk: 2 },
    { t: 'h', x: 'Избыток по замеру: седатировать' },
    { t: 'item', pt: 1, n: 'LU-5', x: 'седатировать · пример', id: 'i2', hk: 2 }] },
  ...['syn', 'pain', 'int', 'psy', 'palp'].map((k, i) => ({ n: 4 + i, ch: 'Рабочие инструменты', title: 'Инструмент: пример ' + k, tool: k, blocks: [{ t: 'p', x: 'Пример пояснения к инструменту.' }] })),
  ...Array.from({ length: 45 }, (_, k) => ({ n: 9 + k, ch: 'Точки: описания по Хекеру', code: k ? 'EX-' + k : 'LU-9', en: 2, title: (k ? 'EX-' + k : 'LU-9') + ' Пример («Пример названия»)', blocks: [
    { t: 'img', f: 'h1.jpg', w: 300, h: 200, b: 'hecker/en/' }, { t: 'h', x: 'Точка-источник (юань) лёгких' }, { t: 'p', x: 'Расположение: пример.' }, { t: 'p', x: '• Пример показания' }] }))],
  ptmap: { 'LU-9': 2, 'SI-3': 2 },
  rupt: { 'LU-9': 9 },
  syn: [
    { id: 's1', org: 'lu', name: 'Пример синдрома А', n: 1, tongue: 'бледный, налёт белый', pulse: 'слабый', sign: 'пример признака', prin: 'Принцип: пример.', pts: [['LU-9', 'пример'], ['BL-13', 'пример']] },
    { id: 's2', org: 'sp', name: 'Пример синдрома Б', n: 1, tongue: 'красный, налёт жёлтый', pulse: 'частый', sign: 'другой пример', prin: 'Принцип: пример.', pts: [['SP-3', 'пример']] }],
  tools: {
    feat: [{ g: 'Язык: тело', id: 'b1', x: 'бледный', f: 'b', re: 'бледн' }, { g: 'Язык: тело', id: 'b2', x: 'красный', f: 'b', re: 'красн' }, { g: 'Пульс', id: 'p1', x: 'слабый', f: 'p', re: 'слаб' }],
    orgs: [['lu', 'Лёгкие'], ['sp', 'Селезёнка']],
    pain: { regions: [{ label: 'Голова', n: 2, locs: [{ h: 'Пример места: ось SI–BL', pts: [['SI-3', 'дальняя точка'], ['BL-10', 'местная точка']] }] }], muscles: [['пример мышцы', 'SI-3']],
      factors: [{ id: 'холод', label: 'Холод', stim: 'пример стимуляции', q: 'пример качества боли', pts: [['BL-23', 'пример']] }], stag: [['GB-34', 'при застое ци'], ['SP-10', 'при застое крови']], emo: [{ label: 'гнев', pts: [['LR-3', 'пример']] }] },
    int: { clim: [{ id: 'сырость', label: 'Сырость', stim: 'пример', pts: [['SP-9', '']] }], emo: [{ label: 'гнев', pts: [['LR-3', 'пример']] }] },
    psy: { nets: [{ org: 'lu', label: 'Лёгкие (пример)', n: 1, dis: ['пример душевного признака'], som: ['пример телесного признака'], stim: 'Пример силы стимуляции.', pts: [['BL-13', 'основа · пример'], ['CV-17', 'дополнительно · пример']] }] },
    palp: { rows: [['Лёгкие', 'lu', 'LU-1', 'BL-13'], ['Селезёнка', 'sp', 'LR-13', 'BL-20']] } } };
const fakeHkEn = { id: 'hecker', version: 1, book: 'Example original', chapter: 'Example', sections: [
  { n: 1, ch: 'Example chapter', title: 'Example section', blocks: [{ t: 'p', x: 'Example text.' }] },
  { n: 2, ch: 'The Channels', code: 'LU-9', title: 'LU-9 Example Name (Example)', blocks: [
    { t: 'img', f: 'h1.jpg', w: 300, h: 200 }, { t: 'h', x: 'Example subtitle' }, { t: 'p', x: 'Location: example.' },
    { t: 'tbl', rows: [['LU-9:', 'Example point.']] }] }] };
const logo = fs.readFileSync('assets/kungfuman-logo.png');
const browser = await chromium.launch();
async function shoot(name, path, { width = 390, height = 844, signedIn = true, after, init } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'ru-RU', timezoneId: 'Asia/Dushanbe' });
  if (init) await (Array.isArray(init) ? ctx.addInitScript(init[0], init[1]) : ctx.addInitScript(init));
  if (signedIn) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(session)]);
  await ctx.route(`https://${REF}.supabase.co/**`, async route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: session.user });
    if (u.pathname.startsWith('/auth/')) return route.fulfill({ json: session });
    if (u.pathname.startsWith('/rest/v1/rpc/patient_portal_v2')) return route.fulfill({ json: portalV2 });
    if (u.pathname.startsWith('/rest/v1/rpc/patient_slots')) return route.fulfill({ json: slots });
    if (u.pathname.startsWith('/rest/v1/rpc/patient_portal')) return route.fulfill({ json: portal });
    if (u.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: null });
    if (u.pathname.startsWith('/rest/v1/')) {
      const t = u.pathname.split('/')[3];
      if (route.request().method() !== 'GET') return route.fulfill({ json: [] });
      return route.fulfill({ json: tables[t] || [] });
    }
    if (u.pathname.startsWith('/storage/v1/object/library/')) {
      if (u.pathname.endsWith('book.json')) return route.fulfill({ json: u.pathname.includes('hecker/ru/') ? fakeHkRu : u.pathname.includes('hecker/en/') ? fakeHkEn : u.pathname.includes('acupressure') ? fakeAcu : fakeBook });
      return route.fulfill({ body: logo, contentType: 'image/png' });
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
//SKIP await shoot('01-home', '/index.html', { signedIn: false });
//SKIP await shoot('02-crm-list', '/crm/index.html');
//SKIP await shoot('03-crm-patient', '/crm/index.html', { after: click('.pat-row') });
//SKIP await shoot('04-crm-analytics', '/crm/index.html', { after: click('[data-nav=analytics]') });
//SKIP await shoot('05-crm-inbox', '/crm/index.html', { after: click('[data-nav=inbox]') });
//SKIP await shoot('06-crm-desktop', '/crm/index.html', { width: 1280, height: 800, after: click('.pat-row') });
//SKIP await shoot('07-crm-login', '/crm/index.html', { signedIn: false });
//SKIP await shoot('08-doctor-home', '/doctor/index.html');
//SKIP await shoot('09-doctor-history', '/doctor/index.html', { after: p => p.evaluate(() => showPage('history')) });
//SKIP await shoot('10-doctor-settings', '/doctor/index.html', { after: p => p.evaluate(() => showPage('settings')) });
//SKIP await shoot('11-patient', '/patient/index.html?t=tok0');
//SKIP await shoot('12-patient-bad', '/patient/index.html');
//SKIP await shoot('14-patient-oldlink', '/patient/index.html?id=p0', { signedIn: false });
//SKIP await shoot('15-patient-oldlink-staff', '/patient/index.html?id=p0');
//SKIP await shoot('16-lib-shelf', '/library/index.html');
//SKIP await shoot('16-lib-toc', '/library/index.html?book=molostov-ch5');
//SKIP await shoot('17-lib-points', '/library/index.html?book=molostov-ch5&pid=p0#71', { after: click('[data-id="s1-i2"] .chk') });
//SKIP await shoot('17-lib-section', '/library/index.html?book=molostov-ch5&pid=p0', { after: async p => { await p.evaluate(() => openSec(70)); await p.waitForTimeout(800); await p.click('[data-id="s1-i1"] .chk'); } });
//SKIP await shoot('21-lib-table', '/library/index.html?book=molostov-ch5#60');
//SKIP await shoot('20-pts-home', '/library/index.html?book=points');
//SKIP await shoot('20-pts-search', '/library/index.html?book=points', { after: async p => { await p.fill('#q', 'р5'); await p.waitForTimeout(600); } });
//SKIP await shoot('20-pts-card', '/library/index.html?book=points#p-P5', { height: 1400 });
//SKIP await shoot('20-pts-link', '/library/index.html?book=molostov-ch5#71', { after: async p => { await p.waitForTimeout(800); await p.click('.item.pt .num.ptl', { timeout: 5000 }); } });
//SKIP await shoot('18-lib-login', '/library/index.html', { signedIn: false });
//SKIP await shoot('19-doctor-results', '/doctor/index.html?patient_id=p0', { height: 3200, after: async p => { await p.evaluate(() => { renderResultsContent({ patient: 'Дилноза Каримова', date: '15.12.2026', results: [{meridian_id:1,reaction_time:3,organ:'Лёгкие',side:'Левая'},{meridian_id:2,reaction_time:7,organ:'Лёгкие',side:'Правая'},{meridian_id:3,reaction_time:9,organ:'Перикард',side:'Левая'},{meridian_id:4,reaction_time:6,organ:'Перикард',side:'Правая'},{meridian_id:5,reaction_time:15,organ:'Сердце',side:'Левая'},{meridian_id:6,reaction_time:7,organ:'Сердце',side:'Правая'},{meridian_id:7,reaction_time:7,organ:'Тонкая кишка',side:'Левая'},{meridian_id:8,reaction_time:3,organ:'Тонкая кишка',side:'Правая'},{meridian_id:9,reaction_time:10,organ:'Тройной обогреватель',side:'Левая'},{meridian_id:10,reaction_time:7,organ:'Тройной обогреватель',side:'Правая'},{meridian_id:11,reaction_time:5,organ:'Толстая кишка',side:'Левая'},{meridian_id:12,reaction_time:13,organ:'Толстая кишка',side:'Правая'},{meridian_id:13,reaction_time:3,organ:'Селезёнка',side:'Левая'},{meridian_id:14,reaction_time:7,organ:'Селезёнка',side:'Правая'},{meridian_id:15,reaction_time:9,organ:'Печень',side:'Левая'},{meridian_id:16,reaction_time:6,organ:'Печень',side:'Правая'},{meridian_id:17,reaction_time:15,organ:'Желудок',side:'Левая'},{meridian_id:18,reaction_time:7,organ:'Желудок',side:'Правая'},{meridian_id:19,reaction_time:7,organ:'Жёлчный пузырь',side:'Левая'},{meridian_id:20,reaction_time:3,organ:'Жёлчный пузырь',side:'Правая'},{meridian_id:21,reaction_time:10,organ:'Почки',side:'Левая'},{meridian_id:22,reaction_time:7,organ:'Почки',side:'Правая'},{meridian_id:23,reaction_time:5,organ:'Мочевой пузырь',side:'Левая'},{meridian_id:24,reaction_time:13,organ:'Мочевой пузырь',side:'Правая'}], analysis: { excess: ['Лёгкие (Левая)', 'Лёгкие (Правая)'], deficiency: ['Почки (Правая)'], severe: ['Печень (Левая)'] } }, document.getElementById('results-content')); openModal('results-modal'); }); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('.bk-card').scrollIntoView()); } });
//SKIP await shoot('31-hk-shelf', '/library/index.html', { height: 1300 });
//SKIP await shoot('32-hk-ru-toc', '/library/index.html?book=hecker-ru');
//SKIP await shoot('33-hk-ru-sec', '/library/index.html?book=hecker-ru&pid=p0#1', { height: 1100 });
//SKIP await shoot('34-hk-ru-treat', '/library/index.html?book=hecker-ru&pid=p0#2', { after: click('[data-id="i1"] .chk') });
//SKIP await shoot('35-hk-ak', '/library/index.html?book=hecker-ru&ak=0&pid=p0');
//SKIP await shoot('36-hk-link', '/library/index.html?book=hecker-ru#2', { height: 1100, after: async p => { await p.click('.item.pt .num.ptl', { timeout: 5000 }); await p.waitForTimeout(2000); } });
//SKIP await shoot('37-hk-en-toc', '/library/index.html?book=hecker');
const hkState = ([k, v]) => localStorage.setItem(k, v);
await shoot('38-hk-tool-syn', '/library/index.html?book=hecker-ru&pid=p0#4', { height: 1400, init: [hkState, ['hk_tool_hecker-ru_syn', JSON.stringify({ f: { b1: 1, p1: 1 }, syn: 's1' })]] });
await shoot('39-hk-tool-pain', '/library/index.html?book=hecker-ru&pid=p0#5', { height: 2200, init: [hkState, ['hk_tool_hecker-ru_pain', JSON.stringify({ q: { 0: 'a', 1: 'a', 2: 'a' }, reg: '0', loc: { 0: 1 }, fac: { 'холод': 1 }, stg: { qi: 1 } })]] });
await shoot('40-hk-tool-int', '/library/index.html?book=hecker-ru&pid=p0#6', { height: 2600, init: [hkState, ['hk_tool_hecker-ru_int', JSON.stringify({ ex: { 0: 'b', 1: 'b' }, hc: { 0: 'b' }, org: 'sp', base: 1, syn: 's2' })]] });
await shoot('41-hk-tool-psy', '/library/index.html?book=hecker-ru&pid=p0#7', { height: 1400, init: [hkState, ['hk_tool_hecker-ru_psy', JSON.stringify({ c: { '0d0': 1, '0s0': 1 }, net: { 0: 1 } })]] });
await shoot('42-hk-tool-palp', '/library/index.html?book=hecker-ru&pid=p0#8', { height: 1400, init: [hkState, ['hk_tool_hecker-ru_palp', JSON.stringify({ t: { '0m': 1 } })]] });
await shoot('44-hk-ru-toc-fold', '/library/index.html?book=hecker-ru', { height: 2400 });
await shoot('45-hk-ru-point', '/library/index.html?book=hecker-ru#9', { height: 1100 });
await shoot('46-hk-ru-ptlink', '/library/index.html?book=hecker-ru#2', { height: 1100, after: async p => { await p.click('.item.pt .num.ptl', { timeout: 5000 }); await p.waitForTimeout(1500); } });
await shoot('43-hk-tool-click', '/library/index.html?book=hecker-ru&pid=p0#4', { height: 1400, after: async p => { await p.click('.opt >> text=бледный', { timeout: 5000 }); await p.click('.opt >> text=Выбрать этот синдром', { timeout: 5000 }); await p.waitForTimeout(500); } });
//SKIP await shoot('22-crm-today', '/crm/index.html', { height: 1400, after: click('[data-nav=today]') });
//SKIP await shoot('23-crm-plan', '/crm/index.html', { height: 2000, after: async p => { await p.click('.pat-row'); await p.evaluate(() => setTab('plan')); } });
//SKIP await shoot('24-crm-send', '/crm/index.html', { height: 1200, after: async p => { await p.click('.pat-row'); await p.evaluate(() => openSendCab('p0')); await p.waitForTimeout(2500); } });
//SKIP await shoot('25-crm-session', '/crm/index.html', { height: 1100, after: async p => { await p.click('.pat-row'); await p.evaluate(() => openSessMod('p0')); } });
//SKIP await shoot('26-crm-settings', '/crm/index.html', { height: 1200, after: async p => { await p.click('[data-nav=today]'); await p.evaluate(() => openBookSettings()); } });
//SKIP await shoot('27-crm-sessions-tab', '/crm/index.html', { after: async p => { await p.click('.pat-row'); await p.evaluate(() => setTab('sessions')); } });
//SKIP await shoot('28-cabinet', '/patient/index.html?t=tok0', { height: 4200, signedIn: false, after: async p => { await p.waitForTimeout(1500); } });
//SKIP await shoot('29-cabinet-tj', '/patient/index.html?t=tok0', { height: 1800, signedIn: false, init: () => localStorage.setItem('cabinet_lang', 'tg') });
//SKIP await shoot('30-crm-desktop-today', '/crm/index.html', { width: 1280, height: 900, after: click('[data-nav=today]') });
await browser.close();
