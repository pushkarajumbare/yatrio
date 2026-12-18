import React, { useEffect, useState, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type SceneVariant = 
  | 'hero'
  | 'landing-hero'
  | 'planner'
  | 'itinerary'
  | 'explore'
  | 'dashboard'
  | 'footer'
  | 'empty';

export interface SceneBackgroundProps {
  variant?: SceneVariant;
  className?: string;
  step?: number; // 1 to 5 for planner
  planType?: 'recommended' | 'budgetSmart' | 'comfortExperience';
  category?: 'mountains' | 'ghats' | 'backwaters' | 'coast' | 'desert' | 'heritage';
  interactive?: boolean;
}

export const SceneBackground: React.FC<SceneBackgroundProps> = ({
  variant = 'hero',
  className = '',
  step = 1,
  planType = 'recommended',
  category = 'mountains',
  interactive = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [isInView, setIsInView] = useState(true);

  // Pause motion when browser tab is inactive to preserve battery & CPU
  useEffect(() => {
    const handleVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Pause motion when scrolled off-screen via IntersectionObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const shouldAnimate = !prefersReducedMotion && isTabVisible && isInView && interactive;

  // Normalized variant (handle 'hero' and legacy 'landing-hero')
  const activeVariant = variant === 'landing-hero' ? 'hero' : variant;

  // Planner step sun Y offset (Step 1 sunrise -> Step 3 midday -> Step 5 sunset)
  const getSunOffset = () => {
    if (activeVariant !== 'planner') return { cx: 780, cy: 110, r: 42 };
    if (step <= 1) return { cx: 720, cy: 155, r: 46 }; // Sunrise
    if (step === 2) return { cx: 750, cy: 115, r: 44 }; // Morning
    if (step === 3) return { cx: 800, cy: 65, r: 42 };  // Midday
    if (step === 4) return { cx: 850, cy: 115, r: 46 }; // Afternoon
    if (step >= 5) return { cx: 890, cy: 155, r: 50 };  // Sunset
    return { cx: 890, cy: 155, r: 50 };
  };

  const sunCoords = getSunOffset();

  // Dynamic sky stops for planner progression (sunrise, midday, sunset)
  const getPlannerSkyStops = () => {
    if (activeVariant !== 'planner') return null;
    if (step <= 1) {
      // Warm sunrise: soft peach to golden amber
      return {
        top: '#FFF7ED',
        bottom: '#FED7AA',
        mist: 'var(--scene-mist)'
      };
    }
    if (step === 3) {
      // Clear midday: bright sky top with warm sunlight
      return {
        top: '#F0FDFA',
        bottom: '#CCFBF1',
        mist: 'var(--scene-mist)'
      };
    }
    if (step >= 5) {
      // Sunset: rich twilight amber and saffron
      return {
        top: '#FDF2E9',
        bottom: '#FB923C',
        mist: 'var(--scene-mist)'
      };
    }
    return null;
  };

  const plannerSky = getPlannerSkyStops();

  // Plan tint override styles for Itinerary header (Classic teal, Budget amber, Comfort indigo)
  const getPlanTint = () => {
    if (activeVariant !== 'itinerary') return {};
    if (planType === 'recommended') {
      return {
        '--scene-ridge-1': '#C2EAE5',
        '--scene-ridge-2': '#86D2C9',
        '--scene-ridge-3': '#2A9D8F',
        '--scene-ridge-4': '#0B6E66',
        '--scene-bus': '#0B6E66',
      } as React.CSSProperties;
    }
    if (planType === 'budgetSmart') {
      return {
        '--scene-ridge-1': '#FDE8BA',
        '--scene-ridge-2': '#F6C065',
        '--scene-ridge-3': '#D97706',
        '--scene-ridge-4': '#92400E',
        '--scene-bus': '#D97706',
      } as React.CSSProperties;
    }
    if (planType === 'comfortExperience') {
      return {
        '--scene-ridge-1': '#DDD6FE',
        '--scene-ridge-2': '#A78BFA',
        '--scene-ridge-3': '#6366F1',
        '--scene-ridge-4': '#4338CA',
        '--scene-bus': '#6366F1',
      } as React.CSSProperties;
    }
    return {};
  };

  // Height and aspect ratio adjustments per variant
  const getContainerHeight = () => {
    switch (activeVariant) {
      case 'hero':
        return 'h-[480px] sm:h-[560px] md:h-[640px]';
      case 'planner':
        return 'h-48 sm:h-56';
      case 'itinerary':
        return 'h-52 sm:h-64';
      case 'explore':
      case 'dashboard':
        return 'h-40 sm:h-48';
      case 'footer':
        return 'h-36 sm:h-44';
      case 'empty':
        return 'h-48 sm:h-64 max-w-lg mx-auto';
      default:
        return 'h-64';
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden select-none pointer-events-none scene-transition ${getContainerHeight()} ${className}`}
      style={getPlanTint()}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 480"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full transition-opacity duration-300"
      >
        <defs>
          {/* ================= Sky Gradient Defs ================= */}
          <linearGradient id={`skyGrad-${activeVariant}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={plannerSky ? plannerSky.top : 'var(--scene-sky-top)'} />
            <stop offset="65%" stopColor={plannerSky ? plannerSky.bottom : 'var(--scene-sky-bottom)'} />
            <stop offset="100%" stopColor={plannerSky ? plannerSky.mist : 'var(--scene-mist)'} />
          </linearGradient>

          {/* ================= River / Water Gradient Defs ================= */}
          <linearGradient id={`waterGrad-${activeVariant}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--scene-ridge-3)" stopOpacity="0.4" />
            <stop offset="50%" stopColor="var(--scene-ridge-4)" stopOpacity="0.65" />
            <stop offset="100%" stopColor="var(--scene-sky-bottom)" stopOpacity="0.3" />
          </linearGradient>

          {/* ================= Temple Silhouette Symbol (Nagara Shikhara) ================= */}
          <g id="temple-shikhara">
            {/* Main Spire (Nagara style curve) */}
            <path d="M20 0 C25 25 35 60 38 90 L2 90 C5 60 15 25 20 0 Z" fill="currentColor" />
            {/* Kalasha & Amalaka at summit */}
            <circle cx="20" cy="-4" r="3.5" fill="var(--scene-glow)" />
            <ellipse cx="20" cy="-1" rx="5" ry="2" fill="currentColor" />
            {/* Mandapa roof tier */}
            <path d="M-10 90 L50 90 L42 120 L-2 120 Z" fill="currentColor" />
            {/* Sanctum pillar base */}
            <rect x="-8" y="120" width="56" height="30" fill="currentColor" />
            {/* Inner sanctum archway warm glow */}
            <path d="M12 150 C12 136 28 136 28 150 Z" fill="var(--scene-glow)" opacity="0.9" />
          </g>

          {/* ================= Fort Ramparts & Bastion Symbol (Sinhagad / Hill Fort) ================= */}
          <g id="fort-bastion">
            {/* Stone Bastion Tower */}
            <rect x="0" y="20" width="45" height="70" rx="2" fill="currentColor" />
            {/* Battlements & Crenellations */}
            <rect x="-2" y="12" width="10" height="10" rx="1" fill="currentColor" />
            <rect x="12" y="12" width="10" height="10" rx="1" fill="currentColor" />
            <rect x="26" y="12" width="10" height="10" rx="1" fill="currentColor" />
            <rect x="38" y="12" width="9" height="10" rx="1" fill="currentColor" />
            {/* Watchtower Arched Window */}
            <path d="M17 38 C17 32 28 32 28 38 L28 48 L17 48 Z" fill="var(--scene-sky-top)" opacity="0.75" />
            {/* Stone Rampart Wall to Right */}
            <path d="M45 40 L110 42 L110 90 L45 90 Z" fill="currentColor" />
            <rect x="52" y="34" width="8" height="8" rx="1" fill="currentColor" />
            <rect x="68" y="34" width="8" height="8" rx="1" fill="currentColor" />
            <rect x="84" y="34" width="8" height="8" rx="1" fill="currentColor" />
            <rect x="100" y="34" width="8" height="8" rx="1" fill="currentColor" />
          </g>

          {/* ================= Sacred River Ghat Steps Symbol (Varanasi / Maheshwar) ================= */}
          <g id="ghat-steps">
            {/* Stepped stone flights descending toward water */}
            <rect x="0" y="0" width="90" height="8" rx="1" fill="currentColor" />
            <rect x="6" y="8" width="78" height="8" rx="1" fill="currentColor" />
            <rect x="12" y="16" width="66" height="8" rx="1" fill="currentColor" />
            <rect x="18" y="24" width="54" height="8" rx="1" fill="currentColor" />
            <rect x="24" y="32" width="42" height="8" rx="1" fill="currentColor" />
            {/* Stone Arched Chhatri Pavilion at Top */}
            <path d="M35 -24 C45 -34 55 -34 65 -24 L72 -14 L28 -14 Z" fill="currentColor" />
            <rect x="32" y="-14" width="3" height="14" fill="currentColor" />
            <rect x="65" y="-14" width="3" height="14" fill="currentColor" />
            <circle cx="50" cy="-35" r="3" fill="var(--scene-glow)" />
          </g>

          {/* ================= Himalayan Conifer / Pine Tree Symbol ================= */}
          <g id="pine-tree">
            <path d="M10 0 L16 14 L13 14 L18 26 L14 26 L20 40 L0 40 L6 26 L2 26 L7 14 L4 14 Z" fill="currentColor" />
            <rect x="8.5" y="40" width="3" height="8" fill="currentColor" opacity="0.75" />
          </g>

          {/* ================= Roadside Lamp Post Symbol ================= */}
          <g id="roadside-lamp">
            <rect x="2" y="0" width="2.5" height="36" fill="var(--scene-road)" rx="1" />
            <path d="M-2 4 C1 0 5 0 8 4 L7 8 L-1 8 Z" fill="var(--scene-ridge-4)" />
            <circle cx="3.25" cy="10" r="3.5" fill="var(--scene-lamp)" />
            <circle cx="3.25" cy="10" r="7" fill="var(--scene-lamp)" opacity="0.3" />
          </g>

          {/* ================= Travelling Bus Symbol with Headlights ================= */}
          <g id="travel-bus">
            {/* Bus body */}
            <rect x="0" y="4" width="60" height="24" rx="4" fill="var(--scene-bus)" />
            {/* Decorative golden accent stripe */}
            <rect x="0" y="16" width="60" height="4" fill="var(--scene-bus-stripe)" />
            {/* Windows */}
            <rect x="6" y="8" width="10" height="7" rx="1.5" fill="var(--scene-sky-top)" opacity="0.85" />
            <rect x="19" y="8" width="10" height="7" rx="1.5" fill="var(--scene-sky-top)" opacity="0.85" />
            <rect x="32" y="8" width="10" height="7" rx="1.5" fill="var(--scene-sky-top)" opacity="0.85" />
            <rect x="45" y="8" width="10" height="7" rx="1.5" fill="var(--scene-sky-top)" opacity="0.85" />
            {/* Luggage rack on roof */}
            <line x1="12" y1="2" x2="48" y2="2" stroke="var(--scene-bus-stripe)" strokeWidth="1.5" />
            <circle cx="20" cy="1" r="2" fill="var(--scene-road)" />
            <rect x="25" y="0" width="8" height="3" rx="1" fill="var(--scene-road)" />
            {/* Wheels */}
            <circle cx="15" cy="28" r="4.5" fill="#1A1F1D" />
            <circle cx="15" cy="28" r="2" fill="#E2E8E5" />
            <circle cx="45" cy="28" r="4.5" fill="#1A1F1D" />
            <circle cx="45" cy="28" r="2" fill="#E2E8E5" />
            {/* Glowing Headlight Beam */}
            <polygon points="60,18 95,11 95,27" fill="var(--scene-headlight)" />
          </g>
        </defs>

        {/* ================= LAYER 1: Sky Gradient Background ================= */}
        <rect x="0" y="0" width="1200" height="480" fill={`url(#skyGrad-${activeVariant})`} />

        {/* ================= LAYER 2: Twinkling Night Stars (Dark Mode) ================= */}
        <g className="hidden dark:block">
          {shouldAnimate ? (
            <>
              {/* Star Cluster 1 */}
              <motion.g
                animate={{ opacity: [0.35, 1, 0.35], scale: [0.9, 1.15, 0.9] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <circle cx="120" cy="45" r="1.5" fill="#FFFFFF" />
                <circle cx="420" cy="35" r="1.8" fill="#FFFFFF" />
                <circle cx="890" cy="40" r="1.5" fill="#FFFFFF" />
              </motion.g>
              {/* Star Cluster 2 */}
              <motion.g
                animate={{ opacity: [0.9, 0.3, 0.9], scale: [1.1, 0.85, 1.1] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
              >
                <circle cx="280" cy="70" r="1.2" fill="#FFFFFF" />
                <circle cx="650" cy="60" r="1.4" fill="#FFFFFF" />
                <circle cx="1040" cy="80" r="1.8" fill="#FFFFFF" />
                <circle cx="950" cy="95" r="1.2" fill="#FFFFFF" />
              </motion.g>
            </>
          ) : (
            <g opacity="0.8">
              <circle cx="120" cy="45" r="1.5" fill="#FFFFFF" />
              <circle cx="280" cy="70" r="1.2" fill="#FFFFFF" />
              <circle cx="420" cy="35" r="1.8" fill="#FFFFFF" />
              <circle cx="650" cy="60" r="1.4" fill="#FFFFFF" />
              <circle cx="890" cy="40" r="1.5" fill="#FFFFFF" />
              <circle cx="1040" cy="80" r="1.8" fill="#FFFFFF" />
              <circle cx="950" cy="95" r="1.2" fill="#FFFFFF" />
            </g>
          )}
        </g>

        {/* ================= LAYER 3: Sun / Moon Celestial Body ================= */}
        <g>
          {/* Subtle Celestial Ambient Halo */}
          <circle
            cx={sunCoords.cx}
            cy={sunCoords.cy}
            r={sunCoords.r * 1.65}
            fill="var(--scene-glow)"
          />
          {/* Main Sun / Night Moon */}
          <circle
            cx={sunCoords.cx}
            cy={sunCoords.cy}
            r={sunCoords.r}
            fill="var(--scene-sun)"
          />
        </g>

        {/* ================= LAYER 4: Animated Mist / Drifting Clouds ================= */}
        {shouldAnimate ? (
          <motion.g
            animate={{ x: [-40, 40, -40] }}
            transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
            opacity={0.45}
          >
            <path
              d="M100 130 C150 110 220 120 280 135 C340 150 420 130 480 140 L480 160 L100 160 Z"
              fill="var(--scene-mist)"
            />
            <path
              d="M720 100 C780 85 860 90 920 105 C980 120 1050 105 1120 115 L1120 135 L720 135 Z"
              fill="var(--scene-mist)"
            />
          </motion.g>
        ) : (
          <g opacity={0.45}>
            <path
              d="M100 130 C150 110 220 120 280 135 C340 150 420 130 480 140 L480 160 L100 160 Z"
              fill="var(--scene-mist)"
            />
          </g>
        )}

        {/* ================= LAYER 5: Distant Mountain Ridge 1 (Far Misty Peak) ================= */}
        <path
          d="M0 240 Q150 150 320 210 T680 180 T1040 200 Q1140 220 1200 245 L1200 480 L0 480 Z"
          fill="var(--scene-ridge-1)"
        />

        {/* ================= LAYER 6: Middle Hills Ridge 2 with Forests ================= */}
        <path
          d="M0 280 Q200 210 420 260 T860 230 Q1060 250 1200 290 L1200 480 L0 480 Z"
          fill="var(--scene-ridge-2)"
        />
        {/* Distant pine trees scattered across ridge 2 */}
        <g color="var(--scene-ridge-3)" opacity="0.65">
          <use href="#pine-tree" x="180" y="215" transform="scale(0.55)" />
          <use href="#pine-tree" x="210" y="218" transform="scale(0.5)" />
          <use href="#pine-tree" x="460" y="240" transform="scale(0.6)" />
          <use href="#pine-tree" x="490" y="243" transform="scale(0.5)" />
          <use href="#pine-tree" x="780" y="215" transform="scale(0.55)" />
          <use href="#pine-tree" x="810" y="220" transform="scale(0.6)" />
        </g>

        {/* ================= LAYER 7: Near Ridge 3 + Heritage Temple Spires / Fort Bastions / Ghats ================= */}
        <path
          d="M0 330 Q180 280 380 315 T820 295 Q1040 310 1200 345 L1200 480 L0 480 Z"
          fill="var(--scene-ridge-3)"
        />

        {/* Heritage Fort Bastions & Temple Silhouettes & Ghat Steps */}
        <g color="var(--scene-ridge-4)">
          {/* Sinhagad / Hill Fort Bastion on Left Summit */}
          <use href="#fort-bastion" x="40" y="240" transform="scale(0.65)" />

          {/* Heritage Temple Shikhara on Hilltop */}
          <use href="#temple-shikhara" x="270" y="210" transform="scale(0.68)" />
          <use href="#temple-shikhara" x="245" y="235" transform="scale(0.48)" />

          {/* Ghat Spire & Sacred Riverside Steps on Right Bend */}
          <use href="#ghat-steps" x="820" y="320" transform="scale(0.7)" />
          <use href="#temple-shikhara" x="920" y="215" transform="scale(0.62)" />
        </g>

        {/* Foreground Pine Conifers */}
        <g color="var(--scene-ridge-4)">
          <use href="#pine-tree" x="90" y="275" transform="scale(0.9)" />
          <use href="#pine-tree" x="120" y="285" transform="scale(0.75)" />
          <use href="#pine-tree" x="660" y="280" transform="scale(0.85)" />
          <use href="#pine-tree" x="695" y="290" transform="scale(0.7)" />
          <use href="#pine-tree" x="1060" y="295" transform="scale(0.95)" />
          <use href="#pine-tree" x="1100" y="305" transform="scale(0.8)" />
        </g>

        {/* ================= LAYER 8: Sacred River / Meandering Waterway ================= */}
        <path
          d="M0 380 C240 350 400 370 600 355 C800 340 980 365 1200 380 L1200 440 C980 425 800 400 600 415 C400 430 240 410 0 440 Z"
          fill={`url(#waterGrad-${activeVariant})`}
        />
        {/* River Water Ripple Paths */}
        <path
          d="M180 395 Q240 390 300 395 M540 380 Q610 375 680 380 M860 385 Q920 380 980 385"
          stroke="var(--scene-mist)"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.6"
        />

        {/* ================= LAYER 9: Winding Roadway, Roadside Lamps & Travelling Bus ================= */}
        {/* Road Base Curve */}
        <path
          d="M-50 460 Q220 405 480 420 T1020 425 Q1150 440 1250 470"
          stroke="var(--scene-road)"
          strokeWidth="24"
          fill="none"
          strokeLinecap="round"
        />
        {/* Road Center Dashed Line */}
        <path
          d="M-50 460 Q220 405 480 420 T1020 425 Q1150 440 1250 470"
          stroke="var(--scene-sky-top)"
          strokeWidth="1.5"
          strokeDasharray="14 12"
          fill="none"
          opacity="0.65"
        />

        {/* Roadside Glowing Lamps */}
        <use href="#roadside-lamp" x="220" y="405" transform="scale(0.75)" />
        <use href="#roadside-lamp" x="760" y="415" transform="scale(0.75)" />

        {/* Travelling Yatrio Bus with smooth drive */}
        {shouldAnimate ? (
          <motion.g
            animate={{
              x: [-120, 1260],
              y: [38, -8, 2, 8, 28],
            }}
            transition={{
              x: { duration: 32, repeat: Infinity, ease: 'linear' },
              y: { duration: 32, repeat: Infinity, ease: 'easeInOut' },
            }}
          >
            <use href="#travel-bus" x="0" y="392" transform="scale(0.85)" />
          </motion.g>
        ) : (
          <g>
            <use href="#travel-bus" x="520" y="394" transform="scale(0.85)" />
          </g>
        )}

        {/* Roadside milestones & grass tufts */}
        <g fill="var(--scene-ridge-4)">
          <path d="M410 442 L418 442 L416 432 L412 432 Z" />
          <path d="M830 444 L838 444 L836 434 L832 434 Z" />
        </g>
      </svg>

      {/* Atmospheric Scrim Gradient at Bottom for Crisp UI Legibility */}
      <div 
        className="absolute inset-0 bg-gradient-to-t from-[rgb(var(--bg))] via-[rgb(var(--bg))]/40 to-transparent pointer-events-none" 
        style={{ minHeight: '100%' }}
      />
    </div>
  );
};
