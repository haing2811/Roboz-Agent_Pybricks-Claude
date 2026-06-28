/**
 * OllamaProvider
 * Integrates with a local Ollama instance.
 */

import { BaseProvider, type RunOptions } from './BaseProvider.js';

interface OllamaConfig {
  baseUrl: string;
  model: string;
}

export class OllamaProvider extends BaseProvider {
  readonly name = 'Ollama';
  private config: OllamaConfig;

  constructor(config?: Partial<OllamaConfig>) {
    super();
    this.config = {
      baseUrl: config?.baseUrl || 'http://localhost:11434',
      model: config?.model || 'llama3',
    };
  }

  async *run(prompt: string, _options: RunOptions): AsyncIterable<string> {
    const res = await fetch(`${this.config.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.config.model,
        prompt,
        stream: true,
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Ollama API error: ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          if (parsed.response) yield parsed.response;
        } catch {
          // ignore
        }
      }
    }
  }
}
