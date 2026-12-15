import { Injectable, signal, effect, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';

export type ThemeMode = 'light' | 'dark' | 'auto';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private authService = inject(AuthService);

  themeMode = signal<ThemeMode>('light');
  positiveColor = signal<string>('blue');
  negativeColor = signal<string>('red');

  // Resolved theme ('light' or 'dark') actually applied to DOM
  resolvedThemeMode = signal<'light' | 'dark'>('light');

  constructor() {
    this.loadPreferences();

    // Effect strictly applies DOM and localStorage state; server persistence
    // is triggered only by explicit user actions so syncFromServer never echoes a PATCH.
    effect(() => {
      const currentMode = this.themeMode();
      const pos = this.positiveColor();
      const neg = this.negativeColor();

      const effectiveMode = currentMode === 'auto' ? this.getAutoTheme() : currentMode;
      this.resolvedThemeMode.set(effectiveMode);
      this.applyTheme(effectiveMode, pos, neg);

      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('themeMode', currentMode);
        localStorage.setItem('themePos', pos);
        localStorage.setItem('themeNeg', neg);
      }
    });

    // Periodically recheck time for auto mode (every 60s)
    if (typeof window !== 'undefined') {
      setInterval(() => {
        if (this.themeMode() === 'auto') {
          const effectiveMode = this.getAutoTheme();
          if (this.resolvedThemeMode() !== effectiveMode) {
            this.resolvedThemeMode.set(effectiveMode);
            this.applyTheme(effectiveMode, this.positiveColor(), this.negativeColor());
          }
        }
      }, 60000);
    }
  }

  getAutoTheme(): 'light' | 'dark' {
    const hour = new Date().getHours();
    return (hour >= 19 || hour < 7) ? 'dark' : 'light';
  }

  syncFromServer(prefs: { themeMode?: string; themePos?: string; themeNeg?: string }) {
    const nextMode: ThemeMode =
      prefs.themeMode === 'light' || prefs.themeMode === 'dark' || prefs.themeMode === 'auto'
        ? prefs.themeMode
        : 'light';
    this.themeMode.set(nextMode);
    this.positiveColor.set(prefs.themePos || 'blue');
    this.negativeColor.set(prefs.themeNeg || 'red');
  }

  private loadPreferences() {
    if (typeof localStorage === 'undefined') return;
    const savedMode = localStorage.getItem('themeMode') as ThemeMode;
    const savedPos = localStorage.getItem('themePos');
    const savedNeg = localStorage.getItem('themeNeg');

    if (savedMode === 'dark' || savedMode === 'light' || savedMode === 'auto') {
      this.themeMode.set(savedMode);
    } else {
      this.themeMode.set('light');
    }

    if (savedPos) this.positiveColor.set(savedPos);
    if (savedNeg) this.negativeColor.set(savedNeg);
  }

  private persistToServer() {
    if (this.authService.isAuthenticated) {
      this.authService.updatePreferences({
        themeMode: this.themeMode(),
        themePos: this.positiveColor(),
        themeNeg: this.negativeColor()
      }).subscribe({
        error: (err) => console.error('Failed to sync theme:', err)
      });
    }
  }

  private applyTheme(mode: 'light' | 'dark', pos: string, neg: string) {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;

    if (mode === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }

    html.setAttribute('data-theme-pos', pos);
    html.setAttribute('data-theme-neg', neg);
  }

  toggleMode() {
    this.themeMode.update(m => {
      if (m === 'light') return 'dark';
      if (m === 'dark') return 'auto';
      return 'light';
    });
    this.persistToServer();
  }

  setThemeMode(mode: ThemeMode) {
    this.themeMode.set(mode);
    this.persistToServer();
  }

  setPositiveColor(color: string) {
    this.positiveColor.set(color);
    this.persistToServer();
  }

  setNegativeColor(color: string) {
    this.negativeColor.set(color);
    this.persistToServer();
  }
}
