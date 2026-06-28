/**
 * BaseProvider
 * Abstract class defining the contract for AI providers.
 */

import type { PromptContext } from '../types/index.js';

export interface RunOptions {
  context: PromptContext;
  signal?: AbortSignal;
}

export abstract class BaseProvider {
  /** Human-readable name of this provider */
  abstract readonly name: string;

  /**
   * Run a prompt against the provider and yield streamed response chunks.
   * @param prompt The user's prompt text
   * @param options Context and settings
   */
  abstract run(prompt: string, options: RunOptions): AsyncIterable<string>;

  /**
   * Estimate token count (rough heuristic) for basic budgeting.
   */
  estimateTokens(text: string): number {
    // Very rough: ~4 chars per token on average for English/code
    return Math.ceil(text.length / 4);
  }
}
