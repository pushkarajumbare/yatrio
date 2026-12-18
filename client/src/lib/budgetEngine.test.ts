import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PREDEFINED_EXPENSE_CATEGORIES,
  createDefaultTripLedger,
  validateExpenseEntry,
  computeExpenseSharesPaise,
  computeParticipantBalances,
  computeMinimalSettlements,
  computeCategorySummary,
  fromPaise,
  toPaise,
} from './budgetEngine.js';

describe('Advanced Personal & Group Budget Engine', () => {
  it('contains all 12 predefined expense categories', () => {
    assert.equal(PREDEFINED_EXPENSE_CATEGORIES.length, 12);
    assert.ok(PREDEFINED_EXPENSE_CATEGORIES.includes('Fuel'));
    assert.ok(PREDEFINED_EXPENSE_CATEGORIES.includes('Permits'));
    assert.ok(PREDEFINED_EXPENSE_CATEGORIES.includes('Emergency Expenses'));
  });

  it('handles solo traveller expenses cleanly', () => {
    const ledger = createDefaultTripLedger({
      tripId: 'solo-1',
      tripTitle: 'Solo Varanasi',
      destination: 'Varanasi',
      days: 2,
      travellersCount: 1,
      aiEstimatedTotal: 6000,
    });
    ledger.expenses.push({
      id: 'e1',
      name: 'Train Ticket',
      category: 'Transportation',
      amount: 1450.5,
      paidById: 'p-you',
      date: '2026-12-20',
      splitMethod: 'equal',
      participantIds: ['p-you'],
    });
    const balances = computeParticipantBalances(ledger);
    assert.equal(balances.length, 1);
    assert.equal(balances[0].paidINR, 1450.5);
    assert.equal(balances[0].shareINR, 1450.5);
    assert.equal(balances[0].netBalanceINR, 0);
  });

  it('handles equal split with exact paise rounding across 3 friends', () => {
    const participants = [
      { id: 'u1', name: 'You' },
      { id: 'u2', name: 'Friend A' },
      { id: 'u3', name: 'Friend B' },
    ];
    const shares = computeExpenseSharesPaise(
      {
        id: 'e1',
        name: 'Snacks',
        category: 'Food and Drinks',
        amount: 100,
        paidById: 'u1',
        date: '2026-12-20',
        splitMethod: 'equal',
        participantIds: ['u1', 'u2', 'u3'],
      },
      participants
    );
    const totalPaise = Object.values(shares).reduce((s, v) => s + v, 0);
    assert.equal(totalPaise, toPaise(100));
    assert.equal(fromPaise(shares.u1), 33.34);
    assert.equal(fromPaise(shares.u2), 33.33);
    assert.equal(fromPaise(shares.u3), 33.33);
  });

  it('handles 4 friends hotel example accurately and generates minimal settlement transfers', () => {
    const ledger = createDefaultTripLedger({
      tripId: 'matheran-4',
      tripTitle: 'Matheran Weekend Trip',
      destination: 'Matheran',
      days: 2,
      travellersCount: 4,
      aiEstimatedTotal: 12000,
    });
    ledger.expenses.push({
      id: 'h1',
      name: 'Hotel Booking',
      category: 'Accommodation',
      amount: 4000,
      paidById: 'p-you',
      date: '2026-12-20',
      splitMethod: 'equal',
      participantIds: ledger.participants.map((p) => p.id),
    });

    const balances = computeParticipantBalances(ledger);
    const you = balances.find((b) => b.participantId === 'p-you')!;
    const fA = balances.find((b) => b.participantId === 'p-friend-1')!;
    assert.equal(you.paidINR, 4000);
    assert.equal(you.shareINR, 1000);
    assert.equal(you.netBalanceINR, 3000);
    assert.equal(fA.netBalanceINR, -1000);

    const settlements = computeMinimalSettlements(balances);
    assert.equal(settlements.length, 3);
    settlements.forEach((t) => {
      assert.equal(t.toId, 'p-you');
      assert.equal(t.amountINR, 1000);
    });
  });

  it('supports custom split, percentage split, individual, selected participants & friend joining later', () => {
    const ledger = createDefaultTripLedger({
      tripId: 'grp-2',
      tripTitle: 'Lonavala Group',
      destination: 'Lonavala',
      days: 3,
      travellersCount: 2,
      aiEstimatedTotal: 10000,
    });
    // Friend joins later
    ledger.participants.push({ id: 'p-friend-2', name: 'Riya' });

    // Validate invalid custom & percentage splits fail
    const badCustom = validateExpenseEntry(
      {
        name: 'Bad Split',
        category: 'Food and Drinks',
        amount: 3000,
        paidById: 'p-you',
        date: '2026-12-20',
        splitMethod: 'custom',
        participantIds: ['p-you', 'p-friend-1'],
        customAmounts: { 'p-you': 1000, 'p-friend-1': 500 },
      },
      ledger.participants
    );
    assert.equal(badCustom.valid, false);

    const badPct = validateExpenseEntry(
      {
        name: 'Bad Pct',
        category: 'Shopping',
        amount: 1000,
        paidById: 'p-you',
        date: '2026-12-20',
        splitMethod: 'percentage',
        participantIds: ['p-you', 'p-friend-1'],
        percentages: { 'p-you': 60, 'p-friend-1': 30 },
      },
      ledger.participants
    );
    assert.equal(badPct.valid, false);

    // Valid custom, percentage, individual, selected expenses
    ledger.expenses.push(
      {
        id: 'e-custom',
        name: 'Hotel Room',
        category: 'Accommodation',
        amount: 3000,
        paidById: 'p-you',
        date: '2026-12-20',
        splitMethod: 'custom',
        participantIds: ['p-you', 'p-friend-1', 'p-friend-2'],
        customAmounts: { 'p-you': 1200, 'p-friend-1': 1000, 'p-friend-2': 800 },
      },
      {
        id: 'e-pct',
        name: 'Cab',
        category: 'Local Transport',
        amount: 1000,
        paidById: 'p-friend-1',
        date: '2026-12-20',
        splitMethod: 'percentage',
        participantIds: ['p-you', 'p-friend-1'],
        percentages: { 'p-you': 60, 'p-friend-1': 40 },
      },
      {
        id: 'e-ind',
        name: 'Souvenir',
        category: 'Shopping',
        amount: 500,
        paidById: 'p-friend-2',
        date: '2026-12-20',
        splitMethod: 'individual',
        participantIds: ['p-friend-2'],
      },
      {
        id: 'e-sel',
        name: 'Entry Tickets',
        category: 'Entry Tickets',
        amount: 400,
        paidById: 'p-you',
        date: '2026-12-21',
        splitMethod: 'selected',
        participantIds: ['p-you', 'p-friend-2'],
      }
    );

    // Partial settlement: Riya (p-friend-2) pays You 500 of 1000 owed
    ledger.settlements.push({
      id: 's1',
      fromId: 'p-friend-2',
      toId: 'p-you',
      amount: 500,
      date: '2026-12-21',
    });

    const balances = computeParticipantBalances(ledger);
    const you = balances.find((b) => b.participantId === 'p-you')!;
    const riya = balances.find((b) => b.participantId === 'p-friend-2')!;
    // You paid 3400, share = 1200+600+200 = 2000, settledReceived = 500 => net +900
    assert.equal(you.netBalanceINR, 900);
    // Riya paid 500, share = 800+500+200 = 1500, settledPaid = 500 => net -500
    assert.equal(riya.netBalanceINR, -500);
  });

  it('detects category budget overruns accurately', () => {
    const ledger = createDefaultTripLedger({
      tripId: 'cat-1',
      tripTitle: 'Pune Trip',
      destination: 'Pune',
      days: 2,
      travellersCount: 1,
      aiEstimatedTotal: 5000,
    });
    ledger.plannedByCategory['Food and Drinks'] = 1500;
    ledger.expenses.push({
      id: 'f1',
      name: 'Dinner',
      category: 'Food and Drinks',
      amount: 1700,
      paidById: 'p-you',
      date: '2026-12-20',
      splitMethod: 'equal',
      participantIds: ['p-you'],
    });
    const rows = computeCategorySummary(ledger);
    const foodRow = rows.find((r) => r.category === 'Food and Drinks')!;
    assert.equal(foodRow.plannedINR, 1500);
    assert.equal(foodRow.actualINR, 1700);
    assert.equal(foodRow.remainingINR, -200);
    assert.equal(foodRow.isOverBudget, true);
  });
});
