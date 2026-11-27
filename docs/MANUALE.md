# Manuale d'uso di FinanzAI

> Versione dell'app: **1.4.0** · ultimo aggiornamento del manuale: 27 novembre 2026.
> Guida pratica per chi usa l'app (soprattutto su iPhone come web app). Le stesse risposte brevi sono anche
> nell'app, in **Altro → Guida all'uso**. Per i dettagli tecnici vedi il [README](../README.md); per la cronologia
> delle modifiche il [CHATLOG](./CHATLOG.md).

## Indice

1. [Installare l'app su iPhone](#1-installare-lapp-su-iphone)
2. [Com'è fatta l'app](#2-comè-fatta-lapp)
3. [Registrare spese ed entrate](#3-registrare-spese-ed-entrate)
4. [Spese in valuta estera (viaggi)](#4-spese-in-valuta-estera-viaggi)
5. [Movimenti: cercare, filtrare, modificare](#5-movimenti-cercare-filtrare-modificare)
6. [Categorie](#6-categorie)
7. [Budget mensili](#7-budget-mensili)
8. [Obiettivi di risparmio](#8-obiettivi-di-risparmio)
9. [Analisi e suggerimenti](#9-analisi-e-suggerimenti)
10. [Wallet condivisi](#10-wallet-condivisi)
11. [Carte fedeltà](#11-carte-fedeltà)
12. [Sicurezza: PIN, blocco, importi nascosti](#12-sicurezza-pin-blocco-importi-nascosti)
13. [Account (facoltativo)](#13-account-facoltativo)
14. [Backup e ripristino](#14-backup-e-ripristino)
15. [Notifiche](#15-notifiche)
16. [Aspetto (tema chiaro/scuro)](#16-aspetto-tema-chiaroscuro)
17. [Importare da Money Manager ed esportare in CSV](#17-importare-da-money-manager-ed-esportare-in-csv)
18. [Dove sono i miei dati e chi può vederli](#18-dove-sono-i-miei-dati-e-chi-può-vederli)
19. [Problemi frequenti](#19-problemi-frequenti)
20. [Domande sulle funzioni future](#20-domande-sulle-funzioni-future)

---

## 1. Installare l'app su iPhone

1. Apri **https://marctie.github.io/FinanzAi/** in **Safari** (non in Chrome o in altre app).
2. Tocca **Condividi** (il quadrato con la freccia) → **Aggiungi a schermata Home** → **Aggiungi**.
3. Da quel momento **apri sempre FinanzAI dall'icona sulla schermata Home**: si apre a schermo intero come un'app.

> ⚠️ **Importante.** I dati della web app sono legati all'icona sulla schermata Home. Se apri il sito in Safari vedi
> un'app "vuota", con dati separati. iOS cancella i dati se **elimini l'icona** o se cancelli i dati dei siti web
> (Impostazioni → Safari → Cancella dati siti web e cronologia). Tieni sempre un **backup cifrato** aggiornato
> (vedi [§14](#14-backup-e-ripristino)).

**Aggiornamenti.** Gli aggiornamenti arrivano da soli: dopo una nuova versione, chiudi l'app dal multitasking e
riaprila (a volte servono due aperture).

Su **Android** l'app si installa dal Play Store (`com.finanzai.app`) e funziona allo stesso modo.

## 2. Com'è fatta l'app

La barra in basso ha cinque voci:

| Voce | A cosa serve |
|---|---|
| **Home** | Riepilogo del mese (entrate, uscite con il confronto con il mese scorso, saldo), andamento, spese per categoria, suggerimenti. L'**occhio** in alto nasconde gli importi, l'icona del **grafico** apre l'Analisi. In fondo, "Personalizza la Home". |
| **Movimenti** | L'elenco di tutte le spese ed entrate, con ricerca e filtri. |
| **+** (al centro) | Aggiunge una spesa o un'entrata. |
| **Budget** | I limiti di spesa mensili per categoria. |
| **Condivisi** | Wallet condivisi con altre persone e carte fedeltà. |
| **Altro** | Impostazioni: sicurezza, account, backup, notifiche, aspetto, categorie, obiettivi, analisi, guida. |

## 3. Registrare spese ed entrate

1. Tocca **+** nella barra in basso.
2. Scegli **Uscita** o **Entrata**.
3. Scrivi l'**importo** e il **titolo** (es. "Esselunga"). Mentre scrivi, l'app **suggerisce la categoria** in base
   a parole chiave: puoi sempre cambiarla.
4. Controlla **categoria** e **data** (di default è oggi).
5. Se vuoi, aggiungi il **metodo di pagamento** (contanti, carta…) e delle **note**.
6. Tocca **Salva**.

Per **modificare** o **eliminare** un movimento aprilo dalla scheda Movimenti.

## 4. Spese in valuta estera (viaggi)

Novità della 1.3.0, pensata per il viaggio a Londra ma valida per ogni valuta.

**Come si fa**
1. Tocca **+** e scrivi l'importo **nella valuta locale** (es. 12,50 per 12,50 sterline).
2. Tocca il simbolo **€** accanto all'importo e scegli la valuta (es. **GBP · Sterlina britannica**).
3. Sotto l'importo compare la conversione, ad esempio:
   *"≈ 14,97 € · 1 £ = 1,1975 € (BCE 27/11)"*.
4. Salva. La spesa viene registrata **in euro** e sulla card vedi anche l'importo originale (es. "12,50 £").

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

## 6. Categorie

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

## 7. Budget mensili

Nella scheda **Budget** tocca **"+"**: scegli una categoria di spesa, l'importo mensile e la soglia di avviso
(es. 80%). La barra diventa **gialla** quando ti avvicini al limite e **rossa** quando lo superi. Con le notifiche
attive ricevi anche un avviso.

## 8. Obiettivi di risparmio

Da **Altro → Gestione → Obiettivi di risparmio** crei un obiettivo con nome, importo da raggiungere ed eventuale
scadenza. Con **"+ Aggiungi"** sulla card registri un versamento e la percentuale avanza.

## 9. Analisi e suggerimenti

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

## 10. Wallet condivisi

Servono per dividere le spese con altre persone (coinquilini, viaggi, coppia). Serve un **account**
([§13](#13-account-facoltativo)).

1. **Condivisi → Wallet** → crea un wallet e condividi il **codice invito**; gli altri lo inseriscono per entrare.
2. Per ogni spesa indichi **chi ha pagato** e **come si divide**: in parti uguali, in percentuale o per importi.
3. L'app calcola i saldi e **chi deve a chi** con il minor numero di passaggi.
4. Quando qualcuno restituisce i soldi, tocca **"Saldato"**.

> I wallet condivisi sono l'unica parte che sta sul server (in chiaro per i membri del wallet), perché gli altri devono
> poterli vedere. I tuoi movimenti personali restano sul telefono.

## 11. Carte fedeltà

**Condivisi → Carte fedeltà**: aggiungi le carte (scrivendo il codice o **scansionandolo** con la fotocamera) e mostrale
alla cassa con il codice a barre o il QR. Puoi tenerle per te o condividerle con i membri di un wallet.

## 12. Sicurezza: PIN, blocco, importi nascosti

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

## 13. Account (facoltativo)

L'app funziona benissimo **senza account**. L'account serve solo per **wallet condivisi**, **carte condivise** e
**backup sul cloud**.

- **Altro → Account → Crea un account / Accedi**.
- Alla registrazione ricevi un **codice di recupero**: **salvalo** (password manager, foto, foglio). Serve se dimentichi
  la password: "Password dimenticata?" nella schermata di accesso, con email e codice. Un nuovo codice si genera da
  Altro → Account.
- Puoi cambiare il **nome visibile** (quello che vedono gli altri nei wallet), la password, uscire o eliminare l'account.
- **Uscire dall'account non cancella** i tuoi dati personali dal telefono.

## 14. Backup e ripristino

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

> 💡 Abitudine consigliata: un backup cifrato su file **una volta al mese** e **prima di ogni viaggio**.

## 15. Notifiche

**Altro → Notifiche.** Su iPhone le notifiche funzionano solo se l'app è stata aggiunta alla schermata Home (iOS 16.4
o successivo) e aperta dall'icona. Puoi scegliere:
- l'**orario** dei promemoria giornalieri;
- **pagamenti ricorrenti**, **budget quasi esaurito**, **obiettivi in scadenza**;
- **spese nei wallet** e **carte fedeltà condivise** (quando un altro membro aggiunge o modifica qualcosa).

"Invia una notifica di prova" serve a controllare che arrivino.

> Dato che i tuoi dati non lasciano più il telefono, su iPhone i promemoria di budget e ricorrenze vengono calcolati
> quando apri l'app; gli avvisi dei wallet condivisi arrivano anche ad app chiusa.

## 16. Aspetto (tema chiaro/scuro)

**Altro → Aspetto**: **Chiaro**, **Scuro** o **Automatico** (segue l'impostazione dell'iPhone).

## 17. Importare da Money Manager ed esportare in CSV

- **Importa da Money Manager**: Altro → Backup e dati → "Importa da Money Manager" e scegli il file `.mmbackup`. Vedi
  un'anteprima (numero di movimenti, periodo, totali) e puoi correggere l'abbinamento delle categorie. I movimenti
  vengono **aggiunti** a quelli esistenti; reimportare lo stesso file non crea doppioni. Il file viene letto solo sul
  telefono.
- **Esporta CSV**: per Excel o Numbers. ⚠️ Il CSV **non è cifrato**: chiunque lo apra legge i movimenti. L'app chiede
  conferma prima di crearlo.

## 18. Dove sono i miei dati e chi può vederli

| Dato | Dove sta | Chi può leggerlo |
|---|---|---|
| Movimenti, budget, obiettivi, categorie, carte personali, cambi valutari | Solo sul telefono, cifrati (AES-256) | Solo tu (con il PIN, se attivo) |
| Backup su file | Dove lo salvi tu | Solo chi conosce la password del backup |
| Backup sul cloud | Server (Supabase), cifrato | Solo chi conosce la password del backup |
| Wallet condivisi e carte condivise | Server (Supabase) | Tu e i membri del wallet |
| Account | Server (email, nome visibile) | Tu |

Nessuna pubblicità, nessun tracciamento dei contenuti. La privacy policy completa è su
https://marctie.github.io/FinanzAI-Privacy/.

## 19. Problemi frequenti

**L'app è vuota / ho perso i dati.** Controlla di averla aperta **dall'icona sulla schermata Home** e non da Safari.
Se l'icona è stata eliminata, i dati di quell'installazione non ci sono più: reinstalla l'app ([§1](#1-installare-lapp-su-iphone))
e ripristina l'ultimo backup cifrato ([§14](#14-backup-e-ripristino)).

**Non vedo l'ultima versione.** Chiudi l'app dal multitasking e riaprila (anche due volte). La versione è indicata in
alto nella pagina Altro, sotto il logo.

**Il cambio della valuta non compare.** Senza internet e senza cambi salvati l'app non può convertire: tocca la riga
del cambio e inseriscilo a mano, oppure riprova con la rete.

**Ho sbagliato il PIN troppe volte.** Aspetta il tempo indicato: l'attesa si allunga a ogni gruppo di errori.

**Le notifiche non arrivano su iPhone.** Servono iOS 16.4+, l'app aperta dall'icona sulla schermata Home e il permesso
concesso (Impostazioni dell'iPhone → Notifiche → FinanzAI).

**Il file di backup non si apre.** Controlla la password (distingue maiuscole e minuscole). Se l'app dice che il file
è stato alterato, usa un'altra copia.

## 20. Domande sulle funzioni future

**Posso avere un widget sulla schermata Home dell'iPhone?** No. iOS permette i widget solo alle **app native**
(installate dall'App Store o da TestFlight), non alle web app aggiunte alla schermata Home. Servirebbe una versione iOS
nativa (Mac con Xcode e account sviluppatore Apple da 99 $/anno): idea valutata e **abbandonata** il 27/11/2026
(dettagli nel [CHATLOG](./CHATLOG.md)).

**Idee già proposte, non ancora fatte**: sblocco con Face ID; riepilogo delle spese di un viaggio per valuta;
aggiornamento dell'app Android alla 1.3.0.
