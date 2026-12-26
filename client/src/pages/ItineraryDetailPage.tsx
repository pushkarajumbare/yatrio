import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Sparkles, 
  MapPin, 
  Calendar, 
  Share2, 
  Printer, 
  Bookmark, 
  BookmarkCheck, 
  AlertCircle,
  Layers,
  Navigation,
  Compass,
  Check,
  Languages,
  Wand2,
  RotateCcw,
  RotateCw,
  CheckCircle,
  Send,
  Loader2,
  Plus,
  Minus,
  ArrowRight,
  Footprints,
  X,
  Square,
  CheckCircle2,
  SlidersHorizontal,
  CloudSun,
  ChevronDown,
  Hotel,
  Users,
  BedDouble,
  ExternalLink,
  Star,
  UtensilsCrossed,
  BookmarkPlus,
  BookOpen,
  Maximize2,
  Minimize2,
  Wallet
} from 'lucide-react';
import { useTrips } from '../context/TripContext.js';
import { useAuth } from '../context/AuthContext.js';
import { AuthPromptModal } from '../components/common/AuthPromptModal.js';
import { clearPendingAuthAction, getPendingAuthAction, PendingAuthActionType } from '../lib/authRedirect.js';
import {
  createOrUpdateSharedTrip,
  inviteMemberToSharedTrip,
  revokeSharedTrip,
  SharedTripDoc,
} from '../lib/firebaseServices.js';
import { useAgentChat } from '../context/AgentChatContext.js';
import { modifyItinerary, calculateRoute, getNearbyPlaces, getTripById, resolvePlaceByName, searchHotels, searchFood, discoverSearchAttractionsApi } from '../lib/api.js';
import { ItineraryRouteMap } from '../components/map/ItineraryRouteMap.js';
import { DayRouteSegment, getDayRouteColor, MapMarkerItem } from '../components/map/mapMarkers.js';
import { PlaceDetailPanel, PlaceDetailSeed, markerToDetailSeed } from '../components/map/PlaceDetailPanel.js';
import { buildGoogleMapsSearchUrl } from '../lib/googleMaps.js';
import { DayTimeline } from '../components/itinerary/DayTimeline.js';
import { WeatherWidget } from '../components/destination/WeatherWidget.js';
import { CostBreakdownCard } from '../components/itinerary/CostBreakdownCard.js';
import { PrintItineraryModal } from '../components/itinerary/PrintItineraryModal.js';
import { EntityDetailDrawer } from '../components/stayFood/EntityDetailDrawer.js';
import { Itinerary, RouteDetails, PlanType, CustomizationResponse, NearbyPlaceItem, Activity, HotelItem, FoodItem, DiscoveredPoiItem } from '../types/index.js';
import { INITIAL_DESTINATIONS } from '../data/mockData.js';
import { aiStatusMessage } from '../lib/aiStatus.js';
import { 
  Button, 
  IconButton,
  Card, 
  Chip, 
  Badge, 
  BoardingPassCard,
  RouteLine,
  PassportStamp 
} from '../components/ui/index.js';
import { getCurrencySymbol } from '../lib/i18n.js';

export interface ItineraryDetailPageProps {
  embedded?: boolean;
  onBackToSetup?: () => void;
  backLabel?: string;
}

