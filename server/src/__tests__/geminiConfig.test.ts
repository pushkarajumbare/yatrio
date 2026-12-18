import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Gemini configuration usage', () => {
  it('does not hardcode Gemini model names or API-key query parameters in source', () => {
    const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
    const violations: string[] = [];

    const scan = (directory: string) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') scan(path);
        } else if (entry.isFile() && path !== join(sourceRoot, 'config', 'gemini.ts')) {
          const content = readFileSync(path, 'utf8');
          if (/gemini-[a-z0-9.-]+/i.test(content) || /\?key=/i.test(content)) {
            violations.push(path);
          }
        }
      }
    };

    scan(sourceRoot);
    assert.deepEqual(violations, []);
  });
});
