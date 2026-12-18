import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { 
  Calendar, 
  MapPin, 
  Heart, 
  BookOpen, 
  Users, 
  Sparkles, 
  Trash2, 
  Printer, 
  ArrowUpRight, 
  PlusCircle,
  Share2,
  CheckCircle2,
  ThumbsUp,
  Search,
  Loader2,
  X,
  Plus,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { useTrips } from '../context/TripContext.js';
import { INITIAL_DESTINATIONS } from '../data/mockData.js';
import { DestinationCard } from '../components/destination/DestinationCard.js';
import { AuthPromptModal } from '../components/common/AuthPromptModal.js';
import {
  loadSuggestionsVoteState,
  toggleSuggestionVote,
  saveGroupTripToFirestore,
  loadGroupTripsFromFirestore,
  PersistedGroupTripLocation,
} from '../lib/firebaseServices.js';
import { discoverSearchAttractionsApi } from '../lib/api.js';
import { clearPendingAuthAction, getPendingAuthAction } from '../lib/authRedirect.js';
import { 
  Button, 
  IconButton, 
  Card, 
  Chip, 
  Badge, 
  Input, 
  Select 
} from '../components/ui/index.js';

interface GroupTrip {
  id: string;
  title: string;
  destination: string;
  dates: string;
  inviteCode: string;
  locations?: PersistedGroupTripLocation[];
  activitiesToVote: Array<{ id: string; name: string; votes: number }>;
}

export const DashboardPage: React.FC = () => {
  const { user, isFirebaseAuthenticated } = useAuth();
  const {
    savedItineraries,
    deleteItinerary,
    favorites,
    favoriteHotels,
    favoriteFoods,
    toggleFavoriteHotel,
    toggleFavoriteFood,
    experiences
  } = useTrips();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'trips' | 'favorites' | 'stories' | 'group'>(
    tabParam === 'group' || tabParam === 'favorites' || tabParam === 'stories' ? tabParam : 'trips'
  );

  useEffect(() => {
    if (tabParam === 'group' || tabParam === 'favorites' || tabParam === 'stories' || tabParam === 'trips') {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  // Group trips state backed by real persisted vote counts
  const [groupTrips, setGroupTrips] = useState<GroupTrip[]>(() => {
    try {
      const saved = localStorage.getItem('yatrio_group_trips_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'grp-1',
        title: 'College Friends Goa Getaway',
        destination: 'Goa',
        dates: 'Nov 12 - Nov 16, 2026',
        inviteCode: 'YATRIO-GOA-782',
        activitiesToVote: [
          { id: 'v1', name: 'Scuba Diving at Grande Island', votes: 0 },
          { id: 'v2', name: 'Sunset Kayaking in Cola Lagoon', votes: 0 },
          { id: 'v3', name: 'Old Goa Baroque Church Walk', votes: 0 }
        ]
      }
    ];
  });

  const [votedActivityIds, setVotedActivityIds] = useState<Set<string>>(new Set());
  const [voteNotice, setVoteNotice] = useState<string>('');
  const [votingId, setVotingId] = useState<string | null>(null);
  const [showVoteAuthPrompt, setShowVoteAuthPrompt] = useState<boolean>(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupDest, setNewGroupDest] = useState('Goa');
  const [groupScopeCityOnly, setGroupScopeCityOnly] = useState<boolean>(true);
  const [groupLocQuery, setGroupLocQuery] = useState('');
  const [groupLocResults, setGroupLocResults] = useState<PersistedGroupTripLocation[]>([]);
  const [isGroupLocLoading, setIsGroupLocLoading] = useState(false);
  const [groupLocError, setGroupLocError] = useState('');
  const [groupLocQueried, setGroupLocQueried] = useState('');
  const [selectedGroupLocations, setSelectedGroupLocations] = useState<PersistedGroupTripLocation[]>([]);
  const [groupLocDuplicateNotice, setGroupLocDuplicateNotice] = useState('');
  const groupLocAbortRef = React.useRef<AbortController | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Automatic debounced search (350ms) for Create New Group Trip location selector
  useEffect(() => {
    const qTrim = groupLocQuery.trim();
    if (groupLocAbortRef.current) {
      groupLocAbortRef.current.abort();
      groupLocAbortRef.current = null;
    }

    if (qTrim.length < 2) {
      setGroupLocResults([]);
      setGroupLocError('');
      setGroupLocQueried('');
      setIsGroupLocLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      groupLocAbortRef.current = controller;
      setIsGroupLocLoading(true);
      setGroupLocError('');
      setGroupLocQueried(qTrim);
      try {
        const res = await discoverSearchAttractionsApi({
          query: qTrim,
          city: groupScopeCityOnly ? (newGroupDest.trim() || 'India') : 'India',
          cities: groupScopeCityOnly && newGroupDest.trim() ? [newGroupDest.trim()] : undefined,
          limit: 8,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          const verifiedList: PersistedGroupTripLocation[] = (res.results || [])
            .filter(
              (r) =>
                r.name &&
                r.coordinates &&
                Number.isFinite(r.coordinates.lat) &&
                Number.isFinite(r.coordinates.lng) &&
                (r.coordinates.lat !== 0 || r.coordinates.lng !== 0)
            )
            .map((r) => ({
              id: r.id,
              name: r.name,
              city: r.city || newGroupDest,
              area: r.area,
              description: r.description,
              coordinates: r.coordinates,
              image: r.image,
              source: (r.sources || [r.source || 'live']).join(', '),
              verificationStatus: r.verificationStatus === 'verified' ? 'verified' : 'partially_verified',
            }));
          setGroupLocResults(verifiedList);
          if (res.hasProviderFailures && res.failedProviders?.length) {
            setGroupLocError(`Some providers failed (${res.failedProviders.join(', ')}); results may be incomplete.`);
          }
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setGroupLocResults([]);
          setGroupLocError('Location search service unavailable right now. Please retry.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsGroupLocLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      if (groupLocAbortRef.current) {
        groupLocAbortRef.current.abort();
      }
    };
  }, [groupLocQuery, newGroupDest, groupScopeCityOnly]);

  // Load persisted group trips from Firestore for signed-in members
  useEffect(() => {
    if (!user || user.isGuest || !isFirebaseAuthenticated) return;
    let active = true;
    loadGroupTripsFromFirestore(user.uid).then((cloudTrips) => {
      if (!active || cloudTrips.length === 0) return;
      setGroupTrips((prev) => {
        const merged = new Map(prev.map((t) => [t.id, t]));
        for (const ct of cloudTrips) {
          merged.set(ct.id, ct as GroupTrip);
        }
        return Array.from(merged.values());
      });
    });
    return () => { active = false; };
  }, [user?.uid, user?.isGuest, isFirebaseAuthenticated]);

  const handleAddGroupLocation = (loc: PersistedGroupTripLocation) => {
    if (!loc.coordinates || (!loc.coordinates.lat && !loc.coordinates.lng)) return;
    const normNew = loc.name.toLowerCase().trim();
    const isDup = selectedGroupLocations.some((existing) => {
      const sameName = existing.name.toLowerCase().trim() === normNew;
      const dLat = (existing.coordinates.lat - loc.coordinates.lat) * 111;
      const dLng = (existing.coordinates.lng - loc.coordinates.lng) * 111;
      const closeCoords = Math.hypot(dLat, dLng) <= 0.2;
      return sameName || closeCoords;
    });
    if (isDup) {
      setGroupLocDuplicateNotice(`"${loc.name}" is already selected in this group trip.`);
      setTimeout(() => setGroupLocDuplicateNotice(''), 2500);
      return;
    }
    setSelectedGroupLocations((prev) => [...prev, loc]);
    setGroupLocQuery('');
    setGroupLocResults([]);
    setGroupLocQueried('');
  };

  const handleRemoveGroupLocation = (locId: string) => {
    setSelectedGroupLocations((prev) => prev.filter((l) => l.id !== locId));
  };

  useEffect(() => {
    try {
      localStorage.setItem('yatrio_group_trips_v1', JSON.stringify(groupTrips));
    } catch {}
  }, [groupTrips]);

  // Hydrate real vote counts and user vote flags from Firestore / local persistence
  useEffect(() => {
    const allIds = groupTrips.flatMap(gt => gt.activitiesToVote.map(a => a.id));
    if (allIds.length === 0) return;
    let active = true;
    loadSuggestionsVoteState(allIds, user).then(({ counts, userVotedIds }) => {
      if (!active) return;
      setVotedActivityIds(userVotedIds);
      setGroupTrips(prev =>
        prev.map(gt => ({
          ...gt,
          activitiesToVote: gt.activitiesToVote.map(a => ({
            ...a,
            votes: counts[a.id] ?? a.votes,
          })),
        }))
      );
    });
    return () => { active = false; };
  }, [user?.uid, user?.isGuest]);

  // Auto-apply pending vote after guest signs in
  useEffect(() => {
    if (!user || user.isGuest) return;
    const pending = getPendingAuthAction();
    if (pending?.actionType === 'save_vote' && pending.payload?.itemId) {
      clearPendingAuthAction();
      toggleSuggestionVote({
        itemId: pending.payload.itemId,
        contextId: pending.payload.tripId,
        title: pending.payload.name,
        user,
      }).then((res) => {
        setVotedActivityIds(prev => {
          const next = new Set(prev);
          if (res.voted) next.add(pending.payload.itemId);
          else next.delete(pending.payload.itemId);
          return next;
        });
        setGroupTrips(prev =>
          prev.map(gt => ({
            ...gt,
            activitiesToVote: gt.activitiesToVote.map(a =>
              a.id === pending.payload.itemId ? { ...a, votes: res.count } : a
            ),
          }))
        );
        setVoteNotice('Your vote has been permanently saved to your account.');
      });
    }
  }, [user]);

  const favoritedDestinations = INITIAL_DESTINATIONS.filter(d => favorites.includes(d.id));
  const myExperiences = experiences.filter(e => !user || e.userId === user.uid || e.userName.includes('Priya'));

  const handleVote = async (tripId: string, actId: string, actName: string) => {
    if (votingId === actId) return;
    setVotingId(actId);
    try {
      const res = await toggleSuggestionVote({
        itemId: actId,
        contextId: tripId,
        title: actName,
        user,
      });
      setGroupTrips(prev =>
        prev.map(gt =>
          gt.id === tripId
            ? {
                ...gt,
                activitiesToVote: gt.activitiesToVote.map(a =>
                  a.id === actId ? { ...a, votes: res.count } : a
                ),
              }
            : gt
        )
      );
      setVotedActivityIds(prev => {
        const next = new Set(prev);
        if (res.voted) next.add(actId);
        else next.delete(actId);
        return next;
      });
      if (res.isLocalOnly) {
        setVoteNotice('Local vote only — not permanently saved. Sign in to save your +1 vote across devices.');
      } else {
        setVoteNotice(res.voted ? `Saved +1 vote for "${actName}".` : `Removed your vote for "${actName}".`);
      }
    } catch {
      setVoteNotice('Could not update vote right now. Please try again.');
    } finally {
      setVotingId(null);
    }
  };

  const createGroupTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupTitle.trim()) return;
    const slug = `grp-${Date.now()}`;
    const savedLocs = [...selectedGroupLocations];
    const newTrip: GroupTrip = {
      id: slug,
      title: newGroupTitle.trim(),
      destination: newGroupDest.trim() || savedLocs[0]?.city || 'India',
      dates: 'Upcoming',
      inviteCode: `YATRIO-${Math.floor(1000 + Math.random() * 9000)}`,
      locations: savedLocs,
      activitiesToVote:
        savedLocs.length > 0
          ? savedLocs.map((loc, i) => ({
              id: `${slug}-loc-${i + 1}`,
              name: `${loc.name}${loc.city ? ` (${loc.city})` : ''}`,
              votes: 0,
            }))
          : [
              { id: `${slug}-act-1`, name: `Guided exploration of ${newGroupDest}`, votes: 0 },
              { id: `${slug}-act-2`, name: `Sunset view & group dinner`, votes: 0 },
            ],
    };
    setGroupTrips([newTrip, ...groupTrips]);
    if (user && !user.isGuest) {
      saveGroupTripToFirestore(newTrip, user.uid)
        .then((synced) => {
          setVoteNotice(
            synced
              ? `Group trip "${newTrip.title}" saved to Firebase!`
              : `Group trip "${newTrip.title}" saved locally (sign in with email for cloud sync).`
          );
          setTimeout(() => setVoteNotice(''), 3500);
        })
        .catch(() => {
          setVoteNotice(`Group trip "${newTrip.title}" saved locally — Firebase cloud sync failed.`);
          setTimeout(() => setVoteNotice(''), 4000);
        });
    } else {
      setVoteNotice(`Group trip "${newTrip.title}" saved locally in guest mode.`);
      setTimeout(() => setVoteNotice(''), 3000);
    }
    setNewGroupTitle('');
    setSelectedGroupLocations([]);
    setGroupLocQuery('');
    setGroupLocResults([]);
  };

  const copyInvite = (code: string) => {
    navigator.clipboard.writeText(`Join our Yatrio group trip! Invite code: ${code} - https://yatrio.travel/my-trips`);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Multi-colour Gradient Profile & Saved Trips Header Band */}
      <div className="bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[13px] font-bold uppercase tracking-wider text-[#F4D078]">
              Traveller Hub
            </span>
            <h1 className="text-h1 font-display text-white">
              Welcome back, {user?.displayName || 'Explorer'}
            </h1>
            <p className="text-base sm:text-[17px] text-white/90">
              {user?.email ? user.email : 'Browsing in Guest Mode (Local Storage Synced)'}
            </p>
          </div>

          <Link to="/planner">
            <Button variant="accent" size="lg" withArrow className="rounded-2xl bg-[#C4542A] hover:bg-[#A6411D] text-white border-0 shadow-2">
              <Sparkles className="w-4 h-4 text-[#F4D078]" />
              <span>Plan New Journey</span>
            </Button>
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

      {/* Explore & Plan Prominent Discovery Option */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-primary/25 bg-gradient-to-br from-[#F1FAF5] via-[#FFF9F0] to-[#FEF0E6] dark:from-[#132924] dark:via-[#172422] dark:to-[#241E19] p-6 sm:p-7 shadow-2 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#0D7658] to-[#20B8A5] text-white flex items-center justify-center shrink-0 shadow-2">
            <Sparkles className="w-7 h-7 text-[#F4D078]" />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-primary block">
              Interactive 3D Earth Discovery
            </span>
            <h2 className="text-2xl font-display font-bold text-text">Explore & Plan</h2>
            <p className="text-sm sm:text-base text-text-secondary max-w-2xl">
              Not sure where to travel? Explore the world, discover incredible destinations and let Yatrio create your journey.
            </p>
          </div>
        </div>

        <Link to="/explore-plan" className="shrink-0">
          <Button variant="primary" size="lg" withArrow className="rounded-2xl shadow-glow-primary">
            <span>Explore Now</span>
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex items-center space-x-2.5 overflow-x-auto pb-2 border-b border-border text-[15px] font-bold">
        <button
          onClick={() => setActiveTab('trips')}
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl border-2 transition-all whitespace-nowrap ${
            activeTab === 'trips'
              ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
              : 'bg-surface border-border text-text-secondary hover:bg-surface-2 hover:text-text'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Saved Itineraries ({savedItineraries.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('favorites')}
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl border-2 transition-all whitespace-nowrap ${
            activeTab === 'favorites'
              ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
              : 'bg-surface border-border text-text-secondary hover:bg-surface-2 hover:text-text'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>Favourites ({favoritedDestinations.length + favoriteHotels.length + favoriteFoods.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('group')}
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl border-2 transition-all whitespace-nowrap ${
            activeTab === 'group'
              ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
              : 'bg-surface border-border text-text-secondary hover:bg-surface-2 hover:text-text'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Plan With Friends ({groupTrips.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('stories')}
          className={`flex items-center space-x-2 px-5 py-3 rounded-2xl border-2 transition-all whitespace-nowrap ${
            activeTab === 'stories'
              ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
              : 'bg-surface border-border text-text-secondary hover:bg-surface-2 hover:text-text'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>My Stories</span>
        </button>
      </div>

      {/* 1. Saved Itineraries Tab */}
      {activeTab === 'trips' && (
        <div className="space-y-4">
          {savedItineraries.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {savedItineraries.map(trip => (
                <div
                  key={trip.id}
                  className="bg-surface rounded-2xl p-6 border border-border shadow-1 hover:border-primary/40 transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <Badge variant="primary" size="sm" className="max-w-[230px] truncate">
                          {trip.travelStyle}
                        </Badge>
                        {trip.isMultiDestination && (
                          <Badge variant="accent" size="sm">
                            Multi-City
                          </Badge>
                        )}
                      </div>
                      <span className="font-extrabold text-sm sm:text-base font-mono text-primary shrink-0 whitespace-nowrap">
                        ₹{trip.estimatedTotalBudget.toLocaleString()}
                      </span>
                    </div>

                    <h3 className="font-bold text-lg text-text font-display">
                      {trip.title}
                    </h3>

                    <p className="text-xs text-text-muted flex items-center space-x-1.5">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="font-medium text-text truncate">
                        {trip.isMultiDestination && trip.destinations ? trip.destinations.map(d => d.name).join(' → ') : trip.destination}
                      </span>
                      <span>•</span>
                      <span className="shrink-0">{trip.totalDays} Days ({trip.startDate} to {trip.endDate})</span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                    <button
                      onClick={() => deleteItinerary(trip.id)}
                      className="text-text-muted hover:text-danger flex items-center space-x-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <Link
                      to={`/trips/${trip.id}`}
                      className="flex items-center space-x-1 font-bold text-primary hover:underline"
                    >
                      <span>Open Studio</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-surface rounded-2xl border border-border space-y-3">
              <Calendar className="w-8 h-8 text-text-secondary mx-auto" />
              <h3 className="text-base font-bold font-display text-text">
                No saved itineraries yet
              </h3>
              <p className="text-xs text-text-secondary max-w-sm mx-auto">
                Use the AI Trip Planner to create an itinerary tailored to your dates and save it here.
              </p>
              <div className="pt-2">
                <Link to="/planner">
                  <Button variant="primary" size="sm">
                    Start Planning
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Favorites Tab */}
      {activeTab === 'favorites' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <h3 className="text-lg font-bold font-display text-text">
              Favourite Destinations ({favoritedDestinations.length})
            </h3>
            {favoritedDestinations.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {favoritedDestinations.map(d => (
                  <DestinationCard key={d.id} destination={d} />
                ))}
              </div>
            ) : (
              <div className="text-center py-10 bg-surface rounded-2xl border border-border space-y-2">
                <Heart className="w-7 h-7 text-text-secondary mx-auto" />
                <p className="text-xs text-text-secondary">
                  Click the heart icon on any destination card to bookmark it for later.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-surface rounded-2xl p-5 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-base font-display text-text">
                  Favourite Hotels & Stays ({favoriteHotels.length})
                </h4>
                <Link to="/stay-food?mode=hotels" className="text-xs font-bold text-primary hover:underline">
                  Browse Stays →
                </Link>
              </div>
              {favoriteHotels.length > 0 ? (
                <div className="space-y-2">
                  {favoriteHotels.map(h => (
                    <div key={h.id} className="p-3 rounded-xl bg-surface-2 border border-border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text truncate">{h.name}</p>
                        <p className="text-[11px] text-text-secondary truncate">{h.address}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteHotel(h)}
                        className="text-xs text-danger font-semibold hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-text-secondary">No saved stays yet. Save properties inside Stay & Food.</p>
              )}
            </div>

            <div className="bg-surface rounded-2xl p-5 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-base font-display text-text">
                  Favourite Food Places ({favoriteFoods.length})
                </h4>
                <Link to="/stay-food?mode=food" className="text-xs font-bold text-[#FF914D] hover:underline">
                  Explore Food →
                </Link>
              </div>
              {favoriteFoods.length > 0 ? (
                <div className="space-y-2">
                  {favoriteFoods.map(f => (
                    <div key={f.id} className="p-3 rounded-xl bg-surface-2 border border-border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text truncate">{f.name}</p>
                        <p className="text-[11px] text-text-secondary truncate">{f.cuisines.slice(0, 2).join(', ')} • {f.address}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteFood(f)}
                        className="text-xs text-danger font-semibold hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-text-secondary">No saved restaurants or food spots yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Group Trips Tab */}
      {activeTab === 'group' && (
        <div className="space-y-8">
          
          {/* Create Group Form */}
          <form onSubmit={createGroupTrip} className="bg-surface rounded-2xl p-6 border border-border shadow-1 space-y-4">
            <h3 className="font-bold text-base text-text flex items-center space-x-2">
              <PlusCircle className="w-4 h-4 text-primary" />
              <span>Create New Group Trip</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                placeholder="Group Trip Title (e.g. Goa Reunion 2026)"
                value={newGroupTitle}
                onChange={(e) => setNewGroupTitle(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-border bg-surface-2 text-text sm:col-span-2 focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
              <input
                type="text"
                list="group-dest-presets"
                value={newGroupDest}
                onChange={(e) => setNewGroupDest(e.target.value)}
                placeholder="Destination city (e.g. Varanasi, Ayodhya)"
                className="px-3 py-2.5 rounded-xl border border-border bg-surface-2 text-text focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <datalist id="group-dest-presets">
                {INITIAL_DESTINATIONS.map(d => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
            </div>

            {/* Searchable Multi-Location Point Selection */}
            <div className="space-y-3 p-4 rounded-2xl bg-surface-2/60 border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="group-location-search" className="text-xs font-bold text-text flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>Add Locations &amp; Attractions for Your Group</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupScopeCityOnly}
                    onChange={(e) => setGroupScopeCityOnly(e.target.checked)}
                    className="rounded text-primary"
                  />
                  <span>Prioritize {newGroupDest || 'selected city'}</span>
                </label>
              </div>

              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-primary absolute left-3 pointer-events-none" />
                <input
                  id="group-location-search"
                  type="text"
                  value={groupLocQuery}
                  onChange={(e) => setGroupLocQuery(e.target.value)}
                  placeholder="Type any attraction, city, temple, beach, or landmark (searches automatically)..."
                  className="w-full pl-9 pr-14 py-2.5 rounded-xl bg-surface border border-border text-xs sm:text-sm text-text focus:outline-none focus:border-primary"
                />
                <div className="absolute right-2.5 flex items-center gap-1">
                  {isGroupLocLoading && <Loader2 className="w-4 h-4 text-primary animate-spin" />}
                  {groupLocQuery && (
                    <button
                      type="button"
                      aria-label="Clear location search"
                      onClick={() => setGroupLocQuery('')}
                      className="p-1 rounded-lg text-text-muted hover:text-text"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {groupLocDuplicateNotice && (
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{groupLocDuplicateNotice}</span>
                </div>
              )}

              {groupLocError && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{groupLocError}</span>
                </div>
              )}

              {groupLocResults.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {groupLocResults.map((loc) => {
                    const normCand = loc.name.toLowerCase().trim();
                    const isAdded = selectedGroupLocations.some((existing) => {
                      const sameName = existing.name.toLowerCase().trim() === normCand;
                      const dLat = (existing.coordinates.lat - loc.coordinates.lat) * 111;
                      const dLng = (existing.coordinates.lng - loc.coordinates.lng) * 111;
                      return sameName || Math.hypot(dLat, dLng) <= 0.2;
                    });
                    return (
                    <div
                      key={loc.id}
                      className="p-2.5 rounded-xl bg-surface border border-border flex items-start justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {loc.image ? (
                          <img
                            src={loc.image}
                            alt={loc.name}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 bg-surface-2"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-surface-2 flex items-center justify-center shrink-0">
                            <MapPin className="w-4 h-4 text-primary" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-bold text-text truncate">{loc.name}</div>
                          <div className="text-[11px] text-primary font-semibold truncate">
                            {loc.city}{loc.area && loc.area !== loc.city ? ` • ${loc.area}` : ''}
                          </div>
                          {loc.description && (
                            <p className="text-[11px] text-text-secondary line-clamp-2">{loc.description}</p>
                          )}
                          <div className="text-[10px] text-text-muted">
                            {loc.verificationStatus === 'verified' ? 'Verified' : 'Partial'} ({loc.source}) •{' '}
                            {loc.coordinates.lat.toFixed(3)}, {loc.coordinates.lng.toFixed(3)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleAddGroupLocation(loc)}
                        className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 shrink-0 ${
                          isAdded
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 cursor-default'
                            : 'bg-primary text-primary-on'
                        }`}
                      >
                        {isAdded ? (
                          <span>Added</span>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                  })}
                </div>
              )}

              {!isGroupLocLoading && groupLocQueried && groupLocResults.length === 0 && !groupLocError && (
                <p className="text-xs text-text-secondary">
                  No verified location matched &quot;{groupLocQueried}&quot;
                  {groupScopeCityOnly ? ` in ${newGroupDest}. Uncheck "Prioritize ${newGroupDest}" or try another spelling.` : '.'}
                </p>
              )}

              {selectedGroupLocations.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Selected Group Locations ({selectedGroupLocations.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedGroupLocations.map((loc) => (
                      <div
                        key={loc.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-primary/35 text-xs text-text"
                      >
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="font-semibold">{loc.name}</span>
                        <span className="text-[11px] text-text-muted">({loc.city})</span>
                        <button
                          type="button"
                          aria-label={`Remove ${loc.name}`}
                          onClick={() => handleRemoveGroupLocation(loc.id)}
                          className="text-text-muted hover:text-danger"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="sm"
            >
              Start Group Trip
            </Button>
          </form>

          {/* Group Trips List */}
          <div className="space-y-4">
            {groupTrips.map(gt => (
              <div
                key={gt.id}
                className="bg-surface rounded-2xl p-6 border border-border shadow-1 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h4 className="font-bold text-lg text-text font-display">
                      {gt.title}
                    </h4>
                    <p className="text-xs text-text-muted">
                      Destination: {gt.destination} • {gt.dates}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyInvite(gt.inviteCode)}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copiedCode === gt.inviteCode ? 'Invite Link Copied!' : `Invite Code: ${gt.inviteCode}`}</span>
                  </Button>
                </div>

                {/* Saved Group Locations */}
                {gt.locations && gt.locations.length > 0 && (
                  <div className="space-y-2 text-xs">
                    <span className="font-bold text-text-muted uppercase tracking-wider text-[10px]">
                      Selected Locations ({gt.locations.length})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {gt.locations.map((loc) => (
                        <div key={loc.id} className="p-2.5 rounded-xl bg-surface-2 border border-border flex items-start gap-2.5">
                          {loc.image ? (
                            <img
                              src={loc.image}
                              alt={loc.name}
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                              className="w-11 h-11 rounded-lg object-cover shrink-0 bg-surface"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-surface flex items-center justify-center shrink-0">
                              <MapPin className="w-4 h-4 text-primary" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-text truncate">{loc.name}</div>
                            <div className="text-[11px] text-primary font-semibold truncate">{loc.city}</div>
                            <div className="text-[10px] text-text-muted">
                              {loc.coordinates.lat.toFixed(3)}, {loc.coordinates.lng.toFixed(3)} • {loc.source}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Activity Voting */}
                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-text-muted uppercase tracking-wider text-[10px]">
                      Collaborative Activity Voting
                    </span>
                    {(!user || user.isGuest) && (
                      <button
                        type="button"
                        onClick={() => setShowVoteAuthPrompt(true)}
                        className="text-[11px] font-bold text-primary hover:underline"
                      >
                        Guest mode: local votes only • Sign in to save permanently
                      </button>
                    )}
                  </div>
                  {voteNotice && (
                    <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20 text-xs text-text flex flex-wrap items-center justify-between gap-2">
                      <span>{voteNotice}</span>
                      {(!user || user.isGuest) && (
                        <button
                          type="button"
                          onClick={() => setShowVoteAuthPrompt(true)}
                          className="px-2.5 py-1 rounded-lg bg-primary text-primary-on font-bold text-[11px]"
                        >
                          Sign In to Save
                        </button>
                      )}
                    </div>
                  )}
                  {gt.activitiesToVote.map(act => {
                    const hasVoted = votedActivityIds.has(act.id);
                    return (
                      <div
                        key={act.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-surface-2 border border-border"
                      >
                        <span className="font-medium text-text">
                          {act.name}
                        </span>
                        <button
                          type="button"
                          disabled={votingId === act.id}
                          onClick={() => handleVote(gt.id, act.id, act.name)}
                          aria-pressed={hasVoted}
                          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border font-bold transition-colors ${
                            hasVoted
                              ? 'bg-primary text-primary-on border-primary'
                              : 'bg-surface border-border text-text hover:border-primary'
                          }`}
                        >
                          <ThumbsUp className={`w-3.5 h-3.5 ${hasVoted ? 'fill-current' : 'text-primary'}`} />
                          <span>{act.votes} {act.votes === 1 ? 'Vote' : 'Votes'}</span>
                          <span className="text-[10px] opacity-85">
                            {hasVoted ? '(Voted • Undo)' : '+1'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* 4. My Stories Tab */}
      {activeTab === 'stories' && (
        <div className="space-y-4">
          {myExperiences.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {myExperiences.map(e => (
                <div key={e.id} className="bg-surface rounded-2xl p-5 border border-border shadow-1 space-y-2 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="text-text">{e.destination} - {e.attractionVisited}</span>
                    <span className="text-primary font-mono font-bold">Spent ₹{e.spendingInINR}</span>
                  </div>
                  <p className="text-text-secondary leading-relaxed">"{e.originalText}"</p>
                  <p className="text-[11px] text-text-muted italic">Personal Tip: {e.personalTips}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-surface rounded-2xl border border-border space-y-2">
              <BookOpen className="w-8 h-8 text-text-muted mx-auto" />
              <h3 className="text-base font-bold text-text">
                You haven't submitted any travel stories yet
              </h3>
              <Link to="/experiences" className="text-xs font-bold text-primary hover:underline">
                Explore Community Stories
              </Link>
            </div>
          )}
        </div>
      )}
      </div>

      <AuthPromptModal
        open={showVoteAuthPrompt}
        onClose={() => setShowVoteAuthPrompt(false)}
        title="Sign In to Save Your Vote"
        message="Create a free Yatrio account or sign in so your +1 votes are permanently saved and prevent duplicates across devices."
        actionType="save_vote"
        returnTo="/my-trips?tab=group"
      />
    </div>
  );
};
