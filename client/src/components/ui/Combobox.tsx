import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MapPin, 
  Building2, 
  Landmark, 
  MountainSnow, 
  Loader2, 
  Search, 
  X,
  Compass
} from 'lucide-react';
import { getAutocompleteSuggestions } from '../../lib/api.js';

export interface ComboboxPlace {
  name: string;
  formatted: string;
  lat: number;
  lng: number;
  category?: string;
}

export interface ComboboxProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (place: ComboboxPlace) => void;
  placeholder?: string;
  leftIcon?: React.ReactNode;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  helperText?: string;
  error?: string;
}

export const Combobox: React.FC<ComboboxProps> = ({
  label,
  value,
  onChange,
  onSelect,
  placeholder = 'Search destination (e.g. Mumbai, Varanasi, Goa)...',
  leftIcon,
  className = '',
  required = false,
  disabled = false,
  id,
  helperText,
  error,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<ComboboxPlace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : 'combobox-input');

  // Debounced search with AbortController
  const fetchSuggestions = useCallback((query: string) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    if (!query || query.trim().length < 3) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    debounceTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const data = await getAutocompleteSuggestions(query.trim(), controller.signal);
        if (!controller.signal.aborted) {
          setResults(data);
          setActiveIndex(-1);
          setIsOpen(true);
        }
      } catch (err: any) {
        if (!controller.signal.aborted) {
          console.debug('Combobox autocomplete request failed', { status: err?.status });
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 300);
  }, []);

  // Listen to external value changes or user input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onChange(val);
    fetchSuggestions(val);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  // Keyboard navigation: ArrowDown, ArrowUp, Enter, Escape
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) {
      if (e.key === 'ArrowDown' && results.length > 0) {
        setIsOpen(true);
        setActiveIndex(0);
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex(prev => {
          const next = prev < results.length - 1 ? prev + 1 : 0;
          scrollActiveItemIntoView(next);
          return next;
        });
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex(prev => {
          const next = prev > 0 ? prev - 1 : results.length - 1;
          scrollActiveItemIntoView(next);
          return next;
        });
        break;
      case 'Enter':
        e.preventDefault();
        if (activeIndex >= 0 && activeIndex < results.length) {
          handleSelect(results[activeIndex]);
        } else if (results.length > 0) {
          handleSelect(results[0]);
        } else if (value.trim()) {
          handleSelect({ name: value.trim(), formatted: value.trim(), lat: 0, lng: 0 });
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        setActiveIndex(-1);
        break;
      default:
        break;
    }
  };

  const scrollActiveItemIntoView = (index: number) => {
    if (listRef.current) {
      const items = listRef.current.querySelectorAll('li');
      if (items[index]) {
        items[index].scrollIntoView({ block: 'nearest' });
      }
    }
  };

  const handleSelect = (place: ComboboxPlace) => {
    onChange(place.name);
    onSelect(place);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleClear = () => {
    onChange('');
    setResults([]);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  // Icon based on result type
  const getCategoryIcon = (category?: string) => {
    switch (category?.toLowerCase()) {
      case 'city':
      case 'administrative':
        return <Building2 className="w-4 h-4 text-primary shrink-0" />;
      case 'tourism':
      case 'heritage':
      case 'landmark':
        return <Landmark className="w-4 h-4 text-accent shrink-0" />;
      case 'natural':
      case 'beach':
      case 'mountain':
        return <MountainSnow className="w-4 h-4 text-info shrink-0" />;
      default:
        return <MapPin className="w-4 h-4 text-primary shrink-0" />;
    }
  };

  // Highlight matching text in name
  const renderHighlightedMatch = (text: string, query: string) => {
    if (!query || !query.trim()) return <span>{text}</span>;
    const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === query.toLowerCase() ? (
            <span key={i} className="text-primary font-bold underline decoration-primary/40 decoration-2">
              {part}
            </span>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  return (
    <div ref={containerRef} className={`relative w-full space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[15px] font-semibold text-text select-none"
        >
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}

      {/* Input container */}
      <div className="relative flex items-center">
        <div className="absolute left-3.5 text-text-3 pointer-events-none shrink-0 flex items-center">
          {leftIcon || <Search className="w-4 h-4 text-primary" />}
        </div>

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={`${inputId}-listbox`}
          aria-activedescendant={activeIndex >= 0 ? `${inputId}-option-${activeIndex}` : undefined}
          autoComplete="off"
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (value.trim().length >= 2) {
              if (results.length > 0) setIsOpen(true);
              else fetchSuggestions(value);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={`w-full h-12 min-h-[48px] text-[16px] font-medium text-text bg-surface dark:bg-surface-2 border-2 rounded-xl py-2.5 pl-11 pr-10 transition-all placeholder:text-text-3/85 focus:outline-none focus:ring-4 disabled:opacity-50 disabled:bg-surface-2 ${
            error
              ? 'border-danger focus:ring-danger/20 text-danger'
              : 'border-border hover:border-border-strong focus:border-primary focus:ring-primary/20'
          }`}
        />

        <div className="absolute right-3 flex items-center space-x-1">
          {isLoading && <Loader2 className="w-4 h-4 text-primary animate-spin" />}
          {value && !isLoading && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1.5 rounded-lg text-text-3 hover:text-text hover:bg-surface-2 transition-colors"
              aria-label="Clear input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Floating Anchored Dropdown with High Z-Index to eliminate overlapping */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-surface dark:bg-surface-3 rounded-2xl border-2 border-border shadow-3 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <ul
            ref={listRef}
            id={`${inputId}-listbox`}
            role="listbox"
            className="max-h-72 overflow-y-auto divide-y divide-border-subtle p-1.5"
          >
            {results.length > 0 ? (
              results.map((place, index) => {
                const isSelected = index === activeIndex;
                return (
                  <li
                    key={`${place.name}-${place.lat}-${index}`}
                    id={`${inputId}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(place)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex items-start space-x-3 p-3.5 rounded-xl cursor-pointer transition-all text-left border ${
                      isSelected
                        ? 'bg-primary/15 dark:bg-primary/20 border-primary/50 text-text shadow-1'
                        : 'border-transparent text-text hover:bg-surface-2 dark:hover:bg-surface-2/80'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">{getCategoryIcon(place.category)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-[15.5px] truncate text-text">
                        {renderHighlightedMatch(place.name, value)}
                      </div>
                      <div className="text-[13.5px] text-text-secondary truncate mt-0.5">
                        {place.formatted || 'India'}
                      </div>
                    </div>
                  </li>
                );
              })
            ) : (
              <li className="p-4 text-center text-sm text-text-2 space-y-2.5">
                <div>
                  {isLoading ? 'Searching verified locations...' : `No pre-cached suggestions for "${value}".`}
                </div>
                {!isLoading && value.trim() && (
                  <button
                    type="button"
                    onClick={() => handleSelect({ name: value.trim(), formatted: value.trim(), lat: 0, lng: 0 })}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-sm font-bold transition shadow-1"
                  >
                    <span>Use "{value}" as destination</span>
                  </button>
                )}
              </li>
            )}
          </ul>
        </div>
      )}

      {error ? (
        <p className="text-[14px] font-medium text-danger animate-in fade-in duration-150">{error}</p>
      ) : helperText ? (
        <p className="text-[14px] text-text-3">{helperText}</p>
      ) : null}
    </div>
  );
};
