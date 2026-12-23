// Работна маса: схема + управление на времето + анализатор + дневник + редактор.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ds.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ds.' + k, JSON.stringify(v)); } catch { /* режим без запис */ } } };
const V = v => `<b class="val v${v}">${'01XZ'[v]}</b>`;

// Обяснение защо изходът на елемент се е сменил
function why(p, i, v, pin, val) {
  const T = TYPES[p.t]; if (!T || !i) return '';
  if (p.stuck !== undefined) return p.hidden ? '' : `повреда: изходът е заседнал на ${p.stuck}`;
  if (T.gate) {
    const a = i.a, k = p.t.replace(/^N(?=AND|OR)|^X(?=N)/, ''), nm = j => plain(refName(p.in['a' + j]));
    if (p.t === 'NOT') return `${nm(0)}=${'01XZ'[a[0]]}, инверторът го обръща`; if (p.t === 'BUF') return `повтаря ${nm(0)}`;
    if (/XOR|XNOR/.test(p.t)) { const c = a.filter(x => x === 1).length; return `${c} ${c === 1 ? 'вход е' : 'входа са'} 1: ${c % 2 ? 'нечетен' : 'четен'} брой`; }
    const key = /AND/.test(p.t) ? 0 : 1, j = a.indexOf(key); return j >= 0 ? `${nm(j)}=${key} стига, за да определи изхода` : `всички входове са ${1 - key}`;
  }
  if (p.s && i.S_ === 0) return '~S=0: установяване без такт'; if (p.r && i.R_ === 0) return '~R=0: нулиране без такт';
  const f = p.fall ? 'спадащ' : 'нарастващ', q = pin[0] === 'Q';
  if (p.t === 'JKFF' && q) return `${f} фронт на C при J=${i.J}, K=${i.K}: ${['запазване', 'запис на 0', 'запис на 1', 'преобръщане'][i.J * 2 + i.K] || 'неизвестно'}`;
  if (p.t === 'DFF' && q) return `${f} фронт на C: записва D=${'01XZ'[i.D]}`; if (p.t === 'TFF' && q) return `${f} фронт на C: преобръщане`;
  if (p.t === 'SRFF' && q) return `${f} фронт на C при S=${i.S}, R=${i.R}`; if (p.t === 'SRL' && q) return p.e === 0 ? `S=${i.S}, R=${i.R}` : `E=${i.E}, S=${i.S}, R=${i.R}`; if (p.t === 'DL' && q) return `E=1: изходът следва D=${'01XZ'[i.D]}`;
  if (p.t === 'CNT' && q) { if (i.MR === (p.kind === 161 ? 0 : 1) && p.kind !== 163) return 'асинхронно нулиране'; if (p.kind === 193 && i.L === 0) return 'асинхронно зареждане'; if (p.kind === 163 && i.SR === 0) return 'фронт на C: синхронно нулиране'; if (i.PE === 0) return 'фронт на C: зарежда D'; return 'активен фронт: брои'; }
  if (p.t === 'CNT') return /^T/.test(pin) ? 'пренос: броячът е в крайно състояние' : '';
  if (p.t === 'SHR') return 'фронт на C: преместване с един разред'; if (p.t === 'KEY') return i.EN === 1 ? 'затворен ключ: пропуска входа' : 'отворен ключ: висок импеданс'; if (p.t === 'TRI') return i.EN === (p.en0 ? 0 : 1) ? 'отворен: пропуска входа' : 'затворен: висок импеданс';
  if (p.t === 'NPN' || p.t === 'PNP') return (i.G === 1) === (p.t === 'NPN') ? `базата е ${i.G}: транзисторът е отпушен` : `базата е ${i.G}: транзисторът е запушен`; if (p.t === 'LED') return v ? 'свети' : 'не свети';
  if (/^[NP]M$/.test(p.t)) return (i.G === 1) === (p.t === 'NM') ? `гейтът е ${i.G}: каналът провежда` : `гейтът е ${i.G}: каналът е запушен`; if (p.t === 'BUS') return v === 3 ? 'никой не дава сигнал' : v === 2 ? 'два изхода си противоречат' : p.pull && Object.keys(i).every(k => i[k] === 3 || k === 'a') ? 'никой не дърпа надолу, резисторът дава 1' : 'повтаря единствения активен източник';
  if (p.t === 'MUX') { const k = num(pick(i, 'A', p.n)); return i.E === 1 && p.en ? 'забранен от ~E' : `адрес ${k}: минава вход X${k}`; }
  if (p.t === 'DEC') { const k = num(pick(i, 'A', p.n)); return `на входа е числото ${k}`; }
  return '';
}
const refName = r => r === undefined ? '?' : r.replace(/\.(Y|0)$/, '').replace(/^F(\d)\.Q$/, 'Q$1').replace(/^F(\d)\.Qn$/, '~Q$1').replace('.Qn', '.~Q');
const toText = doc => [...(doc.bus?.length ? ['= ' + doc.bus.join(' ')] : []), ...(doc.notes || []).map(t => t.pts ? `& ${t.k} ${t.pts.map(q => q.join(',')).join(' ')}` : t.k ? `& ${t.k} ${t.x} ${t.y} ${t.y2} ${t.l}` : `% ${t.x} ${t.y} ${t.w} ${t.h} ${t.l}`), ...(doc.rails || []).map(r => `@${r.net}${r.opt ? ':' + r.opt : ''} ${r.pts.map(q => q.join(',')).join(' ')}`), ...Object.values(doc.parts).map(p => { const T = TYPES[p.t], skip = new Set(['id', 't', 'x', 'y', 'in', 'n', 'cur', 'stuck', 'hidden']); if (!T.gate && p.t !== 'BUS') skip.delete('n');
  return [p.id, p.t, p.x, p.y, ...(T.gate || p.t === 'BUS' ? Array.from({ length: p.n }, (_, k) => p.in['a' + k] || '_') : Object.entries(p.in).filter(e => e[1]).map(([k, v]) => k + '=' + v)), ...Object.keys(p).filter(k => !skip.has(k) && p[k] !== undefined && p[k] !== '').map(k => `-${k}=${Array.isArray(p[k]) ? p[k].join(',') : String(p[k]).replace(/ /g, '_')}`)].join(' '); })].join('\n');
