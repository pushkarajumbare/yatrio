export const PREDEFINED_EXPENSE_CATEGORIES = [
  'Transportation',
  'Accommodation',
  'Food and Drinks',
  'Activities and Experiences',
  'Entry Tickets',
  'Shopping',
  'Fuel',
  'Parking and Toll',
  'Local Transport',
  'Permits',
  'Emergency Expenses',
  'Miscellaneous',
] as const;

export type SplitMethod =
  | 'equal'
  | 'custom'
  | 'percentage'
  | 'individual'
  | 'selected';

export interface BudgetParticipant {
  id: string;
  name: string;
  linkedEmail?: string;
}

export interface ExpenseEntry {
  id: string;
  name: string;
  category: string;
  amount: number; // INR (supports paise decimals e.g. 100.50)
  paidById: string;
  date: string;
  note?: string;
  splitMethod: SplitMethod;
  participantIds: string[]; // used for equal / selected / individual (1 ID) / custom / percentage
  customAmounts?: Record<string, number>; // participantId -> INR amount
  percentages?: Record<string, number>; // participantId -> 0..100
}

export interface SettlementPayment {
  id: string;
  fromId: string;
  toId: string;
  amount: number; // INR
  date: string;
  note?: string;
}

export interface TripBudgetLedger {
  tripId: string; // 'standalone' or saved Itinerary.id
  tripTitle: string;
  destination: string;
  days: number;
  currencySymbol: string;
  aiEstimatedTotal: number;
  overallPlannedBudget: number;
  plannedByCategory: Record<string, number>;
  customCategories: string[];
  participants: BudgetParticipant[];
  expenses: ExpenseEntry[];
  settlements: SettlementPayment[];
  updatedAt: string;
}

export interface ParticipantBalance {
  participantId: string;
  name: string;
  paidINR: number;
  shareINR: number;
  settledPaidINR: number;
  settledReceivedINR: number;
  netBalanceINR: number; // > 0 means owed back to them; < 0 means they owe the group
  owesINR: number;
  receivableINR: number;
}

export interface SuggestedSettlement {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountINR: number;
}

export interface CategoryBudgetRow {
  category: string;
  plannedINR: number;
  actualINR: number;
  remainingINR: number;
  isOverBudget: boolean;
  percentUsed: number;
}

