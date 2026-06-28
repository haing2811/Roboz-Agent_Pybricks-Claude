/**
 * OpenAIProvider
 * Integrates with the OpenAI API using Server-Sent Events streaming.
 */

import { BaseProvider, type RunOptions } from './BaseProvider.js';

interface OpenAIConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export class OpenAIProvider extends BaseProvider {
  readonly name = 'OpenAI';
  private config: OpenAIConfig;

  constructor(config?: Partial<OpenAIConfig>) {
    super();
    this.config = {
      apiKey: config?.apiKey || (process.env.OPENAI_API_KEY as string),
      baseUrl: config?.baseUrl || 'https://api.openai.com/v1',
      model: config?.model || 'gpt-4o',
    };
    if (!this.config.apiKey) {
      throw new Error('OpenAI API key not configured');
    }
  }

  async *run(prompt: string, options: RunOptions): AsyncIterable<string> {
    const { context } = options;
    const body = {
      model: this.config.model,
      messages: [
        {
          role: 'system',
          content: this.buildSystemMessage(context),
        },
        { role: 'user', content: prompt },
      ],
      stream: true,
      max_tokens: 4096,
    };

    const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok || !res.body) {
      throw new Error(`OpenAI API error: ${res.status} ${await res.text()}`);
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
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') return;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          // ignore malformed JSON
        }
      }
    }
  }

  private buildSystemMessage(context: RunOptions['context']): string {
    const parts = ['You are an expert Python coding assistant for Pybricks.'];
    if (context.currentFile) {
      parts.push(`The user is currently editing: ${context.currentFile}`);
    }
    return parts.join('\n');
  }
}
