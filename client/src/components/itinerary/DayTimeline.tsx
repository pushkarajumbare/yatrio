import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  MapPin,
  Trash2,
  MoveRight,
  Sunrise,
  Sun,
  Sunset,
  BedDouble,
  Lightbulb,
  CheckCircle,
  XCircle,
  Compass,
  Check,
  Utensils,
  ArrowUp,
  ArrowDown,
  MoreVertical,
  Sparkles,
  BookOpen,
  Navigation,
  Flag,
  Camera
} from 'lucide-react';
import { DayPlan, Activity, RouteLeg } from '../../types/index.js';
import { reportIncorrectImageApi } from '../../lib/api.js';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsSearchUrl, mapTransitLabelToGoogleMode } from '../../lib/googleMaps.js';
import { Card, Badge } from '../ui/index.js';

interface DayTimelineProps {
  day: DayPlan;
  routeLegs?: RouteLeg[];
  highlightedStopIds?: string[];
  totalDays?: number;
  hideBanner?: boolean;
  compactMobile?: boolean;
  onRemoveActivity?: (activityId: string) => void;
  onSwapActivity?: (activityId: string) => void;
  onToggleStatus?: (activityId: string, status: 'completed' | 'skipped' | 'pending') => void;
  onDiscoverNearby?: (activity: Activity) => void;
  onOpenDetails?: (activity: Activity) => void;
  onFocusOnMap?: (activity: Activity) => void;
  onHoverActivity?: (activityId: string | null) => void;
  onMoveUp?: (activityId: string) => void;
  onMoveDown?: (activityId: string) => void;
  onMoveToDay?: (activityId: string, targetDay: number) => void;
}

