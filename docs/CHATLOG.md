# Cronologia lavoro — FinanzAI

## 2026-08-25 — Sessione 1: analisi iniziale e fix critici

**Contesto**: richiesta di completare l'app FinanzAI (gestione finanze personali, Ionic/Angular/Capacitor) end-to-end e pubblicarla su Play Store, con lo stesso approccio usato per un progetto precedente ("Device Test Pro", non presente in memoria/contesto di questo progetto).

**Analisi effettuata** (agente Explore, sola lettura): report completo di 20 punti su modello dati, funzionalità, storage, config Android, riferimenti personali. Trovati 2 problemi critici:
1. `capacitor.config.ts` caricava l'app da un server remoto (`https://marctie.github.io/FinanzAi`) invece dei file locali della build — violazione del requisito "dati sempre in locale" e rischio Play Store policy.
2. Nome reale dello sviluppatore presente (ma già commentato/non renderizzato) in `settings.page.html/.ts` e `footer.component.html`.

**Decisioni prese con l'utente**:
- Rimuovere ogni riferimento personale → branding generico
- Niente integrazione Google Drive (troppo onerosa da mantenere per il valore) → export/import JSON locale
- Mantenere nome app "FinanzAI"

**Modifiche applicate**:
- `capacitor.config.ts`: rimosso blocco `server` remoto, l'app ora serve `www/` locale come da configurazione Capacitor standard
- `settings.page.html/.ts`, `footer.component.html`: rimossi blocchi commentati e metodi inutilizzati con nome/link personali
- `android/app/build.gradle`: `namespace`/`applicationId` cambiati da `com.finanzai.app` a `com.finanzai.app`
- `android/app/src/main/java/`: package Java rinominato da `com/finanzai/app/` a `com/finanzai/app/`, `MainActivity.java` aggiornato
- `package.json`: rimossi metadati boilerplate ("Ionic Framework" come author, link ionicframework.com), aggiornata versione a 1.0.0
- `.gitignore`: aggiunta eccezione `!docs/*.md` per poter versionare i file di tracciamento del progetto

**Nota importante per il futuro**: dato che lo storage è `localStorage` (per-origine), il cambio di config del server ha cambiato l'origine del WebView. Non è un problema ora (app mai pubblicata/installata da utenti reali), ma va tenuto a mente se in futuro si cambia ancora la configurazione dopo il rilascio — comporterebbe perdita dati per gli utenti esistenti.

**Prossimi passi**: vedi [STATO_PUBBLICAZIONE.md](./STATO_PUBBLICAZIONE.md) sezione "Ancora da fare".

## 2026-08-25 — Sessione 2: gestione categorie e backup JSON

**Decisione utente**: app solo in italiano, niente localizzazione EN per ora.

**Modifiche applicate**:
- Nuovo `src/app/services/category.service.ts`: merge categorie predefinite + personalizzate (persistite in `localStorage['finanzai_custom_categories']`), CRUD completo per le personalizzate. Sostituite le vecchie funzioni statiche `getCategoryById`/`getCategoriesByType` (rimosse da `categories.constants.ts`) in tutti gli usi esistenti: `ai.service.ts`, `dashboard.page.ts`, `add-transaction.page.ts`, `transaction-card.component.ts`, `budget-progress.component.ts`, `budget-form.component.ts`, `transactions.page.ts`.
- Nuova pagina `src/app/pages/categories/` (lista + form modale con nome/tipo/emoji/colore), route `/tabs/categories`, link da Impostazioni.
- Nuovo `src/app/services/backup.service.ts`: export/import JSON completo con checksum SHA-256 per verifica integrità. `StorageService.restoreAll()` e `CategoryService.restoreCustom()` aggiunti per supportare il ripristino. UI in Impostazioni → "Backup e dati" (export backup, ripristina da backup con conferma, export CSV mantenuto).
- Verificata build (`ng build --configuration development`) senza errori.

**Prossimi passi**: campo metodo di pagamento nel form transazioni, layout responsive per tablet, poi logo e privacy policy.

## 2026-08-25 — Sessione 3: completamento fino alla pubblicazione

Richiesta utente: continuare autonomamente fino al completamento di tutto quanto chiesto, senza check-in intermedi.

**Modifiche applicate**:
- Campo metodo di pagamento (contanti/carta debito/carta credito/bonifico/altro) su modello `Transaction`, form transazione, card transazione.
- Layout responsive: `ion-content`/`ion-header` centrano il contenuto su tablet/desktop (≥720px, ≥1024px) invece di stirarlo edge-to-edge.
- Nuovo logo (F + trend line ascendente) generato come SVG sorgente in `assets/`, poi rasterizzato con `@capacitor/assets` in tutte le icone Android (adaptive icon foreground/background, round, tutte le densità) e negli splash screen. Rimosso `src/assets/shapes.svg` (placeholder Ionic inutilizzato).
- Privacy policy IT+EN scritta (`src/assets/legal/privacy-it.html`, `privacy-en.html`), inclusa nella build Angular e pubblicata via il workflow GitHub Actions già esistente nel repo (push su `main`, deploy automatico su GitHub Pages). Verificata raggiungibile live.
- Keystore di release generato con `keytool` (PKCS12, 2048-bit RSA, validità 10000 giorni, subject generico senza dati personali) in `keystore/finanzai-release.jks`; password casuali generate con `openssl rand`, salvate in `keystore/.keystore-credentials.txt`. Entrambi esclusi da git tramite nuove regole in `.gitignore`.
- `android/app/build.gradle`: aggiunto `signingConfigs.release` esplicito che legge da `android/keystore.properties` (anch'esso gitignored), applicato al `buildType release`.
- Build AAB di release firmata con `./gradlew bundleRelease`, usando il JDK 21 di Android Studio (il JDK 25 di sistema non è compatibile con Gradle 8.14 — errore "Unsupported class file major version 69"). Firma verificata estraendo il certificato dal bundle con `unzip`/`openssl pkcs7` e confrontando l'impronta SHA-256 con quella del keystore: corrispondenza esatta.
- Asset store generati: icona 512×512 e feature graphic 1024×500 (da SVG via `sharp`), screenshot reali dell'app (tema chiaro e scuro) catturati con Playwright contro `ng serve` in esecuzione locale — non mockup, vera UI dell'app. Tutto in `store-assets/`. `playwright` e `sharp` disinstallati dopo l'uso (erano strumenti one-off, non dipendenze dell'app).
- Creata `docs/GUIDA_PUBBLICAZIONE_PLAY_STORE.md`: guida passo-passo per tutto ciò che resta da fare manualmente nella Play Console (creazione app, scheda store con testi pronti in italiano, content rating, Data Safety form, upload AAB, test chiuso, richiesta produzione).
- Due commit pushati su `main` con autore generico `FinanzAI <finanzai.app@gmail.com>`, innescando due deploy automatici su GitHub Pages.

**Aperto/da verificare con l'utente**:
- L'indirizzo `finanzai.app@gmail.com` usato come contatto pubblico (privacy policy + scheda store) è un placeholder nello stile del progetto precedente — va confermato che esista davvero o sostituito.
- Backup del keystore: attualmente esiste solo in locale, mai committato (corretto), ma non ancora copiato altrove dall'utente — rischio di perdita se non salvato.
- Tutti i passaggi Play Console restano manuali (nessun accesso browser/account disponibile).

## 2026-08-25 — Sessione 4: rifiniture, verifica su emulatore reale, avvio pubblicazione

**Verifica repository privato**: `Marctie/FinanzAi` è privato → GitHub Pages non poteva pubblicare la privacy policy pubblicamente. Creato repository pubblico dedicato `Marctie/FinanzAI-Privacy` (utente lo ha creato, io ho pushato `index.html`/`en.html`). L'utente ha attivato GitHub Pages manualmente (Settings → Pages → Deploy from branch → main/root, unico passaggio non automatizzabile senza token API). Verificato online (HTTP 200) su entrambe le lingue.

