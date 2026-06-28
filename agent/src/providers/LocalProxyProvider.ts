/**
 * LocalProxyProvider
 * Forwards prompts to a locally running AI proxy server (e.g., fcc-server) via
 * Anthropic Messages API endpoint /v1/messages.
 */

import { BaseProvider, type RunOptions } from './BaseProvider.js';

interface ProxyConfig {
  baseUrl: string;
  apiKey?: string;
  model?: string;
}

/** Anthropic event stream types */
interface AnthropicEvent {
  type: string;
  delta?: {
    type: string;
    text?: string;
  };
  content_block?: {
    type: string;
    text?: string;
  };
}

export class LocalProxyProvider extends BaseProvider {
  readonly name = 'LocalProxy';
  private config: ProxyConfig;

  constructor(config?: Partial<ProxyConfig>) {
    super();
    this.config = {
      baseUrl: config?.baseUrl || (process.env.PROXY_BASE_URL as string) || 'http://localhost:8082',
      apiKey: config?.apiKey || (process.env.PROXY_API_KEY as string) || '',
      model: config?.model || (process.env.PROXY_MODEL as string) || '',
    };
  }

  async *run(prompt: string, options: RunOptions): AsyncIterable<string> {
    const { context } = options;

    const body = {
      model: this.config.model,
      messages: [
        {
          role: 'user',
          content: this.buildPrompt(prompt, context),
        },
      ],
      stream: true,
      max_tokens: 4096,
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
    };
    if (this.config.apiKey) {
      headers['x-api-key'] = this.config.apiKey;
    }

    const res = await fetch(`${this.config.baseUrl}/v1/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Proxy API error: ${res.status} ${await res.text()}`);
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

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        // Anthropic SSE: each event block has "event: <type>" followed by "data: <json>"
        if (line.startsWith('event:')) {
          const eventType = line.slice(6).trim();
          // Look ahead for the data line
          const nextLine = lines[i + 1]?.trim();
          if (nextLine && nextLine.startsWith('data:')) {
            const data = nextLine.slice(5).trim();
            if (data === '[DONE]') return;
            try {
              const parsed = JSON.parse(data) as AnthropicEvent;
              // Handle content_block_delta with text_delta
              if (eventType === 'content_block_delta' && parsed.delta?.type === 'text_delta') {
                if (parsed.delta.text) yield parsed.delta.text;
              }
              // Handle message_delta (stream end)
              if (eventType === 'message_stop') {
                return;
              }
            } catch {
              // ignore malformed JSON
            }
            i++; // skip the data line we just processed
          }
        }
      }
    }
  }

  private buildPrompt(prompt: string, context: RunOptions['context']): string {
    const parts: string[] = [
      'You are an expert Python coding assistant for Pybricks.',
    ];
    if (context.currentFile) {
      parts.push(`The user is currently editing: ${context.currentFile}`);
    }
    if (context.openFiles.length > 0) {
      parts.push(`Open files: ${context.openFiles.join(', ')}`);
    }
    parts.push(prompt);
    return parts.join('\n');
  }
}
