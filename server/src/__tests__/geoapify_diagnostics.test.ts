import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCleanGeoapifyKey,
  isGeoapifyKeyFormatValid,
  isGeoapifyAvailable,
  checkGeoapifyHealth,
} from '../services/geoapifyClient.js';

describe('Geoapify Key Normalization, Format Validation & Diagnostics', () => {
  it('trims whitespace and accidental surrounding quotes cleanly', () => {
    assert.equal(getCleanGeoapifyKey('  "0123456789abcdef0123456789abcdef"  '), '0123456789abcdef0123456789abcdef');
    assert.equal(getCleanGeoapifyKey(" '0123456789abcdef0123456789abcdef' "), '0123456789abcdef0123456789abcdef');
    assert.equal(isGeoapifyKeyFormatValid('  "0123456789abcdef0123456789abcdef"  '), true);
  });

  it('rejects non-32-hex tokens without crashing and marks fallbacks active', async () => {
    const orig = process.env.GEOAPIFY_API_KEY;
    try {
      process.env.GEOAPIFY_API_KEY = 'AQ.Ab8RN6K_EXAMPLE_NON_GEOAPIFY_TOKEN_WITH_53_CHARS';
      assert.equal(isGeoapifyKeyFormatValid(), false);
      assert.equal(isGeoapifyAvailable(), false);
      const diag = await checkGeoapifyHealth(true);
      assert.equal(diag.configured, true);
      assert.equal(diag.validFormat, false);
      assert.equal(diag.live, false);
      assert.equal(diag.status, 'invalid_key');

      delete process.env.GEOAPIFY_API_KEY;
      const unconf = await checkGeoapifyHealth(true);
      assert.equal(unconf.configured, false);
      assert.equal(unconf.status, 'unconfigured');
    } finally {
      if (orig !== undefined) process.env.GEOAPIFY_API_KEY = orig;
      else delete process.env.GEOAPIFY_API_KEY;
    }
  });
});
