// A tiny Rasa-style assistant that runs in the browser: intent classification,
// entity extraction, slot-filling forms and a simple dialogue policy.

const INTENTS = {
  greet: ['hi', 'hello', 'hey', 'hey there', 'good morning', 'good evening', 'salaam', 'assalam o alaikum', 'aoa', 'yo'],
  goodbye: ['bye', 'goodbye', 'see you', 'talk later', 'thats all', 'nothing else', 'allah hafiz'],
  thanks: ['thanks', 'thank you', 'thx', 'great thanks', 'awesome thank you', 'shukriya', 'perfect'],
  what_is: ['what is vela', 'what can you do', 'what do you do', 'who are you', 'tell me about vela', 'how does this work', 'help', 'features'],
  bot_challenge: ['are you a bot', 'are you human', 'is this a real person', 'am i talking to a robot', 'are you ai'],
  pricing: ['how much does it cost', 'pricing', 'price', 'plans', 'what are your prices', 'cost', 'is it expensive', 'subscription', 'how much'],
  channels: ['which channels', 'does it work on whatsapp', 'whatsapp', 'can i use it on my website', 'instagram', 'messenger', 'channels', 'sms', 'voice'],
  languages: ['which languages', 'do you speak urdu', 'languages', 'can it speak arabic', 'multilingual', 'roman urdu', 'other languages'],
  integrations: ['integrations', 'can it connect to my crm', 'does it integrate', 'salesforce', 'hubspot', 'api', 'connect to my system', 'zendesk'],
  human_handoff: ['talk to a human', 'real person', 'agent please', 'customer service', 'speak to someone', 'human', 'representative', 'this is not helping', 'live agent'],
  book_demo: ['book a demo', 'schedule a demo', 'i want a demo', 'can we have a call', 'book a meeting', 'demo', 'contact sales', 'get started'],
  check_balance: ['check my balance', 'balance', 'how much balance do i have', 'remaining data', 'mera balance', 'my bill', 'bill', 'help with my bill', 'how much do i owe', 'account balance'],
  buy_bundle: ['buy a bundle', 'i want data', 'buy internet package', 'data bundle', 'buy 10gb', 'get more data', 'internet package', 'subscribe to a package', 'bundle'],
  affirm: ['yes', 'yeah', 'yep', 'sure', 'ok', 'okay', 'confirm', 'go ahead', 'do it', 'correct', 'haan', 'ji'],
  deny: ['no', 'nope', 'cancel', 'not now', 'stop', 'never mind', 'nahi'],
};

const STOP = new Set(['a', 'an', 'the', 'to', 'i', 'me', 'my', 'is', 'are', 'it', 'do', 'does', 'can', 'you', 'your', 'for', 'of', 'on', 'please', 'pls', 'want', 'would', 'like', 'some', 'this', 'that', 'be', 'with', 'in', 'what', 'how', 'mera']);
const norm = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9@.\s]/g, ' ').replace(/\s+/g, ' ').trim();
const stem = w => w.replace(/(ing|ed|es|s)$/, '');
const toks = s => norm(s).split(' ').filter(Boolean);

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function wordMatch(u, e) {
  if (u === e || stem(u) === stem(e)) return 1;
  if (u.length > 4 && e.length > 4 && lev(u, e) <= 1) return 0.85;
  if (u.length > 3 && e.startsWith(u)) return 0.6;
  return 0;
}
function similarity(userT, exT) {
  const U = userT.filter(w => !STOP.has(w)), E = exT.filter(w => !STOP.has(w));
  const u = U.length ? U : userT, e = E.length ? E : exT;
  let hit = 0;
  for (const w of e) { let best = 0; for (const x of u) best = Math.max(best, wordMatch(x, w)); hit += best; }
  const cover = hit / e.length;
  let back = 0;
  for (const w of u) { let best = 0; for (const x of e) best = Math.max(best, wordMatch(w, x)); back += best; }
  const prec = back / u.length;
  return cover * 0.7 + prec * 0.3;
}

export function classify(text) {
  const t = toks(text);
  const scores = Object.entries(INTENTS).map(([name, exs]) => [name, Math.max(...exs.map(e => similarity(t, toks(e))))]);
  // softmax over scaled scores -> confidence
  const ex = scores.map(([n, s]) => [n, Math.exp(s * 9)]);
  const sum = ex.reduce((a, [, v]) => a + v, 0);
  const ranked = ex.map(([n, v], i) => ({ name: n, confidence: v / sum, raw: scores[i][1] })).sort((a, b) => b.confidence - a.confidence);
  const top = ranked[0];
  if (top.raw < 0.42) return { intent: 'nlu_fallback', confidence: top.confidence, ranked };
  return { intent: top.name, confidence: top.confidence, ranked };
}

