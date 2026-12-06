/**
 * Pure ledger, customer balance, stock, and overdue calculation engine for Munshi.
 * Shared by the Express Gemini tool runner, React client state, and node:test unit tests.
 */

export type LedgerEntryType = 'udhaar' | 'payment';

export interface Customer {
  name: string;
  total_balance: number;
  last_payment_date: string | null;
}

export interface LedgerEntry {
  id: string;
  customer: string;
  type: LedgerEntryType;
  amount: number;
  items: string;
  date: string;
}

export interface StockItem {
  item: string;
  quantity: number;
  low_stock_threshold: number;
  unit: string;
}

export interface ShopState {
  customers: Customer[];
  ledger: LedgerEntry[];
  stock: StockItem[];
}

export interface OverdueCustomer {
  customer_name: string;
  total_balance: number;
  days_overdue: number;
  oldest_unpaid_date: string;
  recent_items: string;
  last_payment_date: string;
}

export interface DailySummary {
  ok: true;
  date: string;
  today_transactions_count: number;
  today_udhaar_given_pkr: number;
  today_payments_recovered_pkr: number;
  today_total_activity_pkr: number;
  total_market_udhaar_pkr: number;
  top_debtor: { name: string; balance_pkr: number } | null;
  overdue_customers_over_7_days: number;
  low_stock_items: Array<{
    item: string;
    quantity: number;
    unit: string;
    threshold: number;
  }>;
}

export interface ToolExecutionResult {
  ok: boolean;
  ambiguous?: boolean;
  matches?: string[];
  error?: string;
  [key: string]: unknown;
}

const ITEM_SYNONYMS: Record<string, string[]> = {
  cheeni: ['cheeni', 'chini', 'sugar', 'khand', 'shakkar'],
  chawal: ['chawal', 'rice', 'basmati'],
  atta: ['atta', 'aata', 'flour', 'gandum'],
  ghee: ['ghee', 'banaspati', 'dalda'],
  'chai patti': ['chai patti', 'patti', 'chai', 'tea'],
  doodh: ['doodh', 'dudh', 'milk'],
  daal: ['daal', 'dal', 'lentils', 'daal chana', 'masoor'],
  tel: ['tel', 'tail', 'oil', 'cooking oil'],
};

