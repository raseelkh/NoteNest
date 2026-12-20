import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api } from './api';
import { Icon } from './icon';

@Component({
  selector: 'app-auth',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div class="tone-1 relative w-full max-w-sm">
        <!-- stacked sticky notes behind the form -->
        <div class="tone-1 absolute inset-0 -rotate-6 rounded-[2.5rem] bg-(--tone)"></div>
        <div class="tone-0 absolute inset-0 rotate-3 rounded-[2.5rem] bg-(--tone)"></div>
        <div class="tone-3 absolute inset-0 -rotate-2 rounded-[2.5rem] bg-(--tone) opacity-80"></div>

        <form (submit)="submit($event)" class="relative space-y-5 rounded-[2.5rem] bg-white p-8 shadow-xl dark:bg-stone-900">
          <div class="space-y-3">
            <div class="grid size-12 place-items-center rounded-2xl bg-orange-500 text-white shadow-lg shadow-orange-500/30">
              <app-icon name="note" class="size-6" />
            </div>
            <h1 class="text-3xl leading-tight font-semibold tracking-tight">
              {{ isNew() ? 'Create your' : 'Welcome back to' }}<br /><span class="text-orange-500">NoteNest</span>
            </h1>
          </div>

          @if (isNew()) {
            <label class="block space-y-1.5 text-sm font-medium">Name
              <input name="displayName" required maxlength="100" autocomplete="name" class="field font-normal" />
            </label>
          }
          <label class="block space-y-1.5 text-sm font-medium">Email
            <input name="email" type="email" required autocomplete="email" class="field font-normal" />
          </label>
          <label class="block space-y-1.5 text-sm font-medium">Password
            <input name="password" type="password" required [attr.minlength]="isNew() ? 8 : null"
              [attr.autocomplete]="isNew() ? 'new-password' : 'current-password'" class="field font-normal" />
            @if (isNew()) { <span class="block text-xs font-normal text-stone-500">At least 8 characters.</span> }
          </label>

          @if (error()) {
            <p role="alert" class="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{{ error() }}</p>
          }

          <button class="btn-dark w-full py-3" [disabled]="busy()">
            {{ busy() ? 'Please wait…' : isNew() ? 'Create account' : 'Sign in' }}
          </button>
          <button type="button" class="w-full text-center text-sm text-stone-500 hover:text-orange-600 dark:text-stone-400"
            (click)="isNew.set(!isNew()); error.set('')">
            {{ isNew() ? 'I already have an account' : 'Create a new account' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class Auth {
  private readonly api = inject(Api);
  protected readonly isNew = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected async submit(event: Event) {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    const value = (name: string) => String(form.get(name) ?? '');
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.isNew()) await this.api.register(value('email'), value('password'), value('displayName'));
      else await this.api.login(value('email'), value('password'));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
