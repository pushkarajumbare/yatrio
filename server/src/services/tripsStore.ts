import fs from 'fs';
import path from 'path';
import { Itinerary, ItineraryVersion } from '../types/index.js';
import { PlacementResult } from './placementEngine.js';
import { PlaceCandidateCard } from './placeResolver.js';

export interface DraftRecord {
  draftId: string;
  tripId: string;
  changeSummary: string;
  diff?: PlacementResult['diff'];
  fits: boolean;
  options?: PlacementResult['options'];
  candidates?: PlaceCandidateCard[];
  draftItinerary?: Itinerary;
  followUpSuggestions?: PlacementResult['followUpSuggestions'];
  createdAt: string;
  requiresConfirmation?: boolean;
}

export interface ChatMessageRecord {
  id: string;
  sender: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  spotCards?: any[];
  draftCard?: any;
  suggestedActions?: string[];
  sources?: string[];
}

export interface TripRecord {
  id: string;
  current: Itinerary;
  history: ItineraryVersion[];
  redoHistory?: ItineraryVersion[];
  drafts: Map<string, DraftRecord>;
  chatHistory: ChatMessageRecord[];
}

interface SerializedTripRecord {
  id: string;
  current: Itinerary;
  history: ItineraryVersion[];
  redoHistory?: ItineraryVersion[];
  drafts: Record<string, DraftRecord>;
  chatHistory: ChatMessageRecord[];
}

const STORAGE_FILE = path.resolve(process.cwd(), 'data', 'trips_store.json');

