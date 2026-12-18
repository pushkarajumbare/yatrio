import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.js';
import { I18nProvider } from './context/I18nContext.js';
import { AuthProvider } from './context/AuthContext.js';
import { TripProvider } from './context/TripContext.js';
import { AgentChatProvider } from './context/AgentChatContext.js';
import { Navbar } from './components/common/Navbar.js';
import { Footer } from './components/common/Footer.js';
import { TravelChatbot } from './components/chat/TravelChatbot.js';
import { Loader2 } from 'lucide-react';

// Code-split pages for high performance and fast FCP
const LandingPage = lazy(() => import('./pages/LandingPage.js').then(m => ({ default: m.LandingPage })));
const ExplorePage = lazy(() => import('./pages/ExplorePage.js').then(m => ({ default: m.ExplorePage })));
const ExplorePlanPage = lazy(() => import('./pages/ExplorePlanPage.js').then(m => ({ default: m.ExplorePlanPage })));
const DestinationDetailPage = lazy(() => import('./pages/DestinationDetailPage.js').then(m => ({ default: m.DestinationDetailPage })));
const PlannerPage = lazy(() => import('./pages/PlannerPage.js').then(m => ({ default: m.PlannerPage })));
const ItineraryDetailPage = lazy(() => import('./pages/ItineraryDetailPage.js').then(m => ({ default: m.ItineraryDetailPage })));
const BudgetPage = lazy(() => import('./pages/BudgetPage.js').then(m => ({ default: m.BudgetPage })));
const ExperiencesPage = lazy(() => import('./pages/ExperiencesPage.js').then(m => ({ default: m.ExperiencesPage })));
const StayFoodPage = lazy(() => import('./pages/StayFoodPage.js').then(m => ({ default: m.StayFoodPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage.js').then(m => ({ default: m.DashboardPage })));
const LoginPage = lazy(() => import('./pages/LoginPage.js').then(m => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/SignupPage.js').then(m => ({ default: m.SignupPage })));
const AboutPage = lazy(() => import('./pages/AboutPage.js').then(m => ({ default: m.AboutPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage.js').then(m => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage.js').then(m => ({ default: m.TermsPage })));
const DesignSystemPage = lazy(() => import('./pages/DesignSystemPage.js').then(m => ({ default: m.DesignSystemPage })));
const SharedTripPage = lazy(() => import('./pages/SharedTripPage.js').then(m => ({ default: m.SharedTripPage })));

const RouteLoadingFallback = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
    <Loader2 className="w-8 h-8 text-primary animate-spin" />
    <span className="text-xs font-semibold text-text-muted">Loading journey view...</span>
  </div>
);

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <TripProvider>
            <AgentChatProvider>
              <BrowserRouter>
              <div className="min-h-screen flex flex-col bg-bg text-text transition-colors duration-250">
                <Navbar />
                <main className="flex-1">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <Routes>
                      <Route path="/" element={<LandingPage />} />
                      <Route path="/explore" element={<ExplorePage />} />
                      <Route path="/explore-plan" element={<ExplorePlanPage />} />
                      <Route path="/destinations/:id" element={<DestinationDetailPage />} />
                      <Route path="/planner" element={<PlannerPage />} />
                      <Route path="/trips/:id" element={<ItineraryDetailPage />} />
                      <Route path="/shared/:shareId" element={<SharedTripPage />} />
                      <Route path="/my-trips" element={<DashboardPage />} />
                      <Route path="/budget" element={<BudgetPage />} />
                      <Route path="/experiences" element={<ExperiencesPage />} />
                      <Route path="/stay-food" element={<StayFoodPage />} />
                      <Route path="/hotels" element={<StayFoodPage defaultMode="hotels" />} />
                      <Route path="/restaurants" element={<StayFoodPage defaultMode="food" />} />
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/forgot-password" element={<LoginPage initialResetMode />} />
                      <Route path="/signup" element={<SignupPage />} />
                      <Route path="/about" element={<AboutPage />} />
                      <Route path="/privacy" element={<PrivacyPage />} />
                      <Route path="/terms" element={<TermsPage />} />
                      <Route path="/design-system" element={<DesignSystemPage />} />
                      {/* Catch-all redirect to Home */}
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </main>
                <Footer />
                <TravelChatbot />
              </div>
            </BrowserRouter>
          </AgentChatProvider>
        </TripProvider>
      </AuthProvider>
    </I18nProvider>
  </ThemeProvider>
  );
};

export default App;
