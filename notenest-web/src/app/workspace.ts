import { ChangeDetectionStrategy, Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { Api, Note, NoteInput, Notebook } from './api';
import { Editor } from './editor';
import { Icon } from './icon';
import { Theme } from './theme';
import { toneClass } from './tones';

type Ask = { text: string; action: string; ok: () => void };
type View = 'all' | 'pinned' | 'archived';
type Layout = 'list' | 'board' | 'sticky';

const LAYOUTS: { id: Layout; label: string; icon: string }[] = [
  { id: 'list', label: 'List', icon: 'list' },
  { id: 'board', label: 'Board', icon: 'board' },
  { id: 'sticky', label: 'Sticky', icon: 'sticky' },
];
const TILTS = ['-rotate-2', 'rotate-1', 'rotate-2', '-rotate-1'];

@Component({
  selector: 'app-workspace',
  imports: [Editor, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-dvh">
      @if (menuOpen()) {
        <div class="fixed inset-0 z-30 bg-black/40 lg:hidden" (click)="menuOpen.set(false)"></div>
      }

      <!-- Sidebar -->
      <aside class="fixed inset-y-0 left-0 z-40 flex w-72 flex-col gap-6 overflow-y-auto bg-[#faf6ec] p-5 transition-transform dark:bg-stone-950 lg:static lg:w-64 lg:shrink-0 lg:translate-x-0 lg:bg-transparent lg:pr-0 lg:pl-6"
        [class]="menuOpen() ? 'translate-x-0 shadow-2xl' : '-translate-x-full'">
        <div class="flex items-center gap-2.5 pt-1 lg:pt-5">
          <div class="grid size-9 place-items-center rounded-xl bg-orange-500 text-white shadow-md shadow-orange-500/30">
            <app-icon name="note" class="size-[1.15rem]" />
          </div>
          <strong class="text-xl tracking-tight">NoteNest</strong>
          <button class="btn-ghost ml-auto size-9 p-0" (click)="theme.toggle()" [attr.aria-label]="theme.dark() ? 'Switch to light mode' : 'Switch to dark mode'">
            <app-icon [name]="theme.dark() ? 'sun' : 'moon'" class="size-[1.1rem]" />
          </button>
        </div>

        <nav class="space-y-1" aria-label="Views">
          @for (v of views; track v.id) {
            <button class="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm font-medium transition"
              [class]="view() === v.id && !notebookId() && !tag()
                ? 'bg-amber-200/80 text-stone-900 dark:bg-amber-400/20 dark:text-amber-100'
                : 'text-stone-600 hover:bg-black/5 dark:text-stone-300 dark:hover:bg-white/10'"
              (click)="setView(v.id)">
              <app-icon [name]="v.icon" class="size-[1.1rem]" /> {{ v.label }}
            </button>
          }
        </nav>

        <section>
          <div class="mb-1 flex items-center px-4 text-xs font-semibold tracking-wider text-stone-400 uppercase">
            Notebooks
            <button class="btn-ghost ml-auto size-7 p-0" title="New notebook" aria-label="New notebook" (click)="newNotebook.set('')">
              <app-icon name="plus" class="size-4" />
            </button>
          </div>
          @if (newNotebook() !== null) {
            <form class="mb-2 flex gap-1.5 px-1" (submit)="addNotebook($event)">
              <input autofocus aria-label="Notebook name" placeholder="Notebook name" maxlength="100" class="field min-w-0 py-1.5"
                [value]="newNotebook()" (input)="newNotebook.set($any($event.target).value)" (keydown.escape)="newNotebook.set(null)" />
              <button class="btn-dark px-3">Add</button>
            </form>
          }
          @for (n of notebooks(); track n.id) {
            <div class="group flex items-center rounded-2xl pr-2 transition"
              [class]="notebookId() === n.id ? 'bg-amber-200/80 dark:bg-amber-400/20' : 'hover:bg-black/5 dark:hover:bg-white/10'">
              <button class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-stone-700 dark:text-stone-200"
                (click)="pickNotebook(n.id)">
                <app-icon name="folder" class="size-[1.1rem]" /> <span class="truncate">{{ n.name }}</span>
              </button>
              @if (notebookId() === n.id && !n.isDefault) {
                <button class="btn-danger size-7 p-0" title="Delete notebook" aria-label="Delete notebook" (click)="removeNotebook()">
                  <app-icon name="close" class="size-3.5" />
                </button>
              }
            </div>
          }
        </section>

        @if (knownTags().length) {
          <section>
            <div class="mb-2 px-4 text-xs font-semibold tracking-wider text-stone-400 uppercase">Tags</div>
            <div class="flex flex-wrap gap-1.5 px-1">
              @for (t of knownTags(); track t) {
                <button class="cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition"
                  [class]="tag() === t ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900' : 'bg-white text-stone-600 hover:bg-amber-100 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800'"
                  (click)="pickTag(t)">#{{ t }}</button>
              }
            </div>
          </section>
        }

        <div class="mt-auto flex items-center gap-3 border-t border-stone-200 pt-4 dark:border-stone-800">
          <div class="grid size-9 shrink-0 place-items-center rounded-full bg-orange-100 text-sm font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-200">{{ initial() }}</div>
          <span class="min-w-0 flex-1 truncate text-sm text-stone-500 dark:text-stone-400">{{ api.user()?.email }}</span>
          <button class="btn-ghost size-9 p-0" aria-label="Sign out" title="Sign out" (click)="api.logout()">
            <app-icon name="logout" class="size-[1.1rem]" />
          </button>
        </div>
      </aside>

      <!-- Main -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="px-5 pt-5 lg:px-8 lg:pt-8">
          <div class="mb-5 flex items-center lg:hidden">
            <button class="btn-ghost -ml-2 size-10 p-0" aria-label="Open menu" (click)="menuOpen.set(true)"><app-icon name="menu" class="size-5" /></button>
            <div class="ml-auto grid size-10 place-items-center rounded-full bg-orange-100 font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-200">{{ initial() }}</div>
          </div>

          <p class="text-sm text-stone-500 dark:text-stone-400">Hello, {{ api.user()?.displayName }}</p>
          <h1 class="mt-1 text-4xl leading-[1.08] font-semibold tracking-tight lg:text-5xl">
            {{ headline().lead }}<br />
            <span class="text-orange-500">{{ shown().length }} {{ shown().length === 1 ? 'note' : 'notes' }}</span>
          </h1>

          <div class="mt-5 flex flex-wrap items-center gap-3">
            <div class="relative min-w-52 flex-1 sm:max-w-md">
              <app-icon name="search" class="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 opacity-50" />
              <input type="search" aria-label="Search" placeholder="Search notes and tags" class="field-soft w-full rounded-full bg-white py-3 pl-11 shadow-sm dark:bg-stone-900"
                [value]="search()" (input)="search.set($any($event.target).value)" />
            </div>
            <div class="flex rounded-full bg-white p-1 shadow-sm dark:bg-stone-900" role="group" aria-label="Layout">
              @for (l of layouts; track l.id) {
                <button class="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition"
                  [class]="layout() === l.id ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900' : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'"
                  [attr.aria-pressed]="layout() === l.id" [attr.aria-label]="l.label" (click)="setLayout(l.id)">
                  <app-icon [name]="l.icon" class="size-4" /> <span class="hidden sm:inline">{{ l.label }}</span>
                </button>
              }
            </div>
            <button class="btn-accent hidden py-3 lg:inline-flex" (click)="newNote()">
              <app-icon name="plus" class="size-4" /> New note
            </button>
          </div>
        </header>

        @if (error()) {
          <div role="alert" class="mx-5 mt-4 flex items-center gap-3 rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 lg:mx-8 dark:bg-rose-950/60 dark:text-rose-300">
            <span class="flex-1">{{ error() }}</span>
            <button class="font-semibold underline" (click)="error.set('')">Dismiss</button>
          </div>
        }

        <div class="min-h-0 flex-1 overflow-auto px-5 pt-5 pb-28 lg:px-8 lg:pb-8">
          @if (shown().length === 0) {
            <div class="grid place-items-center gap-1 rounded-3xl border-2 border-dashed border-stone-300 px-4 py-16 text-center dark:border-stone-700">
              <span class="text-lg font-semibold">{{ search() ? 'Nothing matches' : 'No notes here yet' }}</span>
              <span class="text-sm text-stone-500">{{ search() ? 'Try a different search.' : 'Create one with “New note”.' }}</span>
            </div>
          } @else {
            @switch (layout()) {
              @case ('list') {
                <div class="rounded-[2rem] bg-fuchsia-200 p-3 pt-0 dark:bg-fuchsia-950/50">
                  <div class="flex items-center px-3 py-4 text-sm font-semibold">Notes <app-icon name="list" class="ml-auto size-4" /></div>
                  <ul class="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    @for (n of shown(); track n.id) {
                      <li>
                        <button class="flex h-full w-full cursor-pointer flex-col gap-3 rounded-3xl bg-(--tone) p-5 text-left text-(--ink) transition hover:-translate-y-0.5 hover:shadow-lg"
                          [class]="tone(n.id) + (isOpen(n) ? ' ring-2 ring-stone-900 dark:ring-white' : '')" (click)="open(n)">
                          <div class="flex items-center">
                            <span class="grid size-9 place-items-center rounded-full bg-white/80 text-stone-900 dark:bg-white/15 dark:text-stone-100">
                              <app-icon [name]="n.isPinned ? 'star' : 'note'" class="size-4" [fill]="n.isPinned" />
                            </span>
                            @if (notebookName(n.notebookId); as nb) { <span class="pill ml-auto">{{ nb }}</span> }
                          </div>
                          <h3 class="line-clamp-2 text-xl leading-snug font-semibold">{{ n.title }}</h3>
                          <p class="text-sm opacity-70">{{ formatDate(n.updatedAt) }}</p>
                          @if (n.content) { <p class="line-clamp-2 text-sm opacity-70">{{ n.content }}</p> }
                          <div class="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                            @for (t of n.tags.slice(0, 3); track t) { <span class="pill">{{ t }}</span> }
                            <app-icon name="arrow" class="ml-auto size-5" />
                          </div>
                        </button>
                      </li>
                    }
                  </ul>
                </div>
              }
              @case ('board') {
                <div class="flex items-start gap-4 overflow-x-auto pb-4">
                  @for (col of columns(); track col.id) {
                    <section class="w-72 shrink-0">
                      <h2 class="mb-3 flex items-center gap-2 px-1 text-sm font-semibold">
                        <app-icon name="folder" class="size-4 opacity-60" /> {{ col.name }}
                        <span class="rounded-md bg-black/5 px-1.5 text-xs font-medium text-stone-500 dark:bg-white/10">{{ col.notes.length }}</span>
                        <button class="btn-ghost ml-auto size-7 p-0" [attr.aria-label]="'New note in ' + col.name" (click)="newNote(col.id)">
                          <app-icon name="plus" class="size-4" />
                        </button>
                      </h2>
                      <ul class="space-y-2.5">
                        @for (n of col.notes; track n.id) {
                          <li>
                            <button class="w-full cursor-pointer space-y-2.5 rounded-2xl border bg-white p-3.5 text-left shadow-sm transition hover:shadow-md dark:bg-stone-900"
                              [class]="isOpen(n) ? 'border-orange-400' : 'border-stone-200 dark:border-stone-800'" (click)="open(n)">
                              <div class="flex items-start gap-2 font-semibold">
                                <app-icon [name]="n.isPinned ? 'star' : 'note'" class="mt-0.5 size-4 text-stone-400" [fill]="n.isPinned" />
                                <span class="line-clamp-2">{{ n.title }}</span>
                              </div>
                              @if (n.tags.length) {
                                <div class="flex flex-wrap gap-1.5">
                                  @for (t of n.tags.slice(0, 3); track t) {
                                    <span class="rounded-md bg-(--tone) px-2 py-0.5 text-xs font-medium text-(--ink)" [class]="tone(t)">{{ t }}</span>
                                  }
                                </div>
                              }
                              <p class="text-xs text-stone-400">{{ formatDate(n.updatedAt) }}</p>
                            </button>
                          </li>
                        } @empty {
                          <li class="rounded-2xl border border-dashed border-stone-300 px-3 py-6 text-center text-sm text-stone-400 dark:border-stone-700">No notes</li>
                        }
                      </ul>
                    </section>
                  }
                </div>
              }
              @case ('sticky') {
                <ul class="grid gap-x-7 gap-y-9 px-2 pt-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  @for (n of shown(); track n.id; let i = $index) {
                    <li class="relative">
                      @if (n.isPinned) {
                        <span class="absolute -top-2.5 left-1/2 z-10 size-5 -translate-x-1/2 rounded-full bg-red-500 shadow-md ring-4 ring-red-500/25"></span>
                      } @else {
                        <span class="absolute -top-3 left-1/2 z-10 h-6 w-16 -translate-x-1/2 -rotate-3 bg-white/60 shadow-sm backdrop-blur-sm"></span>
                      }
                      <button class="flex min-h-48 w-full cursor-pointer flex-col gap-2 rounded-sm rounded-br-[2.5rem] bg-(--tone) p-5 pt-7 text-left text-(--ink) shadow-md transition hover:rotate-0 hover:shadow-xl"
                        [class]="tone(n.id) + ' ' + tilt(i) + (isOpen(n) ? ' ring-2 ring-stone-900 dark:ring-white' : '')" (click)="open(n)">
                        <h3 class="line-clamp-2 text-lg leading-snug font-semibold">{{ n.title }}</h3>
                        <p class="line-clamp-4 text-sm whitespace-pre-line opacity-75">{{ n.content }}</p>
                        <p class="mt-auto pt-2 text-xs opacity-60">{{ formatDate(n.updatedAt) }}</p>
                      </button>
                    </li>
                  }
                </ul>
              }
            }
          }
        </div>
      </div>

      <!-- Mobile bottom bar -->
      <nav class="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-full bg-white/90 p-2 shadow-xl backdrop-blur lg:hidden dark:bg-stone-900/90" aria-label="Quick navigation">
        <button class="grid size-12 cursor-pointer place-items-center rounded-full transition" aria-label="All notes"
          [class]="view() === 'all' ? 'bg-orange-500 text-white' : 'text-stone-400'" (click)="setView('all')"><app-icon name="layers" class="size-5" /></button>
        <button class="grid size-12 cursor-pointer place-items-center rounded-full transition" aria-label="Pinned notes"
          [class]="view() === 'pinned' ? 'bg-orange-500 text-white' : 'text-stone-400'" (click)="setView('pinned')"><app-icon name="star" class="size-5" /></button>
        <button class="grid size-14 cursor-pointer place-items-center rounded-full border-2 border-orange-500 text-orange-500" aria-label="New note" (click)="newNote()"><app-icon name="plus" class="size-6" /></button>
        <button class="grid size-12 cursor-pointer place-items-center rounded-full transition" aria-label="Archived notes"
          [class]="view() === 'archived' ? 'bg-orange-500 text-white' : 'text-stone-400'" (click)="setView('archived')"><app-icon name="archive" class="size-5" /></button>
        <button class="grid size-12 cursor-pointer place-items-center rounded-full text-stone-400" aria-label="Menu" (click)="menuOpen.set(true)"><app-icon name="menu" class="size-5" /></button>
      </nav>
    </div>

    <!-- Editor drawer -->
    @if (editorOpen()) {
      <div class="fixed inset-0 z-40 animate-[fade-in_.2s_ease-out] bg-black/30" (click)="close()"></div>
      <section class="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl animate-[slide-in_.25s_ease-out] flex-col overflow-y-auto bg-(--tone) p-5 text-(--ink) shadow-2xl sm:rounded-l-[2.5rem] sm:p-8"
        [class]="selected() ? tone(selected()!.id) : 'tone-w'" aria-label="Note editor">
        <button class="btn-ghost -ml-2 mb-3 size-10 self-start p-0" aria-label="Close editor" (click)="close()"><app-icon name="back" class="size-5" /></button>
        <app-editor [note]="selected()" [notebooks]="notebooks()" [resetKey]="resetKey()" [saving]="saving()" [justSaved]="justSaved()"
          [defaultNotebookId]="defaultNotebookId()" (saved)="save($event)" (removed)="remove()" (changed)="dirty = true" />
      </section>
    }

    @if (ask(); as a) {
      <div class="fixed inset-0 z-[60] grid place-items-center bg-stone-900/50 p-4 backdrop-blur-sm" (click)="ask.set(null)">
        <div role="alertdialog" aria-modal="true" class="w-full max-w-sm space-y-5 rounded-3xl bg-white p-6 shadow-2xl dark:bg-stone-900" (click)="$event.stopPropagation()">
          <p class="text-lg font-semibold">{{ a.text }}</p>
          <div class="flex justify-end gap-2">
            <button class="btn-ghost" autofocus (click)="ask.set(null)">Cancel</button>
            <button class="btn bg-rose-600 text-white hover:bg-rose-700" (click)="ask.set(null); a.ok()">{{ a.action }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class Workspace {
  protected readonly api = inject(Api);
  protected readonly theme = inject(Theme);
  protected readonly layouts = LAYOUTS;
  protected readonly views = [
    { id: 'all' as View, label: 'All notes', icon: 'layers' },
    { id: 'pinned' as View, label: 'Pinned', icon: 'star' },
    { id: 'archived' as View, label: 'Archived', icon: 'archive' },
  ];

  protected readonly notes = signal<Note[]>([]);
  protected readonly notebooks = signal<Notebook[]>([]);
  protected readonly knownTags = signal<string[]>([]);
  protected readonly search = signal('');
  protected readonly notebookId = signal('');
  protected readonly tag = signal('');
  protected readonly view = signal<View>('all');
  protected readonly layout = signal<Layout>(this.savedLayout());
  protected readonly selected = signal<Note | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly draft = signal(0); // changes to give a new note a fresh editor
  protected readonly draftNotebook = signal('');
  protected readonly saving = signal(false);
  protected readonly justSaved = signal(false);
  protected readonly error = signal('');
  protected readonly ask = signal<Ask | null>(null);
  protected readonly newNotebook = signal<string | null>(null);
  protected readonly menuOpen = signal(false);
  protected dirty = false;
  private latest = 0;
  private savedTimer?: ReturnType<typeof setTimeout>;

  protected readonly initial = computed(() => (this.api.user()?.displayName ?? '?').trim().charAt(0).toUpperCase());
  protected readonly resetKey = computed(() => `${this.selected()?.id ?? 'new'}-${this.draft()}`);
  protected readonly defaultNotebookId = computed(
    () => this.draftNotebook() || this.notebookId() || this.notebooks().find((n) => n.isDefault)?.id || null,
  );
  protected readonly shown = computed(() =>
    this.notes().filter((n) => (this.view() !== 'pinned' || n.isPinned) && (!this.tag() || n.tags.includes(this.tag()))),
  );
  protected readonly headline = computed(() => ({
    lead: this.search() ? 'Your search found' : this.view() === 'pinned' ? 'You pinned' : this.view() === 'archived' ? 'In the archive' : 'Today you have',
  }));
  protected readonly columns = computed(() => {
    const list = this.shown();
    const all = this.notebooks();
    const cols = all
      .filter((n) => !this.notebookId() || n.id === this.notebookId())
      .map((n) => ({ id: n.id, name: n.name, notes: list.filter((x) => x.notebookId === n.id) }));
    const loose = list.filter((x) => !x.notebookId || !all.some((n) => n.id === x.notebookId));
    if (!this.notebookId() && loose.length) cols.push({ id: '', name: 'No notebook', notes: loose });
    return cols;
  });

  constructor() {
    // Reload (debounced) whenever the search or filters change.
    effect((onCleanup) => {
      this.search(); this.notebookId(); this.view();
      const timer = setTimeout(() => void this.loadNotes(), 200);
      onCleanup(() => clearTimeout(timer));
    });
    void this.run(async () => this.notebooks.set(await this.api.notebooks()));
  }

  @HostListener('document:keydown.escape')
  protected onEscape() {
    if (this.ask()) this.ask.set(null);
    else if (this.menuOpen()) this.menuOpen.set(false);
    else if (this.editorOpen()) this.close();
  }

  protected isOpen = (n: Note) => this.editorOpen() && n.id === this.selected()?.id;
  protected tone = toneClass;
  protected tilt = (i: number) => TILTS[i % TILTS.length];
  protected notebookName = (id: string | null) => this.notebooks().find((n) => n.id === id)?.name ?? '';

  private savedLayout(): Layout {
    try {
      const v = localStorage.getItem('notenest-layout');
      if (v === 'list' || v === 'board' || v === 'sticky') return v;
    } catch { /* storage can be blocked */ }
    return 'list';
  }

  protected setLayout(l: Layout) {
    this.layout.set(l);
    try { localStorage.setItem('notenest-layout', l); } catch { /* ignore */ }
  }

  protected setView(v: View) {
    this.view.set(v);
    this.notebookId.set('');
    this.tag.set('');
    this.menuOpen.set(false);
  }
  protected pickNotebook(id: string) {
    this.notebookId.set(this.notebookId() === id ? '' : id);
    this.menuOpen.set(false);
  }
  protected pickTag(t: string) {
    this.tag.set(this.tag() === t ? '' : t);
    this.menuOpen.set(false);
  }

  private async run(action: () => Promise<void>) {
    this.error.set('');
    try {
      await action();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  private loadNotes = () =>
    this.run(async () => {
      const id = ++this.latest;
      const search = this.search();
      const notebookId = this.notebookId();
      const result = await this.api.notes(search, notebookId, this.view() === 'archived');
      if (id !== this.latest) return; // ignore out-of-order responses
      this.notes.set(result);
      if (!search && !notebookId) this.knownTags.set([...new Set(result.flatMap((n) => n.tags))].sort());
    });

  private guard(go: () => void) {
    if (this.dirty && this.editorOpen()) this.ask.set({ text: 'Discard unsaved changes?', action: 'Discard', ok: go });
    else go();
  }

  protected open(note: Note) {
    this.guard(() => {
      this.dirty = false;
      this.selected.set(note);
      this.editorOpen.set(true);
    });
  }

  protected newNote(notebookId = '') {
    this.guard(() => {
      this.dirty = false;
      this.selected.set(null);
      this.draftNotebook.set(notebookId);
      this.draft.update((d) => d + 1);
      this.editorOpen.set(true);
    });
  }

  protected close() {
    this.guard(() => {
      this.dirty = false;
      this.editorOpen.set(false);
    });
  }

  protected async save(input: NoteInput) {
    this.saving.set(true);
    await this.run(async () => {
      const current = this.selected();
      const saved = current ? await this.api.updateNote(current.id, input) : await this.api.createNote(input);
      this.dirty = false;
      this.selected.set(saved);
      await this.loadNotes();
      this.justSaved.set(true);
      clearTimeout(this.savedTimer);
      this.savedTimer = setTimeout(() => this.justSaved.set(false), 2000);
    });
    this.saving.set(false);
  }

  protected remove() {
    const target = this.selected();
    if (!target) return;
    this.ask.set({
      text: `Delete “${target.title}”?`,
      action: 'Delete',
      ok: () =>
        void this.run(async () => {
          await this.api.deleteNote(target.id);
          this.dirty = false;
          this.selected.set(null);
          this.editorOpen.set(false);
          await this.loadNotes();
        }),
    });
  }

  protected addNotebook(event: Event) {
    event.preventDefault();
    const name = this.newNotebook()?.trim();
    this.newNotebook.set(null);
    if (!name) return;
    void this.run(async () => {
      await this.api.createNotebook(name);
      this.notebooks.set(await this.api.notebooks());
    });
  }

  protected removeNotebook() {
    const id = this.notebookId();
    this.ask.set({
      text: 'Delete this notebook? Its notes are kept.',
      action: 'Delete',
      ok: () =>
        void this.run(async () => {
          await this.api.deleteNotebook(id);
          this.notebookId.set('');
          this.notebooks.set(await this.api.notebooks());
          // The open note may have pointed at the deleted notebook.
          const open = this.selected();
          if (open?.notebookId === id) {
            this.selected.set({ ...open, notebookId: null });
            this.draft.update((d) => d + 1);
            this.dirty = false;
          }
        }),
    });
  }

  protected formatDate(iso: string) {
    const d = new Date(iso);
    return `${d.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })} | ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  }
}