export function daysAgoISO(days: number, hour = 11, referenceNow = new Date()): string {
  const d = new Date(referenceNow);
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

export function createDemoData(referenceNow = new Date()): ShopState {
  return {
    customers: [
      { name: 'Rashid Bhai', total_balance: 3250, last_payment_date: daysAgoISO(15, 16, referenceNow) },
      { name: 'Sana Aunty', total_balance: 1650, last_payment_date: daysAgoISO(20, 14, referenceNow) },
      { name: 'Usman', total_balance: 1200, last_payment_date: null },
      { name: 'Ahmed', total_balance: 1400, last_payment_date: daysAgoISO(5, 18, referenceNow) },
      { name: 'Bilal', total_balance: 500, last_payment_date: daysAgoISO(2, 17, referenceNow) },
      { name: 'Fatima', total_balance: 0, last_payment_date: daysAgoISO(0, 10, referenceNow) },
    ],
    ledger: [
      { id: 'ldg_101', customer: 'Fatima', type: 'payment', amount: 700, items: 'Poora hisaab clear (Cash)', date: daysAgoISO(0, 10, referenceNow) },
      { id: 'ldg_102', customer: 'Ahmed', type: 'udhaar', amount: 450, items: '2L doodh, chai patti', date: daysAgoISO(0, 9, referenceNow) },
      { id: 'ldg_103', customer: 'Bilal', type: 'payment', amount: 1000, items: 'Cash wapsi', date: daysAgoISO(2, 17, referenceNow) },
      { id: 'ldg_104', customer: 'Ahmed', type: 'udhaar', amount: 950, items: '2kg cheeni, daal chana', date: daysAgoISO(3, 13, referenceNow) },
      { id: 'ldg_105', customer: 'Rashid Bhai', type: 'udhaar', amount: 850, items: 'Chai patti, 2L doodh', date: daysAgoISO(4, 12, referenceNow) },
      { id: 'ldg_106', customer: 'Bilal', type: 'udhaar', amount: 1500, items: '5kg atta, 1L tel', date: daysAgoISO(5, 11, referenceNow) },
      { id: 'ldg_107', customer: 'Fatima', type: 'udhaar', amount: 700, items: '2kg chawal, cheeni', date: daysAgoISO(6, 15, referenceNow) },
      { id: 'ldg_108', customer: 'Usman', type: 'udhaar', amount: 1200, items: '5kg chawal, 1kg ghee', date: daysAgoISO(10, 0, referenceNow) },
      { id: 'ldg_109', customer: 'Sana Aunty', type: 'udhaar', amount: 1650, items: '3kg cheeni, 2L tel, daal', date: daysAgoISO(11, 0, referenceNow) },
      { id: 'ldg_110', customer: 'Rashid Bhai', type: 'udhaar', amount: 2400, items: '10kg atta, 2kg ghee', date: daysAgoISO(13, 0, referenceNow) },
    ],
    stock: [
      { item: 'cheeni', quantity: 4, low_stock_threshold: 10, unit: 'kg' },
      { item: 'chawal', quantity: 28, low_stock_threshold: 15, unit: 'kg' },
      { item: 'atta', quantity: 12, low_stock_threshold: 20, unit: 'kg' },
      { item: 'ghee', quantity: 14, low_stock_threshold: 8, unit: 'kg' },
      { item: 'chai patti', quantity: 3, low_stock_threshold: 5, unit: 'packs' },
      { item: 'doodh', quantity: 18, low_stock_threshold: 10, unit: 'liters' },
      { item: 'daal', quantity: 22, low_stock_threshold: 10, unit: 'kg' },
      { item: 'tel', quantity: 4, low_stock_threshold: 8, unit: 'liters' },
    ],
  };
}

export function cloneState(state: ShopState): ShopState {
  return {
    customers: state.customers.map((c) => ({ ...c })),
    ledger: state.ledger.map((l) => ({ ...l })),
    stock: state.stock.map((s) => ({ ...s })),
  };
}

export function isSameLocalDay(isoDateA: string | null | undefined, dateB = new Date()): boolean {
  if (!isoDateA) return false;
  const a = new Date(isoDateA);
  if (Number.isNaN(a.getTime())) return false;
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function daysBetween(isoPast: string, now = new Date()): number {
  const past = new Date(isoPast);
  return Math.floor((now.getTime() - past.getTime()) / (1000 * 60 * 60 * 24));
}

export function resolveCustomer(
  customers: Customer[],
  rawName: string,
): { status: 'missing' } | { status: 'found'; customer: Customer } | { status: 'ambiguous'; matches: string[] } | { status: 'new'; formattedName: string } {
  const q = (rawName || '').trim().toLowerCase();
  if (!q) return { status: 'missing' };

  const exact = customers.find((c) => c.name.toLowerCase() === q);
  if (exact) return { status: 'found', customer: exact };

  const partial = customers.filter(
    (c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()),
  );
  if (partial.length === 1) return { status: 'found', customer: partial[0] };
  if (partial.length > 1) return { status: 'ambiguous', matches: partial.map((c) => c.name) };

  return { status: 'new', formattedName: rawName.trim() };
}

export function resolveStockItem(stock: StockItem[], rawItem: string): StockItem | null {
  const q = (rawItem || '').trim().toLowerCase();
  if (!q) return null;

  const exact = stock.find((s) => s.item.toLowerCase() === q);
  if (exact) return exact;

  for (const [canonical, aliases] of Object.entries(ITEM_SYNONYMS)) {
    if (aliases.some((alias) => q.includes(alias) || alias.includes(q))) {
      const matched = stock.find((s) => s.item.toLowerCase() === canonical);
      if (matched) return matched;
    }
  }

  return stock.find((s) => s.item.toLowerCase().includes(q) || q.includes(s.item.toLowerCase())) || null;
}

/**
 * Finds customers whose remaining unpaid balance traces back to udhaar entries older than minDays.
 * Attributes current total_balance across chronological udhaar entries from newest to oldest.
 */
export function computeOverdueCustomers(
  state: ShopState,
  minDays = 7,
  now = new Date(),
): OverdueCustomer[] {
  const results: OverdueCustomer[] = [];

  for (const cust of state.customers) {
    if (cust.total_balance <= 0) continue;

    const custUdhaarDesc = state.ledger
      .filter((l) => l.customer.toLowerCase() === cust.name.toLowerCase() && l.type === 'udhaar')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (custUdhaarDesc.length === 0) continue;

    let remainingToCover = cust.total_balance;
    let oldestUnpaidEntry = custUdhaarDesc[0];

    for (const entry of custUdhaarDesc) {
      oldestUnpaidEntry = entry;
      remainingToCover -= entry.amount;
      if (remainingToCover <= 0) break;
    }

    const daysOld = daysBetween(oldestUnpaidEntry.date, now);
    if (daysOld > minDays) {
      results.push({
        customer_name: cust.name,
        total_balance: cust.total_balance,
        days_overdue: daysOld,
        oldest_unpaid_date: oldestUnpaidEntry.date.slice(0, 10),
        recent_items: custUdhaarDesc.slice(0, 2).map((u) => u.items).join(', '),
        last_payment_date: cust.last_payment_date ? cust.last_payment_date.slice(0, 10) : 'Never',
      });
    }
  }

  return results.sort((a, b) => b.days_overdue - a.days_overdue);
}

export function getDailySummary(state: ShopState, now = new Date()): DailySummary {
  const todayEntries = state.ledger.filter((l) => isSameLocalDay(l.date, now));
  const todayUdhaar = todayEntries
    .filter((l) => l.type === 'udhaar')
    .reduce((sum, l) => sum + l.amount, 0);
  const todayRecovered = todayEntries
    .filter((l) => l.type === 'payment')
    .reduce((sum, l) => sum + l.amount, 0);

  const totalOutstanding = state.customers.reduce((sum, c) => sum + c.total_balance, 0);
  const sortedDebtors = [...state.customers].sort((a, b) => b.total_balance - a.total_balance);
  const topDebtor = sortedDebtors[0] && sortedDebtors[0].total_balance > 0 ? sortedDebtors[0] : null;
  const lowStock = state.stock.filter((s) => s.quantity <= s.low_stock_threshold);
  const overdue = computeOverdueCustomers(state, 7, now);

  return {
    ok: true,
    date: now.toISOString().slice(0, 10),
    today_transactions_count: todayEntries.length,
    today_udhaar_given_pkr: todayUdhaar,
    today_payments_recovered_pkr: todayRecovered,
    today_total_activity_pkr: todayUdhaar + todayRecovered,
    total_market_udhaar_pkr: totalOutstanding,
    top_debtor: topDebtor ? { name: topDebtor.name, balance_pkr: topDebtor.total_balance } : null,
    overdue_customers_over_7_days: overdue.length,
    low_stock_items: lowStock.map((s) => ({
      item: s.item,
      quantity: s.quantity,
      unit: s.unit,
      threshold: s.low_stock_threshold,
    })),
  };
}

export function executeCoreTool(
  inputState: ShopState,
  name: string,
  args: Record<string, unknown>,
  now = new Date(),
): { state: ShopState; result: ToolExecutionResult } {
  const state = cloneState(inputState);

  switch (name) {
    case 'add_udhaar': {
      const rawName = String(args.customer_name ?? '').trim();
      const amt = Number(args.amount);
      const items = String(args.items ?? '').trim() || 'Kiryana items';

      if (!rawName || !Number.isFinite(amt) || amt <= 0) {
        return {
          state,
          result: { ok: false, error: 'Both customer_name and a positive numeric amount are required.' },
        };
      }

      const resolved = resolveCustomer(state.customers, rawName);
      if (resolved.status === 'ambiguous') {
        return {
          state,
          result: {
            ok: false,
            ambiguous: true,
            matches: resolved.matches,
            error: `Multiple customers match "${rawName}": ${resolved.matches.join(', ')}. Ask which customer.`,
          },
        };
      }
      if (resolved.status === 'missing') {
        return {
          state,
          result: { ok: false, error: 'Customer name is missing.' },
        };
      }

      let targetName: string;
      let newBalance: number;
      if (resolved.status === 'found') {
        resolved.customer.total_balance += amt;
        targetName = resolved.customer.name;
        newBalance = resolved.customer.total_balance;
      } else {
        targetName = resolved.formattedName;
        state.customers.push({ name: targetName, total_balance: amt, last_payment_date: null });
        newBalance = amt;
      }

      const entry: LedgerEntry = {
        id: `ldg_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
        customer: targetName,
        type: 'udhaar',
        amount: amt,
        items,
        date: now.toISOString(),
      };
      state.ledger.unshift(entry);

      return {
        state,
        result: {
          ok: true,
          action: 'add_udhaar',
          customer_name: targetName,
          amount_added: amt,
          items: entry.items,
          new_total_balance: newBalance,
          is_new_customer: resolved.status === 'new',
        },
      };
    }

    case 'record_payment': {
      const rawName = String(args.customer_name ?? '').trim();
      const amt = Number(args.amount);

      if (!rawName || !Number.isFinite(amt) || amt <= 0) {
        return {
          state,
          result: { ok: false, error: 'Both customer_name and a positive numeric amount are required.' },
        };
      }

      const resolved = resolveCustomer(state.customers, rawName);
      if (resolved.status === 'ambiguous') {
        return {
          state,
          result: {
            ok: false,
            ambiguous: true,
            matches: resolved.matches,
            error: `Multiple customers match "${rawName}": ${resolved.matches.join(', ')}. Ask which one.`,
          },
        };
      }
      if (resolved.status !== 'found') {
        return {
          state,
          result: {
            ok: false,
            error: `Customer "${rawName}" was not found in the ledger. Ask shopkeeper to confirm the name.`,
          },
        };
      }

      const cust = resolved.customer;
      const previousBalance = cust.total_balance;
      cust.total_balance = Math.max(0, cust.total_balance - amt);
      cust.last_payment_date = now.toISOString();

      const entry: LedgerEntry = {
        id: `ldg_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
        customer: cust.name,
        type: 'payment',
        amount: amt,
        items: 'Cash payment received',
        date: now.toISOString(),
      };
      state.ledger.unshift(entry);

      return {
        state,
        result: {
          ok: true,
          action: 'record_payment',
          customer_name: cust.name,
          amount_paid: amt,
          previous_balance: previousBalance,
          remaining_balance: cust.total_balance,
        },
      };
    }

    case 'check_stock': {
      const rawItem = String(args.item ?? '').trim();
      if (!rawItem || rawItem.toLowerCase() === 'all') {
        return {
          state,
          result: {
            ok: true,
            items: state.stock.map((s) => ({
              ...s,
              is_low: s.quantity <= s.low_stock_threshold,
            })),
          },
        };
      }

      const found = resolveStockItem(state.stock, rawItem);
      if (!found) {
        return {
          state,
          result: {
            ok: false,
            error: `Item "${rawItem}" not found in shop stock.`,
            available_items: state.stock.map((s) => s.item),
          },
        };
      }

      return {
        state,
        result: {
          ok: true,
          item: found.item,
          quantity: found.quantity,
          unit: found.unit,
          low_stock_threshold: found.low_stock_threshold,
          is_low: found.quantity <= found.low_stock_threshold,
        },
      };
    }

    case 'update_stock': {
      const rawItem = String(args.item ?? '').trim();
      const delta = Number(args.quantity_change);

      if (!rawItem || !Number.isFinite(delta) || delta === 0) {
        return {
          state,
          result: { ok: false, error: 'Valid item name and non-zero quantity_change are required.' },
        };
      }

      const found = resolveStockItem(state.stock, rawItem);
      if (!found) {
        if (delta > 0) {
          const added: StockItem = {
            item: rawItem.toLowerCase(),
            quantity: delta,
            low_stock_threshold: 5,
            unit: 'units',
          };
          state.stock.push(added);
          return {
            state,
            result: {
              ok: true,
              item: added.item,
              previous_quantity: 0,
              quantity_change: delta,
              new_quantity: added.quantity,
              unit: added.unit,
              is_low: false,
            },
          };
        }
        return {
          state,
          result: { ok: false, error: `Item "${rawItem}" not found in shop stock.` },
        };
      }

      const prev = found.quantity;
      found.quantity = Math.max(0, found.quantity + delta);

      return {
        state,
        result: {
          ok: true,
          item: found.item,
          previous_quantity: prev,
          quantity_change: delta,
          new_quantity: found.quantity,
          unit: found.unit,
          is_low: found.quantity <= found.low_stock_threshold,
        },
      };
    }

    case 'get_daily_summary': {
      return {
        state,
        result: getDailySummary(state, now) as unknown as ToolExecutionResult,
      };
    }

    default:
      return {
        state,
        result: { ok: false, error: `Unknown tool: ${name}` },
      };
  }
}
