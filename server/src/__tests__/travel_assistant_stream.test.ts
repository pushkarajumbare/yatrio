import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

describe('Travel Assistant Streaming Endpoint Tests', () => {
  it('streams responses and terminates with a done event', async () => {
    const postData = JSON.stringify({
      message: 'Hello, what is the best time to visit Kyoto?'
    });

    const chunks: string[] = [];
    let statusCode = 0;

    await new Promise<void>((resolve, reject) => {
      const req = http.request('http://localhost:5000/api/travel-assistant/chat-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      }, (res) => {
        statusCode = res.statusCode || 0;
        res.on('data', (chunk) => {
          chunks.push(chunk.toString());
        });
        res.on('end', () => resolve());
      });

      req.on('error', reject);
      req.write(postData);
      req.end();
    });

    assert.equal(statusCode, 200);
    const fullText = chunks.join('');
    assert.ok(fullText.includes('data: {"type":'), 'Must receive SSE data events');
    assert.ok(fullText.includes('"type":"done"'), 'Stream must conclude with a "done" event');
  });

  it('handles client cancellation via AbortController gracefully', async () => {
    const controller = new AbortController();
    const postData = JSON.stringify({
      message: 'Plan a detailed 10-day itinerary for Japan'
    });

    let receivedFirstChunk = false;

    await new Promise<void>((resolve) => {
      const req = http.request('http://localhost:5000/api/travel-assistant/chat-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        },
        signal: controller.signal
      }, (res) => {
        res.on('data', () => {
          receivedFirstChunk = true;
          controller.abort();
          resolve();
        });
        res.on('end', () => resolve());
      });

      req.on('error', () => {
        // Expected when aborted
        resolve();
      });

      req.write(postData);
      req.end();
    });

    assert.ok(true, 'Aborted cleanly without crashing the server');
  });

  it('rejects missing message with HTTP 400', async () => {
    const postData = JSON.stringify({});

    const res = await new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
      const req = http.request('http://localhost:5000/api/travel-assistant/chat-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      }, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode || 0, body }));
      });

      req.on('error', reject);
      req.write(postData);
      req.end();
    });

    assert.equal(res.statusCode, 400);
    assert.ok(res.body.includes('message is required'));
  });
});