**Email di contatto**: su richiesta esplicita dell'utente, sostituito il placeholder `finanzai.app@gmail.com` con `marco.p.develop@gmail.com` (unico dato personale che l'utente ha scelto consapevolmente di esporre come contatto pubblico) in privacy policy IT/EN e guida Play Console. Rimossa la dicitura fuorviante "indirizzo distinto da contatto personale" dato che ora lo è di proposito.

**Controllo SDK Android**: richiesto dall'utente, verificato che `compileSdk`/`targetSdk` erano già alla versione 36 (più recente disponibile), impostati dal template Capacitor 8 di base — nessuna modifica necessaria.

**Bug trovato e corretto — Splash screen inerte**: `capacitor.config.ts` conteneva una configurazione per `@capacitor/splash-screen`, ma il plugin non era mai stato installato via npm (config "morta", senza alcun effetto). Installato correttamente, sincronizzato con Android, e collegato in `app.component.ts`: la splash nativa (con il nuovo logo) resta visibile finché `StorageService.init()` non è completo, poi si chiude con una dissolvenza di 250ms.

**Nuove funzionalità su richiesta esplicita dell'utente**:
- **Guida in-app**: nuova pagina `/tabs/guide` con FAQ ad accordion (6 sezioni: movimenti, categorie, budget, obiettivi, analisi, dati/backup), raggiungibile da Impostazioni.
- **Gestione dati dimostrativi**: banner in Home visibile quando sono ancora attivi i dati precaricati, con azione per rimuoverli e iniziare a usare l'app con dati reali (con backup di sicurezza automatico prima della cancellazione).
- **Backup automatico silenzioso**: eseguito ad ogni avvio dell'app (nessuna interazione utente, salvato in locale con verifica di integrità) e prima di ogni operazione distruttiva. Sopravvive anche a "Cancella tutti i dati". Visibile/ripristinabile da Impostazioni.

