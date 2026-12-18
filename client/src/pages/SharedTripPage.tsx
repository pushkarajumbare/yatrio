import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calendar, Lock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { getSharedTripById, SharedTripDoc } from '../lib/firebaseServices.js';
import { useAuth } from '../context/AuthContext.js';
import { useTrips } from '../context/TripContext.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { Button } from '../components/ui/Button.js';

export const SharedTripPage: React.FC = () => {
  const { shareId } = useParams<{ shareId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { setCurrentItinerary } = useTrips();
  const [record, setRecord] = useState<SharedTripDoc | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shareId) {
      setLoading(false);
      return;
    }
    getSharedTripById(shareId)
      .then((doc) => setRecord(doc))
      .finally(() => setLoading(false));
  }, [shareId]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-text-secondary">
        Loading shared trip...
      </div>
    );
  }

  if (!record || record.revoked) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <Card variant="surface" padding="lg" className="text-center space-y-4">
          <Lock className="w-10 h-10 text-text-muted mx-auto" />
          <h1 className="text-xl font-bold font-display text-text">Shared Trip Unavailable</h1>
          <p className="text-sm text-text-secondary">
            This shared link has been revoked by its owner or does not exist.
          </p>
          <Link to="/planner">
            <Button type="button" variant="primary" size="sm">
              Plan Your Own Trip
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const isEditor =
    Boolean(user && !user.isGuest) &&
    (record.ownerId === user!.uid || record.editorUids.includes(user!.uid));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <Card variant="surface" padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary" size="sm">
                <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                Shared by {record.ownerName}
              </Badge>
              <Badge variant="neutral" size="sm">
                {isEditor ? 'Editor Access' : 'Viewer Access'}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-text">{record.title}</h1>
            <p className="text-sm text-text-secondary flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-primary" />
                {record.destination}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-4 h-4 text-primary" />
                {record.itinerary.totalDays} Days
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="w-4 h-4 text-primary" />
                {record.members.length} Members
              </span>
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => {
              setCurrentItinerary(record.itinerary);
              navigate(`/trips/${record.itinerary.id}`);
            }}
          >
            {isEditor ? 'Open & Edit in Workspace' : 'Open Itinerary View'}
          </Button>
        </div>
      </Card>

      <div className="space-y-4">
        {record.itinerary.days.map((day) => (
          <Card key={day.dayNumber} variant="surface" padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <div>
                <h2 className="text-base font-bold font-display text-text">
                  Day {day.dayNumber}: {day.theme}
                </h2>
                {day.destinationCity && (
                  <span className="text-xs font-semibold text-primary">{day.destinationCity}</span>
                )}
              </div>
              <span className="text-xs text-text-muted">{day.date}</span>
            </div>
            <p className="text-xs text-text-secondary">{day.description}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {day.activities.map((act) => (
                <div key={act.id} className="p-3 rounded-xl bg-surface-2 border border-border text-xs space-y-1">
                  <div className="font-bold text-text">{act.title}</div>
                  <div className="text-text-muted">
                    {act.startTime} - {act.endTime} • {act.locationName}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};
