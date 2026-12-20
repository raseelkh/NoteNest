import { Injectable, signal } from '@angular/core';

export type User = { id: string; email: string; displayName: string };
export type Notebook = { id: string; name: string; isDefault: boolean };
export type NoteInput = {
  title: string;
  content: string;
  notebookId: string | null;
  isPinned: boolean;
  isArchived: boolean;
  tags: string[];
};
export type Note = NoteInput & { id: string; createdAt: string; updatedAt: string };
type Auth = { accessToken: string; user: User };

@Injectable({ providedIn: 'root' })
export class Api {
  /** The signed-in user; null when signed out. */
  readonly user = signal<User | null>(null);

  // Kept in memory only; the refresh token lives in an HttpOnly cookie.
  private accessToken: string | null = null;
  private refreshing: Promise<User | null> | null = null;

  private send(path: string, method: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.accessToken) headers['Authorization'] = `Bearer ${this.accessToken}`;
    return fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  private async read<T>(res: Response): Promise<T> {
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const validation = data?.errors ? (Object.values(data.errors).flat() as string[]).join(' ') : '';
      const fallback = res.status === 429 ? 'Too many attempts. Wait a minute.' : `Request failed (${res.status}).`;
      throw new Error(validation || data?.title || fallback);
    }
    return data as T;
  }

  /** Restores a session from the refresh cookie. One refresh at a time: replaying a rotated token ends the session. */
  restore(): Promise<User | null> {
    const run = async () => {
      const res = await this.send('/auth/refresh', 'POST');
      if (!res.ok) {
        this.accessToken = null;
        this.user.set(null);
        return null;
      }
      const auth = await this.read<Auth>(res);
      this.accessToken = auth.accessToken;
      this.user.set(auth.user);
      return auth.user;
    };
    const locked = async () =>
      navigator.locks ? await navigator.locks.request('notenest-refresh', run) : await run();
    this.refreshing ??= locked().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    let res = await this.send(path, method, body);
    if (res.status === 401 && (await this.restore())) res = await this.send(path, method, body);
    return this.read<T>(res);
  }

  private async authenticate(path: string, body: unknown) {
    const auth = await this.read<Auth>(await this.send(path, 'POST', body));
    this.accessToken = auth.accessToken;
    this.user.set(auth.user);
  }

  login = (email: string, password: string) => this.authenticate('/auth/login', { email, password });
  register = (email: string, password: string, displayName: string) =>
    this.authenticate('/auth/register', { email, password, displayName });
  async logout() {
    try {
      await this.send('/auth/logout', 'POST');
    } finally {
      this.accessToken = null;
      this.user.set(null);
    }
  }

  notes(search: string, notebookId: string, archived: boolean) {
    const query = new URLSearchParams({ archived: String(archived) });
    if (search) query.set('search', search);
    if (notebookId) query.set('notebookId', notebookId);
    return this.request<Note[]>(`/notes?${query}`);
  }
  createNote = (note: NoteInput) => this.request<Note>('/notes', 'POST', note);
  updateNote = (id: string, note: NoteInput) => this.request<Note>(`/notes/${id}`, 'PUT', note);
  deleteNote = (id: string) => this.request<void>(`/notes/${id}`, 'DELETE');
  notebooks = () => this.request<Notebook[]>('/notebooks');
  createNotebook = (name: string) => this.request<Notebook>('/notebooks', 'POST', { name });
  deleteNotebook = (id: string) => this.request<void>(`/notebooks/${id}`, 'DELETE');
}
