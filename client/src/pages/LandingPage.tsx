import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Compass,
  MapPin,
  CalendarDays,
  Users,
  Sparkles,
  ArrowRight,
  Mountain,
  Landmark,
  BedDouble,
  Utensils,
  Wallet,
  CloudSun,
  MessageCircle,
  BookOpen,
  Navigation,
  Quote,
  Tent,
  Waves,
  Languages,
  ChevronDown,
  Flame,
  Trees,
  Globe
} from 'lucide-react';
import { INITIAL_DESTINATIONS, INITIAL_EXPERIENCES } from '../data/mockData.js';
import { DestinationCard } from '../components/destination/DestinationCard.js';
import {
  Button,
  Card,
  Combobox,
  ComboboxPlace,
  Input,
  Select
} from '../components/ui/index.js';
import { fadeInUp, staggerContainer } from '../lib/motion.js';

const TRAVEL_QUOTES = [
  {
    quote: 'Travel is not just about reaching a destination. It\'s about discovering the world, one unforgettable moment at a time.',
    note: 'Yatrio Travel Journal • Mindful Exploration',
  },
  {
    quote: 'Collect moments, not just miles — every winding ghat and lantern-lit street holds a story waiting to be lived.',
    note: 'Curated Explorer\'s Note • Take the Scenic Route',
  },
  {
    quote: 'The best journeys pair smart, unhurried routes with the freedom to pause for sunset views and warm local chai.',
    note: 'Sahyadri & Heritage Trails • Travel Friendly Tip',
  },
  {
    quote: 'Some journeys change the way you see the world — plan gently, keep your curiosities wide, and travel with heart.',
    note: 'Yatrio Compass • Slow & Joyful Planning',
  },
];

const TRAVEL_NOTES = [
  { badge: 'Trail Tip', text: 'Visit forts & river ghats at sunrise for calm trails and golden light.' },
  { badge: 'Smart Budget', text: 'Mix heritage thalis with scenic local transport to travel twice as far.' },
  { badge: 'Pack Light', text: 'Check live Open-Meteo forecasts 48h prior for rain or ridge wind.' },
  { badge: 'Good Vibe', text: 'Keep one open afternoon slot per day for spontaneous cafés & markets.' },
];

const FEATURED_CORRIDORS = [
  {
    id: 'pune',
    title: 'Pune ↔ Mumbai Ghats',
    subtitle: 'Sahyadri tunnels, monsoon waterfalls, hill forts & coastal boulevards.',
    badge: 'Maharashtra Circuit',
    color: 'from-[#123D32]/85 via-[#15966A]/45',
    image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Pune&secondCity=Mumbai&circuit=true&days=3'
  },
  {
    id: 'varanasi',
    title: 'Varanasi Ganga Ghats',
    subtitle: 'Sunrise wooden boat rides, ancient temple corridors & evening Ganga Aarti.',
    badge: 'Sacred Rivers',
    color: 'from-[#FF914D]/85 via-[#123D32]/50',
    image: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Varanasi&days=3&style=Spiritual'
  },
  {
    id: 'goa',
    title: 'Goa Coastlines & Forts',
    subtitle: 'Golden coves, Portuguese sea bastions, spice farms & konkan seafood.',
    badge: 'Sun & Sea',
    color: 'from-[#46A9E8]/85 via-[#123D32]/45',
    image: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Goa&days=4&style=Adventure'
  },
  {
    id: 'manali',
    title: 'Manali Alpine Valley',
    subtitle: 'Snow-capped Himalayan passes, cedar forests & serene mountain villages.',
    badge: 'Alpine Peaks',
    color: 'from-[#20B8A5]/85 via-[#123D32]/45',
    image: 'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Manali&days=4&style=Nature'
  },
  {
    id: 'jaipur',
    title: 'Jaipur Pink Stone Havelis',
    subtitle: 'Hilltop Rajput forts, astronomical sundials & royal heritage architecture.',
    badge: 'Royal Heritage',
    color: 'from-[#F47769]/85 via-[#123D32]/45',
    image: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Jaipur&days=3&style=Spiritual'
  },
  {
    id: 'kerala',
    title: 'Munnar & Alleppey Backwaters',
    subtitle: 'Emerald tea slopes rolling down into palm-lined lagoon canals.',
    badge: 'Lush Backwaters',
    color: 'from-[#15966A]/85 via-[#123D32]/45',
    image: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=900&q=80',
    planQuery: '/planner?destination=Kerala%20(Munnar%20%26%20Backwaters)&days=4&style=Nature'
  }
];

