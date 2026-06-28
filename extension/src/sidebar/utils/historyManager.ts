/**
 * HistoryManager
 * Manages input history with ↑ / ↓ keyboard navigation.
 * Persists to localStorage per project/session.
 */

const STORAGE_KEY = 'roboz-agent-input-history';
const MAX_HISTORY = 100;

export class HistoryManager {
  private history: string[] = [];
  private index: number = -1; // -1 means "new input", 0 means most recent

  constructor() {
    this.load();
  }

  /** Load history from localStorage */
  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.history = JSON.parse(raw);
      }
    } catch {
      // ignore parse errors
    }
  }

  /** Save history to localStorage */
  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.history.slice(-MAX_HISTORY)));
    } catch {
      // ignore quota exceeded
    }
  }

  /** Add a new entry to history */
  push(entry: string): void {
    if (!entry.trim()) return;
    // avoid consecutive duplicates
    if (this.history.length > 0 && this.history[this.history.length - 1] === entry.trim()) {
      return;
    }
    this.history.push(entry.trim());
    this.save();
    this.resetIndex();
  }

  /** Navigate upward (older entries). Returns the entry or undefined if at top */
  up(): string | undefined {
    if (this.index < this.history.length - 1) {
      this.index++;
      return this.history[this.history.length - 1 - this.index];
    }
    return undefined;
  }

  /** Navigate downward (newer entries). Returns the entry or undefined if at bottom */
  down(): string | undefined {
    if (this.index > 0) {
      this.index--;
      return this.history[this.history.length - 1 - this.index];
    }
    this.index = -1;
    return undefined;
  }

  /** Reset the navigation index */
  resetIndex(): void {
    this.index = -1;
  }

  /** Get the current length of the history */
  get length(): number {
    return this.history.length;
  }
}
