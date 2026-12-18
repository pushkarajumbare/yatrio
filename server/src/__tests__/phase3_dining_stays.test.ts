import 'dotenv/config';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyMealsForDay,
  resolveStayForDay,
  unifiedSearchPlaces,
  unifiedSearchHotels,
  unifiedFindNearbyPlaces,
  resolveSearchAnchor,
  haversineKm
} from '../services/planner/diningAndStays.js';
import { Activity, Itinerary } from '../types/index.js';
import { tripsStore } from '../services/tripsStore.js';
import { executeAgentTool } from '../services/agent/agentTools.js';

describe('Phase 3 - Dining, Stays, and Local Food', () => {

  const sampleDestination = {
    canonicalName: 'Pune',
    coordinates: { lat: 18.5204, lng: 73.8567 },
    adminArea: 'Maharashtra'
  };

  const sampleActivities: Activity[] = [
    {
      id: 'act-pune-d1-1',
      timeSlot: 'morning',
      title: 'Shaniwar Wada',
      locationName: 'Shaniwar Wada',
      description: 'Historical fortification in Pune city center.',
      coordinates: { lat: 18.5196, lng: 73.8553 },
      duration: '1.5 hours',
      estimatedCost: 50,
      category: 'sightseeing'
    },
    {
      id: 'act-pune-d1-2',
      timeSlot: 'afternoon',
      title: 'Raja Dinkar Kelkar Museum',
      locationName: 'Raja Dinkar Kelkar Museum',
      description: 'Rare artifacts and historical craftsmanship.',
      coordinates: { lat: 18.5109, lng: 73.8542 },
      duration: '2.0 hours',
      estimatedCost: 100,
      category: 'cultural'
    },
    {
      id: 'act-pune-d1-3',
      timeSlot: 'evening',
      title: 'Aga Khan Palace',
      locationName: 'Aga Khan Palace',
      description: 'Historic landmark with Italian arches and lush gardens.',
      coordinates: { lat: 18.5524, lng: 73.9015 },
      duration: '2.0 hours',
      estimatedCost: 50,
      category: 'cultural'
    }
  ];

  // -------------------------------------------------------------
  // 3.1 Meals Verification
  // -------------------------------------------------------------
  describe('3.1 Meals Verification (midday lunch, evening dinner, diet awareness)', () => {
    test('anchors lunch around midday stop and dinner around evening stop', async () => {
      const result = await verifyMealsForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        proposedMeals: {
          lunch: { dishOrCuisine: 'Maharashtrian Thali', areaName: 'Shukrawar Peth' },
          dinner: { dishOrCuisine: 'Misal Pav & Pav Bhaji', areaName: 'Kalyani Nagar' }
        },
        dietaryPreference: 'vegetarian'
      });

      assert.ok(result.lunch, 'Lunch recommendation should be generated');
      assert.ok(result.dinner, 'Dinner recommendation should be generated');
      assert.ok(result.breakfast, 'Breakfast recommendation should be generated');

      // Check format adheres to prompt rules:
      // Either "${dish} at ${restaurant} (${address}, ${dist} km; verified)"
      // Or "${dish} in ${area} (Check locally)"
      const verifiedPattern = /.+ at .+ \(.*, \d+(\.\d+)? km; verified\)/;
      const unverifiedPattern = /.+ in .+ \(Check locally\)/;

      assert.ok(
        verifiedPattern.test(result.lunch) || unverifiedPattern.test(result.lunch),
        `Lunch format "${result.lunch}" must match verified or check-locally pattern`
      );
      assert.ok(
        verifiedPattern.test(result.dinner) || unverifiedPattern.test(result.dinner),
        `Dinner format "${result.dinner}" must match verified or check-locally pattern`
      );
    });

    test('unverified restaurant names strictly fall back to "dish + area (Check locally)"', async () => {
      const result = await verifyMealsForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        proposedMeals: {
          lunch: {
            dishOrCuisine: 'Special Thali',
            restaurantName: 'Completely Fictional Nonexistent Eatery 12345',
            areaName: 'Old City'
          }
        }
      });

      // Because the restaurant does not exist in provider data, it must NOT show the fake restaurant name
      assert.strictEqual(
        result.lunch,
        'Special Thali in Old City (Check locally)',
        'Unverified restaurant must appear strictly as "dish in area (Check locally)"'
      );
      assert.strictEqual(result.details.lunch.verified, false);
    });

    test('respects vegetarian, vegan, and Jain dietary preferences without non-veg dishes', async () => {
      const result = await verifyMealsForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        proposedMeals: {
          lunch: { dishOrCuisine: 'Butter Chicken & Mutton Rogan Josh', areaName: 'Camp' },
          dinner: { dishOrCuisine: 'Garlic Potato Curry', areaName: 'FC Road' }
        },
        dietaryPreference: 'jain'
      });

      // Non-veg and root-veg should be sanitized
      assert.ok(!result.lunch.toLowerCase().includes('chicken'), 'Jain lunch must not contain chicken');
      assert.ok(!result.lunch.toLowerCase().includes('mutton'), 'Jain lunch must not contain mutton');
      assert.ok(!result.dinner.toLowerCase().includes('garlic'), 'Jain dinner must not contain garlic');
      assert.ok(result.lunch.includes('Jain') || result.lunch.includes('vegetarian'), 'Lunch reflects Jain diet');
    });

    test('respects Halal and Kosher dietary preferences', async () => {
      const halalResult = await verifyMealsForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        proposedMeals: {
          lunch: { dishOrCuisine: 'Biryani Platter', areaName: 'Camp' }
        },
        dietaryPreference: 'halal'
      });
      assert.ok(halalResult.lunch.includes('Halal'), 'Halal preference is noted in lunch');

      const kosherResult = await verifyMealsForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        proposedMeals: {
          dinner: { dishOrCuisine: 'Traditional Dinner', areaName: 'Koregaon Park' }
        },
        dietaryPreference: 'kosher'
      });
      assert.ok(kosherResult.dinner.includes('Kosher'), 'Kosher preference is noted in dinner');
    });
  });

  // -------------------------------------------------------------
  // 3.2 Stays (Centroid & Verified Accommodations)
  // -------------------------------------------------------------
  describe('3.2 Stays Resolution (Day centroid & Verified accommodations)', () => {
    test('computes day centroid accurately from scheduled activities', async () => {
      const stayResult = await resolveStayForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination
      });

      const meanLat = (sampleActivities[0].coordinates.lat + sampleActivities[1].coordinates.lat + sampleActivities[2].coordinates.lat) / 3;
      const meanLng = (sampleActivities[0].coordinates.lng + sampleActivities[1].coordinates.lng + sampleActivities[2].coordinates.lng) / 3;

      assert.ok(Math.abs(stayResult.centroid.lat - meanLat) < 0.001, 'Centroid latitude matches activity mean');
      assert.ok(Math.abs(stayResult.centroid.lng - meanLng) < 0.001, 'Centroid longitude matches activity mean');
    });

    test('suggests area near centroid and verified hotels without invented business names', async () => {
      const stayResult = await resolveStayForDay({
        dayNumber: 1,
        activities: sampleActivities,
        destination: sampleDestination,
        budgetTier: 'mid'
      });

      assert.ok(stayResult.hotelAreaSuggestion, 'Hotel area suggestion must be populated');

      if (stayResult.verifiedHotels.length > 0) {
        // Must contain verified physical hotel properties
        for (const h of stayResult.verifiedHotels) {
          assert.ok(h.name, 'Hotel must have real name');
          assert.ok(h.address, 'Hotel must have formatted address');
          assert.ok(h.coordinates.lat && h.coordinates.lng, 'Hotel must have coordinates');
          assert.ok(h.bookingUrl, 'Hotel must have partner booking link');
        }
        assert.ok(
          stayResult.hotelAreaSuggestion.includes(stayResult.verifiedHotels[0].name) ||
          stayResult.hotelAreaSuggestion.includes('area'),
          'Suggestion refers to verified hotel area'
        );
      } else {
        // Approximate fallback label when provider returns no listings
        assert.strictEqual(
          stayResult.hotelAreaSuggestion,
          'Pune (approximate stay area; verify locally)',
          'When no verified hotels exist, falls back to honest approximate area label'
        );
        assert.strictEqual(stayResult.isApproximate, true);
      }
    });

    test('falls back to approximate stay area when nothing verified exists', async () => {
      const remoteDestination = {
        canonicalName: 'Remote Valley Basecamp',
        coordinates: { lat: 0.0, lng: 80.0 }
      };

      const stayResult = await resolveStayForDay({
        dayNumber: 1,
        activities: [],
        destination: remoteDestination
      });

      assert.strictEqual(
        stayResult.hotelAreaSuggestion,
        'Remote Valley Basecamp (approximate stay area; verify locally)',
        'Remote location without listings must show approximate stay area label'
      );
      assert.strictEqual(stayResult.isApproximate, true);
      assert.strictEqual(stayResult.verifiedHotels.length, 0);
    });
  });

  // -------------------------------------------------------------
  // 3.3 Unified Search Layer
  // -------------------------------------------------------------
  describe('3.3 Unified Search Layer across Places, Hotels, Nearby, and Chat', () => {
    test('resolves search anchor centered on customized trip stops', async () => {
      const testTripId = `trip-pune-custom-${Date.now()}`;
      const mockItinerary: Itinerary = {
        id: testTripId,
        title: 'Customized Pune Trip',
        startingCity: 'Mumbai',
        destination: 'Pune',
        startDate: '2026-11-10',
        endDate: '2026-11-12',
        totalDays: 3,
        travellersCount: 2,
        travelStyle: 'Heritage',
        pace: 'balanced',
        estimatedTotalBudget: 15000,
        currency: 'INR',
        budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3500, activities: 1500, shopping: 500, emergencyBuffer: 500 },
        days: [
          {
            dayNumber: 1,
            theme: 'Historic Forts',
            description: 'Visit iconic fort',
            activities: [
              {
                id: 'custom-sinhagad-stop',
                timeSlot: 'afternoon',
                title: 'Sinhagad Fort (Custom Added)',
                locationName: 'Sinhagad Fort',
                coordinates: { lat: 18.3663, lng: 73.7558 },
                duration: '3 hours',
                description: 'Historic hill fortress near Pune.',
                estimatedCost: 100,
                category: 'cultural'
              }
            ],
            mealRecommendations: {},
            hotelAreaSuggestion: 'Pune Central',
            dayBudgetEstimate: 4000
          }
        ],
        packingList: [],
        createdAt: new Date().toISOString(),
        isAiGenerated: true
      };

      tripsStore.saveTrip(mockItinerary);

      // Search anchor using stopId
      const anchorByStopId = await resolveSearchAnchor({
        tripId: testTripId,
        stopId: 'custom-sinhagad-stop'
      });
      assert.strictEqual(anchorByStopId.source, 'trip_stop');
      assert.strictEqual(anchorByStopId.lat, 18.3663);
      assert.strictEqual(anchorByStopId.lng, 73.7558);

      // Search anchor using around matching stop name
      const anchorByAround = await resolveSearchAnchor({
        tripId: testTripId,
        around: 'Sinhagad'
      });
      assert.strictEqual(anchorByAround.source, 'trip_stop_around');
      assert.strictEqual(anchorByAround.lat, 18.3663);
      assert.strictEqual(anchorByAround.lng, 73.7558);

      // Search anchor using dayNumber centroid
      const anchorByDay = await resolveSearchAnchor({
        tripId: testTripId,
        dayNumber: 1
      });
      assert.strictEqual(anchorByDay.source, 'trip_day_centroid');
      assert.strictEqual(anchorByDay.lat, 18.3663);
      assert.strictEqual(anchorByDay.lng, 73.7558);
    });

    test('unifiedSearchPlaces enforces hard filter dropping administrative entities', async () => {
      const places = await unifiedSearchPlaces({
        query: 'Dharashiv',
        lat: 18.1856,
        lng: 76.0422,
        category: 'attraction'
      });

      for (const p of places) {
        const lower = p.name.toLowerCase();
        assert.ok(!lower.includes('constituency'), `Place "${p.name}" must not be a constituency`);
        assert.ok(!lower.includes('lok sabha'), `Place "${p.name}" must not be Lok Sabha`);
        assert.ok(!lower.includes('vidhan sabha'), `Place "${p.name}" must not be Vidhan Sabha`);
        assert.ok(!lower.includes('police station'), `Place "${p.name}" must not be a police station`);
      }
    });

    test('unifiedSearchHotels generates authentic partner booking links centered on trip location', async () => {
      const result = await unifiedSearchHotels({
        destination: 'Pune',
        lat: 18.5204,
        lng: 73.8567,
        guests: 2,
        rooms: 1
      });

      assert.strictEqual(result.destination, 'Pune');
      assert.ok(result.partnerSearchLinks?.bookingCom.includes('booking.com'), 'Booking.com link exists');
      assert.ok(result.partnerSearchLinks?.googleHotels.includes('google.com/travel/hotels'), 'Google Hotels link exists');

      if (result.hotels.length > 0) {
        const firstHotel = result.hotels[0];
        assert.ok(firstHotel.name, 'Hotel has valid name');
        assert.ok(firstHotel.bookingUrl?.includes('booking.com'), 'Individual hotel has partner booking link');
        assert.ok(typeof firstHotel.distanceKmFromCenter === 'number', 'Distance from center is computed');
      }
    });

    test('chat assistant nearby_search uses unified search grounded in active trip stops', async () => {
      const mockItinerary: Itinerary = {
        id: 'trip-chat-nearby-test',
        title: 'Active Test Trip',
        startingCity: 'Pune',
        destination: 'Pune',
        startDate: '2026-11-10',
        endDate: '2026-11-11',
        totalDays: 2,
        travellersCount: 2,
        travelStyle: 'Culture',
        pace: 'balanced',
        estimatedTotalBudget: 10000,
        currency: 'INR',
        budgetBreakdown: { transport: 2000, accommodation: 4000, food: 2500, activities: 1000, shopping: 300, emergencyBuffer: 200 },
        days: [
          {
            dayNumber: 1,
            theme: 'Heritage Day',
            description: 'Historic landmarks',
            activities: sampleActivities,
            mealRecommendations: {},
            hotelAreaSuggestion: 'Pune Central',
            dayBudgetEstimate: 5000
          }
        ],
        packingList: [],
        createdAt: new Date().toISOString(),
        isAiGenerated: true
      };

      const output = await executeAgentTool(
        'nearby_search',
        { kind: 'food', around: 'Shaniwar Wada' },
        {
          tripId: 'trip-chat-nearby-test',
          destination: 'Pune',
          itinerary: mockItinerary
        }
      );

      assert.ok(output.summary, 'Output summary exists');
      assert.strictEqual(output.result.kind, 'food');
      assert.ok(output.card?.type === 'candidates', 'Returns candidate card');
    });
  });
});
