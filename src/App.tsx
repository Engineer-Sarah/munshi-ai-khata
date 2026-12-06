import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Globe,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { DICTIONARY, type UILanguage } from './lib/i18n';
import {
  computeOverdueCustomers,
  createDemoData,
  daysBetween,
  executeCoreTool,
  isSameLocalDay,
  type ShopState,
} from './lib/ledgerEngine';
import { toFriendlyRomanUrduError } from './lib/geminiRetry';
import {
  VoiceRecorderCard,
  type CommandConfirmation,
} from './components/VoiceRecorderCard';
import {
  AgentPanel,
  type EodSummaryDraft,
  type SupplierOrderDraft,
  type TimelineStep,
  type WhatsAppReminderDraft,
} from './components/AgentPanel';
import { LedgerPanel } from './components/LedgerPanel';
import { CustomersPanel } from './components/CustomersPanel';
import { StockPanel } from './components/StockPanel';

const STATE_STORAGE_KEY = 'munshi_shop_state_v1';
const LANG_STORAGE_KEY = 'munshi_ui_lang_v1';

function loadInitialState(): ShopState {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ShopState>;
      if (
        Array.isArray(parsed.customers) &&
        Array.isArray(parsed.ledger) &&
        Array.isArray(parsed.stock)
      ) {
        return parsed as ShopState;
      }
    }
  } catch {
    // Fallback to deterministic demo seed
  }
  const demo = createDemoData();
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(demo));
  } catch {
    // Storage unavailable
  }
  return demo;
}

function loadInitialLang(): UILanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'roman_ur') return saved;
  } catch {
    // Default English
  }
  return 'en';
}

