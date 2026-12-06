import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOverdueCustomers,
  createDemoData,
  executeCoreTool,
  getDailySummary,
} from './ledgerEngine';

const FIXED_NOW = new Date('2026-12-06T12:00:00.000Z');

test('createDemoData seeds 6 customers, 3 overdue (>8 days), and 8 stock items', () => {
  const data = createDemoData(FIXED_NOW);
  assert.equal(data.customers.length, 6);
  assert.equal(data.stock.length, 8);

  const overdue = computeOverdueCustomers(data, 7, FIXED_NOW);
  assert.equal(overdue.length, 3);
  assert.deepEqual(
    overdue.map((c) => c.customer_name),
    ['Rashid Bhai', 'Sana Aunty', 'Usman'],
  );
  assert.ok(overdue.every((c) => c.days_overdue >= 8));
});

test('add_udhaar updates customer balance and prepends ledger entry', () => {
  const initial = createDemoData(FIXED_NOW);
  const { state, result } = executeCoreTool(
    initial,
    'add_udhaar',
    { customer_name: 'Ahmed', amount: 800, items: '2 kilo cheeni' },
    FIXED_NOW,
  );

  assert.equal(result.ok, true);
  assert.equal(result.new_total_balance, 2200);
  const ahmed = state.customers.find((c) => c.name === 'Ahmed');
  assert.equal(ahmed?.total_balance, 2200);
  assert.equal(state.ledger[0].customer, 'Ahmed');
  assert.equal(state.ledger[0].amount, 800);
  assert.equal(state.ledger[0].type, 'udhaar');
});

test('record_payment reduces balance and records last_payment_date', () => {
  const initial = createDemoData(FIXED_NOW);
  const { state, result } = executeCoreTool(
    initial,
    'record_payment',
    { customer_name: 'Bilal', amount: 500 },
    FIXED_NOW,
  );

  assert.equal(result.ok, true);
  assert.equal(result.remaining_balance, 0);
  const bilal = state.customers.find((c) => c.name === 'Bilal');
  assert.equal(bilal?.total_balance, 0);
  assert.equal(bilal?.last_payment_date, FIXED_NOW.toISOString());
});

test('check_stock and update_stock resolve Urdu/Punjabi synonyms accurately', () => {
  const initial = createDemoData(FIXED_NOW);
  const check = executeCoreTool(initial, 'check_stock', { item: 'khand' }, FIXED_NOW);
  assert.equal(check.result.ok, true);
  assert.equal(check.result.item, 'cheeni');
  assert.equal(check.result.is_low, true);

  const updated = executeCoreTool(
    initial,
    'update_stock',
    { item: 'cheeni', quantity_change: -2 },
    FIXED_NOW,
  );
  assert.equal(updated.result.ok, true);
  assert.equal(updated.result.new_quantity, 2);
});

test('get_daily_summary calculates accurate totals and top debtor', () => {
  const initial = createDemoData(FIXED_NOW);
  const summary = getDailySummary(initial, FIXED_NOW);
  assert.equal(summary.total_market_udhaar_pkr, 8000);
  assert.equal(summary.top_debtor?.name, 'Rashid Bhai');
  assert.equal(summary.overdue_customers_over_7_days, 3);
  assert.equal(summary.low_stock_items.length, 4);
});
