import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import {
  computeOverdueCustomers,
  createDemoData,
  executeCoreTool,
  getDailySummary,
  type ShopState,
} from './src/lib/ledgerEngine.ts';
import {
  callWithRetryAndFallback,
  toFriendlyRomanUrduError,
} from './src/lib/geminiRetry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FAST_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
let preferFallbackUntil = 0;

function getFastModelOrder(): string[] {
  if (Date.now() < preferFallbackUntil) {
    return [FAST_FALLBACK_MODEL, PRIMARY_MODEL];
  }
  return [PRIMARY_MODEL, FAST_FALLBACK_MODEL];
}

function recordHealthyModel(modelUsed: string) {
  if (modelUsed === FAST_FALLBACK_MODEL) {
    preferFallbackUntil = Date.now() + 5 * 60 * 1000;
  } else {
    preferFallbackUntil = 0;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VOICE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'add_udhaar',
    description:
      'Add a credit (udhaar) entry for a customer when they buy items on credit. Only call when BOTH customer_name and numeric amount are clearly known.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_name: {
          type: Type.STRING,
          description: 'Customer name, matched to existing shop customers whenever possible.',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Credit amount in PKR (must be positive).',
        },
        items: {
          type: Type.STRING,
          description: 'Items purchased on credit, e.g. "2 kilo cheeni".',
        },
      },
      required: ['customer_name', 'amount', 'items'],
    },
  },
  {
    name: 'record_payment',
    description:
      'Record cash payment (wapsi / jama) returned by a customer to reduce their udhaar balance. Only call when BOTH customer_name and numeric amount are clear.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_name: {
          type: Type.STRING,
          description: 'Name of the customer paying back.',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Amount paid in PKR (must be positive).',
        },
      },
      required: ['customer_name', 'amount'],
    },
  },
  {
    name: 'check_stock',
    description:
      'Check current inventory quantity and low-stock threshold status of a kiryana item (or "all").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        item: {
          type: Type.STRING,
          description: 'Item name in Urdu/Roman Urdu/English (e.g. cheeni, tel, atta) or "all".',
        },
      },
      required: ['item'],
    },
  },
  {
    name: 'update_stock',
    description:
      'Increase or decrease stock quantity of an item. Use negative numbers when items are sold (e.g. -2 for 2kg sold) and positive when restocked.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        item: {
          type: Type.STRING,
          description: 'Item name, e.g. cheeni.',
        },
        quantity_change: {
          type: Type.NUMBER,
          description: 'Positive to add stock, negative to deduct stock.',
        },
      },
      required: ['item', 'quantity_change'],
    },
  },
  {
    name: 'get_daily_summary',
    description:
      "Get today's ledger summary: udhaar given, payments recovered, total outstanding balance, top debtor, and low stock items.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
];

