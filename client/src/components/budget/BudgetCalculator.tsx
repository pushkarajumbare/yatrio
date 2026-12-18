import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calculator,
  Wallet,
  Download,
  AlertTriangle,
  PlusCircle,
  Trash2,
  Edit3,
  Check,
  X,
  Users,
  ArrowRight,
  CheckCircle2,
  PieChart,
  Briefcase,
  Sparkles,
  UserPlus,
  RotateCcw,
  ShieldCheck
} from 'lucide-react';
import { useTrips } from '../../context/TripContext.js';
import { useAuth } from '../../context/AuthContext.js';
import { AuthPromptModal } from '../common/AuthPromptModal.js';
import { loadBudgetLedgerFromFirestore, saveBudgetLedgerToFirestore } from '../../lib/firebaseServices.js';
import { clearPendingAuthAction, getPendingAuthAction } from '../../lib/authRedirect.js';
import {
  PREDEFINED_EXPENSE_CATEGORIES,
  BudgetParticipant,
  ExpenseEntry,
  SplitMethod,
  TripBudgetLedger,
  createDefaultTripLedger,
  loadAllTripBudgets,
  saveTripBudgetLedger,
  validateExpenseEntry,
  computeParticipantBalances,
  computeMinimalSettlements,
  computeCategorySummary,
  fromPaise,
  toPaise
} from '../../lib/budgetEngine.js';
import { Card } from '../ui/Card.js';
import { Button } from '../ui/Button.js';
import { Badge } from '../ui/Badge.js';

