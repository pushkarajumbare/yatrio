import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Compass,
  Map,
  BedDouble,
  Utensils,
  Wallet,
  BookOpen,
  Briefcase,
  MessageCircle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export type DashboardKey =
  | 'explore'
  | 'explore-plan'
  | 'planner'
  | 'hotels'
  | 'restaurants'
  | 'budget'
  | 'experiences'
  | 'my-trips'
  | 'chat';

interface DashboardTile {
  key: DashboardKey;
  label: string;
  subtitle: string;
  to?: string;
  onClick?: () => void;
  icon: LucideIcon;
  gradient: string;
  ring: string;
}

const DASHBOARD_TILES: DashboardTile[] = [
  {
    key: 'explore-plan',
    label: 'Explore & Plan',
    subtitle: '3D Earth Globe',
    to: '/explore-plan',
    icon: Sparkles,
    gradient: 'from-[#0D7658] to-[#C4542A]',
    ring: 'ring-[#0D7658]/35',
  },
  {
    key: 'explore',
    label: 'Explore',
    subtitle: 'Destinations',
    to: '/explore',
    icon: Compass,
    gradient: 'from-[#0DB09F] to-[#0F8E63]',
    ring: 'ring-[#0DB09F]/30',
  },
  {
    key: 'planner',
    label: 'Plan Trip',
    subtitle: 'AI Builder',
    to: '/planner',
    icon: Map,
    gradient: 'from-[#E85D22] to-[#EB5E52]',
    ring: 'ring-[#E85D22]/35',
  },
  {
    key: 'hotels',
    label: 'Hotels',
    subtitle: 'Stays',
    to: '/hotels',
    icon: BedDouble,
    gradient: 'from-[#2594DC] to-[#0DB09F]',
    ring: 'ring-[#2594DC]/30',
  },
  {
    key: 'restaurants',
    label: 'Food & Cafes',
    subtitle: 'Dining',
    to: '/restaurants',
    icon: Utensils,
    gradient: 'from-[#EB5E52] to-[#E85D22]',
    ring: 'ring-[#EB5E52]/30',
  },
  {
    key: 'budget',
    label: 'Budget',
    subtitle: 'Calculator',
    to: '/budget',
    icon: Wallet,
    gradient: 'from-[#F59E0B] to-[#EA580C]',
    ring: 'ring-[#F59E0B]/40',
  },
  {
    key: 'experiences',
    label: 'Stories',
    subtitle: 'Travel Guides',
    to: '/experiences',
    icon: BookOpen,
    gradient: 'from-[#0F8E63] to-[#0E3B2F]',
    ring: 'ring-[#0F8E63]/30',
  },
  {
    key: 'my-trips',
    label: 'My Trips',
    subtitle: 'Saved Plans',
    to: '/my-trips',
    icon: Briefcase,
    gradient: 'from-[#0DB09F] to-[#2594DC]',
    ring: 'ring-[#0DB09F]/30',
  },
  {
    key: 'chat',
    label: 'AI Assistant',
    subtitle: 'Ask Anything',
    onClick: () => window.dispatchEvent(new CustomEvent('yatrio:open-chatbot')),
    icon: MessageCircle,
    gradient: 'from-[#0E3B2F] to-[#0F8E63]',
    ring: 'ring-[#0F8E63]/30',
  },
];

interface DashboardQuickNavProps {
  active?: DashboardKey;
  className?: string;
}

export const DashboardQuickNav: React.FC<DashboardQuickNavProps> = ({
  active,
  className = '',
}) => {
  const reducedMotion = useReducedMotion();

  return (
    <section
      aria-label="Travel dashboards"
      className={`max-w-7xl mx-auto px-4 sm:px-6 ${className}`}
    >
      <div className="bg-surface/95 backdrop-blur-md border border-border rounded-3xl p-3 sm:p-4 shadow-md">
        <div className="flex items-center justify-between px-2 pb-2.5 mb-2 border-b border-border/70">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-text-3">
            Switch Travel Workspace
          </span>
          <span className="text-xs font-medium text-text-3 hidden sm:inline">
            Jump directly to any Yatrio planner tool
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3">
          {DASHBOARD_TILES.map((tile) => {
            const Icon = tile.icon;
            const isActive = active === tile.key;

            const inner = (
              <motion.div
                whileHover={reducedMotion ? undefined : { y: -3, scale: 1.02 }}
                whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className={`group h-full flex flex-col items-center justify-center text-center px-2.5 py-3.5 rounded-2xl border transition-all ${
                  isActive
                    ? `bg-primary/10 border-primary/50 ring-2 ${tile.ring} shadow-sm`
                    : 'bg-surface-2/60 hover:bg-surface border-border/70 hover:border-primary/35 hover:shadow-md'
                }`}
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br ${tile.gradient} text-white flex items-center justify-center shadow-md mb-2.5 transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon className="w-7 h-7" strokeWidth={2.2} />
                </div>
                <span
                  className={`text-sm font-bold leading-tight font-display ${
                    isActive ? 'text-primary' : 'text-text'
                  }`}
                >
                  {tile.label}
                </span>
                <span className="text-[11px] font-medium text-text-3 mt-0.5 leading-tight">
                  {isActive ? 'Active View' : tile.subtitle}
                </span>
              </motion.div>
            );

            if (tile.to) {
              return (
                <Link
                  key={tile.key}
                  to={tile.to}
                  aria-current={isActive ? 'page' : undefined}
                  className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
                >
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={tile.key}
                type="button"
                onClick={tile.onClick}
                className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
