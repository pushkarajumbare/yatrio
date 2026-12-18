import { z } from 'zod';

export const DestinationStopSchema = z.object({
  name: z.string().min(1),
  stayDays: z.number().int().positive().default(1),
  coordinates: z.object({
    lat: z.number(),
    lng: z.number()
  }).optional()
});

export const TravelersSchema = z.object({
  adults: z.number().int().min(1).default(1),
  children: z.number().int().min(0).default(0),
  seniors: z.number().int().min(0).default(0)
}).default({ adults: 1, children: 0, seniors: 0 });

export const TripRequestInputSchema = z.object({
  destination: z.string().min(1, 'Destination is required'),
  destinations: z.array(z.union([
    z.string().min(1).transform(str => ({ name: str, stayDays: 1 })),
    DestinationStopSchema
  ])).optional(),
  isMultiDestination: z.boolean().optional(),
  startingCity: z.string().optional().default('Delhi'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  month: z.string().optional(),
  days: z.number().int().positive().max(30).optional(),
  totalDays: z.number().int().positive().max(30).optional(),
  travellersCount: z.number().int().positive().max(50).optional(),
  travelers: TravelersSchema.optional(),
  fitnessLevel: z.enum(['beginner', 'moderate', 'fit', 'extreme']).optional().default('moderate'),
  mobilityNotes: z.string().optional(),
  accessibilityNotes: z.string().optional(),
  budgetTier: z.enum(['budget', 'moderate', 'luxury']).optional().default('moderate'),
  accommodationTier: z.enum(['budget', 'mid', 'luxury']).optional(),
  totalBudget: z.number().positive().optional(),
  dietaryPreference: z.enum(['any', 'vegetarian', 'vegan', 'jain', 'non-veg']).optional().default('any'),
  travelStyle: z.string().optional(),
  interests: z.array(z.string()).optional().default([]),
  pace: z.enum(['relaxed', 'balanced', 'packed']).optional().default('balanced'),
  transportPreference: z.enum(['train', 'flight', 'bus', 'cab', 'rental', 'public']).optional().default('train'),
  wakeTime: z.string().optional(),
  returnTime: z.string().optional(),
  avoidPlaces: z.array(z.string()).optional(),
  nationality: z.string().optional().default('IN'),
  language: z.string().optional().default('en'),
  selectedAttractions: z.array(z.string()).optional(),
  notes: z.string().optional(),
  coordinates: z.object({
    lat: z.number(),
    lng: z.number()
  }).optional(),
  isRegionalArea: z.boolean().optional(),
  regionRadiusKm: z.number().positive().max(600).optional(),
  bbox: z.array(z.number()).length(4).optional(),
  earthLevel: z.enum(['country', 'region', 'city']).optional(),
  preselectedPois: z.array(z.any()).optional()
});

export type TripRequestInput = z.infer<typeof TripRequestInputSchema>;

/**
 * Gemini Structured Text Enrichment Output Schema
 */
export const GeminiDayTextSchema = z.object({
  dayNumber: z.number(),
  theme: z.string().min(1),
  description: z.string().min(1),
  breakfastNote: z.string().min(1),
  lunchNote: z.string().min(1),
  dinnerNote: z.string().min(1),
  hotelAreaSuggestion: z.string().min(1)
});

export const GeminiStopTextSchema = z.object({
  placeId: z.string(),
  description: z.string().min(1),
  localTip: z.string().min(1),
  bestTimeToVisit: z.string().optional()
});

export const GeminiEnrichmentOutputSchema = z.object({
  dayThemes: z.array(GeminiDayTextSchema),
  stopEnrichments: z.array(GeminiStopTextSchema),
  packingAdvice: z.array(z.string()),
  safetyAdvice: z.array(z.string()),
  culturalEtiquette: z.array(z.string()),
  aiExplanation: z.string().optional()
});

export type GeminiEnrichmentOutput = z.infer<typeof GeminiEnrichmentOutputSchema>;
