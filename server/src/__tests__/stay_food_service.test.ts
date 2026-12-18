import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateStayDates,
  evaluateSimpleOpeningHoursOpenNow,
  searchUnifiedStays,
  searchUnifiedFood,
  getLocalTodayIsoDate,
} from '../services/planner/stayFoodService.js';

describe('Unified Stay & Food Service Suite', () => {
  it('validates stay dates strictly and never silently alters past dates', () => {
    const pastResult = validateStayDates('2020-01-10', '2020-01-12');
    assert.strictEqual(pastResult.valid, false);
    assert.strictEqual(pastResult.field, 'checkIn');
    assert.strictEqual(pastResult.checkIn, '2020-01-10', 'Must not silently overwrite past checkIn');

    const today = getLocalTodayIsoDate();
    const sameDayInvalid = validateStayDates(today, today);
    assert.strictEqual(sameDayInvalid.valid, false);
    assert.strictEqual(sameDayInvalid.field, 'checkOut');

    const futureIn = new Date(Date.now() + 2 * 86400000).toLocaleDateString('en-CA');
    const futureOut = new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-CA');
    const validRes = validateStayDates(futureIn, futureOut);
    assert.strictEqual(validRes.valid, true);
    assert.strictEqual(validRes.nights, 3);
  });

  it('throws 400 validation error when searchUnifiedStays receives a past date', async () => {
    await assert.rejects(
      async () => {
        await searchUnifiedStays({
          destination: 'Delhi',
          checkIn: '2021-05-01',
          checkOut: '2021-05-04',
        });
      },
      (err: any) => err?.status === 400 && err?.field === 'checkIn'
    );
  });

  it('discovers real properties in Delhi with honest estimates and preserved partner links', async () => {
    const checkIn = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA');
    const checkOut = new Date(Date.now() + 10 * 86400000).toLocaleDateString('en-CA');
    const res = await searchUnifiedStays({
      destination: 'Delhi',
      checkIn,
      checkOut,
      guests: 3,
      rooms: 2,
    });

    assert.ok(res.count > 0, 'Delhi must return real properties inside Yatrio');
    assert.strictEqual(res.nights, 3);
    assert.strictEqual(res.guests, 3);
    assert.strictEqual(res.rooms, 2);

    for (const h of res.hotels) {
      assert.ok(h.name && h.address, 'Every property has name and address');
      assert.strictEqual(h.availabilityStatus, 'check_partner_availability');
      assert.strictEqual(h.estimatedNightlyRate?.isEstimate, true);
      assert.ok(
        h.bookingUrl?.includes(`checkin=${checkIn}`) &&
          h.bookingUrl?.includes(`checkout=${checkOut}`) &&
          h.bookingUrl?.includes('group_adults=3') &&
          h.bookingUrl?.includes('no_rooms=2'),
        'Booking.com comparison link preserves checkIn, checkOut, guests, rooms'
      );
      assert.ok(
        h.googleHotelsUrl?.includes(`dates=${checkIn},${checkOut}`) &&
          h.googleHotelsUrl?.includes('num_guests=3'),
        'Google Hotels comparison link preserves dates and guests'
      );
    }
  });

  it('returns empty results honestly for empty ocean coordinates without fabricating hotels', async () => {
    const res = await searchUnifiedStays({
      destination: 'Open Ocean Coordinates',
      lat: 0.0,
      lng: 80.0,
    });
    assert.strictEqual(res.count, 0);
    assert.strictEqual(res.hotels.length, 0);
  });

  it('discovers food places and strictly enforces verified Pure Veg & openNow rules', async () => {
    assert.strictEqual(evaluateSimpleOpeningHoursOpenNow(undefined), null);
    assert.strictEqual(evaluateSimpleOpeningHoursOpenNow('24/7'), true);

    const res = await searchUnifiedFood({
      destination: 'Delhi',
      pureVegOnly: true,
    });
    assert.ok(res.count > 0, 'Delhi Pure Veg filter must return verified pure-veg places');
    for (const f of res.places) {
      assert.strictEqual(f.dietary.pureVegVerified, true);
    }

    const openNowRes = await searchUnifiedFood({
      destination: 'London',
      openNowOnly: true,
    });
    for (const f of openNowRes.places) {
      assert.strictEqual(f.isOpenNow, true, 'openNowOnly must only include places with isOpenNow === true');
    }
  });
});
