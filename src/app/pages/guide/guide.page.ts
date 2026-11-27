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
          q: 'A cosa serve il "suggerimento categoria"?',
          a: 'Mentre scrivi il titolo, l\'app propone automaticamente una categoria in base a parole chiave (es. "Esselunga" → Spesa). Puoi sempre cambiarla manualmente dal menu a tendina.',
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
