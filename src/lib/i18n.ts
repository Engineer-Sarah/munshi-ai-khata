export type UILanguage = 'en' | 'roman_ur';

export interface Dictionary {
  navLedger: string;
  navCustomers: string;
  navStock: string;
  navAgent: string;
  langToggle: string;
  heroTitle: string;
  heroSubtitle: string;
  tapToSpeak: string;
  tapToStop: string;
  textPlaceholder: string;
  sendBtn: string;
  heardLabel: string;
  clarifyBadge: string;
  processingVoice: string;
  processingText: string;
  micDeniedErr: string;
  shortAudioErr: string;
  kpiTotalUdhaar: string;
  kpiRecoveredToday: string;
  kpiLowStock: string;
  kpiItemsSuffix: string;
  agentTitle: string;
  agentDesc: string;
  runAgentBtn: string;
  runningAgentBtn: string;
  timelineTitle: string;
  eodTitle: string;
  eodActivity: string;
  eodUdhaarGiven: string;
  eodRecovered: string;
  eodTopDebtor: string;
  supplierTitle: string;
  copyOrderBtn: string;
  copiedBtn: string;
  whatsappSupplierBtn: string;
  remindersTitle: string;
  approveSendBtn: string;
  sentBtn: string;
  openWhatsappBtn: string;
  overdueDaysSuffix: string;
  ledgerTitle: string;
  colCustomer: string;
  colType: string;
  colItems: string;
  colAmount: string;
  colDate: string;
  typeUdhaar: string;
  typePayment: string;
  customersTitle: string;
  owingSuffix: string;
  lastPaidPrefix: string;
  noPaymentYet: string;
  overdueLabel: string;
  settledLabel: string;
  stockTitle: string;
  lowStockLabel: string;
  thresholdPrefix: string;
  resetDemoBtn: string;
  entriesLabel: string;
}