**Verifica reale su emulatore Android** (richiesta esplicita dell'utente, non solo screenshot da browser come nelle sessioni precedenti):
- Rilevato l'emulatore già avviato dall'utente (`emulator-5554`, Android via `adb devices`).
- Compilato `app-release.apk` (variante APK del bundle, per installazione diretta via adb — l'AAB non è installabile direttamente).
- Firma verificata con `apksigner verify --print-certs`: schema v2, impronta SHA-256 identica al keystore (`43:4D:95:18:FA:26:E8:C4:73:3F:50:7A:7E:25:58:AB:36:93:35:F3:E7:31:EA:92:12:A5:C3:3B:FA:CD:8B:2C`).
- Installato sull'emulatore, avviato, catturati screenshot reali (non browser): onboarding, dashboard con banner dati demo, grafici — tutto funzionante correttamente nel runtime Android nativo.

**Prossimi passi**: guida passo-passo alla pubblicazione su Google Play Console (vedi [GUIDA_PUBBLICAZIONE_PLAY_STORE.md](./GUIDA_PUBBLICAZIONE_PLAY_STORE.md)), avviata su richiesta dell'utente in questa sessione.

## 2026-08-25 — Sessione 4 (continua): test su emulatore reale + avvio pubblicazione guidata

**Test nativo su emulatore reale**: rilevato l'emulatore Android già avviato dall'utente (`emulator-5554`) tramite `adb devices`. Compilato `app-release.apk` (variante APK del bundle per installazione diretta), firma verificata con `apksigner verify --print-certs` (schema v2, impronta SHA-256 identica al keystore). Installato e avviato sull'emulatore: onboarding, dashboard con banner dati demo, navigazione tra le tab — tutto funzionante nel runtime Android nativo, non solo nel browser.

**Screenshot store rifatti da emulatore reale**: sostituiti i 5 screenshot precedenti (catturati via Playwright/browser) con catture reali dall'emulatore via `adb shell screencap`, navigando l'app con `adb shell input tap`: dashboard (con banner demo dismissato per un'immagine pulita), movimenti, budget, insights, nuova transazione. Rimossi i due screenshot dark-mode da browser (non sostituiti con equivalenti nativi, il set di 5 è comunque sopra il minimo richiesto da Google Play). Committati e pushati.

**Guida passo-passo Play Console avviata**: l'utente aveva già un account sviluppatore attivo. Percorso seguito insieme, schermata per schermata (screenshot forniti dall'utente, risposte fornite in tempo reale):
- Creazione app: nome pacchetto `com.finanzai.app` (deve combaciare esattamente con l'applicationId), lingua predefinita cambiata da inglese a italiano
- Creazione release di test: caricamento AAB da `android/app/build/outputs/bundle/release/app-release.aab`, nome release e note di rilascio (formato con tag `<it-IT>...</it-IT>`)
- Scheda store principale: nome, descrizione breve/completa, categoria "Finanza", contatti, grafica (icona 512, feature graphic, screenshot)
- Norme sulla privacy: URL `https://marctie.github.io/FinanzAI-Privacy/`
- Dettagli di accesso: "No" (nessuna parte dell'app soggetta a limitazioni — niente login/account/pagamenti)
- Annunci: "No" (nessuna pubblicità)
- Classificazione dei contenuti (questionario IARC completo): categoria "Tutti gli altri tipi di app", tutte le risposte "No" (nessun contenuto per adulti, condivisione contenuti utente, contenuto online dinamico, prodotti riservati adulti, posizione condivisa, acquisti di beni digitali, ricompense/criptovalute)
- Pubblico di destinazione: solo "18 o più" (evita deliberatamente le Play Families Policies, non pertinenti per un'app di finanza personale)
- Sicurezza dei dati: "No" (l'app non raccoglie né condivide alcun dato utente)
- App governative: "No"
- Funzionalità finanziarie: "La mia app non fornisce funzionalità finanziarie" (è un tracciamento personale manuale, non un servizio finanziario operativo)
- ID pubblicità: "No" (nessun SDK con AD_ID)
- App per la salute: "La mia app non ha funzionalità relative alla salute"
- Categoria app store: "Finanza"

**Chiarimento test interno vs test chiuso**: spiegato che il test chiuso (non quello interno) è il prerequisito obbligatorio di Google per account sviluppatore nuovi (minimo 12 tester per 14 giorni continuativi) prima di poter richiedere l'accesso alla produzione. L'utente aveva configurato solo il test interno per errore — soluzione data: usare "Promuovi release" nella pagina della release di Test interno per spostarla sul canale Test chiuso senza dover ricaricare l'AAB, oppure ricaricarlo direttamente in Test → Test chiuso.

**Memoria aggiornata**: il file di memoria `play_console_listing_qa.md` (fuori dal repository, in `~/.claude/projects/.../memory/`) è stato aggiornato progressivamente con tutte queste domande/risposte, pensato per essere riutilizzato in futuri progetti con lo stesso profilo (nessun account, dati locali, no pubblicità).

**Stato a fine sessione**: l'utente ha completato la configurazione (a suo dire) e sta ora aspettando/agendo lato Play Console. Nessuna modifica al codice in questa parte della sessione — solo assistenza sulla configurazione della Play Console. Nessun commit necessario oltre a quelli già fatti.

---

## 2026-11-17 — Fase 0: pulizia repository e segreti

- Verificato che la cartella collegata a `github.com/Marctie/FinanzAi` è `Play Store/FinanzAi/FinanzAi` (la copia in `Play Store/Finance` è più vecchia, senza Android, e non viene più usata).
- Creato un backup `.bundle` completo **solo in locale**, fuori dal repository.
- Cronologia riscritta con git-filter-repo: autori e committer unificati su un'identità neutra, rimossi email personali/aziendali e il vecchio package name dai contenuti e dai messaggi. Force push su GitHub.
- Creata `keystore-privato/` (ignorata da git): spostati keystore di firma e credenziali, aggiunti token Supabase e Telegram. `android/keystore.properties` ora punta lì.
- `.gitignore`: esclusi `keystore-privato/`, `.env*`, `*secrets*`; il README è ora tracciato.
- Aggiunto `README.md` come documentazione principale.
- Supabase: il token fornito ha permessi limitati (può leggere i progetti, non crearne). Creazione del progetto dedicato in sospeso.

## 2026-11-17 — Supabase collegato
- Generato un token di gestione con accesso completo all'organizzazione. Il piano gratuito ammette 2 progetti attivi: usato il progetto vuoto "FinanzAi" (UE, Irlanda) già creato dalla dashboard. Chiavi salvate solo in `keystore-privato/secrets.env`.

## 2026-11-17 — Fase 1: PWA per iPhone e GitHub Pages
- Manifest riscritto (standalone, percorsi relativi, icone PNG normali e maskable); rimosse le vecchie icone `.webp` dichiarate come PNG.
- Nuove icone dal logo dello store: versione a tutto campo con gradiente per apple-touch-icon e maskable (gli angoli trasparenti su iOS diventerebbero neri), favicon `.ico` multi-dimensione + PNG 16/32/64.
- Service worker `src/sw.js` registrato solo sul web (`!Capacitor.isNativePlatform()`), con funzionamento offline.
- Safe area: variabili Ionic collegate a `env(safe-area-inset-*)`, onboarding (unica schermata senza header) con padding dedicato.
- Workflow rinominato in `.github/workflows/pages.yml`, Node 22. Script `build:web` e `build:android` separati. Il vecchio branch `gh-pages` non è più usato (Pages pubblica tramite Actions).
- Test: build web con base `/FinanzAi/` verificata in Edge headless via CDP (service worker attivo sullo scope corretto, manifest e icona iOS raggiungibili, app funzionante anche offline). Build Android con base `/`, APK installato e avviato sull'emulatore: l'app si apre normalmente e il service worker non viene registrato.

## 2026-11-17 — Fase 2: account Supabase, schema e RLS (versione 1.1.0)
- `supabase/schema.sql` (rieseguibile), applicato con `scripts/apply-schema.mjs` via Management API: `profiles`, `personal_data`, `wallets`, `wallet_members`, `user_settings`, `push_subscriptions`, `recovery_codes`, `recovery_attempts`, `app_events`. RLS attiva su tutte le 9 tabelle; privilegi per colonna (i membri non possono cambiare codice invito o autore); funzioni `create_wallet`, `join_wallet`, `leave_wallet`, `regenerate_invite_code`, `remove_wallet_member`, `set_display_name`, `delete_my_account`.
- Supabase Auth: accesso immediato senza conferma email (nessun SMTP), password minima 8, URL della web app.
- Recupero password: su richiesta, niente email né bot ma **codice di recupero personale** creato al primo accesso (come Dispensina): mostrato una volta, salvato come hash bcrypt, verificato dalla Edge Function `recover-password` (max 5 errori/ora), sostituito dopo l'uso.
- App: `AuthService`, finestra Accedi/Registrati/Password dimenticata, finestra del codice di recupero, sezione Account nelle Impostazioni (nome visibile, nuovo codice, cambio password, esci, elimina account).

## 2026-11-17 — Fase 3: sincronizzazione offline-first
- `DocSync`: documento JSON con `version`, salvataggio `where version = N`, ripetizione in caso di conflitto, unione a tre vie (`core/merge.util.ts`: per elemento e per campo, vince `updatedAt` più recente sullo stesso campo, la modifica vince sulla cancellazione), base salvata in locale.
- `SyncService`: dati personali + preferenze personali separate (`user_settings`) + wallet; coda locale (le modifiche offline partono al ritorno della rete), Supabase Realtime su `personal_data`, `wallets`, `wallet_members`. Al primo login i dati locali vengono uniti all'account (dati di esempio esclusi); dati di un altro account sul dispositivo vengono scartati.
- 11 test di unità (`tests/logic.test.mts`) su unione, suddivisioni e saldi.

## 2026-11-17 — Fase 4: wallet condivisi e carte fedeltà
- Nuova scheda **Condivisi**: wallet (crea, entra con codice invito, membri, rinomina, esci) e dettaglio con Spese, Saldi ("chi deve a chi" semplificato, pulsante "Saldato" che registra il rimborso), Carte, Membri.
- Spese: chi ha pagato, importo, suddivisione in parti uguali / percentuale / importi con anteprima e controllo delle somme; arrotondamento ai centesimi con il metodo dei resti maggiori.
- Carte fedeltà (richiesta aggiunta durante il lavoro): personali o condivise con un wallet; codice a barre (JsBarcode) o QR mostrato a schermo intero; scansione con ML Kit (Android, senza permesso fotocamera) o zxing (web/iPhone).

## 2026-11-17 — Fase 5: notifiche
- Planner unico `src/app/notifications/planner.ts` (pagamenti ricorrenti, budget oltre soglia, obiettivi in scadenza, messaggi dei wallet), copiato nelle funzioni da `scripts/deploy-functions.mjs`.
- Edge Functions `notify-expense`, `push-test`, `daily-reminders` (pg_cron ogni 15 minuti, segreto nel Vault, orario e fuso dell'utente) + VAPID; service worker con gestione push e apertura della pagina giusta al tocco.
- Android: canali dedicati, icona di stato, promemoria pianificati, avviso locale quando un altro membro aggiunge spese/carte ad app in background, sempre `isExactNotification: false`; tolto dal manifest `SCHEDULE_EXACT_ALARM` aggiunto dal plugin (non serve e il Play Store lo limita).
- In app: avviso a comparsa con pulsante "Apri" quando un altro membro modifica un wallet.
- Permesso chiesto solo dal tocco, con richiesta guidata e interruttore legato allo stato reale del permesso; spiegazione per iPhone senza app nella schermata Home.

## 2026-11-17 — Fase 6: telemetria
- `TelemetryService` (da Dispensina): coda locale, ID casuale per installazione, eventi senza contenuti, tutti gli errori (ErrorHandler globale, `window.onerror`, promesse, `console.error`, errori di sincronizzazione, errori prima dell'avvio).
- `app_events`: i client possono solo inserire (verificato: lettura e `user_label` falsificato rifiutati con 401); nome utente aggiunto dal trigger; evento `nuovo_utente` creato da un trigger su `auth.users`.

## 2026-11-17 — Fase 7: bot Telegram FinanzAIBot
- Cartella `Bot Telegram/FinanzAIBot` (derivata da Dispence-Track): lettura ogni 15 s, risposta solo all'amministratore, comandi `/stato /oggi /utenti /errori /errore N /risolto N /ultimi N /notifiche on|off /aiuto`, **messaggio dedicato per ogni nuovo utente** (anche con avvisi spenti o in arretrato). 11 test offline superati.
- Registrato nel Bot Control Center (make_config.py, config.json e copia accanto all'.exe, con backup `.bak_prima_finanzai_bot`).
- Verificato: con il bot spento l'evento resta in coda e viene consegnato alla riaccensione.

## 2026-11-17 — Fase 8: test E2E, privacy, pubblicazione
- Web (Edge headless + CDP, due utenti): 12 passi superati, nessun errore in console. Trovati e corretti durante i test: proprietà `modal` riservata da Ionic nei componenti finestra (rinominata `modalCtrl`), testo "Tu deve" → "Devi", evento di recupero password registrato senza utente.
- Android (emulatore + DevTools della WebView): 7 passi superati, comprese le notifiche (permesso dopo il tocco, notifica di prova, promemoria pianificati, notifica in background per la spesa di un altro membro), ripetuti dopo la rimozione di `SCHEDULE_EXACT_ALARM`.
- Utenti di test `@example.org`, i loro wallet ed eventi cancellati (`tests/e2e/cleanup.mjs`).
- Privacy policy IT/EN riscritta e pubblicata (account, Supabase UE, wallet, notifiche, diagnostica con ID casuale di installazione, eliminazione account); testi della guida e della presentazione aggiornati.
- Numero di versione unico (`scripts/bump-version.mjs`): 1.1.0, Android versionCode 2. AAB e APK di release firmati con il keystore della 1.0; istruzioni per Play Console (note di rilascio, Sicurezza dei dati, accesso all'app) in `docs/AGGIORNAMENTO_PLAY_1.1.0.md`.

## 2026-11-17 — Attribuzione dei commit
- Su richiesta: da ora nessun commit o PR riporta righe di coautore/attribuzione dell'assistente.
- Scansione dei 24 repository pubblici dell'account: righe di attribuzione trovate in FinanzAi, Dispence, DispenceAi-privacy, ScoutSafe, Script-My-Nails-Professional e informatix-repair (qui anche commit con autore "Claude").
- FinanzAi: righe rimosse da tutta la cronologia (git-filter-repo) e force push. Gli altri repository restano in attesa di conferma (riscrittura + force push).
- AAB e APK 1.1.0 copiati in `Play Store/FinanzAi/release-1.1.0/` (fuori dal repository).

## 2026-11-17 — Preparazione Play Console (spunti dalla checklist di Dispensina)
- Privacy policy: sezione "eliminazione account" con ancora (URL richiesto da Play) e richiesta via email.
- Creato l'account per i revisori Google Play (credenziali solo in `keystore-privato/play-review-account.txt`) con codice di recupero e wallet di esempio; `tests/e2e/cleanup.mjs` ora cancella solo `e2e-*@example.org`.
- `docs/AGGIORNAMENTO_PLAY_1.1.0.md` completata: ordine dei passi, Sicurezza dei dati (con ID utente), Accesso all'app, URL eliminazione account, note di rilascio IT/EN, avviso per gli APK installati a mano.
- Cronologia dei 5 repository pubblici con righe di attribuzione riscritta (backup locali in `Archivio Progetti/Backup-cronologia-2026-11-17/`); i repository privati non sono stati toccati.

## 2026-11-17 — Invio a Google Play della 1.1.0
- Release 2 (1.1.0) caricata nel canale Test chiuso - Alpha con note di rilascio IT.
- Contenuti dell'app aggiornati: Sicurezza dei dati (8 tipi di dati, crittografia, URL eliminazione account, eliminazione dati senza eliminare l'account), Accesso all'app (account dei revisori), nuovo questionario di Classificazione dei contenuti.
- Inviate 3 modifiche per la revisione. Pubblicazione gestita attiva: dopo l'approvazione va premuto "Pubblica" in Panoramica delle pubblicazioni.

## 2026-11-17 — Chiusura sessione
- Domanda: forzare l'aggiornamento dei tester dalla Console non è possibile (servirebbero le In-app updates API: proposta non necessaria per ora).
- Riepilogo dettagliato della sessione salvato in locale (cartella privata esclusa da git) e memoria del progetto aggiornata.
- Da fare: revocare i token incollati in chat, premere "Pubblica" dopo l'approvazione di Google, avviare il bot dal Bot Control Center.

## 2026-11-17 — Versione 1.1.1: importazione da Money Manager e pulizia errori del bot
- Nuova voce **Altro → Backup e dati → Importa da Money Manager**: legge i backup `.mmbackup` (ZIP con prefisso e database SQLite `MyFinance.db`) direttamente sul dispositivo con fflate + sql.js (WebAssembly in `assets/sqljs`, caricato solo quando serve). Anteprima con numero di movimenti, periodo, totali e abbinamento modificabile delle categorie (predefinite dell'app di origine riconosciute dall'icona, quelle con lo stesso nome abbinate, le altre create come nuove). Importi da centesimi, movimenti cancellati esclusi, categoria/conto tramite `sync_link`, limiti di categoria → budget mensili, pagamenti periodici → movimenti ricorrenti, metodo di pagamento dal conto. I movimenti vengono aggiunti con id stabili `mm-…`: reimportare lo stesso file non crea doppioni. Backup automatico prima dell'importazione.
- Verifica su un backup reale fornito dall'utente, solo in locale (file e copie temporanee mai nel repository né su server, poi cancellate): numero di movimenti e totali identici all'origine, categorie, budget e ricorrenze corretti. Test di unità con database finto (5) e test E2E in Edge headless (import + reimportazione senza doppioni).
- Bot pieno di errori: 12 erano dei test locali (build su localhost collegata al Supabase vero) → eliminati e d'ora in poi le build locali non inviano telemetria. 1 vero dall'iPhone: `ChunkLoadError` dopo un nuovo deploy → ora la pagina si ricarica da sola una volta. 1 innocuo da Android (plugin Keyboard "UNIMPLEMENTED") → escluso.
- Versione 1.1.1 (Android versionCode 3).

## 2026-11-17 — Versione 1.1.2: pulsante + della barra in basso
- Sulla web app (GitHub Pages, base `/FinanzAi/`) il pulsante **+** portava a `marctie.github.io/tabs/add-transaction` (404): aveva solo un `href` assoluto e niente attributo `tab`. Ora tutti i pulsanti della barra usano `tab=…` (navigazione del router, che rispetta la base); tolti gli `href` assoluti. Su Android funzionava già (base `/`).
- Nuovo test `tests/e2e/tabs.e2e.mjs`: ogni pulsante della barra resta dentro `/FinanzAi/`.
- Versione 1.1.2 (Android versionCode 4).
- Richiesta di fine sessione (rimasta a metà per il limite di utilizzo): "di default i dati devono restare in locale anche
  su iPhone; il cloud solo se clicco io il bottone del backup". `sync.service.ts` era stato riscritto ma non collegato:
  completato nella 1.2.0.

---

## 2026-11-27 — Versione 1.2.0: dati solo locali e cifrati, PIN, backup cifrati, nuovo design per iPhone

**Contesto**: l'utente usa l'app soprattutto come web app su iPhone. Richieste: "migliorarla al 300%", dati finanziari
in locale il più possibile e protetti anche in caso di attacco, CSS sistemato nel miglior modo, pubblicazione su git
(niente APK per ora). Ritrovata la cronologia: la cartella aperta in VS Code (`Lavoro da eliminare/Finance`) è una copia
vecchia; il repository vero è `Desktop/Archivio Progetti/Play Store/FinanzAi/FinanzAi`.

**Dati e sicurezza**
- Dati personali **solo sul dispositivo** anche con l'account (completata la modifica del 17/11): niente più
  sincronizzazione automatica di `personal_data`; restano sincronizzati solo wallet condivisi e preferenze.
- **Archivio cifrato** `core/secure-store.ts` + `core/crypto.util.ts`: movimenti, budget, obiettivi, categorie, carte,
  backup automatico, cache e basi dei wallet e sessione Supabase scritti nel localStorage solo come AES-256-GCM
  (`enc1:`), con il nome della chiave legato al dato. Chiave del dispositivo non esportabile in IndexedDB. I dati in chiaro
  delle versioni precedenti vengono cifrati al primo avvio; le copie `finanzai_sync_*` della vecchia sincronizzazione
  (contenevano i movimenti) vengono eliminate.
- **Blocco con PIN (6 cifre) o password** (Altro → Sicurezza e privacy): la chiave dei dati è avvolta con PBKDF2-SHA256
  600.000 iterazioni. Schermata di sblocco in DOM semplice **prima dell'avvio di Angular** (`main.ts`). PIN facili
  rifiutati, attese crescenti dal 5° errore, blocco automatico (subito/1/5/15 min), schermo di privacy in background,
  "Hai dimenticato il PIN?" (solo cancellazione e ripristino da backup). Pulsante "Blocca adesso".
- **Importi nascosti**: occhio in Home (e interruttore in Impostazioni) che sfoca saldi, importi e grafici.
- **Backup su file cifrato con password** (busta `finanzai-aes-gcm-v1`); su iPhone si apre il foglio di condivisione
  ("Salva su File"). I vecchi backup in chiaro restano importabili. CSV solo dopo conferma, con protezione dalle formule.
- **Backup sul cloud cifrato end-to-end**, solo su richiesta: sul server arriva solo la busta cifrata con la password di
  backup. Ripristino con password, eliminazione, avviso se sul cloud c'è ancora un vecchio backup NON cifrato (1.1.x).
- Uscita dall'account: i dati personali restano sul dispositivo (prima venivano cancellati); si cancellano solo cache
  dei wallet e iscrizione push. "Cancella tutti i dati" chiede di scrivere CANCELLA e conserva il backup automatico.
- **Content-Security-Policy** per la build web (`scripts/harden-web.mjs`, anche nel workflow) + `no-referrer`;
  disattivato l'inlining dello stile critico di Angular (usava un gestore `onload` in linea). `navigator.storage.persist()`.
- Privacy policy IT/EN (repository `FinanzAI-Privacy`) aggiornata alla 1.2.0 e pubblicata su GitHub, MA il sito
  https://marctie.github.io/FinanzAI-Privacy/ non si aggiorna dal 25/08/2026: GitHub Pages è impostato su `main` →
  `/docs`, mentre le pagine sono nella radice (ogni build fallisce con "No such file or directory /docs"). Quindi neanche
  la versione del 17/11 è mai andata online. Risolto con l'autorizzazione dell'utente: pagine spostate in `docs/`
  (con `.nojekyll`); deploy riuscito e verificato online (IT ed EN mostrano "versione 1.2.0").

**Design (iPhone)**
- Tema: "Chiaro" non funzionava con l'iPhone in modalità scura (variabili legate solo a `prefers-color-scheme` e classe
  sul `body`). Ora `html.ion-palette-dark` gestita da `core/theme.util.ts`, palette scura di Ionic a classe, "Automatico"
  segue iOS in tempo reale, colore della barra di stato aggiornato.
- Barra in basso: su iPhone lo spazio della barra Home era contato due volte (~70 px vuoti): corretto (verificato con
  area sicura simulata 47/34 px). Pulsante "+" centrale a cerchio con gradiente.
- Nuova palette chiara/scura con più contrasto, ombre leggere, raggi coerenti; card dei movimenti con importi non più
  tagliati; filtri a pillole fino al bordo dello schermo senza doppio rientro; campo importo centrato con "€" dopo il
  numero; selettore Uscita/Entrata a segmenti; separatori delle liste corretti nel tema scuro; grafici con i colori
  del tema; `prefers-reduced-motion`, focus visibile, campi a 16 px (niente zoom di iOS).
- Impostazioni riorganizzate: Sicurezza e privacy, Account, Backup sul cloud, Notifiche, Aspetto (anteprime del tema),
  Gestione (obiettivi, analisi, categorie, guida), Backup e dati. Guida in-app aggiornata (PIN, cloud, rischi su iPhone).

**Test**
- Unità: 26 superati (11 logica, 5 Money Manager, 10 nuovi di cifratura e PIN).
- E2E sicurezza (nuovo `tests/e2e/security.e2e.mjs`): 8/8 — migrazione dati in chiaro, nessun dato leggibile nel
  localStorage, tema, importi nascosti, PIN debole rifiutato, al riavvio l'app non parte senza PIN, PIN errato
  rifiutato, backup cifrato da file (password errata rifiutata), CSP senza violazioni.
- E2E web contro Supabase (`web.e2e.mjs`, passo 7 riscritto): 14/14 — nulla su `personal_data` senza richiesta, backup
  cloud illeggibile sul server, dati conservati dopo l'uscita, ripristino solo con la password giusta. Utenti di test
  cancellati (`npm run test:cleanup`).
- Barra in basso (`tabs.e2e.mjs`): OK.

**Da sapere**
- Versione 1.2.0 (Android versionCode 5). APK/AAB non generati (non richiesti).
- I promemoria push del server su budget/ricorrenze non hanno più i dati (restano solo sul telefono): sul web vengono
  calcolati all'apertura dell'app. Gli avvisi dei wallet condivisi funzionano come prima.
- Se sul cloud c'è ancora il vecchio backup in chiaro della 1.1.x, l'app lo segnala: conviene sostituirlo o eliminarlo.

## 2026-11-27 — Versione 1.3.0: spese in valuta estera (viaggio a Londra)

**Richiesta**: l'utente parte lunedì per Londra e vuole inserire le spese in sterline (o altre valute) con conversione
automatica in euro.

**Come funziona**
- Nel modulo della spesa il simbolo accanto all'importo è un pulsante: si sceglie la valuta (EUR, GBP, USD, CHF, JPY,
  CAD, AUD, SEK, NOK, DKK, PLN, CZK, HUF, TRY, CNY, THB). Sotto l'importo compare "≈ 14,97 € · 1 £ = 1,1975 € (BCE 27/11)".
- Cambio ufficiale **BCE del giorno della spesa** (cambiando la data si aggiorna) dal servizio pubblico
  `api.frankfurter.dev` (senza chiave né account; si inviano solo sigla della valuta e data). Toccando la riga del cambio
  si può inserire quello applicato dalla carta ("1 £ = X €"), con ritorno al cambio BCE.
- Gli importi dell'app restano **sempre in euro** (totali, budget, grafici, saldi); ogni spesa estera conserva
  `original: { amount, currency, rate, rateDate, manual? }` e la card mostra anche l'importo originale (es. "12,50 £").
  In modifica si riapre con la valuta e il cambio originali.
- L'app **ricorda l'ultima valuta usata** (a Londra propone direttamente GBP) e salva i cambi **cifrati sul telefono**:
  senza rete usa l'ultimo cambio salvato; se non ne ha nessuno chiede di inserirlo a mano.
- CSV: nuove colonne "Importo originale" e "Cambio". CSP: autorizzato solo `https://api.frankfurter.dev`.
- File: `core/currency.ts`, `services/fx.service.ts`, `add-transaction.page.*`, `transaction-card.*`, modello `Transaction`.
- Guida in-app, README e privacy policy (IT/EN, sezione "Cambi valutari") aggiornati.

**Test**: unità 27 (nuovo test conversioni); E2E nuovo `tests/e2e/fx.e2e.mjs` 5/5 (10 £ → 11,98 € con cambio BCE,
cambio manuale 1 £ = 1,25 € → 20 £ = 25,00 €, valuta ricordata, offline con cambio salvato, ritorno all'euro, nessuna
violazione CSP); sicurezza 8/8 e barra in basso ancora OK.

**Stato a fine giornata (27/11)**: web app 1.3.0 pubblicata su GitHub Pages; privacy policy online aggiornata.

## 2026-11-27 (sera) — Documentazione e domanda sui widget iPhone

**Documentazione**
- Nuovo **`docs/MANUALE.md`**: manuale d'uso completo per l'utente (installazione su iPhone, tutte le funzioni fino
  alla 1.3.0, valute estere, sicurezza e PIN, account, backup, notifiche, dove stanno i dati, problemi frequenti).
- `docs/STATO_PUBBLICAZIONE.md` (fermo al 25/08) aggiornato con lo stato attuale di web, Android e privacy policy.
- README: link a manuale e stato. Nessuna modifica al codice, quindi nessun cambio di versione.

**Widget sulla schermata Home di iPhone — analisi**
- Una **PWA non può avere widget su iOS**: Apple li consente solo alle app native (WidgetKit/SwiftUI). Il manifest web
  non ha nulla di equivalente e iOS non supporta nemmeno le "shortcuts" del manifest.
- Alternative "finte" scartate: Comandi rapidi o Scriptable non possono leggere i dati della PWA (sono nello storage
  isolato della web app, e per di più cifrati); un comando che apre un URL lo apre in Safari, che ha uno storage
  diverso da quello dell'icona sulla Home (app vuota).
- **Strada possibile**: versione iOS nativa con Capacitor (il progetto lo supporta già: `npx cap add ios`) +
  estensione WidgetKit in Swift (es. "speso questo mese", saldo, budget rimasto, pulsante "+ spesa"). L'app scrive un
  piccolo riepilogo (non i movimenti) in un App Group condiviso con il widget. Servono: **Mac con Xcode**, **account
  Apple Developer (99 $/anno)**, distribuzione via TestFlight/App Store. Attenzione: i dati della PWA non passano da
  soli all'app nativa → migrazione con backup cifrato da file.
- **Decisione dell'utente: idea dei widget abbandonata.**

## 2026-11-27 (sera) — Versione 1.4.0: Analisi, categorie e Home personalizzabili

**Richiesta**: l'utente ha importato le sue spese e vorrebbe più dati analitici e poter personalizzare al meglio
categorie, grafici ecc. ("fai qualche intervento a tuo piacimento").

**Analisi** (pagina `insights`, riscritta; si apre dall'icona del grafico in Home)
- Periodi Mese / 3 mesi / 6 mesi / Anno / Tutto con frecce avanti/indietro (fino al primo movimento); scelta ricordata.
- Uscite, entrate, risparmio (con % delle entrate), media al giorno; variazione rispetto al periodo precedente: se il
  periodo è in corso si confrontano gli stessi giorni; il confronto compare solo se il periodo precedente è coperto
  interamente dai dati (dopo un'importazione parziale le percentuali sarebbero fuorvianti).
- Grafici: nel mese la spesa cumulata giorno per giorno contro il mese prima; negli altri periodi entrate/uscite per
  mese con la linea del saldo. Categorie (uscite o entrate) a ciambella o a barre, con % e variazione. Calendario della
  spesa giorno per giorno, media per giorno della settimana, "Dove spendi di più" (titoli simili raggruppati), 5 spese
  più grandi, spese in valuta estera per valuta, metodi di pagamento, obiettivi e suggerimenti.
- **Scheda categoria** (tocco su una categoria in Analisi o su una fetta del grafico in Home): 12 mesi con la media,
  mese più caro, dove spendi in quella categoria, ultimi movimenti, "Vedi tutti" → Movimenti filtrati per categoria su
  tutti i mesi (nuovo parametro `?category=…&month=`; ricerca anche per nome categoria e note).
- Calcoli puri in `core/analytics.ts` (11 test di unità in `tests/analytics.test.mts`), stile comune dei grafici in
  `core/chart-theme.ts` (assi "80 €, 1,2k €" al posto del vecchio "€0k").

**Categorie**
- Anche le **predefinite** si possono modificare (nome, icona, colore, parole chiave) e **ripristinare**. Le modifiche
  sono salvate nello stesso elenco cifrato delle categorie personalizzate (`isCustom: false` + id della predefinita):
  backup e ripristino restano compatibili.
- **Nascondi nella scelta** (anche le predefinite): non compaiono nel modulo del movimento, nel budget e nei suggerimenti;
  in modifica di un movimento la sua categoria resta visibile.
- **Unisci in un'altra categoria** (movimenti e budget spostati; origine eliminata se tua, nascosta se predefinita) ed
  **eliminazione sicura** (se ci sono movimenti chiede dove spostarli: prima restavano "orfani").
- Modulo: 56 icone + emoji libera, 18 colori + colore personalizzato, parole chiave per il suggerimento automatico,
  conteggio e totale della categoria con "Vedi". Pagina Categorie con schede Uscite/Entrate, conteggi, ordinamento
  standard / più usate / A–Z, etichette "Nascosta", "Tua", "Modificata".
- Logica in `services/category-editor.service.ts` (usata da Categorie e dalla scheda) e `StorageService.reassignCategory`.

**Home**: "Personalizza la Home" (sezioni visibili, andamento 6 o 12 mesi; preferenza sul dispositivo), variazione delle
uscite rispetto allo stesso periodo del mese scorso, tocco sul grafico delle categorie → scheda categoria, link "Analisi".

**Correzioni**: la modifica di un movimento dalla Home usava `window.location` senza il percorso `/FinanzAi/` (pagina
non trovata su GitHub Pages) → ora usa il router; il pulsante indietro di iOS diceva "Back" → "Indietro"; la vecchia
pagina Insights mostrava l'id della categoria top invece del nome.

**Test**: unità 38 (11 nuovi); E2E nuovo `tests/e2e/analytics.e2e.mjs` 8/8; regressioni sicurezza, valute e barra in basso.
Versione **1.4.0** (versionCode 7). Privacy policy invariata (nessun nuovo dato trattato, tutto sul dispositivo).
**Prossima sessione**: ci si aggiorna domani. Idee proposte: sblocco con Face ID; APK Android 1.2/1.3 con aggiornamento
della sezione "Sicurezza dei dati" su Play Console; eventuale riepilogo "spese del viaggio" per valuta.

---

## 2026-12-06 — Versione 1.5.0: accesso dal web, ricorrenti, andamento, stima del mese, passaggio web → iPhone, layout

**Richiesta**: login dal web ("non mi compare proprio la schermata"); schermata di analisi per giorno, settimana, mese e
anno con entrate e uscite separate, più altre analisi; controllo migliore della categoria quando si scrive una nota;
sezione spese ricorrenti (data, ripetizione, note, entrate e uscite); stima del mese migliorata; miglioramenti a scelta;
CSS rivisto per iPhone (web app) e web a ogni dimensione. Domande: con lo stesso account dal web vedo le transazioni?
Si può passare dal cloud solo per il tempo necessario? Dove sono salvati i dati sull'iPhone, posso perderli?
Cartella di lavoro: `Desktop/FinanzaAI temp da eliminare/FinanzAi`, allineata a `origin/main` (1.4.0).

**Login dal web — diagnosi**: Supabase attivo e funzionante (auth risponde, registrazioni attive); sul sito pubblicato la
modale di accesso si apre, ma solo da Altro → Account (terza sezione, sotto la sicurezza): sul web non c'era nessun
invito ad accedere, quindi sembrava mancare. Ora: icona account sempre in alto a destra nella Home (verde se collegato),
scheda "Hai un account FinanzAI? Accedi" in Home sul web finché non si accede o si tocca "Non ora", "Hai già un
account? Accedi" nella presentazione iniziale, collegamenti diretti alle sezioni Account e Backup di Altro.

**Risposta sulle transazioni dal web**: con lo stesso account il web NON vede i movimenti dell'iPhone: dalla 1.2.0 stanno
solo sul dispositivo (cifrati), il cloud ha solo il backup cifrato su richiesta. Soluzione costruita, come chiesto:
**passaggio tra dispositivi** (`services/relay.service.ts`).
- iPhone = principale, computer = invia; stessa "password di passaggio" (PBKDF2 600.000 con sale = SHA-256 dell'id
  account → chiave AES-GCM; testo di controllo cifrato per rifiutare una password diversa).
- Computer → iPhone: ogni movimento aggiunto/modificato/eliminato va in coda (cifrata in locale), dopo 2,5 s parte
  cifrato in una casella sul cloud; l'iPhone all'apertura (e ogni 90 s / al ritorno in primo piano) applica e **svuota
  la casella**. iPhone → computer: "Manda i miei dati", il computer riceve e la copia viene **cancellata subito**.
- Nessuna tabella nuova (i segreti per modificare lo schema non sono in questa copia): campo `relay` della riga
  `personal_data`, scritto con controllo di versione (`mutateCloudDoc`); backup sul cloud e passaggio non si
  cancellano a vicenda (anche `SyncService` ora usa `mutateCloudDoc`).

**Risposta su dove stanno i dati sull'iPhone**: nella memoria privata della web app sulla schermata Home (WebKit:
localStorage cifrato AES-256 + chiave non esportabile in IndexedDB), separata da Safari; l'app chiede `storage.persist()`.
Non si perdono chiudendo/aggiornando; si perdono eliminando l'icona, cancellando i dati dei siti in Safari, perdendo o
cambiando telefono. Garanzia vera = copia fuori dal telefono: nuovo **promemoria di backup** in Home (nessun backup su
file/cloud da 14 giorni; rimandabile di 7) e voce **"Dove sono i miei dati?"** in Altro (stato di `persisted()`).

**Ricorrenti** (`core/recurring.ts`, `services/recurring.service.ts`, `pages/recurring`, `components/recurring-form`):
mensile/settimanale/annuale ogni N, ultimo giorno del mese, fine per data o numero di volte, automatiche o da
confermare (Home: registra con un tocco; pagina: importo modificabile o salta), pausa, fisse al mese e quanto resta,
prossimi 30 giorni, "Sembrano ricorrenti" dallo storico, "Ripeti ogni mese" nel modulo del movimento. Id stabile
`rec-<regola>-<data>` (mai doppioni), regole cifrate (`finanzai_recurring`) e nei backup.

**Andamento** (`pages/trends`): Giorno (31) / Settimana (12, lun–dom) / Mese (12) / Anno; uscite ed entrate separate
con totale, variazione, media, mediana, record, periodi vuoti, saldo, % risparmiata; grafico (tutto / solo uscite / solo
entrate con media, saldo o cumulato); elenco dei periodi con dettaglio (categorie e movimenti); altre analisi: dove
vanno le uscite, da dove arrivano le entrate, fisse/variabili, piccole e grandi spese, abitudini (spesa media e tipica,
giorni senza spese, serie più lunga, giorno record), proiezione dell'anno. Le medie ignorano i periodi prima del primo
movimento (corretto dopo gli screenshot: la mediana delle entrate risultava 0).

**Stima di fine mese** (`core/forecast.ts`, `components/month-forecast`, in Home e in Analisi): fisse in arrivo (regole
+ ricorrenti del mese scorso non ancora arrivati), variabili al ritmo pesato tra mese in corso e media dei 3 mesi prima,
spese eccezionali (> max(150 €, 6 × mediana)) fuori dal ritmo, intervallo, ritmo rispetto al solito, quanto si può
spendere al giorno, affidabilità, "Come è calcolata?". Prima era `entrate − (spesa media giornaliera × giorni)`.

**Categoria dalla nota** (`core/category-match.ts`): titolo + note, storico (stesso negozio, parole già usate), parole
chiave come parole intere (prima "bar" scattava su "barbiere", "tim" su "ultimo") con plurali; fino a 3 proposte con il
motivo; la scelta manuale non viene più sovrascritta; in modifica "Forse è più adatta".

**CSS** (`theme/responsive.scss`, `theme/features.scss`): ≤374 px compatto, ≤330 px una colonna, orizzontale con area
sicura laterale e barre basse, 720 px contenuto centrato e modali come finestre, ≥1024 px **barra laterale** (con "+" in
cima) e Home/Andamento su più colonne, ≥1440 px più largo, hover, touch, PWA standalone, stampa; intestazione allineata
al contenuto. Manifest: orientamento libero, scorciatoie, sfondo chiaro.

**Correzioni**: eccezione di Ionic `onAriaChanged` se l'aria-label di un `ion-button` cambia prima del caricamento
(pulsante account con etichetta fissa); "Nuova transazione" → "Nuovo movimento".

**Test**: unità 58 (20 nuovi in `tests/recurring.test.mts`: ricorrenze, stima, suggerimento categorie, andamento).
E2E nuovi: `features15` 7/7, `layout` (6 pagine × 8 schermi + scuro: nessuno scorrimento orizzontale, barra al posto
giusto), `relay` 6/6 contro Supabase reale (account di prova eliminato da solo). Regressioni: barra, sicurezza 8/8,
analisi 8/8, valute 5/5. `mm-import.e2e` non eseguibile: legge il localStorage in chiaro (fermo alla 1.1.1, prima della
cifratura) e richiede il file privato `.mmbackup`. `web.e2e` non eseguibile qui (servono i segreti di `keystore-privato/`).

**Pubblicazione**: versione 1.5.0 (Android versionCode 8, APK non generato); web app su GitHub Pages; privacy policy
IT/EN aggiornata (passaggio tra dispositivi: cifrato, sul server solo fino alla consegna).

## 2026-12-06 (sera) — Versione 1.6.0: inserimento massivo, riepilogo a ogni inserimento, spese di Londra

**Richieste**: modo per un inserimento massivo dalle Impostazioni (testo o file preparato da Claude); analizzare gli
screenshot dell'estratto conto Revolut (conto GBP) delle spese di Londra e dividerle per giorno, categoria, importo
(solo uscite); una notifica completa a ogni inserimento, anche ad app aperta su iOS; il file verrà inserito dal PC con
lo stesso profilo dell'iPhone (passaggio tra dispositivi); importi in sterline con l'euro sotto in piccolo.
Consigliato di NON condividere la password dell'account (non serve: i dati stanno sul dispositivo).

**Inserimento massivo** (`core/bulk-import.ts`, `components/bulk-import`, Altro → Backup e dati): testo incollato o
file CSV/TXT/JSON; intestazione riconosciuta in qualsiasi ordine (data, importo, titolo, categoria, note, metodo, valuta,
cambio, tipo); date e importi all'italiana; valuta da colonna, simbolo o predefinita, con cambio BCE del giorno o colonna
"cambio" (€ per 1 unità); categoria per nome/id o suggerita da titolo e note (storico); anteprima per giorno con totale,
uscite per categoria, categoria modificabile, "Creale" per quelle mancanti, righe scartate con il motivo, doppioni
(stessa data, importo, valuta e titolo) non selezionati; id stabili `imp-…` (reinserire = nessun doppione); backup
automatico prima; i movimenti passano anche al dispositivo principale se il passaggio è attivo.

**Riepilogo a ogni inserimento** (`core/insert-summary.ts`, `NotificationService.announce`): titolo "Inseriti N
movimenti · uscite X €", testo con importo in valuta, totali per giorno e per categoria (fino a 3 movimenti: elenco).
Mostrato sempre dentro l'app (avviso in alto, 9 s, "Vedi") e come notifica di sistema se permessa (web/iPhone via
service worker con clic che apre la pagina giusta; Android notifica locale). Usato per: inserimento massivo, movimenti
arrivati dall'altro dispositivo (un solo riepilogo per tutti gli arrivi), ricorrenze registrate in automatico.
Limite spiegato all'utente: la web app su iPhone riceve i movimenti dal computer quando viene aperta (o entro 90 s se è
aperta); non può farlo in background senza una push dal server.

**Card in valuta**: per le spese estere importo grande nella valuta originale ("-12,50 £") e sotto "≈ 14,97 €".

**Spese di Londra** (dagli screenshot, file `FinanzAI_Londra_dicembre_2026.csv` consegnato all'utente, NON nel
repository): 44 pagamenti a esercenti dal 1 al 6 dicembre + 2 righe di commissioni di cambio Revolut (1,30 £); escluse
le "Conversione in EUR/GBP" (spostamenti tra le tasche Revolut, non spese). Cambio per riga = € addebitati ÷ £, così il
totale coincide con l'estratto conto: 46 righe, 517,28 £ = 620,06 €. Per giorno: 1/12 81,90 € · 2/12 55,92 € ·
3/12 126,60 € · 4/12 58,56 € · 5/12 145,50 € · 6/12 151,58 €. Per categoria: Ristorante 273,22 € · Shopping 140,23 € ·
Trasporti 95,72 € · Viaggi 42,06 € · Svago 31,66 € · Spesa 18,94 € · Salute 11,87 € · Altro 6,36 €. Da verificare
dall'utente: "Shade Of Grace" (Shopping) e "Anthony Halpin Limited" (Altro). Se alcune spese erano già state inserite a
mano sull'iPhone durante il viaggio, conviene prima "Manda i miei dati" dall'iPhone al PC: l'anteprima segnala i doppioni.

**Test**: unità 71 (13 nuovi in `tests/bulk-import.test.mts`); E2E nuovo `bulk.e2e.mjs` 3/3 (+ file vero di Londra
dall'interfaccia: 46 righe, 620,06 €); `relay.e2e.mjs` 7/7 con il nuovo passo "inserimento massivo sul PC → un solo
riepilogo sull'iPhone"; `fx.e2e.mjs` aggiornato alla nuova card 5/5; regressioni barra, sicurezza, analisi, 1.5.0,
impaginazione OK. Versione 1.6.0 (Android versionCode 9).

**Chiusura della sessione (06/12/2026)**
- Pubblicate su GitHub Pages la 1.5.0 (commit `b87c35a`) e la 1.6.0 (`3834d84`, più `904c4d9` correzione di un test):
  deploy riusciti, il bundle online coincide con quello locale. Test rapidi rifatti direttamente sul sito pubblicato
  (barra, funzioni 1.5.0, inserimento massivo con il file vero di Londra: 46 righe, 620,06 €): tutto OK.
- Privacy policy IT/EN online alla 1.5.0 (repository `FinanzAI-Privacy`); la 1.6.0 non cambia i dati trattati.
- File delle spese di Londra: `C:\Users\admin\Desktop\FinanzAI_Londra_dicembre_2026.csv` (inviato anche nella chat),
  da importare dal PC con Altro → Backup e dati → Inserimento massivo; arriva all'iPhone con il passaggio tra
  dispositivi all'apertura dell'app, con un unico riepilogo.
- Memoria di Claude creata (profilo, routine di sessione, ambiente: segreti assenti in questa copia, avvertenze sui test).
- Prossimi passi possibili: verificare le due righe incerte ("Shade Of Grace", "Anthony Halpin Limited"); Face ID;
  passaggio automatico anche iPhone → computer; push dal server per avvisare l'iPhone senza aprire l'app (servono i
  segreti di `keystore-privato/` per pubblicare una funzione); APK Android aggiornato.

## 2026-12-06 (notte) — Versione 1.6.1: "Rimanda al principale"

**Problema dell'utente**: dopo l'inserimento massivo dal PC i movimenti non erano arrivati all'iPhone. Causa: il PC mette
in coda per il principale solo i movimenti inseriti DOPO aver attivato il passaggio (e con l'account collegato); il file
era stato importato prima. L'utente ha risolto cancellando e reinserendo a passaggio attivo: arrivati correttamente.
**Correzione per il futuro**: in Altro → Passaggio tra dispositivi (sul dispositivo che invia) nuovo pulsante "Rimanda al
principale i movimenti di questo dispositivo" (facoltativo: solo dal giorno X); sul principale si aggiungono o aggiornano
per id, quindi nessun doppione. Test: nuovo passo in `relay.e2e.mjs` (movimento inserito a passaggio spento → Rimanda →
arriva sull'iPhone, nessun doppione) 8/8 contro Supabase reale. Versione 1.6.1 (versionCode 10).

## 2026-12-11 — Versione 1.6.2: reimportare il backup di Money Manager aggiunge solo ciò che manca

**Richiesta dell'utente**: dopo l'importazione del backup di Money Manager sembravano mancare molte categorie e
movimenti; controllare cosa c'è, cosa manca e aggiungerlo senza doppioni. Consigliato di NON mandare le credenziali:
i movimenti sono cifrati sul dispositivo, dal server non si vedrebbero.

**Verifica fatta** (backup `.mmbackup` del 10/12 23:56 + esportazione CSV di FinanzAI del 10/12, abbinati per data,
tipo e importo; file in `Lavoro da eliminare\Esportazioni`, NON nel repository):
- Money Manager: 1.339 movimenti attivi (1.248 uscite, 91 entrate), dal 01/04/2025 all'08/12/2026; 24 categorie.
- FinanzAI: 1.396 movimenti. 1.330 coincidono; 66 sono stati inseriti a mano in FinanzAI.
- Mancano solo **9 movimenti**, tutti dal 28/11 in poi (registrati in Money Manager dopo l'import): 28/11 216,00 € e
  10,99 € (Abbonamenti); 01/12 121,00 € "Acqua + condominio" e 680,00 € "affitto"; 03/12 11,99 €; 04/12 9,99 €;
  05/12 20,99 € e 200,00 € (Generali Italia); 07/12 9,99 €. Nessuno scartato dall'import (importo 0 o senza data).
- **Categorie**: nessuna persa. Le 15 categorie predefinite di Money Manager (solo icona, senza nome) sono state
  abbinate a quelle di FinanzAI (carrello → Spesa, caffè → Ristorante, borsa → Shopping, cuore → Salute…); tutte le
  categorie con un nome proprio esistono con gli stessi movimenti (es. Tabacchino: 185 movimenti, 3.214,71 €, dal
  30/04/2025 al 26/11/2026, identico nei due file). "Rate Klarna" e "Sport" non hanno movimenti e un CSV di movimenti
  non può mostrarle: da controllare nella pagina Categorie.
- Spiegato come vedere i movimenti di una categoria: Movimenti → ricerca o chip della categoria; Analisi/Andamento →
  categoria → "Vedi tutti i movimenti".

**Problema trovato e corretto**: reimportare lo stesso backup non creava doppioni (id fissi `mm-<uid>`), ma
SOVRASCRIVEVA i movimenti e le categorie già importati, perdendo le modifiche fatte nell'app.
- `StorageService.importData(d, { keepExisting })`: con `keepExisting` i movimenti già presenti restano com'erano e
  vengono contati come `skipped`; si aggiungono solo i nuovi.
- `CategoryService.addMissingCustom()`: aggiunge solo le categorie che non esistono ancora.
- `MmImportService.apply()` usa entrambi; il messaggio finale in Impostazioni ora dice "Importati N movimenti nuovi
  (M già presenti, lasciati com'erano)". Atteso reimportando lo stesso file: 9 nuovi, 1.330 già presenti.

**Test**: build di sviluppo OK; `npm run test:logic` OK (13/13 nell'ultimo gruppo). Nessun APK (richiesta dell'utente:
solo pubblicazione su GitHub). Il push su `main` pubblica anche il sito con GitHub Pages. Versione 1.6.2
(Android versionCode 11).

**Copie locali**: alle copie in `Lavoro da eliminare\FinanzAi` (MEGA) e `OneDrive\...\Progetti\FinanzAi` mancavano 90
file del codice (componenti, modelli, template; mancanza precedente a questa sessione, probabilmente dovuta alla
sincronizzazione MEGA): non avrebbero compilato. Riallineate entrambe al repository (ora collegate a Git); keystore,
`secrets.env` e `android/keystore.properties` restano solo in locale e sono ignorati da Git.
