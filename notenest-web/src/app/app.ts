import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';
import { Theme } from './theme';
import { Workspace } from './workspace';

@Component({
  selector: 'app-root',
  imports: [Auth, Workspace],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <div class="grid h-dvh place-items-center">
        <div class="size-8 animate-spin rounded-full border-4 border-orange-500/20 border-t-orange-500"></div>
      </div>
    } @else if (api.user()) {
      <app-workspace />
    } @else {
      <app-auth />
    }
  `,
})
export class App {
  protected readonly api = inject(Api);
  protected readonly loading = signal(true);

  constructor() {
    inject(Theme); // applies the saved or system theme
    this.api.restore().catch(() => {}).finally(() => this.loading.set(false));
  }
}