export const ItineraryDetailPage: React.FC<ItineraryDetailPageProps> = ({
  embedded = false,
  onBackToSetup,
  backLabel = 'Back to Quick Trip Setup',
}) => {
  const { id: routeId } = useParams<{ id: string }>();
  const id = embedded ? undefined : routeId;
  const { 
    currentItinerary, 
    setCurrentItinerary, 
    currentThreePlans, 
    selectPlan, 
    saveItinerary, 
    savedItineraries,
    favoriteHotels,
    favoriteFoods,
    toggleFavoriteHotel,
    isFavoriteHotel,
    toggleFavoriteFood,
    isFavoriteFood,
    saveHotelToTrip,
    removeHotelFromTrip,
    saveFoodToTrip,
    removeFoodFromTrip
  } = useTrips();
  const { user } = useAuth();

  const [activeDayNumber, setActiveDayNumber] = useState<number>(1);
  const [isModifying, setIsModifying] = useState<boolean>(false);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [shareSuccess, setShareSuccess] = useState<boolean>(false);
  const [statusNotification, setStatusNotification] = useState<string>('');
  const [dayRoute, setDayRoute] = useState<RouteDetails | null>(null);
  const [routeCacheByDaySig, setRouteCacheByDaySig] = useState<Record<string, RouteDetails>>({});
  const [isCalculatingRoute, setIsCalculatingRoute] = useState<boolean>(false);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'schedule' | 'hotels' | 'customize' | 'essentials'>('schedule');
  const [planHotels, setPlanHotels] = useState<HotelItem[]>([]);
  const [planFoods, setPlanFoods] = useState<FoodItem[]>([]);
  const [isLoadingHotels, setIsLoadingHotels] = useState<boolean>(false);
  const [hotelsLoadedFor, setHotelsLoadedFor] = useState<string>('');
  const [detailHotelModal, setDetailHotelModal] = useState<HotelItem | null>(null);
  const [detailFoodModal, setDetailFoodModal] = useState<FoodItem | null>(null);
  const [showExploreMore, setShowExploreMore] = useState<boolean>(true);
  const [exploreMoreSearch, setExploreMoreSearch] = useState<string>('');
  const [exploreMoreCityFilter, setExploreMoreCityFilter] = useState<string>('all');
  const [exploreMoreCategory, setExploreMoreCategory] = useState<string>('all');
  const [exploreMoreRing, setExploreMoreRing] = useState<'all' | 'local' | 'nearby' | 'regional'>('all');
  const [exploreMoreGroup, setExploreMoreGroup] = useState<'all' | 'user_selected' | 'other'>('all');
  const [exploreMoreSort, setExploreMoreSort] = useState<'score' | 'distance'>('score');
  const [exploreMoreLimit, setExploreMoreLimit] = useState<number>(24);
  const [liveSearchResults, setLiveSearchResults] = useState<
    Array<DiscoveredPoiItem & { matchTier?: 'exact' | 'alias' | 'partial' | 'nearby' | 'regional'; source?: string; sources?: string[]; area?: string }>
  >([]);
  const [isLiveSearching, setIsLiveSearching] = useState<boolean>(false);
  const [liveSearchQueried, setLiveSearchQueried] = useState<string>('');
  const [liveSearchFailedProviders, setLiveSearchFailedProviders] = useState<string[]>([]);
  const liveSearchAbortRef = React.useRef<AbortController | null>(null);
  const [targetDayByPoi, setTargetDayByPoi] = useState<Record<string, number>>({});
  const [replaceStopByPoi, setReplaceStopByPoi] = useState<Record<string, string>>({});
  const triggerNearbyRef = React.useRef<((dayNum: number) => void) | null>(null);
  const [userAddedTitles, setUserAddedTitles] = useState<string[]>([]);
  const [userRemovedCount, setUserRemovedCount] = useState<number>(0);
  const [mustVisitNames, setMustVisitNames] = useState<string[]>([]);
  const [showAvailableOnMap, setShowAvailableOnMap] = useState<boolean>(true);
  const [tripMapScope, setTripMapScope] = useState<'day' | 'trip'>('day');
  const [showStaysOnMap, setShowStaysOnMap] = useState<boolean>(false);
  const [selectedMapMarkerId, setSelectedMapMarkerId] = useState<string | null>(null);
  const [hoveredMapMarkerId, setHoveredMapMarkerId] = useState<string | null>(null);
  const [detailPlace, setDetailPlace] = useState<PlaceDetailSeed | null>(null);
  const mapPanelRef = React.useRef<HTMLDivElement>(null);
  const [showPlanComparison, setShowPlanComparison] = useState<boolean>(false);
  const [expandedMobileDays, setExpandedMobileDays] = useState<Record<number, boolean>>({});
  const [mobileMapExpanded, setMobileMapExpanded] = useState<boolean>(false);
  const [mobileBudgetExpanded, setMobileBudgetExpanded] = useState<boolean>(false);
  const [checkedPackingItems, setCheckedPackingItems] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 160);
    return () => clearTimeout(timer);
  }, [mobileMapExpanded]);
  const [friendInviteCopied, setFriendInviteCopied] = useState<boolean>(false);
  const [authPromptState, setAuthPromptState] = useState<{
    open: boolean;
    actionType: PendingAuthActionType;
    title: string;
    message: string;
  }>({
    open: false,
    actionType: 'save_trip',
    title: 'Save Your Journey with a Free Account',
    message: 'Create a free Yatrio account to save this trip and access it anytime.',
  });
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [sharedTripRecord, setSharedTripRecord] = useState<SharedTripDoc | null>(null);
  const [inviteFriendName, setInviteFriendName] = useState<string>('');
  const [inviteFriendEmail, setInviteFriendEmail] = useState<string>('');
  const [inviteFriendRole, setInviteFriendRole] = useState<'viewer' | 'editor'>('editor');
  const [shareBusy, setShareBusy] = useState<boolean>(false);

  // Natural Language Customization State powered by shared AgentChatContext
  const {
    messages: agentMessages,
    isLoading: isAgentLoading,
    liveStatus: agentLiveStatus,
    dynamicChips,
    activeDraft,
    highlightedStopIds,
    undoToast,
    sendMessage: sendAgentMessage,
    stopStreaming: stopAgentStreaming,
    finalizeDraft: finalizeAgentDraft,
    discardDraft: discardAgentDraft,
    tryAnother: tryAnotherAgentDraft,
    undo: undoAgentDraft
  } = useAgentChat();
  const [customPrompt, setCustomPrompt] = useState<string>('');

  // Section 15: Nearby Discovery & Activity Tracking State
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlaceItem[]>([]);
  const [isLoadingNearby, setIsLoadingNearby] = useState<boolean>(false);
  const [showNearbyPanel, setShowNearbyPanel] = useState<boolean>(false);
  const [selectedNearbyActivity, setSelectedNearbyActivity] = useState<Activity | null>(null);
  const [selectedNearbyIds, setSelectedNearbyIds] = useState<string[]>([]);
  const [nearbyTargetDay, setNearbyTargetDay] = useState<number | 'unscheduled'>(1);
  const [shownNearbyByDay, setShownNearbyByDay] = useState<Record<number, string[]>>({});
  const [localUndoStack, setLocalUndoStack] = useState<Itinerary[]>([]);
  const [localRedoStack, setLocalRedoStack] = useState<Itinerary[]>([]);
  const [skippedAlert, setSkippedAlert] = useState<string | null>(null);

  // Active itinerary state & server hydration (allow switching between the 3 plans in the same session while still preventing cross-trip stale state)
  const [fetchedItinerary, setFetchedItinerary] = useState<Itinerary | null>(null);
  const [isLoadingTrip, setIsLoadingTrip] = useState<boolean>(false);

  const sessionPlanIds = new Set(
    [
      currentThreePlans?.recommended?.id,
      currentThreePlans?.budgetSmart?.id,
      currentThreePlans?.comfortExperience?.id,
    ].filter(Boolean) as string[]
  );
  const routeMatchesSessionPlans = Boolean(
    currentItinerary && id && sessionPlanIds.has(id) && sessionPlanIds.has(currentItinerary.id)
  );
  const matchingCurrentItinerary =
    currentItinerary && (!id || currentItinerary.id === id || routeMatchesSessionPlans)
      ? currentItinerary
      : null;

  useEffect(() => {
    if (!matchingCurrentItinerary && id && id !== 'itinerary-sample') {
      const saved = savedItineraries.find(i => i.id === id);
      if (saved) {
        setFetchedItinerary(saved);
        setCurrentItinerary(saved);
      } else {
        setIsLoadingTrip(true);
        getTripById(id).then(trip => {
          if (trip) {
            setFetchedItinerary(trip);
            setCurrentItinerary(trip);
          }
          setIsLoadingTrip(false);
        }).catch(() => setIsLoadingTrip(false));
      }
    }
  }, [id, matchingCurrentItinerary?.id, savedItineraries]);

  const itinerary: Itinerary | null =
    matchingCurrentItinerary ||
    (fetchedItinerary && (!id || fetchedItinerary.id === id) ? fetchedItinerary : null) ||
    savedItineraries.find(i => i.id === id) ||
    null;

  useEffect(() => {
    if (itinerary?.days?.length && activeDayNumber > itinerary.days.length) {
      setActiveDayNumber(1);
    }
  }, [itinerary?.id, itinerary?.days?.length]);

  // Automatic debounced live attraction search (380ms) with request cancellation
  useEffect(() => {
    const qTrim = exploreMoreSearch.trim();
    if (liveSearchAbortRef.current) {
      liveSearchAbortRef.current.abort();
      liveSearchAbortRef.current = null;
    }

    if (!itinerary || qTrim.length < 2) {
      setLiveSearchResults([]);
      setLiveSearchQueried('');
      setLiveSearchFailedProviders([]);
      setIsLiveSearching(false);
      return;
    }

    const citiesList = Array.from(
      new Set([
        ...(itinerary.destinations?.map(d => d.name.trim()).filter(Boolean) || []),
        ...(itinerary.days.map(d => d.destinationCity?.trim()).filter((c): c is string => Boolean(c))),
      ])
    );
    const activeDayCity = itinerary.days.find(d => d.dayNumber === activeDayNumber)?.destinationCity;
    const isSpecificCity = exploreMoreCityFilter !== 'all';
    const targetCity = isSpecificCity ? exploreMoreCityFilter : (activeDayCity || itinerary.destination);
    const scopedCities = isSpecificCity ? [exploreMoreCityFilter] : (citiesList.length > 0 ? citiesList : [itinerary.destination]);

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      liveSearchAbortRef.current = controller;
      setIsLiveSearching(true);
      setLiveSearchQueried(qTrim);
      try {
        const res = await discoverSearchAttractionsApi({
          query: qTrim,
          city: targetCity,
          cities: scopedCities,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setLiveSearchResults(res.results || []);
          setLiveSearchFailedProviders(res.failedProviders || []);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setLiveSearchResults([]);
          setLiveSearchFailedProviders(['Search service unreachable']);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLiveSearching(false);
        }
      }
    }, 380);

    return () => {
      clearTimeout(timer);
      if (liveSearchAbortRef.current) {
        liveSearchAbortRef.current.abort();
      }
    };
  }, [exploreMoreSearch, exploreMoreCityFilter, itinerary?.id, activeDayNumber]);

  const plansMatchCurrentTrip = Boolean(
    currentThreePlans &&
      itinerary &&
      (currentThreePlans.recommended?.id === itinerary.id ||
        currentThreePlans.budgetSmart?.id === itinerary.id ||
        currentThreePlans.comfortExperience?.id === itinerary.id)
  );
  const resolvedDiscoveredPois: DiscoveredPoiItem[] =
    (plansMatchCurrentTrip && currentThreePlans?.discoveredPois?.length
      ? currentThreePlans.discoveredPois
      : undefined) ||
    itinerary?.discoveredPois ||
    (Array.isArray(itinerary?.suggestedExtras) ? (itinerary.suggestedExtras as DiscoveredPoiItem[]) : []) ||
    [];
  const activeResearchReport =
    (plansMatchCurrentTrip ? currentThreePlans?.researchReport : undefined) ||
    itinerary?.researchReport;

  useEffect(() => {
    const loadKey = itinerary?.destination ? `${itinerary.destination}:${activeDayNumber}` : '';
    if (
      (activeWorkspaceTab === 'hotels' || showStaysOnMap) &&
      itinerary?.destination &&
      hotelsLoadedFor !== loadKey &&
      !isLoadingHotels
    ) {
      const todayLocal = new Date().toLocaleDateString('en-CA');
      const useDates = itinerary.startDate >= todayLocal && itinerary.endDate > itinerary.startDate;
      const dayStops = itinerary.days.find(d => d.dayNumber === activeDayNumber)?.activities || [];
      const dayCenter = dayStops[0]?.coordinates || itinerary.destinationDetails?.coordinates;

      setIsLoadingHotels(true);
      Promise.all([
        searchHotels({
          destination: itinerary.destination,
          checkIn: useDates ? itinerary.startDate : undefined,
          checkOut: useDates ? itinerary.endDate : undefined,
          guests: itinerary.travellersCount || 2,
          rooms: 1,
          budgetTier: 'all',
          lat: dayCenter?.lat,
          lng: dayCenter?.lng
        }),
        searchFood({
          destination: itinerary.destination,
          lat: dayCenter?.lat,
          lng: dayCenter?.lng,
          radiusKm: 6
        })
      ])
        .then(([hotelRes, foodRes]) => {
          setPlanHotels(hotelRes.hotels || []);
          setPlanFoods(foodRes.places || []);
          setHotelsLoadedFor(loadKey);
        })
        .catch(() => {
          setPlanHotels([]);
          setPlanFoods([]);
        })
        .finally(() => {
          setIsLoadingHotels(false);
        });
    }
  }, [activeWorkspaceTab, showStaysOnMap, activeDayNumber, itinerary?.destination, itinerary?.startDate, itinerary?.endDate, itinerary?.travellersCount, hotelsLoadedFor, isLoadingHotels]);

  const activeDayForHook = itinerary?.days.find(d => d.dayNumber === activeDayNumber) || itinerary?.days[0];
  const activeDaySignature = activeDayForHook?.activities
    ?.map(a => `${a.id}:${a.coordinates?.lat},${a.coordinates?.lng}`)
    .join('|') || '';

  useEffect(() => {
    if (!itinerary) return;
    const controller = new AbortController();
    const cacheKey = `${itinerary.id}:${activeDayNumber}:${activeDaySignature}`;

    if (activeDayForHook?.activities && activeDayForHook.activities.length >= 2) {
      if (routeCacheByDaySig[cacheKey]) {
        setDayRoute(routeCacheByDaySig[cacheKey]);
        setIsCalculatingRoute(false);
        return;
      }
      setIsCalculatingRoute(true);
      const waypoints = activeDayForHook.activities.map(a => ({
        lat: a.coordinates.lat,
        lng: a.coordinates.lng,
        name: a.locationName || a.title
      }));
      calculateRoute(waypoints, 'drive', controller.signal)
        .then(route => {
          if (!controller.signal.aborted && route) {
            setDayRoute(route);
            setRouteCacheByDaySig(prev => ({ ...prev, [cacheKey]: route }));
          }
        })
        .catch(err => {
          if (err.name !== 'AbortError') {
            console.warn('Route calculation fallback:', err);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsCalculatingRoute(false);
          }
        });
    } else {
      setDayRoute(null);
      setIsCalculatingRoute(false);
    }

    return () => {
      controller.abort();
    };
  }, [activeDayNumber, itinerary?.id, itinerary?.days.length, activeDaySignature]);

  useEffect(() => {
    setNearbyTargetDay(activeDayNumber);
    if (showNearbyPanel && triggerNearbyRef.current) {
      triggerNearbyRef.current(activeDayNumber);
    }
  }, [activeDayNumber]);

  useEffect(() => {
    setExploreMoreLimit(24);
  }, [exploreMoreSearch, exploreMoreCategory, exploreMoreRing, exploreMoreGroup, itinerary?.id]);

  if (isLoadingTrip) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="flex flex-col items-center space-y-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-text-secondary text-sm font-medium">Loading your journey...</p>
        </div>
      </div>
    );
  }

  if (!itinerary) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-surface border border-border rounded-3xl p-8 text-center space-y-4 shadow-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Compass className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-text font-display">No Active Itinerary Found</h2>
          <p className="text-text-muted text-xs leading-relaxed">
            We couldn't locate this trip in your records. You can create a new customized journey using our planner.
          </p>
          <div className="pt-2">
            <Button variant="primary" onClick={() => window.location.href = '/planner'}>
              Start Planning Trip
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const activeDay = itinerary.days.find(d => d.dayNumber === activeDayNumber) || itinerary.days[0];

  // Helper: Recomputes realistic sequential visit timings, transit breaks & budget after manual edits
  const recomputeDayScheduleAndBudget = (draft: Itinerary, targetDayNumbers: number[]): Itinerary => {
    const formatClock = (decHour: number) => {
      const minsTotal = Math.max(0, Math.min(23 * 60 + 55, Math.round(decHour * 60)));
      return `${String(Math.floor(minsTotal / 60)).padStart(2, '0')}:${String(minsTotal % 60).padStart(2, '0')}`;
    };

    let activitiesTotal = 0;
    const prevDays = itinerary?.days || [];
    const dayNonActCosts: number[] = [];
    const dayActCosts: number[] = [];

    draft.days = draft.days.map(day => {
      let dayActCost = 0;
      const shouldRetiming = targetDayNumbers.includes(day.dayNumber);
      let curHour = draft.pace === 'relaxed' ? 9.5 : 9.0;

      const updatedActivities = day.activities.map((act, idx) => {
        dayActCost += act.estimatedCost || 0;
        if (!shouldRetiming) return act;

        if (curHour >= 12.25 && curHour < 13.5 && idx > 0) {
          curHour = 13.75; // lunch break window
        }
        const parsedHoursMatch = String(act.duration || '90 mins').match(/([\d.]+)\s*(hour|hr|min)/i);
        let visitHours = 1.5;
        if (parsedHoursMatch) {
          const val = parseFloat(parsedHoursMatch[1]);
          visitHours = /hour|hr/i.test(parsedHoursMatch[2]) ? val : val / 60;
        }
        visitHours = Math.max(0.75, Math.min(3.5, visitHours));
        const endHour = Math.min(21.5, curHour + visitHours);
        const slot: 'morning' | 'afternoon' | 'evening' =
          curHour < 12 ? 'morning' : curHour < 17 ? 'afternoon' : 'evening';

        const updatedAct: Activity = {
          ...act,
          timeSlot: slot,
          startTime: formatClock(curHour),
          endTime: formatClock(endHour)
        };
        curHour = endHour + 0.35; // ~20 min transition buffer
        return updatedAct;
      });

      activitiesTotal += dayActCost;
      const prevDay = prevDays.find(d => d.dayNumber === day.dayNumber);
      const prevActCost = (prevDay ? prevDay.activities : day.activities).reduce(
        (s, a) => s + (a.estimatedCost || 0),
        0
      );
      const nonActCost = Math.max(0, (day.dayBudgetEstimate || 0) - prevActCost);
      dayNonActCosts.push(nonActCost);
      dayActCosts.push(dayActCost);
      return {
        ...day,
        activities: updatedActivities,
        dayBudgetEstimate: nonActCost + dayActCost
      };
    });

    if (draft.budgetBreakdown) {
      const b = draft.budgetBreakdown;
      const nonBufferTotal =
        (b.transport || 0) +
        (b.accommodation || 0) +
        (b.food || 0) +
        activitiesTotal +
        (b.shopping || 0);
      const nextBuffer = Math.round(nonBufferTotal * 0.08);
      draft.budgetBreakdown = {
        ...b,
        activities: activitiesTotal,
        entryTickets: activitiesTotal,
        emergencyBuffer: nextBuffer,
      };
      draft.estimatedTotalBudget = nonBufferTotal + nextBuffer;
    } else {
      draft.estimatedTotalBudget = draft.days.reduce((s, d) => s + (d.dayBudgetEstimate || 0), 0);
    }

    // Reconcile day totals so sum(days[].dayBudgetEstimate) === estimatedTotalBudget identically
    if (draft.days.length > 0) {
      const targetNonActTotal = Math.max(0, draft.estimatedTotalBudget - activitiesTotal);
      const baseNonActPerDay = Math.floor(targetNonActTotal / draft.days.length);
      let rem = targetNonActTotal - baseNonActPerDay * draft.days.length;
      draft.days = draft.days.map((d, idx) => {
        const share = baseNonActPerDay + (idx === 0 ? rem : 0);
        return {
          ...d,
          dayBudgetEstimate: share + (dayActCosts[idx] || 0),
        };
      });
    }
    return draft;
  };

  // Map markers for active day or full trip (numbered per day with distinct day colors + unscheduled & stays)
  const scheduledActivitiesForMap =
    tripMapScope === 'trip'
      ? itinerary.days.flatMap((d) =>
          d.activities
            .filter((act) => act.coordinates?.lat && act.coordinates?.lng)
            .map((act, stopIdx) => ({ ...act, __dayNumber: d.dayNumber, __stopNum: stopIdx + 1 }))
        )
      : activeDay.activities
          .filter((act) => act.coordinates?.lat && act.coordinates?.lng)
          .map((act, stopIdx) => ({ ...act, __dayNumber: activeDay.dayNumber || activeDayNumber, __stopNum: stopIdx + 1 }));

  const scheduledMapMarkers: MapMarkerItem[] = scheduledActivitiesForMap
    .map((act) => {
      const dayCol = getDayRouteColor(act.__dayNumber);
      return {
        id: act.id,
        title: tripMapScope === 'trip' ? `Day ${act.__dayNumber}: ${act.title}` : act.title,
        lat: act.coordinates.lat,
        lng: act.coordinates.lng,
        orderNumber: act.__stopNum,
        badgeLabel: tripMapScope === 'trip' ? `D${act.__dayNumber}·${act.__stopNum}` : String(act.__stopNum),
        dayNumber: act.__dayNumber,
        dayColor: dayCol,
        category: act.touristCategory || act.category,
        description: act.description,
        whyVisit: act.whyVisit,
        address: act.address,
        city: act.city || itinerary.destination,
        state: act.state,
        country: act.country,
        wikipediaUrl: act.wikipediaUrl,
        wikidataId: act.wikidataId,
        officialWebsite: act.officialWebsite,
        googleMapsUrl: act.googleMapsUrl || buildGoogleMapsSearchUrl({ name: act.title, address: act.address, city: act.city || itinerary.destination, lat: act.coordinates.lat, lng: act.coordinates.lng }) || undefined,
        googleDirectionsUrl: act.googleDirectionsUrl,
        accessibility: act.accessibility,
        openingHours: act.openingHours,
        openingHoursVerified: act.openingHoursVerified,
        entryFeeUnknown: act.entryFeeUnknown,
        cost: act.estimatedCost,
        visitDuration: act.duration,
        distanceKm: act.distanceFromHubKm,
        isMustSee: act.isMustSee,
        image: act.image,
        imageAttribution: act.imageAttribution,
        verificationStatus: act.provenance?.verified ? 'verified' : 'partially_verified',
        markerKind: userAddedTitles.includes(act.title.toLowerCase().trim()) ? 'user_added' : 'scheduled'
      };
    });

  const mapDayRoutes: DayRouteSegment[] =
    tripMapScope === 'trip'
      ? itinerary.days
          .map((d) => {
            const validActs = d.activities.filter((a) => a.coordinates?.lat && a.coordinates?.lng);
            if (validActs.length <= 1) return null;
            const sig = validActs.map((a) => `${a.id}:${a.coordinates?.lat},${a.coordinates?.lng}`).join('|');
            const cachedRoute =
              d.dayNumber === activeDayNumber
                ? dayRoute
                : routeCacheByDaySig[`${itinerary.id}:${d.dayNumber}:${sig}`];
            const path: Array<[number, number]> =
              cachedRoute?.coordinates && cachedRoute.coordinates.length > 1
                ? cachedRoute.coordinates
                : validActs.map((a) => [a.coordinates.lat, a.coordinates.lng]);
            return {
              dayNumber: d.dayNumber,
              label: `Day ${d.dayNumber}`,
              color: getDayRouteColor(d.dayNumber),
              path,
              isRoadGeometry: Boolean(cachedRoute?.coordinates && cachedRoute.coordinates.length > 1),
            };
          })
          .filter((x): x is DayRouteSegment => x !== null)
      : (() => {
          const validActs = activeDay.activities.filter((a) => a.coordinates?.lat && a.coordinates?.lng);
          if (validActs.length <= 1) return [];
          const path: Array<[number, number]> =
            dayRoute?.coordinates && dayRoute.coordinates.length > 1
              ? dayRoute.coordinates
              : validActs.map((a) => [a.coordinates.lat, a.coordinates.lng]);
          return [
            {
              dayNumber: activeDay.dayNumber || activeDayNumber,
              label: `Day ${activeDay.dayNumber || activeDayNumber}`,
              color: getDayRouteColor(activeDay.dayNumber || activeDayNumber),
              path,
              isRoadGeometry: Boolean(dayRoute?.coordinates && dayRoute.coordinates.length > 1),
            },
          ];
        })();

  const mapFitKey = `${itinerary.id}:${tripMapScope}:${tripMapScope === 'day' ? activeDayNumber : 'all'}:${scheduledMapMarkers.map((m) => `${m.id}:${m.lat.toFixed(4)},${m.lng.toFixed(4)}`).join('|')}`;

  const scheduledTitleSetForMap = new Set(
    itinerary.days.flatMap(d => d.activities.map(a => a.title.toLowerCase().trim()))
  );
  const unscheduledMapMarkers: MapMarkerItem[] =
    showAvailableOnMap && resolvedDiscoveredPois.length > 0
      ? resolvedDiscoveredPois
          .filter(p => !scheduledTitleSetForMap.has(p.name.toLowerCase().trim()) && p.coordinates?.lat && p.coordinates?.lng)
          .map(p => ({
            id: p.id,
            title: `${p.name} (Available)`,
            lat: p.coordinates.lat,
            lng: p.coordinates.lng,
            category: p.touristCategory || p.category,
            description: p.description,
            whyVisit: p.whyVisit,
            address: p.address,
            city: p.city || itinerary.destination,
            district: p.district,
            state: p.state,
            country: p.country,
            wikipediaUrl: p.wikipediaUrl,
            wikidataId: p.wikidataId,
            officialWebsite: p.officialWebsite,
            googleMapsUrl: p.googleMapsUrl || buildGoogleMapsSearchUrl({ name: p.name, address: p.address, city: p.city || itinerary.destination, lat: p.coordinates.lat, lng: p.coordinates.lng }) || undefined,
            googleDirectionsUrl: p.googleDirectionsUrl,
            accessibility: p.accessibility,
            openingHours: p.openingHours,
            openingHoursVerified: p.openingHoursVerified,
            entryFeeUnknown: p.entryFeeUnknown,
            cost: p.entryFeeINR,
            distanceKm: p.distanceFromHubKm,
            verificationStatus: p.verificationStatus,
            visitDuration: p.estimatedDurationMinutes ? `${Math.max(45, p.estimatedDurationMinutes)} mins` : undefined,
            image: p.image,
            imageAttribution: p.imageAttribution,
            sourceUrls: p.sourceUrls,
            markerKind: 'unscheduled'
          }))
      : [];

  const stayAndFoodMapMarkers: MapMarkerItem[] = showStaysOnMap
    ? [
        ...planHotels.slice(0, 12).map((h) => ({
          id: `stay-${h.id}`,
          title: h.name,
          category: h.propertyType || 'hotel',
          lat: h.coordinates.lat,
          lng: h.coordinates.lng,
          address: h.address,
          city: itinerary.destination,
          description: h.address,
          image: h.image,
          wikipediaUrl: h.wikipediaUrl,
          cost: h.estimatedNightlyRate?.amount,
          markerKind: 'hotel' as const,
          isSecondaryLayer: true,
        })),
        ...planFoods.slice(0, 12).map((f) => ({
          id: `food-${f.id}`,
          title: f.name,
          category: f.category.replace('_', ' '),
          lat: f.coordinates.lat,
          lng: f.coordinates.lng,
          address: f.address,
          city: itinerary.destination,
          description: `${f.cuisines.slice(0, 2).join(', ')} • ${f.address}`,
          image: f.image,
          cost: f.estimatedMealCost?.amount,
          markerKind: (f.category === 'cafe' ? 'cafe' : 'restaurant') as 'cafe' | 'restaurant',
          isSecondaryLayer: true,
        })),
      ]
    : [];

  const currentDayMarkers: MapMarkerItem[] = [...scheduledMapMarkers, ...unscheduledMapMarkers, ...stayAndFoodMapMarkers];

  const handleShare = async () => {
    if (!user || user.isGuest) {
      setAuthPromptState({
        open: true,
        actionType: 'share_trip',
        title: 'Sign In to Share & Collaborate',
        message: 'Create a free Yatrio account to generate a shareable trip link and invite friends as viewers or editors.',
      });
      return;
    }
    setShareBusy(true);
    try {
      const persisted = withDiscoverySnapshot(itinerary);
      const shared = await createOrUpdateSharedTrip({
        itinerary: persisted,
        owner: { uid: user.uid, displayName: user.displayName || 'Traveller', email: user.email },
        isLinkPublic: true,
      });
      setSharedTripRecord(shared);
      setShareModalOpen(true);
      const shareUrl = `${window.location.origin}/shared/${shared.shareId}`;
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setShareSuccess(true);
      setTimeout(() => setShareSuccess(false), 2500);
    } finally {
      setShareBusy(false);
    }
  };

  const withDiscoverySnapshot = (target: Itinerary): Itinerary => ({
    ...target,
    discoveredPois: target.discoveredPois?.length ? target.discoveredPois : resolvedDiscoveredPois,
    researchReport: target.researchReport || activeResearchReport,
  });

  const handleSave = async () => {
    if (!user || user.isGuest) {
      setAuthPromptState({
        open: true,
        actionType: 'save_trip',
        title: 'Save This Trip to Your Account',
        message: 'Create a free Yatrio account to save this trip and access it anytime.',
      });
      return;
    }
    const persisted = withDiscoverySnapshot(itinerary);
    setCurrentItinerary(persisted);
    const saveRes = await saveItinerary(persisted);
    if (saveRes.syncedToCloud) {
      setStatusNotification('Saved to Firebase and your Yatrio dashboard!');
    } else if (saveRes.error) {
      setStatusNotification(`Saved locally only — Firebase sync failed (${saveRes.error})`);
    } else {
      setStatusNotification('Saved locally to your current browser session (Sign in with email for Firebase sync).');
    }
    setTimeout(() => setStatusNotification(''), 4000);
  };

  // Auto-complete pending Save or Share action after guest signs in
  useEffect(() => {
    if (!user || user.isGuest || !itinerary) return;
    const pending = getPendingAuthAction();
    if (!pending) return;
    if (pending.actionType === 'save_trip') {
      clearPendingAuthAction();
      const persisted = withDiscoverySnapshot(itinerary);
      setCurrentItinerary(persisted);
      saveItinerary(persisted).then((saveRes) => {
        setStatusNotification(
          saveRes.syncedToCloud
            ? 'Signed in and saved itinerary to Firebase!'
            : 'Saved locally — sign in with Firebase email account to sync.'
        );
        setTimeout(() => setStatusNotification(''), 3500);
      });
    } else if (pending.actionType === 'share_trip') {
      clearPendingAuthAction();
      handleShare();
    }
  }, [user?.uid, user?.isGuest, itinerary?.id]);

  // Direct 1-Tap Refinements & Day Count Adjustments
  const handleAiAction = async (
    action:
      | 'make_cheaper'
      | 'make_relaxed'
      | 'make_balanced'
      | 'add_day'
      | 'remove_day'
      | 'add_nearby_best'
      | 'focus_spiritual'
      | 'focus_nature',
    dayNum?: number
  ) => {
    setIsModifying(true);
    const loadingLabels: Record<string, string> = {
      make_cheaper: 'Optimizing budget (~20% lower)...',
      make_relaxed: 'Adjusting schedule for a calmer pace...',
      make_balanced: 'Balancing daily stops...',
      add_day: 'Adding a new day with the best nearby spot...',
      remove_day: 'Shortening trip length...',
      add_nearby_best: `Finding the nearest worth-visiting spot for Day ${dayNum || activeDayNumber}...`,
      focus_spiritual: `Adding a spiritual & heritage highlight to Day ${dayNum || activeDayNumber}...`,
      focus_nature: `Adding a scenic nature highlight to Day ${dayNum || activeDayNumber}...`
    };
    setStatusNotification(loadingLabels[action] || 'Updating your plan...');
    try {
      const updated = await modifyItinerary({
        currentItinerary: itinerary,
        action,
        dayNumber: dayNum || activeDayNumber
      });
      setCurrentItinerary(updated);
      saveItinerary(updated);
      if (action === 'add_day') {
        setActiveDayNumber(updated.days.length);
      } else if (action === 'remove_day' && activeDayNumber > updated.days.length) {
        setActiveDayNumber(updated.days.length);
      }
      setStatusNotification(updated.aiExplanation || 'Plan updated successfully.');
    } catch (e) {
      console.warn(e);
      setStatusNotification('Failed to modify itinerary. Please try again.');
    } finally {
      setIsModifying(false);
      setTimeout(() => setStatusNotification(''), 4500);
    }
  };

  // Natural Language AI Customization (English, Hindi, Marathi)
  const handleNaturalLanguageCustomize = async (instructionToUse?: string) => {
    const text = instructionToUse || customPrompt;
    if (!text || text.trim().length === 0) return;
    setCustomPrompt('');
    await sendAgentMessage(text);
  };

  const stripStaticForHistory = (src: Itinerary): Itinerary => {
    const clone = JSON.parse(JSON.stringify(src)) as Itinerary;
    delete clone.discoveredPois;
    delete clone.researchReport;
    delete clone.suggestedExtras;
    return clone;
  };

  const commitItineraryWithHistory = (nextItin: Itinerary, message?: string) => {
    setLocalUndoStack((prev) => [...prev.slice(-14), stripStaticForHistory(itinerary)]);
    setLocalRedoStack([]);
    const persisted = withDiscoverySnapshot(nextItin);
    setCurrentItinerary(persisted);
    saveItinerary(persisted);
    if (message) {
      setStatusNotification(message);
      setTimeout(() => setStatusNotification(''), 4000);
    }
  };

  const handleUndo = async () => {
    if (localUndoStack.length > 0) {
      const prevSnap = withDiscoverySnapshot(localUndoStack[localUndoStack.length - 1]);
      setLocalUndoStack((s) => s.slice(0, -1));
      setLocalRedoStack((s) => [...s, stripStaticForHistory(itinerary)]);
      setCurrentItinerary(prevSnap);
      saveItinerary(prevSnap);
      setStatusNotification('Reverted last itinerary edit. Click Redo to reapply.');
      setTimeout(() => setStatusNotification(''), 3500);
      return;
    }
    await undoAgentDraft();
  };

  const handleRedo = () => {
    if (localRedoStack.length === 0) return;
    const redoSnap = withDiscoverySnapshot(localRedoStack[localRedoStack.length - 1]);
    setLocalRedoStack((s) => s.slice(0, -1));
    setLocalUndoStack((s) => [...s.slice(-14), stripStaticForHistory(itinerary)]);
    setCurrentItinerary(redoSnap);
    saveItinerary(redoSnap);
    setStatusNotification('Reapplied undone modification.');
    setTimeout(() => setStatusNotification(''), 3500);
  };

  const scaleVariantPlan = (base: Itinerary, factor: number, planType: PlanType, title: string, planTag: string, pace: 'balanced' | 'relaxed', aiExplanation: string): Itinerary => {
    const b = base.budgetBreakdown;
    const scaledBreakdown = b
      ? {
          ...b,
          transport: Math.round((b.transport || 0) * factor),
          accommodation: Math.round((b.accommodation || 0) * factor),
          food: Math.round((b.food || 0) * factor),
          activities: Math.round((b.activities || 0) * factor),
          entryTickets: b.entryTickets !== undefined ? Math.round(b.entryTickets * factor) : undefined,
          shopping: Math.round((b.shopping || 0) * factor),
          emergencyBuffer: Math.round((b.emergencyBuffer || 0) * factor),
        }
      : b;
    const total = scaledBreakdown
      ? (scaledBreakdown.transport || 0) + (scaledBreakdown.accommodation || 0) + (scaledBreakdown.food || 0) + (scaledBreakdown.activities || 0) + (scaledBreakdown.shopping || 0) + (scaledBreakdown.emergencyBuffer || 0)
      : Math.round(base.estimatedTotalBudget * factor);
    const perDay = base.days.length > 0 ? Math.floor(total / base.days.length) : total;
    const rem = base.days.length > 0 ? total - perDay * base.days.length : 0;
    return {
      ...base,
      id: `${base.id}-${planType}`,
      title,
      planType,
      planTag,
      estimatedTotalBudget: total,
      budgetBreakdown: scaledBreakdown,
      days: base.days.map((d, i) => ({ ...d, dayBudgetEstimate: perDay + (i === 0 ? rem : 0) })),
      pace,
      aiExplanation,
    };
  };

  const availablePlans = (plansMatchCurrentTrip && currentThreePlans) ? currentThreePlans : {
    recommended: itinerary,
    budgetSmart: scaleVariantPlan(
      itinerary,
      0.65,
      'budgetSmart',
      `${itinerary.totalDays}-Day Smart Budget Explorer: ${itinerary.destination}`,
      'Value Maximizer (~35% Savings)',
      'balanced',
      'Value-optimized schedule prioritizing walking clusters, street food, and free monuments.'
    ),
    comfortExperience: scaleVariantPlan(
      itinerary,
      1.5,
      'comfortExperience',
      `${itinerary.totalDays}-Day Comfort & Heritage: ${itinerary.destination}`,
      'Premium & Leisure',
      'relaxed',
      'Spacious pacing with private chauffeur transit, heritage lodging, and reserved fine dining.'
    ),
  };

  const activePlanType: PlanType = itinerary.planType || 'recommended';

  const handleRemoveActivity = (actId: string) => {
    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const day = updated.days.find(d => d.dayNumber === activeDayNumber);
    if (day) {
      day.activities = day.activities.filter(a => a.id !== actId);
      setUserRemovedCount(prev => prev + 1);
      const recalculated = recomputeDayScheduleAndBudget(updated, [activeDayNumber]);
      commitItineraryWithHistory(recalculated, `Removed stop and recalculated Day ${activeDayNumber} timings & budget.`);
    }
  };

  const handleMoveActivityUp = (actId: string) => {
    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const day = updated.days.find(d => d.dayNumber === activeDayNumber);
    if (day) {
      const idx = day.activities.findIndex(a => a.id === actId);
      if (idx > 0) {
        const temp = day.activities[idx];
        day.activities[idx] = day.activities[idx - 1];
        day.activities[idx - 1] = temp;
        const recalculated = recomputeDayScheduleAndBudget(updated, [activeDayNumber]);
        commitItineraryWithHistory(recalculated, 'Reordered stop and recalculated schedule & route.');
      }
    }
  };

  const handleMoveActivityDown = (actId: string) => {
    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const day = updated.days.find(d => d.dayNumber === activeDayNumber);
    if (day) {
      const idx = day.activities.findIndex(a => a.id === actId);
      if (idx >= 0 && idx < day.activities.length - 1) {
        const temp = day.activities[idx];
        day.activities[idx] = day.activities[idx + 1];
        day.activities[idx + 1] = temp;
        const recalculated = recomputeDayScheduleAndBudget(updated, [activeDayNumber]);
        commitItineraryWithHistory(recalculated, 'Reordered stop and recalculated schedule & route.');
      }
    }
  };

  const handleMoveToDay = (actId: string, targetDayNumber: number) => {
    if (targetDayNumber === activeDayNumber) return;
    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const fromDay = updated.days.find(d => d.dayNumber === activeDayNumber);
    const toDay = updated.days.find(d => d.dayNumber === targetDayNumber);
    if (fromDay && toDay) {
      const actIdx = fromDay.activities.findIndex(a => a.id === actId);
      if (actIdx >= 0) {
        const [moved] = fromDay.activities.splice(actIdx, 1);
        toDay.activities.push(moved);
        const recalculated = recomputeDayScheduleAndBudget(updated, [activeDayNumber, targetDayNumber]);
        commitItineraryWithHistory(recalculated, `Moved "${moved.title}" to Day ${targetDayNumber} & updated schedule.`);
      }
    }
  };

  // Section 15: Activity Status Tracking
  const handleToggleStatus = (actId: string, status: 'completed' | 'skipped' | 'pending') => {
    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const day = updated.days.find(d => d.dayNumber === activeDayNumber);
    if (day) {
      const act = day.activities.find(a => a.id === actId);
      if (act) {
        act.status = status;
        setCurrentItinerary(updated);
        if (status === 'completed') {
          setStatusNotification(`Marked "${act.title}" as completed!`);
          setSkippedAlert(null);
        } else if (status === 'skipped') {
          setStatusNotification(`Marked "${act.title}" as skipped.`);
          setSkippedAlert(`You skipped "${act.title}". Would you like to discover nearby alternatives or re-optimize today?`);
        } else {
          setStatusNotification(`Reset "${act.title}" to pending.`);
          setSkippedAlert(null);
        }
        setTimeout(() => setStatusNotification(''), 3000);
      }
    }
  };

  // Section 15: Discover Nearby Places scoped to the active day's coordinates without repeating other days
  const handleDiscoverNearby = async (act?: Activity, targetDayNum = activeDayNumber) => {
    setIsLoadingNearby(true);
    setShowNearbyPanel(true);
    setSelectedNearbyIds([]);
    setNearbyTargetDay(targetDayNum);
    if (act) setSelectedNearbyActivity(act);
    const dayObj = itinerary.days.find((d) => d.dayNumber === targetDayNum) || activeDay;
    const coords =
      act?.coordinates ||
      dayObj?.activities?.[0]?.coordinates ||
      itinerary.destinationDetails?.coordinates;
    if (!coords) {
      setNearbyPlaces([]);
      setStatusNotification('No trip coordinates are available to search nearby places.');
      setIsLoadingNearby(false);
      return;
    }

    const otherDaysShown = Object.entries(shownNearbyByDay)
      .filter(([d]) => Number(d) !== targetDayNum)
      .flatMap(([, names]) => names);
    const scheduledNames = itinerary.days.flatMap((d) => d.activities.map((a) => a.title));
    const excludeNames = Array.from(new Set([...scheduledNames, ...otherDaysShown]));

    try {
      const places = await getNearbyPlaces(coords.lat, coords.lng, 'all', 60, {
        tripId: itinerary.id,
        dayNumber: targetDayNum,
        around: dayObj?.destinationCity || itinerary.destination,
        excludeNames,
      });
      setNearbyPlaces(places);
      setShownNearbyByDay((prev) => ({
        ...prev,
        [targetDayNum]: places.map((p) => p.name),
      }));
    } catch (e) {
      console.warn('Nearby fetch failed:', e);
    } finally {
      setIsLoadingNearby(false);
    }
  };

  triggerNearbyRef.current = (dayNum: number) => {
    handleDiscoverNearby(undefined, dayNum);
  };

  // Section 15: Add one or multiple nearby places to any day, replace an existing stop, or save to Unscheduled List
  const handleAddNearbyListToPlan = async (
    placesToAdd: NearbyPlaceItem[],
    target: number | 'unscheduled' = nearbyTargetDay,
    replaceActivityId?: string
  ) => {
    if (!placesToAdd.length) return;

    if (target === 'unscheduled') {
      const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
      const existingExtras = (updated as any).suggestedExtras || [];
      for (const p of placesToAdd) {
        if (!existingExtras.some((e: any) => e.name?.toLowerCase() === p.name.toLowerCase())) {
          existingExtras.push({
            id: p.id,
            name: p.name,
            category: p.category || 'sightseeing',
            description: p.recommendationRationale || p.address || `Discovered near ${itinerary.destination}`,
            coordinates: p.coordinates,
            estimatedDurationMinutes: 75,
            entryFeeINR: 0,
            entryFeeUnknown: true,
            distanceFromHubKm: p.distanceKm,
            isUserSelected: true,
            selectionSource: 'user_selected',
            score: 86,
          });
        }
      }
      (updated as any).suggestedExtras = existingExtras;
      if (currentThreePlans?.discoveredPois) {
        for (const p of placesToAdd) {
          if (!currentThreePlans.discoveredPois.some((dp) => dp.name.toLowerCase() === p.name.toLowerCase())) {
            currentThreePlans.discoveredPois.unshift({
              id: p.id,
              name: p.name,
              category: p.category || 'sightseeing',
              description: p.recommendationRationale || p.address || `Nearby highlight (${p.distanceKm} km)`,
              coordinates: p.coordinates,
              estimatedDurationMinutes: 75,
              distanceFromHubKm: p.distanceKm,
              weightedScore: 86,
              ring: 'nearby',
              rankReason: p.recommendationRationale || 'Added from Discover Nearby',
              verificationStatus: p.verified ? 'verified' : 'partially_verified',
              sourceUrls: [],
            });
          }
        }
      }
      commitItineraryWithHistory(
        updated,
        `Saved ${placesToAdd.length} nearby place(s) to Explore More Places (Unscheduled List).`
      );
      setSelectedNearbyIds([]);
      return;
    }

    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
    const day = updated.days.find((d) => d.dayNumber === target);
    if (!day) return;

    const currentNonTransit = day.activities.filter((a) => a.category !== 'transit');
    const crowdedWarning =
      !replaceActivityId && currentNonTransit.length + placesToAdd.length > 6
        ? ` Note: Day ${target} now has ${currentNonTransit.length + placesToAdd.length} stops (~heavy schedule) — consider moving one or using Undo.`
        : '';

    const toActivities: Activity[] = [];
    for (const place of placesToAdd) {
      const resolved = await resolvePlaceByName(place.name, itinerary.destination, place.coordinates).catch(() => null);
      const verified = resolved?.winner;
      const chosenName = verified?.name || place.name;
      const chosenCoords = verified?.coordinates || place.coordinates;
      if (!chosenCoords || (!chosenCoords.lat && !chosenCoords.lng)) continue;

      toActivities.push({
        id: `act-nearby-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeSlot: 'afternoon',
        title: chosenName,
        description: verified?.description || place.recommendationRationale || place.address,
        whyVisit: place.recommendationRationale,
        locationName: chosenName,
        address: place.address,
        coordinates: chosenCoords,
        duration: `${Math.max(45, place.travelTimeMinutes + 40)} mins`,
        estimatedCost: 0,
        entryFeeUnknown: true,
        category: place.category === 'restaurant' || place.category === 'cafe' ? 'food' : 'sightseeing',
        verified: Boolean(verified?.verified || place.verified),
        isUserSelected: true,
        selectionSource: 'user_selected',
        provenance: {
          source: verified?.sources?.[0] || place.source || 'osm',
          verified: Boolean(verified?.verified || place.verified),
          confidence: verified?.confidence || (place.verified ? 0.9 : 0.72),
          retrievedAt: new Date().toISOString(),
          reason: place.verificationReason || 'Added from Discover Nearby While Travelling',
        },
        status: 'pending',
      });
    }

    if (replaceActivityId) {
      const repIdx = day.activities.findIndex((a) => a.id === replaceActivityId);
      if (repIdx >= 0 && toActivities[0]) {
        day.activities.splice(repIdx, 1, toActivities[0]);
      } else {
        day.activities.push(...toActivities);
      }
    } else {
      for (const actItem of toActivities) {
        if (!day.activities.some((existing) => existing.title.toLowerCase() === actItem.title.toLowerCase())) {
          day.activities.push(actItem);
        }
      }
    }

    const recalculated = recomputeDayScheduleAndBudget(updated, [target]);
    const addedTitles = toActivities.map((a) => a.title.toLowerCase().trim());
    setUserAddedTitles((prev) => Array.from(new Set([...prev, ...addedTitles])));
    setSelectedNearbyIds([]);
    setSkippedAlert(null);
    commitItineraryWithHistory(
      recalculated,
      `${replaceActivityId ? 'Replaced stop' : `Added ${toActivities.length} stop(s)`} on Day ${target} & recalculated route, timings, and budget.${crowdedWarning}`
    );
    if (target === activeDayNumber) {
      setNearbyPlaces((prev) => prev.filter((p) => !placesToAdd.some((added) => added.id === p.id)));
    }
  };

  const currencySym = getCurrencySymbol(itinerary.currency);
  const completedTodayCount = activeDay.activities.filter(a => a.status === 'completed').length;
  const completedPct = Math.round((completedTodayCount / Math.max(1, activeDay.activities.length)) * 100);
  const perPersonSplit = Math.round(itinerary.estimatedTotalBudget / Math.max(1, itinerary.travellersCount));

  const handlePlanWithFriends = () => {
    const highlights = itinerary.days
      .slice(0, 3)
      .map(d => `Day ${d.dayNumber}: ${d.activities.map(a => a.title).slice(0, 2).join(', ')}`)
      .join(' | ');
    const inviteText = `Join my ${itinerary.totalDays}-day ${itinerary.destination} trip (${itinerary.startDate} to ${itinerary.endDate})! Highlights -> ${highlights}. Est. ~${currencySym}${perPersonSplit.toLocaleString('en-IN')}/person (${itinerary.travellersCount} travellers). View & customize: ${window.location.href}`;
    navigator.clipboard.writeText(inviteText).catch(() => {});
    setFriendInviteCopied(true);
    setStatusNotification('Friends trip invite & cost-split summary copied! Paste it in your group chat.');
    setTimeout(() => {
      setFriendInviteCopied(false);
      setStatusNotification('');
    }, 3500);
  };

  useEffect(() => {
    document.body.classList.add('has-mobile-trip-bar');
    return () => {
      document.body.classList.remove('has-mobile-trip-bar');
    };
  }, []);

  return (
    <div className={embedded
      ? 'space-y-5 md:space-y-6 overflow-x-clip'
      : 'max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 md:pt-8 pb-28 md:pb-24 space-y-5 md:space-y-6 overflow-x-clip'
    }>
      {embedded && onBackToSetup && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <button
            type="button"
            onClick={onBackToSetup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-2 hover:bg-surface-3 border border-border text-sm font-bold text-text transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180 text-primary" />
            <span>{backLabel}</span>
          </button>
          <span className="text-xs font-semibold text-text-muted">
            Generated inside Explore • 3 tailored options & full workspace active
          </span>
        </div>
      )}

      {/* AI Degraded Notice (shown only when fallback was used) */}
      {currentThreePlans?.ai?.available === false && (
        <div role="status" className="p-3.5 rounded-2xl bg-warning/10 border border-warning/30 text-text-secondary text-sm">
          <strong className="text-text">AI unavailable: basic verified plan.</strong> {aiStatusMessage(currentThreePlans.ai)}
        </div>
      )}

      {/* Clean Compact Trip Header */}
      <div className="bg-surface rounded-2xl md:rounded-3xl p-4 sm:p-6 md:p-7 border border-border shadow-elevation-sm space-y-4 md:space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Badge variant="primary">{itinerary.travelStyle}</Badge>
                <Badge variant="accent">{itinerary.pace} Pace</Badge>
              </div>
              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                {(localUndoStack.length > 0 || (itinerary.versionHistory && itinerary.versionHistory.length > 0)) && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    title="Undo"
                    aria-label="Undo last modification"
                    className="p-2 rounded-xl bg-accent/15 text-accent border border-accent/30"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  title="Print or save PDF"
                  aria-label="Print or save PDF"
                  className="p-2 rounded-xl bg-surface-2 text-text-secondary border border-border"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-4xl font-bold font-display text-text leading-tight break-words">
              {itinerary.title}
            </h1>
            <p className="text-xs sm:text-sm md:text-base text-text-secondary flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" />
                <span>{itinerary.startingCity} → {itinerary.destination}</span>
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" />
                <span>{itinerary.totalDays} Days</span>
                <span className="hidden sm:inline">({itinerary.startDate} to {itinerary.endDate})</span>
              </span>
              <span>•</span>
              <span>{itinerary.travellersCount} {itinerary.travellersCount === 1 ? 'Traveller' : 'Travellers'}</span>
            </p>
            {/* Compact Mobile Budget & Quick Link Strip */}
            <div className="flex md:hidden items-center justify-between gap-2 pt-1.5 px-3 py-2 rounded-xl bg-surface-2 border border-border text-xs">
              <div>
                <span className="text-text-muted font-medium">Total Est. </span>
                <strong className="font-mono text-sm text-primary">{currencySym}{itinerary.estimatedTotalBudget.toLocaleString('en-IN')}</strong>
                <span className="text-text-muted ml-1">({currencySym}{perPersonSplit.toLocaleString('en-IN')}/pp)</span>
              </div>
              {activeDay?.activities.some(a => a.coordinates) && (() => {
                const stops = activeDay.activities
                  .filter(a => a.coordinates)
                  .map(a => `${a.coordinates!.lat},${a.coordinates!.lng}`);
                const mapsUrl = stops.length > 1
                  ? `https://www.google.com/maps/dir/${stops.join('/')}`
                  : `https://www.google.com/maps/search/?api=1&query=${stops[0]}`;
                return (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#46A9E8]/15 text-[#0369A1] dark:text-[#46A9E8] font-bold shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Route</span>
                  </a>
                );
              })()}
            </div>
          </div>

          {/* Prominent Top Action Bar (Desktop & Tablet — preserved identically) */}
          <div className="hidden md:flex flex-wrap items-center gap-2.5 shrink-0">
            {activeDay?.activities.some(a => a.coordinates) && (() => {
              const stops = activeDay.activities
                .filter(a => a.coordinates)
                .map(a => `${a.coordinates!.lat},${a.coordinates!.lng}`);
              const mapsUrl = stops.length > 1
                ? `https://www.google.com/maps/dir/${stops.join('/')}`
                : `https://www.google.com/maps/search/?api=1&query=${stops[0]}`;
              return (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#46A9E8]/15 text-[#0369A1] dark:text-[#46A9E8] hover:bg-[#46A9E8]/25 border border-[#46A9E8]/35 font-bold text-sm transition-colors shadow-sm"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Directions</span>
                </a>
              );
            })()}

            <Button
              variant="outline"
              size="md"
              className="rounded-2xl border-[#FF914D]/45 text-[#c2410c] dark:text-[#FF914D] hover:bg-[#FF914D]/15"
              onClick={() => {
                setActiveWorkspaceTab('schedule');
                handleDiscoverNearby();
              }}
            >
              <Compass className="w-4 h-4" />
              <span>Nearby</span>
            </Button>

            <Button
              variant={itinerary.isSaved ? 'primary' : 'outline'}
              size="md"
              className="rounded-2xl"
              onClick={handleSave}
            >
              {itinerary.isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{itinerary.isSaved ? 'Saved' : 'Save Trip'}</span>
            </Button>

            <Button
              variant="outline"
              size="md"
              className="rounded-2xl border-primary/40 text-primary hover:bg-primary/10"
              onClick={handlePlanWithFriends}
            >
              <Users className="w-4 h-4" />
              <span>{friendInviteCopied ? 'Invite Copied!' : 'Plan with Friends'}</span>
            </Button>

            {(localUndoStack.length > 0 || (itinerary.versionHistory && itinerary.versionHistory.length > 0)) && (
              <Button variant="accent" size="md" className="rounded-2xl" onClick={handleUndo} title="Undo last modification">
                <RotateCcw className="w-4 h-4" />
                <span>Undo</span>
              </Button>
            )}
            {localRedoStack.length > 0 && (
              <Button variant="outline" size="md" className="rounded-2xl" onClick={handleRedo} title="Redo undone modification">
                <RotateCw className="w-4 h-4" />
                <span>Redo</span>
              </Button>
            )}

            <IconButton
              aria-label="Share itinerary"
              variant="ghost"
              onClick={handleShare}
              icon={<Share2 className="w-4 h-4" />}
              title="Copy share link"
            />
            {shareSuccess && <span className="text-xs font-bold text-success">Copied!</span>}

            <Button variant="secondary" size="md" className="rounded-2xl" onClick={() => setShowPrintModal(true)}>
              <Printer className="w-4 h-4" />
              <span>Print / PDF</span>
            </Button>
          </div>
        </div>

        {/* Compact 3-Plan Switcher Strip (Keeps schedule immediately visible above the fold) */}
        <div className="pt-4 border-t border-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-primary" />
              <span>Switch Between 3 Tailored Plans</span>
            </span>
            <button
              type="button"
              onClick={() => setShowPlanComparison(prev => !prev)}
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
            >
              <span>{showPlanComparison ? 'Hide Full Plan Cards' : 'Compare Full Plan Cards'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPlanComparison ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0 no-scrollbar">
            {[
              {
                key: 'recommended' as PlanType,
                label: 'Recommended Journey',
                meta: 'Balanced • Must-sees first',
                plan: availablePlans.recommended
              },
              {
                key: 'budgetSmart' as PlanType,
                label: 'Smart Budget Journey',
                meta: '~35% Less • Free viewpoints & cafes',
                plan: availablePlans.budgetSmart
              },
              {
                key: 'comfortExperience' as PlanType,
                label: 'Comfort & Heritage Journey',
                meta: 'Relaxed • Scenic excursions',
                plan: availablePlans.comfortExperience
              }
            ].map(item => {
              const selected = activePlanType === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (plansMatchCurrentTrip && currentThreePlans) selectPlan(item.key);
                    else setCurrentItinerary(item.plan);
                    setStatusNotification(`Switched to ${item.label}.`);
                    setTimeout(() => setStatusNotification(''), 3000);
                  }}
                  className={`min-w-[230px] sm:min-w-0 shrink-0 snap-start p-3.5 sm:p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-2.5 sm:gap-3 ${
                    selected
                      ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                      : 'bg-surface-2 hover:bg-surface-3 text-text border-border hover:border-border-strong'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm sm:text-base lg:text-lg leading-tight">{item.label}</div>
                    <div className={`text-xs sm:text-[13.5px] mt-0.5 line-clamp-1 sm:line-clamp-none ${selected ? 'text-on-primary/85' : 'text-text-secondary'}`}>
                      {item.meta}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold font-mono text-sm sm:text-base lg:text-lg">
                      {currencySym}{item.plan.estimatedTotalBudget.toLocaleString('en-IN')}
                    </div>
                    <div className={`text-[11px] sm:text-xs font-medium ${selected ? 'text-on-primary/85' : 'text-text-muted'}`}>
                      {item.plan.totalDays}d total
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Optional Expandable Full 3 Boarding Pass Cards */}
          {showPlanComparison && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
              <BoardingPassCard
                planType="recommended"
                title="Recommended Journey"
                subtitle="Balanced must-visit spots, purpose-guided pacing, and smooth route flow without backtracking."
                routeCode={`${(itinerary.startingCity || 'DEL').slice(0, 3).toUpperCase()} ➔ ${(itinerary.destination || 'VNS').slice(0, 3).toUpperCase()}`}
                originCity={itinerary.startingCity || 'DEL'}
                destinationCity={itinerary.destination || 'VNS'}
                totalDays={availablePlans.recommended.totalDays}
                totalBudget={availablePlans.recommended.estimatedTotalBudget}
                currencySymbol={currencySym}
                highlights={['Must-visit landmarks first', 'Nearby gems on extra days', 'Balanced dining & transit']}
                features={[
                  { label: 'Lodging', value: 'Comfort Boutique' },
                  { label: 'Pacing', value: 'Balanced (2-3/d)' },
                  { label: 'Transit', value: 'Scenic Cab' },
                ]}
                isSelected={activePlanType === 'recommended'}
                onSelect={() => {
                  if (plansMatchCurrentTrip && currentThreePlans) selectPlan('recommended');
                  else setCurrentItinerary(availablePlans.recommended);
                  setStatusNotification('Switched to Recommended Journey.');
                }}
                index={0}
              />

              <BoardingPassCard
                planType="budgetSmart"
                title="Smart Budget Journey"
                subtitle="See more highlights for ~35% less. Prioritizes free viewpoints, walkable hubs, and local favorites."
                routeCode={`${(itinerary.startingCity || 'DEL').slice(0, 3).toUpperCase()} ➔ ${(itinerary.destination || 'VNS').slice(0, 3).toUpperCase()}`}
                originCity={itinerary.startingCity || 'DEL'}
                destinationCity={itinerary.destination || 'VNS'}
                totalDays={availablePlans.budgetSmart.totalDays}
                totalBudget={availablePlans.budgetSmart.estimatedTotalBudget}
                currencySymbol={currencySym}
                highlights={['Free-entry top viewpoints', 'Local markets & street food', 'Maximum stops per day']}
                features={[
                  { label: 'Lodging', value: 'Guesthouses & Hostels' },
                  { label: 'Pacing', value: 'Active (3-4/d)' },
                  { label: 'Transit', value: 'Walk & Public Transit' },
                ]}
                isSelected={activePlanType === 'budgetSmart'}
                onSelect={() => {
                  if (plansMatchCurrentTrip && currentThreePlans) selectPlan('budgetSmart');
                  else setCurrentItinerary(availablePlans.budgetSmart);
                  setStatusNotification('Switched to Smart Budget Journey (~35% savings).');
                }}
                index={1}
              />

              <BoardingPassCard
                planType="comfortExperience"
                title="Comfort & Heritage Journey"
                subtitle="Slow, restorative travel with deeper cultural context, scenic stops, and heritage stays."
                routeCode={`${(itinerary.startingCity || 'DEL').slice(0, 3).toUpperCase()} ➔ ${(itinerary.destination || 'VNS').slice(0, 3).toUpperCase()}`}
                originCity={itinerary.startingCity || 'DEL'}
                destinationCity={itinerary.destination || 'VNS'}
                totalDays={availablePlans.comfortExperience.totalDays}
                totalBudget={availablePlans.comfortExperience.estimatedTotalBudget}
                currencySymbol={currencySym}
                highlights={['Unhurried 1–2 flagship stops/day', 'Scenic nearby excursions', 'Heritage stays & dining']}
                features={[
                  { label: 'Lodging', value: 'Heritage & Resorts' },
                  { label: 'Pacing', value: 'Relaxed (1-2/d)' },
                  { label: 'Transit', value: 'Private Chauffeur' },
                ]}
                isSelected={activePlanType === 'comfortExperience'}
                onSelect={() => {
                  if (plansMatchCurrentTrip && currentThreePlans) selectPlan('comfortExperience');
                  else setCurrentItinerary(availablePlans.comfortExperience);
                  setStatusNotification('Switched to Comfort & Heritage Journey.');
                }}
                index={2}
              />
            </div>
          )}
        </div>
      </div>

      {/* Live Feedback Toast Banner */}
      {statusNotification && (
        <div className="p-4 rounded-2xl bg-primary/10 border border-primary/30 text-sm sm:text-base text-text flex items-center gap-2.5 font-medium">
          <Sparkles className="w-5 h-5 text-primary shrink-0" />
          <span>{statusNotification}</span>
        </div>
      )}

      {/* ================= CLEAN 4-TAB ORGANIZER WORKSPACE ================= */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:gap-2.5 sm:pb-3 border-b border-border no-scrollbar">
        {[
          { id: 'schedule' as const, label: 'Schedule & Map', icon: Compass },
          { id: 'hotels' as const, label: 'Stay & Food', icon: Hotel },
          { id: 'customize' as const, label: 'Customize & AI', icon: SlidersHorizontal },
          { id: 'essentials' as const, label: 'Budget & Weather', icon: CloudSun }
        ].map(tab => {
          const TabIcon = tab.icon;
          const isActiveTab = activeWorkspaceTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveWorkspaceTab(tab.id)}
              className={`px-3.5 py-2 sm:px-5 sm:py-3 rounded-xl sm:rounded-2xl text-xs sm:text-[15px] md:text-base font-bold flex items-center gap-1.5 sm:gap-2 border-2 transition-colors duration-100 whitespace-nowrap shrink-0 ${
                isActiveTab
                  ? 'bg-primary text-white dark:text-[#091612] border-primary shadow-glow-primary'
                  : 'bg-surface border-border text-text-secondary hover:text-text hover:bg-surface-2 hover:border-border-strong'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: ITINERARY & MAP (DEFAULT) ================= */}
      {activeWorkspaceTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 lg:grid-rows-[auto_1fr] gap-5 md:gap-8">
          <div className="lg:col-span-2 lg:row-start-1 space-y-4 md:space-y-6 min-w-0">
            {/* Multi-Destination Route Bar */}
            {itinerary.isMultiDestination && itinerary.destinations && itinerary.destinations.length > 1 && (
              <div className="bg-surface-2 p-4 rounded-2xl border border-border text-text flex flex-wrap items-center gap-3 text-xs shadow-1">
                <span className="font-bold text-accent uppercase tracking-wider flex items-center space-x-1.5 shrink-0">
                  <Navigation className="w-4 h-4" />
                  <span>Multi-City Route:</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {itinerary.destinations.map((stop, idx) => {
                    const isCurrentCity = activeDay?.destinationCity === stop.name;
                    return (
                      <React.Fragment key={idx}>
                        <span className={`px-3 py-1 rounded-xl font-bold flex items-center space-x-1.5 transition-all ${
                          isCurrentCity
                            ? 'bg-primary text-primary-on shadow-1 ring-2 ring-primary/30 scale-105'
                            : 'bg-surface text-text-secondary border border-border'
                        }`}>
                          <span>{stop.name}</span>
                          <span className="text-[10px] opacity-75">({stop.stayDays}d)</span>
                          {isCurrentCity && <span className="w-2 h-2 rounded-full bg-primary-on animate-pulse ml-1" />}
                        </span>
                        {idx < itinerary.destinations!.length - 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Smart Inter-City Transition Card */}
            {itinerary.transitTransitions?.filter(t => t.transferDay === activeDayNumber).map((t, idx) => (
              <div key={idx} className="bg-surface text-text p-5 rounded-2xl border border-primary/30 shadow-1 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-accent/15 text-accent font-bold uppercase text-[10px] tracking-wide flex items-center space-x-1">
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Smart Inter-City Transition</span>
                  </span>
                  <span className="text-xs text-primary font-bold">{t.distanceKm} km • ~{Math.round(t.durationMinutes / 60)} hrs travel</span>
                </div>
                <h4 className="text-lg font-bold font-display text-text">
                  Next City Segment: {t.fromCity} ➔ {t.toCity}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1 text-text-secondary border-t border-border">
                  <div>• <strong>Departure:</strong> {t.departureTiming}</div>
                  <div>• <strong>Transit Mode:</strong> {t.recommendedMode}</div>
                  <div>• <strong>Arrival:</strong> {t.arrivalSchedule}</div>
                </div>
              </div>
            ))}

            {/* Mobile Collapsible Compact Day Overview Accordions */}
            <div className="md:hidden space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                  Day-by-Day Schedule ({itinerary.days.length} Days)
                </span>
                <button
                  type="button"
                  onClick={() => handleDiscoverNearby()}
                  className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Nearby Sights</span>
                </button>
              </div>
              {itinerary.days.map(d => {
                const isExpanded = Boolean(expandedMobileDays[d.dayNumber]);
                const dSig = `${d.dayNumber}:${d.activities.map(a => `${a.id}:${a.coordinates?.lat ?? ''},${a.coordinates?.lng ?? ''}`).join('|')}`;
                const dRoute = routeCacheByDaySig[`${itinerary.id}:${d.dayNumber}:${dSig}`] || (d.dayNumber === activeDayNumber ? dayRoute : undefined);
                const dDone = d.activities.filter(a => a.status === 'completed').length;
                return (
                  <div
                    key={d.dayNumber}
                    className={`rounded-2xl bg-surface border transition-colors overflow-hidden ${
                      isExpanded ? 'border-primary/50 shadow-elevation-sm' : 'border-border'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDayNumber(d.dayNumber);
                        setExpandedMobileDays(prev => ({ ...prev, [d.dayNumber]: !prev[d.dayNumber] }));
                      }}
                      aria-expanded={isExpanded}
                      className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2.5 hover:bg-surface-2/60 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary text-[11px] font-extrabold uppercase tracking-wider">
                            DAY {d.dayNumber}
                          </span>
                          {d.destinationCity && (
                            <span className="text-[11px] font-semibold text-text-muted truncate">
                              • {d.destinationCity}
                            </span>
                          )}
                          {dDone > 0 && (
                            <span className="text-[11px] font-semibold text-success">
                              • {dDone}/{d.activities.length} done
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold font-display text-text truncate">
                          {d.theme}
                        </h3>
                        <p className="text-xs text-text-secondary">
                          {d.activities.length} {d.activities.length === 1 ? 'stop' : 'stops'} • Est. {currencySym}{d.dayBudgetEstimate.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        isExpanded
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-2 text-text border-border'
                      }`}>
                        <span>{isExpanded ? 'Hide' : 'View day'}</span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-3.5 pt-2 border-t border-border-subtle space-y-3 bg-bg/40">
                        {d.description && (
                          <p className="text-xs text-text-secondary leading-relaxed">{d.description}</p>
                        )}
                        {d.intercityTransition && (
                          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-text">
                            <strong className="text-sky-700 dark:text-sky-300">Transfer:</strong>{' '}
                            {d.intercityTransition.fromCity} → {d.intercityTransition.toCity} (~{d.intercityTransition.distanceKm} km, ~{d.intercityTransition.durationHours}h)
                          </div>
                        )}
                        <DayTimeline
                          day={d}
                          routeLegs={dRoute?.legs}
                          highlightedStopIds={highlightedStopIds}
                          totalDays={itinerary.days.length}
                          hideBanner={true}
                          compactMobile={true}
                          onRemoveActivity={handleRemoveActivity}
                          onToggleStatus={handleToggleStatus}
                          onDiscoverNearby={handleDiscoverNearby}
                          onHoverActivity={(actId) => setHoveredMapMarkerId(actId)}
                          onFocusOnMap={(act) => {
                            setActiveDayNumber(d.dayNumber);
                            setTripMapScope('day');
                            setSelectedMapMarkerId(act.id);
                            setMobileMapExpanded(true);
                          }}
                          onOpenDetails={(act) =>
                            setDetailPlace({
                              id: act.id,
                              name: act.title,
                              category: act.touristCategory || act.category,
                              description: act.description,
                              whyVisit: act.whyVisit,
                              lat: act.coordinates.lat,
                              lng: act.coordinates.lng,
                              address: act.address,
                              city: act.city || itinerary.destination,
                              state: act.state,
                              country: act.country,
                              wikipediaUrl: act.wikipediaUrl,
                              wikidataId: act.wikidataId,
                              officialWebsite: act.officialWebsite,
                              openingHours: act.openingHours,
                              openingHoursVerified: act.openingHoursVerified,
                              entryFeeINR: act.entryFee ?? act.estimatedCost,
                              entryFeeUnknown: act.entryFeeUnknown,
                              accessibility: act.accessibility,
                              visitDuration: act.duration,
                              tips: act.tips ? [act.tips] : undefined,
                              distanceKm: act.distanceFromHubKm,
                              verificationStatus: act.provenance?.verified ? 'verified' : 'partially_verified',
                              image: act.image,
                              imageAttribution: act.imageAttribution,
                            })
                          }
                          onMoveUp={handleMoveActivityUp}
                          onMoveDown={handleMoveActivityDown}
                          onMoveToDay={handleMoveToDay}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Clean Day Selector Tabs (Desktop & Tablet — preserved identically) */}
            <div className="hidden md:block space-y-6">
            <div className="flex items-center gap-2.5 overflow-x-auto pb-2 border-b border-border">
              {itinerary.days.map(d => (
                <button
                  key={d.dayNumber}
                  type="button"
                  onClick={() => setActiveDayNumber(d.dayNumber)}
                  className={`px-5 py-3 rounded-2xl text-[15px] font-bold whitespace-nowrap transition-all flex items-center gap-2 border-2 ${
                    activeDayNumber === d.dayNumber
                      ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                      : 'bg-surface text-text-secondary border-border hover:bg-surface-2 hover:border-border-strong hover:text-text'
                  }`}
                >
                  <span>Day {d.dayNumber}</span>
                  {d.destinationCity && (
                    <span className={`text-sm font-medium ${activeDayNumber === d.dayNumber ? 'text-on-primary/85' : 'text-text-muted'}`}>({d.destinationCity})</span>
                  )}
                </button>
              ))}
            </div>

            {/* Day Progress + Quick Actions Row */}
            <div className="bg-surface-2 p-4 rounded-2xl border border-border flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="space-y-1.5">
                <span className="font-bold text-text flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-primary" />
                  <span>
                    Day {activeDayNumber}: {completedTodayCount} of {activeDay.activities.length} visited
                  </span>
                </span>
                <div className="w-52 h-2 rounded-full bg-border overflow-hidden">
                  <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${completedPct}%` }} />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="md" onClick={() => handleDiscoverNearby()}>
                  <Compass className="w-4 h-4 text-accent" />
                  <span>Find Nearby Sights</span>
                </Button>
                <Button type="button" variant="secondary" size="md" onClick={() => setActiveWorkspaceTab('customize')}>
                  <Wand2 className="w-4 h-4 text-primary" />
                  <span>Edit Day / AI</span>
                </Button>
              </div>
            </div>

            {activeDay.intercityTransition && (
              <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-xs sm:text-sm text-text flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-sky-700 dark:text-sky-300">City Transition:</strong>{' '}
                  {activeDay.intercityTransition.fromCity} → {activeDay.intercityTransition.toCity} •{' '}
                  ~{activeDay.intercityTransition.distanceKm} km (~{activeDay.intercityTransition.durationHours}h via {activeDay.intercityTransition.recommendedMode})
                </span>
                {activeDay.intercityTransition.estimatedCostINR ? (
                  <span className="text-xs font-semibold text-text-secondary">
                    Est. transfer ₹{activeDay.intercityTransition.estimatedCostINR}
                  </span>
                ) : null}
              </div>
            )}

            {activeDay.planningStatus && activeDay.planningStatus !== 'complete' && activeDay.planningStatusNote && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm text-text-secondary flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong className="text-text capitalize">{activeDay.planningStatus.replace(/_/g, ' ')}:</strong>{' '}
                  {activeDay.planningStatusNote}
                </span>
              </div>
            )}

            {skippedAlert && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{skippedAlert}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDiscoverNearby()}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shrink-0"
                >
                  Find Nearby Alternative
                </button>
              </div>
            )}

            {/* Day Timeline */}
            <DayTimeline
              day={activeDay}
              routeLegs={dayRoute?.legs}
              highlightedStopIds={highlightedStopIds}
              totalDays={itinerary.days.length}
              onRemoveActivity={handleRemoveActivity}
              onToggleStatus={handleToggleStatus}
              onDiscoverNearby={handleDiscoverNearby}
              onHoverActivity={(actId) => setHoveredMapMarkerId(actId)}
              onFocusOnMap={(act) => {
                setTripMapScope('day');
                setSelectedMapMarkerId(act.id);
                mapPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              onOpenDetails={(act) =>
                setDetailPlace({
                  id: act.id,
                  name: act.title,
                  category: act.touristCategory || act.category,
                  description: act.description,
                  whyVisit: act.whyVisit,
                  lat: act.coordinates.lat,
                  lng: act.coordinates.lng,
                  address: act.address,
                  city: act.city || itinerary.destination,
                  state: act.state,
                  country: act.country,
                  wikipediaUrl: act.wikipediaUrl,
                  wikidataId: act.wikidataId,
                  officialWebsite: act.officialWebsite,
                  openingHours: act.openingHours,
                  openingHoursVerified: act.openingHoursVerified,
                  entryFeeINR: act.entryFee ?? act.estimatedCost,
                  entryFeeUnknown: act.entryFeeUnknown,
                  accessibility: act.accessibility,
                  visitDuration: act.duration,
                  tips: act.tips ? [act.tips] : undefined,
                  distanceKm: act.distanceFromHubKm,
                  verificationStatus: act.provenance?.verified ? 'verified' : 'partially_verified',
                  image: act.image,
                  imageAttribution: act.imageAttribution,
                })
              }
              onMoveUp={handleMoveActivityUp}
              onMoveDown={handleMoveActivityDown}
              onMoveToDay={handleMoveToDay}
            />

            {/* Packed-Day Feasibility Warning */}
            {activeDay.activities.length >= 4 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Packed Schedule Notice:</strong> Day {activeDayNumber} has {activeDay.activities.length} stops. Consider moving a distant stop to another day or keeping buffer time for transit.
                </span>
              </div>
            )}
            </div>
          </div>

          <div className="lg:col-span-2 lg:row-start-2 space-y-6 min-w-0">
            {/* Explore More Places (All Unscheduled Discovered POIs, City Filter & Live Search) */}
            {(resolvedDiscoveredPois.length > 0 || itinerary.days.length > 0) && (() => {
              const itineraryCities = Array.from(
                new Set([
                  ...(itinerary.destinations?.map(d => d.name.trim()).filter(Boolean) || []),
                  ...(itinerary.days.map(d => d.destinationCity?.trim()).filter((c): c is string => Boolean(c))),
                  ...resolvedDiscoveredPois.map(p => p.city?.trim()).filter((c): c is string => Boolean(c)),
                ])
              ).slice(0, 12);

              const scheduledTitles = new Set(
                itinerary.days.flatMap(d => d.activities.map(a => a.title.toLowerCase().trim()))
              );
              const userSelectedLowerSet = new Set([
                ...(itinerary.selectedAttractions || []).map(n => n.toLowerCase().trim()),
                ...(activeResearchReport?.userSelectionStats?.unscheduledSelectedNames || []).map(n => n.toLowerCase().trim()),
              ]);
              const isUserPicked = (p: DiscoveredPoiItem) =>
                Boolean(p.isUserSelected || userSelectedLowerSet.has(p.name.toLowerCase().trim()));

              const unscheduledPois = resolvedDiscoveredPois.filter(
                p => !scheduledTitles.has(p.name.toLowerCase().trim())
              );
              const userSelectedUnscheduled = unscheduledPois.filter(isUserPicked);

              const filteredUnscheduled = unscheduledPois.filter(p => {
                if (exploreMoreCityFilter !== 'all') {
                  const pCity = (p.city || '').toLowerCase().trim();
                  if (pCity !== exploreMoreCityFilter.toLowerCase().trim() && !pCity.includes(exploreMoreCityFilter.toLowerCase().trim())) {
                    return false;
                  }
                }
                if (exploreMoreGroup === 'user_selected' && !isUserPicked(p)) return false;
                if (exploreMoreGroup === 'other' && isUserPicked(p)) return false;
                if (exploreMoreRing !== 'all' && p.ring !== exploreMoreRing) return false;
                const text = `${p.name} ${p.category} ${p.description} ${p.city || ''}`.toLowerCase();
                if (exploreMoreSearch.trim() && !text.includes(exploreMoreSearch.toLowerCase())) return false;
                if (exploreMoreCategory !== 'all' && !text.includes(exploreMoreCategory)) return false;
                return true;
              });

              const matchingScheduledStops = exploreMoreSearch.trim().length >= 2
                ? itinerary.days.flatMap(d =>
                    d.activities
                      .filter(a => a.category !== 'transit')
                      .filter(a => {
                        if (exploreMoreCityFilter !== 'all') {
                          const dCity = (d.destinationCity || a.city || itinerary.destination || '').toLowerCase();
                          if (!dCity.includes(exploreMoreCityFilter.toLowerCase())) return false;
                        }
                        const hay = `${a.title} ${a.locationName || ''} ${a.description || ''}`.toLowerCase();
                        return hay.includes(exploreMoreSearch.trim().toLowerCase());
                      })
                      .map(a => ({ ...a, dayNumber: d.dayNumber, dayCity: d.destinationCity || a.city || itinerary.destination }))
                  )
                : [];

              const discoveredTitleSet = new Set(unscheduledPois.map(p => p.name.toLowerCase().trim()));
              const visibleLiveResults = liveSearchResults.filter(lr => {
                const low = lr.name.toLowerCase().trim();
                if (scheduledTitles.has(low) || discoveredTitleSet.has(low)) return false;
                if (exploreMoreCityFilter !== 'all') {
                  const lCity = (lr.city || '').toLowerCase().trim();
                  return lCity === exploreMoreCityFilter.toLowerCase().trim() || lCity.includes(exploreMoreCityFilter.toLowerCase().trim());
                }
                return true;
              });

              if (unscheduledPois.length === 0 && !exploreMoreSearch.trim() && visibleLiveResults.length === 0) return null;

              const sortedUnscheduled = [...filteredUnscheduled].sort((a, b) => {
                const aSel = isUserPicked(a) ? 1 : 0;
                const bSel = isUserPicked(b) ? 1 : 0;
                if (aSel !== bSel) return bSel - aSel;
                if (exploreMoreSort === 'distance') {
                  return (a.distanceFromHubKm ?? 999) - (b.distanceFromHubKm ?? 999);
                }
                const aMust = mustVisitNames.includes(a.name.toLowerCase()) ? 1 : 0;
                const bMust = mustVisitNames.includes(b.name.toLowerCase()) ? 1 : 0;
                if (aMust !== bMust) return bMust - aMust;
                return (b.weightedScore || 0) - (a.weightedScore || 0);
              });

              const createActivityFromPoi = (poi: DiscoveredPoiItem, chosenDay: number): Activity => ({
                id: `act-add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                title: poi.name,
                description: poi.description,
                whyVisit: poi.whyVisit || poi.rankReason,
                category: (poi.category as any) || 'sightseeing',
                timeSlot: chosenDay > 0 ? 'afternoon' : 'morning',
                duration: `${poi.estimatedDurationMinutes || 90} mins`,
                locationName: poi.city || itinerary.destination,
                address: poi.address,
                wikipediaUrl: poi.wikipediaUrl,
                wikidataId: poi.wikidataId,
                officialWebsite: poi.officialWebsite,
                googleMapsUrl: poi.googleMapsUrl,
                googleDirectionsUrl: poi.googleDirectionsUrl,
                coordinates: poi.coordinates,
                estimatedCost: poi.entryFeeINR || 0,
                entryFee: poi.entryFeeINR,
                entryFeeUnknown: poi.entryFeeUnknown,
                openingHours: poi.openingHours,
                openingHoursVerified: poi.openingHoursVerified,
                distanceFromHubKm: poi.distanceFromHubKm,
                rating: poi.rating,
                isUserSelected: isUserPicked(poi),
                isMustSee: mustVisitNames.includes(poi.name.toLowerCase()),
                image: poi.image,
                imageAttribution: poi.imageAttribution,
                status: 'pending'
              });

              return (
                <div className="bg-surface text-text p-5 sm:p-6 rounded-3xl border border-border shadow-elevation-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-lg text-text font-display">
                        Additional Attractions ({unscheduledPois.length} Available • {sortedUnscheduled.length} Matching)
                      </h4>
                      <p className="text-xs sm:text-sm text-text-secondary">
                        Full discovered list for {itinerary.destination} & nearby regions — add any spot to any day or swap an existing stop.
                        {(userAddedTitles.length > 0 || userRemovedCount > 0) && (
                          <span className="ml-2 font-semibold text-primary">
                            ({userAddedTitles.length} user-added • {userRemovedCount} removed)
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExploreMore(prev => !prev)}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      {showExploreMore ? 'Hide List' : 'Show All Places'}
                    </button>
                  </div>

                  {userSelectedUnscheduled.length > 0 && (
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-text-secondary flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong className="text-amber-700 dark:text-amber-300">{userSelectedUnscheduled.length} selected {userSelectedUnscheduled.length === 1 ? 'spot' : 'spots'}</strong> couldn&apos;t fit into realistic daily hours without overloading the route — add or swap them below: <strong className="text-text">{userSelectedUnscheduled.slice(0, 5).map(u => u.name).join(', ')}{userSelectedUnscheduled.length > 5 ? ` +${userSelectedUnscheduled.length - 5} more` : ''}</strong>
                      </span>
                    </div>
                  )}

                  {showExploreMore && (
                    <div className="space-y-4">
                      {/* Selection Group Tabs */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {([
                          { id: 'all', label: `All Remaining (${unscheduledPois.length})` },
                          { id: 'user_selected', label: `Selected by You (${userSelectedUnscheduled.length})` },
                          { id: 'other', label: `Other Discovered (${unscheduledPois.length - userSelectedUnscheduled.length})` },
                        ] as const).map(grp => (
                          <button
                            key={grp.id}
                            type="button"
                            onClick={() => setExploreMoreGroup(grp.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                              exploreMoreGroup === grp.id
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                            }`}
                          >
                            {grp.label}
                          </button>
                        ))}
                      </div>

                      {itineraryCities.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted mr-1">City:</span>
                          <button
                            type="button"
                            onClick={() => setExploreMoreCityFilter('all')}
                            className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                              exploreMoreCityFilter === 'all'
                                ? 'bg-primary text-primary-on border-primary'
                                : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                            }`}
                          >
                            All Cities
                          </button>
                          {itineraryCities.map(cityName => (
                            <button
                              key={cityName}
                              type="button"
                              onClick={() => setExploreMoreCityFilter(cityName)}
                              className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                                exploreMoreCityFilter.toLowerCase() === cityName.toLowerCase()
                                  ? 'bg-primary text-primary-on border-primary'
                                  : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                              }`}
                            >
                              {cityName}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="flex-1 relative flex items-center">
                          <input
                            type="text"
                            value={exploreMoreSearch}
                            onChange={(e) => setExploreMoreSearch(e.target.value)}
                            placeholder="Type any attraction, temple, fort, or viewpoint (searches automatically)..."
                            className="w-full px-3.5 py-2 pr-16 rounded-xl bg-surface-2 border border-border text-sm text-text focus:outline-none focus:border-primary"
                          />
                          <div className="absolute right-2.5 flex items-center gap-1.5">
                            {isLiveSearching && <Loader2 className="w-4 h-4 text-primary animate-spin" />}
                            {exploreMoreSearch && (
                              <button
                                type="button"
                                aria-label="Clear attraction search"
                                onClick={() => setExploreMoreSearch('')}
                                className="p-1 rounded-lg text-text-muted hover:text-text hover:bg-surface-3"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['all', 'local', 'nearby', 'regional'] as const).map(ring => (
                            <button
                              key={ring}
                              type="button"
                              onClick={() => setExploreMoreRing(ring)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize border transition-colors ${
                                exploreMoreRing === ring
                                  ? 'bg-primary text-primary-on border-primary'
                                  : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                              }`}
                            >
                              {ring === 'all' ? 'All Areas' : ring}
                            </button>
                          ))}
                          <select
                            aria-label="Sort available attractions"
                            value={exploreMoreSort}
                            onChange={(e) => setExploreMoreSort(e.target.value as 'score' | 'distance')}
                            className="px-2.5 py-1.5 rounded-xl bg-surface-2 border border-border text-xs font-bold text-text"
                          >
                            <option value="score">Sort: Best Match</option>
                            <option value="distance">Sort: Nearest</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {['all', 'heritage', 'spiritual', 'nature', 'adventure', 'viewpoint', 'waterfall', 'lake', 'beach', 'museum'].map(cat => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setExploreMoreCategory(cat)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border transition-colors ${
                              exploreMoreCategory === cat
                                ? 'bg-accent text-white border-accent'
                                : 'bg-surface-2 text-text-secondary border-border hover:text-text'
                            }`}
                          >
                            {cat === 'all' ? 'All Categories' : cat}
                          </button>
                        ))}
                      </div>

                      {matchingScheduledStops.length > 0 && (
                        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
                          <div className="text-xs font-bold text-text">
                            Already Scheduled in Your Itinerary ({matchingScheduledStops.length} match{matchingScheduledStops.length === 1 ? '' : 'es'})
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {matchingScheduledStops.map(ms => (
                              <button
                                key={`${ms.id}-d${ms.dayNumber}`}
                                type="button"
                                onClick={() => setActiveDayNumber(ms.dayNumber)}
                                className="px-3 py-1.5 rounded-xl bg-surface border border-emerald-500/35 text-xs font-semibold text-text hover:border-primary inline-flex items-center gap-1.5"
                              >
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                  Scheduled • Day {ms.dayNumber}
                                </span>
                                <span>{ms.title}</span>
                                <span className="text-text-muted">({ms.dayCity})</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {exploreMoreSearch.trim().length >= 2 && (
                        <div className="p-3.5 rounded-2xl bg-surface-2/80 border border-primary/25 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-text">
                              {isLiveSearching
                                ? `Searching OpenStreetMap, Geoapify, Wikipedia & Wikidata for "${exploreMoreSearch.trim()}"...`
                                : `Live Search for "${liveSearchQueried || exploreMoreSearch.trim()}": ${
                                    matchingScheduledStops.length + sortedUnscheduled.length
                                  } in trip/discovered • ${visibleLiveResults.length} newly discovered`}
                            </span>
                            {liveSearchFailedProviders.length > 0 && !isLiveSearching && (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                Provider issue: {liveSearchFailedProviders.join(', ')} unavailable
                              </span>
                            )}
                          </div>
                          {!isLiveSearching &&
                            liveSearchQueried &&
                            visibleLiveResults.length === 0 &&
                            sortedUnscheduled.length === 0 &&
                            matchingScheduledStops.length === 0 && (
                              <p className="text-xs text-text-secondary">
                                {liveSearchFailedProviders.length > 0
                                  ? `Some discovery sources failed (${liveSearchFailedProviders.join(', ')}), so results may be incomplete. Retry or try another spelling.`
                                  : `No verified attractions matched "${liveSearchQueried}" in ${
                                      exploreMoreCityFilter !== 'all' ? exploreMoreCityFilter : itinerary.destination
                                    }. Try shorter keywords, an alternate name, or switch City to All Cities.`}
                              </p>
                            )}
                          {visibleLiveResults.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {visibleLiveResults.map((lr) => {
                                const lrDefaultDay =
                                  itinerary.days.find(d => lr.city && d.destinationCity?.toLowerCase() === lr.city.toLowerCase())?.dayNumber ||
                                  activeDayNumber;
                                const lrTargetDay = targetDayByPoi[lr.id] || lrDefaultDay;
                                return (
                                  <div key={lr.id} className="p-3 rounded-xl bg-surface border border-border flex flex-col justify-between gap-2">
                                    <div className="flex items-start gap-2.5">
                                      {lr.image && (
                                        <img
                                          src={lr.image}
                                          alt={lr.name}
                                          className="w-16 h-16 rounded-lg object-cover shrink-0 bg-surface-2"
                                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                        />
                                      )}
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex items-center justify-between gap-1.5">
                                          <strong className="text-xs font-bold text-text truncate">{lr.name}</strong>
                                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold capitalize shrink-0">
                                            New • {lr.matchTier || lr.ring}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-text-secondary line-clamp-2">{lr.description}</p>
                                        <p className="text-[10px] text-text-muted">
                                          {lr.city}{lr.area && lr.area !== lr.city ? `, ${lr.area}` : ''} • {lr.category} • {lr.distanceFromHubKm} km • {(lr.sources || [lr.source || 'live']).join(', ')}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      {itinerary.days.length > 1 && (
                                        <select
                                          aria-label={`Select day to add ${lr.name}`}
                                          value={lrTargetDay}
                                          onChange={(e) => setTargetDayByPoi(prev => ({ ...prev, [lr.id]: Number(e.target.value) }))}
                                          className="px-2 py-1.5 rounded-lg bg-surface-2 border border-border text-[11px] font-bold text-text"
                                        >
                                          {itinerary.days.map(d => (
                                            <option key={d.dayNumber} value={d.dayNumber}>
                                              Day {d.dayNumber}{d.destinationCity ? ` • ${d.destinationCity}` : ''}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
                                          const targetDay = updated.days.find(d => d.dayNumber === lrTargetDay);
                                          if (targetDay) {
                                            targetDay.activities.push(createActivityFromPoi(lr, lrTargetDay));
                                            const existingDisc = updated.discoveredPois || resolvedDiscoveredPois;
                                            if (!existingDisc.some(x => x.name.toLowerCase() === lr.name.toLowerCase())) {
                                              updated.discoveredPois = [lr, ...existingDisc];
                                            }
                                            const recalculated = recomputeDayScheduleAndBudget(updated, [lrTargetDay]);
                                            setUserAddedTitles(prev =>
                                              prev.includes(lr.name.toLowerCase().trim()) ? prev : [...prev, lr.name.toLowerCase().trim()]
                                            );
                                            setLiveSearchResults(prev => prev.filter(x => x.id !== lr.id));
                                            commitItineraryWithHistory(
                                              recalculated,
                                              `Added "${lr.name}" (${lr.city || itinerary.destination}) to Day ${lrTargetDay}.`
                                            );
                                          }
                                        }}
                                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-primary text-primary-on text-[11px] font-bold inline-flex items-center justify-center gap-1"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Add to Day {lrTargetDay}</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[580px] overflow-y-auto pr-1">
                        {sortedUnscheduled.slice(0, exploreMoreLimit).map(poi => {
                          const isMust = mustVisitNames.includes(poi.name.toLowerCase());
                          const picked = isUserPicked(poi);
                          const defaultCityDay =
                            itinerary.days.find(d => poi.city && d.destinationCity?.toLowerCase() === poi.city.toLowerCase())?.dayNumber ||
                            activeDayNumber;
                          const chosenTargetDay = targetDayByPoi[poi.id] || defaultCityDay;
                          const chosenDayActs = itinerary.days.find(d => d.dayNumber === chosenTargetDay)?.activities || activeDay.activities;
                          const selectedReplaceId = replaceStopByPoi[poi.id] || '';
                          return (
                          <div
                            key={poi.id}
                            className={`rounded-2xl bg-surface-2/70 border overflow-hidden flex flex-col justify-between gap-2.5 ${
                              picked ? 'border-amber-500/60 ring-1 ring-amber-500/20' : 'border-border'
                            }`}
                          >
                            {poi.image ? (
                              <div className="h-28 w-full bg-surface-2 relative overflow-hidden">
                                <img
                                  src={poi.image}
                                  alt={poi.name}
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-full h-full object-cover"
                                />
                                {picked && (
                                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                                    Selected by You
                                  </span>
                                )}
                                {poi.rating !== undefined && poi.rating > 0 && (
                                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-amber-300 text-[10px] font-bold">
                                    ★ {poi.rating.toFixed(1)}
                                  </span>
                                )}
                                {poi.imageAttribution?.sourcePageUrl && (
                                  <a
                                    href={poi.imageAttribution.sourcePageUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={poi.imageAttribution.attributionText || 'Image source'}
                                    className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] hover:underline"
                                  >
                                    {poi.imageAttribution.licenseName || 'Source'}
                                  </a>
                                )}
                              </div>
                            ) : (
                              <div className="h-16 w-full bg-surface-2 border-b border-border-subtle flex items-center justify-center gap-2 text-xs text-text-muted relative">
                                <MapPin className="w-4 h-4 text-primary/60" />
                                <span className="capitalize">{poi.category || 'Attraction'}</span>
                                {picked && (
                                  <span className="absolute top-1.5 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                                    Selected by You
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="p-3.5 space-y-1 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <strong className="text-sm font-bold text-text leading-snug">{poi.name}</strong>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const low = poi.name.toLowerCase();
                                      setMustVisitNames(prev =>
                                        prev.includes(low) ? prev.filter(x => x !== low) : [...prev, low]
                                      );
                                    }}
                                    title="Mark Must Visit"
                                    className={`p-1 rounded-lg border ${
                                      isMust ? 'bg-accent/15 border-accent text-accent' : 'border-border text-text-muted hover:text-accent'
                                    }`}
                                  >
                                    <Star className={`w-3.5 h-3.5 ${isMust ? 'fill-accent' : ''}`} />
                                  </button>
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary capitalize">
                                    {poi.ring}
                                  </span>
                                </div>
                              </div>
                              <p className="text-xs text-text-secondary line-clamp-2">{poi.description}</p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted pt-1">
                                {poi.distanceFromHubKm !== undefined && (
                                  <span>{poi.distanceFromHubKm} km away</span>
                                )}
                                <span>• {poi.verificationStatus === 'verified' ? 'Verified' : 'Partial verify'}</span>
                                <span>• {poi.rankReason}</span>
                              </div>
                            </div>
                            <div className="px-3.5 pb-3.5 space-y-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailPlace({
                                      id: poi.id,
                                      name: poi.name,
                                      category: poi.touristCategory || poi.category,
                                      description: poi.description,
                                      whyVisit: poi.whyVisit || poi.rankReason,
                                      lat: poi.coordinates.lat,
                                      lng: poi.coordinates.lng,
                                      address: poi.address,
                                      city: poi.city || itinerary.destination,
                                      district: poi.district,
                                      state: poi.state,
                                      country: poi.country,
                                      wikipediaUrl: poi.wikipediaUrl,
                                      wikidataId: poi.wikidataId,
                                      officialWebsite: poi.officialWebsite,
                                      openingHours: poi.openingHours,
                                      openingHoursVerified: poi.openingHoursVerified,
                                      entryFeeINR: poi.entryFeeINR,
                                      entryFeeUnknown: poi.entryFeeUnknown,
                                      accessibility: poi.accessibility,
                                      visitDuration: `${poi.estimatedDurationMinutes || 90} mins`,
                                      tips: Array.isArray(poi.tips) ? poi.tips : poi.tips ? [poi.tips] : undefined,
                                      sourceUrls: poi.sourceUrls,
                                      distanceKm: poi.distanceFromHubKm,
                                      verificationStatus: poi.verificationStatus,
                                      image: poi.image,
                                      imageAttribution: poi.imageAttribution,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-3 border border-border text-[11px] font-bold text-text inline-flex items-center gap-1"
                                >
                                  <BookOpen className="w-3 h-3 text-primary" />
                                  <span>Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMapMarkerId(poi.id);
                                    mapPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-3 border border-border text-[11px] font-bold text-text inline-flex items-center gap-1"
                                >
                                  <Navigation className="w-3 h-3 text-primary" />
                                  <span>Map</span>
                                </button>
                                {(poi.googleMapsUrl || buildGoogleMapsSearchUrl({ name: poi.name, address: poi.address, city: poi.city || itinerary.destination, lat: poi.coordinates.lat, lng: poi.coordinates.lng })) && (
                                  <a
                                    href={poi.googleMapsUrl || buildGoogleMapsSearchUrl({ name: poi.name, address: poi.address, city: poi.city || itinerary.destination, lat: poi.coordinates.lat, lng: poi.coordinates.lng })!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-3 border border-border text-[11px] font-bold text-[#2594DC] inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>G-Maps</span>
                                  </a>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {itinerary.days.length > 1 && (
                                  <select
                                    aria-label={`Select day to add ${poi.name}`}
                                    value={chosenTargetDay}
                                    onChange={(e) =>
                                      setTargetDayByPoi(prev => ({ ...prev, [poi.id]: Number(e.target.value) }))
                                    }
                                    className="px-2 py-2 rounded-xl bg-surface border border-border text-xs font-bold text-text"
                                  >
                                    {itinerary.days.map(d => (
                                      <option key={d.dayNumber} value={d.dayNumber}>
                                        Day {d.dayNumber}{d.destinationCity ? ` • ${d.destinationCity}` : ''}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
                                    const targetDay = updated.days.find(d => d.dayNumber === chosenTargetDay);
                                    if (targetDay) {
                                      targetDay.activities.push(createActivityFromPoi(poi, chosenTargetDay));
                                      const recalculated = recomputeDayScheduleAndBudget(updated, [chosenTargetDay]);
                                      setUserAddedTitles(prev =>
                                        prev.includes(poi.name.toLowerCase().trim()) ? prev : [...prev, poi.name.toLowerCase().trim()]
                                      );
                                      commitItineraryWithHistory(
                                        recalculated,
                                        `Added "${poi.name}" to Day ${chosenTargetDay} & recalculated route, timings & budget.`
                                      );
                                    }
                                  }}
                                  className="flex-1 py-2 px-3 rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-on font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add to Day {chosenTargetDay}</span>
                                </button>
                              </div>

                              {chosenDayActs.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                  <select
                                    aria-label={`Select Day ${chosenTargetDay} stop to replace with ${poi.name}`}
                                    value={selectedReplaceId}
                                    onChange={(e) =>
                                      setReplaceStopByPoi(prev => ({ ...prev, [poi.id]: e.target.value }))
                                    }
                                    className="flex-1 min-w-0 px-2 py-1.5 rounded-xl bg-surface border border-border text-[11px] text-text truncate"
                                  >
                                    <option value="">Replace stop on Day {chosenTargetDay}...</option>
                                    {chosenDayActs.map(act => (
                                      <option key={act.id} value={act.id}>
                                        {act.title}
                                      </option>
                                    ))}
                                  </select>
                                  {selectedReplaceId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
                                        const targetDay = updated.days.find(d => d.dayNumber === chosenTargetDay);
                                        if (targetDay) {
                                          const repIdx = targetDay.activities.findIndex(a => a.id === selectedReplaceId);
                                          if (repIdx >= 0) {
                                            const removedTitle = targetDay.activities[repIdx].title;
                                            targetDay.activities[repIdx] = createActivityFromPoi(poi, chosenTargetDay);
                                            const recalculated = recomputeDayScheduleAndBudget(updated, [chosenTargetDay]);
                                            setUserAddedTitles(prev =>
                                              prev.includes(poi.name.toLowerCase().trim()) ? prev : [...prev, poi.name.toLowerCase().trim()]
                                            );
                                            setReplaceStopByPoi(prev => ({ ...prev, [poi.id]: '' }));
                                            commitItineraryWithHistory(
                                              recalculated,
                                              `Replaced "${removedTitle}" with "${poi.name}" on Day ${chosenTargetDay}.`
                                            );
                                          }
                                        }
                                      }}
                                      className="px-2.5 py-1.5 rounded-xl bg-accent/15 hover:bg-accent text-accent hover:text-white font-bold text-[11px] shrink-0 transition-colors"
                                    >
                                      Swap
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                      {sortedUnscheduled.length > exploreMoreLimit && (
                        <div className="flex items-center justify-center gap-3 pt-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setExploreMoreLimit(c => c + 24)}
                          >
                            Show More ({sortedUnscheduled.length - exploreMoreLimit} remaining)
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setExploreMoreLimit(sortedUnscheduled.length)}
                          >
                            Show All ({sortedUnscheduled.length})
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Contextual Nearby Spots Panel */}
            {showNearbyPanel && (
              <div className="bg-surface text-text p-6 rounded-2xl border border-border shadow-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                  <div className="flex items-center space-x-2">
                    <div className="p-2 rounded-xl bg-primary/10 text-primary">
                      <Compass className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h4 className="font-bold text-base text-text font-display">
                        Discover Nearby While Travelling{selectedNearbyActivity ? ` (near ${selectedNearbyActivity.title})` : ''}
                      </h4>
                      <p className="text-xs text-text-muted">
                        Contextual spots around Day {activeDayNumber} locations • Select multiple places or choose any day
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Target day for nearby places"
                      value={nearbyTargetDay === 'unscheduled' ? 'unscheduled' : String(nearbyTargetDay)}
                      onChange={(e) => setNearbyTargetDay(e.target.value === 'unscheduled' ? 'unscheduled' : Number(e.target.value))}
                      className="px-3 py-1.5 rounded-xl border border-border bg-surface-2 text-xs font-bold text-text"
                    >
                      {itinerary.days.map((d) => (
                        <option key={d.dayNumber} value={d.dayNumber}>Target: Day {d.dayNumber}</option>
                      ))}
                      <option value="unscheduled">Target: Unscheduled List</option>
                    </select>
                    {selectedNearbyIds.length > 0 && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          const chosen = nearbyPlaces.filter((p) => selectedNearbyIds.includes(p.id));
                          handleAddNearbyListToPlan(chosen, nearbyTargetDay);
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          Add {selectedNearbyIds.length} to {nearbyTargetDay === 'unscheduled' ? 'Unscheduled' : `Day ${nearbyTargetDay}`}
                        </span>
                      </Button>
                    )}
                    <button type="button" onClick={() => setShowNearbyPanel(false)} className="p-1.5 text-text-muted hover:text-text">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {isLoadingNearby ? (
                  <div className="py-8 text-center space-y-2">
                    <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto" />
                    <p className="text-xs text-text-muted">Scanning genuine points of interest around Day {activeDayNumber}...</p>
                  </div>
                ) : nearbyPlaces.length === 0 ? (
                  <p className="text-xs text-text-muted py-4 text-center">
                    No additional nearby spots found for Day {activeDayNumber}'s coordinates.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                    {nearbyPlaces.map(place => {
                      const isChecked = selectedNearbyIds.includes(place.id);
                      const badgeStyles = {
                        visit_now: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
                        visit_next: 'bg-primary/15 text-primary border-primary/30',
                        move_to_another_day: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
                        save_later: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
                        skip_for_now: 'bg-surface-2 text-text-muted border-border'
                      }[place.smartStatus];

                      const badgeLabel = {
                        visit_now: 'Visit Now (Minimal Detour)',
                        visit_next: 'Visit Next (Along Route)',
                        move_to_another_day: 'Better for Another Day',
                        save_later: 'Save for Later',
                        skip_for_now: 'Skip for Now'
                      }[place.smartStatus];

                      const replaceTargetDayObj = typeof nearbyTargetDay === 'number'
                        ? itinerary.days.find((d) => d.dayNumber === nearbyTargetDay)
                        : activeDay;

                      return (
                        <div
                          key={place.id}
                          className={`bg-surface-2 p-4 rounded-xl border text-xs space-y-2.5 flex flex-col justify-between transition-all ${
                            isChecked ? 'border-primary ring-2 ring-primary/25' : 'border-border'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex items-start gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    setSelectedNearbyIds((prev) =>
                                      prev.includes(place.id) ? prev.filter((i) => i !== place.id) : [...prev, place.id]
                                    )
                                  }
                                  className="mt-0.5 w-4 h-4 accent-primary rounded"
                                />
                                <strong className="text-sm font-bold text-text leading-snug">{place.name}</strong>
                              </label>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badgeStyles}`}>
                                {badgeLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-primary flex items-center space-x-1">
                              <Footprints className="w-3.5 h-3.5" />
                              <span>{place.distanceKm} km away • ~+{place.travelTimeMinutes} min detour</span>
                            </p>
                            <p className="text-text-secondary text-[11px] leading-relaxed">{place.recommendationRationale}</p>
                            <p className="text-[10px] text-warning">{place.verified ? 'Verified place' : 'Open-data listing · Confirm locally'}</p>
                          </div>
                          <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAddNearbyListToPlan([place], nearbyTargetDay)}
                                className="px-3 py-1 rounded-xl bg-primary text-primary-on hover:bg-primary-hover font-bold text-xs flex items-center space-x-1 transition-colors shadow-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{nearbyTargetDay === 'unscheduled' ? 'Save Unscheduled' : `Add to Day ${nearbyTargetDay}`}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddNearbyListToPlan([place], 'unscheduled')}
                                className="px-2.5 py-1 rounded-xl border border-border bg-surface hover:bg-surface-3 text-[11px] font-semibold text-text-secondary"
                              >
                                Save Later
                              </button>
                            </div>
                            {replaceTargetDayObj && replaceTargetDayObj.activities.length > 0 && (
                              <select
                                aria-label={`Replace a stop with ${place.name}`}
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleAddNearbyListToPlan([place], replaceTargetDayObj.dayNumber, e.target.value);
                                    e.target.value = '';
                                  }
                                }}
                                className="px-2 py-1 rounded-lg border border-border bg-surface text-[11px] text-text-secondary max-w-[140px] truncate"
                              >
                                <option value="">Replace stop...</option>
                                {replaceTargetDayObj.activities.map((a) => (
                                  <option key={a.id} value={a.id}>Swap {a.title}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Right Column: Route Map & Mobile Map/Budget Preview */}
          <div ref={mapPanelRef} className="lg:col-start-3 lg:row-start-1 lg:row-span-2 space-y-4 md:space-y-5 lg:sticky lg:top-24 self-start min-w-0">
            <div className={`${
              mobileMapExpanded
                ? 'fixed inset-0 z-50 bg-bg p-3 flex flex-col gap-3 overflow-y-auto md:static md:inset-auto md:z-auto md:bg-surface md:rounded-3xl md:p-5 md:border md:border-border md:shadow-elevation-sm md:space-y-3 md:block'
                : 'bg-surface rounded-2xl md:rounded-3xl p-3.5 sm:p-4 md:p-5 border border-border shadow-elevation-sm space-y-3'
            }`}>
              <div className="space-y-2.5 text-sm shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-text font-display">
                    {tripMapScope === 'trip' ? 'Overall Trip Route Map' : `Day ${activeDayNumber} Route Map`}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {resolvedDiscoveredPois.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAvailableOnMap(prev => !prev)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                          showAvailableOnMap
                            ? 'bg-[#2594DC]/15 border-[#2594DC]/40 text-[#0369A1] dark:text-[#60BAF5]'
                            : 'bg-surface-2 border-border text-text-muted'
                        }`}
                      >
                        {showAvailableOnMap ? `All Places (${scheduledMapMarkers.length + unscheduledMapMarkers.length})` : 'Scheduled Only'}
                      </button>
                    )}
                    <Badge variant="primary" size="sm">{scheduledMapMarkers.length} Stops</Badge>
                    <button
                      type="button"
                      onClick={() => setMobileMapExpanded(prev => !prev)}
                      className="md:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary text-on-primary text-[11px] font-bold shadow-sm"
                    >
                      {mobileMapExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                      <span>{mobileMapExpanded ? 'Close Map' : 'Expand Map'}</span>
                    </button>
                  </div>
                </div>

                {/* Day 1, Day 2..., All Days quick filter strip synced cleanly with timeline */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {itinerary.days.map((d) => {
                    const isSelectedDay = tripMapScope === 'day' && activeDayNumber === d.dayNumber;
                    const dayCol = getDayRouteColor(d.dayNumber);
                    return (
                      <button
                        key={d.dayNumber}
                        type="button"
                        onClick={() => {
                          setTripMapScope('day');
                          setActiveDayNumber(d.dayNumber);
                          setSelectedMapMarkerId(null);
                        }}
                        style={isSelectedDay ? { backgroundColor: dayCol, borderColor: dayCol } : undefined}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors inline-flex items-center gap-1.5 ${
                          isSelectedDay
                            ? 'text-white shadow-sm'
                            : 'bg-surface-2 border-border text-text-secondary hover:text-text'
                        }`}
                      >
                        {!isSelectedDay && (
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dayCol }} />
                        )}
                        <span>Day {d.dayNumber}</span>
                      </button>
                    );
                  })}
                  {itinerary.days.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTripMapScope('trip');
                        setSelectedMapMarkerId(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors ${
                        tripMapScope === 'trip'
                          ? 'bg-[#0E3B2F] text-white border-[#0E3B2F] shadow-sm'
                          : 'bg-surface-2 border-border text-text-secondary hover:text-text'
                      }`}
                    >
                      All Days
                    </button>
                  )}
                </div>
              </div>

              {isCalculatingRoute ? (
                <div className="text-xs text-text-muted flex items-center gap-2 py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  <span>Calculating route distance...</span>
                </div>
              ) : dayRoute && (
                <Card variant="surface-2" padding="sm" className="flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2 text-primary font-bold">
                    <Navigation className="w-4 h-4 text-primary shrink-0" />
                    <span>Day {activeDayNumber} Transit</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold font-mono text-text">{dayRoute.totalDistanceKm} km</span>
                    <span className="text-text-secondary text-[11px] ml-1.5 font-medium">
                      (~{dayRoute.totalDurationMinutes} mins)
                    </span>
                  </div>
                </Card>
              )}

              <ItineraryRouteMap
                center={
                  currentDayMarkers.length > 0
                    ? [currentDayMarkers[0].lat, currentDayMarkers[0].lng]
                    : [25.3176, 82.9739]
                }
                zoom={13}
                markers={currentDayMarkers}
                polylineRoute={true}
                customRouteGeometry={tripMapScope === 'day' ? dayRoute?.coordinates : undefined}
                dayRoutes={mapDayRoutes}
                fitKey={mapFitKey}
                selectedMarkerId={selectedMapMarkerId}
                hoveredMarkerId={hoveredMapMarkerId}
                routeDistanceKm={tripMapScope === 'day' ? dayRoute?.totalDistanceKm : undefined}
                routeDurationMinutes={tripMapScope === 'day' ? dayRoute?.totalDurationMinutes : undefined}
                showHotelsAndFood={showStaysOnMap}
                onToggleHotelsAndFood={(next) => setShowStaysOnMap(next)}
                onMarkerClick={(m) => setSelectedMapMarkerId(m.id)}
                onMarkerHover={(id) => setHoveredMapMarkerId(id)}
                onOpenDetails={(m) => setDetailPlace(markerToDetailSeed(m, itinerary.destination))}
                onAddToTrip={(m) => {
                  const seed = markerToDetailSeed(m, itinerary.destination);
                  const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
                  const targetDay = updated.days.find(d => d.dayNumber === activeDayNumber);
                  if (targetDay) {
                    const newAct: Activity = {
                      id: `act-add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      title: seed.name,
                      description: seed.description || '',
                      whyVisit: seed.whyVisit,
                      category: (seed.category as any) || 'sightseeing',
                      timeSlot: 'afternoon',
                      duration: seed.visitDuration || '90 mins',
                      locationName: seed.city || itinerary.destination,
                      address: seed.address,
                      wikipediaUrl: seed.wikipediaUrl,
                      wikidataId: seed.wikidataId,
                      officialWebsite: seed.officialWebsite,
                      coordinates: { lat: seed.lat, lng: seed.lng },
                      estimatedCost: seed.entryFeeINR || 0,
                      image: seed.image,
                      imageAttribution: seed.imageAttribution,
                      status: 'pending'
                    };
                    targetDay.activities.push(newAct);
                    const recalculated = recomputeDayScheduleAndBudget(updated, [activeDayNumber]);
                    setUserAddedTitles(prev =>
                      prev.includes(seed.name.toLowerCase().trim()) ? prev : [...prev, seed.name.toLowerCase().trim()]
                    );
                    commitItineraryWithHistory(
                      recalculated,
                      `Added "${seed.name}" to Day ${activeDayNumber} & recalculated route, timings & budget.`
                    );
                  }
                }}
                addedSpotNames={itinerary.days.flatMap(d => d.activities.map(a => a.title))}
                className={mobileMapExpanded ? 'h-[calc(100dvh-165px)] min-h-[380px] w-full rounded-2xl md:h-[430px]' : 'h-[190px] sm:h-[320px] md:h-[430px] w-full rounded-2xl'}
              />
            </div>

            {/* Mobile Compact Expandable Budget Breakdown (Reuses CostBreakdownCard & exact calculations) */}
            <div className="md:hidden bg-surface rounded-2xl border border-border shadow-elevation-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setMobileBudgetExpanded(prev => !prev)}
                aria-expanded={mobileBudgetExpanded}
                className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-surface-2/60 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-text-muted">
                      Trip Budget Breakdown
                    </div>
                    <div className="text-sm font-bold text-text truncate">
                      {currencySym}{itinerary.estimatedTotalBudget.toLocaleString('en-IN')} total • {currencySym}{perPersonSplit.toLocaleString('en-IN')}/person
                    </div>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-2 border border-border text-xs font-bold text-text">
                  <span>{mobileBudgetExpanded ? 'Hide' : 'Details'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileBudgetExpanded ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {mobileBudgetExpanded && (
                <div className="p-3 pt-0 space-y-3 border-t border-border-subtle">
                  <CostBreakdownCard
                    itinerary={itinerary}
                    onMakeCheaper={() => handleAiAction('make_cheaper')}
                    isModifying={isModifying}
                  />
                  <div className="flex justify-end px-1">
                    <Link
                      to={`/budget?tripId=${encodeURIComponent(itinerary.id)}`}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      Open Group Budget Manager →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {itinerary.aiExplanation && (
              <div className="p-4 rounded-2xl bg-surface-2 border border-border text-sm text-text-secondary flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-accent shrink-0 mt-1" />
                <div>
                  <strong className="block text-text font-bold text-sm mb-0.5">Planner Insight</strong>
                  <p className="leading-relaxed text-xs sm:text-sm">{itinerary.aiExplanation}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: DIRECT STAY & FOOD DISCOVERY ================= */}
      {activeWorkspaceTab === 'hotels' && (
        <div className="space-y-6">
          <div className="bg-surface rounded-3xl p-6 sm:p-7 border border-border shadow-elevation-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-xl sm:text-2xl font-bold font-display text-text">
                Stay & Food around {itinerary.destination} (Day {activeDayNumber})
              </h3>
              <p className="text-sm sm:text-base text-text-secondary">
                Browse verified properties and nearby dining spots inside Yatrio, save favourites to your trip, or compare live rates on Booking.com & Google Hotels.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="md"
                className="rounded-2xl"
                onClick={async () => {
                  const todayLocal = new Date().toLocaleDateString('en-CA');
                  const useDates = itinerary.startDate >= todayLocal && itinerary.endDate > itinerary.startDate;
                  const dayStops = itinerary.days.find(d => d.dayNumber === activeDayNumber)?.activities || [];
                  const dayCenter = dayStops[0]?.coordinates || itinerary.destinationDetails?.coordinates;
                  setIsLoadingHotels(true);
                  try {
                    const [hotelRes, foodRes] = await Promise.all([
                      searchHotels({
                        destination: itinerary.destination,
                        checkIn: useDates ? itinerary.startDate : undefined,
                        checkOut: useDates ? itinerary.endDate : undefined,
                        guests: itinerary.travellersCount || 2,
                        rooms: 1,
                        budgetTier: 'all',
                        lat: dayCenter?.lat,
                        lng: dayCenter?.lng
                      }),
                      searchFood({
                        destination: itinerary.destination,
                        lat: dayCenter?.lat,
                        lng: dayCenter?.lng,
                        radiusKm: 6
                      })
                    ]);
                    setPlanHotels(hotelRes.hotels || []);
                    setPlanFoods(foodRes.places || []);
                    setHotelsLoadedFor(`${itinerary.destination}:${activeDayNumber}`);
                  } catch {
                    setPlanHotels([]);
                    setPlanFoods([]);
                  } finally {
                    setIsLoadingHotels(false);
                  }
                }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Refresh Stay & Food</span>
              </Button>
              <Link to={`/stay-food?destination=${encodeURIComponent(itinerary.destination)}&tripId=${encodeURIComponent(itinerary.id)}`}>
                <Button variant="primary" size="md" className="rounded-2xl">
                  <Hotel className="w-4 h-4" />
                  <span>Full Stay & Food Explorer</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Saved Shortlist inside Trip */}
          {((itinerary.savedHotels?.length || 0) > 0 || (itinerary.savedRestaurants?.length || 0) > 0) && (
            <div className="p-5 rounded-3xl bg-primary/5 border border-primary/25 space-y-3">
              <h4 className="text-sm font-bold uppercase tracking-wider text-primary">
                Your Trip Shortlist ({(itinerary.savedHotels?.length || 0)} stays • {(itinerary.savedRestaurants?.length || 0)} food spots)
              </h4>
              <div className="flex flex-wrap gap-2">
                {(itinerary.savedHotels || []).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setDetailHotelModal(h)}
                    className="px-3 py-1.5 rounded-xl bg-surface border border-border text-xs font-bold text-text hover:border-primary flex items-center gap-1.5"
                  >
                    <BedDouble className="w-3.5 h-3.5 text-[#46A9E8]" />
                    <span>{h.name}</span>
                  </button>
                ))}
                {(itinerary.savedRestaurants || []).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDetailFoodModal(f)}
                    className="px-3 py-1.5 rounded-xl bg-surface border border-border text-xs font-bold text-text hover:border-[#FF914D] flex items-center gap-1.5"
                  >
                    <UtensilsCrossed className="w-3.5 h-3.5 text-[#FF914D]" />
                    <span>{f.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLoadingHotels ? (
            <div className="py-12 text-center space-y-3 bg-surface rounded-3xl border border-border">
              <Loader2 className="w-7 h-7 text-primary animate-spin mx-auto" />
              <p className="text-sm text-text-secondary font-medium">
                Discovering verified accommodations & nearby food for {itinerary.destination}...
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Accommodations Grid */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-bold font-display text-text flex items-center gap-2">
                    <BedDouble className="w-5 h-5 text-[#46A9E8]" />
                    <span>Stays in {itinerary.destination}</span>
                  </h4>
                  <Link
                    to={`/stay-food?mode=hotels&destination=${encodeURIComponent(itinerary.destination)}&tripId=${encodeURIComponent(itinerary.id)}`}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Filter & Compare All Stays →
                  </Link>
                </div>

                {planHotels.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {planHotels.slice(0, 6).map((hotel, idx) => {
                      const nightly = hotel.estimatedNightlyRate?.amount || hotel.estimatedPricePerNight;
                      const sym = hotel.estimatedNightlyRate?.symbol || '₹';
                      const isSaved = Boolean(itinerary.savedHotels?.some((h) => h.id === hotel.id));
                      return (
                        <Card key={hotel.id || idx} variant="surface" padding="none" className="border-border overflow-hidden flex flex-col justify-between">
                          <div>
                            {hotel.image && (
                              <div className="h-36 w-full bg-surface-2 overflow-hidden">
                                <img src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" loading="lazy" />
                              </div>
                            )}
                            <div className="p-5 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <Badge variant="primary" size="sm" className="capitalize">
                                  {hotel.propertyType || hotel.category || 'Stay'}
                                </Badge>
                                {nightly && (
                                  <span className="text-sm font-bold font-mono text-primary">
                                    ~{sym}{nightly.toLocaleString()}/nt
                                  </span>
                                )}
                              </div>
                              <h4 className="text-base font-bold font-display text-text leading-snug">
                                {hotel.name}
                              </h4>
                              <p className="text-xs text-text-secondary flex items-start gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                                <span className="line-clamp-2">{hotel.address || itinerary.destination}</span>
                              </p>
                            </div>
                          </div>

                          <div className="p-5 pt-0 space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => setDetailHotelModal(hotel)}
                              >
                                View Property
                              </Button>
                              <Button
                                type="button"
                                variant={isSaved ? 'secondary' : 'outline'}
                                size="sm"
                                onClick={() =>
                                  isSaved
                                    ? removeHotelFromTrip(hotel.id, itinerary.id)
                                    : saveHotelToTrip(hotel, itinerary.id)
                                }
                              >
                                {isSaved ? 'Saved ✓' : 'Save Stay'}
                              </Button>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <Card variant="surface" padding="lg" className="text-center py-8 border-border">
                    <p className="text-sm text-text-secondary">
                      Click <strong>Refresh Stay & Food</strong> or open the Full Explorer to browse stays for {itinerary.destination}.
                    </p>
                  </Card>
                )}
              </div>

              {/* Nearby Food & Local Flavors for Active Day */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-bold font-display text-text flex items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-[#FF914D]" />
                    <span>Restaurants & Local Food near Day {activeDayNumber}</span>
                  </h4>
                  <Link
                    to={`/stay-food?mode=food&destination=${encodeURIComponent(itinerary.destination)}&tripId=${encodeURIComponent(itinerary.id)}`}
                    className="text-xs font-bold text-[#FF914D] hover:underline"
                  >
                    Filter Veg / Pure Veg / Cafes →
                  </Link>
                </div>

                {planFoods.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {planFoods.slice(0, 6).map((food) => {
                      const isSaved = Boolean(itinerary.savedRestaurants?.some((f) => f.id === food.id));
                      return (
                        <Card key={food.id} variant="surface" padding="lg" className="border-border flex flex-col justify-between space-y-3">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="primary" size="sm" className="capitalize">
                                {food.category.replace('_', ' ')}
                              </Badge>
                              {food.dietary.pureVegVerified && (
                                <Badge variant="success" size="sm">Pure Veg</Badge>
                              )}
                            </div>
                            <h5 className="text-base font-bold font-display text-text">{food.name}</h5>
                            <p className="text-xs text-text-secondary line-clamp-2">{food.address}</p>
                            <p className="text-[11px] font-semibold text-primary">
                              {food.cuisines.slice(0, 2).join(', ')} • {food.dietary.label}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setDetailFoodModal(food)}
                            >
                              Details
                            </Button>
                            <Button
                              type="button"
                              variant={isSaved ? 'primary' : 'outline'}
                              size="sm"
                              onClick={() =>
                                isSaved
                                  ? removeFoodFromTrip(food.id, itinerary.id)
                                  : saveFoodToTrip(food, itinerary.id)
                              }
                            >
                              {isSaved ? 'Saved ✓' : 'Save Food'}
                            </Button>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <Card variant="surface" padding="lg" className="text-center py-8 border-border">
                    <p className="text-sm text-text-secondary">
                      Open the Full Stay & Food Explorer to filter local restaurants and street food around {itinerary.destination}.
                    </p>
                  </Card>
                )}
              </div>
            </div>
          )}

          {/* Day-wise Recommended Stay Areas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {itinerary.days.map(day => (
              <div key={day.dayNumber} className="p-4 rounded-2xl bg-surface-2 border border-border flex items-start gap-3">
                <BedDouble className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-primary block">
                    Day {day.dayNumber} • {day.destinationCity || itinerary.destination}
                  </span>
                  <p className="text-sm text-text font-medium mt-0.5 leading-relaxed">
                    {day.hotelAreaSuggestion || `Central stay hub in ${day.destinationCity || itinerary.destination}`}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {detailHotelModal && (
            <EntityDetailDrawer
              kind="hotel"
              hotel={detailHotelModal}
              destination={itinerary.destination}
              guests={itinerary.travellersCount || 2}
              rooms={1}
              isFavorited={isFavoriteHotel(detailHotelModal.id)}
              isSavedToTrip={Boolean(itinerary.savedHotels?.some((h) => h.id === detailHotelModal.id))}
              activeTripTitle={itinerary.title}
              onToggleFavorite={() => toggleFavoriteHotel(detailHotelModal)}
              onToggleSaveToTrip={() => {
                const saved = itinerary.savedHotels?.some((h) => h.id === detailHotelModal.id);
                if (saved) removeHotelFromTrip(detailHotelModal.id, itinerary.id);
                else saveHotelToTrip(detailHotelModal, itinerary.id);
              }}
              onClose={() => setDetailHotelModal(null)}
            />
          )}

          {detailFoodModal && (
            <EntityDetailDrawer
              kind="food"
              food={detailFoodModal}
              destination={itinerary.destination}
              isFavorited={isFavoriteFood(detailFoodModal.id)}
              isSavedToTrip={Boolean(itinerary.savedRestaurants?.some((f) => f.id === detailFoodModal.id))}
              activeTripTitle={itinerary.title}
              onToggleFavorite={() => toggleFavoriteFood(detailFoodModal)}
              onToggleSaveToTrip={() => {
                const saved = itinerary.savedRestaurants?.some((f) => f.id === detailFoodModal.id);
                if (saved) removeFoodFromTrip(detailFoodModal.id, itinerary.id);
                else saveFoodToTrip(detailFoodModal, itinerary.id);
              }}
              onClose={() => setDetailFoodModal(null)}
            />
          )}
        </div>
      )}

      {/* ================= TAB 3: CUSTOMIZE & AI STUDIO ================= */}
      {activeWorkspaceTab === 'customize' && (
        <div className="space-y-6">
          {/* Direct Plan Customizer */}
          <div className="bg-surface rounded-3xl p-6 sm:p-7 border border-border shadow-elevation-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold font-display text-text">Direct Plan Customizer</h3>
                  <p className="text-sm text-text-secondary">
                    Adjust days, shift focus, or add verified nearby spots — updates apply directly to your plan.
                  </p>
                </div>
              </div>

              {/* Day Count Adjuster */}
              <div className="flex items-center gap-2 bg-surface-2 p-1.5 rounded-2xl border border-border self-start md:self-auto">
                <button
                  type="button"
                  disabled={isModifying || itinerary.days.length <= 1}
                  onClick={() => handleAiAction('remove_day')}
                  className="px-3.5 py-2 rounded-xl bg-surface hover:bg-border text-text font-bold text-sm flex items-center gap-1 disabled:opacity-40 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                  <span>1 Day</span>
                </button>
                <span className="px-3 text-base font-bold text-primary">
                  {itinerary.totalDays} {itinerary.totalDays === 1 ? 'Day' : 'Days'}
                </span>
                <button
                  type="button"
                  disabled={isModifying || itinerary.days.length >= 10}
                  onClick={() => handleAiAction('add_day')}
                  className="px-3.5 py-2 rounded-xl bg-primary text-primary-on hover:bg-primary-hover font-bold text-sm flex items-center gap-1 disabled:opacity-40 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>1 Day (Nearby)</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {[
                { action: 'add_nearby_best' as const, label: `+ Add Best Nearby Spot (Day ${activeDayNumber})` },
                { action: 'focus_spiritual' as const, label: 'Focus: Spiritual' },
                { action: 'focus_nature' as const, label: 'Focus: Nature' },
                { action: 'make_relaxed' as const, label: 'Make Relaxed' },
                { action: 'make_balanced' as const, label: 'Make Balanced' },
                { action: 'make_cheaper' as const, label: 'Save ~20% Budget' }
              ].map(item => (
                <button
                  key={item.action}
                  type="button"
                  disabled={isModifying}
                  onClick={() => handleAiAction(item.action, activeDayNumber)}
                  className="px-4 py-2.5 rounded-full text-sm font-semibold bg-surface-2 hover:bg-primary hover:text-primary-on text-text border border-border transition-colors disabled:opacity-50"
                >
                  {isModifying ? 'Updating...' : item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Natural-Language AI Studio — "Your Journey, Your Rules." */}
          <div className="bg-surface rounded-3xl p-6 sm:p-8 border border-border border-t-4 border-t-[#15966A] shadow-2 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
              <div className="flex items-center space-x-3">
                <div className="p-3 rounded-2xl bg-gradient-to-br from-[#15966A] to-[#20B8A5] text-white shadow-1">
                  <Wand2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-2xl text-text font-display">Your Journey, Your Rules.</h3>
                  <p className="text-sm sm:text-base text-text-secondary">
                    Tell your AI travel companion what you want to change. Your itinerary adapts to your preferences.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1.5 self-start sm:self-auto text-xs font-bold px-3.5 py-1.5 rounded-full bg-surface-2 text-text border border-border">
                <Languages className="w-4 h-4 text-[#46A9E8]" />
                <span>English • हिंदी • मराठी</span>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleNaturalLanguageCustomize();
              }}
              className="space-y-4"
            >
              <div className="relative">
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Add a sunrise viewpoint on Day 2, make Day 1 relaxed, मला कमी चालायचे आहे"
                  disabled={isAgentLoading}
                  className="w-full pl-4 pr-28 py-4 rounded-2xl border border-border bg-surface text-text text-base font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {isAgentLoading ? (
                  <button
                    type="button"
                    onClick={stopAgentStreaming}
                    className="absolute right-2 top-2 bottom-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!customPrompt.trim()}
                    className="absolute right-2 top-2 bottom-2 px-5 rounded-xl bg-primary hover:bg-primary-hover text-primary-on font-bold text-sm flex items-center space-x-1.5 disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                    <span>Apply</span>
                  </button>
                )}
              </div>

              {agentLiveStatus && (
                <div className="flex items-center space-x-2 text-xs text-primary bg-primary/10 px-3.5 py-2 rounded-xl border border-primary/20 animate-pulse w-fit">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="font-medium">{agentLiveStatus}</span>
                </div>
              )}

              <div className="space-y-2">
                <span className="text-xs uppercase font-bold text-text-muted tracking-wider block">Quick Prompts:</span>
                <div className="flex flex-wrap gap-2">
                  {(dynamicChips.length > 0
                    ? dynamicChips
                    : ['Make Day 1 more relaxed', 'Reduce walking', 'Add a sunrise viewpoint on Day 2', 'Switch to local vegetarian spots', 'मला कमी चालायचे आहे']
                  ).map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleNaturalLanguageCustomize(chip)}
                      disabled={isAgentLoading}
                      className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-surface-2 hover:bg-primary hover:text-primary-on text-text border border-border transition-colors disabled:opacity-50"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>
            </form>

            {activeDraft && (
              <div className="p-5 rounded-2xl bg-surface-2 border border-primary/40 space-y-3 text-sm shadow-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center space-x-1.5 font-bold text-primary">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>Proposed Trip Customization</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary uppercase">Draft</span>
                </div>
                <p className="text-text font-medium leading-relaxed">{activeDraft.changeSummary}</p>
                {activeDraft.diff && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted bg-surface p-3 rounded-xl border border-border">
                    {activeDraft.diff.dayNumber && <span>Day {activeDraft.diff.dayNumber}</span>}
                    {activeDraft.diff.timeDeltaMinutes !== undefined && (
                      <span>{activeDraft.diff.timeDeltaMinutes > 0 ? `+${activeDraft.diff.timeDeltaMinutes}` : activeDraft.diff.timeDeltaMinutes}m shift</span>
                    )}
                    {activeDraft.diff.kmDelta !== undefined && <span>+{activeDraft.diff.kmDelta} km</span>}
                    {activeDraft.diff.costDelta !== undefined && (
                      <span>{activeDraft.diff.costDelta >= 0 ? `+₹${activeDraft.diff.costDelta}` : `-₹${Math.abs(activeDraft.diff.costDelta)}`}</span>
                    )}
                  </div>
                )}
                <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => discardAgentDraft(activeDraft.draftId)}>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Discard</span>
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => tryAnotherAgentDraft(activeDraft.draftId)} className="text-primary hover:bg-primary/10">
                      <span>Try another</span>
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => finalizeAgentDraft(activeDraft.draftId)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Finalize Changes</span>
                  </Button>
                </div>
              </div>
            )}

            {!activeDraft && agentMessages.length > 1 && (() => {
              const latestAsst = [...agentMessages].reverse().find(m => m.sender === 'assistant' && m.id !== 'welcome');
              if (!latestAsst || !latestAsst.text) return null;
              return (
                <div className="p-4 rounded-2xl bg-surface-2 border border-border text-sm text-text space-y-1">
                  <span className="font-bold text-primary flex items-center space-x-1.5">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>Yatrio AI Explanation:</span>
                  </span>
                  <p className="whitespace-pre-line text-text-secondary leading-relaxed">{latestAsst.text}</p>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ================= TAB 3: WEATHER, BUDGET & PACKING ================= */}
      {activeWorkspaceTab === 'essentials' && (
        <div className="space-y-6">
          {/* Verified Plan Quality Summary */}
          {itinerary.planQuality && (
            <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-border shadow-elevation-xs grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl bg-surface-2 border border-border/80 text-center space-y-1">
                <span className="text-xs uppercase font-bold text-text-muted block tracking-wider">Must-See Coverage</span>
                <strong className="text-lg font-bold text-primary block">{itinerary.planQuality.mustSeeCoverage}%</strong>
                <span className="text-xs text-text-muted block">Top Spots Included</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-border/80 text-center space-y-1">
                <span className="text-xs uppercase font-bold text-text-muted block tracking-wider">Backtracking</span>
                <strong className="text-lg font-bold text-emerald-600 dark:text-emerald-400 block">
                  {(itinerary.days || []).reduce((sum, d) => sum + (d.activities || []).length, 0) < 2
                    ? 'N/A'
                    : (itinerary.planQuality.backtrackingKm === 0 ? '0 km (Zero)' : `${itinerary.planQuality.backtrackingKm} km`)}
                </strong>
                <span className="text-xs text-text-muted block">Route Efficiency</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-border/80 text-center space-y-1">
                <span className="text-xs uppercase font-bold text-text-muted block tracking-wider">Transit Time</span>
                <strong className="text-lg font-bold text-text block">
                  {itinerary.planQuality.totalTravelKm} km • ~{itinerary.planQuality.totalTravelMinutes}m
                </strong>
                <span className="text-xs text-text-muted block">Journey Distance</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-border/80 text-center space-y-1">
                <span className="text-xs uppercase font-bold text-text-muted block tracking-wider">Budget Fit</span>
                <strong className="text-lg font-bold text-accent block">{itinerary.planQuality.budgetFit}</strong>
                <span className="text-xs text-text-muted block">Category Fit</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-border/80 text-center space-y-1 col-span-2 sm:col-span-1">
                <span className="text-xs uppercase font-bold text-text-muted block tracking-wider">Confidence</span>
                <strong className="text-lg font-bold text-primary block">{itinerary.planQuality.confidenceScore}%</strong>
                <span className="text-xs text-text-muted block">Geo-Verified</span>
              </div>
            </div>
          )}

          {/* Trip Research & Quality Report */}
          {activeResearchReport && (() => {
            const rr = activeResearchReport;
            return (
              <Card variant="surface" padding="lg" className="border-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <h4 className="text-lg font-bold font-display text-text">Trip Research & Quality Report</h4>
                    <p className="text-xs sm:text-sm text-text-secondary">
                      Regional radius: ~{rr.effectiveRadiusKm} km • Areas: {rr.citiesCovered.join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant={rr.sourceHealth.placesService === 'ok' ? 'primary' : 'accent'}>
                      Places: {rr.sourceHealth.placesService}
                    </Badge>
                    <Badge variant={rr.sourceHealth.regionalExcursions === 'ok' ? 'primary' : 'accent'}>
                      Regional: {rr.sourceHealth.regionalExcursions}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-center">
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Proposed</span>
                    <strong className="text-base font-bold text-text">{rr.proposedCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Unique</span>
                    <strong className="text-base font-bold text-text">{rr.uniqueCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Verified</span>
                    <strong className="text-base font-bold text-primary">{rr.verifiedCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Partial</span>
                    <strong className="text-base font-bold text-amber-600">{rr.partiallyVerifiedCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Rejected</span>
                    <strong className="text-base font-bold text-danger">{rr.rejectedCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Scheduled</span>
                    <strong className="text-base font-bold text-primary">{rr.scheduledCount}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-[11px] uppercase font-bold text-text-muted block">Unscheduled</span>
                    <strong className="text-base font-bold text-text-secondary">{rr.acceptedUnscheduledCount}</strong>
                  </div>
                </div>

                {rr.userSelectionStats && rr.userSelectionStats.userSelectedCount > 0 && (
                  <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-text-secondary flex flex-wrap items-center gap-3">
                    <span>
                      <strong className="text-primary">Selected Spots Summary:</strong> {rr.userSelectionStats.userSelectedCount} Selected • {rr.userSelectionStats.validatedSelectedCount} Validated • {rr.userSelectionStats.scheduledSelectedCount} Scheduled in Main Itinerary
                      {rr.userSelectionStats.unscheduledSelectedNames.length > 0 && (
                        <> • {rr.userSelectionStats.unscheduledSelectedNames.length} Saved in Explore More Places</>
                      )}
                    </span>
                  </div>
                )}

                {(rr.unknownOpeningHoursCount > 0 || rr.unknownEntryFeesCount > 0) && (
                  <p className="text-xs text-text-muted">
                    Transparency note: {rr.unknownOpeningHoursCount} spots have unconfirmed opening hours ({rr.openingHoursCoveragePercent ?? 0}% verified coverage) and {rr.unknownEntryFeesCount} have unconfirmed entry fees — verify locally before departure.
                  </p>
                )}

                {rr.relevanceScoreDistribution && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary pt-1">
                    <span>Relevance Tiers: <strong className="text-primary">{rr.relevanceScoreDistribution.high} High (75+)</strong> • <strong className="text-text">{rr.relevanceScoreDistribution.moderate} Moderate</strong> • <strong className="text-danger">{rr.relevanceScoreDistribution.low} Filtered Out</strong></span>
                    {rr.geographicCoverage && <span>• Coverage: <strong className="text-text">{rr.geographicCoverage}</strong></span>}
                  </div>
                )}

                {rr.rejectedDetails && rr.rejectedDetails.length > 0 && (
                  <details className="text-xs bg-surface-2 rounded-xl p-3 border border-border">
                    <summary className="cursor-pointer font-semibold text-text-secondary">
                      View {rr.rejectedDetails.length} excluded non-tourist or out-of-scope candidates
                    </summary>
                    <ul className="mt-2 space-y-1 text-text-muted max-h-40 overflow-y-auto">
                      {rr.rejectedDetails.map((rej, idx) => (
                        <li key={idx}>
                          <strong className="text-text">{rej.name}:</strong> {rej.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Card>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-6">
              {/* Plan With Friends Card (Group Split & Instant Invite) */}
              <Card variant="surface" padding="lg" className="border-border space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-lg text-text font-display">Plan With Friends</h4>
                      <p className="text-xs sm:text-sm text-text-secondary">
                        Share this itinerary & per-person budget split with your group
                      </p>
                    </div>
                  </div>
                  <Badge variant="accent">{itinerary.travellersCount} Travellers</Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-2 border border-border text-sm">
                  <div>
                    <span className="text-xs text-text-muted block">Total Group Estimate</span>
                    <strong className="text-lg font-bold font-mono text-text">
                      {currencySym}{itinerary.estimatedTotalBudget.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-text-muted block">Split Per Friend</span>
                    <strong className="text-lg font-bold font-mono text-primary">
                      {currencySym}{perPersonSplit.toLocaleString('en-IN')} / person
                    </strong>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="w-full rounded-2xl"
                  onClick={handlePlanWithFriends}
                >
                  <Share2 className="w-4 h-4" />
                  <span>{friendInviteCopied ? 'Group Invite & Cost Split Copied!' : 'Copy Invite & Cost Split for Friends'}</span>
                </Button>
              </Card>

              <WeatherWidget
                lat={itinerary.destinationDetails?.coordinates?.lat || activeDay.activities[0]?.coordinates?.lat || 25.3176}
                lng={itinerary.destinationDetails?.coordinates?.lng || activeDay.activities[0]?.coordinates?.lng || 82.9739}
                destinationName={itinerary.destination}
              />

              {/* Interactive Checkable Packing Checklist */}
              {itinerary.packingList && itinerary.packingList.length > 0 && (
                <Card variant="surface" padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-lg text-text flex items-center gap-2 font-display">
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                      <span>Packing Checklist</span>
                    </h4>
                    <span className="text-xs font-bold text-text-muted">
                      {Object.values(checkedPackingItems).filter(Boolean).length} / {itinerary.packingList.length} packed
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {itinerary.packingList.map((item, i) => {
                      const checked = Boolean(checkedPackingItems[i]);
                      return (
                        <li key={i}>
                          <button
                            type="button"
                            onClick={() => setCheckedPackingItems(prev => ({ ...prev, [i]: !prev[i] }))}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-sm flex items-center gap-3 transition-colors ${
                              checked
                                ? 'bg-success/10 border-success/30 text-text-muted line-through'
                                : 'bg-surface-2 border-border text-text hover:border-primary/40'
                            }`}
                          >
                            <span className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                              checked ? 'bg-success border-success text-white' : 'border-border bg-surface'
                            }`}>
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <span>{item}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Cost & Group Splits</span>
                <Link
                  to={`/budget?tripId=${encodeURIComponent(itinerary.id)}`}
                  className="text-xs sm:text-sm font-bold text-primary hover:underline"
                >
                  Open Personal & Group Budget Manager →
                </Link>
              </div>
              <CostBreakdownCard
                itinerary={itinerary}
                onMakeCheaper={() => handleAiAction('make_cheaper')}
                isModifying={isModifying}
              />
            </div>
          </div>
        </div>
      )}

      {/* Printable PDF Modal */}
      {showPrintModal && (
        <PrintItineraryModal
          itinerary={itinerary}
          onClose={() => setShowPrintModal(false)}
        />
      )}

      {/* Rich Place Detail Panel */}
      <PlaceDetailPanel
        place={detailPlace}
        destination={itinerary.destination}
        totalDays={itinerary.days.length}
        isAddedToTrip={Boolean(
          detailPlace &&
          itinerary.days.some((d) =>
            d.activities.some((a) => a.title.toLowerCase().trim() === detailPlace.name.toLowerCase().trim())
          )
        )}
        onClose={() => setDetailPlace(null)}
        onFocusOnMap={(_coords, id) => {
          setSelectedMapMarkerId(id);
          mapPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }}
        onAddToTrip={(p, targetDayNum = activeDayNumber) => {
          const updated = JSON.parse(JSON.stringify(itinerary)) as Itinerary;
          const targetDay = updated.days.find(d => d.dayNumber === targetDayNum);
          if (targetDay) {
            const newAct: Activity = {
              id: `act-add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: p.name,
              description: p.description || '',
              whyVisit: p.whyVisit,
              category: (p.category as any) || 'sightseeing',
              timeSlot: 'afternoon',
              duration: p.visitDuration || '90 mins',
              locationName: p.city || itinerary.destination,
              address: p.address,
              wikipediaUrl: p.wikipediaUrl,
              wikidataId: p.wikidataId,
              officialWebsite: p.officialWebsite,
              coordinates: { lat: p.lat, lng: p.lng },
              estimatedCost: p.entryFeeINR || 0,
              image: p.image,
              imageAttribution: p.imageAttribution,
              status: 'pending'
            };
            targetDay.activities.push(newAct);
            const recalculated = recomputeDayScheduleAndBudget(updated, [targetDayNum]);
            setUserAddedTitles(prev =>
              prev.includes(p.name.toLowerCase().trim()) ? prev : [...prev, p.name.toLowerCase().trim()]
            );
            setCurrentItinerary(recalculated);
            saveItinerary(recalculated);
            setStatusNotification(`Added "${p.name}" to Day ${targetDayNum} & recalculated route, timings & budget.`);
            setTimeout(() => setStatusNotification(''), 3500);
          }
        }}
        onSelectNearby={(near) => {
          setDetailPlace({
            id: near.id,
            name: near.name,
            category: near.category,
            lat: near.coordinates.lat,
            lng: near.coordinates.lng,
            city: itinerary.destination,
            distanceKm: near.distanceKm,
          });
        }}
      />

      {/* Share & Plan with Friends Modal */}
      {shareModalOpen && sharedTripRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface text-text border border-border rounded-3xl shadow-3 max-w-lg w-full p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setShareModalOpen(false)}
              aria-label="Close share dialog"
              className="absolute top-4 right-4 p-1.5 rounded-xl text-text-muted hover:text-text hover:bg-surface-2"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="space-y-1">
              <h3 className="text-xl font-bold font-display text-text">Share Trip & Plan with Friends</h3>
              <p className="text-xs text-text-secondary">
                Share this read/edit link or invite friends with viewer or editor permissions.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-surface-2 border border-border flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-mono text-text-secondary">
                {`${window.location.origin}/shared/${sharedTripRecord.shareId}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/shared/${sharedTripRecord.shareId}`);
                  setFriendInviteCopied(true);
                  setTimeout(() => setFriendInviteCopied(false), 2000);
                }}
                className="px-3 py-1.5 rounded-xl bg-primary text-primary-on font-bold shrink-0"
              >
                {friendInviteCopied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!inviteFriendName.trim()) return;
                setShareBusy(true);
                try {
                  const updated = await inviteMemberToSharedTrip({
                    shareId: sharedTripRecord.shareId,
                    memberName: inviteFriendName,
                    memberEmail: inviteFriendEmail,
                    role: inviteFriendRole,
                  });
                  if (updated) setSharedTripRecord(updated);
                  setInviteFriendName('');
                  setInviteFriendEmail('');
                } finally {
                  setShareBusy(false);
                }
              }}
              className="space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Friend name"
                  value={inviteFriendName}
                  onChange={(e) => setInviteFriendName(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-surface-2 border border-border text-text"
                  required
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={inviteFriendEmail}
                  onChange={(e) => setInviteFriendEmail(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-surface-2 border border-border text-text"
                />
                <select
                  value={inviteFriendRole}
                  onChange={(e) => setInviteFriendRole(e.target.value as 'viewer' | 'editor')}
                  className="px-3 py-2 rounded-xl bg-surface-2 border border-border text-text font-semibold"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={shareBusy}>
                Add Friend to Trip
              </Button>
            </form>

            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-text-muted uppercase tracking-wider text-[10px]">
                Shared Members ({sharedTripRecord.members.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {sharedTripRecord.members.map((m, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-2 border border-border">
                    <span className="font-semibold text-text">
                      {m.name} {m.email ? `(${m.email})` : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold capitalize text-[10px]">
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
              <button
                type="button"
                onClick={async () => {
                  await revokeSharedTrip(sharedTripRecord.shareId);
                  setShareModalOpen(false);
                  setStatusNotification('Shared access revoked.');
                  setTimeout(() => setStatusNotification(''), 3000);
                }}
                className="text-danger font-semibold hover:underline"
              >
                Revoke Shared Link
              </button>
              <Button type="button" variant="outline" size="sm" onClick={() => setShareModalOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      <AuthPromptModal
        open={authPromptState.open}
        onClose={() => setAuthPromptState(prev => ({ ...prev, open: false }))}
        title={authPromptState.title}
        message={authPromptState.message}
        actionType={authPromptState.actionType}
        returnTo={window.location.pathname}
      />

      {/* Sticky Mobile Bottom Action Bar (Safe-area aware, does not disturb desktop) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-md border-t border-border px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-elevation-lg no-print">
        <div className="grid grid-cols-4 gap-2 max-w-md mx-auto">
          <button
            type="button"
            onClick={handleSave}
            className={`min-h-[44px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors border ${
              itinerary.isSaved
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-2 text-text border-border hover:border-primary/40'
            }`}
          >
            {itinerary.isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            <span>{itinerary.isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="min-h-[44px] px-2 py-1.5 rounded-xl bg-surface-2 text-text border border-border hover:border-primary/40 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors"
          >
            <Share2 className="w-4 h-4 text-primary" />
            <span>{shareSuccess ? 'Copied!' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMapExpanded(false);
              setActiveWorkspaceTab('customize');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`min-h-[44px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
              activeWorkspaceTab === 'customize'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-2 text-text border-border hover:border-primary/40'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveWorkspaceTab('schedule');
              setMobileMapExpanded(true);
            }}
            className="min-h-[44px] px-2 py-1.5 rounded-xl bg-[#46A9E8]/15 text-[#0369A1] dark:text-[#60BAF5] border border-[#46A9E8]/35 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors"
          >
            <MapPin className="w-4 h-4" />
            <span>View Map</span>
          </button>
        </div>
      </div>
    </div>
  );
};
