import React from 'react';
import { Package, Minus, Plus } from 'lucide-react';
import type { Dictionary } from '../lib/i18n';
import type { StockItem } from '../lib/ledgerEngine';

interface StockPanelProps {
  dict: Dictionary;
  stock: StockItem[];
  onAdjustStock: (itemName: string, delta: number) => void;
}

export const StockPanel: React.FC<StockPanelProps> = ({ dict, stock, onAdjustStock }) => {
  return (
    <section
      id="stock"
      aria-label={dict.stockTitle}
      className="rounded-3xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-5 shadow-[0_16px_40px_rgba(3,7,18,0.35)]"
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-bold text-[#F4F7FF]">
            {dict.stockTitle}
          </h2>
        </div>
        <span className="text-xs font-semibold text-[#94A3B8] font-mono tabular-nums">
          {stock.length} {dict.kpiItemsSuffix}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {stock.map((item) => {
          const isLow = item.quantity <= item.low_stock_threshold;
          const pct = Math.min(
            100,
            Math.round((item.quantity / Math.max(1, item.low_stock_threshold * 2)) * 100),
          );

          return (
            <div
              key={item.item}
              className={`rounded-2xl border p-3.5 transition-all ${
                isLow
                  ? 'bg-[#FF5C7A]/[0.08] border-[#FF5C7A]/35 shadow-[0_0_20px_rgba(255,92,122,0.10)]'
                  : 'bg-white/[0.03] border-white/8'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <span className="font-semibold text-sm capitalize text-[#F4F7FF]">{item.item}</span>
                {isLow && (
                  <span className="text-xs font-bold text-[#FF5C7A]">{dict.lowStockLabel}</span>
                )}
              </div>

              <div
                className="h-2 rounded-full bg-white/10 overflow-hidden mb-2.5"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isLow
                      ? 'bg-gradient-to-r from-[#FF5C7A] to-[#FFB020]'
                      : 'bg-gradient-to-r from-[#7C5CFF] to-[#22D3EE]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[#CBD5E1] leading-tight">
                  <div className="whitespace-nowrap">
                    <strong className="font-mono tabular-nums text-sm text-[#F4F7FF]">
                      {item.quantity}
                    </strong>{' '}
                    {item.unit}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] whitespace-nowrap">
                    {dict.thresholdPrefix} {item.low_stock_threshold}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAdjustStock(item.item, -1)}
                    aria-label={`Decrease ${item.item}`}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 flex items-center justify-center text-[#F4F7FF] transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustStock(item.item, 1)}
                    aria-label={`Increase ${item.item}`}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 flex items-center justify-center text-[#F4F7FF] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
