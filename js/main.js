import { createOrb } from './orb.js';
import { Assistant } from './bot.js';

const orb = createOrb(document.getElementById('orb'));
const mobile = () => innerWidth < 1000;

/* orb choreography by section */
const plan = [
  ['top', { x: 1.75, y: 0.05, s: 1.0, o: 1 }, { x: 0, y: 1.55, s: 0.62, o: 1 }],
  ['features', { x: 2.6, y: 1.2, s: 0.55, o: 0.55 }, { x: 0.9, y: 1.9, s: 0.4, o: 0.35 }],
  ['flow', { x: 2.75, y: 1.35, s: 0.45, o: 0.5 }, { x: -0.8, y: 2.0, s: 0.4, o: 0.3 }],
  ['demo', { x: 0, y: 0, s: 1.35, o: 0.55 }, { x: 0, y: 0.4, s: 0.8, o: 0.4 }],
  ['pricing', { x: 2.4, y: -1.6, s: 0.6, o: 0.45 }, { x: 0, y: -2.6, s: 0.35, o: 0.1 }],
];
const finalSec = document.querySelector('.final');
function onScroll() {
  const mid = scrollY + innerHeight * 0.5;
  let pick = plan[0];
  for (const p of plan) { const el = document.getElementById(p[0]); if (el.offsetTop - innerHeight * 0.25 <= mid) pick = p; }
  let t = mobile() ? pick[2] : pick[1];
  if (finalSec.offsetTop - innerHeight * 0.4 <= mid) t = mobile() ? { x: 0, y: 0.2, s: 0.9, o: 0.9 } : { x: 0, y: 0.1, s: 1.15, o: 0.85 };
  orb.setTarget(t);
  const cl = document.querySelector('.cursor-light'); cl.style.opacity = 1;
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll);
onScroll(); orb.snap();

/* cursor light + card glow/tilt */
const cl = document.querySelector('.cursor-light');
addEventListener('pointermove', e => { cl.style.left = e.clientX + 'px'; cl.style.top = e.clientY + 'px'; });
document.querySelectorAll('.tilt').forEach(c => {
  c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
    c.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 8}deg) translateY(-4px)`;
  });
  c.addEventListener('pointerleave', () => { c.style.transform = ''; });
});

/* reveal + counters + flow lighting */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  e.target.querySelectorAll('[data-count]').forEach(countUp);
  if (e.target.classList.contains('card')) e.target.classList.add('in');
}), { threshold: 0.2 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));
function countUp(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  const end = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
  const step = now => { const p = Math.min((now - t0) / 1600, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf; if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const nodes = [...document.querySelectorAll('.node')]; let ni = 0;
setInterval(() => { nodes.forEach((n, i) => n.classList.toggle('lit', i === ni)); ni = (ni + 1) % nodes.length; }, 720);

const hellos = ['Hello', 'Salaam', 'Hola', 'Bonjour', 'مرحبا', 'こんにちは', 'Ciao', 'नमस्ते', 'Merhaba', 'Olá'];
let hi = 0; const hEl = document.getElementById('hello');
setInterval(() => { hEl.style.opacity = 0; hEl.style.transform = 'translateY(10px)'; setTimeout(() => { hi = (hi + 1) % hellos.length; hEl.textContent = hellos[hi]; hEl.style.opacity = 1; hEl.style.transform = 'none'; }, 400); }, 1800);

/* ---------- chat ---------- */
const bot = new Assistant();
const body = document.getElementById('chatBody'), quick = document.getElementById('quick');
const form = document.getElementById('chatForm'), input = document.getElementById('chatText');
const chat = document.getElementById('chat'), status = document.getElementById('status');
document.getElementById('nluToggle').addEventListener('change', e => chat.classList.toggle('show-dbg', e.target.checked));
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let busy = false;

function add(cls, html) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; body.appendChild(d); body.scrollTop = body.scrollHeight; return d; }
function setQuick(list = []) {
  quick.innerHTML = '';
  list.forEach(q => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.onclick = () => send(q); quick.appendChild(b); });
}
function debug(nlu) {
  const top = nlu.ranked.slice(0, 3).map(r => `${r.name} <span class="${r.confidence < .5 ? 'lo' : ''}">${r.confidence.toFixed(2)}</span>`).join(' · ');
  const ents = Object.entries(nlu.entities).map(([k, v]) => `${k}=${esc(String(v))}`).join(', ') || 'none';
  add('dbg', `intent: <b>${nlu.intent}</b> (${nlu.confidence.toFixed(2)})<br>ranking: ${top}<br>entities: ${ents}`);
}
async function botSay(messages, q) {
  orb.setEnergy(1); status.textContent = 'Typing…';
  for (const m of messages) {
    const ty = add('typing', '<i></i><i></i><i></i>');
    await sleep(Math.min(420 + m.text.length * 9, 1300));
    ty.remove();
    let html = m.text;
    if (m.rich) html += '<div class="rich">' + m.rich.map(([a, b]) => `<div class="row"><span>${a}</span><b>${esc(String(b))}</b></div>`).join('') + '</div>';
    add('m bot', html);
  }
  setQuick(q); orb.setEnergy(0); status.textContent = 'Online · replies instantly';
}
async function send(text) {
  text = text.trim(); if (!text || busy) return;
  busy = true; setQuick([]); input.value = '';
  add('m user', esc(text));
  const res = bot.respond(text);
  debug(res.nlu);
  await botSay(res.messages, res.quick);
  busy = false; input.focus({ preventScroll: true });
}
form.addEventListener('submit', e => { e.preventDefault(); send(input.value); });

let started = false;
new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting && !started) { started = true;
    botSay([{ text: 'Hi! I\'m <b>Vela</b>. 👋 For this demo I\'m the assistant of a mobile network.' }, { text: 'Ask me anything, or tap a suggestion.' }], ['Check my balance', 'Buy 10GB bundle', 'Do you speak Urdu?', 'Book a demo']); }
}), { threshold: 0.4 }).observe(chat);
