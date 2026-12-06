import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  MessageSquare,
  Package,
  AlertCircle,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import type { Dictionary } from '../lib/i18n';

export interface TimelineStep {
  stepId: string;
  title: string;
  detail: string;
  status: 'running' | 'done' | 'error';
}

export interface WhatsAppReminderDraft {
  id: string;
  customer_name: string;
  amount_owed: number;
  days_overdue: number;
  message_roman_urdu: string;
  sent: boolean;
}

export interface SupplierOrderDraft {
  items: Array<{
    item: string;
    current_qty: number;
    order_qty: number;
    unit: string;
  }>;
  whatsapp_order_message: string;
}

export interface EodSummaryDraft {
  summary_roman_urdu: string;
  total_sales_or_volume_pkr: number;
  total_udhaar_given_pkr: number;
  total_recovered_pkr: number;
  top_debtor_text: string;
}

interface AgentPanelProps {
  dict: Dictionary;
  isRunning: boolean;
  steps: TimelineStep[];
  reminders: WhatsAppReminderDraft[];
  supplierOrder: SupplierOrderDraft | null;
  eodSummary: EodSummaryDraft | null;
  agentError: string | null;
  onRunAgent: () => void;
  onApproveReminder: (id: string) => void;
}

export const AgentPanel: React.FC<AgentPanelProps> = ({
  dict,
  isRunning,
  steps,
  reminders,
  supplierOrder,
  eodSummary,
  agentError,
  onRunAgent,
  onApproveReminder,
}) => {
  const [copiedOrder, setCopiedOrder] = useState(false);

  const hasWorkspace =
    isRunning ||
    steps.length > 0 ||
    reminders.length > 0 ||
    Boolean(supplierOrder) ||
    Boolean(eodSummary) ||
    Boolean(agentError);

  const handleCopyOrder = async () => {
    if (!supplierOrder?.whatsapp_order_message) return;
    try {
      await navigator.clipboard.writeText(supplierOrder.whatsapp_order_message);
      setCopiedOrder(true);
      window.setTimeout(() => setCopiedOrder(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section
      id="agent"
      aria-label={dict.agentTitle}
      className="rounded-3xl bg-[#121A33]/85 backdrop-blur-xl border border-[#7C5CFF]/30 p-5 sm:p-6 shadow-[0_0_45px_rgba(124,92,255,0.12)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FF]">
            <Sparkles className="w-5 h-5 text-[#22D3EE] shrink-0" aria-hidden="true" />
            <h2>{dict.agentTitle}</h2>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">{dict.agentDesc}</p>
        </div>

        <button
          type="button"
          onClick={onRunAgent}
          disabled={isRunning}
          data-testid="run-agent-button"
          className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#7C5CFF] via-[#5E43F3] to-[#0891B2] hover:brightness-110 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(124,92,255,0.45)] whitespace-nowrap shrink-0 transition-all active:scale-[0.98] disabled:opacity-65 cursor-pointer"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{dict.runningAgentBtn}</span>
            </>
          ) : (
            <span>{dict.runAgentBtn}</span>
          )}
        </button>
      </div>

      {hasWorkspace && (
        <div className="mt-5 space-y-5">
          {/* Animated Vertical Thinking & Actions Timeline */}
          {steps.length > 0 && (
            <div
              data-testid="agent-timeline"
              className="rounded-2xl bg-[#0B1020]/75 border border-white/10 p-4"
            >
              <h3 className="text-xs font-bold tracking-wide text-[#22D3EE] mb-3.5">
                {dict.timelineTitle}
              </h3>
              <ol className="relative pl-6 space-y-3">
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-2 bottom-2 w-px bg-gradient-to-b from-[#7C5CFF] via-[#22D3EE] to-white/10"
                />
                {steps.map((step) => (
                  <motion.li
                    key={step.stepId}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="relative text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-6 top-0.5 bg-[#0B1020] rounded-full"
                    >
                      {step.status === 'running' ? (
                        <Loader2 className="w-4 h-4 text-[#22D3EE] animate-spin" />
                      ) : step.status === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-[#FF5C7A]" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[#2EE6A6]" />
                      )}
                    </span>
                    <div className="font-semibold text-[#F4F7FF]">{step.title}</div>
                    {step.detail && (
                      <div className="text-xs text-[#94A3B8] mt-0.5 break-words">
                        {step.detail}
                      </div>
                    )}
                  </motion.li>
                ))}
              </ol>
            </div>
          )}

          {agentError && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl bg-[#FF5C7A]/12 border border-[#FF5C7A]/35 px-4 py-3 text-sm font-medium text-[#FF9EB0]"
            >
              <AlertCircle className="w-4 h-4 text-[#FF5C7A] shrink-0" aria-hidden="true" />
              <span>{agentError}</span>
            </div>
          )}

          {/* End-of-Day Summary + Supplier Order */}
          {(eodSummary || supplierOrder) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {eodSummary && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  data-testid="eod-summary-card"
                  className="rounded-2xl bg-[#0B1020]/75 border border-white/10 p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FF] mb-2.5">
                      <TrendingUp className="w-4 h-4 text-[#2EE6A6] shrink-0" aria-hidden="true" />
                      <h3>{dict.eodTitle}</h3>
                    </div>
                    <p className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5 text-sm leading-relaxed text-[#E2E8F0] whitespace-pre-line">
                      {eodSummary.summary_roman_urdu}
                    </p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 p-2.5">
                      <span className="text-[#94A3B8] block">{dict.eodActivity}</span>
                      <strong className="font-mono tabular-nums text-sm text-[#22D3EE]">
                        Rs {eodSummary.total_sales_or_volume_pkr.toLocaleString()}
                      </strong>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 p-2.5">
                      <span className="text-[#94A3B8] block">{dict.eodUdhaarGiven}</span>
                      <strong className="font-mono tabular-nums text-sm text-[#FF5C7A]">
                        Rs {eodSummary.total_udhaar_given_pkr.toLocaleString()}
                      </strong>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 p-2.5">
                      <span className="text-[#94A3B8] block">{dict.eodRecovered}</span>
                      <strong className="font-mono tabular-nums text-sm text-[#2EE6A6]">
                        Rs {eodSummary.total_recovered_pkr.toLocaleString()}
                      </strong>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 p-2.5">
                      <span className="text-[#94A3B8] block">{dict.eodTopDebtor}</span>
                      <strong className="text-sm text-[#F4F7FF] truncate block">
                        {eodSummary.top_debtor_text}
                      </strong>
                    </div>
                  </div>
                </motion.div>
              )}

              {supplierOrder && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  data-testid="supplier-order-card"
                  className="rounded-2xl bg-[#0B1020]/75 border border-white/10 p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FF] mb-2.5">
                      <Package className="w-4 h-4 text-[#7C5CFF] shrink-0" aria-hidden="true" />
                      <h3>{dict.supplierTitle}</h3>
                    </div>

                    {supplierOrder.items.length > 0 && (
                      <ul className="mb-3 divide-y divide-white/8 text-xs">
                        {supplierOrder.items.map((it, idx) => (
                          <li
                            key={`${it.item}-${idx}`}
                            className="py-1.5 flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold capitalize text-[#F4F7FF]">
                              {it.item}
                            </span>
                            <span className="font-mono tabular-nums text-[#94A3B8]">
                              {it.current_qty} {it.unit} left → Order {it.order_qty} {it.unit}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="rounded-xl bg-white/[0.04] border border-dashed border-white/15 p-3 text-xs sm:text-sm text-[#E2E8F0] whitespace-pre-line">
                      {supplierOrder.whatsapp_order_message}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopyOrder}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#0891B2] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {copiedOrder ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{dict.copiedBtn}</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{dict.copyOrderBtn}</span>
                        </>
                      )}
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        supplierOrder.whatsapp_order_message,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-[#F4F7FF] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>{dict.whatsappSupplierBtn}</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {/* WhatsApp Dark-Mode Chat Bubble Previews */}
          {reminders.length > 0 && (
            <div data-testid="whatsapp-reminders-section">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FF] mb-3">
                <MessageSquare className="w-4 h-4 text-[#2EE6A6] shrink-0" aria-hidden="true" />
                <h3>{dict.remindersTitle}</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {reminders.map((rem) => (
                  <motion.div
                    key={rem.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl overflow-hidden border border-white/12 bg-[#0B141A] flex flex-col justify-between shadow-md"
                  >
                    <div>
                      {/* WhatsApp Header */}
                      <div className="bg-[#1F2C34] text-[#E9EDEF] px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/8">
                        <span className="font-bold text-sm truncate">{rem.customer_name}</span>
                        <span className="text-xs font-mono tabular-nums text-[#FFB020] whitespace-nowrap">
                          Rs {rem.amount_owed.toLocaleString()} · {rem.days_overdue}d
                        </span>
                      </div>
                      {/* WhatsApp Chat Bubble */}
                      <div className="p-3.5">
                        <div className="rounded-tr-xl rounded-br-xl rounded-bl-xl bg-[#005C4B] text-[#E9EDEF] p-3 text-sm leading-relaxed shadow-sm whitespace-pre-line">
                          {rem.message_roman_urdu}
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onApproveReminder(rem.id)}
                        disabled={rem.sent}
                        className={`min-h-[44px] px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                          rem.sent
                            ? 'bg-[#2EE6A6]/15 text-[#2EE6A6] border border-[#2EE6A6]/30 cursor-default'
                            : 'bg-[#2EE6A6] hover:bg-[#25CC92] text-[#052319]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{rem.sent ? dict.sentBtn : dict.approveSendBtn}</span>
                      </button>

                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(rem.message_roman_urdu)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-[#E9EDEF] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>{dict.openWhatsappBtn}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
