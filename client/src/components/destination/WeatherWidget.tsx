import React, { useEffect, useState } from 'react';
import { CloudSun, Droplets, Wind, Shirt } from 'lucide-react';
import { WeatherData } from '../../types/index.js';
import { getWeather } from '../../lib/api.js';
import { Card } from '../ui/Card.js';
import { Badge } from '../ui/Badge.js';

interface WeatherWidgetProps {
  lat: number;
  lng: number;
  destinationName: string;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({ lat, lng, destinationName }) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const data = await getWeather(lat, lng);
        if (mounted) setWeather(data);
      } catch (err) {
        console.warn('Weather fetch error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [lat, lng]);

  if (loading) {
    return (
      <Card variant="surface" padding="md" className="animate-pulse space-y-4">
        <div className="h-4 bg-surface-2 rounded w-1/3"></div>
        <div className="h-10 bg-surface-2 rounded w-1/2"></div>
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-16 bg-surface-2 rounded-xl"></div>
          ))}
        </div>
      </Card>
    );
  }

  if (!weather) return null;

  return (
    <Card variant="surface" padding="lg" className="space-y-5">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
            <CloudSun className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-lg sm:text-xl font-display text-text">
              Live Weather in {destinationName}
            </h3>
            <p className="text-xs sm:text-sm text-text-secondary">
              {weather.source} • Actual forecast data
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-3xl sm:text-4xl font-extrabold font-display text-text">
            {weather.current.temperature}°C
          </span>
          <span className="block text-sm font-bold text-[#46A9E8]">
            {weather.current.condition}
          </span>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 gap-3 py-3 border-y border-border text-xs">
        <div className="flex items-center space-x-2 text-text-secondary">
          <Droplets className="w-4 h-4 text-primary" />
          <span>Humidity: <strong className="text-text font-mono">{weather.current.humidity}%</strong></span>
        </div>
        <div className="flex items-center space-x-2 text-text-secondary">
          <Wind className="w-4 h-4 text-primary" />
          <span>Wind: <strong className="text-text font-mono">{weather.current.windSpeed} km/h</strong></span>
        </div>
      </div>

      {/* 5-day forecast strip */}
      {weather.daily.length > 0 && (
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2.5">
            5-Day Outlook
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
            {weather.daily.map((d, idx) => (
              <div 
                key={idx} 
                className="bg-surface-2 p-2.5 rounded-xl border border-border text-center"
              >
                <span className="text-[11px] font-medium text-text-secondary block truncate">
                  {d.date.length > 5 ? d.date.slice(5) : d.date}
                </span>
                <span className="text-sm font-bold font-mono text-text block my-1">
                  {d.tempMax}° / {d.tempMin}°
                </span>
                <span className="text-[10px] text-primary font-medium truncate block">
                  {d.condition}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Weather Packing Advice */}
      {weather.packingAdvice.length > 0 && (
        <div className="bg-surface-2 p-3.5 rounded-xl border border-border flex items-start space-x-2.5 text-xs text-text">
          <Shirt className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div>
            <strong className="block font-semibold mb-1 text-text">Packing Recommendation:</strong>
            <ul className="list-disc list-inside space-y-0.5 text-text-secondary">
              {weather.packingAdvice.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

    </Card>
  );
};
