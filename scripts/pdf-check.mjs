// Builds the patient PDF report in a phone-sized headless Chrome and saves it, so CI can check it isn't blank.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:8080';
const out = process.argv[3] || 'report.pdf';
const browser = await chromium.launch();
// a short viewport, like the app's WebView, so clipping below the screen shows up in the check
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 640 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(base + '/doctor/index.html', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const uri = await page.evaluate(async () => {
  const results = MERIDIANS.map((m, i) => ({ meridian_id: m.id, reaction_time: [3, 6, 14, 22, 9][i % 5] + (i % 3) * 0.4, organ: m.organ, side: m.side }));
  const session = { id: 1, patient: 'Проверка', date: '15.12.2026, 09:00:00', results, analysis: analyzeResults(results) };
  return await buildReportPdf(session, 'check.pdf', 'datauristring');
});
fs.writeFileSync(out, Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
await browser.close();
