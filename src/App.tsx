import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { balance, canAutoSave, commit, dailyTotals, loadLedger, money, persistLedger, receipt, undo,
  type Customer, type Draft, type Language, type Ledger, type Source } from './ledger';
import { parse, resolveCustomers, normalize } from './parser';
import { createRecognition, getVoice, recognitionSupported, say, speechError, type Recognition } from './speech';

type Phase = 'idle' | 'listening' | 'processing' | 'review' | 'choose' | 'retry' | 'saved' | 'balance' | 'receipt';
interface Flow {
  phase: Phase;
  message: string;
  draft?: Draft;
  id?: string;
  candidates?: Customer[];
  customerId?: string;
  deadline?: number;
}
type Action = { type: 'show'; flow: Flow } | { type: 'listen' } | { type: 'reset' };
function flowReducer(state: Flow, action: Action): Flow {
  if (action.type === 'reset') return { phase: 'idle', message: '' };
  if (action.type === 'listen') return { ...state, phase: 'listening', deadline: undefined, message: '' };
  return action.flow;
}
const INITIAL = (() => {
  try { return loadLedger(window.localStorage); }
  catch { return loadLedger({ getItem: () => { throw new Error('No storage'); }, setItem: () => {} }); }
})();
const COPY = {
  'te-IN': {
    subtitle: 'మీ మాటే మీ లెక్క', today: 'ఈరోజు లెక్క', greeting: 'నమస్కారం, వ్యాపారి గారూ',
    headline: 'చెప్పండి. లెక్కలో చేరుతుంది.', description: 'మీ దుకాణం, మీ భాష, మీ లెక్క. ఒక్క మాటతో మొదలుపెట్టండి.',
    credit: 'ఈరోజు సరుకుల విలువ', cash: 'నగదు వసూలు', due: 'మొత్తం బాకీ', customers: 'ఖాతాదారులు',
    people: '6 నమూనా ఖాతాలు', search: 'పేరు వెతకండి…', remaining: 'బాకీ', advance: 'ముందస్తు చెల్లింపు',
    try: 'ముందుగా ప్రయత్నించండి', samples: 'నమూనా వాక్యాలు · నిజమైన వాయిస్ కాదు',
    sampleMixed: 'సరుకు + నగదు', samplePayment: 'నగదు చెల్లింపు', sampleNames: 'ఒకే పేరుతో ఇద్దరు',
    sampleBalance: 'బాకీ తెలుసుకోండి', input: 'వాక్యాన్ని రాయండి లేదా డిక్టేట్ చేయండి',
    inputHint: 'సురేష్ ఖాతాలో 240 రాయి, 100 నగదు ఇచ్చారు', review: 'లెక్కను చూడండి',
    purchase: 'సరుకు మొత్తం', received: 'అందిన నగదు', change: 'బాకీలో మార్పు', total: 'కొత్త మొత్తం',
    confirm: 'నిర్ధారించి సేవ్ చేయండి', cancel: 'రద్దు', undo: 'వెనక్కి తీసుకోండి',
    mic: 'మాట్లాడటానికి నొక్కండి', listening: 'వింటున్నాం… ఆపడానికి నొక్కండి', processing: 'లెక్క చూస్తున్నాం…',
    privacy: 'నిశ్శబ్దం', voice: 'వాయిస్ ఆన్', settings: 'సెట్టింగ్స్', history: 'లావాదేవీలు',
    saved: 'లెక్కలో చేరింది', local: 'ఈ బ్రౌజర్‌లో మాత్రమే', receipt: 'రసీదు సిద్ధం',
    manual: 'మీ నిర్ధారణ తర్వాతే సేవ్ అవుతుంది', choose: 'ఏ రమేష్? పూర్తి పేరు ఎంచుకోండి.',
    unavailable: 'వాయిస్ అందుబాటులో లేదు. వాక్యాన్ని రాయండి లేదా నమూనా ప్రయత్నించండి.',
  },
  'en-IN': {
    subtitle: 'Your voice. Your ledger.', today: 'TODAY AT YOUR COUNTER', greeting: 'NAMASKARAM, SHOPKEEPER',
    headline: 'Say it. Settle it.', description: 'A little less writing. A little more time for your customers.',
    credit: 'Goods on account today', cash: 'Cash collected', due: 'Total outstanding', customers: 'Your customers',
    people: '6 sample accounts', search: 'Find a customer…', remaining: 'Outstanding', advance: 'Customer advance',
    try: 'Give it a little try', samples: 'SAMPLE COMMANDS · NOT LIVE SPEECH',
    sampleMixed: 'Purchase + cash', samplePayment: 'Record a payment', sampleNames: 'Two Rameshes',
    sampleBalance: 'Ask for a balance', input: 'Type or dictate a command',
    inputHint: 'Suresh credit 240, 100 cash', review: 'Review this entry',
    purchase: 'Purchase total', received: 'Cash received', change: 'Change in balance', total: 'New balance',
    confirm: 'Confirm & save', cancel: 'Cancel', undo: 'Undo entry', mic: 'Tap to speak',
    listening: 'Listening… tap to stop', processing: 'Working out the numbers…',
    privacy: 'Silent mode', voice: 'Voice on', settings: 'Settings', history: 'Activity',
    saved: 'Safely in the ledger', local: 'Stored in this browser only', receipt: 'Receipt ready',
    manual: 'Only saved after your confirmation', choose: 'Which Ramesh? Choose the full name.',
    unavailable: 'Live speech unavailable. Type a command or try a labeled sample.',
  },
};
const SAMPLES = {
  'te-IN': [
    'సురేష్ ఖాతాలో 260 కాదు 240 రాయి, 100 నగదు ఇచ్చారు',
    'అమీనా 300 నగదు ఇచ్చారు', 'రమేష్ ఖాతాలో 100 రాయి', 'సురేష్ బాకీ ఎంత',
  ],
  'en-IN': ['Suresh credit 260, no 240, 100 cash', 'Amina paid 300', 'Ramesh credit 100', 'Suresh balance'],
};

