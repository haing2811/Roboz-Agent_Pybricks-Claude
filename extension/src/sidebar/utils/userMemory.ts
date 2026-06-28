/**
 * userMemory — persists user data via chrome.storage.local.
 * (chrome.storage persists across browser restarts and is extension-scoped.)
 */

const STORAGE_KEY = 'roboz_agent_username';
const CONTEXT_KEY = 'roboz_agent_context';

export interface AgentContext {
  gameType: string;   // e.g. 'FLL_2025', 'WRO_2025', ''
  teamNumber: string;
  notes: string;
}

interface MemoryData {
  username: string | null;
  context: AgentContext;
}

function loadMemory(): Promise<MemoryData> {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY, CONTEXT_KEY], (result) => {
      resolve({
        username: typeof result[STORAGE_KEY] === 'string' && result[STORAGE_KEY].length > 0
          ? result[STORAGE_KEY] : null,
        context: typeof result[CONTEXT_KEY] === 'object' && result[CONTEXT_KEY] !== null
          ? (result[CONTEXT_KEY] as AgentContext)
          : { gameType: '', teamNumber: '', notes: '' },
      });
    });
  });
}

export function saveUsername(name: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: name }, () => resolve());
    } catch {
      resolve();
    }
  });
}

export function saveContext(ctx: AgentContext): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set({ [CONTEXT_KEY]: ctx }, () => resolve());
    } catch {
      resolve();
    }
  });
}

/** Async class wrapper for user memory */
export class UserMemory {
  private _username: string | null = null;
  private _context: AgentContext = { gameType: '', teamNumber: '', notes: '' };

  async init(): Promise<string | null> {
    const mem = await loadMemory();
    this._username = mem.username;
    this._context = mem.context;
    return this._username;
  }

  get username(): string | null {
    return this._username;
  }

  get context(): AgentContext {
    return this._context;
  }

  async setUsername(name: string): Promise<void> {
    await saveUsername(name);
    this._username = name;
  }

  async setContext(ctx: AgentContext): Promise<void> {
    await saveContext(ctx);
    this._context = ctx;
  }
}