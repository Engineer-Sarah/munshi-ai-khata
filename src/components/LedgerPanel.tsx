import React from 'react';
import { BookOpen } from 'lucide-react';
import type { Dictionary } from '../lib/i18n';
import type { LedgerEntry } from '../lib/ledgerEngine';

interface LedgerPanelProps {
  dict: Dictionary;
  ledger: LedgerEntry[];
  highlightedIds: string[];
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

export const LedgerPanel: React.FC<LedgerPanelProps> = ({
  dict,
  ledger,
  highlightedIds,
  formatDateLabel,
}) => {
  const sorted = [...ledger].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  return (
    <section
      id="ledger"
      aria-label={dict.ledgerTitle}
      className="rounded-3xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-5 shadow-[0_16px_40px_rgba(3,7,18,0.35)]"
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F4F7FF]">
            {dict.ledgerTitle}
          </h2>
        </div>
        <span className="text-xs font-semibold text-[#94A3B8] font-mono tabular-nums">
          {ledger.length} {dict.entriesLabel}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs font-semibold text-[#94A3B8]">
              <th className="py-2.5 pr-3">{dict.colCustomer}</th>
              <th className="py-2.5 pr-3">{dict.colType}</th>
              <th className="py-2.5 pr-3">{dict.colItems}</th>
              <th className="py-2.5 pr-3 text-right">{dict.colAmount}</th>
              <th className="py-2.5 text-right">{dict.colDate}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8">
            {sorted.map((entry) => {
              const isUdhaar = entry.type === 'udhaar';
              const isHighlighted = highlightedIds.includes(entry.id);

              return (
                <tr
                  key={entry.id}
                  data-highlighted={isHighlighted ? 'true' : undefined}
                  className={`transition-all duration-300 ${
                    isHighlighted
                      ? 'bg-[#7C5CFF]/18 shadow-[inset_0_0_24px_rgba(34,211,238,0.16)]'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`w-8 h-8 rounded-full bg-gradient-to-br ${getAvatarGradient(
                          entry.customer,
                        )} text-[11px] font-bold text-white flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        {getInitials(entry.customer)}
                      </span>
                      <span className="font-semibold text-[#F4F7FF]">{entry.customer}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                        isUdhaar
                          ? 'bg-[#FF5C7A]/12 text-[#FF7A93] border-[#FF5C7A]/30'
                          : 'bg-[#2EE6A6]/12 text-[#2EE6A6] border-[#2EE6A6]/30'
                      }`}
                    >
                      {isUdhaar ? dict.typeUdhaar : dict.typePayment}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#CBD5E1] min-w-[140px]">{entry.items}</td>
                  <td
                    className={`py-3 pr-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                      isUdhaar ? 'text-[#FF5C7A]' : 'text-[#2EE6A6]'
                    }`}
                  >
                    {isUdhaar ? '+' : '-'}Rs {entry.amount.toLocaleString()}
                  </td>
                  <td className="py-3 text-right text-xs text-[#94A3B8] whitespace-nowrap">
                    {formatDateLabel(entry.date)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
