import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Itinerary, Activity } from '../types/index.js';
import { 
  computePlanQuality, 
  calculatePlanMetrics, 
  deduplicateDayActivities, 
  evaluateStopVerification,
  calculateLegDistance 
} from '../utils/planMetrics.js';
import { validateItinerary } from '../utils/planValidator.js';

describe('Plan quality with empty provider results', () => {
  it('does not score an itinerary with no stops as 100% complete', () => {
    const itinerary = {
      id: 'empty-plan', title: 'Empty verified plan', startingCity: 'X', destination: 'X',
      startDate: '2026-10-19', endDate: '2026-10-19', totalDays: 1, travellersCount: 1,
      travelStyle: 'balanced', pace: 'balanced', estimatedTotalBudget: 0, currency: 'USD',
      createdAt: new Date().toISOString(), isAiGenerated: false, packingList: [],
      budgetBreakdown: { transport: 0, accommodation: 0, food: 0, activities: 0, shopping: 0, emergencyBuffer: 0 },
      days: [{ dayNumber: 1, theme: '', description: '', activities: [], mealRecommendations: { breakfast: '', lunch: '', dinner: '' }, hotelAreaSuggestion: '', dayBudgetEstimate: 0 }]
    } as Itinerary;

    const quality = computePlanQuality(itinerary);
    const metrics = calculatePlanMetrics(itinerary);
    assert.equal(quality.confidenceScore, 0);
    assert.equal(quality.mustSeeCoverage, 0);
    assert.ok(metrics.warnings.some(warning => warning.includes('No verified stops')));
  });
});

