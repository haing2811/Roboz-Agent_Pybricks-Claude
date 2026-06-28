/**
 * Shared types for the Roboz Agent
 */

export type ProviderType = 'claude' | 'openai' | 'ollama' | 'localproxy' | 'nvim';

export interface FileDiff {
  path: string;
  type: 'create' | 'update' | 'delete' | 'rename';
  oldContent?: string;
  newContent?: string;
  oldPath?: string;
  language?: string;
}

export interface EditorFile {
  name: string;
  code: string;
}

export interface PybricksEditorContext {
  activeFile: EditorFile | null;
  /** Open tabs (from DOM tablist) */
  allFiles: EditorFile[];
  /** Transitively resolved imported files (IndexedDB via content script) */
  importedFiles: EditorFile[];
  /** All files in the project (from IndexedDB) */
  allProjectFiles?: EditorFile[];
}

export interface PybricksEditorState {
  /** The current code from the Pybricks editor */
  code: string;
  /** Program name if available */
  name?: string;
  /** Timestamp of when this snapshot was taken */
  timestamp: number;
  /** Whether the editor currently has focus (best effort) */
  hasFocus: boolean;
}

export interface PromptContext {
  currentFile?: string;
  openFiles: string[];
  projectTree: ProjectNode;
  relevantFiles: string[];
  workspaceRoot: string;
  /** Snapshot of the Pybricks editor content (single active file), if available */
  pybricksEditor?: PybricksEditorState;
  /** All open files from the online Monaco editor, if available */
  onlineFiles?: PybricksEditorContext;
}

export interface ProjectNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: ProjectNode[];
}

export interface PromptRequest {
  type: 'prompt';
  id: string;
  content: string;
  context: PromptContext;
  provider?: ProviderType;
}

export interface StreamChunk {
  type: 'stream';
  id: string;
  chunk: string;
  done: boolean;
  reasoning?: boolean;
}

export interface AgentStatusMessage {
  type: 'status';
  status: 'processing' | 'idle' | 'error';
  message?: string;
}

export interface DiffProposal {
  type: 'diff';
  id: string;
  diffs: FileDiff[];
  reasoning: string;
}

export interface WorkspaceConfig {
  path: string;
  id: string;
  name: string;
  lastSyncAt: number;
}

export interface HealthCheck {
  healthy: boolean;
  version: string;
  uptime: number;
}

// Provider-specific types
export interface BaseProviderConfig {
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

export interface ClaudeProviderConfig extends BaseProviderConfig {
  apiKey?: string;
  cliPath?: string; // path to `claude` CLI
}

export interface OpenAIProviderConfig extends BaseProviderConfig {
  apiKey: string;
  baseUrl?: string;
}

export interface OllamaProviderConfig extends BaseProviderConfig {
  baseUrl: string;
  model: string;
}

export interface FileOperation {
  operation: 'read' | 'write' | 'create' | 'delete' | 'list';
  path: string;
  content?: string;
}