export function extract(text) {
  const ents = {};
  const em = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (em) ents.email = em[0];
  const gb = text.toLowerCase().match(/(\d+)\s?(gb|gig)/); if (gb) ents.size = gb[1] + 'GB';
  const tm = text.toLowerCase().match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b(?:\s*(?:at)?\s*(\d{1,2}(?::\d{2})?\s?(?:am|pm)?))?|\b(\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/);
  if (tm) ents.time = tm[0].trim();
  const nm = text.match(/(?:i am|i'm|im|my name is|this is|name is)\s+([A-Za-z][a-z]+)/i); if (nm) ents.name = nm[1][0].toUpperCase() + nm[1].slice(1);
  const ph = text.match(/\b0?3\d{2}[-\s]?\d{7}\b/); if (ph) ents.phone = ph[0];
  return ents;
}

const BUNDLES = { '5GB': 'Rs 499 · 7 days', '10GB': 'Rs 799 · 30 days', '25GB': 'Rs 1,499 · 30 days' };

export class Assistant {
  constructor() { this.form = null; this.slots = {}; this.misses = 0; }

  // returns { messages:[{text, rich}], quick:[...], nlu }
  respond(text) {
    const nlu = classify(text); const ents = extract(text);
    nlu.entities = ents;
    let out;
    if (this.form) out = this.continueForm(nlu, ents, text);
    if (!out) out = this.handle(nlu, ents);
    out.nlu = nlu;
    return out;
  }

  handle({ intent }, ents) {
    if (intent !== 'nlu_fallback') this.misses = 0;
    switch (intent) {
      case 'greet': return { messages: [{ text: 'Hi there! 👋 I\'m <b>Vela</b>, a demo AI assistant. I can show you how I\'d help your customers.' }, { text: 'Try asking me something, or pick an option below.' }], quick: ['What can you do?', 'Check my balance', 'Buy 10GB bundle', 'Pricing'] };
      case 'goodbye': return { messages: [{ text: 'Thanks for chatting! Come back anytime. ✨' }], quick: ['Book a demo'] };
      case 'thanks': return { messages: [{ text: 'Happy to help! Anything else I can do for you?' }], quick: ['Book a demo', 'Talk to a human'] };
      case 'what_is': return { messages: [{ text: 'I understand what customers mean, pull out the important details, take real actions in your systems and hand off to a human when needed.' }, { text: 'Here, I\'m playing the role of a mobile network assistant. Try one of these:' }], quick: ['Check my balance', 'Buy a data bundle', 'Do you speak Urdu?', 'Talk to a human'] };
      case 'bot_challenge': return { messages: [{ text: 'I\'m an AI assistant, not a person. 🤖 But I can bring a real person in whenever you like.' }], quick: ['Talk to a human'] };
      case 'pricing': return { messages: [{ text: 'VELA has three plans:', rich: [['Starter', '$49 / month'], ['Growth', '$199 / month'], ['Enterprise', 'Custom']] }, { text: 'Growth is the most popular: all channels, including WhatsApp, and 20,000 conversations a month.' }], quick: ['Book a demo', 'Which channels?'] };
      case 'channels': return { messages: [{ text: 'One assistant, every channel: <b>web chat, WhatsApp, Messenger, Instagram, SMS, Teams, Slack</b> and even voice. Conversations follow the customer across them.' }], quick: ['Integrations?', 'Pricing'] };
      case 'languages': return { messages: [{ text: 'I understand 42 languages, including <b>Urdu, Roman Urdu, Arabic</b> and mixed chats like “mera balance check karo”. 🌍' }], quick: ['Mera balance kitna hai?', 'Buy a data bundle'] };
      case 'integrations': return { messages: [{ text: 'I connect to CRMs, billing, payments, calendars and helpdesks through APIs, so I can <b>look up accounts, create tickets and process orders</b>, not just answer FAQs.' }], quick: ['Check my balance', 'Book a demo'] };
      case 'human_handoff': return { messages: [{ text: 'No problem. Connecting you to a human agent now… 🧑‍💼' }, { text: '<b>Sara</b> from support has joined, with this whole conversation in front of her. <i>(Demo: in production this hands off to your team\'s live chat.)</i>' }], quick: ['Book a demo'] };
      case 'book_demo': this.form = 'book_demo'; this.slots = {};
        Object.assign(this.slots, pick(ents, ['name', 'email', 'time']));
        return this.askNext();
      case 'check_balance': return { messages: [{ text: 'Here\'s the demo account for <b>0300-0000000</b>:', rich: [['Balance', 'Rs 312.40'], ['Data left', '3.2 GB'], ['Valid until', '28 Dec']] }, { text: 'Running low on data? I can add a bundle in one tap.' }], quick: ['Buy 10GB bundle', 'Buy 25GB bundle', 'No thanks'] };
      case 'buy_bundle': this.form = 'buy_bundle'; this.slots = {};
        if (ents.size) this.slots.size = ents.size;
        return this.askNext();
      case 'affirm': return { messages: [{ text: 'Great! What would you like to do next?' }], quick: ['Check my balance', 'Buy a data bundle', 'Book a demo'] };
      case 'deny': return { messages: [{ text: 'No worries. I\'m here if you need anything.' }], quick: ['What can you do?', 'Pricing'] };
      default:
        this.misses++;
        if (this.misses >= 2) { this.misses = 0; return { messages: [{ text: 'I\'m still not sure I understood. Would you like me to bring in a human?' }], quick: ['Talk to a human', 'What can you do?'] }; }
        return { messages: [{ text: 'Sorry, I didn\'t quite get that. 🤔 Could you rephrase? Here are some things I can do:' }], quick: ['Check my balance', 'Buy a data bundle', 'Pricing', 'Talk to a human'] };
    }
  }

  continueForm(nlu, ents, raw) {
    if (nlu.intent === 'deny' && nlu.confidence > 0.5) { this.form = null; return { messages: [{ text: 'Okay, cancelled. Anything else?' }], quick: ['What can you do?', 'Pricing'] }; }
    // let strong unrelated intents break out of the form
    if (['human_handoff', 'pricing', 'check_balance', 'goodbye'].includes(nlu.intent) && nlu.confidence > 0.6 && !Object.keys(ents).length) { this.form = null; return null; }
    if (this.form === 'book_demo') {
      const need = this.next();
      Object.assign(this.slots, pick(ents, ['name', 'email', 'time']));
      if (need === 'name' && !this.slots.name) { const w = raw.trim().split(/\s+/); if (w.length <= 3 && /^[a-z\s]+$/i.test(raw.trim())) this.slots.name = cap(w[0]); }
      if (need === 'email' && !this.slots.email) return { messages: [{ text: 'That doesn\'t look like an email address. Could you check it? (e.g. <b>you@company.com</b>)' }] };
      if (need === 'time' && !this.slots.time) this.slots.time = raw.trim().slice(0, 40);
      return this.askNext();
    }
    if (this.form === 'buy_bundle') {
      if (!this.slots.size) {
        if (ents.size && BUNDLES[ents.size]) this.slots.size = ents.size;
        else if (ents.size) return { messages: [{ text: `We don't have a ${ents.size} bundle, but here are the options:` }], quick: Object.keys(BUNDLES) };
        else return { messages: [{ text: 'Which bundle would you like?' }], quick: Object.keys(BUNDLES) };
        return this.askNext();
      }
      if (nlu.intent === 'affirm') { const s = this.slots.size; this.form = null;
        return { messages: [{ text: `Done! ✅ <b>${s}</b> has been added to 0300-0000000.`, rich: [['Bundle', s], ['Price', BUNDLES[s]], ['Reference', 'VL-' + Math.floor(100000 + Math.random() * 899999)]] }, { text: '<i>(Demo only. Nothing was charged.)</i> Anything else?' }], quick: ['Check my balance', 'Thanks!'] }; }
      return { messages: [{ text: 'Shall I confirm the purchase?' }], quick: ['Yes, confirm', 'Cancel'] };
    }
    return null;
  }

  next() {
    if (this.form === 'book_demo') return ['name', 'email', 'time'].find(k => !this.slots[k]);
    if (this.form === 'buy_bundle') return this.slots.size ? 'confirm' : 'size';
  }

  askNext() {
    const n = this.next();
    if (this.form === 'book_demo') {
      if (n === 'name') return { messages: [{ text: 'Lovely, let\'s book your demo. 🗓️ What\'s your name?' }] };
      if (n === 'email') return { messages: [{ text: `Nice to meet you, <b>${this.slots.name}</b>! What email should I send the invite to?` }] };
      if (n === 'time') return { messages: [{ text: 'And when suits you best?' }], quick: ['Tomorrow 11am', 'Friday 3pm', 'Monday 10am'] };
      const s = this.slots; this.form = null;
      return { messages: [{ text: 'All set! ✨ Here\'s your booking:', rich: [['Name', s.name], ['Email', s.email], ['When', s.time]] }, { text: '<i>(Demo: no email is sent.)</i> Anything else?' }], quick: ['Pricing', 'Thanks!'] };
    }
    if (this.form === 'buy_bundle') {
      if (n === 'size') return { messages: [{ text: 'Sure! Which data bundle would you like?', rich: Object.entries(BUNDLES) }], quick: Object.keys(BUNDLES) };
      return { messages: [{ text: `The <b>${this.slots.size}</b> bundle is ${BUNDLES[this.slots.size]}. Shall I add it to 0300-0000000?` }], quick: ['Yes, confirm', 'Cancel'] };
    }
  }
}
function pick(o, keys) { const r = {}; keys.forEach(k => { if (o[k]) r[k] = o[k]; }); return r; }
function cap(w) { return w[0].toUpperCase() + w.slice(1).toLowerCase(); }
