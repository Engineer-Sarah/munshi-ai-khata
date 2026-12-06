import React from 'react';
import { Users, AlertTriangle } from 'lucide-react';
import type { Dictionary } from '../lib/i18n';
import type { Customer, OverdueCustomer } from '../lib/ledgerEngine';

interface CustomersPanelProps {
  dict: Dictionary;
  customers: Customer[];
  overdueCustomers: OverdueCustomer[];
  formatDateLabel: (iso: string) => string;
}

const AVATAR_GRADIENTS = [
  'from-[#7C5CFF] to-[#22D3EE]',
  'from-[#2EE6A6] to-[#0891B2]',
  'from-[#FF5C7A] to-[#FFB020]',
  'from-[#6366F1] to-[#EC4899]',
  'from-[#0EA5E9] to-[#2EE6A6]',
  'from-[#F59E0B] to-[#7C5CFF]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export const CustomersPanel: React.FC<CustomersPanelProps> = ({
  dict,
  customers,
  overdueCustomers,
  formatDateLabel,
}) => {
  const overdueMap = new Map(
    overdueCustomers.map((o) => [o.customer_name.toLowerCase(), o.days_overdue]),
  );
  const sorted = [...customers].sort((a, b) => b.total_balance - a.total_balance);
  const owingCount = sorted.filter((c) => c.total_balance > 0).length;

  return (
    <section
      id="customers"
      aria-label={dict.customersTitle}
      className="rounded-3xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-5 shadow-[0_16px_40px_rgba(3,7,18,0.35)]"
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#7C5CFF] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F4F7FF]">
            {dict.customersTitle}
          </h2>
        </div>
        <span className="text-xs font-semibold text-[#94A3B8] font-mono tabular-nums">
          {owingCount} {dict.owingSuffix}
        </span>
      </div>

      <ul className="space-y-2.5">
        {sorted.map((cust) => {
          const overdueDays = overdueMap.get(cust.name.toLowerCase());
          const isOverdue = overdueDays !== undefined;
          const lastPayment = cust.last_payment_date
            ? formatDateLabel(cust.last_payment_date)
            : dict.noPaymentYet;

          return (
            <li
              key={cust.name}
              className={`rounded-2xl p-3 flex items-center justify-between gap-3 border transition-all ${
                isOverdue
                  ? 'bg-[#FFB020]/[0.07] border-[#FFB020]/35 shadow-[0_0_24px_rgba(255,176,32,0.14)]'
                  : 'bg-white/[0.03] border-white/8'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-9 h-9 rounded-full bg-gradient-to-br ${getAvatarGradient(
                    cust.name,
                  )} text-xs font-bold text-white flex items-center justify-center shrink-0`}
                >
                  {getInitials(cust.name)}
                </span>

                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#F4F7FF] truncate">{cust.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                    <span>
                      {dict.lastPaidPrefix} {lastPayment}
                    </span>
                    {isOverdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFB020]/15 border border-[#FFB020]/35 font-semibold text-[#FFB020]">
                        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{overdueDays} days old</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`font-mono tabular-nums font-bold text-sm sm:text-base whitespace-nowrap ${
                  cust.total_balance > 0 ? 'text-[#FF5C7A]' : 'text-[#2EE6A6]'
                }`}
              >
                {cust.total_balance > 0
                  ? `Rs ${cust.total_balance.toLocaleString()}`
                  : dict.settledLabel}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
