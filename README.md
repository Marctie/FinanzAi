# FinanzAI

App di finanza personale (Angular 20 + Ionic 8 + Capacitor 8) per **Android** (Play Store, `com.finanzai.app`) e come
**web app installabile su iPhone** (PWA su GitHub Pages: https://marctie.github.io/FinanzAi/).

**Versione attuale: 1.6.1** (Android versionCode 10) · storico in [docs/CHATLOG.md](docs/CHATLOG.md) ·
**manuale d'uso** in [docs/MANUALE.md](docs/MANUALE.md) · stato in [docs/STATO_PUBBLICAZIONE.md](docs/STATO_PUBBLICAZIONE.md)

## Funzioni

- Movimenti, budget, obiettivi, categorie personalizzate, statistiche e suggerimenti calcolati sul dispositivo.
- **Dati finanziari solo sul dispositivo e cifrati** (AES-256-GCM), anche con l'account. **Blocco con PIN o password**
  (che protegge la chiave dei dati), blocco automatico, schermo di privacy in background, **importi nascosti**.
- **Spese in valuta estera** (1.3.0): si sceglie la valuta accanto all'importo (GBP, USD, CHF…), conversione in euro con
  il cambio ufficiale BCE del giorno della spesa (api.frankfurter.dev: si inviano solo sigla e data), cambio modificabile a
  mano, ultima valuta ricordata, cambi salvati cifrati sul telefono per l'uso offline. Importi dell'app sempre in euro;
  sulla spesa `original: { amount, currency, rate, rateDate, manual? }`. Logica in `core/currency.ts` e `services/fx.service.ts`.
- **Analisi** (1.4.0, `pages/insights`): periodi mese / 3 mesi / 6 mesi / anno / tutto con frecce, confronto con il
  periodo precedente (stessi giorni se in corso, solo se coperto dai dati), spesa cumulata del mese contro il mese prima,
  andamento mensile con saldo, categorie a ciambella o a barre con variazione, calendario giorno per giorno, media per
  giorno della settimana, dove spendi di più (titoli raggruppati), spese più grandi, valute estere, metodi di pagamento.
  Calcoli puri in `core/analytics.ts`, colori e assi dei grafici in `core/chart-theme.ts`, stili in `theme/analytics.scss`.
  **Scheda categoria** (`components/category-detail`): 12 mesi con media, dove spendi, ultimi movimenti.
- **Categorie personalizzabili** (1.4.0): anche le predefinite (nome, icona, colore, parole chiave; salvate come
  "modifiche" nello stesso elenco cifrato delle personalizzate, quindi compatibili con i backup), nascoste nella scelta,
  unione di due categorie e spostamento dei movimenti quando se ne elimina una (`services/category-editor.service.ts`,
  `StorageService.reassignCategory`). **Home personalizzabile** (sezioni visibili, andamento 6/12 mesi).
- **Movimenti ricorrenti** (1.5.0, `core/recurring.ts`, `services/recurring.service.ts`, `pages/recurring`): regole
  mensili/settimanali/annuali ogni N periodi, ultimo giorno del mese, fine per data o numero di volte, automatiche (si
  registrano all'apertura, anche in ritardo) o da confermare (in Home, con importo modificabile, o da saltare). Ogni
  scadenza genera il movimento `rec-<regola>-<data>`: mai doppioni. "Ripeti ogni mese" dal modulo del movimento,
  ricorrenze riconosciute dallo storico (`detectCandidates`), regole cifrate (`finanzai_recurring`) e nei backup.
- **Andamento per giorno / settimana / mese / anno** (1.5.0, `pages/trends`, `buckets`/`sideStats`/… in `core/analytics.ts`):
  entrate e uscite separate, medie e mediane (senza contare i periodi prima del primo movimento), record, periodi senza
  spese, saldo e cumulato, dettaglio di ogni periodo, fisse/variabili, fasce di importo, abitudini, proiezione dell'anno.
- **Stima di fine mese** (1.5.0, `core/forecast.ts`, `components/month-forecast`): fisse in arrivo (regole + ricorrenti del
  mese scorso), ritmo delle variabili pesato tra mese in corso e media dei 3 mesi prima, spese eccezionali fuori dal
  ritmo, intervallo, ritmo rispetto al solito, quanto si può spendere al giorno.
- **Suggerimento della categoria** (1.5.0, `core/category-match.ts`): titolo + note, storico dell'utente (stesso negozio
  e parole già usate), parole chiave come parole intere con plurali; tre proposte con il motivo; la scelta manuale non
  viene più sovrascritta.
- **Passaggio tra dispositivi** (1.5.0, `services/relay.service.ts`): il computer manda al dispositivo principale (iPhone)
  i movimenti aggiunti/modificati/eliminati, cifrati con una password di passaggio (PBKDF2 con sale legato all'account →
  AES-GCM); il principale li applica e svuota la casella. Copia completa principale → computer, cancellata appena
  ricevuta. Nessuna tabella nuova: campo `relay` della riga `personal_data`, scritto con controllo di versione
  (`mutateCloudDoc`) insieme al backup sul cloud senza che si cancellino a vicenda.
- **Web e schermi** (1.5.0): accesso visibile dal web (icona account in Home, invito finché non si accede, "Hai già un
  account?" nella presentazione); barra laterale da 1024 px, Home e analisi su più colonne, telefoni piccoli, orizzontale
  con notch, modali centrate su tablet/computer, stati hover, stampa (`theme/responsive.scss`, `theme/features.scss`).
  Promemoria di backup in Home e "Dove sono i miei dati?" in Altro.
- **Inserimento massivo** (1.6.0, `core/bulk-import.ts`, `components/bulk-import`, Altro → Backup e dati): testo
  incollato o file CSV/TXT/JSON, intestazione riconosciuta in qualsiasi ordine, date e importi all'italiana, valuta per
  colonna/simbolo/predefinita con cambio BCE del giorno o colonna "cambio", categorie per nome o suggerite, anteprima per
  giorno e per categoria, doppioni esclusi, id stabili `imp-…`; i movimenti vengono aggiunti (con backup automatico).
- **Riepilogo degli inserimenti** (1.6.0, `core/insert-summary.ts`, `NotificationService.announce`): dopo inserimento
  massivo, arrivi dal passaggio e ricorrenze automatiche, avviso in app sempre e notifica di sistema se permessa
  (service worker sul web/iPhone, notifica locale su Android). Card delle spese estere: importo in valuta, € sotto.
- **Backup cifrati con password**: su file (su iPhone "Salva su File") e, con l'account, **sul cloud solo su richiesta**
  e cifrati end-to-end (il server riceve solo dati illeggibili).
- **Account facoltativo** (Supabase Auth) su web e Android, con **codice di recupero** della password (non serve email).
  Serve per wallet condivisi, carte condivise e backup sul cloud.
- **Wallet condivisi** con codice invito: chi ha pagato, importo, suddivisione in parti uguali / percentuale / importi,
  saldi e "chi deve a chi" con il minor numero di passaggi, rimborsi ("Saldato").
- **Carte fedeltà**: personali o condivise con un wallet, mostrate alla cassa con codice a barre/QR, scansione con la
  fotocamera (ML Kit su Android, zxing su web/iPhone).
- **Notifiche**: promemoria giornalieri all'orario scelto (pagamenti ricorrenti, budget quasi esaurito, obiettivi in
  scadenza) e avvisi quando un altro membro aggiunge/modifica spese o condivide carte. Android: notifiche locali;
  web/iPhone: Web Push (VAPID); dentro l'app: avviso a comparsa.
- **Importazione da Money Manager** (`.mmbackup`): Altro → Backup e dati → "Importa da Money Manager". Il file viene
  aperto sul dispositivo (fflate + sql.js/WebAssembly, caricati solo quando servono), con anteprima e abbinamento delle
  categorie modificabile; i movimenti vengono aggiunti (id stabili `mm-…`, nessun doppione reimportando), i limiti di
  categoria diventano budget e i pagamenti periodici movimenti ricorrenti. Logica in `src/app/core/mmbackup.ts`.
- **Telemetria senza contenuti** + **bot Telegram per l'amministratore** (`Bot Telegram/FinanzAIBot`).

## Stato dei lavori

| Fase | Contenuto | Stato |
|---|---|---|
| 0 | Pulizia repo e cronologia, cartella segreti | ✅ |
| 1 | PWA per iPhone + deploy GitHub Pages | ✅ |
| 2 | Supabase: account, schema, RLS, codice di recupero | ✅ |
| 3 | Sincronizzazione offline-first | ✅ |
| 4 | Wallet condivisi + carte fedeltà | ✅ |
| 5 | Notifiche (push web, locali Android, in app) | ✅ |
| 6 | Telemetria | ✅ |
| 7 | Bot Telegram amministratore | ✅ |
| 8 | Test E2E, privacy policy, Sicurezza dei dati | ✅ |
| 9 | 1.2.0: dati solo locali e cifrati, PIN, backup cifrati, CSP, nuovo design per iPhone | ✅ |
| 10 | 1.3.0: spese in valuta estera con cambio BCE | ✅ |
| 11 | 1.4.0: Analisi completa, scheda categoria, categorie e Home personalizzabili | ✅ |
| 12 | 1.5.0: ricorrenti, andamento per periodo, stima del mese, categorie da note e storico, passaggio web → iPhone, layout per ogni schermo | ✅ |
| 13 | 1.6.0: inserimento massivo (anche in valuta), riepilogo/notifica a ogni inserimento, card in valuta originale | ✅ |

## Struttura

```
src/app/
  core/            crypto.util.ts (AES-GCM, PBKDF2), secure-store.ts (archivio cifrato), lock-screen.ts (PIN),
                   theme.util.ts, pin.util.ts, merge.util.ts (unione a tre vie), balances.util.ts (saldi)
  notifications/   planner.ts  ← UNICO planner delle notifiche, copiato nelle Edge Functions dal deploy
  services/        auth, sync (wallet + backup cloud), security, backup, wallet, notification, telemetry, storage, …
  components/      auth, recovery-code, expense-form, loyalty-card-form/-view, barcode, pipes/money …
  pages/shared/    scheda "Condivisi" (wallet + carte) e dettaglio wallet
src/sw.js          service worker (cache offline + notifiche push), solo web
supabase/          schema.sql (tabelle, RLS, funzioni, recupero, telemetria), cron.sql, functions/
scripts/           apply-schema, deploy-functions, bump-version, harden-web (CSP), env (legge keystore-privato/secrets.env)
tests/             logic/mmbackup/crypto/analytics/recurring.test.mts (unità), e2e/ (web, sicurezza, barra, analisi, valute, 1.5.0, impaginazione, passaggio, Android, cleanup)
android/           progetto nativo Capacitor
docs/              CHATLOG, guida e stato pubblicazione Play, sicurezza dei dati
keystore-privato/  ESCLUSA DA GIT: keystore di firma e tutti i segreti
```

## Dove stanno i dati

| Dove | Cosa | Chi lo vede |
|---|---|---|
| `localStorage` (`finanzai_*`), **cifrato** (`enc1:…`) | movimenti, budget, obiettivi, categorie, carte personali, backup automatico, cache dei wallet, sessione dell'account | solo il dispositivo (con il PIN: solo chi conosce il PIN) |
| IndexedDB `finanzai-vault` | chiave AES **non esportabile** (solo senza PIN) | nessuno: il codice può usarla ma non leggerla |
| `personal_data` (1 riga per utente) | **solo su richiesta**: busta `{encrypted, payload}` del backup (password di backup) e/o `relay: {check, items[], snapshot}` del passaggio tra dispositivi (password di passaggio; `items` e `snapshot` cancellati appena ricevuti) | solo l'utente (RLS), e comunque illeggibile senza password |
| `wallets` (documento JSON `{expenses, loyaltyCards}` con `version`) + `wallet_members` | spese e carte condivise | solo i membri (RLS) |
| `user_settings` | preferenze (tema, valuta, notifiche, orario, fuso) | solo l'utente |
| `profiles` | nome visibile agli altri membri | solo l'utente (gli altri lo vedono tramite `wallet_members`) |
| `push_subscriptions` | iscrizioni Web Push | solo l'utente |
| `recovery_codes`, `recovery_attempts` | hash del codice di recupero, tentativi | nessun client (solo funzioni server) |
| `app_events` | telemetria | i client possono **solo inserire** |

Fino alla 1.1.2 i dati personali si sincronizzavano da soli (`DocSync` su `personal_data`). Dalla **1.2.0** no: i
vecchi backup in chiaro vengono segnalati in Impostazioni (da sostituire con uno cifrato o da eliminare) e le copie
locali di sincronizzazione (`finanzai_sync_*`) vengono cancellate all'avvio. All'uscita dall'account i dati personali
restano sul dispositivo; si cancellano solo la cache dei wallet e l'iscrizione alle notifiche. I promemoria del server
(`daily-reminders`) non vedono più budget e ricorrenze: vengono calcolati sul telefono all'apertura dell'app.

**Wallet condivisi** (`DocSync`): a ogni modifica, al ritorno online, alla riapertura e su evento Realtime si leggono
server e "base" (ultima versione sincronizzata dal dispositivo, cifrata in locale), si uniscono con `mergeDoc` (per
elemento e poi per campo; stesso campo cambiato da entrambe le parti → vince `updatedAt` più recente) e si salva con
`update … where version = N` → `N+1`. Se nel frattempo qualcuno ha salvato, si ripete (max 5 volte).

## Sicurezza (dalla 1.2.0)

- **Archivio cifrato** (`core/secure-store.ts`): API sincrona come `localStorage` (copia decifrata in memoria caricata
  all'avvio), scritture cifrate AES-GCM in coda, nome della chiave legato al dato (AAD). Migrazione automatica dei dati
  in chiaro delle versioni precedenti. Se la chiave manca, i valori illeggibili non vengono sovrascritti in silenzio.
- **PIN (6 cifre) o password**: chiave casuale avvolta con PBKDF2-SHA256 a 600.000 iterazioni. Lo sblocco avviene
  **prima dell'avvio di Angular** (`main.ts`): senza PIN l'app non si carica. PIN troppo facili rifiutati; dal 5°
  errore attese crescenti (30 s → 15 min). Blocco automatico (subito / 1 / 5 / 15 min in background) e schermo di
  privacy nel selettore delle app. PIN dimenticato: si può solo cancellare e ripartire da un backup.
- **Backup**: file `{encrypted, payload}` (busta `finanzai-aes-gcm-v1`, PBKDF2 600k) e backup sul cloud con la stessa
  busta; i backup in chiaro delle versioni precedenti restano importabili. CSV solo dopo conferma (avviso "non cifrato",
  protezione dalle formule nei fogli di calcolo).
- **Web**: Content-Security-Policy (`scripts/harden-web.mjs`, applicata da `npm run build:web` e dal workflow): solo
  codice dell'app, connessioni solo verso il sito, Supabase e il servizio dei cambi BCE, niente `eval` (solo `wasm-unsafe-eval` per sql.js),
  `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`, `Referrer-Policy: no-referrer`.
  `navigator.storage.persist()` chiede al browser di non svuotare l'archivio.
- **Limiti noti**: un PIN a 6 cifre ferma chi ha in mano il telefono o una copia dei file, non un attacco offline con
  molta potenza di calcolo: per la massima sicurezza usare la **password**. Su iPhone la web app perde i dati se si
  rimuove l'icona dalla schermata Home o si cancellano i dati dei siti in Safari: tenere un backup cifrato.

## Account e recupero password (senza SMTP)

- Registrazione attiva subito (`mailer_autoconfirm`), password minima 8 caratteri.
- Al **primo accesso** l'app genera un **codice di recupero** (16 caratteri, `XXXX-XXXX-XXXX-XXXX`), mostrato una sola
  volta e salvato solo come hash bcrypt. Se ne può generare uno nuovo da Impostazioni → Account.
- "Password dimenticata?": email + codice + nuova password → Edge Function `recover-password` (max 5 errori/ora per
  email, stessa risposta per email inesistente o codice sbagliato) → nuovo codice mostrato all'utente.
- Elimina account: `delete_my_account()` esce da tutti i wallet (eliminando quelli rimasti vuoti) e cancella l'utente.

## Notifiche

- Permesso chiesto **solo dal tocco** dell'utente (pulsante "Attiva le notifiche" o interruttore), come iOS esige;
  l'interruttore è acceso solo se preferenza attiva **e** permesso di sistema concesso; su iPhone senza app nella
  schermata Home viene spiegato come installarla (iOS 16.4+).
- **Planner unico** `src/app/notifications/planner.ts`: usato da app (Android e riepilogo web) e, copiato da
  `scripts/deploy-functions.mjs`, dalle Edge Functions `daily-reminders` e `notify-expense`.
- Android (`@capacitor/local-notifications` 8): canali "Promemoria" e "Wallet condivisi", icona `ic_stat_notify`,
  promemoria pianificati per 30 giorni, **sempre `isExactNotification: false`** (con `true` il plugin apre le impostazioni
  di sistema e la chiamata resta bloccata).
- Web Push: chiavi VAPID (pubblica in `environment`, privata solo nei segreti delle funzioni); `daily-reminders` è
  chiamata da **pg_cron ogni 15 minuti** con `x-cron-secret` letto dal **Vault**, invia all'orario scelto nel fuso
  dell'utente una volta al giorno; `notify-expense` avvisa gli altri membri rispettando le loro preferenze;
  `push-test` per la prova.

## Telemetria e bot

- `TelemetryService`: azioni (login, nuovo utente, wallet creato/entrato, spesa aggiunta/modificata/eliminata, carte,
  notifiche…) **senza contenuti** (mai importi, descrizioni, nomi, numeri di carte, codici, email) e **tutti gli
  errori** (ErrorHandler globale, `window.onerror`, promesse non gestite, `console.error`, errori di sincronizzazione).
- Le build provate in locale (`localhost` sul web) non inviano telemetria (per i test: `localStorage.finanzai_telemetry_local = '1'`).
- Dopo un nuovo deploy, un `ChunkLoadError` (pezzo di codice della versione precedente) ricarica la pagina una volta.
- Coda locale `telemetry_queue` → tabella `app_events` (solo INSERT per i client). Il nome utente lo aggiunge il
  **trigger** `telemetry_before_insert`; l'evento `nuovo_utente` lo crea un trigger su `auth.users`.
- ID dispositivo: **ID casuale per installazione** (`telemetry_device`), nessun ID hardware o pubblicitario.
- Bot `Bot Telegram/FinanzAIBot` (vedi il suo README): legge `app_events` ogni 15 s con la chiave segreta, risponde
  solo all'amministratore, notifica dedicata per ogni nuovo utente, coda durevole se spento. Registrato nel Bot
  Control Center.

## Segreti

Mai nel repository. Tutto in `keystore-privato/` (ignorata da git):
- `finanzai-release.jks`, `.keystore-credentials.txt` – firma Android (riferita da `android/keystore.properties`, ignorato);
- `secrets.env` – `SUPABASE_ACCESS_TOKEN`, chiavi del progetto (`SUPABASE_SECRET_KEY`, `SERVICE_ROLE`), `VAPID_*`,
  `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`.

Nel codice ci sono solo valori pubblici per definizione (URL del progetto, chiave *publishable*, chiave VAPID pubblica).

## Comandi

```powershell
npm ci
npm start                          # sviluppo
npm run build:web                  # build web, base /FinanzAi/ + CSP  (DA POWERSHELL: Git Bash storpia --base-href)
npm run build:android              # build Android, base /  + npx cap sync android
npm run version:patch              # nuova versione (package, app, versionName, versionCode+1) — a ogni intervento
npm run db:apply                   # applica supabase/schema.sql + configurazione Auth
npm run deploy:functions           # copia il planner, imposta i segreti, pubblica le Edge Functions, pianifica pg_cron
npm run test:logic                 # test di unità (unione, saldi, import Money Manager, cifratura e PIN)
```

Build Android in locale (Gradle non supporta il JDK 25 di sistema):
```powershell
$env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr"
cd android; .\gradlew.bat bundleRelease assembleRelease    # AAB per il Play Store + APK firmato
```

### Test E2E reali

- **Web** (Edge headless + CDP, due utenti in contesti isolati): `npm run build:web`, poi
  `node tests/e2e/serve.mjs www 8765`, Edge con `--headless=new --remote-debugging-port=9333`, e
  `node tests/e2e/web.e2e.mjs` (registrazione + codice, wallet + invito, spese e saldi, avviso in tempo reale,
  carte, offline + unione, dati personali, recupero password, telemetria senza contenuti).
- **Android** (emulatore + DevTools della WebView, APK di debug): `node tests/e2e/android.e2e.mjs <invito> <email> <password>`
  (registrazione, ingresso nel wallet, permesso notifiche dopo il tocco, notifica di prova, promemoria pianificati,
  notifica in background per una spesa di un altro membro).
- **Sicurezza** (solo locale, nessun account): `node tests/e2e/security.e2e.mjs` (migrazione dei dati in chiaro,
  tema, importi nascosti, PIN con riavvio e PIN sbagliato, backup cifrato da file, CSP senza violazioni).
- **Barra in basso**: `node tests/e2e/tabs.e2e.mjs`.
- **Analisi e categorie**: `node tests/e2e/analytics.e2e.mjs` (periodi, confronti, scheda categoria, rinomina/nascondi/unisci,
  Home personalizzata, dati sempre cifrati, nessun errore).
- **Valute**: `node tests/e2e/fx.e2e.mjs` (sterline con cambio BCE, cambio manuale, valuta ricordata, offline, CSP).
- **Funzioni 1.5.0** (solo locale): `node tests/e2e/features15.e2e.mjs` (accesso dal web, categoria da note e storico,
  "Ripeti ogni mese", ricorrenze automatiche e da confermare senza doppioni, andamento nelle 4 granularità, stima, promemoria backup).
- **Impaginazione**: `node tests/e2e/layout.e2e.mjs` (6 pagine × 8 schermi da 320 px a 1440 px, chiaro e scuro: niente
  scorrimento orizzontale, barra in basso o laterale; con `SHOT_DIR=…` salva gli screenshot).
- **Inserimento massivo**: `node tests/e2e/bulk.e2e.mjs` (sterline al cambio BCE, anteprima per giorno, categoria creata,
  righe scartate, doppioni, riepilogo); con `BULK_FILE=percorso.csv` prova anche un file vero (mai nel repository).
- **Passaggio tra dispositivi** (Supabase reale, senza segreti): `node tests/e2e/relay.e2e.mjs` (due dispositivi dello
  stesso account, password sbagliata rifiutata, copia e casella cancellate dal cloud dopo la consegna, convivenza con il
  backup sul cloud; l'account di prova si elimina da solo).
- Alla fine: `npm run test:cleanup` cancella gli utenti `@example.org`, i loro wallet ed eventi.

## Web app per iPhone (PWA)

Su iPhone: apri https://marctie.github.io/FinanzAi/ in **Safari** → Condividi → **Aggiungi a schermata Home**.
Manifest con `display: standalone` e percorsi relativi, icone normali e *maskable*, `apple-touch-icon` 180 px senza
trasparenza, meta `apple-mobile-web-app-*`, `viewport-fit=cover` e variabili `--ion-safe-area-*` su
`env(safe-area-inset-*)`. Il service worker (`src/sw.js`) è registrato solo se `!Capacitor.isNativePlatform()`.
Deploy automatico con `.github/workflows/pages.yml` a ogni push su `main`.
