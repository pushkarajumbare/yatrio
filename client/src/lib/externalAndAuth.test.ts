import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildExternalStayFoodLinks } from './externalDiscovery.js';
import { setPendingAuthAction, getPendingAuthAction, clearPendingAuthAction } from './authRedirect.js';
import { normalizeApiBaseUrl } from './api.js';

describe('External Stay & Food Discovery Links + Guest Auth Redirect State', () => {
  it('constructs functional external search URLs for stays and food in the selected city', () => {
    const { stayLinks, foodLinks } = buildExternalStayFoodLinks('Varanasi', {
      checkIn: '2026-12-20',
      checkOut: '2026-12-22',
      guests: 2,
    });

    const stayProviders = stayLinks.map((l) => l.provider);
    assert.ok(stayProviders.includes('Google Maps'));
    assert.ok(stayProviders.includes('Google Hotels'));
    assert.ok(stayProviders.includes('Booking.com'));
    assert.ok(stayProviders.includes('Agoda'));
    assert.ok(stayProviders.includes('MakeMyTrip'));
    assert.ok(stayProviders.includes('Tripadvisor'));

    for (const link of [...stayLinks, ...foodLinks]) {
      assert.ok(link.url.startsWith('https://'), `Expected https URL for ${link.provider}`);
      assert.ok(link.url.includes('Varanasi'), `Expected city Varanasi in URL for ${link.provider}`);
    }

    assert.ok(foodLinks.some((l) => l.label.toLowerCase().includes('restaurants in varanasi')));
    assert.ok(foodLinks.some((l) => l.label.toLowerCase().includes('local food in varanasi')));
  });

  it('stores and clears pending guest auth action cleanly when sessionStorage is available', () => {
    const mem = new Map<string, string>();
    (globalThis as any).sessionStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
    };

    setPendingAuthAction({
      returnTo: '/trips/itin-varanasi-1',
      actionType: 'save_trip',
      label: 'Save This Trip to Your Account',
    });
    const pending = getPendingAuthAction();
    assert.ok(pending);
    assert.equal(pending.returnTo, '/trips/itin-varanasi-1');
    assert.equal(pending.actionType, 'save_trip');

    clearPendingAuthAction();
    assert.equal(getPendingAuthAction(), null);
  });

  it('normalizes production Render backend URL without double slashes or /api/api suffix', () => {
    assert.equal(normalizeApiBaseUrl('https://yatrio-8rgv.onrender.com/'), 'https://yatrio-8rgv.onrender.com');
    assert.equal(normalizeApiBaseUrl('https://yatrio-8rgv.onrender.com/api'), 'https://yatrio-8rgv.onrender.com');
    assert.equal(normalizeApiBaseUrl('  https://yatrio-8rgv.onrender.com/api/  '), 'https://yatrio-8rgv.onrender.com');
    assert.equal(normalizeApiBaseUrl(''), '');
  });
});
