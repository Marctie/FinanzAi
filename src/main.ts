import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { Capacitor } from '@capacitor/core';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { TelemetryService } from './app/services/telemetry.service';
import { secureStore } from './app/core/secure-store';
import { runUnlockScreen } from './app/core/lock-screen';
import { applyThemeClass } from './app/core/theme.util';

/**
 * Avvio in tre passi:
 * 1. tema (subito, per evitare il lampo bianco/nero);
 * 2. archivio cifrato: con il PIN attivo si mostra la schermata di sblocco e l'app NON viene caricata finché il PIN
 *    non è giusto; senza PIN si apre con la chiave del dispositivo (e si cifrano i dati delle versioni precedenti);
 * 3. Angular, che trova i dati già decifrati in memoria.
 */
async function start(): Promise<void> {
  applyThemeClass();
  try {
    if ((await secureStore.boot()) === 'locked') await runUnlockScreen(secureStore);
  } catch (err) {
    console.error('Archivio cifrato non disponibile', err);
    TelemetryService.reportBootstrapError(err);
    showFatal();
    return;
  }
  secureStore.installAutoLock();
  document.documentElement.classList.add('fz-ready');

  await platformBrowserDynamic().bootstrapModule(AppModule).catch(err => {
    console.error(err);
    TelemetryService.reportBootstrapError(err);
  });
}

/** Errore grave all'avvio: meglio fermarsi che aprire l'app vuota e rischiare di sovrascrivere i dati cifrati. */
function showFatal(): void {
  const box = document.createElement('div');
  box.className = 'fz-lock';
  box.innerHTML = `<div class="fz-lock-panel"><h1 class="fz-lock-title">Impossibile aprire i dati</h1>
    <p class="fz-lock-subtitle">Il browser non ha permesso di leggere l'archivio cifrato. I dati non sono stati toccati:
    chiudi l'app e riaprila. Se il problema resta, controlla di non essere in navigazione privata.</p>
    <button class="fz-lock-submit" type="button">Riprova</button></div>`;
  box.querySelector('button')!.addEventListener('click', () => location.reload());
  document.body.appendChild(box);
}

start();

// Service worker solo per la versione web (PWA): nell'app Android non serve e non va registrato.
// Percorso relativo, così funziona sia con base "/" sia con base "/FinanzAi/".
if (environment.production && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.error('Service worker non registrato', err));
  });
}

// Chiede al browser di non cancellare mai l'archivio dell'app per mancanza di spazio (Safari/iOS, Chrome).
if (!Capacitor.isNativePlatform() && navigator.storage?.persist) {
  navigator.storage.persisted().then(p => (p ? true : navigator.storage.persist())).catch(() => undefined);
}