export const BudgetCalculator: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTripParam = searchParams.get('tripId') || '';
  const { savedItineraries, currentItinerary, saveItinerary } = useTrips();
  const { user } = useAuth();
  const [showBudgetAuthPrompt, setShowBudgetAuthPrompt] = useState(false);

  // Merge saved trips + active trip cleanly
  const availableTrips = useMemo(() => {
    const map = new Map(savedItineraries.map((t) => [t.id, t]));
    if (currentItinerary && !map.has(currentItinerary.id)) {
      map.set(currentItinerary.id, currentItinerary);
    }
    return Array.from(map.values());
  }, [savedItineraries, currentItinerary]);

  const [selectedTripId, setSelectedTripId] = useState<string>(() => {
    if (initialTripParam) return initialTripParam;
    return currentItinerary?.id || 'standalone';
  });

  const [ledger, setLedger] = useState<TripBudgetLedger>(() => {
    const all = loadAllTripBudgets();
    const tid = initialTripParam || currentItinerary?.id || 'standalone';
    if (all[tid]) return all[tid];

    const matchedTrip = availableTrips.find((t) => t.id === tid);
    if (matchedTrip?.customBudget) return matchedTrip.customBudget as TripBudgetLedger;
    if (matchedTrip) {
      return createDefaultTripLedger({
        tripId: matchedTrip.id,
        tripTitle: matchedTrip.title,
        destination: matchedTrip.destination,
        days: matchedTrip.totalDays,
        travellersCount: matchedTrip.travellersCount || 2,
        aiEstimatedTotal: matchedTrip.estimatedTotalBudget || 9000,
      });
    }
    return createDefaultTripLedger({
      tripId: 'standalone',
      tripTitle: 'Standalone Trip Budget',
      destination: 'Matheran Weekend Trip',
      days: 2,
      travellersCount: 4,
      aiEstimatedTotal: 12000,
    });
  });

  // Switch active ledger cleanly whenever user picks a different trip
  const handleSelectTrip = (tripId: string) => {
    setSelectedTripId(tripId);
    const all = loadAllTripBudgets();
    if (all[tripId]) {
      setLedger(all[tripId]);
      return;
    }
    const matched = availableTrips.find((t) => t.id === tripId);
    if (matched?.customBudget) {
      setLedger(matched.customBudget as TripBudgetLedger);
      return;
    }
    if (matched) {
      setLedger(
        createDefaultTripLedger({
          tripId: matched.id,
          tripTitle: matched.title,
          destination: matched.destination,
          days: matched.totalDays,
          travellersCount: matched.travellersCount || 2,
          aiEstimatedTotal: matched.estimatedTotalBudget || 9000,
        })
      );
    } else {
      setLedger(
        createDefaultTripLedger({
          tripId: 'standalone',
          tripTitle: 'Standalone Trip Budget',
          destination: 'Custom Trip',
          days: 3,
          travellersCount: 2,
          aiEstimatedTotal: 10000,
        })
      );
    }
  };

  // Persist ledger locally & sync into Firestore when authenticated
  useEffect(() => {
    saveTripBudgetLedger(ledger);
    if (user && !user.isGuest) {
      saveBudgetLedgerToFirestore(ledger, user.uid).catch(() => {});
    }
  }, [ledger, user?.uid, user?.isGuest]);

  // Hydrate from Firestore when authenticated user opens a trip budget
  useEffect(() => {
    if (!user || user.isGuest || !ledger.tripId) return;
    let active = true;
    loadBudgetLedgerFromFirestore(ledger.tripId).then((cloud) => {
      if (active && cloud && cloud.expenses?.length >= ledger.expenses.length) {
        setLedger(cloud);
      }
    });
    return () => { active = false; };
  }, [selectedTripId, user?.uid, user?.isGuest]);

  // Auto-sync pending budget action after sign-in
  useEffect(() => {
    if (!user || user.isGuest) return;
    const pending = getPendingAuthAction();
    if (pending?.actionType === 'save_budget') {
      clearPendingAuthAction();
      saveBudgetLedgerToFirestore(ledger, user.uid)
        .then((synced) => {
          setToast(
            synced
              ? 'Budget & group ledger saved to Firebase!'
              : 'Saved locally — sign in with Firebase email account to sync across devices.'
          );
          setTimeout(() => setToast(''), 3500);
        })
        .catch(() => {
          setToast('Saved locally — Firebase cloud sync failed.');
          setTimeout(() => setToast(''), 3500);
        });
    }
  }, [user]);

  const syncLedgerToSavedTrip = async () => {
    if (!user || user.isGuest) {
      setShowBudgetAuthPrompt(true);
      return;
    }
    let cloudSaved = false;
    let cloudErr = false;
    try {
      cloudSaved = await saveBudgetLedgerToFirestore(ledger, user.uid);
    } catch {
      cloudErr = true;
    }
    const matched = availableTrips.find((t) => t.id === ledger.tripId);
    let tripSynced = false;
    if (matched) {
      const res = await saveItinerary({ ...matched, customBudget: ledger });
      tripSynced = res.syncedToCloud;
      if (res.error) cloudErr = true;
    }
    if (cloudErr) {
      setToast('Saved locally — Firebase cloud sync failed. Check permissions or network.');
    } else if (cloudSaved || tripSynced) {
      setToast('Budget & group ledger synced to Firebase!');
    } else {
      setToast('Saved locally (Sign in with Firebase email account for cloud sync).');
    }
    setTimeout(() => setToast(''), 3500);
  };

  const [activeTab, setActiveTab] = useState<'expenses' | 'settlement' | 'analytics'>('expenses');
  const [toast, setToast] = useState('');

  // Expense Form State (Create + Edit)
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expName, setExpName] = useState('');
  const [expCategory, setExpCategory] = useState<string>(PREDEFINED_EXPENSE_CATEGORIES[1]);
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState<string>(ledger.participants[0]?.id || 'p-you');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expNote, setExpNote] = useState('');
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(() =>
    ledger.participants.map((p) => p.id)
  );
  const [customSplitMap, setCustomSplitMap] = useState<Record<string, string>>({});
  const [percentageMap, setPercentageMap] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Keep payer & selected participants aligned when switching ledgers or editing friends
  useEffect(() => {
    const validIds = ledger.participants.map((p) => p.id);
    if (!validIds.includes(expPaidBy) && validIds[0]) {
      setExpPaidBy(validIds[0]);
    }
    setSelectedParticipants((prev) => {
      const kept = prev.filter((id) => validIds.includes(id));
      return kept.length > 0 ? kept : validIds;
    });
  }, [ledger.tripId, ledger.participants]);

  // Custom Category Creator
  const [newCategoryName, setNewCategoryName] = useState('');

  // Friends Manager State
  const [newFriendName, setNewFriendName] = useState('');
  const [newFriendEmail, setNewFriendEmail] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const allCategories = useMemo(
    () => Array.from(new Set([...PREDEFINED_EXPENSE_CATEGORIES, ...ledger.customCategories])),
    [ledger.customCategories]
  );

  // Derived Precise Financial Analytics
  const balances = useMemo(() => computeParticipantBalances(ledger), [ledger]);
  const suggestedSettlements = useMemo(() => computeMinimalSettlements(balances), [balances]);
  const categoryRows = useMemo(() => computeCategorySummary(ledger), [ledger]);

  const actualTotal = useMemo(
    () => fromPaise(ledger.expenses.reduce((sum, e) => sum + toPaise(e.amount), 0)),
    [ledger.expenses]
  );
  const remainingOverall = fromPaise(toPaise(ledger.overallPlannedBudget) - toPaise(actualTotal));
  const perPersonActual =
    ledger.participants.length > 0
      ? fromPaise(Math.round(toPaise(actualTotal) / ledger.participants.length))
      : actualTotal;

  const resetExpenseForm = () => {
    setEditingExpenseId(null);
    setExpName('');
    setExpAmount('');
    setExpNote('');
    setSplitMethod('equal');
    setSelectedParticipants(ledger.participants.map((p) => p.id));
    setCustomSplitMap({});
    setPercentageMap({});
    setFormError('');
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const numAmount = parseFloat(expAmount);

    const parsedCustom: Record<string, number> = {};
    if (splitMethod === 'custom') {
      for (const p of ledger.participants) {
        parsedCustom[p.id] = parseFloat(customSplitMap[p.id] || '0') || 0;
      }
    }
    const parsedPct: Record<string, number> = {};
    if (splitMethod === 'percentage') {
      for (const p of ledger.participants) {
        parsedPct[p.id] = parseFloat(percentageMap[p.id] || '0') || 0;
      }
    }

    const candidate: Omit<ExpenseEntry, 'id'> = {
      name: expName.trim(),
      category: expCategory,
      amount: numAmount,
      paidById: expPaidBy,
      date: expDate || new Date().toISOString().split('T')[0],
      note: expNote.trim() || undefined,
      splitMethod,
      participantIds:
        splitMethod === 'individual'
          ? [selectedParticipants[0] || expPaidBy]
          : selectedParticipants,
      customAmounts: splitMethod === 'custom' ? parsedCustom : undefined,
      percentages: splitMethod === 'percentage' ? parsedPct : undefined,
    };

    const validation = validateExpenseEntry(candidate, ledger.participants);
    if (!validation.valid) {
      setFormError(validation.error || 'Please check expense inputs.');
      return;
    }

    if (editingExpenseId) {
      setLedger((prev) => ({
        ...prev,
        expenses: prev.expenses.map((ex) =>
          ex.id === editingExpenseId ? { ...candidate, id: editingExpenseId } : ex
        ),
      }));
      setToast(`Updated "${candidate.name}".`);
    } else {
      const created: ExpenseEntry = { ...candidate, id: `exp-${Date.now()}` };
      setLedger((prev) => ({
        ...prev,
        expenses: [created, ...prev.expenses],
      }));
      setToast(`Added "${candidate.name}".`);
    }
    resetExpenseForm();
    setTimeout(() => setToast(''), 2500);
  };

  const handleEditExpense = (exp: ExpenseEntry) => {
    setEditingExpenseId(exp.id);
    setExpName(exp.name);
    setExpCategory(exp.category);
    setExpAmount(String(exp.amount));
    setExpPaidBy(exp.paidById);
    setExpDate(exp.date);
    setExpNote(exp.note || '');
    setSplitMethod(exp.splitMethod);
    setSelectedParticipants(exp.participantIds);

    const cMap: Record<string, string> = {};
    if (exp.customAmounts) {
      Object.entries(exp.customAmounts).forEach(([k, v]) => (cMap[k] = String(v)));
    }
    setCustomSplitMap(cMap);

    const pMap: Record<string, string> = {};
    if (exp.percentages) {
      Object.entries(exp.percentages).forEach(([k, v]) => (pMap[k] = String(v)));
    }
    setPercentageMap(pMap);
    setFormError('');
  };

  const handleConfirmDeleteExpense = (id: string) => {
    setLedger((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    setDeleteConfirmId(null);
    if (editingExpenseId === id) resetExpenseForm();
    setToast('Expense deleted.');
    setTimeout(() => setToast(''), 2500);
  };

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFriendName.trim();
    if (!clean) return;
    if (ledger.participants.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      setToast('A participant with this name already exists.');
      setTimeout(() => setToast(''), 2500);
      return;
    }
    const newParticipant: BudgetParticipant = {
      id: `p-${Date.now()}`,
      name: clean,
      linkedEmail: newFriendEmail.trim() || undefined,
    };
    setLedger((prev) => ({
      ...prev,
      participants: [...prev.participants, newParticipant],
    }));
    setNewFriendName('');
    setNewFriendEmail('');
  };

  const handleRenameFriend = (id: string) => {
    const clean = renameValue.trim();
    if (!clean) return;
    setLedger((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => (p.id === id ? { ...p, name: clean } : p)),
    }));
    setRenamingId(null);
    setRenameValue('');
  };

  const handleRemoveFriend = (id: string) => {
    if (ledger.participants.length <= 1) return;
    const hasPaid = ledger.expenses.some((e) => e.paidById === id);
    if (hasPaid) {
      setToast('Reassign or delete expenses paid by this friend before removing them.');
      setTimeout(() => setToast(''), 3000);
      return;
    }
    setLedger((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      expenses: prev.expenses.map((ex) => ({
        ...ex,
        participantIds: ex.participantIds.filter((pid) => pid !== id),
      })),
    }));
  };

  const handleMarkSettlementPaid = (fromId: string, toId: string, amount: number) => {
    setLedger((prev) => ({
      ...prev,
      settlements: [
        ...prev.settlements,
        {
          id: `stl-${Date.now()}`,
          fromId,
          toId,
          amount,
          date: new Date().toISOString().split('T')[0],
        },
      ],
    }));
    setToast(`Recorded ₹${amount.toLocaleString('en-IN')} settlement.`);
    setTimeout(() => setToast(''), 2500);
  };

  const handleAddCustomCategory = () => {
    const clean = newCategoryName.trim();
    if (!clean || allCategories.includes(clean)) return;
    setLedger((prev) => ({
      ...prev,
      customCategories: [...prev.customCategories, clean],
    }));
    setExpCategory(clean);
    setNewCategoryName('');
  };

  const exportCsv = () => {
    const rows = [
      ['Date', 'Expense Name', 'Category', 'Paid By', 'Split Method', 'Amount (INR)', 'Note'],
      ...ledger.expenses.map((ex) => [
        ex.date,
        `"${ex.name.replace(/"/g, '""')}"`,
        `"${ex.category}"`,
        `"${ledger.participants.find((p) => p.id === ex.paidById)?.name || 'Unknown'}"`,
        ex.splitMethod,
        ex.amount.toFixed(2),
        `"${(ex.note || '').replace(/"/g, '""')}"`,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Yatrio_${ledger.tripTitle.replace(/[^a-z0-9]/gi, '_')}_Expenses.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8">
      {/* Top Saved Trip Link Bar + AI Reference */}
      <Card variant="surface" padding="md" className="border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-primary/10 text-primary">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <label htmlFor="trip-ledger-select" className="text-xs font-bold uppercase tracking-wider text-text-muted block">
              Active Budget Workspace
            </label>
            <select
              id="trip-ledger-select"
              value={selectedTripId}
              onChange={(e) => handleSelectTrip(e.target.value)}
              className="mt-1 text-base sm:text-lg font-bold text-text bg-surface-2 border-2 border-border rounded-xl px-4 py-2 focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="standalone">Standalone Personal / Group Budget</option>
              {availableTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  Saved Trip: {t.title} ({t.totalDays}d • Est. ₹{t.estimatedTotalBudget.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ledger.aiEstimatedTotal > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-surface-2 border border-border text-xs flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <span>
                AI Estimate: <strong className="text-text font-mono">₹{ledger.aiEstimatedTotal.toLocaleString('en-IN')}</strong>
              </span>
            </div>
          )}

          {availableTrips.some((t) => t.id === ledger.tripId) && (
            <Button type="button" variant="primary" size="sm" onClick={syncLedgerToSavedTrip}>
              Save Budget to Trip
            </Button>
          )}

          <Button type="button" variant="outline" size="sm" onClick={exportCsv} leftIcon={<Download className="w-3.5 h-3.5" />}>
            Export CSV
          </Button>
        </div>
      </Card>

      {toast && (
        <div role="status" className="p-3.5 rounded-2xl bg-primary/10 border border-primary/30 text-sm text-primary font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top 4 Financial Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card variant="surface" padding="md" className="border-t-4 border-t-[#15966A] space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Your Planned Budget</span>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold font-mono text-text">₹</span>
            <input
              type="number"
              min={0}
              aria-label="Overall Planned Budget"
              value={ledger.overallPlannedBudget}
              onChange={(e) =>
                setLedger((prev) => ({
                  ...prev,
                  overallPlannedBudget: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full text-2xl font-bold font-mono text-text bg-surface-2 border border-border rounded-xl px-2.5 py-1 focus:outline-none focus:border-primary"
            />
          </div>
          <span className="text-xs text-text-secondary block">Editable trip ceiling (separate from AI)</span>
        </Card>

        <Card variant="surface" padding="md" className="border-t-4 border-t-[#46A9E8] space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Actual Recorded Spend</span>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#2594DC] dark:text-[#60BAF5]">
            ₹{actualTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <span className="text-xs text-text-secondary block">
            {ledger.expenses.length} recorded {ledger.expenses.length === 1 ? 'expense' : 'expenses'}
          </span>
        </Card>

        <Card variant="surface" padding="md" className="border-t-4 border-t-[#E85D22] space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Per-Person Actual Avg</span>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#c2410c] dark:text-[#FF8E4F]">
            ₹{perPersonActual.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <span className="text-xs text-text-secondary block">Across {ledger.participants.length} participants</span>
        </Card>

        <Card
          variant="surface"
          padding="md"
          className={`border-t-4 space-y-1 ${remainingOverall < 0 ? 'border-t-danger bg-danger/5' : 'border-t-[#EAA30E]'}`}
        >
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Remaining vs Planned</span>
          <div className={`text-2xl sm:text-3xl font-bold font-mono ${remainingOverall < 0 ? 'text-danger' : 'text-[#0F8E63] dark:text-[#22C58E]'}`}>
            {remainingOverall < 0
              ? `-₹${Math.abs(remainingOverall).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
              : `₹${remainingOverall.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`}
          </div>
          <span className="text-xs text-text-secondary block">
            {remainingOverall < 0 ? 'Exceeds planned limit!' : 'Under planned budget'}
          </span>
        </Card>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {[
          { id: 'expenses' as const, label: `Add & Manage Expenses (${ledger.expenses.length})`, icon: Wallet },
          { id: 'settlement' as const, label: `Friends & Group Settlement (${ledger.participants.length})`, icon: Users },
          { id: 'analytics' as const, label: 'Category Budgets & Analytics', icon: PieChart },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 py-3 rounded-2xl text-sm sm:text-[15.5px] font-bold flex items-center gap-2 border-2 transition-all ${
                active
                  ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                  : 'bg-surface border-border text-text-secondary hover:text-text hover:border-border-strong'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: EXPENSES CRUD & 5 SPLIT METHODS ================= */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add / Edit Expense Form */}
          <Card variant="surface" padding="lg" className="lg:col-span-5 border-border space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold font-display text-text flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-primary" />
                <span>{editingExpenseId ? 'Edit Expense' : 'Add Expense'}</span>
              </h3>
              {editingExpenseId && (
                <button type="button" onClick={resetExpenseForm} className="text-xs font-bold text-text-muted hover:text-text">
                  Cancel Edit
                </button>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveExpense} className="space-y-4 text-[15px]">
              <div>
                <label className="block font-semibold text-text mb-1.5">Expense Name</label>
                <input
                  type="text"
                  required
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="e.g. Hotel booking, Breakfast, Petrol"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-2 border-2 border-border text-base text-text focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-text mb-1.5">Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-2 border-2 border-border text-base text-text font-mono font-bold focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-text mb-1.5">Date</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-2 border-2 border-border text-base text-text focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-text mb-1.5">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-2 border-2 border-border text-base text-text focus:outline-none focus:border-primary"
                  >
                    {allCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-text mb-1.5">Paid By</label>
                  <select
                    value={expPaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-surface-2 border-2 border-border text-base text-text focus:outline-none focus:border-primary"
                  >
                    {ledger.participants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Add Custom Category inline */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Create custom category..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-surface-2 border-2 border-border text-sm text-text focus:outline-none focus:border-primary"
                />
                <Button type="button" variant="outline" size="sm" onClick={handleAddCustomCategory}>
                  + Category
                </Button>
              </div>

              {/* 5 Expense-Sharing Methods */}
              <div className="space-y-2 pt-1">
                <label className="block font-semibold text-text">How is this shared?</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'equal' as SplitMethod, label: 'Split Equally' },
                    { id: 'custom' as SplitMethod, label: 'Custom Amounts' },
                    { id: 'percentage' as SplitMethod, label: 'Percentage %' },
                    { id: 'individual' as SplitMethod, label: 'Individual Only' },
                    { id: 'selected' as SplitMethod, label: 'Selected Friends' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSplitMethod(m.id)}
                      className={`py-2.5 px-3 rounded-xl text-sm font-bold border-2 transition-all ${
                        splitMethod === m.id
                          ? 'bg-primary text-on-primary border-primary shadow-glow-primary'
                          : 'bg-surface-2 text-text-secondary border-border hover:border-border-strong hover:text-text'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Split Inputs */}
              {(splitMethod === 'selected' || splitMethod === 'individual') && (
                <div className="p-3 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-text-muted block">
                    {splitMethod === 'individual' ? 'Assign solely to:' : 'Include participants:'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ledger.participants.map((p) => {
                      const active = selectedParticipants.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            if (splitMethod === 'individual') {
                              setSelectedParticipants([p.id]);
                            } else {
                              setSelectedParticipants((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((x) => x !== p.id)
                                  : [...prev, p.id]
                              );
                            }
                          }}
                          className={`px-3 py-1 rounded-full text-xs font-bold border ${
                            active ? 'bg-primary text-primary-on border-primary' : 'bg-surface text-text-secondary border-border'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {splitMethod === 'custom' && (
                <div className="p-3 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-text-muted block">Enter INR amount per person:</span>
                  {ledger.participants.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text">{p.name}</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={customSplitMap[p.id] || ''}
                        onChange={(e) => setCustomSplitMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="0"
                        className="w-28 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs font-mono text-right"
                      />
                    </div>
                  ))}
                </div>
              )}

              {splitMethod === 'percentage' && (
                <div className="p-3 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-text-muted block">Enter percentage (%) per person (Total 100%):</span>
                  {ledger.participants.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text">{p.name}</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={percentageMap[p.id] || ''}
                        onChange={(e) => setPercentageMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="0%"
                        className="w-24 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs font-mono text-right"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block font-semibold text-text mb-1">Optional Note</label>
                <input
                  type="text"
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="Optional receipt details or remarks..."
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-2 border border-border text-text focus:outline-none focus:border-primary"
                />
              </div>

              <Button type="submit" variant="primary" size="lg" className="w-full rounded-2xl">
                {editingExpenseId ? 'Update Expense' : 'Add Expense'}
              </Button>
            </form>
          </Card>

          {/* Expense History List */}
          <Card variant="surface" padding="lg" className="lg:col-span-7 border-border space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold font-display text-text">Expense History</h3>
              <Badge variant="primary">{ledger.expenses.length} Items</Badge>
            </div>

            {ledger.expenses.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Calculator className="w-10 h-10 text-primary/40 mx-auto" />
                <p className="text-sm font-semibold text-text">No expenses recorded yet</p>
                <p className="text-xs text-text-secondary max-w-sm mx-auto">
                  Add hotels, fuel, food, tickets, or custom group expenses on the left — Yatrio calculates exact paise-level shares and settlements automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {ledger.expenses.map((exp) => {
                  const payerName = ledger.participants.find((p) => p.id === exp.paidById)?.name || 'Unknown';
                  return (
                    <div
                      key={exp.id}
                      className="p-4 rounded-2xl bg-surface-2/65 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm sm:text-base font-bold text-text">{exp.name}</strong>
                          <Badge variant="neutral" size="sm">{exp.category}</Badge>
                          <Badge variant="accent" size="sm" className="capitalize">{exp.splitMethod}</Badge>
                        </div>
                        <p className="text-xs text-text-secondary">
                          Paid by <strong>{payerName}</strong> on {exp.date}
                          {exp.note ? ` • "${exp.note}"` : ''}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span className="text-lg font-bold font-mono text-text">
                          ₹{exp.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </span>

                        {deleteConfirmId === exp.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteExpense(exp.id)}
                              className="px-2.5 py-1 rounded-lg bg-danger text-white text-xs font-bold"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="p-1 rounded-lg bg-surface border border-border text-text-muted"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditExpense(exp)}
                              title="Edit or rename expense"
                              className="p-2 rounded-xl bg-surface border border-border text-text-secondary hover:text-primary"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(exp.id)}
                              title="Delete expense"
                              className="p-2 rounded-xl bg-surface border border-border text-text-secondary hover:text-danger"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================= TAB 2: FRIENDS & GROUP SETTLEMENT ================= */}
      {activeTab === 'settlement' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Friends Management */}
          <Card variant="surface" padding="lg" className="lg:col-span-5 border-border space-y-5">
            <div className="border-b border-border pb-3">
              <h3 className="text-lg font-bold font-display text-text flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-primary" />
                <span>Friends & Participants ({ledger.participants.length})</span>
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Add, rename, or manage trip friends anytime (no Yatrio account required).
              </p>
            </div>

            <form onSubmit={handleAddFriend} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  placeholder="Friend name (e.g. Rohan)"
                  className="flex-1 px-3 py-2 rounded-xl bg-surface-2 border border-border text-sm text-text"
                />
                <Button type="submit" variant="primary" size="sm">Add Friend</Button>
              </div>
              <input
                type="email"
                value={newFriendEmail}
                onChange={(e) => setNewFriendEmail(e.target.value)}
                placeholder="Optional Yatrio account email link"
                className="w-full px-3 py-1.5 rounded-xl bg-surface-2 border border-border text-xs text-text"
              />
            </form>

            <div className="space-y-2">
              {ledger.participants.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-surface-2 border border-border flex items-center justify-between gap-2">
                  {renamingId === p.id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded-lg bg-surface border border-border text-sm"
                      />
                      <button type="button" onClick={() => handleRenameFriend(p.id)} className="p-1 text-primary">
                        <Check className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setRenamingId(null)} className="p-1 text-text-muted">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <strong className="text-sm text-text block">{p.name}</strong>
                        {p.linkedEmail && <span className="text-[11px] text-primary">{p.linkedEmail}</span>}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameValue(p.name);
                          }}
                          className="p-1.5 rounded-lg hover:bg-surface text-text-secondary"
                          title="Rename participant"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {ledger.participants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveFriend(p.id)}
                            className="p-1.5 rounded-lg hover:bg-danger/10 text-text-muted hover:text-danger"
                            title="Remove participant"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Group Settlement Dashboard */}
          <Card variant="surface" padding="lg" className="lg:col-span-7 border-border space-y-5">
            <div className="border-b border-border pb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold font-display text-text">Group Settlement Dashboard</h3>
                <p className="text-xs text-text-secondary">
                  Exact paid amounts vs assigned share across {ledger.participants.length} participants.
                </p>
              </div>
              <Badge variant="primary">Total: ₹{actualTotal.toLocaleString('en-IN')}</Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border text-text-muted">
                    <th className="py-2 pr-3 font-bold">Person</th>
                    <th className="py-2 px-3 font-bold text-right">Paid</th>
                    <th className="py-2 px-3 font-bold text-right">Share</th>
                    <th className="py-2 pl-3 font-bold text-right">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {balances.map((b) => (
                    <tr key={b.participantId}>
                      <td className="py-2.5 pr-3 font-bold text-text">{b.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono">₹{b.paidINR.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono">₹{b.shareINR.toLocaleString('en-IN')}</td>
                      <td
                        className={`py-2.5 pl-3 text-right font-bold font-mono ${
                          b.netBalanceINR > 0
                            ? 'text-[#15966A]'
                            : b.netBalanceINR < 0
                            ? 'text-danger'
                            : 'text-text-muted'
                        }`}
                      >
                        {b.netBalanceINR > 0
                          ? `+₹${b.netBalanceINR.toLocaleString('en-IN')}`
                          : b.netBalanceINR < 0
                          ? `-₹${Math.abs(b.netBalanceINR).toLocaleString('en-IN')}`
                          : '₹0 (Settled)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Suggested Settlement Transfers */}
            <div className="space-y-3 pt-2 border-t border-border">
              <h4 className="text-sm font-bold text-text">Suggested Settlements</h4>
              {suggestedSettlements.length === 0 ? (
                <p className="text-xs text-[#15966A] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All balances are currently settled!</span>
                </p>
              ) : (
                <div className="space-y-2">
                  {suggestedSettlements.map((s, idx) => (
                    <div
                      key={`${s.fromId}-${s.toId}-${idx}`}
                      className="p-3 rounded-2xl bg-surface-2 border border-border flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 text-sm">
                        <strong className="text-danger">{s.fromName}</strong>
                        <ArrowRight className="w-4 h-4 text-text-muted" />
                        <strong className="text-[#15966A]">{s.toName}</strong>
                        <span className="font-bold font-mono text-text ml-1">
                          ₹{s.amountINR.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleMarkSettlementPaid(s.fromId, s.toId, s.amountINR)}
                      >
                        Mark Paid
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3 rounded-xl bg-surface-2/80 border border-border text-[11px] text-text-muted flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  Disclosure: Marking a settlement paid records the transfer inside your Yatrio trip ledger only; no live bank or UPI transaction is executed automatically.
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ================= TAB 3: PERSONAL CATEGORY BUDGETS & ANALYTICS ================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <Card variant="surface" padding="lg" className="border-border space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-lg font-bold font-display text-text">
                  Personal Category Budgets (Planned vs Actual)
                </h3>
                <p className="text-xs text-text-secondary">
                  Set custom planned limits per category and spot overspending instantly.
                </p>
              </div>
              {ledger.aiEstimatedTotal > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const fresh = createDefaultTripLedger({
                      tripId: ledger.tripId,
                      tripTitle: ledger.tripTitle,
                      destination: ledger.destination,
                      days: ledger.days,
                      travellersCount: ledger.participants.length,
                      aiEstimatedTotal: ledger.aiEstimatedTotal,
                    });
                    setLedger((prev) => ({
                      ...prev,
                      overallPlannedBudget: fresh.aiEstimatedTotal,
                      plannedByCategory: fresh.plannedByCategory,
                    }));
                    setToast('Planned limits aligned to AI baseline (recorded expenses preserved).');
                    setTimeout(() => setToast(''), 2500);
                  }}
                >
                  Apply AI Baseline to Planned Limits
                </Button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border text-text-muted">
                    <th className="py-2 pr-3 font-bold">Category</th>
                    <th className="py-2 px-3 font-bold text-right">Planned (₹)</th>
                    <th className="py-2 px-3 font-bold text-right">Actual (₹)</th>
                    <th className="py-2 px-3 font-bold text-right">Remaining</th>
                    <th className="py-2 pl-3 font-bold">Usage Bar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {categoryRows.map((row) => (
                    <tr key={row.category} className={row.isOverBudget ? 'bg-danger/5' : ''}>
                      <td className="py-2.5 pr-3 font-semibold text-text">
                        {row.category}
                        {row.isOverBudget && (
                          <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-danger text-white">
                            Over Budget
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Planned budget for ${row.category}`}
                          value={ledger.plannedByCategory[row.category] ?? 0}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setLedger((prev) => ({
                              ...prev,
                              plannedByCategory: { ...prev.plannedByCategory, [row.category]: v },
                            }));
                          }}
                          className="w-24 px-2 py-1 rounded-lg bg-surface-2 border border-border text-right font-mono text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        ₹{row.actualINR.toLocaleString('en-IN')}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold ${
                          row.remainingINR < 0 ? 'text-danger' : 'text-[#15966A]'
                        }`}
                      >
                        {row.remainingINR < 0
                          ? `-₹${Math.abs(row.remainingINR).toLocaleString('en-IN')}`
                          : `₹${row.remainingINR.toLocaleString('en-IN')}`}
                      </td>
                      <td className="py-2.5 pl-3 w-40">
                        <div className="w-full h-2.5 rounded-full bg-surface-2 overflow-hidden border border-border-subtle">
                          <div
                            className={`h-full rounded-full transition-all ${
                              row.isOverBudget ? 'bg-danger' : 'bg-primary'
                            }`}
                            style={{ width: `${Math.min(100, row.percentUsed)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <AuthPromptModal
        open={showBudgetAuthPrompt}
        onClose={() => setShowBudgetAuthPrompt(false)}
        title="Sign In to Sync Your Budget"
        message="Create a free Yatrio account to save your trip budget, expenses, and friend settlements permanently."
        actionType="save_budget"
        returnTo="/budget"
      />
    </div>
  );
};
