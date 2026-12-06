// Controllo dell'impaginazione su telefoni piccoli e grandi, orizzontale, tablet e computer:
// nessuna pagina deve scorrere in orizzontale e la barra di navigazione deve stare in basso (telefono/tablet) o a
// sinistra (≥ 1024 px). Con SHOT_DIR salva anche gli screenshot per il controllo a occhio.
// Uso: node tests/e2e/layout.e2e.mjs        (prerequisiti come security.e2e.mjs)
import assert from 'node:assert/strict';
import { connectBrowser, sleep } from './cdp.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:8765/FinanzAi/';
const SHOT = process.env.SHOT_DIR;
const browser = await connectBrowser();

const pad = n => String(n).padStart(2, '0');
const now = new Date();
const daysAgo = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
let i = 0;
const tx = (d, amount, category, title, type = 'expense') => ({ id: `l-${++i}`, type, amount, currency: 'EUR', category, date: daysAgo(d), title,
  notes: '', isRecurring: title === 'Affitto' || title === 'Stipendio', recurringId: title === 'Affitto' ? 'r-aff' : title === 'Stipendio' ? 'r-st' : null, profileId: 'default' });
const txs = [];
for (let m = 0; m < 5; m++) {
  txs.push(tx(m * 30 + 3, 1850, 'stipendio', 'Stipendio', 'income'), tx(m * 30 + 4, 750, 'casa', 'Affitto'));
  for (let k = 0; k < 9; k++) txs.push(tx(m * 30 + ((k * 3) % 28), [45, 12.5, 3.2, 60, 25, 8.9, 120, 33, 2.5][k], ['spesa', 'ristorante', 'ristorante', 'spesa', 'svago', 'trasporti', 'shopping', 'spesa', 'ristorante'][k],
    ['Esselunga', 'Pizzeria Da Enzo', 'Caffè', 'Lidl', 'Cinema', 'ATM', 'Zara', 'Carrefour', 'Bar Centrale'][k]));
}
const rules = [{ id: 'r-net', type: 'expense', amount: 13.99, title: 'Netflix', category: 'abbonamenti', notes: '', frequency: 'monthly', interval: 1,
  startDate: daysAgo(-5), autoAdd: true, active: true, lastDate: null, createdAt: new Date().toISOString() }];

const VIEWPORTS = [
  ['se', 320, 568, true], ['iphone-mini', 375, 667, true], ['iphone', 390, 844, true], ['iphone-max', 430, 932, true],
  ['landscape', 844, 390, true], ['ipad', 768, 1024, true], ['ipad-land', 1024, 768, true], ['desktop', 1440, 900, false],
];
const PAGES = ['dashboard', 'trends', 'recurring', 'add-transaction', 'settings', 'insights'];
const problems = [];

try {
  for (const theme of ['light', 'dark']) {
    const p = await browser.newPage('layout-' + theme);
    await p.goto(BASE + 'manifest.webmanifest');
    await p.eval(`localStorage.clear(); localStorage.setItem('finanzai_onboarded','1'); localStorage.setItem('finanzai_seeded','1');
      localStorage.setItem('finanzai_theme', '${theme}'); localStorage.setItem('finanzai_web_login_dismissed','1');
      localStorage.setItem('finanzai_last_backup', new Date().toISOString());
      localStorage.setItem('finanzai_transactions', ${JSON.stringify(JSON.stringify(txs))});
      localStorage.setItem('finanzai_recurring', ${JSON.stringify(JSON.stringify(rules))}); true`);
    for (const [name, w, h, mobile] of VIEWPORTS) {
      if (theme === 'dark' && !['iphone', 'desktop'].includes(name)) continue;
      await p.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      for (const page of PAGES) {
        await p.goto(BASE + 'tabs/' + page);
        await p.waitFor(`!!document.querySelector('ion-tab-bar')`, 20000, 'barra');
        await sleep(900);
        // scorrimento orizzontale: documento e contenuto della pagina attiva
        const over = await p.eval(`(() => {
          const out = [];
          if (document.documentElement.scrollWidth > innerWidth + 1) out.push('documento ' + document.documentElement.scrollWidth);
          const page = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')].pop();
          const content = page?.querySelector('ion-content');
          const sc = content?.shadowRoot?.querySelector('.inner-scroll');
          if (sc && sc.scrollWidth > sc.clientWidth + 1) {
            // chi sborda?
            const r = content.getBoundingClientRect();
            const wide = [...page.querySelectorAll('ion-content *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > r.right + 1 && !e.closest('.filter-chips, .an-kinds'); })
              .slice(0, 3).map(e => e.tagName.toLowerCase() + '.' + [...e.classList].slice(0, 2).join('.'));
            out.push('contenuto ' + sc.scrollWidth + '>' + sc.clientWidth + ' ' + wide.join(' '));
          }
          return out;
        })()`);
        if (over.length) problems.push(`${theme} ${name} ${page}: ${over.join('; ')}`);
        if (SHOT) await p.screenshot(`${SHOT}/${theme}-${name}-${page}.png`);
      }
      const bar = await p.eval(`(() => { const b = document.querySelector('ion-tab-bar').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
      if (w >= 1024) assert.ok(bar.x === 0 && bar.h > h * 0.9 && bar.w < 120, `${name}: barra laterale ${JSON.stringify(bar)}`);
      else assert.ok(bar.y > h * 0.75 && bar.w >= w * 0.9 - 1, `${name}: barra in basso ${JSON.stringify(bar)}`);
    }
    const ex = p.logs.filter(l => l.startsWith('ECCEZIONE'));
    assert.deepEqual(ex, [], 'eccezioni ' + theme);
  }
  assert.deepEqual(problems, []);
  console.log(`ok impaginazione: ${PAGES.length} pagine × ${VIEWPORTS.length} schermi (chiaro) + 2 (scuro), nessuno scorrimento orizzontale, barra al posto giusto`);
  console.log('\nTUTTO OK');
} catch (e) {
  console.error('FALLITO:', e.message);
  if (problems.length) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  browser.close();
}