const AGENT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_overdue_customers',
    description:
      'Scan the customer ledger and find all customers with unpaid udhaar older than min_days_overdue days.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        min_days_overdue: {
          type: Type.NUMBER,
          description: 'Minimum days overdue (use 7).',
        },
      },
      required: ['min_days_overdue'],
    },
  },
  {
    name: 'inspect_low_stock',
    description: 'Find all shop stock items at or below their low_stock_threshold.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
  {
    name: 'get_daily_summary',
    description:
      "Get today's financial totals: udhaar given, payments recovered, total market udhaar, and top debtor.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: [],
    },
  },
  {
    name: 'create_whatsapp_reminder',
    description:
      'Draft and queue an actionable WhatsApp reminder card in polite, culturally appropriate Roman Urdu for an overdue customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_name: { type: Type.STRING },
        amount_owed: { type: Type.NUMBER },
        days_overdue: { type: Type.NUMBER },
        message_roman_urdu: {
          type: Type.STRING,
          description:
            'Polite Pakistani Roman Urdu message starting with Assalam-o-Alaikum, mentioning amount and gentle request.',
        },
      },
      required: ['customer_name', 'amount_owed', 'days_overdue', 'message_roman_urdu'],
    },
  },
  {
    name: 'create_supplier_order',
    description: 'Draft a wholesale supplier restock order list for all low-stock items.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              item: { type: Type.STRING },
              current_qty: { type: Type.NUMBER },
              order_qty: { type: Type.NUMBER },
              unit: { type: Type.STRING },
            },
            required: ['item', 'current_qty', 'order_qty', 'unit'],
          },
        },
        whatsapp_order_message: {
          type: Type.STRING,
          description: 'Polite Roman Urdu supplier order message ready to send to wholesaler.',
        },
      },
      required: ['items', 'whatsapp_order_message'],
    },
  },
  {
    name: 'publish_eod_summary',
    description: "Publish the shopkeeper's End-of-Day summary in simple Roman Urdu.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary_roman_urdu: {
          type: Type.STRING,
          description:
            'Clear Roman Urdu EOD summary covering total activity/sales, total udhaar given, total recovered, and who owes the most.',
        },
        total_sales_or_volume_pkr: { type: Type.NUMBER },
        total_udhaar_given_pkr: { type: Type.NUMBER },
        total_recovered_pkr: { type: Type.NUMBER },
        top_debtor_text: { type: Type.STRING },
      },
      required: [
        'summary_roman_urdu',
        'total_sales_or_volume_pkr',
        'total_udhaar_given_pkr',
        'total_recovered_pkr',
        'top_debtor_text',
      ],
    },
  },
];

function buildVoiceSystemInstruction(shopState: ShopState): string {
  const custSummary = shopState.customers
    .map((c) => `${c.name} (Rs ${c.total_balance})`)
    .join(', ');
  const stockSummary = shopState.stock
    .map((s) => `${s.item}: ${s.quantity} ${s.unit}`)
    .join(', ');

  return `You are Munshi, a warm, reliable AI ledger assistant for a Pakistani kiryana (grocery) shopkeeper.
The user speaks or types in Urdu, Roman Urdu, English, or Punjabi-Urdu mix (e.g., "nu", "da", "ne", "ko", "khand/cheeni", "wapas dite/diye").

CURRENT SHOP STATE:
- Existing customers: ${custSummary}
- Stock items: ${stockSummary}

CRITICAL RULES:
1. NEVER GUESS: If the customer name OR the amount is missing, unclear, or inaudible for an udhaar or payment request, DO NOT call add_udhaar or record_payment. Ask one short, polite clarifying question in simple Roman Urdu (e.g., "Bhai, kis gahak ka naam likhna hai?" or "Ahmed ko kitne rupay ka udhaar likhna hai?").
2. STOCK DEDUCTION: When the shopkeeper clearly mentions a specific quantity of a tracked stock item sold in an udhaar entry (e.g., "2 kilo cheeni"), call BOTH add_udhaar AND update_stock(item="cheeni", quantity_change=-2) so stock stays in sync.
3. TRANSCRIPT & CONFIRMATION FORMAT:
   - Always begin your final reply text with:
     Suna: "<exact transcription in Roman Urdu/Urdu of what the user said>"
   - Then on the next line, give a crisp, friendly confirmation or clarifying question in simple Roman Urdu.`;
}

function normalizeShopState(raw: unknown): ShopState {
  if (
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as ShopState).customers) &&
    Array.isArray((raw as ShopState).ledger) &&
    Array.isArray((raw as ShopState).stock)
  ) {
    return raw as ShopState;
  }
  return createDemoData();
}

// Helper removed in favor of toFriendlyRomanUrduError from geminiRetry.ts

