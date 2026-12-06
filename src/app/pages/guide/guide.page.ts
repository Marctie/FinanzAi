import { Component } from '@angular/core';

interface GuideSection {
  icon: string;
  title: string;
  items: { q: string; a: string }[];
}

@Component({
  selector: 'app-guide',
  templateUrl: './guide.page.html',
  styleUrls: ['./guide.page.scss'],
  standalone: false,
})
export class GuidePage {
  sections: GuideSection[] = [
    {
      icon: 'add-circle-outline',
      title: 'Registrare un movimento',
      items: [
        {
          q: 'Come aggiungo una spesa o un\'entrata?',
          a: 'Tocca il pulsante "+" al centro della barra in basso. Scegli Uscita o Entrata, inserisci importo, titolo, categoria, data e — se vuoi — metodo di pagamento e note. Salva per confermare.',
        },
        {
          q: 'Come funziona il suggerimento della categoria?',
          a: 'Mentre scrivi titolo e note, l\'app propone fino a tre categorie (sotto il campo Categoria) e ti dice perché: impara dai tuoi movimenti passati (se "Tigotà" è sempre stato Casa, lo propone di nuovo), riconosce le parole chiave delle categorie come parole intere ("bar" non scatta su "barbiere") e legge anche le note (titolo "Pagamento POS", nota "farmacia" → Salute). Finché non scegli tu, la categoria segue il suggerimento; appena la scegli a mano non viene più cambiata.',
        },
        {
          q: 'Posso far ripetere un movimento ogni mese?',
          a: 'Sì: attiva "Ripeti ogni mese" prima di salvare. Si crea una ricorrenza che registra il movimento da sola lo stesso giorno di ogni mese. La trovi e la modifichi in Ricorrenti.',
        },
      ],
    },
    {
      icon: 'repeat-outline',
      title: 'Movimenti ricorrenti',
      items: [
        {
          q: 'Come imposto affitto, stipendio o abbonamenti?',
          a: 'Home → Ricorrenti (o Altro → Movimenti ricorrenti) → "+". Scegli entrata o uscita, importo, titolo, categoria, la prima scadenza, la ripetizione (ogni mese, ogni N mesi, settimanale, annuale, anche "ultimo giorno del mese"), quando finisce (mai, a una data, dopo N volte), metodo di pagamento e note.',
        },
        {
          q: 'Automatica o da confermare?',
          a: 'Automatica: il giorno della scadenza il movimento si registra da solo (anche se apri l\'app giorni dopo). Da confermare: la scadenza compare in Home con un pulsante per registrarla; in Ricorrenti puoi anche correggere l\'importo (utile per le bollette) o saltarla.',
        },
        {
          q: 'L\'app riconosce da sola i pagamenti ricorrenti?',
          a: 'Sì: in fondo alla pagina Ricorrenti, "Sembrano ricorrenti" elenca i movimenti che si ripetono ogni mese con importo simile. Toccane uno per trasformarlo in ricorrenza con i campi già compilati.',
        },
      ],
    },
    {
      icon: 'pricetags-outline',
      title: 'Categorie',
      items: [
        {
          q: 'Posso creare categorie personalizzate?',
          a: 'Sì. Vai in Altro → Categorie → "+" in basso a destra. Scegli nome, tipo (entrata/uscita), un\'icona (anche un\'emoji qualsiasi), un colore (anche personalizzato) e, se vuoi, delle parole chiave per il suggerimento automatico.',
        },
        {
          q: 'Posso modificare anche le categorie predefinite?',
          a: 'Sì: tocca una categoria qualsiasi per cambiarne nome, icona, colore e parole chiave. "Ripristina l\'originale" la riporta com\'era. Le predefinite non si eliminano, ma puoi nasconderle: non compaiono più quando registri un movimento, mentre quelli già registrati restano.',
        },
        {
          q: 'Ho categorie doppie dopo l\'importazione: come le unisco?',
          a: 'Apri la categoria da togliere → "Unisci in un\'altra categoria" e scegli quella da tenere: tutti i movimenti (e il budget) passano lì. Se elimini una categoria che contiene movimenti, l\'app ti chiede dove spostarli, così non se ne perde nessuno.',
        },
      ],
    },
    {
      icon: 'bar-chart-outline',
      title: 'Andamento e stima del mese',
      items: [
        {
          q: 'Dove vedo entrate e uscite per giorno, settimana, mese e anno?',
          a: 'Home → Andamento (o Analisi → "Andamento per giorno, settimana, mese e anno"). Per ogni periodo vedi entrate e uscite separate, medie, mediana, periodo più caro e più leggero, periodi senza spese, saldo e quanto hai risparmiato. Toccando una barra o una riga si aprono categorie e movimenti di quel periodo. Sotto: spese fisse e variabili, piccole e grandi spese, abitudini (giorni senza spese, giorno record) e proiezione dell\'anno.',
        },
        {
          q: 'Come viene calcolata la stima di fine mese?',
          a: 'Uscite previste = già fatte + ricorrenti ancora in arrivo + spese variabili dei giorni che mancano, al ritmo che unisce questo mese e la media dei 3 mesi precedenti. Le spese eccezionali (molto più grandi del solito) contano nel totale ma non nel ritmo. Vedi anche se stai spendendo più o meno del solito e quanto puoi ancora spendere al giorno per chiudere in pari.',
        },
      ],
    },
    {
      icon: 'layers-outline',
      title: 'Inserimento massivo',
      items: [
        {
          q: 'Posso inserire tante spese in una volta (es. da un estratto conto)?',
          a: 'Sì: Altro → Backup e dati → "Inserimento massivo". Incolla un elenco (una riga per movimento: data;importo;titolo;categoria;note;metodo, anche con valuta e cambio) oppure scegli un file CSV, TXT o JSON. Vedi un\'anteprima per giorno e per categoria, puoi cambiare le categorie riga per riga, creare quelle mancanti ed escludere righe; quelle già presenti non sono selezionate. I movimenti vengono AGGIUNTI, non sostituiti, e prima viene salvato un backup automatico.',
        },
        {
          q: 'E le spese in sterline o in un\'altra valuta?',
          a: 'Indica la valuta in una colonna (GBP, sterline…), accanto all\'importo (£12,50) oppure scegli la valuta predefinita: ogni spesa viene convertita in euro con il cambio BCE del suo giorno, o con la colonna "cambio" (euro per 1 unità, es. quello della tua banca). Sulla card vedi l\'importo in sterline e sotto, in piccolo, il valore in euro.',
        },
        {
          q: 'Ricevo un avviso quando l\'inserimento è completato?',
          a: 'Sì: un riepilogo completo (quanti movimenti, totale in euro e in valuta, per giorno e per categoria) compare sempre dentro l\'app e, se le notifiche sono attive, anche come notifica. Lo stesso vale per i movimenti arrivati dall\'altro dispositivo e per le ricorrenze registrate in automatico. Su iPhone l\'arrivo dal computer avviene quando apri l\'app (una web app non può svegliarsi da sola).',
        },
      ],
    },
    {
      icon: 'swap-horizontal-outline',
      title: 'Usare FinanzAI dal computer',
      items: [
        {
          q: 'Se accedo dal computer vedo i movimenti dell\'iPhone?',
          a: 'Non da soli: i movimenti stanno solo sul dispositivo, non sul cloud. Per portarli sul computer attiva Altro → "Passaggio tra dispositivi" su entrambi (stessa password di passaggio), poi sull\'iPhone tocca "Manda i miei dati agli altri dispositivi" e sul computer "Ricevi i dati dal principale": la copia cifrata viene cancellata dal cloud appena ricevuta.',
        },
        {
          q: 'I movimenti che inserisco dal computer arrivano sull\'iPhone?',
          a: 'Sì, con il passaggio attivo (iPhone = principale, computer = invia): ogni movimento aggiunto, modificato o eliminato dal computer parte cifrato verso una casella sul cloud. Appena apri l\'app sull\'iPhone vengono applicati e la casella viene svuotata: sul cloud non resta nulla. La password di passaggio non lascia mai i tuoi dispositivi.',
        },
      ],
    },
    {
      icon: 'wallet-outline',
      title: 'Budget mensili',
      items: [
        {
          q: 'Come imposto un budget?',
          a: 'Vai nella scheda Budget → "+" per creare un nuovo budget su una categoria di spesa, con un importo mensile e una soglia di allerta (es. 80%). La barra diventa gialla/rossa quando ti avvicini o superi il limite.',
        },
      ],
    },
    {
      icon: 'trophy-outline',
      title: 'Obiettivi di risparmio',
      items: [
        {
          q: 'Come funzionano gli obiettivi?',
          a: 'Da Home → Obiettivi puoi creare un obiettivo con nome, importo target ed eventuale scadenza. Usa "+ Aggiungi" sulla card per registrare un contributo e far avanzare la percentuale di completamento.',
        },
      ],
    },
    {
      icon: 'stats-chart-outline',
      title: 'Analisi e insight',
      items: [
        {
          q: 'Cosa trovo nella pagina Analisi?',
          a: 'Dall\'icona del grafico in alto nella Home. Scegli il periodo (mese, 3 o 6 mesi, anno o tutto) e scorri avanti e indietro con le frecce. Vedi uscite, entrate, risparmio e media al giorno con il confronto con il periodo precedente, l\'andamento, le categorie (a ciambella o a barre), il calendario della spesa giorno per giorno, i giorni della settimana in cui spendi di più, dove spendi di più, le spese più grandi, le spese in valuta estera e i metodi di pagamento.',
        },
        {
          q: 'Come vedo l\'andamento di una categoria?',
          a: 'Tocca una categoria nell\'Analisi (o una fetta del grafico in Home): si apre la sua scheda con gli ultimi 12 mesi, la media mensile, dove spendi di più in quella categoria e gli ultimi movimenti. "Vedi tutti i movimenti" li mostra nella scheda Movimenti.',
        },
        {
          q: 'Posso scegliere cosa vedere nella Home?',
          a: 'Sì: in fondo alla Home tocca "Personalizza la Home" e scegli quali sezioni mostrare (riepilogo, andamento, categorie, suggerimenti, movimenti recenti) e se vedere l\'andamento su 6 o 12 mesi.',
        },
        {
          q: 'Da dove vengono i suggerimenti e le previsioni?',
          a: 'La Home mostra un riepilogo del mese, l\'andamento degli ultimi 6 mesi e la ripartizione per categoria. Gli insight (es. transazioni ricorrenti, previsione di fine mese) sono calcolati interamente sul tuo dispositivo con semplici regole matematiche — nessun dato lascia mai il telefono.',
        },
      ],
    },
    {
      icon: 'shield-checkmark-outline',
      title: 'Dati e backup',
      items: [
        {
          q: 'Dove sono salvati i miei dati?',
          a: 'Solo su questo dispositivo, CIFRATI (AES-256), anche se hai un account. Non vengono mai inviati da soli a nessun server: vanno sul cloud solo se premi tu "Salva backup cifrato sul cloud", e anche in quel caso partono già cifrati con una password che conosci solo tu. Fanno eccezione i wallet condivisi, che per funzionare devono essere visibili agli altri membri. Nessuna pubblicità, nessun tracciamento.',
        },
        {
          q: 'Come proteggo l\'app con un PIN?',
          a: 'Altro → Sicurezza e privacy → "Attiva PIN o password". Da quel momento i dati si aprono solo con il codice: senza, nemmeno chi ha il telefono sbloccato (o una copia dei suoi file) può leggerli. Puoi scegliere dopo quanto tempo in background richiederlo e coprire l\'app nell\'anteprima delle app aperte. Dopo 5 tentativi sbagliati bisogna attendere, con attese sempre più lunghe.',
        },
        {
          q: 'E se dimentico il PIN?',
          a: 'Per proteggerti nessuno può recuperarlo, nemmeno lo sviluppatore: puoi solo cancellare i dati dal dispositivo e ripartire da un backup cifrato (file o cloud) con la sua password. Per questo conviene fare un backup ogni tanto.',
        },
        {
          q: 'Come registro una spesa all\'estero (es. in sterline)?',
          a: 'Nel modulo della spesa tocca il simbolo della valuta accanto all\'importo e scegli, ad esempio, GBP. Scrivi l\'importo in sterline: l\'app lo converte in euro con il cambio ufficiale BCE del giorno della spesa e lo mostra sotto. Toccando la riga del cambio puoi inserire quello applicato dalla tua carta. Totali, budget e grafici restano in euro; sulla spesa vedi anche l\'importo originale. L\'app ricorda l\'ultima valuta usata e salva i cambi sul telefono, quindi funziona anche senza internet.',
        },
        {
          q: 'Come nascondo gli importi in pubblico?',
          a: 'Tocca l\'occhio in alto nella Home: saldi, importi e grafici vengono sfocati finché non lo tocchi di nuovo.',
        },
        {
          q: 'Su iPhone, quando rischio di perdere i dati?',
          a: 'iOS cancella i dati di una web app se elimini la sua icona dalla schermata Home o se cancelli i dati dei siti web da Impostazioni → Safari. Aprila sempre dall\'icona nella schermata Home e tieni un backup cifrato aggiornato (Altro → Backup e dati).',
        },
        {
          q: 'Come funzionano i wallet condivisi?',
          a: 'Da Condivisi → Wallet crei un wallet e lo condividi con un codice invito. Ogni spesa indica chi ha pagato e come si divide (parti uguali, percentuale o importi): FinanzAI calcola chi deve a chi. Quando qualcuno restituisce i soldi tocca "Saldato".',
        },
        {
          q: 'E le carte fedeltà?',
          a: 'Da Condivisi → Carte fedeltà aggiungi le carte (anche scansionandole) e le mostri alla cassa dal telefono. Puoi tenerle per te o condividerle con i membri di un wallet.',
        },
        {
          q: 'Ho dimenticato la password',
          a: 'Usa "Password dimenticata?" nella schermata di accesso con la tua email e il codice di recupero che hai salvato alla registrazione. Puoi generarne uno nuovo da Altro → Account.',
        },
        {
          q: 'Come faccio un backup?',
          a: 'Altro → Backup e dati → "Esporta backup cifrato": scegli una password e il file viene protetto con essa (su iPhone si apre il menu di condivisione: scegli "Salva su File"). Per ripristinarlo su questo o un altro dispositivo usa "Ripristina da file" e inserisci la password: l\'app verifica che il file non sia stato alterato. Con un account puoi anche salvare un backup cifrato sul cloud.',
        },
        {
          q: 'Cosa succede se cancello tutti i dati?',
          a: 'Altro → "Cancella tutti i dati" elimina movimenti, budget, obiettivi, categorie e carte personali da questo dispositivo. Resta un backup automatico locale (ripristinabile da Backup e dati); per sicurezza fai anche un backup cifrato prima.',
        },
      ],
    },
  ];
}
