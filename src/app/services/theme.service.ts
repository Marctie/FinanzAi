import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ThemeMode } from '../models/user-preferences.model';
import { THEME_KEY, applyThemeClass, savedTheme } from '../core/theme.util';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private theme$ = new BehaviorSubject<ThemeMode>('system');

  get currentTheme$() { return this.theme$.asObservable(); }
  get currentTheme(): ThemeMode { return this.theme$.value; }

  init(): void {
    this.applyTheme(savedTheme());
  }

  setTheme(mode: ThemeMode): void {
    try { localStorage.setItem(THEME_KEY, mode); } catch { /* */ }
    this.applyTheme(mode);
  }

  private applyTheme(mode: ThemeMode): void {
    this.theme$.next(mode);
    applyThemeClass(mode);
  }
}
