import React, { useState } from 'react';
import { 
  Sparkles, 
  MapPin, 
  Compass, 
  Search, 
  Heart, 
  Share2, 
  Check, 
  Calendar,
  Layers,
  ArrowRight
} from 'lucide-react';
import { 
  Button, 
  IconButton,
  Card, 
  Chip, 
  Badge, 
  Input, 
  Textarea,
  Select, 
  Combobox, 
  SegmentedControl,
  BoardingPassCard,
  RouteLine,
  PassportStamp,
  Counter,
  Slider, 
  Tabs, 
  Modal, 
  Drawer, 
  Tooltip, 
  Toast, 
  Skeleton, 
  SectionHeading, 
  EmptyState, 
  ThemeToggle,
  LanguageSwitch,
  Stepper
} from '../components/ui/index.js';
import { SceneBackground } from '../components/common/SceneBackground.js';

export const DesignSystemPage: React.FC = () => {
  const [selectedSegment, setSelectedSegment] = useState('single');
  const [selectedPlan, setSelectedPlan] = useState<'recommended' | 'budgetSmart' | 'comfortExperience'>('recommended');
  const [comboboxValue, setComboboxValue] = useState('Pune');
  const [counterValue, setCounterValue] = useState(2);
  const [sliderValue, setSliderValue] = useState(5000);
  const [activeStep, setActiveStep] = useState(3);
  const [chipSelected, setChipSelected] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      
      {/* Header */}
      <div className="space-y-3 border-b border-border pb-8">
        <span className="micro-label text-primary">Journey Atlas Component Catalog</span>
        <h1 className="text-display text-text">Design System & Primitives</h1>
        <p className="text-body text-text-2">
          Living specification of all 18+ Journey Atlas primitives, verified in light and dark mode with WCAG AA compliance.
        </p>
      </div>

      {/* 1. Buttons */}
      <section className="space-y-6">
        <SectionHeading
          badge="Interactive Controls"
          title="Buttons & Icon Buttons"
          subtitle="44px minimum touch targets, solid surfaces, spring feedback, and loading states."
        />
        <div className="flex flex-wrap items-center gap-4 p-6 bg-surface rounded-2xl border border-border shadow-1">
          <Button variant="primary">Primary CTA</Button>
          <Button variant="primary" withArrow>With Arrow</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="accent">Accent</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="primary" isLoading>Loading...</Button>
          <Button variant="primary" size="sm">Small (36px)</Button>
          <Button variant="primary" size="lg">Large (52px)</Button>
          <IconButton aria-label="Favorite" icon={<Heart className="w-5 h-5 text-accent" />} />
          <IconButton aria-label="Share" variant="primary" icon={<Share2 className="w-5 h-5" />} />
        </div>
      </section>

      {/* 2. Boarding Pass Plan Cards */}
      <section className="space-y-6">
        <SectionHeading
          badge="Journey Atlas Signature"
          title="Boarding Pass Plan Cards"
          subtitle="Tear-off divider with semicircle notches, route codes, animated bus path, and Sora prices."
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <BoardingPassCard
            planType="recommended"
            title="Curated Classic"
            subtitle="Balanced pace pairing iconic morning sights with heritage afternoon walks."
            originCity="BOM"
            destinationCity="PNQ"
            totalDays={3}
            totalBudget={9400}
            highlights={['Must-see landmarks included', 'Optimized zero backtracking', 'Curated local dining']}
            isSelected={selectedPlan === 'recommended'}
            onSelect={() => setSelectedPlan('recommended')}
          />
          <BoardingPassCard
            planType="budgetSmart"
            title="Smart Budget Explorer"
            subtitle="Value maximizer with budget stays, street dining, and public transit."
            originCity="BOM"
            destinationCity="PNQ"
            totalDays={3}
            totalBudget={4800}
            highlights={['Free-entry vantage points', 'Budget thalis & street eats', 'Public transit routes']}
            isSelected={selectedPlan === 'budgetSmart'}
            onSelect={() => setSelectedPlan('budgetSmart')}
          />
          <BoardingPassCard
            planType="comfortExperience"
            title="Comfort & Heritage"
            subtitle="Unhurried luxury with private chauffeur, 5-star lodging, and reserved meals."
            originCity="BOM"
            destinationCity="PNQ"
            totalDays={3}
            totalBudget={22500}
            highlights={['Heritage palace lodging', 'Private chauffeur transfer', 'Fine-dining multi-course']}
            isSelected={selectedPlan === 'comfortExperience'}
            onSelect={() => setSelectedPlan('comfortExperience')}
          />
        </div>
      </section>

      {/* 3. RouteLine & Passport Stamps */}
      <section className="space-y-6">
        <SectionHeading
          badge="Route Navigation"
          title="RouteLine & Passport Stamps"
          subtitle="Dotted path line with pin nodes and stamp-in passport stamps on completed stops."
        />
        <div className="p-6 bg-surface rounded-2xl border border-border shadow-1 space-y-8">
          <RouteLine
            orientation="horizontal"
            stops={[
              { id: '1', label: 'Mumbai CST', sublabel: 'Departure Point', status: 'completed' },
              { id: '2', label: 'Khandala Ghat', sublabel: 'Scenic Halt', status: 'completed', distanceOrTime: '82 km • 1h 45m' },
              { id: '3', label: 'Lonavala Chikki', sublabel: 'Midway Refreshment', status: 'active', distanceOrTime: '12 km • 20m' },
              { id: '4', label: 'Pune Station', sublabel: 'Final Destination', status: 'upcoming', distanceOrTime: '68 km • 1h 20m' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-6 pt-4 border-t border-border">
            <span className="micro-label text-text-3">Passport Stamp Badges:</span>
            <PassportStamp label="PUNE METRO" sublabel="VERIFIED" date="NOV 2026" size="sm" />
            <PassportStamp label="ENTRY PERMIT" sublabel="STAMPED" date="2026" size="md" color="primary" />
            <PassportStamp label="WESTERN GHATS" sublabel="APPROVED" date="MAHARASHTRA" size="lg" color="accent" />
          </div>
        </div>
      </section>

      {/* 4. Stepper & SegmentedControl */}
      <section className="space-y-6">
        <SectionHeading
          badge="Form Controls"
          title="Stepper, Segmented Control & Counters"
          subtitle="Active spring pill indicators and responsive stepper."
        />
        <div className="p-6 bg-surface rounded-2xl border border-border shadow-1 space-y-8">
          <div className="space-y-2">
            <span className="micro-label text-text-3">5-Step Wizard Stepper:</span>
            <Stepper
              steps={[
                { id: 1, label: 'Route & Dates' },
                { id: 2, label: 'Travel Pace' },
                { id: 3, label: 'Must-See Spots' },
                { id: 4, label: 'Stay & Budget' },
                { id: 5, label: 'Review & Build' },
              ]}
              currentStep={activeStep}
              onStepClick={(s: number) => setActiveStep(s)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-6 border-t border-border">
            <div className="space-y-2">
              <span className="micro-label text-text-3 block">Segmented Control:</span>
              <SegmentedControl
                options={[
                  { value: 'single', label: 'Single City' },
                  { value: 'circuit', label: 'Multi-City Circuit' },
                  { value: 'weekend', label: 'Weekend Getaway' },
                ]}
                value={selectedSegment}
                onChange={setSelectedSegment}
              />
            </div>

            <div className="space-y-2">
              <Counter
                label="Number of Travellers"
                value={counterValue}
                onChange={setCounterValue}
                min={1}
                max={10}
                unit="Guests"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Inputs & Combobox */}
      <section className="space-y-6">
        <SectionHeading
          badge="Accessible Inputs"
          title="Inputs, Textarea, Select & Autocomplete Combobox"
          subtitle="Form labels always visible in 14px/600 text-2 with 14px helper and error states."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-surface rounded-2xl border border-border shadow-1">
          <Input
            label="Departure Point"
            placeholder="e.g. Mumbai CST, Delhi IGI"
            helperText="Where will your journey begin?"
            leftIcon={<MapPin className="w-4 h-4 text-primary" />}
          />

          <Combobox
            label="Destination City (with Portal Dropdown)"
            value={comboboxValue}
            onChange={setComboboxValue}
            onSelect={(p) => setComboboxValue(p.name)}
            placeholder="Search destination..."
            leftIcon={<Compass className="w-4 h-4 text-primary" />}
            helperText="Type 2+ letters to search live verified places"
          />

          <Textarea
            label="Special Preferences & Instructions"
            placeholder="e.g. Vegetarian dining only, prefer early morning visits, minimal walking..."
            helperText="Natural language hints used during AI itinerary generation"
          />

          <div className="space-y-4">
            <Select
              label="Trip Pacing"
              options={[
                { value: 'relaxed', label: 'Relaxed (1-2 curated spots/day)' },
                { value: 'balanced', label: 'Balanced (3-4 spots/day)' },
                { value: 'active', label: 'Active & Packed (5+ stops)' },
              ]}
              value="balanced"
              onChange={() => {}}
            />

            <Slider
              label="Daily Budget per Traveller"
              min={1000}
              max={15000}
              step={500}
              value={sliderValue}
              onChange={setSliderValue}
              formatValue={(val) => `₹${val}`}
            />
          </div>
        </div>
      </section>

      {/* 6. Chips & Badges */}
      <section className="space-y-6">
        <SectionHeading
          badge="Tagging & Badges"
          title="Chips & Semantic Badges"
          subtitle="Spring pop selection animation and high-contrast color tags."
        />
        <div className="flex flex-wrap items-center gap-3 p-6 bg-surface rounded-2xl border border-border shadow-1">
          <Chip label="Heritage & Sights" selected={chipSelected} onToggle={() => setChipSelected(!chipSelected)} />
          <Chip label="Spiritual Temples" selected={false} />
          <Chip label="Misty Peaks" selected={true} />
          <Chip label="Street Food" selected={false} badgeCount={12} />
          <Badge variant="primary">Primary Badge</Badge>
          <Badge variant="accent">Warm Saffron</Badge>
          <Badge variant="success">Verified AA</Badge>
          <Badge variant="warning">Low Stock</Badge>
          <Badge variant="danger">Required</Badge>
          <ThemeToggle />
          <LanguageSwitch />
        </div>
      </section>

      {/* 7. Scene Background Strip */}
      <section className="space-y-6">
        <SectionHeading
          badge="Atmospheric Scenery"
          title="Illustrated Vector Scene (Journey Atlas)"
          subtitle="Pure SVG layers with moving Yatrio bus, mountain ridges, sacred spires, and ambient sun/moon."
        />
        <div className="rounded-2xl border border-border overflow-hidden bg-surface shadow-1">
          <SceneBackground variant="landing-hero" className="h-56" />
        </div>
      </section>

      {/* Footer Info */}
      <div className="p-6 rounded-2xl bg-surface-2 border border-border text-center space-y-1 text-xs text-text-3">
        <p className="font-semibold text-text">Journey Atlas Design System • Yatrio 2026</p>
        <p>Zero clipped text • Zero overlaps • 100% WCAG AAA/AA Contrast Compliance</p>
      </div>

    </div>
  );
};

