/* Odd Thinkers WhatsApp helper. Set answers from chat.json; nothing leaves the page until the visitor opens WhatsApp. */
window.OddChat = (() => {
  const root = new URL('../../', document.currentScript.src), v = new URL(document.currentScript.src).search, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  let data, box, log, form, field, from, step = null, brief = {}, turn = 0, asked = new Set();
  const wa = text => `https://wa.me/${data.phone}?text=${encodeURIComponent(text)}`;
  const ready = fetch(new URL('assets/chat.json' + v, root)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { data = d; d.topics.forEach(t => { t.re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${t.words})(?![\\p{L}\\p{N}])`, 'giu'); }); build(); });

  function build() {
    box = el('section', 'chat'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'WhatsApp helper');
    const bar = el('div', 'chat-h'), face = document.querySelector('.chat-b .logo').cloneNode(true), name = el('p'), x = el('button', 'chat-x', 'Close');
    name.append(el('strong', '', 'Odd Thinkers'), el('span', '', 'Automatic answers. Satyam replies on WhatsApp.')); x.type = 'button'; x.onclick = close; bar.append(face, name, x);
    log = el('div', 'chat-l'); log.setAttribute('role', 'log'); log.tabIndex = 0; log.setAttribute('aria-label', 'Conversation'); log.dataset.lenisPrevent = '';
    form = el('form', 'chat-f'); field = el('input'); field.name = 'chat'; field.maxLength = 400; field.autocomplete = 'off'; field.enterKeyHint = 'send';
    const send = el('button', '', 'Send'); form.append(field, send); hint('Type a question');
    form.onsubmit = e => { e.preventDefault(); const t = field.value.trim(); if (!t) return field.focus(); field.value = ''; take(t); };
    box.append(bar, log, form); document.querySelector('.chat-b').after(box);
    addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden && !document.querySelector('dialog[open]')) close(); });
    document.querySelector('.burger').addEventListener('click', () => close(false));
    bot(data.hello); choices(menu());
  }
  const hint = t => { field.placeholder = t; field.setAttribute('aria-label', t); };
  const end = () => { log.scrollTop = log.scrollHeight; };
  const me = t => { log.querySelectorAll('.chat-o').forEach(n => n.remove()); log.append(el('p', 'me', t)); end(); };
  const bot = (t, links = []) => {
    const p = el('div', 'it'); p.append(el('p', '', t));
    if (links.length) { const r = el('p', 'chat-k'); links.forEach(([h, l]) => { const a = el('a', '', l); a.href = location.href.startsWith(new URL('.', root).href) && !location.pathname.slice(root.pathname.length).includes('/') && !document.querySelector('.lost') ? h : new URL(h, root).href; a.onclick = () => { if (innerWidth <= 800) close(false); }; r.append(a); }); p.append(r); }
    log.append(p); end();
  };
  const choices = list => { const o = el('div', 'chat-o'); list.forEach(([l, fn, cls, href]) => { const b = el(href ? 'a' : 'button', cls || '', l); if (href) { b.href = href; b.target = '_blank'; b.rel = 'noopener noreferrer'; } else { b.type = 'button'; b.onclick = () => { me(l); then(fn); field.focus({ preventScroll: true }); }; } o.append(b); }); log.append(o); end(); };
  /* a short beat so the answer reads as a reply */
  const then = fn => { const n = ++turn; if (calm) return fn(); const d = el('p', 'it dots'); d.setAttribute('aria-hidden', 'true'); d.append(el('i'), el('i'), el('i')); log.append(d); end(); setTimeout(() => { d.remove(); if (n === turn) fn(); }, 420); };

  const menu = () => { const t = data.topics.filter(t => t.ask && !asked.has(t.id)), a = [...t.filter(t => data.first.includes(t.id)), ...t.filter(t => !data.first.includes(t.id))].slice(0, 4); return [['Start a project', start, 'hot'], ...a.map(t => [t.ask, () => answer(t)])]; };
  const answer = t => { if (t.ask) asked.add(t.id); bot(t.say, t.links); choices(menu()); };
  const start = () => { brief = {}; step = 'what'; hint('Or describe it yourself'); bot('Good. What do you need?'); choices(data.what.map(w => [w, () => { brief.what = w; askNote(); }])); };
  const askNote = () => { step = 'note'; hint('A line or two is plenty'); bot('Tell me about it. The product, the deadline, a rough budget, whatever you have.'); choices([['Skip', askName]]); };
  const askName = () => { step = 'name'; hint('Your name'); bot('And your name?'); choices([['Skip', finish]]); };
  const finish = () => {
    step = null; hint('Type a question');
    const text = `Hi Satyam${brief.name ? `, this is ${brief.name}` : ''}. I need: ${brief.what}.${brief.note ? `\n${brief.note}` : ''}\n(From the Odd Thinkers website)`;
    bot('Here is your message. WhatsApp will open with it typed. Nothing is sent until you press send there.'); log.append(el('p', 'chat-m', text));
    choices([['Open WhatsApp', null, 'hot', wa(text)], ['Start again', start], ['Ask something else', () => { bot('Go on.'); choices(menu()); }]]);
  };
  const match = t => { let best = null, top = 0; for (const x of data.topics) { const n = [...t.matchAll(x.re)].reduce((s, m) => s + m[0].length, 0) * (x.id === 'make' ? .15 : /^(hi|thanks)$/.test(x.id) ? .05 : 1); if (n > top) { top = n; best = x; } } return best; };
  const take = t => {
    me(t);
    if (step === 'what') { brief.what = t; return then(askNote); }
    if (step === 'note') { brief.note = t; return then(askName); }
    if (step === 'name') { brief.name = t; return then(finish); }
    const m = match(t.toLowerCase()); then(() => { if (m) return answer(m); bot(data.unknown); choices([['Ask on WhatsApp', null, 'hot', wa(`Hi Satyam, a question from your website: ${t}`)], ...menu()]); });
  };
  function open(a) { from = a; box.hidden = false; void box.offsetWidth; box.classList.add('on'); document.documentElement.classList.add('chatting'); if (innerWidth > 800) field.focus({ preventScroll: true }); else box.querySelector('.chat-x').focus({ preventScroll: true }); end(); }
  function close(back = true) { if (!box || box.hidden) return; box.classList.remove('on'); box.hidden = true; document.documentElement.classList.remove('chatting'); if (back !== false && from?.isConnected) from.focus({ preventScroll: true }); }
  return { ready, open, close };
})();