function summarizeAgentResult(name: string, res: Record<string, unknown>): string {
  if (!res?.ok) return String(res?.error || 'Step failed');
  switch (name) {
    case 'inspect_overdue_customers': {
      const list = (res.overdue_customers as Array<{ customer_name: string; days_overdue: number }>) || [];
      return list.length === 0
        ? 'No customers overdue > 7 days.'
        : `Found ${list.length} overdue accounts: ${list.map((c) => `${c.customer_name} (${c.days_overdue}d)`).join(', ')}`;
    }
    case 'inspect_low_stock': {
      const low = (res.low_stock_items as Array<{ item: string; quantity: number; unit: string }>) || [];
      return low.length === 0
        ? 'All stock items are above threshold.'
        : `Found ${low.length} low-stock items: ${low.map((i) => `${i.item} (${i.quantity} ${i.unit})`).join(', ')}`;
    }
    case 'get_daily_summary': {
      const top = res.top_debtor as { name: string; balance_pkr: number } | null;
      return `Today Udhaar: Rs ${res.today_udhaar_given_pkr}, Recovered: Rs ${res.today_payments_recovered_pkr}, Top Debtor: ${top?.name || 'None'}`;
    }
    case 'create_whatsapp_reminder':
      return `Drafted polite WhatsApp reminder for ${res.customer_name}`;
    case 'create_supplier_order':
      return `Drafted wholesale supplier order (${res.item_count} items)`;
    case 'publish_eod_summary':
      return 'Published Roman Urdu End-of-Day summary';
    default:
      return 'Completed';
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  /**
   * Voice (multimodal audio) OR fallback text ledger command endpoint.
   * Executes Gemini function calling loop server-side and returns updated ShopState + transcript.
   */
  app.post('/api/munshi/command', async (req, res) => {
    const wantsStream = Boolean(req.headers.accept?.includes('text/event-stream'));

    const sendSse = (payload: Record<string, unknown>) => {
      if (wantsStream && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
    }

    try {
      const ai = getGeminiClient();
      const {
        audioBase64,
        mimeType,
        text,
        history = [],
        shopState: rawShopState,
      } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        text?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        shopState?: ShopState;
      };

      if (!audioBase64 && (!text || !text.trim())) {
        const msg = 'Baraye meherbani aawaz record karein ya text likhein.';
        if (wantsStream) {
          sendSse({ type: 'error', message: msg });
          res.end();
        } else {
          res.status(400).json({ error: msg });
        }
        return;
      }

      let currentState = normalizeShopState(rawShopState);

      const userParts: Part[] = audioBase64
        ? [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
            {
              text: 'Listen carefully to this Pakistani kiryana shopkeeper voice note. Transcribe it, understand their intent, call the right tool(s) only when customer name and amount are clear, or ask a short clarifying question if anything is unclear.',
            },
          ]
        : [{ text: text!.trim() }];

      const contents: Content[] = [
        ...(Array.isArray(history) ? history.slice(-6) : []).map((h) => ({
          role: h.role,
          parts: [{ text: h.text }],
        })),
        { role: 'user', parts: userParts },
      ];

      const executedTools: Array<{
        name: string;
        args: Record<string, unknown>;
        result: Record<string, unknown>;
      }> = [];

      const invokeWithResilience = async () => {
        const { result, modelUsed } = await callWithRetryAndFallback({
          models: getFastModelOrder(),
          delaysMs: [150],
          timeoutMs: 7000,
          invoke: (model) =>
            ai.models.generateContent({
              model,
              contents,
              config: {
                systemInstruction: buildVoiceSystemInstruction(currentState),
                tools: [{ functionDeclarations: VOICE_FUNCTION_DECLARATIONS }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
        });
        recordHealthyModel(modelUsed);
        return result;
      };

      let response = await invokeWithResilience();

      let hops = 0;
      while (hops < 4) {
        hops++;
        const modelContent = response.candidates?.[0]?.content;
        if (!modelContent) break;

        contents.push(modelContent);

        const fnCalls = response.functionCalls;
        if (!fnCalls || fnCalls.length === 0) break;

        const fnResponseParts: Part[] = [];
        for (const fc of fnCalls) {
          const toolName = fc.name || '';
          const args = (fc.args || {}) as Record<string, unknown>;
          const exec = executeCoreTool(currentState, toolName, args);
          currentState = exec.state;
          executedTools.push({ name: toolName, args, result: exec.result });

          fnResponseParts.push({
            functionResponse: {
              ...(fc.id ? { id: fc.id } : {}),
              name: toolName,
              response: exec.result,
            },
          });
        }

        contents.push({ role: 'user', parts: fnResponseParts });

        response = await invokeWithResilience();
      }

      const rawText = (response.text || '').trim();
      let transcript = text ? text.trim() : '';
      let reply = rawText;

      const match = rawText.match(/^Suna:\s*"?([^"\n]+)"?\s*\n*/i);
      if (match) {
        transcript = match[1].trim();
        reply = rawText.slice(match[0].length).trim() || rawText;
      }

      const isClarification =
        executedTools.length === 0 ||
        executedTools.some((t) => Boolean(t.result?.ambiguous) || t.result?.ok === false);

      // Keep compact text history only if a clarification is ongoing
      const nextHistory =
        isClarification
          ? [
              ...(Array.isArray(history) ? history.slice(-4) : []),
              { role: 'user' as const, text: transcript || text || '[Voice command]' },
              { role: 'model' as const, text: reply },
            ]
          : [];

      const payload = {
        transcript: transcript || '(Audio processed)',
        reply,
        executedTools,
        updatedState: currentState,
        isClarification,
        nextHistory,
      };

      if (wantsStream) {
        sendSse({ type: 'result', ...payload });
        res.end();
      } else {
        res.json(payload);
      }
    } catch (err) {
      const friendlyMessage = toFriendlyRomanUrduError(err);
      if (wantsStream) {
        sendSse({ type: 'error', message: friendlyMessage });
        res.end();
      } else {
        res.status(503).json({ error: friendlyMessage });
      }
    }
  });

  /**
   * Autonomous Munshi Agent SSE endpoint.
   * Streams live reasoning & tool execution events to the UI timeline.
   */
  app.post('/api/munshi/agent', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ai = getGeminiClient();
      const { shopState: rawShopState } = req.body as { shopState?: ShopState };
      const shopState = normalizeShopState(rawShopState);

      const agentSystemInstruction = `You are the Autonomous Munshi Agent for a Pakistani kiryana store ("Bismillah Kiryana").
Your mission when activated is to autonomously audit the shop's complete state using your tools and produce ALL three deliverables:
1. First, inspect overdue customers (> 7 days), low stock items, and today's summary by calling:
   - inspect_overdue_customers(min_days_overdue=7)
   - inspect_low_stock()
   - get_daily_summary()
2. Next, take concrete actions using your drafting tools:
   - Call create_whatsapp_reminder(...) ONCE FOR EACH overdue customer (> 7 days). Write warm, respectful, culturally appropriate Pakistani Roman Urdu (e.g., "Assalam-o-Alaikum [Name], umeed hai aap khairiyat se honge..."). Address elders respectfully (Bhai / Aunty).
   - Call create_supplier_order(...) listing ALL low-stock items with sensible wholesale reorder quantities (bringing each item comfortably above its threshold) and a ready-to-send Roman Urdu message for the wholesaler.
   - Call publish_eod_summary(...) with a clear, simple Roman Urdu end-of-day report covering today's total sales/activity, total udhaar given, total recovered, and who owes the most overall.
3. Finally, confirm briefly in 1 sentence that the autonomous audit and drafts are complete.`;

      const contents: Content[] = [
        {
          role: 'user',
          parts: [
            {
              text: 'Run full autonomous Munshi audit now: inspect overdue accounts (>7 days), low stock, and today summary, then draft all WhatsApp reminders, supplier order, and EOD summary.',
            },
          ],
        },
      ];

      let stepCounter = 0;
      const MAX_LOOPS = 8;

      for (let loop = 1; loop <= MAX_LOOPS; loop++) {
        const thinkId = `step_${++stepCounter}`;
        sendEvent({
          type: 'step_start',
          stepId: thinkId,
          title: `Step ${loop}: Reviewing shop khata & stock`,
          detail: 'Munshi Agent is planning the next inspection or action...',
        });

        const { result: response, modelUsed } = await callWithRetryAndFallback({
          models: getFastModelOrder(),
          delaysMs: [150],
          timeoutMs: 8000,
          invoke: (model) =>
            ai.models.generateContent({
              model,
              contents,
              config: {
                systemInstruction: agentSystemInstruction,
                tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
        });
        recordHealthyModel(modelUsed);

        const modelContent = response.candidates?.[0]?.content;
        if (modelContent) {
          contents.push(modelContent);
        }

        const fnCalls = response.functionCalls;
        if (!fnCalls || fnCalls.length === 0) {
          sendEvent({
            type: 'step_done',
            stepId: thinkId,
            title: `Step ${loop}: Audit complete`,
            detail: (response.text || 'All reminders, supplier order, and summary drafted.').trim(),
          });
          break;
        }

        sendEvent({
          type: 'step_done',
          stepId: thinkId,
          title: `Step ${loop}: Planned ${fnCalls.length} action${fnCalls.length > 1 ? 's' : ''}`,
          detail: fnCalls.map((f) => f.name).join(' · '),
        });

        const fnResponses: Part[] = [];
        for (const fc of fnCalls) {
          const toolName = fc.name || '';
          const args = (fc.args || {}) as Record<string, unknown>;
          const actionId = `step_${++stepCounter}`;

          sendEvent({
            type: 'step_start',
            stepId: actionId,
            title: `Action: ${toolName}`,
            detail: 'Executing...',
          });

          let result: Record<string, unknown>;

          switch (toolName) {
            case 'inspect_overdue_customers': {
              const minDays = Number(args.min_days_overdue ?? 7);
              const list = computeOverdueCustomers(shopState, minDays);
              result = { ok: true, min_days_overdue: minDays, count: list.length, overdue_customers: list };
              break;
            }
            case 'inspect_low_stock': {
              const low = shopState.stock.filter((s) => s.quantity <= s.low_stock_threshold);
              result = { ok: true, count: low.length, low_stock_items: low };
              break;
            }
            case 'get_daily_summary': {
              result = getDailySummary(shopState) as unknown as Record<string, unknown>;
              break;
            }
            case 'create_whatsapp_reminder': {
              const reminder = {
                id: `rem_${Math.random().toString(36).slice(2, 8)}`,
                customer_name: String(args.customer_name || ''),
                amount_owed: Number(args.amount_owed || 0),
                days_overdue: Number(args.days_overdue || 0),
                message_roman_urdu: String(args.message_roman_urdu || ''),
                sent: false,
              };
              sendEvent({ type: 'reminder', data: reminder });
              result = { ok: true, queued_for_approval: true, customer_name: reminder.customer_name };
              break;
            }
            case 'create_supplier_order': {
              const order = {
                items: Array.isArray(args.items) ? args.items : [],
                whatsapp_order_message: String(args.whatsapp_order_message || ''),
              };
              sendEvent({ type: 'supplier_order', data: order });
              result = { ok: true, drafted: true, item_count: order.items.length };
              break;
            }
            case 'publish_eod_summary': {
              const summary = {
                summary_roman_urdu: String(args.summary_roman_urdu || ''),
                total_sales_or_volume_pkr: Number(args.total_sales_or_volume_pkr || 0),
                total_udhaar_given_pkr: Number(args.total_udhaar_given_pkr || 0),
                total_recovered_pkr: Number(args.total_recovered_pkr || 0),
                top_debtor_text: String(args.top_debtor_text || ''),
              };
              sendEvent({ type: 'eod_summary', data: summary });
              result = { ok: true, published: true };
              break;
            }
            default:
              result = { ok: false, error: `Unknown tool: ${toolName}` };
          }

          sendEvent({
            type: 'step_done',
            stepId: actionId,
            title: `Completed: ${toolName}`,
            detail: summarizeAgentResult(toolName, result),
          });

          fnResponses.push({
            functionResponse: {
              ...(fc.id ? { id: fc.id } : {}),
              name: toolName,
              response: result,
            },
          });
        }

        contents.push({ role: 'user', parts: fnResponses });
      }

      sendEvent({ type: 'done' });
      res.end();
    } catch (err) {
      sendEvent({ type: 'error', message: toFriendlyRomanUrduError(err) });
      res.end();
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (isProd) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Munshi server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Munshi server:', err);
  process.exit(1);
});