export const DayTimeline: React.FC<DayTimelineProps> = ({
  day,
  routeLegs,
  highlightedStopIds,
  totalDays,
  hideBanner = false,
  compactMobile = false,
  onRemoveActivity,
  onToggleStatus,
  onDiscoverNearby,
  onOpenDetails,
  onFocusOnMap,
  onHoverActivity,
  onMoveUp,
  onMoveDown,
  onMoveToDay,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reportedImageIds, setReportedImageIds] = useState<Record<string, boolean>>({});
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  const getSlotIcon = (slot: string) => {
    switch (slot) {
      case 'morning':
        return <Sunrise className="w-4 h-4 text-accent" />;
      case 'afternoon':
        return <Sun className="w-4 h-4 text-warning" />;
      case 'evening':
        return <Sunset className="w-4 h-4 text-info" />;
      default:
        return <Clock className="w-4 h-4 text-text-muted" />;
    }
  };

  return (
    <div className={compactMobile ? 'space-y-4' : 'space-y-6'}>
      {/* Day Overview Banner */}
      {!hideBanner && (
      <Card variant="surface" padding="md" className="border-border shadow-elevation-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">
            Day {day.dayNumber} {day.date ? `• ${day.date}` : ''}
          </span>
          <h3 className="text-2xl sm:text-3xl font-bold font-display text-text">
            {day.theme}
          </h3>
          <p className="text-[15px] sm:text-base text-text-secondary max-w-2xl leading-relaxed">
            {day.description}
          </p>
        </div>
        <div className="shrink-0 text-left md:text-right bg-surface-2 px-5 py-3.5 rounded-2xl border border-border">
          <span className="text-xs sm:text-[13px] text-text-muted block font-semibold">Est. Day Outlay</span>
          <span className="text-2xl font-bold font-mono text-primary">
            ₹{day.dayBudgetEstimate.toLocaleString('en-IN')}
          </span>
        </div>
      </Card>
      )}

      {/* Activity Timeline List */}
      <div className={compactMobile ? 'relative pl-4 border-l-2 border-border space-y-3.5 ml-1.5' : 'relative pl-6 border-l-2 border-border space-y-6 ml-3'}>
        {day.activities.length === 0 && (
          <Card variant="surface" padding="md" className="border-border text-center py-8 space-y-2">
            <p className="text-base font-semibold text-text">No stops scheduled on Day {day.dayNumber} yet.</p>
            <p className="text-sm text-text-secondary">Use "Add Nearby Best Spot" above or ask AI to add a destination for this day.</p>
          </Card>
        )}

        {day.activities.map((activity, index) => {
          const isHighlighted = Boolean(highlightedStopIds && activity.id && highlightedStopIds.includes(activity.id));
          const isMenuOpen = openMenuId === activity.id;
          const purposeText = activity.whyVisit || activity.description;
          const importanceText = activity.importance;

          return (
            <motion.div
              key={activity.id || index}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: index * 0.04 }}
              onMouseEnter={() => onHoverActivity?.(activity.id)}
              onMouseLeave={() => onHoverActivity?.(null)}
              className="relative group"
            >
              {/* Timeline node icon */}
              <div
                className={`absolute top-3 rounded-full bg-surface border-2 flex items-center justify-center shadow-elevation-sm z-10 transition-all ${
                  compactMobile ? '-left-[27px] w-6 h-6' : '-left-[35px] w-8 h-8'
                } ${
                  isHighlighted ? 'border-primary ring-4 ring-primary/40 animate-pulse scale-110' : 'border-primary'
                }`}
              >
                {getSlotIcon(activity.timeSlot)}
              </div>

              {/* Activity Card */}
              <Card
                variant="surface"
                padding={compactMobile ? 'sm' : 'md'}
                className={`border-border shadow-elevation-sm ${compactMobile ? 'space-y-2.5' : 'space-y-4'} hover:border-primary/40 transition-all min-w-0 ${
                  isHighlighted ? 'ring-2 ring-primary ring-offset-2 bg-primary/5' : ''
                }`}
              >
                {/* Top Meta Row & Clean Consolidated Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold uppercase bg-surface-2 text-text border border-border">
                      {activity.timeSlot}{activity.startTime ? ` • ${activity.startTime}${activity.endTime ? `–${activity.endTime}` : ''}` : ''}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-text-secondary flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>{activity.duration}</span>
                    </span>
                    {!compactMobile && ((activity.selectionSource === 'user_selected' || activity.isUserSelected) ? (
                      <Badge variant="primary" size="sm">
                        Selected by You
                      </Badge>
                    ) : activity.selectionSource === 'nearby_fallback' ? (
                      <Badge variant="accent" size="sm">
                        Nearby Option
                      </Badge>
                    ) : activity.selectionSource === 'ai_recommended' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-2 text-text-secondary border border-border">
                        AI Recommended
                      </span>
                    ) : null)}
                    {!compactMobile && activity.isNearbyExcursion && (
                      <Badge variant="accent" size="sm" icon={<Navigation className="w-3 h-3" />}>
                        Nearby Excursion{activity.distanceFromHubKm ? ` (~${activity.distanceFromHubKm} km)` : ''}
                      </Badge>
                    )}
                    {activity.status === 'completed' && (
                      <Badge variant="success" size="sm" icon={<CheckCircle className="w-3.5 h-3.5" />}>
                        Visited
                      </Badge>
                    )}
                    {activity.status === 'skipped' && (
                      <Badge variant="warning" size="sm" icon={<XCircle className="w-3.5 h-3.5" />}>
                        Skipped
                      </Badge>
                    )}
                  </div>

                  {/* Prominent Top Action Row: Cost, Directions, Nearby, Mark Done, Adjust */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 relative">
                    <span className="text-xs sm:text-sm font-bold font-mono text-text mr-0.5">
                      {activity.entryFeeUnknown
                        ? 'Check locally'
                        : activity.estimatedCost > 0
                        ? `Est. ₹${activity.estimatedCost.toLocaleString('en-IN')}`
                        : 'Free'}
                    </span>
                    {activity.openingHours && activity.openingHoursVerified !== false ? (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] sm:text-xs font-medium">
                        {activity.openingHours}
                      </span>
                    ) : !compactMobile && activity.openingHoursVerified === false ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-medium">
                        Hours not verified
                      </span>
                    ) : null}
                    {!compactMobile && (activity.availabilityStatus === 'seasonal_or_restricted' ||
                      activity.availabilityStatus === 'temporarily_closed' ||
                      activity.availabilityStatus === 'not_suitable') && (
                      <span
                        title={activity.availabilityNote}
                        className="px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/25 text-xs font-semibold"
                      >
                        {activity.availabilityStatus === 'temporarily_closed' || activity.availabilityStatus === 'not_suitable'
                          ? 'Closure risk'
                          : 'Seasonal/Tide check'}
                      </span>
                    )}
                    {!compactMobile && activity.touristRelevanceScore !== undefined && (
                      <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 text-xs font-semibold">
                        Relevance {activity.touristRelevanceScore}/100
                      </span>
                    )}

                    {activity.coordinates && (() => {
                      const gSearch = activity.googleMapsUrl || buildGoogleMapsSearchUrl({
                        name: activity.title,
                        address: activity.address,
                        city: activity.city || activity.locationName,
                        state: activity.state,
                        country: activity.country,
                        lat: activity.coordinates.lat,
                        lng: activity.coordinates.lng,
                      });
                      const gDir = activity.googleDirectionsUrl || buildGoogleMapsDirectionsUrl({
                        name: activity.title,
                        address: activity.address,
                        city: activity.city || activity.locationName,
                        state: activity.state,
                        country: activity.country,
                        lat: activity.coordinates.lat,
                        lng: activity.coordinates.lng,
                        travelMode: mapTransitLabelToGoogleMode(activity.transitToNext?.mode),
                      });
                      return (
                        <>
                          {gSearch && (
                            <a
                              href={gSearch}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-surface-2 text-text hover:bg-surface-3 font-bold text-[11px] sm:text-xs flex items-center gap-1 transition-colors border border-border shadow-sm"
                              title="Open place in Google Maps"
                            >
                              <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span>{compactMobile ? 'Maps' : 'Google Maps'}</span>
                            </a>
                          )}
                          {!compactMobile && gDir && (
                            <a
                              href={gDir}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 rounded-xl bg-[#2594DC]/15 text-[#0369A1] dark:text-[#60BAF5] hover:bg-[#2594DC]/25 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors border border-[#2594DC]/35 shadow-sm"
                            >
                              <Navigation className="w-4 h-4" />
                              <span>Directions</span>
                            </a>
                          )}
                        </>
                      );
                    })()}

                    {!compactMobile && onFocusOnMap && (
                      <button
                        type="button"
                        onClick={() => onFocusOnMap(activity)}
                        className="px-3 py-2 rounded-xl bg-surface-2 text-text hover:text-primary hover:border-primary/40 font-bold text-xs flex items-center gap-1.5 transition-colors border border-border"
                        title="Focus on Yatrio interactive map"
                      >
                        <Compass className="w-3.5 h-3.5 text-primary" />
                        <span>Map</span>
                      </button>
                    )}

                    {onOpenDetails && (
                      <button
                        type="button"
                        onClick={() => onOpenDetails(activity)}
                        className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white font-bold text-[11px] sm:text-xs flex items-center gap-1 transition-colors border border-primary/25"
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>{compactMobile ? 'Details' : 'Details & History'}</span>
                      </button>
                    )}

                    {!compactMobile && onDiscoverNearby && (
                      <button
                        type="button"
                        onClick={() => onDiscoverNearby(activity)}
                        className="px-3.5 py-2 rounded-xl bg-[#FF914D]/15 text-[#c2410c] dark:text-[#FF914D] hover:bg-[#FF914D]/25 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors border border-[#FF914D]/35 shadow-sm"
                      >
                        <Compass className="w-4 h-4" />
                        <span>Nearby</span>
                      </button>
                    )}

                    {!compactMobile && onToggleStatus && (
                      <button
                        type="button"
                        onClick={() => onToggleStatus(activity.id, activity.status === 'completed' ? 'pending' : 'completed')}
                        className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors border ${
                          activity.status === 'completed'
                            ? 'bg-success text-white border-success'
                            : 'bg-surface-2 text-text-secondary border-border hover:text-success hover:border-success/40'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{activity.status === 'completed' ? 'Done' : 'Mark Done'}</span>
                      </button>
                    )}

                    {(onMoveUp || onMoveDown || onMoveToDay || onRemoveActivity || onToggleStatus) && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setOpenMenuId(isMenuOpen ? null : activity.id)}
                          className="p-2 rounded-xl bg-surface-2 hover:bg-border text-text-secondary hover:text-text border border-border transition-colors"
                          aria-label="Adjust activity"
                          title="Reorder, move day, or remove"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {isMenuOpen && (
                          <div
                            className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-surface border border-border shadow-elevation-lg z-30 p-1.5 space-y-1 text-sm"
                            onMouseLeave={() => setOpenMenuId(null)}
                          >
                            {compactMobile && onToggleStatus && (
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleStatus(activity.id, activity.status === 'completed' ? 'pending' : 'completed');
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 text-success font-medium"
                              >
                                <Check className="w-4 h-4" />
                                <span>{activity.status === 'completed' ? 'Mark Pending' : 'Mark Visited'}</span>
                              </button>
                            )}
                            {compactMobile && onDiscoverNearby && (
                              <button
                                type="button"
                                onClick={() => { onDiscoverNearby(activity); setOpenMenuId(null); }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 text-accent font-medium"
                              >
                                <Compass className="w-4 h-4" />
                                <span>Discover Nearby</span>
                              </button>
                            )}
                            {compactMobile && onFocusOnMap && (
                              <button
                                type="button"
                                onClick={() => { onFocusOnMap(activity); setOpenMenuId(null); }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 text-primary font-medium"
                              >
                                <MapPin className="w-4 h-4" />
                                <span>Focus on Map</span>
                              </button>
                            )}
                            {onMoveUp && (
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => { onMoveUp(activity.id); setOpenMenuId(null); }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 disabled:opacity-40 text-text font-medium"
                              >
                                <ArrowUp className="w-4 h-4 text-primary" />
                                <span>Move Earlier</span>
                              </button>
                            )}
                            {onMoveDown && (
                              <button
                                type="button"
                                disabled={index === day.activities.length - 1}
                                onClick={() => { onMoveDown(activity.id); setOpenMenuId(null); }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 disabled:opacity-40 text-text font-medium"
                              >
                                <ArrowDown className="w-4 h-4 text-primary" />
                                <span>Move Later</span>
                              </button>
                            )}
                            {onMoveToDay && totalDays && totalDays > 1 && (
                              <div className="px-3 py-1.5 border-t border-border-subtle">
                                <span className="text-[11px] font-bold uppercase text-text-muted block mb-1">Move to Day</span>
                                <div className="flex flex-wrap gap-1">
                                  {Array.from({ length: totalDays }, (_, i) => i + 1)
                                    .filter(d => d !== day.dayNumber)
                                    .map(d => (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => { onMoveToDay(activity.id, d); setOpenMenuId(null); }}
                                        className="px-2.5 py-1 rounded-lg bg-surface-2 hover:bg-primary hover:text-on-primary text-xs font-bold transition-colors"
                                      >
                                        Day {d}
                                      </button>
                                    ))}
                                </div>
                              </div>
                            )}
                            {onToggleStatus && (
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleStatus(activity.id, activity.status === 'skipped' ? 'pending' : 'skipped');
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-surface-2 text-warning font-medium border-t border-border-subtle"
                              >
                                <XCircle className="w-4 h-4" />
                                <span>{activity.status === 'skipped' ? 'Undo Skip' : 'Skip Stop'}</span>
                              </button>
                            )}
                            {onRemoveActivity && (
                              <button
                                type="button"
                                onClick={() => { onRemoveActivity(activity.id); setOpenMenuId(null); }}
                                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-danger/10 text-danger font-medium"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Remove Stop</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Title, Location & Purpose/Importance */}
                <div className={compactMobile ? 'space-y-2' : 'space-y-3'}>
                  <div>
                    <h4 className={compactMobile ? 'text-lg font-bold font-display text-text leading-snug' : 'text-xl sm:text-2xl font-bold font-display text-text'}>
                      {activity.title}
                    </h4>
                    <p className="text-xs sm:text-sm font-semibold text-primary flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="truncate">{activity.locationName}</span>
                    </p>
                  </div>

                  {/* Real Attraction Photo with Attribution & Report */}
                  {activity.image && !failedImageIds[activity.id] && !reportedImageIds[activity.id] ? (
                    <div className={`relative w-full rounded-2xl overflow-hidden bg-surface-2 border border-border ${compactMobile ? 'h-36 sm:h-44' : 'h-44 sm:h-52'}`}>
                      <img
                        src={activity.image}
                        alt={activity.title}
                        loading="lazy"
                        onError={() => setFailedImageIds(prev => ({ ...prev, [activity.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-2">
                        {activity.imageAttribution?.sourcePageUrl ? (
                          <a
                            href={activity.imageAttribution.sourcePageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={activity.imageAttribution.attributionText || 'Image license & source'}
                            className="px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-medium hover:underline truncate max-w-[75%]"
                          >
                            {activity.imageAttribution.attributionText || `${activity.imageAttribution.licenseName || 'Commons'} Source`}
                          </a>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setReportedImageIds(prev => ({ ...prev, [activity.id]: true }));
                            reportIncorrectImageApi(activity.title, activity.locationName, activity.image).catch(() => {});
                          }}
                          title="Report mismatched photo"
                          className="px-2 py-1 rounded-lg bg-black/65 hover:bg-danger text-white text-[10px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <Flag className="w-3 h-3" />
                          <span>Report photo</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="h-16 sm:h-20 w-full rounded-2xl bg-surface-2/70 border border-border-subtle flex items-center justify-center gap-2 text-xs text-text-muted">
                      <Camera className="w-4 h-4 text-primary/70" />
                      <span>
                        {reportedImageIds[activity.id]
                          ? 'Photo reported & hidden — details preserved.'
                          : 'Verified attraction location'}
                      </span>
                    </div>
                  )}

                  {/* Purpose & Importance Box — concise in compactMobile, full on desktop */}
                  {compactMobile ? (
                    purposeText && (
                      <p className="text-xs sm:text-sm text-text-secondary leading-relaxed line-clamp-3">
                        {purposeText}
                      </p>
                    )
                  ) : (
                  <div className="rounded-2xl bg-surface-2/80 border border-border p-4 space-y-2.5">
                    {purposeText && (
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-primary shrink-0 mt-1" />
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-primary block">Why Visit</span>
                          <p className="text-sm sm:text-base text-text leading-relaxed">
                            {purposeText}
                          </p>
                        </div>
                      </div>
                    )}

                    {importanceText && importanceText !== purposeText && (
                      <div className="flex items-start gap-2.5 pt-2 border-t border-border-subtle">
                        <BookOpen className="w-4 h-4 text-accent shrink-0 mt-1" />
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-accent block">Significance & Importance</span>
                          <p className="text-sm text-text-secondary leading-relaxed">
                            {importanceText}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </div>

                {!compactMobile && activity.tips && (
                  <div className="bg-accent/10 border border-accent/30 p-3 rounded-xl flex items-start gap-2.5 text-sm text-text-secondary">
                    <Lightbulb className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                    <span>{activity.tips}</span>
                  </div>
                )}

                {!compactMobile && activity.separateTicketNote && (
                  <div className="bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-xl text-xs text-amber-800 dark:text-amber-200 font-medium">
                    Ticket note: {activity.separateTicketNote}
                  </div>
                )}

                {!compactMobile && (activity.alternatives?.rainyDay || activity.alternatives?.ifClosed || activity.alternatives?.lowWalking) && (
                  <div className="bg-surface-2 border border-border/80 p-3 rounded-xl text-xs text-text-secondary space-y-1">
                    <span className="font-bold uppercase tracking-wider text-text block">Smart Contingency Alternatives</span>
                    {activity.alternatives.rainyDay && (
                      <p><strong className="text-text">Rainy day:</strong> {activity.alternatives.rainyDay}</p>
                    )}
                    {activity.alternatives.ifClosed && (
                      <p><strong className="text-text">If closed:</strong> {activity.alternatives.ifClosed}</p>
                    )}
                    {activity.alternatives.lowWalking && (
                      <p><strong className="text-text">Low walking:</strong> {activity.alternatives.lowWalking}</p>
                    )}
                  </div>
                )}

                {/* Transit to next stop indicator */}
                {index < day.activities.length - 1 && (
                  <div className={`flex flex-wrap items-center justify-between gap-2 bg-surface-2 rounded-xl border border-border text-text-secondary ${compactMobile ? 'px-3 py-2 text-xs' : 'pt-2 pb-1 px-4 py-2.5 text-sm'}`}>
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                      <MoveRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" />
                      <span className="font-medium truncate">
                        Next: <strong className="text-text">{day.activities[index + 1]?.locationName || 'Next stop'}</strong>
                      </span>
                    </div>
                    <span className="font-bold text-text shrink-0">
                      {routeLegs && routeLegs[index]
                        ? `${routeLegs[index].distanceKm} km • ~${routeLegs[index].durationMinutes} mins`
                        : activity.travelDistanceToNext
                        ? `${activity.travelDistanceToNext} • ${activity.travelTimeToNext || ''}`
                        : 'Approx. 10 - 20 mins travel'}
                    </span>
                  </div>
                )}
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Meals & Lodging Recommendations */}
      {!compactMobile && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <Card variant="surface" padding="md" className="space-y-3 border-border">
          <div className="flex items-center gap-2 text-primary">
            <Utensils className="w-5 h-5" />
            <h5 className="text-sm font-bold uppercase tracking-wider font-display">Dining Suggestions</h5>
          </div>
          <ul className="text-sm space-y-2 text-text-secondary leading-relaxed">
            {day.mealRecommendations.breakfast && (
              <li><strong className="text-text">Breakfast:</strong> {day.mealRecommendations.breakfast}</li>
            )}
            {day.mealRecommendations.lunch && (
              <li><strong className="text-text">Lunch:</strong> {day.mealRecommendations.lunch}</li>
            )}
            {day.mealRecommendations.dinner && (
              <li><strong className="text-text">Dinner:</strong> {day.mealRecommendations.dinner}</li>
            )}
          </ul>
        </Card>

        <Card variant="surface" padding="md" className="space-y-3 border-border">
          <div className="flex items-center gap-2 text-primary">
            <BedDouble className="w-5 h-5" />
            <h5 className="text-sm font-bold uppercase tracking-wider font-display">Recommended Stay Area</h5>
          </div>
          <p className="text-sm text-text-secondary leading-relaxed">
            {day.hotelAreaSuggestion}
          </p>
        </Card>
      </div>
      )}
    </div>
  );
};
