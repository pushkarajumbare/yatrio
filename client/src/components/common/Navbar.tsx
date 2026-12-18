import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Compass,
  Home,
  Map,
  CalendarDays,
  BookOpen,
  Menu,
  X,
  BedDouble,
  Utensils,
  Wallet,
  MessageCircle,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useI18n } from '../../context/I18nContext.js';
import { ThemeToggle } from '../ui/ThemeToggle.js';
import { AvatarMenu } from '../ui/AvatarMenu.js';
import { transitions } from '../../lib/motion.js';

export const Navbar: React.FC = () => {
  const { user, logout, loginAsDemoUser } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const navLinks = [
    { label: 'Home', path: '/', icon: Home, color: 'text-[#0F8E63] dark:text-[#22C58E]' },
    { label: 'Explore', path: '/explore', icon: Compass, color: 'text-[#0DB09F] dark:text-[#2DD4BF]' },
    { label: 'Stay & Food', path: '/stay-food', icon: BedDouble, color: 'text-[#2594DC] dark:text-[#60BAF5]' },
    { label: 'Budget', path: '/budget', icon: Wallet, color: 'text-[#D97706] dark:text-[#FBBF24]' },
    { label: 'Stories', path: '/experiences', icon: BookOpen, color: 'text-[#EB5E52] dark:text-[#F7897D]' },
    { label: t('nav.myTrips') || 'My Trips', path: '/my-trips', icon: CalendarDays, color: 'text-[#0F8E63] dark:text-[#22C58E]' }
  ];

  const isNavLinkActive = (path: string) => {
    if (path === '/stay-food') {
      return (
        location.pathname === '/stay-food' ||
        location.pathname === '/hotels' ||
        location.pathname === '/restaurants'
      );
    }
    return location.pathname === path;
  };

  const openChatbot = () => {
    setMobileMenuOpen(false);
    window.dispatchEvent(new CustomEvent('yatrio:open-chatbot'));
  };

  return (
    <header className="sticky top-0 z-40 w-full h-[72px] sm:h-[78px] bg-surface/[0.98] dark:bg-surface/[0.98] backdrop-blur-xl border-b border-border shadow-1 select-none overflow-x-clip transition-colors">
      <div className="max-w-[1440px] mx-auto h-full px-2.5 sm:px-4 2xl:px-6 flex items-center justify-between gap-1.5 2xl:gap-2">
        {/* Brand Identity */}
        <Link to="/" className="flex items-center gap-2 2xl:gap-2.5 group shrink-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 2xl:w-11 2xl:h-11 rounded-2xl bg-gradient-to-br from-[#0C2E25] via-[#0D7658] to-[#0E8A7C] ring-1 ring-white/25 text-white flex items-center justify-center shadow-1 group-hover:scale-105 transition-transform">
            <Compass className="w-5 h-5 2xl:w-6 2xl:h-6 text-[#F4B25A]" strokeWidth={2.25} />
          </div>
          <div>
            <span className="font-display font-bold text-xl 2xl:text-2xl tracking-tight text-text leading-none block">
              Yatrio
            </span>
            <span className="text-xs font-semibold tracking-wide text-text-3 hidden 2xl:block mt-0.5">
              Your Journey. Your Way.
            </span>
          </div>
        </Link>

        {/* Desktop Links — readable 15–16px editorial scale without clipping at 1280px+ */}
        <nav className="hidden xl:flex items-center gap-0.5 2xl:gap-1 shrink-0" aria-label="Main navigation">
          {navLinks.map(link => {
            const Icon = link.icon;
            const isActive = isNavLinkActive(link.path);
            return (
              <Link
                key={link.path}
                to={link.path}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-1.5 2xl:px-3 py-2 rounded-xl flex items-center gap-1 2xl:gap-1.5 text-[15px] 2xl:text-base font-ui transition-all whitespace-nowrap group border ${
                  isActive
                    ? 'bg-primary text-on-primary border-primary font-bold shadow-glow-primary'
                    : 'border-transparent text-text-2 hover:bg-surface-2 hover:text-text font-semibold'
                }`}
              >
                <Icon
                  className={`w-4 h-4 2xl:w-[18px] 2xl:h-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                    isActive ? 'text-on-primary' : link.color
                  }`}
                  strokeWidth={2.15}
                />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Desktop Right Controls */}
        <div className="hidden xl:flex items-center gap-1 2xl:gap-2 shrink-0">
          <Link
            to="/planner"
            className="h-9 2xl:h-10 px-2.5 2xl:px-4 rounded-xl bg-gradient-to-r from-[#0D7658] to-[#0E8A7C] dark:from-[#26BE8E] dark:to-[#2DD4BF] hover:opacity-95 text-white dark:text-[#091612] text-[14.5px] 2xl:text-[15px] font-bold flex items-center gap-1.5 shadow-1 hover:shadow-glow-primary transition-all whitespace-nowrap shrink-0"
          >
            <Map className="w-4 h-4 2xl:w-[18px] 2xl:h-[18px] text-white/95 dark:text-[#091612] shrink-0" strokeWidth={2.2} />
            <span>Plan Trip</span>
          </Link>
          <button
            type="button"
            onClick={openChatbot}
            className="h-9 2xl:h-10 px-2 2xl:px-3 rounded-xl bg-cream dark:bg-surface-2 border border-accent/45 text-text hover:border-accent hover:bg-accent/10 text-[14.5px] 2xl:text-[15px] font-bold flex items-center gap-1 transition-all whitespace-nowrap"
            title="Open AI Travel Assistant (Ctrl+K)"
          >
            <MessageCircle className="w-4 h-4 2xl:w-[18px] 2xl:h-[18px] text-accent shrink-0" strokeWidth={2.2} />
            <span>AI<span className="hidden 2xl:inline"> Chat</span></span>
          </button>
          <ThemeToggle />
          <AvatarMenu user={user} onLogout={logout} onLoginDemo={loginAsDemoUser} />
        </div>

        {/* Tablet/Mobile Quick Actions + Hamburger */}
        <div className="flex xl:hidden items-center gap-2 shrink-0">
          <Link
            to="/planner"
            className="h-10 px-4 rounded-full bg-gradient-to-r from-[#0D7658] to-[#0E8A7C] dark:from-[#26BE8E] dark:to-[#2DD4BF] text-white dark:text-[#091612] text-[15px] font-bold flex items-center gap-1.5 shadow-1 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#FCD34D] dark:text-[#091612] shrink-0" />
            <span>Plan Trip</span>
          </Link>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="w-10 h-10 rounded-xl bg-surface-2 hover:bg-surface-3 border border-border text-text flex items-center justify-center transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile/Tablet Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={transitions.fast}
            className="xl:hidden absolute top-[72px] sm:top-[78px] left-0 right-0 bg-surface dark:bg-surface-2 border-b border-border shadow-3 p-4 sm:p-5 space-y-3.5 z-50 max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-border">
              <span className="text-xs font-bold uppercase tracking-wider text-text-3">Navigation</span>
            </div>

            <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <Link
                to="/explore-plan"
                className="col-span-2 sm:col-span-3 flex items-center justify-between px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#C4542A] to-[#EA9C3E] text-white font-bold text-base shadow-1"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5" />
                  <span>Explore & Plan (3D Earth)</span>
                </span>
                <Compass className="w-5 h-5" />
              </Link>

              <Link
                to="/planner"
                className="col-span-2 sm:col-span-3 flex items-center justify-between px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#0D7658] to-[#0E8A7C] dark:from-[#26BE8E] dark:to-[#2DD4BF] text-white dark:text-[#091612] font-bold text-base shadow-1"
              >
                <span className="flex items-center gap-2">
                  <Map className="w-5 h-5" />
                  <span>Plan Your Trip</span>
                </span>
                <Sparkles className="w-5 h-5" />
              </Link>

              {navLinks.map(link => {
                const Icon = link.icon;
                const isActive = isNavLinkActive(link.path);
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`flex items-center gap-2.5 px-4 py-3.5 rounded-2xl text-[15.5px] font-semibold border-2 transition-all ${
                      isActive
                        ? 'bg-primary border-primary text-on-primary font-bold shadow-glow-primary'
                        : 'bg-surface-2/80 border-border text-text hover:bg-surface-3'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-on-primary' : link.color}`} />
                    <span>{link.label}</span>
                  </Link>
                );
              })}

              <button
                type="button"
                onClick={openChatbot}
                className="flex items-center gap-2.5 px-4 py-3.5 rounded-2xl text-[15.5px] font-semibold border border-accent/45 bg-cream dark:bg-surface-3 text-text text-left"
              >
                <MessageCircle className="w-5 h-5 text-accent shrink-0" />
                <span>AI Assistant</span>
              </button>
            </nav>

            <div className="pt-2.5 border-t border-border">
              <AvatarMenu user={user} onLogout={logout} onLoginDemo={loginAsDemoUser} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
