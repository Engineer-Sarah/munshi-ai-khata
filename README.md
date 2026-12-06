# 🎙️ Munshi: AI Khata Agent for Kiryana Shopkeepers

> Bolo, aur hisaab ho jaye. A voice-first AI agent that replaces the paper udhaar notebook.

Built for **DevFest Islamabad 2026: "AI, Unlocked" Buildathon**.

## 🛑 The Problem

Lakhs of kiryana shopkeepers in Pakistan still track customer credit (udhaar) in paper notebooks. This leads to forgotten debts, lost money, sudden stock-outs, and the awkwardness of reminding customers to pay.

## 💡 The Solution

Munshi lets a shopkeeper simply **speak** in Urdu, Roman Urdu or Punjabi-Urdu mix:

> "Ahmed ko 800 ka udhaar, 2 kilo cheeni"
> "Bilal ne 500 wapas diye"
> "Cheeni kitni bachi hai?"

The AI understands the voice note, decides what action to take, and updates the ledger instantly.

## ✨ Features

- 🎤 **Voice-first input** in Urdu / Roman Urdu / Punjabi mix, with a text fallback
- 🧠 **Gemini function calling**: the model chooses actions: `add_udhaar`, `record_payment`, `check_stock`, `update_stock`, `get_daily_summary`
- ❓ **Asks clarifying questions** when name or amount is unclear
- 🤖 **Autonomous agent mode** ("Run Munshi Agent"):
  - Finds customers with udhaar older than 7 days and drafts polite Roman Urdu reminders (shopkeeper approves with one tap)
  - Detects low stock and drafts supplier order lists
  - Generates an end-of-day summary
- 📊 Live dashboard: total udhaar, recovered today, low-stock items
- 🔁 Resilient API handling with retries and model fallback

## 🛠️ Tech Stack & Tools

- **Google AI Studio (Build mode)**: agentic app development
- **Gemini API**: multimodal audio understanding + function calling
- HTML / CSS / JavaScript (frontend)
- GitHub for source control

## 🚀 Run Locally

1. Download or clone this repository.
2. Add your Gemini API key as an environment variable: `GEMINI_API_KEY`
3. Install and start:
   ```bash
   npm install
   npm run dev
   ```

## 🎯 Impact

Helps small shopkeepers recover money faster, avoid stock-outs, and keep a reliable digital record without needing to type, read or write English.

## 🔮 Roadmap

- WhatsApp Business integration for sending reminders directly
- Full Urdu script support
- User login, shop profiles and subscription plans
- UPI / JazzCash payment links in reminders
- Multi-shop and supplier network

## 👩‍💻 Developer

**Sarah Abrar Khokher**
DevFest Islamabad 2026
