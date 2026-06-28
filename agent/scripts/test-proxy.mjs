/**
 * Diagnostic script: Tests if the local proxy server (e.g. FCC)
 * responds correctly to an OpenAI-style chat completion request.
 *
 * Run with: node scripts/test-proxy.mjs
 */

const PROXY_URL = process.env.PROXY_BASE_URL || 'http://localhost:8082';
const API_KEY   = process.env.PROXY_API_KEY   || 'freecc';
const MODEL     = process.env.PROXY_MODEL     || 'nvidia_nim/moonshotai/kimi-k2.6';

async function testProxy() {
  console.log(`Testing proxy at: ${PROXY_URL}/v1/chat/completions`);
  console.log(`Using model: ${MODEL}`);
  console.log('---');

  const body = {
    model: MODEL,
    messages: [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user',   content: 'Say exactly "Proxy is working!" and nothing else.' },
    ],
    stream: true,
    max_tokens: 50,
  };

  try {
    const res = await fetch(`${PROXY_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      console.error(`❌ HTTP Error: ${res.status} ${res.statusText}`);
      const txt = await res.text().catch(() => '');
      console.error('   Response body:', txt.slice(0, 500));
      process.exit(1);
    }

    if (!res.body) {
      console.error('❌ Response body is empty (no stream).');
      process.exit(1);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let receivedAny = false;

    console.log('⏳ Reading stream...\n');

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
        if (data === '[DONE]') {
          console.log('\n✅ Stream completed successfully.');
          process.exit(0);
        }
        try {
          const parsed = JSON.parse(data);
          const chunk = parsed.choices?.[0]?.delta?.content;
          if (chunk) {
            receivedAny = true;
            process.stdout.write(chunk);
          }
        } catch {
          // ignore malformed lines
        }
      }
    }

    if (!receivedAny) {
      console.error('\n❌ Stream finished but no text chunks were received.');
      process.exit(1);
    }
  } catch (err) {
    console.error(`❌ Fetch failed: ${err.message}`);
    console.error('   Make sure your proxy server is running on the configured port.');
    process.exit(1);
  }
}

testProxy();