describe('Part 3.1 - Realistic Distance and Travel Metrics', () => {
  it('should compute realistic travel distance (50-100 km) for a 3-day Pune plan with Sinhagad Fort', () => {
    const pune3DayPlan: Itinerary = {
      id: 'test-pune-3day',
      title: '3-Day Classic Pune Cultural & Fort Tour',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 3,
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 15000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: {
        transport: 3000,
        accommodation: 6000,
        food: 3000,
        activities: 1500,
        shopping: 750,
        emergencyBuffer: 750
      },
      days: [
        {
          dayNumber: 1,
          theme: 'Historic Peshwa Heritage & Ancient Cave Temples',
          description: 'Exploring central Pune forts, temples, and rock-cut caves',
          hotelAreaSuggestion: 'Shivajinagar / JM Road, Central Pune',
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'pune-shaniwar-wada',
              attractionId: 'shaniwar-wada',
              title: 'Shaniwar Wada Fort Palace',
              description: 'Historic seat of the Peshwas',
              locationName: 'Shaniwar Wada',
              coordinates: { lat: 18.5196, lng: 73.8553 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'morning',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            },
            {
              id: 'pune-dagdusheth',
              attractionId: 'dagdusheth-ganpati',
              title: 'Shrimant Dagdusheth Halwai Ganpati Temple',
              description: 'Famous historic Ganpati temple in Pune',
              locationName: 'Dagdusheth Ganpati',
              coordinates: { lat: 18.5164, lng: 73.8561 },
              duration: '1 hour',
              estimatedCost: 0,
              category: 'spiritual',
              timeSlot: 'afternoon',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            },
            {
              id: 'pune-pataleshwar',
              attractionId: 'pataleshwar-caves',
              title: 'Pataleshwar Rock-Cut Cave Temple',
              description: '8th-century Rashtrakuta rock-cut shrine',
              locationName: 'Pataleshwar Caves',
              coordinates: { lat: 18.5273, lng: 73.8512 },
              duration: '1.5 hours',
              estimatedCost: 20,
              category: 'sightseeing',
              timeSlot: 'evening',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            }
          ],
          mealRecommendations: {}
        },
        {
          dayNumber: 2,
          theme: 'Sahyadri Fortress Mountain Ascent',
          description: 'Full day excursion to the mountain redoubt of Sinhagad Fort',
          hotelAreaSuggestion: 'Shivajinagar / JM Road, Central Pune',
          dayBudgetEstimate: 5000,
          activities: [
            {
              id: 'pune-sinhagad-fort',
              attractionId: 'sinhagad-fort',
              title: 'Sinhagad Fort Mountain Fortress',
              description: 'Sahyadri mountain fortress 25 km from city center',
              locationName: 'Sinhagad Fort',
              coordinates: { lat: 18.3664, lng: 73.7558 }, // ~25 km from central Pune
              duration: '4 hours',
              estimatedCost: 100,
              category: 'adventure',
              timeSlot: 'morning',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            }
          ],
          mealRecommendations: {}
        },
        {
          dayNumber: 3,
          theme: 'Freedom Movement Memorial & Italianate Palace',
          description: 'Aga Khan Palace memorial and contemplative gardens',
          hotelAreaSuggestion: 'Shivajinagar / JM Road, Central Pune',
          dayBudgetEstimate: 4000,
          activities: [
            {
              id: 'pune-aga-khan',
              attractionId: 'aga-khan-palace',
              title: 'Aga Khan Palace & Gandhi Memorial',
              description: 'Historic palace and national memorial',
              locationName: 'Aga Khan Palace',
              coordinates: { lat: 18.5528, lng: 73.9015 }, // ~9 km East of center
              duration: '2 hours',
              estimatedCost: 100,
              category: 'sightseeing',
              timeSlot: 'morning',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            }
          ],
          mealRecommendations: {}
        }
      ]
    };

    const quality = computePlanQuality(pune3DayPlan);

    // Assert that totalTravelKm is NOT the flawed 3.1 km or 18.5 km, but realistic 50-100 km
    assert.ok(
      quality.totalTravelKm >= 50 && quality.totalTravelKm <= 100,
      `totalTravelKm was ${quality.totalTravelKm} km, expected realistic range 50-100 km for Pune + Sinhagad Fort`
    );

    // Assert realistic travel minutes for ~70+ km across 3 days
    assert.ok(
      quality.totalTravelMinutes >= 120,
      `totalTravelMinutes was ${quality.totalTravelMinutes}, expected at least 120 mins`
    );

    // Validation report also reflects the accurate totalTravelKm and score
    const report = validateItinerary(pune3DayPlan, 'heritage_cultural');
    assert.equal(report.isValid, true);
    assert.equal(report.quality.totalTravelKm, quality.totalTravelKm);
    assert.ok(report.quality.score >= 90);
  });

  it('should deduplicate stops by ID and coordinates within 100 meters', () => {
    const activitiesWithDuplicates: Activity[] = [
      {
        id: 'spot-1',
        title: 'Shaniwar Wada Main Gate',
        description: 'Entry gate',
        locationName: 'Shaniwar Wada',
        coordinates: { lat: 18.5196, lng: 73.8553 },
        duration: '1 hour',
        estimatedCost: 50,
        category: 'sightseeing',
        timeSlot: 'morning'
      },
      {
        id: 'spot-1-dup',
        title: 'Shaniwar Wada Delhi Darwaza',
        description: 'Delhi Darwaza gate within 25m',
        locationName: 'Shaniwar Wada',
        coordinates: { lat: 18.5198, lng: 73.8554 }, // 25 meters away!
        duration: '1 hour',
        estimatedCost: 50,
        category: 'sightseeing',
        timeSlot: 'morning'
      },
      {
        id: 'spot-2',
        title: 'Aga Khan Palace',
        description: 'Palace museum',
        locationName: 'Aga Khan Palace',
        coordinates: { lat: 18.5528, lng: 73.9015 },
        duration: '2 hours',
        estimatedCost: 100,
        category: 'sightseeing',
        timeSlot: 'afternoon'
      }
    ];

    const deduped = deduplicateDayActivities(activitiesWithDuplicates);
    assert.equal(deduped.length, 2, 'Duplicate within 100m must be filtered out');
    assert.equal(deduped[0].id, 'spot-1');
    assert.equal(deduped[1].id, 'spot-2');
  });

  it('should prefer real routing data when present and fall back to haversine * 1.3 with estimated: true', () => {
    // 1. Leg with real routing data
    const from = { lat: 18.5196, lng: 73.8553 };
    const to = { lat: 18.5528, lng: 73.9015 };
    const realRoutingLeg = calculateLegDistance(from, to, {
      mode: 'Cab',
      distanceKm: 11.2,
      durationMinutes: 35
    });

    assert.equal(realRoutingLeg.distanceKm, 11.2);
    assert.equal(realRoutingLeg.durationMinutes, 35);
    assert.equal(realRoutingLeg.estimated, false);

    // 2. Leg without routing data (fallback to haversine * 1.3)
    const fallbackLeg = calculateLegDistance(from, to);
    assert.ok(fallbackLeg.distanceKm > 0);
    assert.equal(fallbackLeg.estimated, true);
    // Straight line is ~5.9 km, * 1.3 = ~7.7 km
    assert.ok(fallbackLeg.distanceKm >= 7.0 && fallbackLeg.distanceKm <= 8.5);
  });
});