export default function App() {
  const [shopState, setShopState] = useState<ShopState>(() => loadInitialState());
  const shopStateRef = useRef<ShopState>(shopState);
  const [lang, setLang] = useState<UILanguage>(() => loadInitialLang());

  // Voice & text command state
  const [isVoiceBusy, setIsVoiceBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CommandConfirmation | null>(null);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'model'; text: string }>>(
    [],
  );
  const [highlightedLedgerIds, setHighlightedLedgerIds] = useState<string[]>([]);
  const highlightTimerRef = useRef<number | null>(null);

  // Autonomous agent state
  const [isAgentRunning, setIsAgentRunning] = useState(false);
  const [agentSteps, setAgentSteps] = useState<TimelineStep[]>([]);
  const [reminders, setReminders] = useState<WhatsAppReminderDraft[]>([]);
  const [supplierOrder, setSupplierOrder] = useState<SupplierOrderDraft | null>(null);
  const [eodSummary, setEodSummary] = useState<EodSummaryDraft | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);

  const dict = DICTIONARY[lang];

  useEffect(() => {
    shopStateRef.current = shopState;
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(shopState));
    } catch {
      // Ignore storage quota errors
    }
  }, [shopState]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const overdueCustomers = useMemo(() => computeOverdueCustomers(shopState, 7), [shopState]);

  const kpis = useMemo(() => {
    const totalMarketUdhaar = shopState.customers.reduce((sum, c) => sum + c.total_balance, 0);
    const owingCount = shopState.customers.filter((c) => c.total_balance > 0).length;
    const now = new Date();
    const todayPayments = shopState.ledger.filter(
      (l) => l.type === 'payment' && isSameLocalDay(l.date, now),
    );
    const recoveredToday = todayPayments.reduce((sum, l) => sum + l.amount, 0);
    const lowStockCount = shopState.stock.filter(
      (s) => s.quantity <= s.low_stock_threshold,
    ).length;

    return {
      totalMarketUdhaar,
      owingCount,
      recoveredToday,
      todayPaymentsCount: todayPayments.length,
      lowStockCount,
      totalStockCount: shopState.stock.length,
    };
  }, [shopState]);

  const formatDateLabel = useCallback((iso: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    const now = new Date();
    if (isSameLocalDay(iso, now)) {
      return `Today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    const diff = daysBetween(iso, now);
    if (diff === 1) return 'Yesterday';
    if (diff > 1 && diff < 30) {
      return `${diff}d ago (${d.toLocaleDateString([], { month: 'short', day: 'numeric' })})`;
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }, []);

  const applyUpdatedShopState = useCallback((nextState: ShopState) => {
    const prevIds = new Set(shopStateRef.current.ledger.map((l) => l.id));
    const addedIds = nextState.ledger.filter((l) => !prevIds.has(l.id)).map((l) => l.id);

    setShopState(nextState);

    if (addedIds.length > 0) {
      setHighlightedLedgerIds(addedIds);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedLedgerIds([]);
      }, 6000);
    }
  }, []);

  const submitCommand = async (payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    audioUrl?: string;
  }): Promise<boolean> => {
    setVoiceError(null);
    setIsVoiceBusy(true);
    setBusyMessage(payload.audioBase64 ? dict.processingVoice : dict.processingText);

    try {
      const res = await fetch('/api/munshi/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          audioBase64: payload.audioBase64,
          mimeType: payload.mimeType,
          text: payload.text,
          history: chatHistory,
          shopState,
        }),
      });

      const contentType = res.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finalResult: Record<string, unknown> | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const chunk of events) {
            const line = chunk.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;

            const evt = JSON.parse(line.slice(6)) as Record<string, unknown>;
            if (evt.type === 'error') {
              throw new Error(String(evt.message || 'Server error'));
            } else if (evt.type === 'result') {
              finalResult = evt;
            }
          }
        }

        if (!finalResult) {
          throw new Error('Server se jawab mukammal nahi aaya.');
        }

        if (finalResult.updatedState) {
          applyUpdatedShopState(finalResult.updatedState as ShopState);
        }
        setChatHistory(
          Array.isArray(finalResult.nextHistory)
            ? (finalResult.nextHistory as Array<{ role: 'user' | 'model'; text: string }>)
            : [],
        );
        setConfirmation({
          transcript: String(finalResult.transcript || payload.text || ''),
          reply: String(finalResult.reply || ''),
          executedTools: Array.isArray(finalResult.executedTools)
            ? (finalResult.executedTools as CommandConfirmation['executedTools'])
            : [],
          isClarification: Boolean(finalResult.isClarification),
          audioUrl: payload.audioUrl || null,
        });
        return true;
      }

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        throw new Error(`HTTP ${res.status}`);
      }

      if (!res.ok) {
        const errDetail =
          typeof data.error === 'string'
            ? data.error
            : data.error
              ? JSON.stringify(data.error)
              : `HTTP ${res.status}`;
        throw new Error(errDetail);
      }

      if (data.updatedState) {
        applyUpdatedShopState(data.updatedState as ShopState);
      }
      setChatHistory(
        Array.isArray(data.nextHistory)
          ? (data.nextHistory as Array<{ role: 'user' | 'model'; text: string }>)
          : [],
      );
      setConfirmation({
        transcript: String(data.transcript || payload.text || ''),
        reply: String(data.reply || ''),
        executedTools: Array.isArray(data.executedTools)
          ? (data.executedTools as CommandConfirmation['executedTools'])
          : [],
        isClarification: Boolean(data.isClarification),
        audioUrl: payload.audioUrl || null,
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRawTechnicalError =
        !msg ||
        msg.includes('{') ||
        msg.includes('[object') ||
        /\b(400|401|403|404|429|500|502|503|504)\b/.test(msg) ||
        msg.toLowerCase().includes('fetch') ||
        msg.toLowerCase().includes('http');
      const friendly = isRawTechnicalError ? toFriendlyRomanUrduError(err) : msg;
      setVoiceError(friendly);
      return false;
    } finally {
      setIsVoiceBusy(false);
    }
  };

  const handleRunAgent = async () => {
    if (isAgentRunning) return;
    setIsAgentRunning(true);
    setAgentSteps([]);
    setReminders([]);
    setSupplierOrder(null);
    setEodSummary(null);
    setAgentError(null);

    try {
      const response = await fetch('/api/munshi/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopState }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const chunk of events) {
          const line = chunk
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;

          const event = JSON.parse(line.slice(6)) as {
            type: string;
            stepId?: string;
            title?: string;
            detail?: string;
            data?: unknown;
            message?: string;
          };

          if (event.type === 'step_start' && event.stepId) {
            setAgentSteps((prev) => [
              ...prev,
              {
                stepId: event.stepId!,
                title: event.title || 'Working...',
                detail: event.detail || '',
                status: 'running',
              },
            ]);
          } else if (event.type === 'step_done' && event.stepId) {
            setAgentSteps((prev) =>
              prev.map((s) =>
                s.stepId === event.stepId
                  ? {
                      ...s,
                      title: event.title || s.title,
                      detail: event.detail || s.detail,
                      status: 'done',
                    }
                  : s,
              ),
            );
          } else if (event.type === 'reminder' && event.data) {
            setReminders((prev) => [...prev, event.data as WhatsAppReminderDraft]);
          } else if (event.type === 'supplier_order' && event.data) {
            setSupplierOrder(event.data as SupplierOrderDraft);
          } else if (event.type === 'eod_summary' && event.data) {
            setEodSummary(event.data as EodSummaryDraft);
          } else if (event.type === 'error') {
            const raw = event.message || '';
            const safeMsg = raw.includes('{') ? toFriendlyRomanUrduError(raw) : raw;
            setAgentError(
              safeMsg || 'Abhi jawab nahi mil saka, baraye meherbani dobara koshish karein.',
            );
          }
        }
      }
    } catch (err) {
      setAgentError(toFriendlyRomanUrduError(err));
    } finally {
      setIsAgentRunning(false);
    }
  };

  const handleApproveReminder = (id: string) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, sent: true } : r)));
  };

  const handleAdjustStock = (itemName: string, delta: number) => {
    setShopState((prev) =>
      executeCoreTool(prev, 'update_stock', { item: itemName, quantity_change: delta }).state,
    );
  };

  const handleResetDemo = () => {
    const fresh = createDemoData();
    setShopState(fresh);
    setConfirmation(null);
    setVoiceError(null);
    setChatHistory([]);
    setHighlightedLedgerIds([]);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    setAgentSteps([]);
    setReminders([]);
    setSupplierOrder(null);
    setEodSummary(null);
    setAgentError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B1020] text-[#F4F7FF]">
      {/* Compact 3-Zone Sticky Glass Top Bar */}
      <header className="sticky top-0 z-40 h-14 bg-[#0B1020]/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-[#F4F7FF] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center shadow-[0_0_18px_rgba(124,92,255,0.45)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-white" />
            </span>
            <span>Munshi</span>
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#CBD5E1]"
          >
            <a
              href="#ledger"
              className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.navLedger}
            </a>
            <a
              href="#customers"
              className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.navCustomers}
            </a>
            <a
              href="#stock"
              className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.navStock}
            </a>
            <a
              href="#agent"
              className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
            >
              {dict.navAgent}
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'roman_ur' : 'en'))}
            data-testid="language-toggle"
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-bold text-[#F4F7FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
            <span>{dict.langToggle}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="top"
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 sm:space-y-6"
      >
        {/* Top 3 Glass KPI Stat Cards */}
        <section aria-label="Shop summary metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Card 1: Total Udhaar */}
          <div className="rounded-2xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-4 shadow-[0_12px_32px_rgba(3,7,18,0.35)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#94A3B8] block truncate">
                {dict.kpiTotalUdhaar}
              </span>
              <span className="mt-1 block font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#FF5C7A]">
                Rs {kpis.totalMarketUdhaar.toLocaleString()}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#FFB020]">
                <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'roman_ur'
                    ? `${kpis.owingCount} gahak · ${overdueCustomers.length} purane`
                    : `${kpis.owingCount} active · ${overdueCustomers.length} overdue`}
                </span>
              </span>
            </div>
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-2xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/30 flex items-center justify-center text-[#A78BFA] shrink-0"
            >
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          {/* Card 2: Recovered Today */}
          <div className="rounded-2xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-4 shadow-[0_12px_32px_rgba(3,7,18,0.35)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#94A3B8] block truncate">
                {dict.kpiRecoveredToday}
              </span>
              <span className="mt-1 block font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#2EE6A6]">
                Rs {kpis.recoveredToday.toLocaleString()}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2EE6A6]">
                <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'roman_ur'
                    ? `${kpis.todayPaymentsCount} wasooli aaj`
                    : `${kpis.todayPaymentsCount} ${kpis.todayPaymentsCount === 1 ? 'payment' : 'payments'} today`}
                </span>
              </span>
            </div>
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-2xl bg-[#2EE6A6]/15 border border-[#2EE6A6]/30 flex items-center justify-center text-[#2EE6A6] shrink-0"
            >
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          {/* Card 3: Low Stock */}
          <div className="rounded-2xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-4 shadow-[0_12px_32px_rgba(3,7,18,0.35)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#94A3B8] block truncate">
                {dict.kpiLowStock}
              </span>
              <span
                className={`mt-1 block font-mono tabular-nums text-xl sm:text-2xl font-bold ${
                  kpis.lowStockCount > 0 ? 'text-[#FFB020]' : 'text-[#2EE6A6]'
                }`}
              >
                {kpis.lowStockCount} {dict.kpiItemsSuffix}
              </span>
              <span
                className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                  kpis.lowStockCount > 0 ? 'text-[#FF5C7A]' : 'text-[#2EE6A6]'
                }`}
              >
                {kpis.lowStockCount > 0 ? (
                  <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {kpis.lowStockCount > 0
                    ? lang === 'roman_ur'
                      ? `${kpis.totalStockCount} mein se kam`
                      : `of ${kpis.totalStockCount} need restock`
                    : lang === 'roman_ur'
                      ? 'Sab maal poora hai'
                      : 'All items stocked'}
                </span>
              </span>
            </div>
            <div
              aria-hidden="true"
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                kpis.lowStockCount > 0
                  ? 'bg-[#FF5C7A]/15 border-[#FF5C7A]/30 text-[#FF5C7A]'
                  : 'bg-[#2EE6A6]/15 border-[#2EE6A6]/30 text-[#2EE6A6]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </section>

        {/* Mic Hero & Voice/Text Ledger Input */}
        <VoiceRecorderCard
          dict={dict}
          isBusy={isVoiceBusy}
          busyMessage={busyMessage}
          errorMessage={voiceError}
          confirmation={confirmation}
          onSubmitAudio={(audioBase64, mimeType, audioUrl) =>
            submitCommand({ audioBase64, mimeType, audioUrl })
          }
          onSubmitText={(text) => submitCommand({ text })}
          onError={setVoiceError}
        />

        {/* Autonomous Munshi Agent */}
        <AgentPanel
          dict={dict}
          isRunning={isAgentRunning}
          steps={agentSteps}
          reminders={reminders}
          supplierOrder={supplierOrder}
          eodSummary={eodSummary}
          agentError={agentError}
          onRunAgent={handleRunAgent}
          onApproveReminder={handleApproveReminder}
        />

        {/* Main 2-Column Data Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <LedgerPanel
              dict={dict}
              ledger={shopState.ledger}
              highlightedIds={highlightedLedgerIds}
              formatDateLabel={formatDateLabel}
            />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <CustomersPanel
              dict={dict}
              customers={shopState.customers}
              overdueCustomers={overdueCustomers}
              formatDateLabel={formatDateLabel}
            />
            <StockPanel
              dict={dict}
              stock={shopState.stock}
              onAdjustStock={handleAdjustStock}
            />
          </div>
        </div>
      </main>

      {/* Quiet Utility Footer */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pb-8 pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
        <span>Bismillah Kiryana · Voice-First Khata</span>
        <button
          type="button"
          onClick={handleResetDemo}
          className="min-h-[40px] px-3 py-1.5 rounded-xl hover:bg-white/10 hover:text-white text-[#94A3B8] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{dict.resetDemoBtn}</span>
        </button>
      </footer>
    </div>
  );
}
