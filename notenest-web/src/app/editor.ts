import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { Note, NoteInput, Notebook } from './api';
import { Icon } from './icon';

@Component({
  selector: 'app-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (submit)="submit($event)" (keydown.control.s)="submit($event)" (keydown.meta.s)="submit($event)"
      class="flex min-h-[34rem] flex-1 flex-col gap-4">
      <input aria-label="Title" placeholder="Untitled note" required maxlength="200"
        class="w-full bg-transparent text-4xl leading-tight font-semibold tracking-tight outline-none placeholder:opacity-40"
        [value]="title()" (input)="title.set($any($event.target).value); changed.emit()" />
      <p class="-mt-2 text-sm opacity-70">{{ note() ? formatDate(note()!.updatedAt) : 'New note' }}</p>

      <div class="flex flex-wrap items-center gap-2">
        @for (t of tagList(); track t) {
          <span class="pill gap-1.5 pr-2">#{{ t }}
            <button type="button" class="grid size-4 cursor-pointer place-items-center rounded-full hover:bg-black/10 dark:hover:bg-white/20"
              [attr.aria-label]="'Remove tag ' + t" (click)="removeTag(t)"><app-icon name="close" class="size-3" /></button>
          </span>
        }
        <input aria-label="Add tag" placeholder="Add tag + Enter" maxlength="50"
          class="min-w-28 flex-1 bg-transparent py-1 text-sm outline-none placeholder:opacity-60"
          [value]="tagDraft()" (input)="tagDraft.set($any($event.target).value)"
          (keydown)="tagKey($event)" (blur)="addTag()" />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <select aria-label="Notebook" class="field-soft rounded-full" [value]="notebookId() ?? ''"
          (change)="chosenNotebook.set($any($event.target).value || null); changed.emit()">
          <option value="">No notebook</option>
          @for (n of notebooks(); track n.id) {
            <option [value]="n.id" [selected]="n.id === notebookId()">{{ n.name }}</option>
          }
        </select>
        <button type="button" role="switch" [attr.aria-checked]="pinned()" (click)="pinned.set(!pinned()); changed.emit()"
          class="btn" [class]="pinned() ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900' : 'bg-white/75 dark:bg-white/10'">
          <app-icon name="star" class="size-4" [fill]="pinned()" /> Pinned
        </button>
        <button type="button" role="switch" [attr.aria-checked]="archived()" (click)="archived.set(!archived()); changed.emit()"
          class="btn" [class]="archived() ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900' : 'bg-white/75 dark:bg-white/10'">
          <app-icon name="archive" class="size-4" /> Archived
        </button>
      </div>

      <textarea aria-label="Content" placeholder="Start writing…" maxlength="100000"
        class="field-soft min-h-64 flex-1 resize-none rounded-3xl p-5 leading-relaxed"
        [value]="content()" (input)="content.set($any($event.target).value); changed.emit()"></textarea>

      <div class="flex items-center gap-2">
        <span class="mr-auto inline-flex items-center gap-1 text-sm opacity-70">
          @if (justSaved()) { <app-icon name="check" class="size-4" /> Saved }
        </span>
        @if (note()) { <button type="button" class="btn-danger" (click)="removed.emit()">Delete</button> }
        <button class="btn-dark" [disabled]="saving() || !title().trim()">
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </div>
    </form>
  `,
})
export class Editor {
  readonly note = input<Note | null>(null);
  readonly notebooks = input.required<Notebook[]>();
  readonly defaultNotebookId = input<string | null>(null);
  /** Changing this key loads the editor from `note` again (opening a note, or starting a new one). */
  readonly resetKey = input('');
  readonly saving = input(false);
  readonly justSaved = input(false);
  readonly saved = output<NoteInput>();
  readonly removed = output<void>();
  readonly changed = output<void>();

  protected readonly title = signal('');
  protected readonly content = signal('');
  protected readonly tagList = signal<string[]>([]);
  protected readonly tagDraft = signal('');
  protected readonly pinned = signal(false);
  protected readonly archived = signal(false);
  // undefined = not chosen yet, so a new note follows the default even if notebooks load late
  protected readonly chosenNotebook = signal<string | null | undefined>(undefined);
  protected readonly notebookId = computed(() => {
    const chosen = this.chosenNotebook();
    return chosen === undefined ? this.defaultNotebookId() : chosen;
  });

  constructor() {
    effect(() => {
      this.resetKey();
      untracked(() => {
        const n = this.note();
        this.title.set(n?.title ?? '');
        this.content.set(n?.content ?? '');
        this.tagList.set(n ? [...n.tags] : []);
        this.tagDraft.set('');
        this.pinned.set(n?.isPinned ?? false);
        this.archived.set(n?.isArchived ?? false);
        this.chosenNotebook.set(n ? n.notebookId : undefined);
      });
    });
  }

  protected formatDate(iso: string) {
    const d = new Date(iso);
    return `${d.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })} | ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  }

  protected tagKey(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault(); // Enter must add the tag, not submit the note
      this.addTag();
    } else if (event.key === 'Backspace' && !this.tagDraft() && this.tagList().length) {
      this.tagList.update((l) => l.slice(0, -1));
      this.changed.emit();
    }
  }

  protected addTag() {
    const name = this.tagDraft().trim().replace(/^#+/, '').toLowerCase();
    this.tagDraft.set('');
    if (!name || this.tagList().includes(name) || this.tagList().length >= 20) return;
    this.tagList.update((l) => [...l, name]);
    this.changed.emit();
  }

  protected removeTag(tag: string) {
    this.tagList.update((l) => l.filter((t) => t !== tag));
    this.changed.emit();
  }

  protected submit(event: Event) {
    event.preventDefault();
    this.addTag();
    if (this.saving() || !this.title().trim()) return;
    this.saved.emit({
      title: this.title(),
      content: this.content(),
      notebookId: this.notebookId(),
      isPinned: this.pinned(),
      isArchived: this.archived(),
      tags: this.tagList(),
    });
  }
}