describe('Part 3.2 - Confidence and Must-See Coverage Verification Scoring', () => {
  it('should cap confidence at <= 0.60 when any stop is single-source', () => {
    const singleSourcePlan: Itinerary = {
      id: 'test-single-source',
      title: 'Single-Source Test Plan',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      totalDays: 1,
      travellersCount: 1,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 3000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: {
        transport: 600,
        accommodation: 1200,
        food: 600,
        activities: 300,
        shopping: 150,
        emergencyBuffer: 150
      },
      days: [
        {
          dayNumber: 1,
          theme: 'Single Source Sightseeing',
          description: 'Testing single source provenance capping',
          hotelAreaSuggestion: 'Central',
          dayBudgetEstimate: 2000,
          activities: [
            {
              id: 'curated-stop',
              title: 'Curated Verified Spot',
              description: 'Verified spot',
              locationName: 'Curated Verified Spot',
              coordinates: { lat: 18.5204, lng: 73.8567 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'morning',
              provenance: { source: 'curated', verified: true, confidence: 1.0 }
            },
            {
              id: 'single-source-stop',
              title: 'Single Source OSM Only Spot',
              description: 'Single provider unverified spot',
              locationName: 'Single Source OSM Only Spot',
              coordinates: { lat: 18.5300, lng: 73.8600 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'afternoon',
              // Unverified, single provider source
              provenance: { source: 'osm', verified: false, confidence: 0.50 }
            }
          ],
          mealRecommendations: {}
        }
      ]
    };

    const quality = computePlanQuality(singleSourcePlan);
    assert.ok(
      quality.confidenceScore <= 60,
      `Single-source stop must cap confidence at <= 60, got ${quality.confidenceScore}`
    );

    const report = validateItinerary(singleSourcePlan, 'heritage_cultural');
    assert.ok(
      report.quality.score <= 60,
      `validateItinerary must cap score at <= 60 for single-source stop, got ${report.quality.score}`
    );
  });

  it('should count synthesized stops at weight 0.2 and cap confidence at <= 0.40', () => {
    const synthPlan: Itinerary = {
      id: 'test-synth',
      title: 'Synthesized Test Plan',
      startingCity: 'Mumbai',
      destination: 'Pune',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      totalDays: 1,
      travellersCount: 1,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 3000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: {
        transport: 600,
        accommodation: 1200,
        food: 600,
        activities: 300,
        shopping: 150,
        emergencyBuffer: 150
      },
      days: [
        {
          dayNumber: 1,
          theme: 'Synthesized Sightseeing',
          description: 'Testing synthesized provenance weight and cap',
          hotelAreaSuggestion: 'Central',
          dayBudgetEstimate: 2000,
          activities: [
            {
              id: 'synth-stop-1',
              title: 'AI Synthesized Spot',
              description: 'Synthesized estimated activity',
              locationName: 'AI Synthesized Spot',
              coordinates: { lat: 18.5204, lng: 73.8567 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'morning',
              isAiEstimated: true,
              provenance: { source: 'synthesized', verified: false, confidence: 0.2 }
            }
          ],
          mealRecommendations: {}
        }
      ]
    };

    const quality = computePlanQuality(synthPlan);
    assert.ok(
      quality.confidenceScore <= 20,
      `100% synthesized plan must score <= 20, got ${quality.confidenceScore}`
    );
    assert.equal(
      quality.mustSeeCoverage,
      20,
      `Synthesized stop must count at 0.2 weight (20% coverage), got ${quality.mustSeeCoverage}`
    );

    const report = validateItinerary(synthPlan, 'heritage_cultural');
    assert.ok(
      report.quality.score <= 20,
      `validateItinerary must cap score at <= 20 for synthesized plan, got ${report.quality.score}`
    );
  });

  it('should lower score and add warnings when fallback data is used', () => {
    const fallbackPlan: Itinerary = {
      id: 'test-fallback',
      title: 'Fallback Test Plan',
      startingCity: 'Mumbai',
      destination: 'Remote Hill Fort',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      totalDays: 1,
      travellersCount: 1,
      travelStyle: 'cultural',
      pace: 'balanced',
      estimatedTotalBudget: 3000,
      currency: 'INR',
      createdAt: new Date().toISOString(),
      isAiGenerated: false,
      packingList: [],
      budgetBreakdown: {
        transport: 600,
        accommodation: 1200,
        food: 600,
        activities: 300,
        shopping: 150,
        emergencyBuffer: 150
      },
      generation: {
        source: 'deterministic',
        confidence: 0.50,
        usedFallback: true,
        dataSources: ['Curated Gazetteer'],
        attributions: [],
        generatedAt: new Date().toISOString(),
        warnings: ['Nearby-place data temporarily limited; used approximate stops.']
      },
      days: [
        {
          dayNumber: 1,
          theme: 'Fallback Stops',
          description: 'Testing fallback penalty',
          hotelAreaSuggestion: 'Base Camp',
          dayBudgetEstimate: 2000,
          activities: [
            {
              id: 'fallback-stop-1',
              title: 'Approximate Base Camp Stop',
              description: 'Approximate stop',
              locationName: 'Approximate Base Camp Stop',
              coordinates: { lat: 17.67, lng: 73.69 },
              duration: '2 hours',
              estimatedCost: 50,
              category: 'sightseeing',
              timeSlot: 'morning',
              provenance: {
                source: 'osm',
                verified: false,
                confidence: 0.40,
                notes: 'Fallback approximate stop'
              }
            }
          ],
          mealRecommendations: {}
        }
      ]
    };

    const quality = computePlanQuality(fallbackPlan);
    assert.ok(quality.confidenceScore <= 50, `Fallback plan must cap confidence at <= 50, got ${quality.confidenceScore}`);

    const report = validateItinerary(fallbackPlan, 'wildlife_nature');
    assert.ok(report.quality.score <= 50);
    assert.ok(
      report.warnings.some(w => w.includes('fallback') || w.includes('temporarily limited')),
      'Must contain fallback warning'
    );
  });
});
