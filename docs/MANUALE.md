# Manuale d'uso di FinanzAI

> Versione dell'app: **1.6.1** · ultimo aggiornamento del manuale: 6 dicembre 2026.
> Guida pratica per chi usa l'app (soprattutto su iPhone come web app). Le stesse risposte brevi sono anche
> nell'app, in **Altro → Guida all'uso**. Per i dettagli tecnici vedi il [README](../README.md); per la cronologia
> delle modifiche il [CHATLOG](./CHATLOG.md).

## Indice

1. [Installare l'app su iPhone](#1-installare-lapp-su-iphone)
2. [Com'è fatta l'app](#2-comè-fatta-lapp)
3. [Registrare spese ed entrate](#3-registrare-spese-ed-entrate)
4. [Spese in valuta estera (viaggi)](#4-spese-in-valuta-estera-viaggi)
5. [Movimenti: cercare, filtrare, modificare](#5-movimenti-cercare-filtrare-modificare)
6. [Movimenti ricorrenti](#6-movimenti-ricorrenti)
7. [Categorie](#7-categorie)
8. [Budget mensili](#8-budget-mensili)
9. [Obiettivi di risparmio](#9-obiettivi-di-risparmio)
10. [Analisi e suggerimenti](#10-analisi-e-suggerimenti)
11. [Andamento per giorno, settimana, mese e anno](#11-andamento-per-giorno-settimana-mese-e-anno)
12. [Wallet condivisi](#12-wallet-condivisi)
13. [Carte fedeltà](#13-carte-fedeltà)
14. [Sicurezza: PIN, blocco, importi nascosti](#14-sicurezza-pin-blocco-importi-nascosti)
15. [Account (facoltativo)](#15-account-facoltativo)
16. [Usare FinanzAI dal computer (passaggio tra dispositivi)](#16-usare-finanzai-dal-computer-passaggio-tra-dispositivi)
17. [Backup e ripristino](#17-backup-e-ripristino)
18. [Notifiche](#18-notifiche)
19. [Aspetto (tema chiaro/scuro)](#19-aspetto-tema-chiaroscuro)
20. [Importare da Money Manager ed esportare in CSV](#20-importare-da-money-manager-ed-esportare-in-csv)
21. [Dove sono i miei dati e chi può vederli](#21-dove-sono-i-miei-dati-e-chi-può-vederli)
22. [Problemi frequenti](#22-problemi-frequenti)
23. [Domande sulle funzioni future](#23-domande-sulle-funzioni-future)

---

## 1. Installare l'app su iPhone

1. Apri **https://marctie.github.io/FinanzAi/** in **Safari** (non in Chrome o in altre app).
2. Tocca **Condividi** (il quadrato con la freccia) → **Aggiungi a schermata Home** → **Aggiungi**.
3. Da quel momento **apri sempre FinanzAI dall'icona sulla schermata Home**: si apre a schermo intero come un'app.

> ⚠️ **Importante.** I dati della web app sono legati all'icona sulla schermata Home. Se apri il sito in Safari vedi
> un'app "vuota", con dati separati. iOS cancella i dati se **elimini l'icona** o se cancelli i dati dei siti web
> (Impostazioni → Safari → Cancella dati siti web e cronologia). Tieni sempre un **backup cifrato** aggiornato
> (vedi [§17](#17-backup-e-ripristino)).

**Aggiornamenti.** Gli aggiornamenti arrivano da soli: dopo una nuova versione, chiudi l'app dal multitasking e
riaprila (a volte servono due aperture).

Su **Android** l'app si installa dal Play Store (`com.finanzai.app`) e funziona allo stesso modo.

## 2. Com'è fatta l'app

La barra in basso ha cinque voci:

| Voce | A cosa serve |
|---|---|
| **Home** | Saldo del mese con la previsione, entrate e uscite, collegamenti rapidi (Andamento, Analisi, Ricorrenti, Obiettivi), ricorrenti in arrivo o da confermare, **stima di fine mese**, andamento, spese per categoria, suggerimenti, movimenti recenti. In alto: l'**occhio** nasconde gli importi, il **grafico** apre l'Analisi, l'**omino** apre l'accesso all'account (verde se sei collegato). In fondo, "Personalizza la Home". |
| **Movimenti** | L'elenco di tutte le spese ed entrate, con ricerca e filtri. |
| **+** (al centro) | Aggiunge una spesa o un'entrata. |
| **Budget** | I limiti di spesa mensili per categoria. |
| **Condivisi** | Wallet condivisi con altre persone e carte fedeltà. |
| **Altro** | Impostazioni: sicurezza, account, passaggio tra dispositivi, backup, notifiche, aspetto, ricorrenti, analisi, andamento, categorie, obiettivi, guida. |

**Sul computer o sull'iPad in orizzontale** la barra delle voci sta **a sinistra** (con il "+" in cima) e le pagine
usano tutta la larghezza: in Home i grafici sono affiancati, in Andamento le analisi sono su più colonne. Sui telefoni
piccoli (iPhone SE/mini) testi e margini si compattano; con il telefono in orizzontale l'app rispetta il notch.

## 3. Registrare spese ed entrate

1. Tocca **+** nella barra in basso.
2. Scegli **Uscita** o **Entrata**.
3. Scrivi l'**importo** e il **titolo** (es. "Esselunga").
4. Controlla **categoria** e **data** (di default è oggi).
5. Se vuoi, aggiungi il **metodo di pagamento** (contanti, carta…) e delle **note**.
6. Se è una spesa o un'entrata che torna ogni mese, attiva **"Ripeti ogni mese"**: diventa una ricorrenza
   ([§6](#6-movimenti-ricorrenti)).
7. Tocca **Salva**.

Per **modificare** o **eliminare** un movimento aprilo dalla scheda Movimenti.

### Categoria suggerita (da titolo e note)

Mentre scrivi **titolo e note**, sotto il campo Categoria compaiono fino a **tre categorie suggerite**, con il motivo
(es. "come le altre volte per «Tigotà»" oppure "parola «farmacia» nelle note"). Come ragiona l'app:

- **impara dai tuoi movimenti**: se un negozio è sempre stato in una categoria, la propone di nuovo (vale più di tutto);
- usa le **parole chiave** delle categorie (modificabili in Altro → Categorie) e il **nome** della categoria, come
  **parole intere** (quindi "bar" non scatta su "barbiere") e anche al plurale ("farmacie", "ristoranti");
- legge anche le **note**: titolo "Pagamento POS" + nota "medicine in farmacia" → **Salute**.

Finché non scegli tu, la categoria segue il suggerimento migliore ("Scelta in automatico"); **appena la scegli a mano
non viene più cambiata**, anche se poi modifichi titolo o note. In modifica di un movimento, se la categoria sembra
sbagliata compare "Forse è più adatta" con le alternative.

## 4. Spese in valuta estera (viaggi)

Novità della 1.3.0, pensata per il viaggio a Londra ma valida per ogni valuta.

**Come si fa**
1. Tocca **+** e scrivi l'importo **nella valuta locale** (es. 12,50 per 12,50 sterline).
2. Tocca il simbolo **€** accanto all'importo e scegli la valuta (es. **GBP · Sterlina britannica**).
3. Sotto l'importo compare la conversione, ad esempio:
   *"≈ 14,97 € · 1 £ = 1,1975 € (BCE 27/11)"*.
4. Salva. La spesa viene registrata **in euro** (totali, budget e grafici sono in euro); sulla card vedi l'importo
   nella valuta del posto in grande (es. "-12,50 £") e sotto, in piccolo, il valore in euro (es. "≈ 14,97 €").

**Il cambio**
- L'app usa il **cambio ufficiale della Banca Centrale Europea del giorno della spesa**: se cambi la data, il cambio
  si aggiorna. Nel weekend e nei festivi la BCE non pubblica cambi, quindi si usa quello dell'ultimo giorno lavorativo.
- Se vuoi il cambio **esatto applicato dalla tua carta** (lo trovi nell'app della banca), **tocca la riga del cambio**
  e scrivi quanti euro vale 1 unità della valuta (es. 1,21). La riga mostra "inserito da te"; puoi tornare al cambio BCE.

**Comodità**
- L'app **ricorda l'ultima valuta usata**: a Londra, dalla seconda spesa in poi, propone già la sterlina. Al ritorno
  scegli di nuovo **EUR**.
- I cambi scaricati vengono **salvati sul telefono (cifrati)**: l'app funziona anche **senza internet** usando l'ultimo
  cambio salvato. Se non ne ha nessuno, ti chiede di inserirlo a mano.
- 👉 **Prima di partire** apri una volta il modulo di una spesa, scegli la valuta con internet attivo, poi torna
  indietro: così il cambio è già salvato.

**Valute disponibili (16)**: EUR, GBP (sterlina), USD (dollaro USA), CHF (franco svizzero), JPY (yen), CAD, AUD, SEK,
NOK, DKK, PLN, CZK, HUF, TRY, CNY, THB.

**Cosa resta in euro**: tutto. Totali, saldo, budget, grafici, wallet e statistiche sono sempre in euro; la valuta
originale è un'informazione in più sulla singola spesa. Nell'export CSV ci sono le colonne "Importo originale" e
"Cambio".

**Privacy**: per scaricare il cambio l'app invia al servizio pubblico `frankfurter.dev` solo la **sigla della valuta e
la data**, mai importi, descrizioni o altri dati.

## 5. Movimenti: cercare, filtrare, modificare

Nella scheda **Movimenti** trovi tutti i movimenti raggruppati per data. Puoi:
- **cercare** per testo (titolo, note);
- **filtrare** per tipo (entrate/uscite), mese e categoria con i filtri in alto;
- **aprire** un movimento per modificarlo o eliminarlo.

## 6. Movimenti ricorrenti

Per affitto, stipendio, abbonamenti, rate, bollette: li imposti **una volta** e l'app li registra da sola.
Si aprono da **Home → Ricorrenti** o **Altro → Gestione → Movimenti ricorrenti**.

**Creare una ricorrenza**: "+" in alto a destra, poi:
- **Uscita / Entrata**, **importo**, **titolo**, **categoria** (suggerita dal titolo);
- **Ripetizione**: mensile, settimanale o annuale, **ogni N** mesi/settimane/anni (es. ogni 2 mesi);
- **Prima scadenza** (il giorno del mese viene da qui) e, per le mensili, **"Sempre l'ultimo giorno del mese"**;
- **Come registrarla**: **Automatica** (il giorno della scadenza il movimento si registra da solo, anche se apri l'app
  giorni dopo) oppure **Da confermare** (te la propongo in Home: confermi l'importo — utile per bollette che cambiano —
  o la salti);
- **Fine**: mai, a una certa data, o dopo N volte (es. 12 rate);
- **Metodo di pagamento** e **note**.

Sotto il modulo vedi la frase riassuntiva ("Ogni mese, il giorno 27") e le **prossime tre date**. Se la prima scadenza è
nel passato puoi scegliere se registrare anche le scadenze passate (lascialo spento se le avevi già inserite a mano).

**La pagina Ricorrenti** mostra: uscite ed entrate **fisse al mese** e quanto ti resta dopo le spese fisse; le scadenze
**da confermare**; i **prossimi 30 giorni**; l'elenco delle ricorrenze (tocca per modificarle, ⏸ per metterle in pausa);
in fondo **"Sembrano ricorrenti"**: movimenti che si ripetono ogni mese con un importo simile, da trasformare in
ricorrenza con un tocco.

I movimenti creati da una ricorrenza hanno l'icona 🔁 e si modificano o eliminano come gli altri. Ogni scadenza si
registra **una sola volta** (anche riaprendo l'app più volte). Eliminando una ricorrenza i movimenti già registrati
restano. Le ricorrenze sono nei backup.

## 7. Categorie

**Altro → Gestione → Categorie.** In alto scegli **Uscite** o **Entrate**; per ogni categoria vedi quanti movimenti
contiene e il totale. L'ordine può essere standard, **più usate** o alfabetico.

**Tocca una categoria qualsiasi (anche predefinita)** per cambiare:
- **nome**, **icona** (56 proposte, oppure scrivi un'emoji qualsiasi) e **colore** (18 proposti, oppure uno a scelta con
  l'ultimo pallino);
- **parole chiave**: separate da virgole (es. "esselunga, lidl, mercato"). Se il titolo di un nuovo movimento ne
  contiene una, l'app propone questa categoria;
- **Nascondi nella scelta**: la categoria non compare più quando registri un movimento, ma quelli già registrati restano.

Azioni:
- **Unisci in un'altra categoria**: sposta tutti i movimenti (e il budget) nella categoria che scegli. Perfetto per
  sistemare i doppioni dopo un'importazione. Se l'origine è predefinita viene nascosta, se è tua viene eliminata.
- **Ripristina l'originale** (solo predefinite modificate): torna a nome, icona e colore di fabbrica.
- **Elimina categoria** (solo le tue): se contiene movimenti, l'app chiede dove spostarli.

Per creare una categoria nuova tocca **"+"** in basso a destra.

## 8. Budget mensili

Nella scheda **Budget** tocca **"+"**: scegli una categoria di spesa, l'importo mensile e la soglia di avviso
(es. 80%). La barra diventa **gialla** quando ti avvicini al limite e **rossa** quando lo superi. Con le notifiche
attive ricevi anche un avviso.

## 9. Obiettivi di risparmio

Da **Altro → Gestione → Obiettivi di risparmio** crei un obiettivo con nome, importo da raggiungere ed eventuale
scadenza. Con **"+ Aggiungi"** sulla card registri un versamento e la percentuale avanza.

## 10. Analisi e suggerimenti

Si apre dall'icona del **grafico** in alto nella Home (o da Altro → Gestione → Analisi e suggerimenti). Tutto è
calcolato **sul telefono**: nessun dato viene inviato a servizi esterni.

**Periodo**: in alto scegli **Mese**, **3 mesi**, **6 mesi**, **Anno** o **Tutto**; con le frecce vai ai periodi
precedenti. L'app ricorda la tua scelta.

**Cosa trovi** (dall'alto in basso):
- **Uscite, Entrate, Risparmio, Media al giorno**, con la variazione rispetto al periodo precedente (▲ ▼). Se il periodo
  è in corso si confrontano gli stessi giorni (es. 1–27 novembre con 1–27 ottobre). Le uscite in calo sono verdi.
- **Andamento**: nel mese, la spesa che si accumula giorno per giorno confrontata con il mese prima (capisci subito se
  stai spendendo più del solito); negli altri periodi, entrate, uscite e saldo mese per mese.
- **Categorie**: uscite o entrate, a **ciambella** o a **barre**, con percentuale, numero di movimenti e variazione.
  **Tocca una categoria** per aprire la sua **scheda**: ultimi 12 mesi con la media, mese più caro, dove spendi di più in
  quella categoria, ultimi movimenti e "Vedi tutti i movimenti".
- **Giorno per giorno** (solo nel mese): un calendario; più il giorno è scuro, più hai speso.
- **Giorni della settimana**: quanto spendi in media il lunedì, il martedì… e il giorno più caro.
- **Dove spendi di più**: i negozi/titoli più ricorrenti, raggruppati anche se scritti in modo un po' diverso.
- **Spese più grandi**: le 5 maggiori del periodo (toccale per aprirle).
- **Spese in valuta estera**: per ogni valuta il totale originale (es. 230 £) e il controvalore in euro.
- **Come paghi**: carta, contanti… (se indichi il metodo di pagamento).
- In fondo: obiettivi di risparmio e suggerimenti (spese ricorrenti, previsione di fine mese, consigli).

**Personalizzare la Home**: in fondo alla Home tocca **"Personalizza la Home"** e scegli quali sezioni vedere
(riepilogo del mese, andamento, spese per categoria, suggerimenti, movimenti recenti) e se l'andamento deve coprire 6 o
12 mesi. Toccando una fetta del grafico delle categorie si apre la scheda della categoria.

## 11. Andamento per giorno, settimana, mese e anno

Si apre da **Home → Andamento** (o da Analisi → "Andamento per giorno, settimana, mese e anno"). In alto scegli
**Giorno** (ultimi 31 giorni), **Settimana** (12 settimane, da lunedì a domenica), **Mese** (12 mesi) o **Anno** (tutti
gli anni con dati); con le frecce vai indietro nel tempo.

- **Uscite** ed **Entrate** in due schede separate: totale, variazione rispetto al periodo prima, **media** e
  **mediana** per giorno/settimana/mese, periodo **più caro** e **più leggero** (o migliore, per le entrate), periodi
  **senza uscite**, numero di movimenti, **saldo** e **percentuale risparmiata**. I periodi precedenti al tuo primo
  movimento non contano nelle medie.
- **Grafico**: barre di entrate e uscite con il saldo; puoi vedere solo uscite o solo entrate (con la linea della media)
  e il saldo **cumulato**. Tocca una barra per aprire quel periodo.
- **Elenco dei periodi** (dal più recente): tocca una riga per vedere saldo, categorie (toccale per la scheda) e
  movimenti di quel giorno/settimana/mese/anno.
- **Altre analisi** sull'intervallo scelto: dove vanno le uscite e da dove arrivano le entrate; **spese fisse e
  variabili**; **piccole e grandi spese** (quanto pesano quelle sotto i 10 €); **abitudini** (spesa media e tipica,
  giorni senza spese, serie più lunga senza spese, giorno record); **proiezione dell'anno in corso** a questo ritmo.

### Stima di fine mese

In Home (e in Analisi, nel mese in corso) la scheda **"Stima di fine mese"** mostra:
- il **saldo previsto** a fine mese;
- **uscite** fatte e previste, con un **intervallo plausibile** e il segno di "oggi" sulla barra; **entrate** ricevute e
  attese (dalle ricorrenze e dalle entrate ricorrenti del mese scorso non ancora arrivate);
- se stai spendendo **più o meno del solito** a questo punto del mese;
- **quanto puoi ancora spendere al giorno** per chiudere in pari;
- le **spese eccezionali** (molto più grandi del solito), che contano nel totale ma non alzano il ritmo giornaliero;
- le **scadenze in arrivo** questo mese.

Come è calcolata (anche in "Come è calcolata?" nella scheda): uscite previste = già fatte + fisse in arrivo + spese
variabili dei giorni che mancano, a un ritmo che unisce questo mese e la media dei 3 mesi precedenti (a inizio mese
pesa di più lo storico, verso la fine il mese in corso). L'etichetta in alto dice quanto è affidabile.

## 12. Wallet condivisi

Servono per dividere le spese con altre persone (coinquilini, viaggi, coppia). Serve un **account**
([§15](#15-account-facoltativo)).

1. **Condivisi → Wallet** → crea un wallet e condividi il **codice invito**; gli altri lo inseriscono per entrare.
2. Per ogni spesa indichi **chi ha pagato** e **come si divide**: in parti uguali, in percentuale o per importi.
3. L'app calcola i saldi e **chi deve a chi** con il minor numero di passaggi.
4. Quando qualcuno restituisce i soldi, tocca **"Saldato"**.

> I wallet condivisi sono l'unica parte che sta sul server (in chiaro per i membri del wallet), perché gli altri devono
> poterli vedere. I tuoi movimenti personali restano sul telefono.

## 13. Carte fedeltà

**Condivisi → Carte fedeltà**: aggiungi le carte (scrivendo il codice o **scansionandolo** con la fotocamera) e mostrale
alla cassa con il codice a barre o il QR. Puoi tenerle per te o condividerle con i membri di un wallet.

## 14. Sicurezza: PIN, blocco, importi nascosti

Tutti i dati sono **sempre cifrati** sul telefono (AES-256). Per proteggerli anche da chi ha in mano il telefono
sbloccato, attiva il PIN.

**Attivare il PIN o la password**: **Altro → Sicurezza e privacy → "Attiva PIN o password"**. Scegli un PIN di 6 cifre
(quelli troppo facili come 123456 o 000000 vengono rifiutati) oppure una password. Da quel momento l'app si apre solo
con il codice.

**Opzioni**
- **Blocco automatico**: dopo quanto tempo in background l'app richiede di nuovo il PIN.
- **Copri l'app in background**: nasconde i dati nell'anteprima delle app aperte.
- **Blocca adesso**: blocca subito l'app.
- **Nascondi gli importi**: sfoca saldi, importi e grafici (utile in pubblico). Lo stesso effetto si ottiene toccando
  l'**occhio** in alto nella Home.
- **Cambia PIN / Disattiva il blocco**.

**Tentativi sbagliati**: dopo 5 PIN errati bisogna aspettare, con attese sempre più lunghe (da 30 secondi fino a 15
minuti).

**Se dimentico il PIN?** Nessuno può recuperarlo, nemmeno lo sviluppatore: è questo che rende i dati sicuri. Nella
schermata di blocco c'è "Hai dimenticato il PIN?", che **cancella i dati dal dispositivo**; poi puoi ripristinarli da un
backup cifrato (file o cloud) con la sua password. Per questo conviene fare un backup ogni tanto.

## 15. Account (facoltativo)

L'app funziona benissimo **senza account**. L'account serve per **wallet condivisi**, **carte condivise**,
**backup sul cloud** e **passaggio dei movimenti tra computer e iPhone**.

- **Altro → Account → Crea un account / Accedi**, oppure l'icona dell'**omino** in alto a destra nella Home.
  **Dal computer** (browser) la Home mostra anche l'invito "Hai un account FinanzAI? Accedi" finché non accedi
  (o tocchi "Non ora"); nella presentazione iniziale c'è "Hai già un account? Accedi".
- Alla registrazione ricevi un **codice di recupero**: **salvalo** (password manager, foto, foglio). Serve se dimentichi
  la password: "Password dimenticata?" nella schermata di accesso, con email e codice. Un nuovo codice si genera da
  Altro → Account.
- Puoi cambiare il **nome visibile** (quello che vedono gli altri nei wallet), la password, uscire o eliminare l'account.
- **Uscire dall'account non cancella** i tuoi dati personali dal telefono.

## 16. Usare FinanzAI dal computer (passaggio tra dispositivi)

**Perché dal computer non vedo i miei movimenti?** Perché i movimenti **stanno solo sul dispositivo** (cifrati), non
sul cloud: accedere con lo stesso account dal computer non basta, e questo è voluto (nessuno sul server può leggerli).

**Il passaggio tra dispositivi** (Altro → Passaggio tra dispositivi, serve l'account) risolve senza tenere i dati sul
cloud:

1. **Sull'iPhone** (dall'icona sulla Home): "Attiva su questo dispositivo" → **Principale** → scegli una **password di
   passaggio** (diversa da quella dell'account; non viene mai inviata al server).
2. **Sul computer**, con lo stesso account: "Attiva su questo dispositivo" → **Invia al principale** → la **stessa**
   password (se è diversa l'app la rifiuta).
3. Per avere i dati sul computer: sull'iPhone **"Manda i miei dati agli altri dispositivi"**, sul computer **"Ricevi i
   dati dal principale"**. La copia viaggia cifrata e viene **cancellata dal cloud appena ricevuta** (o quando la elimini).
4. Da quel momento ogni movimento **aggiunto, modificato o eliminato sul computer** parte da solo, cifrato, verso una
   "casella" sul cloud. **Appena apri l'app sull'iPhone** le modifiche vengono applicate (avviso "Arrivati N movimenti
   dall'altro dispositivo") e la casella viene **svuotata**: sul cloud non resta nulla. Puoi anche toccare "Controlla se
   sono arrivati movimenti".

Quando i movimenti arrivano sull'iPhone compare un **riepilogo completo** (quanti, totale, per giorno e per categoria),
dentro l'app e — con le notifiche attive — come notifica. Sul computer la Home mostra quanti movimenti sono "in viaggio
verso il dispositivo principale"; in Altro lo stato dice
"Tutto consegnato" quando l'iPhone li ha ricevuti. Le modifiche fatte **sull'iPhone** non vanno da sole al computer: se
ti serve, rimanda la copia (punto 3). Se hai inserito o importato movimenti sul computer **prima** di attivare il passaggio (o prima di accedere), non sono
partiti: sul computer tocca **"Rimanda al principale i movimenti di questo dispositivo"** (anche solo da una certa data);
l'iPhone aggiunge solo quelli che non ha già. Se dimentichi la password di passaggio: "Reimposta la password di passaggio"
(cancella casella e copia dal cloud; il backup resta) e riattivalo su tutti i dispositivi.

## 17. Backup e ripristino

**Backup su file (consigliato)**
1. **Altro → Backup e dati → Esporta backup cifrato**.
2. Scegli una **password** (diversa dal PIN, e da non dimenticare).
3. Su iPhone si apre il menu di condivisione: scegli **"Salva su File"** (iCloud Drive) o mandalo a te stesso.

**Ripristino da file**: **Altro → Backup e dati → Ripristina da file**, scegli il file e inserisci la password. L'app
verifica che il file non sia stato alterato. ⚠️ Sostituisce i dati attuali.

**Backup sul cloud** (con account): **Altro → Backup sul cloud → Salva backup cifrato sul cloud**. Il backup viene
cifrato **sul telefono** con una tua password prima di partire: il server riceve solo dati illeggibili. Da lì puoi
anche **ripristinare** (su questo o su un altro dispositivo) o **eliminare** il backup. Se compare l'avviso "sul cloud
c'è ancora un backup non cifrato" (delle versioni vecchie), sostituiscilo con uno nuovo o eliminalo.

**Backup automatico**: l'app tiene da sola una copia locale all'avvio e prima delle operazioni rischiose (es. "Cancella
tutti i dati"). Si ripristina da Altro → Backup e dati → Backup automatico. Attenzione: sta sullo stesso telefono, quindi
**non protegge** se perdi il telefono o cancelli l'icona.

**Inserimento massivo** (Altro → Backup e dati → **Inserimento massivo**): per inserire tante spese in una volta, ad
esempio da un estratto conto.
1. **Incolla** un elenco (una riga per movimento) oppure **scegli un file** CSV, TXT o JSON. Formato:
   `data;importo;titolo;categoria;note;metodo` (la prima riga può essere un'intestazione con i nomi delle colonne, in
   qualsiasi ordine; vanno bene anche `valuta`, `cambio`, `tipo`; separatori `;`, tabulazione, `|` o `,`). Date come
   06/12/2026 o 2026-12-06; importi come 45,20, 1.234,56 o £12,50. Sono **uscite**; un'entrata ha `+` davanti o tipo
   "entrata". Le righe che iniziano con `#` sono commenti.
2. **Valute**: colonna "valuta" (GBP, sterline…), simbolo nell'importo o "Valuta delle righe senza valuta". Ogni spesa
   è convertita in euro con il **cambio BCE del suo giorno**, oppure con la colonna "cambio" (euro per 1 unità: utile
   per usare esattamente il cambio della tua banca/carta).
3. **Anteprima**: righe raggruppate **per giorno** con il totale, **uscite per categoria**, categoria modificabile riga
   per riga, "Creale" per le categorie scritte nel testo che non esistono ancora, righe sbagliate elencate e scartate,
   righe **già presenti** (stessa data, importo e titolo) non selezionate. Reinserire lo stesso elenco non crea doppioni.
4. **Aggiungi**: i movimenti vengono **aggiunti** (nulla viene sostituito; prima si salva un backup automatico) e
   compare il **riepilogo** (quanti, totale in euro e in valuta, per giorno, per categoria), anche come notifica.

Se lo fai dal **computer** con il passaggio attivo, i movimenti arrivano all'iPhone tutti insieme appena apri l'app lì,
con un'unica notifica di riepilogo.

> 💡 Abitudine consigliata: un backup cifrato su file **una volta al mese** e **prima di ogni viaggio**. Se non fai un
> backup su file o sul cloud da più di 14 giorni, la Home te lo ricorda (puoi rimandare di una settimana).

## 18. Notifiche

**Altro → Notifiche.** Su iPhone le notifiche funzionano solo se l'app è stata aggiunta alla schermata Home (iOS 16.4
o successivo) e aperta dall'icona. Puoi scegliere:
- l'**orario** dei promemoria giornalieri;
- **pagamenti ricorrenti**, **budget quasi esaurito**, **obiettivi in scadenza**;
- **spese nei wallet** e **carte fedeltà condivise** (quando un altro membro aggiunge o modifica qualcosa).

"Invia una notifica di prova" serve a controllare che arrivino.

> Dato che i tuoi dati non lasciano più il telefono, su iPhone i promemoria di budget e ricorrenze vengono calcolati
> quando apri l'app; gli avvisi dei wallet condivisi arrivano anche ad app chiusa.

## 19. Aspetto (tema chiaro/scuro)

**Altro → Aspetto**: **Chiaro**, **Scuro** o **Automatico** (segue l'impostazione dell'iPhone).

## 20. Importare da Money Manager ed esportare in CSV

- **Importa da Money Manager**: Altro → Backup e dati → "Importa da Money Manager" e scegli il file `.mmbackup`. Vedi
  un'anteprima (numero di movimenti, periodo, totali) e puoi correggere l'abbinamento delle categorie. I movimenti
  vengono **aggiunti** a quelli esistenti; reimportare lo stesso file non crea doppioni. Il file viene letto solo sul
  telefono.
- **Esporta CSV**: per Excel o Numbers. ⚠️ Il CSV **non è cifrato**: chiunque lo apra legge i movimenti. L'app chiede
  conferma prima di crearlo.

## 21. Dove sono i miei dati e chi può vederli

| Dato | Dove sta | Chi può leggerlo |
|---|---|---|
| Movimenti, budget, obiettivi, categorie, carte personali, cambi valutari | Solo sul telefono, cifrati (AES-256) | Solo tu (con il PIN, se attivo) |
| Backup su file | Dove lo salvi tu | Solo chi conosce la password del backup |
| Ricorrenze (regole) | Solo sul telefono, cifrate | Solo tu |
| Backup sul cloud | Server (Supabase), cifrato | Solo chi conosce la password del backup |
| Passaggio tra dispositivi | Server (Supabase), cifrato, **solo finché l'altro dispositivo non lo riceve** | Solo chi conosce la password di passaggio |
| Wallet condivisi e carte condivise | Server (Supabase) | Tu e i membri del wallet |
| Account | Server (email, nome visibile) | Tu |

Nessuna pubblicità, nessun tracciamento dei contenuti. La privacy policy completa è su
https://marctie.github.io/FinanzAI-Privacy/.

### Posso stare tranquillo che non perderò i dati?

Su iPhone i dati della web app stanno nella **memoria privata dell'app sulla schermata Home** (archivio del browser
WebKit: localStorage per i dati cifrati e IndexedDB per la chiave), separata da Safari. Altro → Backup e dati →
**"Dove sono i miei dati?"** ti dice anche se il sistema ha confermato di non cancellarli per fare spazio.

- **Non si perdono** chiudendo l'app, riavviando o aggiornando l'iPhone, aggiornando FinanzAI. Le app aggiunte alla
  schermata Home non sono soggette alla cancellazione automatica dei dati dei siti dopo 7 giorni di inutilizzo che
  Safari applica ai siti normali.
- **Si perdono** se elimini l'**icona** dalla schermata Home, se cancelli i dati dei siti (Impostazioni → Safari →
  Cancella cronologia e dati), se resetti, perdi o cambi l'iPhone (i dati della web app **non** passano con il backup
  iCloud dell'iPhone in modo affidabile), o se dimentichi il PIN.

Per questo l'unica vera garanzia è una **copia fuori dal telefono**: backup cifrato su File/iCloud Drive (consigliato,
una volta al mese) o backup cifrato sul cloud. Con il passaggio attivo, anche il computer può tenere una copia (ricevuta
dall'iPhone).

## 22. Problemi frequenti

**L'app è vuota / ho perso i dati.** Controlla di averla aperta **dall'icona sulla schermata Home** e non da Safari.
Se l'icona è stata eliminata, i dati di quell'installazione non ci sono più: reinstalla l'app ([§1](#1-installare-lapp-su-iphone))
e ripristina l'ultimo backup cifrato ([§17](#17-backup-e-ripristino)).

**Dal computer non trovo l'accesso.** Tocca l'icona dell'**omino** in alto a destra nella Home (oppure Altro →
Account → Accedi). Dopo l'accesso, per vedere i movimenti dell'iPhone usa il passaggio tra dispositivi
([§16](#16-usare-finanzai-dal-computer-passaggio-tra-dispositivi)).

**Un movimento inserito dal computer non arriva sull'iPhone.** Apri FinanzAI sull'iPhone (dall'icona sulla Home) e, in
Altro → Passaggio tra dispositivi, tocca "Controlla se sono arrivati movimenti". Sul computer lo stato deve essere
"Tutto consegnato" o "N modifiche in attesa"; se dice "password non coincide", reimposta la password di passaggio.

**Non vedo l'ultima versione.** Chiudi l'app dal multitasking e riaprila (anche due volte). La versione è indicata in
alto nella pagina Altro, sotto il logo.

**Il cambio della valuta non compare.** Senza internet e senza cambi salvati l'app non può convertire: tocca la riga
del cambio e inseriscilo a mano, oppure riprova con la rete.

**Ho sbagliato il PIN troppe volte.** Aspetta il tempo indicato: l'attesa si allunga a ogni gruppo di errori.

**Le notifiche non arrivano su iPhone.** Servono iOS 16.4+, l'app aperta dall'icona sulla schermata Home e il permesso
concesso (Impostazioni dell'iPhone → Notifiche → FinanzAI).

**Il file di backup non si apre.** Controlla la password (distingue maiuscole e minuscole). Se l'app dice che il file
è stato alterato, usa un'altra copia.

## 23. Domande sulle funzioni future

**Posso avere un widget sulla schermata Home dell'iPhone?** No. iOS permette i widget solo alle **app native**
(installate dall'App Store o da TestFlight), non alle web app aggiunte alla schermata Home. Servirebbe una versione iOS
nativa (Mac con Xcode e account sviluppatore Apple da 99 $/anno): idea valutata e **abbandonata** il 27/11/2026
(dettagli nel [CHATLOG](./CHATLOG.md)).

**Idee già proposte, non ancora fatte**: sblocco con Face ID; riepilogo delle spese di un viaggio per valuta;
aggiornamento dell'app Android alla 1.5.0; passaggio automatico anche dall'iPhone verso il computer.
