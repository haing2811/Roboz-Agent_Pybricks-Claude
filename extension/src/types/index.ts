// ============================================
// Shared Types for Roboz Agent Extension
// ============================================

/** Possible connection states for the agent WebSocket */
export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

/** Roles in a chat conversation */
export type MessageRole = 'user' | 'assistant' | 'system';

/** Individual chat message */
export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  isStreaming?: boolean;
  reasoning?: string;
  /** Elapsed ms since this streaming message began — drives the thinking timer */
  elapsedMs?: number;
  /** Estimated output token count (chars / 4) set when streaming completes */
  tokenCount?: number;
  /** Auto-generated recap shown at end of long conversations */
  recap?: string;
}

/** Snapshot of the Pybricks editor content */
export interface PybricksEditorState {
  code: string;
  name?: string;
  timestamp: number;
  hasFocus: boolean;
}

/** All open files in the Pybricks web editor */
export interface EditorFile {
  name: string;
  code: string;
}

/** Complete editor context sent to agent */
export interface PybricksEditorContext {
  activeFile: EditorFile | null;
  /** Open tabs (from DOM tablist) */
  allFiles: EditorFile[];
  /** Transitively resolved imported files (from IndexedDB) */
  importedFiles: EditorFile[];
  /** All files in the project (from IndexedDB) */
  allProjectFiles?: EditorFile[];
}

/** File change operation types */
export type FileChangeType = 'create' | 'update' | 'delete' | 'rename';

/** Represents a diff hunk for a file change */
export interface FileDiff {
  path: string;
  type: FileChangeType;
  oldContent?: string;
  newContent?: string;
  oldPath?: string; // For renames
  language?: string;
}

/** AI provider identifiers */
export type ProviderType = 'claude' | 'openai' | 'ollama' | 'localproxy' | 'nvim';

/** Workspace configuration */
export interface WorkspaceConfig {
  path: string;
  id: string;
  name: string;
  lastSyncAt: number;
}

/** Base WebSocket message envelope */
export interface WSMessage {
  type: string;
  payload: Record<string, unknown>;
  timestamp: number;
  id: string;
}

/** Prompt request sent to agent */
export interface PromptRequest {
  type: 'prompt';
  id: string;
  content: string;
  context: PromptContext;
  provider?: ProviderType;
}

/** Context package sent with each prompt */
export interface PromptContext {
  currentFile?: string;
  openFiles: string[];
  projectTree: ProjectNode;
  relevantFiles: string[];
  workspaceRoot: string;
  /** Snapshot of the Pybricks editor content (for single active file), if available */
  pybricksEditor?: PybricksEditorState;
  /** All open files in the online editor (Monaco tabs), if available */
  onlineFiles?: PybricksEditorContext;
}

/** File tree node */
export interface ProjectNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: ProjectNode[];
}

/** Streaming response chunk */
export interface StreamChunk {
  type: 'stream';
  id: string;
  chunk: string;
  done: boolean;
  reasoning?: boolean;
}

/** Agent status response */
export interface AgentStatus {
  type: 'status';
  status: 'processing' | 'idle' | 'error';
  message?: string;
}

/** Diff proposal from agent */
export interface DiffProposal {
  type: 'diff';
  id: string;
  diffs: FileDiff[];
  reasoning: string;
}

/** Health check response */
export interface HealthCheck {
  healthy: boolean;
  version: string;
  uptime: number;
}
