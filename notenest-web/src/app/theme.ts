import { Injectable, effect, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly dark = signal(false);

  constructor() {
    let saved: string | null = null;
    try { saved = localStorage.getItem('notenest-theme'); } catch { /* storage can be blocked */ }
    this.dark.set(saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
    effect(() => document.documentElement.classList.toggle('dark', this.dark()));
  }

  toggle() {
    this.dark.update((v) => !v);
    try { localStorage.setItem('notenest-theme', this.dark() ? 'dark' : 'light'); } catch { /* ignore */ }
  }
}