export const DICTIONARY: Record<UILanguage, Dictionary> = {
  en: {
    navLedger: 'Ledger',
    navCustomers: 'Customers',
    navStock: 'Stock',
    navAgent: 'Agent',
    langToggle: 'Roman Urdu',
    heroTitle: 'Speak — Munshi updates your khata',
    heroSubtitle:
      'Record in Urdu, Roman Urdu, or Punjabi mix. Example: "Ahmed ko 800 ka udhaar, 2 kilo cheeni"',
    tapToSpeak: 'Tap Mic',
    tapToStop: 'Tap to Stop',
    textPlaceholder: 'Or type entry: Bilal ne 500 wapas diye...',
    sendBtn: 'Submit',
    heardLabel: 'Heard',
    clarifyBadge: 'Clarification needed',
    processingVoice: 'Listening to voice note and updating khata...',
    processingText: 'Processing entry and checking ledger...',
    micDeniedErr:
      'Microphone permission is blocked. Allow mic access or use the text input below.',
    shortAudioErr: 'Voice note was too short. Please speak for at least 1 second.',
    kpiTotalUdhaar: 'Total Market Udhaar',
    kpiRecoveredToday: 'Recovered Today',
    kpiLowStock: 'Low Stock Alerts',
    kpiItemsSuffix: 'items',
    agentTitle: 'Autonomous Munshi Agent',
    agentDesc:
      'Audits overdue accounts (>7 days), checks low stock, and drafts WhatsApp reminders, supplier orders, and an EOD summary.',
    runAgentBtn: 'Run Munshi Agent',
    runningAgentBtn: 'Agent Running...',
    timelineTitle: 'Live Thinking & Actions Timeline',
    eodTitle: 'End-of-Day Summary (Roman Urdu)',
    eodActivity: 'Today Activity',
    eodUdhaarGiven: 'Udhaar Given',
    eodRecovered: 'Recovered',
    eodTopDebtor: 'Owes Most',
    supplierTitle: 'Supplier Restock Order Draft',
    copyOrderBtn: 'Copy Order',
    copiedBtn: 'Copied',
    whatsappSupplierBtn: 'WhatsApp Supplier',
    remindersTitle: 'Overdue Udhaar Reminders (> 7 Days)',
    approveSendBtn: 'Send',
    sentBtn: 'Sent',
    openWhatsappBtn: 'Open in WhatsApp',
    overdueDaysSuffix: 'days overdue',
    ledgerTitle: 'Live Ledger',
    colCustomer: 'Customer',
    colType: 'Type',
    colItems: 'Items / Note',
    colAmount: 'Amount',
    colDate: 'Date',
    typeUdhaar: 'Udhaar',
    typePayment: 'Payment',
    customersTitle: 'Customers Owing',
    owingSuffix: 'owing',
    lastPaidPrefix: 'Last paid:',
    noPaymentYet: 'No payment yet',
    overdueLabel: 'Overdue',
    settledLabel: 'Settled',
    stockTitle: 'Shop Stock',
    lowStockLabel: 'Low Stock',
    thresholdPrefix: 'min',
    resetDemoBtn: 'Reset Demo Data',
    entriesLabel: 'entries',
  },
  roman_ur: {
    navLedger: 'Roznamcha',
    navCustomers: 'Gahak',
    navStock: 'Maal',
    navAgent: 'Agent',
    langToggle: 'English',
    heroTitle: 'Bolein — Munshi khata khud likh lega',
    heroSubtitle:
      'Urdu, Roman Urdu ya Punjabi mein bolein. Maslan: "Ahmed ko 800 ka udhaar, 2 kilo cheeni"',
    tapToSpeak: 'Mic Dabayein',
    tapToStop: 'Rokhein',
    textPlaceholder: 'Ya yahan likhein: Bilal ne 500 wapas diye...',
    sendBtn: 'Bhejein',
    heardLabel: 'Suna',
    clarifyBadge: 'Wazahat darkaar hai',
    processingVoice: 'Munshi aap ki aawaz sun kar khata check kar raha hai...',
    processingText: 'Munshi khata update kar raha hai...',
    micDeniedErr:
      'Mic ki ijazat nahi mili. Mic allow karein ya neeche likh kar bhejein.',
    shortAudioErr: 'Aawaz bohot choti thi. Kam az kam 1 second bolein.',
    kpiTotalUdhaar: 'Kul Market Udhaar',
    kpiRecoveredToday: 'Aaj Ki Wasooli',
    kpiLowStock: 'Kam Maal Alert',
    kpiItemsSuffix: 'cheezein',
    agentTitle: 'Khudkaar Munshi Agent',
    agentDesc:
      '7 din se purana udhaar aur kam maal khud check kar ke WhatsApp reminders, supplier order aur din ka khulasa banata hai.',
    runAgentBtn: 'Run Munshi Agent',
    runningAgentBtn: 'Agent Chal Raha Hai...',
    timelineTitle: 'Live Soch Aur Actions Timeline',
    eodTitle: 'Din Bhar Ka Khulasa (EOD Summary)',
    eodActivity: 'Aaj Ka Kaam',
    eodUdhaarGiven: 'Aaj Ka Udhaar',
    eodRecovered: 'Aaj Ki Wasooli',
    eodTopDebtor: 'Sab Se Zyada Baqi',
    supplierTitle: 'Supplier Ko Maal Mangwane Ka Order',
    copyOrderBtn: 'Order Copy Karein',
    copiedBtn: 'Copy Ho Gaya',
    whatsappSupplierBtn: 'WhatsApp Supplier',
    remindersTitle: 'Purane Udhaar Ke Reminders (> 7 Din)',
    approveSendBtn: 'Send',
    sentBtn: 'Bhej Diya',
    openWhatsappBtn: 'WhatsApp Kholain',
    overdueDaysSuffix: 'din purana',
    ledgerTitle: 'Live Roznamcha (Ledger)',
    colCustomer: 'Gahak',
    colType: 'Qism',
    colItems: 'Samaan / Tafseel',
    colAmount: 'Raqam',
    colDate: 'Tareekh',
    typeUdhaar: 'Udhaar',
    typePayment: 'Wasooli',
    customersTitle: 'Udhaar Walay Gahak',
    owingSuffix: 'baqi hain',
    lastPaidPrefix: 'Aakhri wasooli:',
    noPaymentYet: 'Abhi koi wasooli nahi',
    overdueLabel: 'Purana Udhaar',
    settledLabel: 'Hisaab Saaf',
    stockTitle: 'Dukaan Ka Maal (Stock)',
    lowStockLabel: 'Maal Kam Hai',
    thresholdPrefix: 'kam az kam',
    resetDemoBtn: 'Demo Data Reset Karein',
    entriesLabel: 'indraaj',
  },
};
