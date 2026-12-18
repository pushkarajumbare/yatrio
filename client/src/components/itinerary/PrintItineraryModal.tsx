import React from 'react';
import { X, Printer, Calendar, MapPin, CheckSquare, Sparkles } from 'lucide-react';
import { Itinerary } from '../../types/index.js';
import { Button } from '../ui/Button.js';
import { Badge } from '../ui/Badge.js';
import { Card } from '../ui/Card.js';

interface PrintItineraryModalProps {
  itinerary: Itinerary;
  onClose: () => void;
}

export const PrintItineraryModal: React.FC<PrintItineraryModalProps> = ({ itinerary, onClose }) => {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-surface rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-3 border border-border p-6 md:p-8 space-y-6">
        
        {/* Modal Controls (Hidden in Print) */}
        <div className="no-print flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center space-x-2">
            <Badge variant="primary" size="md">Print / PDF Preview</Badge>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="primary"
              size="sm"
              onClick={handlePrint}
              leftIcon={<Printer className="w-4 h-4" />}
            >
              Print Itinerary
            </Button>
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 rounded-xl text-text-secondary hover:text-text hover:bg-surface-2 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="space-y-6 print:space-y-4">
          
          {/* Header */}
          <div className="border-b-2 border-border pb-4">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-3xl font-bold font-display text-text">
                  {itinerary.title}
                </h1>
                <p className="text-sm text-text-secondary mt-1 flex items-center space-x-2">
                  <MapPin className="w-4 h-4 text-primary inline" />
                  <span>{itinerary.destination}</span>
                  <span>•</span>
                  <span>{itinerary.totalDays} Days ({itinerary.startDate} to {itinerary.endDate})</span>
                  <span>•</span>
                  <span>{itinerary.travellersCount} {itinerary.travellersCount === 1 ? 'Traveller' : 'Travellers'}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs uppercase text-text-secondary font-bold block">Estimated Budget</span>
                <span className="text-2xl font-black font-display text-text">
                  ₹{itinerary.estimatedTotalBudget.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* AI Explanation / Summary */}
          {itinerary.aiExplanation && (
            <Card variant="surface-2" padding="md" className="text-xs text-text-secondary leading-relaxed italic border-border">
              "{itinerary.aiExplanation}"
            </Card>
          )}

          {/* Day By Day Activities */}
          <div className="space-y-5">
            {itinerary.days.map((day) => (
              <Card key={day.dayNumber} variant="surface" padding="md" className="space-y-3">
                <div className="flex justify-between items-center bg-surface-2 p-3 rounded-xl border border-border">
                  <h3 className="font-bold text-sm text-text font-display">
                    Day {day.dayNumber}: {day.theme}
                  </h3>
                  <span className="text-xs font-bold font-mono text-primary">
                    Est. ₹{day.dayBudgetEstimate.toLocaleString()}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  {day.activities.map((act, aIdx) => (
                    <div key={aIdx} className="flex items-start space-x-2.5 border-b border-border pb-2.5">
                      <span className="font-bold uppercase text-[10px] text-primary w-16 shrink-0 mt-0.5">
                        {act.timeSlot}
                      </span>
                      <div className="flex-1">
                        <strong className="text-text font-bold">{act.title}</strong>
                        <p className="text-text-secondary mt-0.5">{act.description}</p>
                        {act.tips && <p className="text-accent mt-0.5 italic font-medium">Tip: {act.tips}</p>}
                      </div>
                      <span className="text-text font-mono font-medium shrink-0">₹{act.estimatedCost}</span>
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-text-secondary pt-1">
                  <strong>Hotel Area:</strong> {day.hotelAreaSuggestion}
                </div>
              </Card>
            ))}
          </div>

          {/* Packing checklist */}
          {itinerary.packingList && itinerary.packingList.length > 0 && (
            <div className="border-t border-border pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text mb-2.5 flex items-center space-x-1.5">
                <CheckSquare className="w-4 h-4 text-primary" />
                <span>Packing Checklist</span>
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs text-text-secondary">
                {itinerary.packingList.map((item, i) => (
                  <div key={i} className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 rounded border border-border shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Document Footer */}
          <div className="pt-4 text-center text-[10px] text-text-secondary border-t border-border">
            Generated with Yatrio — Your Journey. Your Way. (https://yatrio.travel)
          </div>

        </div>

      </div>
    </div>
  );
};