const mkDoc = (text, init) => { const d = parse(text); d.init = init; for (const p of Object.values(d.parts)) for (const k in p.in) if (p.in[k] === '_') delete p.in[k]; return d; };

class Lab {
  constructor(root, { lesson, text, init, edit }) {
    this.root = root; this.lesson = lesson || {}; this.edit = !!edit; this.text = text; this.init = init; this.base = text;
    this.speed = store.get('speed', 60); this.period = store.get('period', 400); this.running = false; this.paused = false; this.queue = []; this.log = []; this.sel = null; this.undoStack = []; this.hist = 0;
    root.innerHTML = `<div class="tools" role="toolbar" aria-label="Управление на симулацията">
      <button data-a="pause" class="b" title="Пауза / продължи (интервал)"></button>
      <button data-a="step" class="b" title="До следващото събитие (точка)">Стъпка</button>
      <span class="grp clkg"><button data-a="pulse" class="b pri" title="Един тактов импулс (C)">⎍ Импулс</button><button data-a="run" class="b" title="Непрекъснат такт (R)"></button></span>
      <label class="sl">Скорост <input type="range" data-i="speed" min="0" max="100"><output></output></label>
      <button data-a="reset" class="b">Начало</button>
      <details class="more"><summary class="b">Още</summary><div>
        <label class="sl">Период на такта <input type="range" data-i="period" min="100" max="2000" step="50"><output></output></label>
        <label>Символи <select data-i="style"><option value="book">като в учебника</option><option value="ansi">ANSI</option><option value="iec">IEC</option></select></label>
        <label class="chk"><input type="checkbox" data-i="ids"> Имена на елементите</label>
        <label class="chk"><input type="checkbox" data-i="unknown"> Неизвестно начално състояние (X)</label>
        <button data-a="fault" class="b">Скрий повреда за търсене</button>
        <button data-a="svg" class="b">Изтегли чертежа (SVG)</button>
        ${edit ? '' : '<button data-a="toedit" class="b">Отвори в редактора</button>'}</div></details>
      <span class="time" aria-live="off"></span></div>
      ${edit ? `<div class="pal" aria-label="Елементи"></div>` : ''}
      <div class="presets"></div>
      <div class="msg" role="status" hidden></div>
      <div class="board"><div class="canvas"></div><div class="zoom"><button data-a="zi" aria-label="Увеличи">+</button><button data-a="zo" aria-label="Намали">−</button><button data-a="zf" class="zt" title="Побери целия чертеж">Побери</button><button data-a="full" title="Цял екран" aria-label="Цял екран" aria-pressed="false">⤢</button></div>
      <div class="key"><span class="v1">1</span><span class="v0">0</span><span class="v2">X неизвестно</span><span class="v3">Z изключен</span></div></div>
      <section class="scope"><header><h3>Логически анализатор</h3><span class="info"></span><span class="sb"><button data-a="si" aria-label="Увеличи времето">+</button><button data-a="so" aria-label="Намали времето">−</button><button data-a="sf">Всичко</button><button data-a="sl">Следвай</button></span></header><div class="sw"><canvas aria-label="Времедиаграма"></canvas></div></section>`;
    this.sch = new Schematic($('.canvas', root), { style: store.get('style', 'book') });
    this.scope = new Scope($('canvas', root), $('.scope .info', root));
    root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a); const p = e.target.closest('[data-p]'); if (p) this.preset(+p.dataset.p); });
    root.addEventListener('input', e => { const k = e.target.dataset.i; if (k) this.opt(k, e.target); });
    $('[data-i=ids]', root).checked = store.get('ids', false); $('.canvas', root).classList.toggle('ids', store.get('ids', false));
    $('[data-i=style]', root).value = this.sch.style; $('[data-i=period]', root).value = this.period; $('[data-i=speed]', root).value = this.s2p(this.speed);
    root.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) this.full(false); });
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('full')) this.full(false); });
    this.pointer(); this.load(text); this.labels();
    this.raf = requestAnimationFrame(this.loop = t => { this.tick(t); if (root.isConnected) this.raf = requestAnimationFrame(this.loop); });
  }
  full(on) { // запълва прозореца; където браузърът позволява, и целия екран (iPhone не позволява)
    const r = this.root, b = $('[data-a=full]', r); r.classList.toggle('full', on); b.textContent = on ? '✕' : '⤢'; b.title = on ? 'Изход от цял екран (Esc)' : 'Цял екран'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', on);
    if (on) r.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement === r) document.exitFullscreen();
    this.sch.fit();
  }
  s2p(s) { return Math.round(Math.log(s / 10) / Math.log(1000) * 100); }
  load(text, keep) { this.doc = mkDoc(text, this.init); this.text = text; this.build(keep); }
  build(keep) {
    const cur = keep && this.eng ? Object.fromEntries(Object.values(this.doc.parts).map(p => [p.id, p.cur])) : {}; void cur;
    this.clk = Object.values(this.doc.parts).find(p => p.clk);
    const v = keep && this.sch.view; this.sch.draw(this.doc, this.lesson.tags || []); if (v && this.edit) { this.sch.view = v; this.sch.box(); }
    this.power();
    $('.clkg', this.root).hidden = !this.clk; $('.presets', this.root).innerHTML = (this.lesson.presets || []).map((p, i) => `<button class="chip" data-p="${i}"><span>${html(p.n)}</span></button>`).join('');
  }
  power() {
    this.queue = []; this.running = false; this.log = []; this.over = 0;
    this.eng = new Engine(this.doc, { unknown: this.unknown });
    this.eng.on.change = c => { this.sch.net(c.net, c.v, true); this.note(c); };
    this.eng.on.note = n => { if (n.kind === 'coin') this.say(`<b>Състезание.</b> ${html(n.part.id)}: ${html(n.why)}. Реалният тригер попада в случайно състояние; тук се падна ${n.v}.`, 'warn'); else this.say(`<b>Нарушено t<sub>s</sub>.</b> ${html(n.pin)} на ${html(n.part.id)} се смени ${ns(n.dt)} преди фронта. Реалният тригер може да запише грешно.`, 'warn'); };
    this.scope.eng = this.eng; this.scope.A = this.scope.B = null; this.scope.follow = true; this.scope.span = this.clk ? Math.max(1500, this.period * 6) : 400; this.rows(); this.sch.sync(this.eng); this.scope.draw(); this.labels(); this.onlog?.(); this.onchange?.();
  }
  rows() {
    const P = Object.values(this.doc.parts), r = [], add = (name, nets, bus) => { nets = nets.filter(n => this.eng.nets[n]); if (nets.length && !r.some(q => q.nets.join() === nets.join())) r.push({ name, nets, bus }); }, pr = this.lesson.probe;
    const N = x => netOf(this.doc, x);
    if (pr) pr.forEach(x => add(pretty(x), [N(x)]));
    else { P.filter(p => p.clk).forEach(p => add(nameOf(p), [N(p.id)])); P.filter(p => p.t === 'IN' && !p.clk).slice(0, 7).forEach(p => add(nameOf(p), [N(p.id)])); P.filter(p => p.t === 'NUM').forEach(p => add(nameOf(p), range(4).map(k => p.id + '.' + k), 1)); if (P.filter(p => TYPES[p.t].gate).length <= 6 && !P.some(p => p.t === 'NUM')) P.filter(p => TYPES[p.t].gate && !P.some(o => o.t === 'OUT' && N(o.id) === p.id + '.Y')).forEach(p => add(p.id, [p.id + '.Y'])); P.filter(p => p.t === 'OUT').slice(0, 10).forEach(p => add(nameOf(p), [N(p.id)])); P.filter(p => p.t === 'HEX').forEach(p => add(p.id === 'H' ? 'Число' : p.id, range(4).map(k => N(p.in[k])), 1)); }
    (this.extra ||= []).forEach(n => add(refName(n), [n])); this.scope.rows = r;
  }
  probe(n) { const on = this.scope.rows.some(r => r.nets.join() === n); if (on) { this.scope.rows = this.scope.rows.filter(r => r.nets.join() !== n); this.extra = this.extra.filter(x => x !== n); } else { this.extra.push(n); this.scope.rows.push({ name: refName(n), nets: [n] }); } this.scope.draw(); }
  say(h, c = '') { const m = $('.msg', this.root); m.hidden = !h; m.className = 'msg ' + c; m.innerHTML = h || ''; }
  note(c) { const j = c.net.lastIndexOf('.'), id = c.net.slice(0, j), pin = c.net.slice(j + 1), p = this.doc.parts[id]; if (c.old === c.v) return; this.log.push({ t: c.t, id, pin, v: c.v, why: TYPES[p.t].src ? 'ти смени входа' : why(p, c.e?.i, c.v, pin) }); if (p.clk) this.log.at(-1).why = 'тактов сигнал'; if (this.log.length > 400) this.log.shift(); this.dirty = true; }
  labels() {
    const q = a => $(`[data-a=${a}]`, this.root); q('pause').textContent = this.paused ? '▶ Пусни' : '❚❚ Пауза'; q('pause').classList.toggle('on', this.paused); q('run').textContent = this.running ? '■ Спри такта' : '▶ Такт'; q('run').classList.toggle('on', this.running);
    const [per, spd] = ['period', 'speed'].map(k => $(`[data-i=${k}]`, this.root)); per.nextElementSibling.textContent = ns(this.period); spd.nextElementSibling.textContent = this.speed >= 9000 ? 'веднага' : this.speed < 40 ? 'бавно' : this.speed < 300 ? 'средно' : 'бързо';
  }
  opt(k, e) {
    if (k === 'speed') { this.speed = 10 * 1000 ** (e.value / 100); store.set('speed', this.speed); } if (k === 'period') { this.period = +e.value; store.set('period', this.period); }
    if (k === 'ids') { store.set('ids', e.checked); $('.canvas', this.root).classList.toggle('ids', e.checked); }
    if (k === 'style') { this.sch.style = e.value; store.set('style', e.value); const v = this.sch.view; this.sch.draw(this.doc, this.lesson.tags || []); this.sch.view = v; this.sch.box(); this.sch.sync(this.eng); this.mark(); } if (k === 'unknown') { this.unknown = e.checked; this.power(); } this.labels();
  }
  act(a) {
    const s = this.sch, c = this.scope;
    ({ pause: () => { this.paused = !this.paused; }, step: () => { this.paused = true; this.pump(true); }, pulse: () => this.pulse(1), run: () => { this.running = !this.running; if (this.running) { this.paused = false; this.queue = []; this.say(''); } },
      reset: () => { for (const p of Object.values(this.doc.parts)) delete p.cur; this.say(''); this.power(); }, zi: () => s.zoom(.8), zo: () => s.zoom(1.25), zf: () => s.fit(), full: () => this.full(!this.root.classList.contains('full')), si: () => c.zoom(.6, 1), so: () => c.zoom(1.6, 1), sf: () => c.fit(), sl: () => { c.follow = true; c.draw(); },
      toedit: () => { store.set('draft', { text: toText(this.doc), init: this.init, name: this.lesson.title }); location.hash = '#/editor'; }, svg: () => this.export(), fault: () => this.hide() }[a] || (() => {}))(); this.labels();
  }
  // опашка от действия: {set} | {wait}
  settleGap() { return this.over; }
  setIn(vals) { this.queue.push({ set: vals }); }
  toggle(id) { const p = this.doc.parts[id]; const pend = [...this.queue].reverse().find(q => q.set && id in q.set), v = pend ? pend.set[id] : p.cur ?? p.v ?? 0; this.setIn({ [id]: p.t === 'NUM' ? (v + 1) % 16 : 1 - v }); this.touched = true; this.say(''); }
  pulse(n) { if (!this.clk) return; const id = this.clk.id, base = this.clk.v || 0; if (this.running) return; this.say(''); for (let k = 0; k < n; k++) this.queue.push({ set: { [id]: 1 - base }, half: 1 }, { set: { [id]: base }, half: 1 }); }
  preset(i) { const p = this.lesson.presets[i]; if (this.running) { this.running = false; this.labels(); } this.paused = false; this.labels(); this.queue = []; for (const s of p.seq || []) this.queue.push({ set: s }); this.pulse(p.clk || 0); for (const s of p.then || []) this.queue.push({ set: s }); this.say(p.say ? html(p.say) : ''); }
  pump(one) { // едно събитие напред
    const e = this.eng; if (e.next() < Infinity) { e.step(); this.after(); return true; }
    const q = this.queue.shift(); if (q) { e.runTo(e.t + (q.half ? Math.max(30, this.period / 2 - (e.t - (this.lastSet || 0))) : 40)); this.lastSet = e.t; e.set(q.set); this.after(); return true; }
    if (one) this.say('Няма чакащи събития. Смени вход или подай импулс.'); return false;
  }
  tick(now) {
    const dt = Math.min(60, now - (this.last || now)) / 1000; this.last = now; if (this.paused) { if (this.dirty) this.after(); return; }
    const e = this.eng, fast = this.speed >= 9000, t0 = e.t; let budget = this.speed * dt, guard = 0;
    if (this.running) { const id = this.clk.id; this.edge ??= e.t + 20; if (this.edge < e.t) this.edge = e.t + 20;
      while (budget > 0 && guard++ < 400) { const nx = Math.min(e.next(), this.edge), quiet = nx > e.t + 45 ? 10 : 1, adv = nx - e.t; if (adv / quiet > budget) { e.t += budget * quiet; budget = 0; } else { budget -= adv / quiet; if (nx === this.edge) { e.runTo(nx); const v = this.doc.parts[id].cur ?? this.clk.v ?? 0; e.set({ [id]: 1 - v }); this.edge += this.period / 2; } else e.step(); } }
    } else { this.edge = undefined;
      if (fast) { while (guard++ < 3000 && this.pump()); if (guard >= 3000) this.osc(); }
      else while (budget > 0 && guard++ < 400) { const nx = e.next(); if (nx < Infinity) { const adv = nx - e.t; if (adv > budget) { e.t += budget; budget = 0; } else { budget -= adv; e.step(); } this.wait = 14; }
        else if (this.queue.length) { if (this.wait > 0) { this.wait -= budget * 1; budget = 0; } else { this.pump(); this.wait = 14; } } else break; }
    }
    if (e.t !== t0 || this.dirty) this.after();
  }
  osc() { this.say('<b>Схемата трепти:</b> сигналът се върти в кръг и не се установява. Паузирах я.', 'warn'); this.paused = true; this.labels(); }
  after() { this.sch.sync(this.eng); this.scope.draw(); $('.time', this.root).textContent = 't = ' + ns(this.eng.t); if (this.dirty) { this.dirty = false; this.onlog?.(); } this.onchange?.(); }
  mark() { $$('.part.sel', this.root).forEach(e => e.classList.remove('sel')); if (this.sel) this.sch.parts[this.sel]?.classList.add('sel'); }
  select(id) { this.sel = id; this.mark(); this.onselect?.(id); }
  setStuck(id, v) { const p = this.doc.parts[id]; if (v === undefined) delete p.stuck; else p.stuck = v; delete p.hidden; this.eng.refault(id); this.sch.sync(this.eng); }
  hide() {
    const g = Object.values(this.doc.parts).filter(p => TYPES[p.t].eval); if (!g.length) return; g.forEach(p => { delete p.stuck; delete p.hidden; });
    const p = g[Math.random() * g.length | 0]; p.stuck = Math.random() < .5 ? 0 : 1; p.hidden = 1; this.hidden = p.id; this.power();
    this.say('<b>Един елемент е повреден:</b> изходите му са заседнали на 0 или на 1. Сменяй входовете, сравнявай с таблицата, после избери елемента и натисни „Този е повреден“.', 'warn'); this.onselect?.(null);
  }
  guess(id) { const h = this.hidden; if (id === h) { const v = this.doc.parts[id].stuck; delete this.doc.parts[id].hidden; this.hidden = null; this.sch.sync(this.eng); this.say(`<b>Вярно.</b> ${html(id)} е заседнал на ${v}. Поправи го от раздел „Елемент“.`, 'good'); } else this.say(`${html(id)} е изправен. Търси нататък: кой изход не отговаря на входовете си?`, 'warn'); this.onselect?.(id); }
  export() { const s = this.sch.svg.cloneNode(true), css = '.hitw,.hitp,.hit{fill:none;stroke:none}.body,.bub,.io,.lamp,.knob{fill:#fff;stroke:#111;stroke-width:1.6}.ln{fill:none;stroke:#111;stroke-width:1.5}.wire{fill:none;stroke:#111;stroke-width:1.6}.v1 .wire{stroke:#d8481b}.v0 .wire{stroke:#1f6fc4}.dot{fill:#111}text{font:13px sans-serif}.ov{text-decoration:overline}.pn,.gn{font-size:11px}.bt,.gt,.iov{text-anchor:middle}'; s.setAttribute('width', this.sch.view[2]); s.insertAdjacentHTML('afterbegin', `<style>${css}</style>`); dl(`shema-${this.lesson.id || 'moya'}.svg`, new XMLSerializer().serializeToString(s), 'image/svg+xml'); }

  pointer() { // преместване, мащаб, избор; в редактора: местене на елементи и свързване
    const h = $('.canvas', this.root), pts = new Map(); let d = null, pinch = 0;
    h.addEventListener('wheel', e => { if (!e.ctrlKey && !this.edit) return; e.preventDefault(); const r = h.getBoundingClientRect(); this.sch.zoom(e.deltaY > 0 ? 1.12 : .89, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
    h.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const p = e.target.closest('.part'); if (p) { e.preventDefault(); e.stopPropagation(); this.click(p.dataset.id); } });
    h.addEventListener('pointerdown', e => { if (e.button) return; pts.set(e.pointerId, e); const part = e.target.closest('.part'), pin = e.target.closest('[data-pin]'); d = { x: e.clientX, y: e.clientY, view: [...this.sch.view], id: part?.dataset.id, net: e.target.closest('.net')?.dataset.n, fuse: e.target.closest('[data-f]')?.dataset.f, pin: pin?.dataset.pin, moved: 0 }; if (this.edit || e.pointerType !== 'touch') h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', e => { if (!pts.has(e.pointerId) || !d) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()], w = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) this.sch.zoom(pinch / w); pinch = w; d.moved = 99; return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved = Math.max(d.moved, Math.hypot(dx, dy)); if (d.moved < 5) return; const k = this.sch.svg.getScreenCTM().inverse().a;
      if (this.edit && d.id && !d.pin) { d.gx = Math.round(dx * k / U); d.gy = Math.round(dy * k / U); this.sch.parts[d.id].setAttribute('transform', `translate(${d.gx * U} ${d.gy * U})`); return; }
      this.sch.view[0] = d.view[0] - dx * k; this.sch.view[1] = d.view[1] - dy * k; this.sch.box(); });
    const up = e => { pts.delete(e.pointerId); if (pts.size) return; pinch = 0; const q = d; d = null; if (!q || e.type === 'pointercancel') return;
      if (this.edit && q.gx !== undefined) { const p = this.doc.parts[q.id]; if (q.gx || q.gy) this.change(() => { p.x += q.gx; p.y += q.gy; }); return; }
      if (q.moved >= 5) return; if (q.pin) return this.editor?.pin(q.pin); if (q.fuse && this.doc.parts[q.id]) { const p = this.doc.parts[q.id]; if (fuse(p, q.fuse)) { this.redraw(); this.eng.refault(p.id); } else this.say('Това поле е фиксирано при производството и не се програмира.'); return; }
      if (q.id) this.click(q.id); else if (q.net) this.probe(q.net); else this.select(null); };
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  }
  redraw() { const v = this.sch.view; this.sch.draw(this.doc, this.lesson.tags || []); this.sch.view = v; this.sch.box(); this.sch.sync(this.eng); this.mark(); this.onredraw?.(); }
  keyInputs(p) { // кои входове да се сменят, за да се превключи ключът: пряк вход или адрес и разрешение на дешифратора
    const D = this.doc, src = n => { const q = D.parts[(n || '').split('.')[0]]; return q?.t === 'IN' ? q.id : null; }, n = netOf(D, p.in.EN), on = this.eng.read(n) === 1;
    if (src(n)) return { [src(n)]: on ? 0 : 1 };
    const [id, y] = (n || '').split('.'), d = D.parts[id]; if (d?.t !== 'DEC' || d.low) return null;
    const set = {}, put = (pin, v) => { const s = src(netOf(D, d.in[pin])); if (s) set[s] = v; }, g = d.g ? String(d.g).split(',') : [];
    if (on) { if (g[0]) put(g[0].replace('~', ''), g[0][0] === '~' ? 1 : 0); }
    else { for (let k = 0; k < d.n; k++) put('A' + k, +y.slice(1) >> k & 1); g.forEach(e => put(e.replace('~', ''), e[0] === '~' ? 0 : 1)); }
    return Object.keys(set).length ? set : null;
  }
  click(id) { const p = this.doc.parts[id]; if (p.t === 'KEY') { const v = this.keyInputs(p); if (v) { this.setIn(v); this.touched = true; this.say(''); } } if (TYPES[p.t].src) { this.toggle(id); if (this.edit) this.select(id); } else this.select(id); }
  change(f) { this.undoStack.push(toText(this.doc)); if (this.undoStack.length > 60) this.undoStack.shift(); f(); const t = toText(this.doc), st = Object.fromEntries(Object.values(this.doc.parts).map(p => [p.id, p.cur])); this.doc = mkDoc(t); for (const k in st) if (this.doc.parts[k] && st[k] !== undefined) this.doc.parts[k].cur = st[k]; this.text = t; this.build(true); this.mark(); this.onedit?.(); }
  key(e) { const k = e.key.toLowerCase(), c = e.code; if (k === ' ') this.act('pause'); else if (k === '.') this.act('step'); else if (c === 'KeyC' && this.clk) this.act('pulse'); else if (c === 'KeyR' && this.clk) this.act('run'); else if (/^[1-9]$/.test(k)) { const p = Object.values(this.doc.parts).filter(p => TYPES[p.t].src)[k - 1]; if (!p) return; this.toggle(p.id); } else return; e.preventDefault(); }
}
function dl(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// Таблица на истинност (до 6 входа) или редица от състояния
function truthTable(doc0) {
  const d = mkDoc(toText(doc0), doc0.init), P = Object.values(d.parts), ins = P.filter(p => p.t === 'IN'), outs = P.filter(p => p.t === 'OUT' || p.t === 'LED');
  if (P.some(p => TYPES[p.t].seq || p.t === 'NUM') || ins.length > 6 || !ins.length || !outs.length) return null;
  P.forEach(p => { delete p.stuck; delete p.cur; }); const rows = [];
  for (let k = 0; k < 1 << ins.length; k++) { const v = ins.map((_, j) => k >> j & 1), e = new Engine(d); e.set(Object.fromEntries(ins.map((p, j) => [p.id, v[j]]))); if (!e.settle()) return null; const o = outs.map(p => e.val(p.id)); rows.push([v, o]); }
  // обратна връзка: резултатът зависи от миналото -> не е таблица на истинност
  const e = new Engine(d); for (let r = 0; r < 60; r++) { const k = Math.random() * rows.length | 0; e.set(Object.fromEntries(ins.map((p, j) => [p.id, rows[k][0][j]]))); e.settle(); if (outs.some((p, j) => e.val(p.id) !== rows[k][1][j])) return null; }
  return { ins, outs, rows };
}
function stateTable(l, doc0) {
  if (!l.states) return null; const d = mkDoc(toText(doc0), doc0.init), c = Object.values(d.parts).find(p => p.clk), b = c.v || 0; Object.values(d.parts).forEach(p => { delete p.stuck; delete p.cur; });
  const e = new Engine(d), get = () => l.states.nets.map(n => e.val(n)), rows = [get()]; for (let k = 0; k < 20; k++) { e.set({ [c.id]: 1 - b }); e.settle(); e.set({ [c.id]: b }); e.settle(); rows.push(get()); } return rows;
}
