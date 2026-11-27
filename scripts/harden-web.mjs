// Rinforza la build WEB (GitHub Pages / PWA per iPhone) dopo `ng build`:
// - Content-Security-Policy: il browser esegue SOLO il codice dell'app (niente script iniettati da terzi, niente
//   eval) e l'app può parlare SOLO con il proprio sito e con il progetto Supabase. È la difesa principale contro il
//   furto di dati via script malevoli (XSS): anche se un testo riuscisse a diventare codice, non potrebbe né partire
//   né spedire i dati altrove.
// - Referrer-Policy: nessun indirizzo dell'app viene passato ad altri siti.
// GitHub Pages non permette intestazioni HTTP personalizzate: si usano i meta tag equivalenti.
//
// Uso: node scripts/harden-web.mjs [cartella-build]      (predefinita: www)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './env.mjs';

const out = join(ROOT, process.argv[2] ?? 'www');
const env = readFileSync(join(ROOT, 'src', 'environments', 'environment.prod.ts'), 'utf8');
const supabase = /url:\s*'(https:\/\/[a-z0-9-]+\.supabase\.co)'/.exec(env)?.[1];
if (!supabase) { console.error('URL Supabase non trovato in environment.prod.ts'); process.exit(1); }
const wss = supabase.replace('https://', 'wss://');

const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",          // wasm: solo per sql.js (importazione Money Manager)
  "style-src 'self' 'unsafe-inline'",               // Ionic e Angular impostano stili in linea
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabase} ${wss} https://api.frankfurter.dev`,   // cambi BCE (solo sigla valuta e data)
  "media-src 'self' blob: mediastream:",            // fotocamera per la scansione delle carte
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const tags = [
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<meta name="referrer" content="no-referrer">',
].join('\n  ');

const file = join(out, 'index.html');
let html = readFileSync(file, 'utf8');
if (html.includes('Content-Security-Policy')) { console.log('CSP già presente'); process.exit(0); }
// Subito dopo <meta charset>: deve venire prima di qualsiasi script o stile.
html = html.replace(/(<meta charset="utf-8"\s*\/?>)/i, `$1\n  ${tags}`);
if (!html.includes('Content-Security-Policy')) { console.error('Impossibile inserire la CSP'); process.exit(1); }
if (/\sonload=|\sonerror=|<script>(?!\s*<\/script>)/i.test(html)) {
  console.error('ATTENZIONE: index.html contiene script/gestori in linea che la CSP bloccherebbe'); process.exit(1);
}
writeFileSync(file, html);
console.log('CSP applicata a', file);