function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    book: <><path d="M5 4h13a1 1 0 0 1 1 1v15H6a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Z" /><path d="M7 4v12M3 17h16M11 8h4M11 12h4" /></>,
    mic: <><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" /></>,
    arrow: <><path d="m7 17 10-10M7 7h10v10" /></>,
    down: <><path d="m7 7 10 10M7 17h10V7" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    sound: <><path d="m11 4-6 5H2v6h3l6 5zM16 8a6 6 0 0 1 0 8M19 4a11 11 0 0 1 0 16" /></>,
    mute: <><path d="m11 4-6 5H2v6h3l6 5zM16 9l6 6M22 9l-6 6" /></>,
    settings: <><path d="M4 7h16M4 17h16" /><circle cx="8" cy="7" r="3" /><circle cx="16" cy="17" r="3" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    history: <><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2" /></>,
    undo: <><path d="M3 8h11a7 7 0 0 1 0 14M3 8l6-6M3 8l6 6" /></>,
    shield: <><path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z" /><path d="m8 12 3 3 5-6" /></>,
    share: <><circle cx="18" cy="4" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="20" r="3" /><path d="m9 10 6-4M9 14l6 4" /></>,
    users: <><circle cx="9" cy="7" r="4" /><path d="M2 22v-3a7 7 0 0 1 14 0v3M17 4a4 4 0 0 1 0 8M19 16a5 5 0 0 1 3 5" /></>,
    copy: <><rect x="8" y="8" width="13" height="14" rx="2" /><path d="M16 8V2H2v14h6" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.book}</svg>;
}
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [ledger, setLedger] = useState<Ledger>(INITIAL.ledger);
  const ledgerRef = useRef(ledger);
  const [language, setLanguage] = useState<Language>('te-IN');
  const [silent, setSilent] = useState(false);
  const [hasVoice, setHasVoice] = useState(false);
  const [flow, dispatch] = useReducer(flowReducer, { phase: 'idle', message: '' });
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const [transcript, setTranscript] = useState('');
  const [inputSource, setInputSource] = useState<Source>('typed');
  const [search, setSearch] = useState('');
  const [highlight, setHighlight] = useState('');
  const [warning, setWarning] = useState(INITIAL.warning);
  const [modal, setModal] = useState<'settings' | 'history' | 'privacy' | null>(null);
  const [upi, setUpi] = useState('');
  const [upiEdit, setUpiEdit] = useState('');
  const [micConsent, setMicConsent] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const recognition = useRef<Recognition | null>(null);
  const voiceTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(true);
  const pendingInput = useRef<{ raw: string; source: Source; confidence: number | null } | null>(null);
  const processRef = useRef<(raw: string, source: Source, confidence: number | null, chosenId?: string) => void>(() => {});
  const saveRef = useRef<() => void>(() => {});
  const supported = recognitionSupported();
  const c = COPY[language];
  const te = language === 'te-IN';
  const totals = dailyTotals(ledger);
  const outstanding = ledger.customers.reduce((sum, customer) => sum + Math.max(0, balance(ledger, customer.id)), 0);
  const currentCustomer = ledger.customers.find(customer => customer.id === (flow.draft?.customerId ?? flow.customerId));
  const last = ledger.transactions.at(-1);
  const undoRemaining = last?.kind === 'entry' ? Math.max(0, Math.ceil((Date.parse(last.timestamp) + 15000 - clock) / 1000)) : 0;
  const countdown = flow.deadline ? Math.max(0, Math.ceil((flow.deadline - clock) / 1000)) : 0;
  const customerName = (customer: Customer) => te ? customer.telugu : customer.name;
  const show = (next: Flow) => dispatch({ type: 'show', flow: next });

  useEffect(() => {
    active.current = true;
    const timer = setInterval(() => setClock(Date.now()), 200);
    return () => { active.current = false; clearInterval(timer); clearTimeout(voiceTimeout.current); recognition.current?.abort(); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = te ? 'te' : 'en';
    const update = () => setHasVoice(!!getVoice(language));
    update();
    window.speechSynthesis?.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update);
  }, [language, te]);
  useEffect(() => {
    if (flow.phase === 'review' && flow.deadline && clock >= flow.deadline) saveRef.current();
  }, [clock, flow.phase, flow.deadline]);
  useEffect(() => {
    if (['review', 'choose', 'receipt', 'saved', 'retry', 'balance'].includes(flow.phase)) {
      document.querySelector('.flow-card')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [flow.phase, flow.id]);
  useEffect(() => {
    if (!modal) return;
    const dialog = document.querySelector<HTMLDialogElement>('dialog');
    dialog?.showModal();
    const previous = document.activeElement as HTMLElement;
    return () => { dialog?.close(); previous?.focus?.(); };
  }, [modal]);

  function speak(message: string) { say(message, language, silent); }
  function stopListening() {
    clearTimeout(voiceTimeout.current);
    const current = recognition.current;
    recognition.current = null;
    current?.abort();
  }
  function saveState(next: Ledger): boolean {
    if (!INITIAL.writable) { setWarning(INITIAL.warning); return false; }
    try {
      persistLedger(window.localStorage, next);
      ledgerRef.current = next;
      setLedger(next);
      return true;
    } catch {
      setWarning('Could not save to browser storage. No balance was changed. Export your existing ledger and free storage.');
      show({ ...flowRef.current, phase: 'review', deadline: undefined, message: 'Save failed. Your entry has not been recorded.' });
      return false;
    }
  }
  function save() {
    const pending = flowRef.current;
    if (!pending.draft || !pending.id) return;
    stopListening();
    const next = commit(ledgerRef.current, pending.draft, pending.id);
    if (next === ledgerRef.current || !saveState(next)) return;
    const customer = next.customers.find(person => person.id === pending.draft!.customerId)!;
    const amount = money(balance(next, customer.id));
    const spoken = te ? `${customer.telugu} ఖాతా సేవ్ అయింది. మొత్తం బాకీ ${amount}.` : `${customer.name}, entry saved. Balance ${amount}.`;
    show({ phase: 'saved', message: spoken, customerId: customer.id });
    setHighlight(customer.id);
    speak(spoken);
  }
  saveRef.current = save;
  function undoLast() {
    stopListening();
    try {
      const next = undo(ledgerRef.current, crypto.randomUUID());
      if (!saveState(next)) return;
      const id = next.transactions.at(-1)!.customerId;
      const message = te ? `చివరి లెక్క వెనక్కి తీసుకున్నాం. బాకీ ${money(balance(next, id))}.` : `Entry reversed. Balance restored to ${money(balance(next, id))}.`;
      show({ phase: 'balance', message, customerId: id });
      speak(message);
    } catch {
      show({ phase: 'retry', message: 'Undo is available for 15 seconds after saving the latest entry.' });
    }
  }
  function process(raw: string, source: Source, confidence: number | null, chosenId?: string) {
    if (!active.current) return;
    const priorInput = pendingInput.current;
    const choices = flowRef.current.candidates;
    if (!chosenId && choices && priorInput && source === 'voice' && (confidence === null || confidence > 0.70)) {
      const spokenChoice = normalize(raw);
      const named = resolveCustomers(spokenChoice, choices);
      const indexed = /^(first|one|మొదటి|ఒకటి)$/u.test(spokenChoice) ? choices[0]
        : /^(second|two|రెండవ|రెండు)$/u.test(spokenChoice) ? choices[1] : undefined;
      const selected = indexed ?? (named.length === 1 ? named[0] : undefined);
      if (selected) { process(priorInput.raw, priorInput.source, priorInput.confidence, selected.id); return; }
    }
    setTranscript(raw);
    setInputSource(source);
    pendingInput.current = { raw, source, confidence };
    if (source === 'voice' && confidence !== null && (!Number.isFinite(confidence) || confidence <= 0.70 || confidence > 1)) {
      show({ phase: 'retry', message: te ? 'మాట స్పష్టంగా లేదు. మళ్లీ చెప్పండి లేదా వాక్యాన్ని సరిచూసి నమోదు చేయండి.' : 'Speech confidence was low. Retry or review and submit the transcript manually. Nothing was saved.' });
      return;
    }
    const result = parse(raw, ledgerRef.current.customers, language, source, confidence, chosenId);
    if (result.type === 'command') {
      if (result.command === 'confirm') {
        if (flowRef.current.draft) save();
        else show({ phase: 'retry', message: 'No pending entry. Say a customer, purchase total or payment first.' });
      } else if (result.command === 'undo') undoLast();
      else { stopListening(); dispatch({ type: 'reset' }); }
      return;
    }
    if (result.type === 'error') { show({ phase: 'retry', message: result.message }); return; }
    if (result.type === 'choose') {
      show({ phase: 'choose', candidates: result.customers, message: c.choose });
      speak(c.choose);
      return;
    }
    const customerId = result.type === 'draft' ? result.draft.customerId : result.customerId;
    const customer = ledgerRef.current.customers.find(person => person.id === customerId)!;
    setHighlight(customerId);
    if (result.type === 'balance') {
      const value = balance(ledgerRef.current, customerId);
      const message = te ? `${customer.telugu}: ${value < 0 ? 'ముందస్తు చెల్లింపు' : 'మొత్తం బాకీ'} ${money(Math.abs(value))}` : `${customer.name}: ${value < 0 ? 'customer advance' : 'outstanding'} ${money(Math.abs(value))}`;
      show({ phase: 'balance', customerId, message });
      speak(message);
    } else if (result.type === 'receipt') {
      show({ phase: 'receipt', customerId, message: c.receipt });
      speak(te ? `${customer.telugu} రసీదు సిద్ధంగా ఉంది.` : `${customer.name}, receipt ready to review.`);
    } else {
      const eligible = canAutoSave(result.draft);
      show({ phase: 'review', id: crypto.randomUUID(), draft: result.draft,
        deadline: eligible ? Date.now() + 4000 : undefined, message: eligible ? '' : c.manual });
      speak(te ? `${customer.telugu}. సరుకు ${money(result.draft.grossPaise)}. నగదు ${money(result.draft.cashPaise)}. నిర్ధారించండి.`
        : `${customer.name}. Purchase ${money(result.draft.grossPaise)}, cash ${money(result.draft.cashPaise)}. Please confirm.`);
    }
  }
  processRef.current = process;
  function startListening() {
    if (!supported) { show({ phase: 'retry', message: c.unavailable }); return; }
    if (!micConsent) { setModal('privacy'); return; }
    if (recognition.current) { recognition.current.stop(); return; }
    window.speechSynthesis?.cancel();
    const engine = createRecognition();
    if (!engine) return;
    recognition.current = engine;
    engine.lang = language;
    engine.continuous = false;
    engine.interimResults = true;
    engine.maxAlternatives = 1;
    let handled = false;
    engine.onstart = () => { if (recognition.current === engine) dispatch({ type: 'listen' }); };
    engine.onresult = event => {
      if (recognition.current !== engine || handled) return;
      const result = event.results[event.resultIndex];
      const alternative = result[0];
      setTranscript(alternative.transcript);
      setInputSource('voice');
      if (!result.isFinal) return;
      handled = true;
      clearTimeout(voiceTimeout.current);
      recognition.current = null;
      engine.stop();
      const pending = flowRef.current.draft;
      show({ ...flowRef.current, phase: 'processing', deadline: undefined, message: c.processing });
      setTimeout(() => {
        if (!active.current) return;
        if (pending) flowRef.current = { ...flowRef.current, draft: pending };
        processRef.current(alternative.transcript, 'voice',
          typeof alternative.confidence === 'number' && alternative.confidence > 0 ? alternative.confidence : null);
      }, 200);
    };
    engine.onerror = event => {
      if (recognition.current !== engine) return;
      handled = true;
      recognition.current = null;
      clearTimeout(voiceTimeout.current);
      show({ phase: 'retry', message: speechError(event.error) });
    };
    engine.onend = () => {
      if (recognition.current === engine) {
        recognition.current = null;
        clearTimeout(voiceTimeout.current);
        if (!handled) show({ phase: 'retry', message: speechError('no-speech') });
      }
    };
    try {
      dispatch({ type: 'listen' });
      engine.start();
      voiceTimeout.current = setTimeout(() => {
        if (recognition.current !== engine) return;
        stopListening();
        show({ phase: 'retry', message: 'Listening timed out. Try a short command; nothing was saved.' });
      }, 15000);
    } catch { recognition.current = null; show({ phase: 'retry', message: speechError('service-not-allowed') }); }
  }
  function sample(index: number) {
    stopListening();
    const raw = SAMPLES[language][index];
    process(raw, 'sample', null);
  }
  function openReceipt(customerId: string) {
    stopListening();
    show({ phase: 'receipt', customerId, message: c.receipt });
  }
  const customers = ledger.customers.filter(person => `${person.name} ${person.telugu}`.toLowerCase().includes(search.toLowerCase()));
  const phaseLabel = flow.phase === 'listening' ? c.listening : flow.phase === 'processing' ? c.processing : c.mic;

  return <div className="site-frame">
    <aside className="sidebar">
      <a className="brand" href="#main" aria-label="Bolo Katha home"><span className="brand-mark"><Icon name="book" size={29} /></span><span>Bolo Katha<small>బోలో కథ</small></span></a>
      <div className="sidebar-content">
        <span className="eyebrow">MADE FOR YOUR EVERYDAY</span>
        <h2>Your shop.<br />Your people.<br /><em>Your word.</em></h2>
        <p>A familiar khata.<br />A simpler way to keep it.</p>
        <div className="notebook" aria-hidden="true"><div className="notebook-binding" /><span>మాటే లెక్క.</span><i /><i /><i /><b>₹</b><span className="notebook-sticker">చెప్పండి ✓</span></div>
        <div className="side-proof"><Icon name="shield" size={19} /><span>Your ledger stays<br /><strong>in your browser.</strong></span></div>
      </div>
      <div className="sidebar-footer"><span className="status-dot" /> TELUGU-FIRST PROTOTYPE<small>Built for Bharat. Built for the counter.</small></div>
    </aside>

    <div className="workspace">
      <header className="topbar">
        <div className="shop-identity"><span className="shop-avatar"><Icon name="book" size={20} /></span><div><strong>{te ? 'మన కిరాణా దుకాణం' : 'Our neighbourhood store'}</strong><small><span className="status-dot" /> {te ? 'నమూనా దుకాణం · ఈ బ్రౌజర్‌లో సేవ్' : 'Sample shop · Saved on this device'}</small></div></div>
        <div className="header-actions"><button className="language-toggle" onClick={() => {
          stopListening(); dispatch({ type: 'reset' }); setLanguage(te ? 'en-IN' : 'te-IN');
        }} aria-label="Switch language">{te ? 'తెలుగు' : 'English'} <span>⌄</span></button>
          <button className="icon-button" aria-label={c.settings} onClick={() => { stopListening(); dispatch({ type: 'reset' }); setUpiEdit(upi); setModal('settings'); }}><Icon name="settings" /></button></div>
      </header>

      <main id="main">
        <section className="welcome">
          <div><p className="eyebrow">{c.greeting} <span className="sun-symbol">✳</span></p><h1>{c.headline}</h1><p className="intro">{c.description}</p></div>
          <span className="prototype-tag"><span /> HACKATHON PROTOTYPE</span>
        </section>

        {warning && <div className="notice error" role="alert">{warning}</div>}
        <section className="metrics" aria-label={c.today}>
          <div className="metric metric-credit"><div><span className="metric-label">{c.credit}</span><strong data-testid="daily-credit">{money(totals.credit)}</strong><small>{te ? 'ఈరోజు నమోదు చేసిన సరుకులు' : 'Purchases recorded today'}</small></div><span className="metric-icon"><Icon name="arrow" /></span></div>
          <div className="metric metric-cash"><div><span className="metric-label">{c.cash}</span><strong data-testid="daily-cash">{money(totals.cash)}</strong><small>{te ? 'నమోదు చేసిన చెల్లింపులు' : 'Payments recorded today'}</small></div><span className="metric-icon"><Icon name="down" /></span></div>
          <div className="metric metric-outstanding"><div><span className="metric-label">{c.due}</span><strong>{money(outstanding)}</strong><small>{te ? 'అన్ని ఖాతాల బాకీలు' : 'Across all customer accounts'}</small></div><span className="metric-icon"><Icon name="book" /></span></div>
        </section>

        <section className={`flow-card phase-${flow.phase}`} aria-live="polite" aria-atomic="false" data-testid="flow-card">
          {flow.phase === 'idle' ? <div className="ready-state"><span className="ready-icon"><Icon name="mic" size={23} /></span><div><strong>{te ? 'ఒక మాటతో లెక్క మొదలు.' : 'Every entry starts with a word.'}</strong><p>{te ? 'పేరు, సరుకు మొత్తం, ఇచ్చిన నగదు చెప్పండి.' : 'Say the name, purchase total, and cash received.'}</p></div><span className="ready-badge">{te ? 'సిద్ధం' : 'READY'}</span></div> : <>
            <div className="flow-heading"><span className="eyebrow">{flow.phase === 'review' ? c.review : flow.phase === 'saved' ? c.saved : flow.phase === 'choose' ? (te ? 'పేరు ఎంచుకోండి' : 'LET’S GET THE RIGHT PERSON') : flow.phase === 'receipt' ? c.receipt : flow.phase === 'listening' ? c.listening : flow.phase === 'processing' ? c.processing : 'Bolo Katha'}</span><button className="icon-button small" aria-label="Dismiss and cancel pending entry" onClick={() => { stopListening(); dispatch({ type: 'reset' }); }}><Icon name="close" size={17} /></button></div>
            {flow.draft && flow.phase === 'review' && currentCustomer ? <>
              <div className="review-name"><span className={`avatar ${currentCustomer.color}`}>{currentCustomer.name[0]}</span><div><h2>{customerName(currentCustomer)}</h2><span className={`source-tag ${flow.draft.source}`}>{flow.draft.source === 'sample' ? 'SAMPLE INPUT · NOT LIVE SPEECH' : flow.draft.source === 'voice' ? `LIVE SPEECH · ${flow.draft.confidence === null ? 'CONFIDENCE UNAVAILABLE' : `${Math.round(flow.draft.confidence * 100)}% REPORTED`}` : 'TYPED / EXTERNAL DICTATION'}</span></div></div>
              <div className="review-values"><div><span>{c.purchase}</span><strong>{money(flow.draft.grossPaise)}</strong></div><span className="math-symbol">−</span><div><span>{c.received}</span><strong>{money(flow.draft.cashPaise)}</strong></div><span className="math-symbol">=</span><div><span>{c.change}</span><strong>{money(flow.draft.netPaise)}</strong></div></div>
              <div className="new-balance"><span>{c.total}</span><strong>{money(balance(ledger, currentCustomer.id) + flow.draft.netPaise)}</strong></div>
              <p className="review-note">{flow.deadline ? (te ? `${countdown} సెకన్లలో సేవ్ · ఆపడానికి రద్దు నొక్కండి` : `Saving in ${countdown}s · Cancel to stop`) : flow.message}</p>
              <div className="button-row"><button className="primary" onClick={save}><Icon name="check" size={18} />{c.confirm}</button><button className="secondary" onClick={() => { stopListening(); dispatch({ type: 'reset' }); }}>{c.cancel}</button></div>
            </> : flow.phase === 'choose' ? <><p>{flow.message}</p><div className="choices">{flow.candidates?.map(person => <button className="choice" key={person.id} onClick={() => {
              const input = pendingInput.current;
              if (input) process(input.raw, input.source, input.confidence, person.id);
            }}><span className={`avatar ${person.color}`}>{person.name[0]}</span><strong>{customerName(person)}</strong><span>{money(balance(ledger, person.id))}</span></button>)}</div></>
              : flow.phase === 'receipt' && currentCustomer ? <><h2>{customerName(currentCustomer)}</h2><pre className="receipt-preview">{receipt(ledger, currentCustomer.id, upi)}</pre><div className="button-row"><a className="primary" href={`https://wa.me/?text=${encodeURIComponent(receipt(ledger, currentCustomer.id, upi))}`} target="_blank" rel="noreferrer"><Icon name="share" size={17} /> Review in WhatsApp</a><button className="secondary" onClick={async () => { try { await navigator.clipboard.writeText(receipt(ledger, currentCustomer.id, upi)); setWarning('Receipt copied. Nothing was sent and no payment was recorded.'); } catch { setWarning('Copy unavailable. Select and copy the receipt text above.'); } }}>Copy</button></div><p className="review-note">Choose a recipient and tap Send in WhatsApp. No automatic delivery or payment verification.</p></>
                : <div className="result-message">{flow.phase === 'saved' && <span className="success-check"><Icon name="check" size={26} /></span>}<p>{flow.message || phaseLabel}</p>{flow.phase === 'listening' && <div className="waveform" aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.075}s` }} />)}</div>}{flow.phase === 'saved' && undoRemaining > 0 && <button className="text-button" onClick={undoLast}><Icon name="undo" size={16} />{c.undo} · {undoRemaining}s</button>}{currentCustomer && (flow.phase === 'saved' || flow.phase === 'balance') && <button className="text-button" onClick={() => openReceipt(currentCustomer.id)}><Icon name="share" size={16} /> WhatsApp receipt</button>}</div>}
          </>}
        </section>

        <section className="customer-section" aria-labelledby="customers-heading">
          <div className="section-heading"><div><h2 id="customers-heading">{c.customers} <span>06</span></h2><p>{c.people} · {te ? 'నిజమైన కస్టమర్ వివరాలు లేవు' : 'No real customer details'}</p></div><button className="text-button activity-button" onClick={() => { stopListening(); dispatch({ type: 'reset' }); setModal('history'); }}><Icon name="history" size={17} />{c.history}</button></div>
          <label className="search-field"><Icon name="search" size={19} /><input aria-label={c.search} placeholder={c.search} value={search} onChange={event => setSearch(event.target.value)} /><span>⌕</span></label>
          <div className="customer-grid">{customers.map(person => {
            const value = balance(ledger, person.id);
            const recent = ledger.transactions.filter(t => t.customerId === person.id).at(-1);
            return <article key={person.id} className={`customer-card ${highlight === person.id ? 'highlighted' : ''}`} data-testid={`customer-${person.id}`}>
              <div className="customer-top"><span className={`avatar ${person.color}`}>{person.name.split(' ').map(n => n[0]).slice(0, 2).join('')}</span><div className="customer-name"><h3>{customerName(person)}</h3><p>{te ? person.name : person.telugu}</p></div><button className="icon-button small" aria-label={`Receipt for ${person.name}`} onClick={() => openReceipt(person.id)}><Icon name="share" size={17} /></button></div>
              <div className="customer-balance"><span>{value < 0 ? c.advance : c.remaining}</span><strong className={value < 0 ? 'advance-amount' : ''} data-testid={`balance-${person.id}`}>{money(Math.abs(value))}</strong></div>
              <div className="customer-last"><span className={`tiny-dot ${recent ? 'has-entry' : ''}`} />{recent ? `${recent.kind === 'reversal' ? (te ? 'వెనక్కి తీసుకున్నారు' : 'Entry reversed') : recent.cashPaise && !recent.grossPaise ? (te ? 'నగదు అందింది' : 'Payment received') : (te ? 'లెక్క నమోదైంది' : 'Entry recorded')} · ${new Date(recent.timestamp).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : (te ? 'ప్రారంభ నమూనా బాకీ' : 'Sample opening balance')}</div>
            </article>;
          })}</div>
          {!customers.length && <p className="empty-state">{te ? 'ఈ పేరుతో ఖాతా లేదు.' : 'No matching customers.'}</p>}
        </section>

        <section className="try-section"><div className="section-heading"><div><span className="eyebrow">{c.samples}</span><h2>{c.try} <span className="hand-arrow">↴</span></h2></div></div><div className="sample-grid">{[c.sampleMixed, c.samplePayment, c.sampleNames, c.sampleBalance].map((label, i) => <button key={i} onClick={() => sample(i)} className="sample-button"><span className="sample-number">0{i + 1}</span><span>{label}</span><span>↗</span></button>)}</div></section>

        <section className="transcript-panel"><div className="transcript-label"><label htmlFor="transcript">{c.input}</label><span>{inputSource === 'sample' ? 'SAMPLE INPUT' : inputSource === 'voice' ? 'LIVE SPEECH' : 'TEXT / DICTATION'}</span></div><form onSubmit={event => { event.preventDefault(); stopListening(); process(transcript, 'typed', null); }}><textarea id="transcript" rows={2} value={transcript} onChange={event => { setTranscript(event.target.value); setInputSource('typed'); dispatch({ type: 'reset' }); }} placeholder={c.inputHint} /><button className="submit-command" type="submit" aria-label="Review command"><Icon name="arrow" size={22} /></button></form><p>Wispr Flow / keyboard dictation → transcript → same ledger checks. No Wispr API integration.</p></section>

        <footer className="main-footer"><span><Icon name="shield" size={14} />{c.local}</span><span>NO API KEY · SAMPLE DATA</span></footer>
      </main>

      <div className="voice-dock"><div className="dock-content"><button className={`silent-toggle ${silent ? 'is-silent' : ''}`} aria-pressed={silent} onClick={() => { setSilent(!silent); window.speechSynthesis?.cancel(); }}><Icon name={silent ? 'mute' : 'sound'} size={20} /><span>{silent ? c.privacy : c.voice}</span></button><div className="mic-group"><button className={`mic-button ${flow.phase === 'listening' ? 'is-listening' : ''}`} onClick={startListening} aria-label={phaseLabel} aria-pressed={flow.phase === 'listening'} disabled={flow.phase === 'processing'}><Icon name="mic" size={34} /></button><strong>{phaseLabel}</strong><small>{te ? 'తెలుగు + English · చిన్న వాక్యాలతో చెప్పండి' : 'Telugu + English · Keep commands short'}</small></div><div className="dock-status"><span className={`tiny-dot ${supported ? 'has-entry' : ''}`} /><span>{supported ? 'BROWSER SPEECH' : 'TEXT MODE'}<small>{silent ? 'Readback muted' : hasVoice ? 'Readback available' : te ? 'Telugu voice unavailable' : 'English voice unavailable'}</small></span></div></div></div>
    </div>

    {modal && <dialog onCancel={() => setModal(null)} onClick={event => { if (event.target === event.currentTarget) setModal(null); }}><div className="modal-header"><h2>{modal === 'settings' ? c.settings : modal === 'history' ? c.history : 'Before you speak'}</h2><button className="icon-button" aria-label="Close dialog" onClick={() => setModal(null)}><Icon name="close" /></button></div>
      {modal === 'privacy' ? <div className="modal-body"><p>Your browser may send microphone audio to its speech provider. Bolo Katha does not upload or store audio itself.</p><p>Telugu recognition, accuracy and voice readback depend on your browser and device. Check every amount before saving.</p><p>Ledger entries stay in local storage on this device. Use sample data for this prototype.</p><button className="primary" onClick={() => { setMicConsent(true); setModal(null); setWarning('Microphone enabled for this session. Tap the mic again to start.'); }}>Allow browser speech for this session</button><button className="secondary full-width" onClick={() => setModal(null)}>Use text instead</button></div>
        : modal === 'settings' ? <div className="modal-body"><label className="field-label" htmlFor="upi">Merchant UPI ID (optional)</label><input className="settings-input" id="upi" value={upiEdit} placeholder="your-shop@upi" onChange={event => setUpiEdit(event.target.value)} /><p>Used only to prepare a payment link. No money moves through Bolo Katha. UPI ID stays in memory for this session.</p><button className="primary" onClick={() => {
          const value = upiEdit.trim();
          if (value && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(value)) { setWarning('Enter a valid UPI ID, such as shop@bank.'); return; }
          setUpi(value); setModal(null);
        }}>Save receipt settings</button><hr /><h3>Keep a recovery copy</h3><p>Clearing browser data removes this ledger. Export before changing devices. No cloud backup or automatic sync.</p><button className="secondary" onClick={() => download('bolo-katha-ledger.json', JSON.stringify(ledger, null, 2))}>Export ledger JSON</button><p className="fine-print">All six accounts are synthetic. No customer phone numbers are seeded. Select the intended recipient yourself in WhatsApp.</p></div>
          : <div className="modal-body history-list">{!ledger.transactions.length ? <p>No entries yet. Try a sample command, review it, then confirm.</p> : [...ledger.transactions].reverse().map(t => <article key={t.id}><div><strong>{ledger.customers.find(person => person.id === t.customerId)?.name}</strong><span className={`source-tag ${t.source}`}>{t.kind.toUpperCase()} · {t.source.toUpperCase()}</span></div><strong>{money(t.netPaise)}</strong><p>{t.transcript}</p><small>{new Date(t.timestamp).toLocaleString('en-IN')} · {t.id.slice(0, 8)}</small></article>)}</div>}
    </dialog>}
  </div>;
}