const DISCOVERY_CATEGORIES = [
  { id: 'all', label: 'All Places', icon: Compass },
  { id: 'maharashtra', label: 'Maharashtra', icon: MapPin },
  { id: 'hill-station', label: 'Hill Stations', icon: Mountain },
  { id: 'beach', label: 'Beaches', icon: Waves },
  { id: 'spiritual', label: 'Spiritual', icon: Flame },
  { id: 'heritage', label: 'Historical', icon: Landmark },
  { id: 'adventure', label: 'Nature & Adventure', icon: Trees },
  { id: 'international', label: 'International', icon: Globe }
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [noteIdx, setNoteIdx] = useState(0);

  useEffect(() => {
    const quoteTimer = setInterval(() => {
      setQuoteIdx(prev => (prev + 1) % TRAVEL_QUOTES.length);
    }, 5500);
    const noteTimer = setInterval(() => {
      setNoteIdx(prev => (prev + 1) % TRAVEL_NOTES.length);
    }, 4200);
    return () => {
      clearInterval(quoteTimer);
      clearInterval(noteTimer);
    };
  }, []);

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultEndStr = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];

  // Hero working planner form state (opens real working /planner wizard)
  const [startingCity, setStartingCity] = useState('Pune');
  const [heroDestination, setHeroDestination] = useState('Matheran');
  const [heroCoords, setHeroCoords] = useState<{ lat: number; lng: number } | null>({ lat: 18.9902, lng: 73.27 });
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(defaultEndStr);
  const [travellers, setTravellers] = useState('2');
  const [budget, setBudget] = useState('12000');
  const [travelStyle, setTravelStyle] = useState('Nature & Scenic');

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const handleSelectDest = (place: ComboboxPlace) => {
    setHeroDestination(place.name);
    setHeroCoords({ lat: place.lat, lng: place.lng });
  };

  const computeDays = () => {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (!isNaN(s.getTime()) && !isNaN(e.getTime()) && e >= s) {
      return Math.max(1, Math.min(14, Math.ceil((e.getTime() - s.getTime()) / 86400000) + 1));
    }
    return 3;
  };

  const isBroadRegionQuery = (name: string) =>
    /\b(madhya pradesh|rajasthan|kerala|himachal pradesh|uttarakhand|uttar pradesh|maharashtra|karnataka|tamil nadu|gujarat|kashmir|ladakh)\b/i.test(
      (name || '').trim()
    );

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const days = computeDays();
    const params = new URLSearchParams({
      startingCity,
      destination: heroDestination,
      startDate,
      endDate,
      days: days.toString(),
      travellers,
      budget,
      style: travelStyle
    });
    if (isBroadRegionQuery(heroDestination)) {
      params.set('regional', 'true');
    }
    if (heroCoords) {
      params.set('lat', heroCoords.lat.toString());
      params.set('lng', heroCoords.lng.toString());
    }
    navigate(`/planner?${params.toString()}`);
  };

  const filteredDestinations = INITIAL_DESTINATIONS.filter(dest => {
    const tags = dest.tags.map(t => t.toLowerCase());
    const text = `${dest.name} ${dest.state} ${dest.description}`.toLowerCase();
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'maharashtra') return dest.state.toLowerCase().includes('maharashtra');
    if (selectedCategory === 'hill-station') return tags.some(t => t.includes('hill')) || text.includes('hill') || text.includes('mountain') || text.includes('alpine');
    if (selectedCategory === 'beach') return tags.some(t => t.includes('beach') || t.includes('sea'));
    if (selectedCategory === 'spiritual') return tags.some(t => t.includes('spiritual') || t.includes('sacred'));
    if (selectedCategory === 'heritage') return tags.some(t => t.includes('heritage') || t.includes('architecture') || t.includes('royal'));
    if (selectedCategory === 'adventure') return tags.some(t => t.includes('adventure') || t.includes('nature'));
    if (selectedCategory === 'international') return dest.state.toLowerCase().includes('international') || ['Tokyo', 'London', 'Paris', 'Kathmandu', 'Bangkok'].includes(dest.name);
    return true;
  }).slice(0, 8);

  const faqs = [
    {
      q: 'What makes Yatrio different from static travel blogs?',
      a: 'Yatrio creates 3 personalized, coordinate-verified itineraries (Recommended Journey, Smart Budget Journey, and Comfort & Heritage Journey) in seconds using real Open-Meteo weather, Geoapify & OpenStreetMap data, and Google Gemini.'
    },
    {
      q: 'How does "Your Journey, Your Rules." customization work?',
      a: 'Inside any generated itinerary, type changes in English, Hindi, or Marathi — or tap quick refinements like extending a day, adding nearby spots, relaxing the pace, or lowering budget. Every route and cost updates automatically.'
    },
    {
      q: 'Can I plan group trips with friends?',
      a: 'Yes! Pick group size in the planner, invite friends with a single shareable summary & per-person cost split, or manage group voting in the Plan With Friends tab under My Trips.'
    },
    {
      q: 'Are there any hidden booking commissions or fake reviews?',
      a: 'No. Yatrio is 100% free and commission-free, displaying real destination data, transparent budget estimates, and honest external hotel search links without fabricated ratings.'
    }
  ];

  return (
    <div className="space-y-20 pb-12">
      {/* ================= 1. IMMERSIVE PHOTOGRAPHY HERO & PLANNER PANEL ================= */}
      <section className="relative overflow-hidden bg-[#091F1A] text-white">
        {/* Background Travel Photography + Luxury Editorial Atmospheric Overlay */}
        <div className="absolute inset-0">
          <img
            src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80"
            alt="Scenic mountain valley at golden hour"
            className="w-full h-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#081F1A]/95 via-[#0C352B]/80 to-[#0B6656]/60" />
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#C4542A]/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 left-1/3 w-96 h-96 rounded-full bg-[#1D72B8]/20 blur-3xl pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy & Layered Photography Preview */}
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="lg:col-span-6 space-y-6"
            >
              {/* Auto-rotating Travel-Friendly Note Ticker */}
              <motion.div variants={fadeInUp} className="min-h-[44px] flex items-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={noteIdx}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    transition={{ duration: 0.35 }}
                    className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-sm sm:text-[15px] font-semibold text-white shadow-sm"
                  >
                    <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#EA9C3E] to-[#F4D078] text-[#12211C] font-extrabold text-xs uppercase tracking-wider shrink-0">
                      {TRAVEL_NOTES[noteIdx].badge}
                    </span>
                    <span className="text-white/95 line-clamp-1">{TRAVEL_NOTES[noteIdx].text}</span>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              <motion.h1 variants={fadeInUp} className="text-[42px] sm:text-[56px] lg:text-[64px] font-bold font-display text-white tracking-tight leading-[1.06]">
                Your Next Adventure{' '}
                <span className="bg-gradient-to-r from-[#F4D078] via-[#EA9C3E] to-[#F4D078] bg-clip-text text-transparent">
                  Starts Here.
                </span>
              </motion.h1>

              <motion.p variants={fadeInUp} className="text-base sm:text-[18px] text-white/90 leading-relaxed max-w-xl">
                Discover extraordinary places, plan unforgettable journeys, and let AI turn your travel dreams into reality.
              </motion.p>

              {/* Auto-Changing Editorial Travel Quote */}
              <motion.blockquote
                variants={fadeInUp}
                onClick={() => setQuoteIdx(prev => (prev + 1) % TRAVEL_QUOTES.length)}
                title="Click to read next travel quote"
                className="cursor-pointer p-4 sm:p-5 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 hover:border-[#FFC857]/60 transition-colors space-y-2.5"
              >
                <div className="flex items-start gap-3 min-h-[76px]">
                  <Quote className="w-6 h-6 text-[#FFC857] shrink-0 mt-0.5" />
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={quoteIdx}
                      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                      className="space-y-1.5"
                    >
                      <p className="font-quote italic text-base sm:text-[18px] text-white leading-relaxed">
                        "{TRAVEL_QUOTES[quoteIdx].quote}"
                      </p>
                      <footer className="text-[13px] font-semibold uppercase tracking-wider text-[#F4D078]">
                        {TRAVEL_QUOTES[quoteIdx].note}
                      </footer>
                    </motion.div>
                  </AnimatePresence>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    {TRAVEL_QUOTES.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Show travel quote ${i + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuoteIdx(i);
                        }}
                        className={`h-2 rounded-full transition-all ${
                          quoteIdx === i ? 'w-7 bg-[#F4D078]' : 'w-2 bg-white/35 hover:bg-white/65'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs sm:text-[13px] text-white/80 font-medium">Auto-updating travel quotes</span>
                </div>
              </motion.blockquote>

              {/* Primary & Secondary CTAs */}
              <motion.div variants={fadeInUp} className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to="/planner">
                  <Button variant="accent" size="lg" withArrow className="rounded-2xl bg-[#C4542A] hover:bg-[#A6411D] text-white border-0 shadow-3 px-7">
                    <span>Plan Your Trip</span>
                  </Button>
                </Link>
                <Link to="/explore-plan">
                  <Button variant="outline" size="lg" className="rounded-2xl !bg-[#0C2E25]/85 hover:!bg-[#0C2E25] !text-white !border-[#F4D078]/65 backdrop-blur-md">
                    <Globe className="w-5 h-5 text-[#F4D078]" />
                    <span>Explore & Plan Earth</span>
                  </Button>
                </Link>
              </motion.div>

              {/* Floating Destination Preview Cards */}
              <motion.div variants={fadeInUp} className="grid grid-cols-3 gap-3 pt-4">
                {[
                  { name: 'Matheran', tag: 'Hill Trails', img: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=400&q=80', badge: 'bg-[#0D7658]' },
                  { name: 'Varanasi', tag: 'Sacred Ghats', img: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=400&q=80', badge: 'bg-[#C4542A]' },
                  { name: 'Goa', tag: 'Sun & Sea', img: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=400&q=80', badge: 'bg-[#1D72B8]' }
                ].map((item, idx) => (
                  <motion.div
                    key={item.name}
                    animate={reducedMotion ? undefined : { y: [0, -6, 0] }}
                    transition={reducedMotion ? undefined : { duration: 4.2 + idx * 0.6, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={reducedMotion ? undefined : { y: -8, scale: 1.03 }}
                    onClick={() => navigate(`/planner?destination=${encodeURIComponent(item.name)}`)}
                    className="cursor-pointer group relative h-28 sm:h-32 rounded-2xl overflow-hidden border border-white/35 shadow-2"
                  >
                    <img src={item.img} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <span className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-xs font-bold text-white ${item.badge}`}>
                      {item.tag}
                    </span>
                    <span className="absolute bottom-2.5 left-3 font-display font-bold text-base text-white">
                      {item.name}
                    </span>
                  </motion.div>
                ))}
              </motion.div>
            </motion.div>

            {/* Right Interactive Trip Planning Panel */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15 }}
              className="lg:col-span-6"
            >
              <div className="bg-surface text-text rounded-3xl p-6 sm:p-8 shadow-3 border-2 border-border space-y-5">
                <div className="flex items-center justify-between border-b border-border pb-4 gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[13px] font-bold uppercase tracking-wider text-primary">
                        Interactive Trip Builder
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/12 text-primary border border-primary/25">
                        {computeDays()} {computeDays() === 1 ? 'Day' : 'Days'} • Smart Clustered
                      </span>
                    </div>
                    <h2 className="text-[26px] sm:text-[28px] font-bold font-display text-text">
                      Build Your Personalized Plan
                    </h2>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0D7658] to-[#1D72B8] text-white flex items-center justify-center shadow-1 shrink-0">
                    <Navigation className="w-5 h-5" />
                  </div>
                </div>

                {/* Quick Destination & Regional Circuit Presets */}
                <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick destination picks">
                  <span className="text-xs font-bold text-text-secondary mr-1">Quick Pick:</span>
                  {[
                    { name: 'Matheran', lat: 18.9902, lng: 73.27 },
                    { name: 'Alibag', lat: 18.6414, lng: 72.8722 },
                    { name: 'Bhopal', lat: 23.2599, lng: 77.4126 },
                    { name: 'Madhya Pradesh', lat: 23.4733, lng: 77.9479, tag: 'Region' },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
                    { name: 'Varanasi', lat: 25.3176, lng: 82.9739 }
                  ].map((preset) => {
                    const active = heroDestination.trim().toLowerCase() === preset.name.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setHeroDestination(preset.name);
                          setHeroCoords({ lat: preset.lat, lng: preset.lng });
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all inline-flex items-center gap-1 ${
                          active
                            ? 'bg-primary text-on-primary border-primary shadow-1'
                            : 'bg-surface-2 text-text-secondary border-border hover:border-primary/40 hover:text-text'
                        }`}
                      >
                        <span>{preset.name}</span>
                        {preset.tag && (
                          <span className={`text-[10px] px-1.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'}`}>
                            {preset.tag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleHeroSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Combobox
                      label="Starting Location"
                      value={startingCity}
                      onChange={setStartingCity}
                      onSelect={(p) => setStartingCity(p.name)}
                      placeholder="e.g. Pune, Mumbai, Delhi"
                      leftIcon={<Navigation className="w-4 h-4 text-[#2594DC]" />}
                    />
                    <Combobox
                      label="Destination"
                      value={heroDestination}
                      onChange={(val) => {
                        setHeroDestination(val);
                        setHeroCoords(null);
                      }}
                      onSelect={handleSelectDest}
                      placeholder="e.g. Matheran, Varanasi, Goa"
                      leftIcon={<MapPin className="w-4 h-4 text-[#E85D22]" />}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      type="date"
                      label="Start Date"
                      value={startDate}
                      min={todayStr}
                      onChange={(e) => setStartDate(e.target.value)}
                      leftIcon={<CalendarDays className="w-4 h-4 text-[#0F8E63]" />}
                    />
                    <Input
                      type="date"
                      label="End Date"
                      value={endDate}
                      min={startDate || todayStr}
                      onChange={(e) => setEndDate(e.target.value)}
                      leftIcon={<CalendarDays className="w-4 h-4 text-[#0DB09F]" />}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Select
                      label="Travellers"
                      value={travellers}
                      onChange={(e) => setTravellers(e.target.value)}
                      options={[
                        { value: '1', label: '1 Solo' },
                        { value: '2', label: '2 Couple' },
                        { value: '4', label: '4 Friends' },
                        { value: '6', label: '6 Family / Group' }
                      ]}
                    />

                    <Input
                      type="number"
                      step={500}
                      min={1000}
                      label="Budget (INR)"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      leftIcon={<Wallet className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />}
                    />

                    <div className="sm:col-span-2">
                      <Select
                        label="Travel Style"
                        value={travelStyle}
                        onChange={(e) => setTravelStyle(e.target.value)}
                        options={[
                          { value: 'Nature & Scenic', label: 'Nature & Scenic' },
                          { value: 'Adventure & Trails', label: 'Adventure & Trails' },
                          { value: 'Spiritual & Heritage', label: 'Spiritual & Heritage' },
                          { value: 'Food & Local Culture', label: 'Food & Local Culture' },
                          { value: 'Relaxed & Leisure', label: 'Relaxed & Leisure' }
                        ]}
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    withArrow
                    className="w-full rounded-2xl bg-gradient-to-r from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] dark:from-[#26BE8E] dark:to-[#2DD4BF] text-white dark:text-[#091612] border-0 shadow-2 hover:shadow-glow-primary text-[16.5px]"
                  >
                    <Sparkles className="w-5 h-5 text-[#FCD34D] dark:text-[#091612]" />
                    <span>Open Planner & Generate 3 Plans ({computeDays()} Days)</span>
                  </Button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-border text-sm text-text-secondary">
                  <Link
                    to={`/explore?q=${encodeURIComponent(heroDestination || 'Matheran')}`}
                    className="font-bold text-text hover:text-primary inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Compass className="w-4 h-4 text-primary" />
                    <span>Explore All Spots First</span>
                  </Link>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to={`/planner?circuit=true&destination=${encodeURIComponent(heroDestination || 'Pune')}`}
                      className="font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Multi-City</span>
                    </Link>
                    <Link to="/my-trips?tab=group" className="font-bold text-primary hover:underline inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>Plan with Friends</span>
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================= 1.5 EXPLORE & PLAN: INTERACTIVE EARTH DASHBOARD CARD ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" aria-label="Explore and Plan">
        <div
          className="relative overflow-hidden rounded-3xl border-2 border-primary/25 bg-gradient-to-br from-[#F1FAF5] via-[#FFF9F0] to-[#FEF0E6] dark:from-[#132924] dark:via-[#172422] dark:to-[#241E19] p-6 sm:p-8 lg:p-10 shadow-2"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 text-primary text-[13px] font-bold uppercase tracking-wider border border-primary/25">
                  <Globe className="w-4 h-4" />
                  <span>Interactive 3D Earth</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF914D]/15 text-[#B45309] dark:text-[#FDBA74] text-xs font-bold border border-[#FF914D]/30">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Open-Source Globe Discovery</span>
                </span>
              </div>

              <h2 className="text-h2 font-display text-text">
                Explore & Plan
              </h2>
              <p className="text-base sm:text-[17.5px] text-text-secondary max-w-2xl leading-relaxed">
                Not sure where to travel? Explore the world, discover incredible destinations and let Yatrio create your journey.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs sm:text-[13px] font-semibold text-text-secondary">
                {['Kashmir Valley', 'Kerala Backwaters', 'Maharashtra & Pune', 'France & Provence', 'Tokyo, Japan'].map((tag) => (
                  <span key={tag} className="px-3 py-1 rounded-full bg-surface/90 dark:bg-surface-2 border border-border">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link to="/explore-plan">
                  <Button variant="primary" size="lg" withArrow className="rounded-2xl shadow-glow-primary px-7">
                    <Globe className="w-5 h-5" />
                    <span>Explore Now</span>
                  </Button>
                </Link>
                <Link to="/explore">
                  <Button variant="outline" size="lg" className="rounded-2xl">
                    <Compass className="w-5 h-5 text-primary" />
                    <span>Browse Curated Guides</span>
                  </Button>
                </Link>
              </div>
            </div>

            {/* Atmospheric Globe Visual Motif */}
            <div className="lg:col-span-4 flex items-center justify-center">
              <Link
                to="/explore-plan"
                aria-label="Open Explore & Plan Interactive Globe"
                className="group relative w-52 h-52 sm:w-60 sm:h-60 rounded-full flex items-center justify-center bg-gradient-to-br from-[#0D7658] via-[#15966A] to-[#20B8A5] p-1 shadow-3 transition-transform duration-300 hover:scale-105"
              >
                <div className="w-full h-full rounded-full bg-gradient-to-br from-[#0B2D26] via-[#115043] to-[#1D72B8] relative overflow-hidden flex items-center justify-center">
                  {/* Orbital Atmosphere Rings */}
                  <motion.div
                    animate={reducedMotion ? undefined : { rotate: 360 }}
                    transition={reducedMotion ? undefined : { duration: 28, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-3 rounded-full border border-dashed border-white/30"
                  />
                  <svg viewBox="0 0 120 120" className="w-40 h-40 text-emerald-200/80" fill="none">
                    <circle cx="60" cy="60" r="46" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
                    <ellipse cx="60" cy="60" rx="22" ry="46" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" />
                    <path d="M16 48H104M16 72H104" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
                    <path d="M40 34C48 28 58 32 62 40C66 48 56 54 48 52C40 50 36 40 40 34Z" fill="#34D399" fillOpacity="0.55" />
                    <path d="M68 42C78 38 88 46 86 58C84 68 72 74 64 68C58 64 62 46 68 42Z" fill="#6EE7B7" fillOpacity="0.55" />
                    <path d="M38 66C46 62 56 70 54 80C52 88 40 88 34 80C30 74 34 68 38 66Z" fill="#FBBF24" fillOpacity="0.45" />
                  </svg>
                  <div className="absolute top-9 right-10 w-3.5 h-3.5 rounded-full bg-[#FF914D] ring-4 ring-[#FF914D]/35 animate-pulse" />
                  <div className="absolute bottom-12 left-11 w-3 h-3 rounded-full bg-[#26BE8E] ring-4 ring-[#26BE8E]/35" />
                  <span className="absolute bottom-4 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold text-white border border-white/25 group-hover:bg-white/25 transition-colors">
                    Spin Globe →
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. EXPLORE DESTINATIONS SECTION ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 text-primary text-[13px] font-bold uppercase tracking-wider border border-primary/20">
              <Compass className="w-4 h-4" />
              <span>Explore Destinations</span>
            </span>
            <h2 className="text-h2 font-display text-text">
              Every Destination Has a Story. Let's Find Yours.
            </h2>
            <p className="text-base sm:text-[17px] text-text-secondary max-w-2xl leading-relaxed">
              Browse hill stations across Maharashtra, spiritual riverfront hubs, sun-soaked beaches, and iconic cities around the world.
            </p>
          </div>

          <Link to="/explore">
            <Button variant="outline" size="md" withArrow className="rounded-2xl">
              <span>Full Explorer & Live Map</span>
            </Button>
          </Link>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-2 no-scrollbar">
          {DISCOVERY_CATEGORIES.map(cat => {
            const CatIcon = cat.icon;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-5 py-2.5 rounded-full text-[15px] whitespace-nowrap border-2 flex items-center gap-2 transition-all ${
                  active
                    ? 'bg-primary text-on-primary border-primary font-bold shadow-glow-primary'
                    : 'bg-surface text-text-secondary border-border hover:border-border-strong hover:bg-surface-2 hover:text-text font-semibold'
                }`}
              >
                <CatIcon className={`w-4 h-4 ${active ? 'text-on-primary' : 'text-primary'}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Destination Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredDestinations.map(dest => (
            <DestinationCard key={dest.id} destination={dest} />
          ))}
        </div>
      </section>

      {/* ================= 3. FEATURED TRAVEL CORRIDORS ================= */}
      <section className="py-14 bg-cream border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-accent/15 text-accent text-[13px] font-bold uppercase tracking-wider border border-accent/20">
                <Navigation className="w-4 h-4" />
                <span>Featured Travel Corridors</span>
              </span>
              <h2 className="text-h2 font-display text-text">
                Collect Moments, Not Just Miles.
              </h2>
              <p className="text-base sm:text-[17px] text-text-secondary max-w-2xl leading-relaxed">
                Curated scenic routes designed around natural light, regional culture, and zero wasted transit hours.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURED_CORRIDORS.map(corridor => (
              <motion.div
                key={corridor.id}
                whileHover={{ y: -5 }}
                className="group relative h-72 rounded-3xl overflow-hidden border border-border shadow-2"
              >
                <img
                  src={corridor.image}
                  alt={corridor.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
                <div className={`absolute inset-0 bg-gradient-to-t ${corridor.color} to-black/15`} />
                <div className="absolute inset-0 p-6 flex flex-col justify-between text-white">
                  <span className="self-start px-3 py-1 rounded-full text-xs font-bold bg-white/20 backdrop-blur-md border border-white/25">
                    {corridor.badge}
                  </span>

                  <div className="space-y-3">
                    <h3 className="text-2xl font-bold font-display text-white">
                      {corridor.title}
                    </h3>
                    <p className="text-sm text-white/90 leading-relaxed line-clamp-2">
                      {corridor.subtitle}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        to={corridor.planQuery}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC857] hover:bg-[#ffbe3b] text-[#172B26] text-xs font-bold shadow-1 transition-colors"
                      >
                        <span>Plan Corridor</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        to={`/destinations/${corridor.id}`}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold backdrop-blur-md transition-colors"
                      >
                        <span>Guide</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= 4. ALL FEATURES SHOWCASE (COLOURFUL BENTO) ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-info/15 text-info text-[13px] font-bold uppercase tracking-wider border border-info/25">
            <Sparkles className="w-4 h-4" />
            <span>Complete Travel Companion</span>
          </span>
          <h2 className="text-h2 font-display text-text">
            Less Planning Stress. More Unforgettable Experiences.
          </h2>
          <p className="text-base sm:text-[17px] text-text-secondary leading-relaxed">
            Every tool a traveller needs — connected seamlessly in one calm, refined workspace.
          </p>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {/* Card 1: Your Journey, Your Rules (Multilingual AI Customization) */}
          <motion.div variants={fadeInUp}>
              <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#0F8E63] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0F8E63] to-[#0E3B2F] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <Languages className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">Your Journey, Your Rules.</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  Tell your AI companion what to adjust in English, Hindi (हिंदी), or Marathi (मराठी) — reorder stops, relax a day, or shrink travel time.
                </p>
              </div>
              <Link to="/planner" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F8E63] dark:text-[#22C58E] hover:underline">
                <span>Try AI Customization</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          </motion.div>

          {/* Card 2: Smart Budget Calculator */}
          <motion.div variants={fadeInUp}>
            <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#EAA30E] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#EA580C] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <Wallet className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">Colourful Budget Clarity</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  See per-person splits, daily averages, transport, stay, food, and safety buffer in real time with CSV export.
                </p>
              </div>
              <Link to="/budget" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#D97706] dark:text-[#FBBF24] hover:underline">
                <span>Open Budget Planner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          </motion.div>

          {/* Card 3: Hotels & Stays */}
          <motion.div variants={fadeInUp}>
            <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#2594DC] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2594DC] to-[#0DB09F] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <BedDouble className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">Accommodation Guide</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  Explore real stays, guesthouses, and boutique properties matched to your itinerary area with transparent estimates.
                </p>
              </div>
              <Link to="/stay-food?mode=hotels" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2594DC] dark:text-[#60BAF5] hover:underline">
                <span>Browse Stays</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          </motion.div>

          {/* Card 4: Food & Cafes */}
          <motion.div variants={fadeInUp}>
            <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#E85D22] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#E85D22] to-[#EB5E52] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <Utensils className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">Food & Cafe Curations</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  Discover iconic local regional dishes, street specialties, vegetarian-friendly spots, and scenic cafes near your stops.
                </p>
              </div>
              <Link to="/stay-food?mode=food" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#E85D22] dark:text-[#FF8E4F] hover:underline">
                <span>Explore Food & Cafes</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          </motion.div>

          {/* Card 5: Weather & Travel Preparation */}
          <motion.div variants={fadeInUp}>
            <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#0DB09F] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0DB09F] to-[#0F8E63] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <CloudSun className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">Weather & Packing Readiness</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  Check real-time Open-Meteo temperatures, wind, humidity, and smart weather-aware packing advice before departure.
                </p>
              </div>
              <Link to="/destinations/matheran" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0DB09F] dark:text-[#2DD4BF] hover:underline">
                <span>View Weather Guide</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          </motion.div>

          {/* Card 6: AI Companion & Friends */}
          <motion.div variants={fadeInUp}>
            <Card variant="interactive" padding="lg" className="h-full border-t-4 border-t-[#EB5E52] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#EB5E52] to-[#E85D22] ring-1 ring-white/15 text-white flex items-center justify-center shadow-md">
                <MessageCircle className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold font-display text-text">AI Travel Assistant & Friends</h3>
                <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                  Chat live for instant destination tips, or collaborate with friends using shareable invites, activity voting, and saved trips.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('yatrio:open-chatbot'))}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#EB5E52] dark:text-[#F7897D] hover:underline"
                >
                  <span>Open AI Chat</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <Link to="/my-trips?tab=group" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
                  <span>Friends Hub</span>
                </Link>
              </div>
            </Card>
          </motion.div>
        </motion.div>
      </section>

      {/* ================= 5. TRAVELLER STORIES PREVIEW ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-accent/15 text-accent text-[13px] font-bold uppercase tracking-wider border border-accent/20">
              <BookOpen className="w-4 h-4" />
              <span>Travel Stories & Advice</span>
            </span>
            <h2 className="text-h2 font-display text-text">
              Some Journeys Change the Way You See the World.
            </h2>
          </div>
          <Link to="/experiences">
            <Button variant="outline" size="md" withArrow className="rounded-2xl">
              <span>Read All Stories</span>
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {INITIAL_EXPERIENCES.slice(0, 2).map(exp => (
            <Card key={exp.id} variant="surface" padding="lg" className="border-border space-y-4 hover:shadow-2 transition-shadow">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={exp.userAvatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80'}
                    alt={exp.userName}
                    className="w-12 h-12 rounded-full object-cover border border-border"
                  />
                  <div>
                    <strong className="text-lg font-bold text-text block">{exp.userName}</strong>
                    <span className="text-sm text-text-muted">{exp.destination} • {exp.tripMonth} {exp.tripYear}</span>
                  </div>
                </div>
                <span className="px-3.5 py-1 rounded-full bg-primary/15 text-primary text-sm font-bold border border-primary/20">
                  ₹{exp.spendingInINR.toLocaleString('en-IN')} spent
                </span>
              </div>
              <p className="text-base text-text-secondary leading-relaxed line-clamp-3">
                "{exp.originalText}"
              </p>
              <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-sm font-bold text-primary">
                <span>Highlight: {exp.attractionVisited}</span>
                <Link to="/experiences" className="hover:underline">Read experience →</Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* ================= 6. COMPACT FAQ & FINAL CALL TO ACTION ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-3xl mx-auto space-y-4">
          <h3 className="text-2xl sm:text-3xl font-bold font-display text-text text-center">
            Frequently Asked Questions
          </h3>
          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <Card key={idx} variant="surface" padding="none" className="border-border overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full text-left p-5 flex items-center justify-between gap-4 font-bold text-base text-text"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`w-5 h-5 text-text-muted transition-transform shrink-0 ${isOpen ? 'rotate-180 text-primary' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-sm sm:text-base text-text-secondary leading-relaxed border-t border-border-subtle pt-3">
                      {faq.a}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>

        {/* Vibrant Final CTA Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0E3B2F] via-[#0F8E63] to-[#0DB09F] text-white p-8 sm:p-12 text-center space-y-5 shadow-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 text-[#FBBF24] text-xs font-bold uppercase tracking-wider">
            Find Your Escape. Discover Your Story.
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold font-display text-white">
            Ready to Plan Your Journey?
          </h2>
          <p className="text-base sm:text-lg text-white/90 max-w-2xl mx-auto">
            Synthesize 3 tailored itineraries with verified attractions, route maps, weather forecasts, and custom budgets in seconds.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/planner">
              <Button variant="accent" size="lg" withArrow className="rounded-2xl bg-[#E85D22] hover:bg-[#CC4C15] text-white border-0 shadow-2">
                <span>Plan Your Trip</span>
              </Button>
            </Link>
            <Link to="/explore">
              <Button variant="outline" size="lg" className="rounded-2xl !bg-white/15 hover:!bg-white/25 !text-white !border-white/35 backdrop-blur-md">
                <span>Explore Destinations</span>
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
