/**
 * ClaudeProvider
 * Integrates with the Claude Code CLI via child_process.spawn.
 */

import { spawn } from 'child_process';
import { BaseProvider, type RunOptions } from './BaseProvider.js';

export class ClaudeProvider extends BaseProvider {
  readonly name = 'Claude';
  private cliPath: string;

  constructor(cliPath = 'claude') {
    super();
    this.cliPath = cliPath;
  }

  async *run(prompt: string, options: RunOptions): AsyncIterable<string> {
    const { context } = options;
    const contextualPrompt = this.buildPrompt(prompt, context);

    const proc = spawn(this.cliPath, ['--no-interactive', '--no-color'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    proc.stdin.write(contextualPrompt);
    proc.stdin.end();

    let buffer = '';
    const decoder = new TextDecoder();

    for await (const chunk of proc.stdout) {
      const text = decoder.decode(chunk, { stream: true });
      buffer += text;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        yield line;
      }
    }

    if (buffer.length > 0) {
      yield buffer;
    }

    // Wait for process to complete
    await new Promise<void>((resolve, reject) => {
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code !== 0 && code !== null) {
          reject(new Error(`Claude CLI exited with code ${code}`));
        } else {
          resolve();
        }
      });
    });
  }

  private buildPrompt(prompt: string, context: RunOptions['context']): string {
    const parts: string[] = [prompt];
    if (context.currentFile) {
      parts.unshift(`Current file: ${context.currentFile}`);
    }
    if (context.openFiles.length > 0) {
      parts.unshift(`Open files: ${context.openFiles.join(', ')}`);
    }
    // Token budget: include only most relevant snippets if needed
    return parts.join('\n');
  }
}