class TripsStore {
  private trips: Map<string, TripRecord> = new Map();

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(STORAGE_FILE)) {
        const raw = fs.readFileSync(STORAGE_FILE, 'utf-8');
        const parsed: Record<string, SerializedTripRecord> = JSON.parse(raw);
        for (const [id, rec] of Object.entries(parsed)) {
          const draftsMap = new Map<string, DraftRecord>();
          if (rec.drafts) {
            for (const [dId, draft] of Object.entries(rec.drafts)) {
              draftsMap.set(dId, draft);
            }
          }
          this.trips.set(id, {
            id: rec.id,
            current: rec.current,
            history: rec.history || [],
            redoHistory: rec.redoHistory || [],
            drafts: draftsMap,
            chatHistory: rec.chatHistory || []
          });
        }
      }
    } catch (e) {
      console.warn('TripsStore: failed to load persisted store from disk:', e);
    }
  }

  private saveToDisk(): void {
    try {
      const dir = path.dirname(STORAGE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const serialized: Record<string, SerializedTripRecord> = {};
      for (const [id, rec] of this.trips.entries()) {
        const draftsObj: Record<string, DraftRecord> = {};
        for (const [dId, draft] of rec.drafts.entries()) {
          draftsObj[dId] = draft;
        }
        serialized[id] = {
          id: rec.id,
          current: rec.current,
          history: rec.history,
          redoHistory: rec.redoHistory || [],
          drafts: draftsObj,
          chatHistory: rec.chatHistory
        };
      }
      fs.writeFileSync(STORAGE_FILE, JSON.stringify(serialized, null, 2), 'utf-8');
    } catch (e) {
      console.warn('TripsStore: failed to persist to disk:', e);
    }
  }

  getTrip(tripId: string): TripRecord | undefined {
    return this.trips.get(tripId);
  }

  saveTrip(itinerary: Itinerary): TripRecord {
    const existing = this.trips.get(itinerary.id);
    if (existing) {
      existing.current = JSON.parse(JSON.stringify(itinerary));
      if (!existing.chatHistory) existing.chatHistory = [];
      this.saveToDisk();
      return existing;
    }

    const newRecord: TripRecord = {
      id: itinerary.id,
      current: JSON.parse(JSON.stringify(itinerary)),
      history: [
        {
          versionId: `v-${Date.now()}-init`,
          timestamp: new Date().toISOString(),
          action: 'Initial Creation',
          itinerary: JSON.parse(JSON.stringify(itinerary))
        }
      ],
      drafts: new Map(),
      chatHistory: []
    };
    this.trips.set(itinerary.id, newRecord);
    this.saveToDisk();
    return newRecord;
  }

  createDraft(
    tripId: string,
    data: Omit<DraftRecord, 'draftId' | 'tripId' | 'createdAt'>
  ): DraftRecord {
    let trip = this.trips.get(tripId);
    if (!trip) {
      // If trip does not exist yet, create placeholder trip
      trip = {
        id: tripId,
        current: data.draftItinerary || {
          id: tripId,
          title: `Trip ${tripId}`,
          startingCity: 'Mumbai',
          destination: 'Pune',
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date().toISOString().split('T')[0],
          totalDays: 3,
          travellersCount: 2,
          travelStyle: 'cultural',
          pace: 'balanced',
          estimatedTotalBudget: 15000,
          currency: 'INR',
          createdAt: new Date().toISOString(),
          isAiGenerated: false,
          packingList: [],
          budgetBreakdown: { transport: 3000, accommodation: 6000, food: 3000, activities: 1500, shopping: 750, emergencyBuffer: 750 },
          days: []
        },
        history: [],
        drafts: new Map(),
        chatHistory: []
      };
      this.trips.set(tripId, trip);
    }

    const draftId = `draft-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const draft: DraftRecord = {
      draftId,
      tripId,
      requiresConfirmation: true,
      ...data,
      createdAt: new Date().toISOString()
    };

    trip.drafts.set(draftId, draft);
    this.saveToDisk();
    return draft;
  }

  createOrExtendDraft(
    tripId: string,
    data: Omit<DraftRecord, 'draftId' | 'tripId' | 'createdAt'>
  ): DraftRecord {
    const trip = this.trips.get(tripId);
    if (!trip) {
      return this.createDraft(tripId, data);
    }

    const openDrafts = Array.from(trip.drafts.values());
    if (openDrafts.length === 0) {
      return this.createDraft(tripId, data);
    }

    const existing = openDrafts[openDrafts.length - 1];

    // Combine diffs
    const mergedAdded = [...(existing.diff?.added || []), ...(data.diff?.added || [])];
    const mergedRemoved = [...(existing.diff?.removed || []), ...(data.diff?.removed || [])];
    const mergedModifiedDays = Array.from(new Set([
      ...(existing.diff?.modifiedDayNumbers || []),
      ...(data.diff?.modifiedDayNumbers || [])
    ]));
    const mergedTimeDelta = (existing.diff?.timeDeltaMinutes || 0) + (data.diff?.timeDeltaMinutes || 0);
    const mergedKmDelta = Number(((existing.diff?.kmDelta || 0) + (data.diff?.kmDelta || 0)).toFixed(1));
    const mergedCostDelta = (existing.diff?.costDelta || 0) + (data.diff?.costDelta || 0);
    const mergedAffectedDays = Array.from(new Set([
      ...(existing.diff?.affectedDays || []),
      ...(data.diff?.affectedDays || [])
    ]));

    existing.changeSummary = `${existing.changeSummary}; and ${data.changeSummary}`;
    existing.fits = existing.fits && data.fits;
    existing.requiresConfirmation = true;
    existing.draftItinerary = data.draftItinerary || existing.draftItinerary;
    existing.options = data.options || existing.options;
    existing.candidates = data.candidates || existing.candidates;
    existing.diff = {
      added: mergedAdded,
      removed: mergedRemoved,
      modifiedDayNumbers: mergedModifiedDays,
      timeDeltaMinutes: mergedTimeDelta,
      kmDelta: mergedKmDelta,
      costDelta: mergedCostDelta,
      affectedDays: mergedAffectedDays
    };

    trip.drafts.set(existing.draftId, existing);
    this.saveToDisk();
    return existing;
  }

  getOpenDraft(tripId: string): DraftRecord | undefined {
    const trip = this.trips.get(tripId);
    if (!trip) return undefined;
    const drafts = Array.from(trip.drafts.values());
    return drafts.length > 0 ? drafts[drafts.length - 1] : undefined;
  }

  getActiveDraft(tripId: string): DraftRecord | null {
    return this.getOpenDraft(tripId) || null;
  }

  getDraft(tripId: string, draftId: string): DraftRecord | undefined {
    const trip = this.trips.get(tripId);
    return trip?.drafts.get(draftId);
  }

  finalizeDraft(
    tripId: string,
    draftId: string
  ): { success: boolean; versionId?: string; itinerary?: Itinerary; error?: string } {
    const trip = this.trips.get(tripId);
    if (!trip) return { success: false, error: `Trip "${tripId}" not found.` };

    const draft = trip.drafts.get(draftId);
    if (!draft) return { success: false, error: `Draft "${draftId}" not found.` };

    if (!draft.draftItinerary) {
      return { success: false, error: 'Draft does not contain a valid itinerary.' };
    }

    const versionId = `v-${Date.now()}`;
    const committedItinerary = JSON.parse(JSON.stringify(draft.draftItinerary));
    committedItinerary.id = tripId;

    if (!committedItinerary.versionHistory) {
      committedItinerary.versionHistory = [];
    }
    committedItinerary.versionHistory.push({
      versionId,
      timestamp: new Date().toISOString(),
      action: draft.changeSummary,
      itinerary: JSON.parse(JSON.stringify(committedItinerary))
    });

    // Add to history and clear redo stack on forward branch
    trip.history.push({
      versionId,
      timestamp: new Date().toISOString(),
      action: draft.changeSummary,
      itinerary: JSON.parse(JSON.stringify(committedItinerary))
    });
    trip.redoHistory = [];

    // Commit to current
    trip.current = committedItinerary;

    // Clean up finalized draft
    trip.drafts.delete(draftId);
    this.saveToDisk();

    return { success: true, versionId, itinerary: trip.current };
  }

  discardDraft(tripId: string, draftId: string): boolean {
    const trip = this.trips.get(tripId);
    if (!trip) return false;
    const res = trip.drafts.delete(draftId);
    if (res) this.saveToDisk();
    return res;
  }

  undoTrip(tripId: string): { success: boolean; itinerary?: Itinerary; error?: string; canRedo?: boolean } {
    const trip = this.trips.get(tripId);
    if (!trip) return { success: false, error: `Trip "${tripId}" not found.` };

    if (trip.history.length <= 1) {
      return { success: false, error: 'No previous committed versions to revert to.' };
    }

    // Pop the current version onto redoHistory
    const undone = trip.history.pop();
    if (undone) {
      if (!trip.redoHistory) trip.redoHistory = [];
      trip.redoHistory.push(undone);
    }
    const prevVersion = trip.history[trip.history.length - 1];
    trip.current = JSON.parse(JSON.stringify(prevVersion.itinerary));
    this.saveToDisk();

    return { success: true, itinerary: trip.current, canRedo: (trip.redoHistory?.length || 0) > 0 };
  }

  redoTrip(tripId: string): { success: boolean; itinerary?: Itinerary; versionId?: string; error?: string; canUndo?: boolean; canRedo?: boolean } {
    const trip = this.trips.get(tripId);
    if (!trip) return { success: false, error: `Trip "${tripId}" not found.` };

    if (!trip.redoHistory || trip.redoHistory.length === 0) {
      return { success: false, error: 'No undone modifications available to redo.' };
    }

    const restored = trip.redoHistory.pop()!;
    trip.history.push(restored);
    trip.current = JSON.parse(JSON.stringify(restored.itinerary));
    this.saveToDisk();

    return {
      success: true,
      itinerary: trip.current,
      versionId: restored.versionId,
      canUndo: trip.history.length > 1,
      canRedo: trip.redoHistory.length > 0
    };
  }

  getChatHistory(tripId: string): ChatMessageRecord[] {
    const trip = this.trips.get(tripId);
    return trip?.chatHistory || [];
  }

  addChatMessage(tripId: string, message: ChatMessageRecord): void {
    let trip = this.trips.get(tripId);
    if (!trip) {
      this.createDraft(tripId, { changeSummary: 'Initialize trip for chat', fits: true });
      trip = this.trips.get(tripId);
    }
    if (trip) {
      if (!trip.chatHistory) trip.chatHistory = [];
      trip.chatHistory.push(message);
      this.saveToDisk();
    }
  }

  clearChatHistory(tripId: string): void {
    const trip = this.trips.get(tripId);
    if (trip) {
      trip.chatHistory = [];
      this.saveToDisk();
    }
  }

  clearAll(): void {
    this.trips.clear();
    try {
      if (fs.existsSync(STORAGE_FILE)) {
        fs.unlinkSync(STORAGE_FILE);
      }
    } catch (e) {
      console.warn('TripsStore: failed to clear persisted storage:', e);
    }
  }
}

export const tripsStore = new TripsStore();