export function toPaise(inr: number): number {
  if (!Number.isFinite(inr)) return 0;
  return Math.round(inr * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function validateExpenseEntry(
  expense: Omit<ExpenseEntry, 'id'>,
  participants: BudgetParticipant[]
): { valid: boolean; error?: string } {
  if (!expense.name || !expense.name.trim()) {
    return { valid: false, error: 'Expense name is required.' };
  }
  if (!Number.isFinite(expense.amount) || expense.amount <= 0) {
    return { valid: false, error: 'Amount must be greater than zero.' };
  }
  const amountPaise = toPaise(expense.amount);
  const participantSet = new Set(participants.map((p) => p.id));
  if (!participantSet.has(expense.paidById)) {
    return { valid: false, error: 'Selected payer does not exist in participants.' };
  }

  if (expense.splitMethod === 'selected' || expense.splitMethod === 'individual') {
    const validTargets = (expense.participantIds || []).filter((id) => participantSet.has(id));
    if (validTargets.length === 0) {
      return { valid: false, error: 'Select at least one participant to share this expense.' };
    }
  }

  if (expense.splitMethod === 'custom') {
    const entries = Object.entries(expense.customAmounts || {}).filter(([id]) =>
      participantSet.has(id)
    );
    if (entries.length === 0) {
      return { valid: false, error: 'Enter custom split amounts for participants.' };
    }
    let sumPaise = 0;
    for (const [, val] of entries) {
      if (!Number.isFinite(val) || val < 0) {
        return { valid: false, error: 'Custom split amounts cannot be negative.' };
      }
      sumPaise += toPaise(val);
    }
    if (sumPaise !== amountPaise) {
      return {
        valid: false,
        error: `Custom split sum (₹${fromPaise(sumPaise).toFixed(2)}) must equal total expense (₹${fromPaise(amountPaise).toFixed(2)}).`,
      };
    }
  }

  if (expense.splitMethod === 'percentage') {
    const entries = Object.entries(expense.percentages || {}).filter(([id]) =>
      participantSet.has(id)
    );
    if (entries.length === 0) {
      return { valid: false, error: 'Enter percentage shares adding up to 100%.' };
    }
    let pctBps = 0; // basis points: 100% = 10000
    for (const [, val] of entries) {
      if (!Number.isFinite(val) || val < 0) {
        return { valid: false, error: 'Percentage shares cannot be negative.' };
      }
      pctBps += Math.round(val * 100);
    }
    if (Math.abs(pctBps - 10000) > 1) {
      return {
        valid: false,
        error: `Percentages total ${(pctBps / 100).toFixed(2)}% — must equal 100%.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Computes exact per-participant share in integer paise so sum(shares) === toPaise(expense.amount) ALWAYS.
 */
export function computeExpenseSharesPaise(
  expense: ExpenseEntry,
  participants: BudgetParticipant[]
): Record<string, number> {
  const totalPaise = toPaise(expense.amount);
  const result: Record<string, number> = {};
  if (totalPaise <= 0 || participants.length === 0) return result;

  const validIds = new Set(participants.map((p) => p.id));

  if (expense.splitMethod === 'individual') {
    const targetId =
      expense.participantIds.find((id) => validIds.has(id)) ||
      (validIds.has(expense.paidById) ? expense.paidById : participants[0].id);
    result[targetId] = totalPaise;
    return result;
  }

  if (expense.splitMethod === 'custom' && expense.customAmounts) {
    let allocated = 0;
    for (const p of participants) {
      const val = expense.customAmounts[p.id];
      if (typeof val === 'number' && val > 0) {
        const pPaise = toPaise(val);
        result[p.id] = pPaise;
        allocated += pPaise;
      }
    }
    // Adjust 1-paise edge rounding cleanly if needed
    const diff = totalPaise - allocated;
    if (diff !== 0 && Object.keys(result).length > 0) {
      const firstKey = Object.keys(result)[0];
      result[firstKey] = Math.max(0, result[firstKey] + diff);
    }
    return result;
  }

  if (expense.splitMethod === 'percentage' && expense.percentages) {
    const active = participants.filter((p) => (expense.percentages?.[p.id] ?? 0) > 0);
    let allocated = 0;
    active.forEach((p, idx) => {
      const pct = expense.percentages?.[p.id] ?? 0;
      if (idx === active.length - 1) {
        result[p.id] = Math.max(0, totalPaise - allocated);
      } else {
        const share = Math.round((totalPaise * pct) / 100);
        result[p.id] = share;
        allocated += share;
      }
    });
    return result;
  }

  // 'equal' or 'selected'
  const targets =
    expense.splitMethod === 'selected'
      ? participants.filter((p) => expense.participantIds.includes(p.id))
      : participants;

  const pool = targets.length > 0 ? targets : participants;
  const baseShare = Math.floor(totalPaise / pool.length);
  const remainder = totalPaise - baseShare * pool.length;

  pool.forEach((p, idx) => {
    result[p.id] = baseShare + (idx < remainder ? 1 : 0);
  });

  return result;
}

export function computeParticipantBalances(
  ledger: Pick<TripBudgetLedger, 'participants' | 'expenses' | 'settlements'>
): ParticipantBalance[] {
  const paidPaiseMap = new Map<string, number>();
  const sharePaiseMap = new Map<string, number>();
  const settledPaidMap = new Map<string, number>();
  const settledReceivedMap = new Map<string, number>();

  for (const p of ledger.participants) {
    paidPaiseMap.set(p.id, 0);
    sharePaiseMap.set(p.id, 0);
    settledPaidMap.set(p.id, 0);
    settledReceivedMap.set(p.id, 0);
  }

  for (const exp of ledger.expenses) {
    const amountPaise = toPaise(exp.amount);
    if (paidPaiseMap.has(exp.paidById)) {
      paidPaiseMap.set(exp.paidById, (paidPaiseMap.get(exp.paidById) || 0) + amountPaise);
    }
    const shares = computeExpenseSharesPaise(exp, ledger.participants);
    for (const [pid, sharePaise] of Object.entries(shares)) {
      if (sharePaiseMap.has(pid)) {
        sharePaiseMap.set(pid, (sharePaiseMap.get(pid) || 0) + sharePaise);
      }
    }
  }

  for (const s of ledger.settlements) {
    const sPaise = toPaise(s.amount);
    if (settledPaidMap.has(s.fromId)) {
      settledPaidMap.set(s.fromId, (settledPaidMap.get(s.fromId) || 0) + sPaise);
    }
    if (settledReceivedMap.has(s.toId)) {
      settledReceivedMap.set(s.toId, (settledReceivedMap.get(s.toId) || 0) + sPaise);
    }
  }

  return ledger.participants.map((p) => {
    const paidP = paidPaiseMap.get(p.id) || 0;
    const shareP = sharePaiseMap.get(p.id) || 0;
    const sPaidP = settledPaidMap.get(p.id) || 0;
    const sRecP = settledReceivedMap.get(p.id) || 0;

    // Net balance: (actual paid - assigned share) + (settlements paid out - settlements received)
    const netP = paidP - shareP + sPaidP - sRecP;
    return {
      participantId: p.id,
      name: p.name,
      paidINR: fromPaise(paidP),
      shareINR: fromPaise(shareP),
      settledPaidINR: fromPaise(sPaidP),
      settledReceivedINR: fromPaise(sRecP),
      netBalanceINR: fromPaise(netP),
      owesINR: netP < 0 ? fromPaise(-netP) : 0,
      receivableINR: netP > 0 ? fromPaise(netP) : 0,
    };
  });
}

export function computeMinimalSettlements(balances: ParticipantBalance[]): SuggestedSettlement[] {
  const debtors = balances
    .filter((b) => toPaise(b.netBalanceINR) < 0)
    .map((b) => ({ id: b.participantId, name: b.name, amountPaise: toPaise(-b.netBalanceINR) }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const creditors = balances
    .filter((b) => toPaise(b.netBalanceINR) > 0)
    .map((b) => ({ id: b.participantId, name: b.name, amountPaise: toPaise(b.netBalanceINR) }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const transfers: SuggestedSettlement[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const settlePaise = Math.min(d.amountPaise, c.amountPaise);

    if (settlePaise > 0) {
      transfers.push({
        fromId: d.id,
        fromName: d.name,
        toId: c.id,
        toName: c.name,
        amountINR: fromPaise(settlePaise),
      });
    }

    d.amountPaise -= settlePaise;
    c.amountPaise -= settlePaise;
    if (d.amountPaise <= 0) i++;
    if (c.amountPaise <= 0) j++;
  }

  return transfers;
}

export function computeCategorySummary(ledger: TripBudgetLedger): CategoryBudgetRow[] {
  const allCats = Array.from(
    new Set([
      ...PREDEFINED_EXPENSE_CATEGORIES,
      ...ledger.customCategories,
      ...ledger.expenses.map((e) => e.category),
      ...Object.keys(ledger.plannedByCategory),
    ])
  );

  const actualPaiseByCat = new Map<string, number>();
  for (const exp of ledger.expenses) {
    actualPaiseByCat.set(
      exp.category,
      (actualPaiseByCat.get(exp.category) || 0) + toPaise(exp.amount)
    );
  }

  return allCats.map((cat) => {
    const plannedP = toPaise(ledger.plannedByCategory[cat] || 0);
    const actualP = actualPaiseByCat.get(cat) || 0;
    const remP = plannedP - actualP;
    const pct = plannedP > 0 ? Math.round((actualP / plannedP) * 100) : actualP > 0 ? 100 : 0;

    return {
      category: cat,
      plannedINR: fromPaise(plannedP),
      actualINR: fromPaise(actualP),
      remainingINR: fromPaise(remP),
      isOverBudget: plannedP > 0 ? actualP > plannedP : false,
      percentUsed: pct,
    };
  });
}

export function createDefaultTripLedger(params: {
  tripId: string;
  tripTitle: string;
  destination: string;
  days: number;
  travellersCount: number;
  aiEstimatedTotal: number;
  currencySymbol?: string;
}): TripBudgetLedger {
  const count = Math.max(1, params.travellersCount || 1);
  const participants: BudgetParticipant[] = [{ id: 'p-you', name: 'You' }];
  for (let idx = 1; idx < count; idx++) {
    participants.push({
      id: `p-friend-${idx}`,
      name: `Friend ${String.fromCharCode(64 + idx)}`,
    });
  }

  const aiTotal = Math.max(0, Math.round(params.aiEstimatedTotal || params.days * count * 3000));
  const plannedByCategory: Record<string, number> = {
    Accommodation: Math.round(aiTotal * 0.35),
    Transportation: Math.round(aiTotal * 0.2),
    'Food and Drinks': Math.round(aiTotal * 0.2),
    'Activities and Experiences': Math.round(aiTotal * 0.1),
    'Entry Tickets': Math.round(aiTotal * 0.05),
    'Local Transport': Math.round(aiTotal * 0.05),
    Miscellaneous: Math.round(aiTotal * 0.05),
  };

  return {
    tripId: params.tripId,
    tripTitle: params.tripTitle,
    destination: params.destination,
    days: Math.max(1, params.days || 1),
    currencySymbol: params.currencySymbol || '₹',
    aiEstimatedTotal: aiTotal,
    overallPlannedBudget: aiTotal,
    plannedByCategory,
    customCategories: [],
    participants,
    expenses: [],
    settlements: [],
    updatedAt: new Date().toISOString(),
  };
}

const BUDGET_STORAGE_KEY = 'yatrio_trip_budgets_v1';

export function loadAllTripBudgets(): Record<string, TripBudgetLedger> {
  try {
    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TripBudgetLedger>) : {};
  } catch {
    return {};
  }
}

export function saveTripBudgetLedger(ledger: TripBudgetLedger): void {
  try {
    const all = loadAllTripBudgets();
    all[ledger.tripId] = { ...ledger, updatedAt: new Date().toISOString() };
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}
