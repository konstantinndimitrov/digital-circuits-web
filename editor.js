// Редактор: палитра, свързване с клик върху извод, свойства, запис, отмяна.
const PAL = [['Входове и изходи', [['IN', 'Вход'], ['IN*', 'Такт'], ['NUM', 'Число'], ['OUT', 'Изход'], ['HEX', 'HEX'], ['SEG', '7 сегм.']]],
  ['Вентили', [['AND', 'И'], ['OR', 'ИЛИ'], ['NOT', 'НЕ'], ['NAND', 'И-НЕ'], ['NOR', 'ИЛИ-НЕ'], ['XOR', 'XOR'], ['XNOR', 'XNOR'], ['BUF', 'Буфер'], ['TRI', 'Z-буфер'], ['BUS', 'Шина'], ['NM', 'N-MOS'], ['PM', 'P-MOS']]],
  ['Тригери', [['SRL', 'SR'], ['DL', 'D (ниво)'], ['DFF', 'D (фронт)'], ['JKFF', 'JK'], ['TFF', 'T']]],
  ['Блокове', [['DEC', 'Дешифратор'], ['ENC', 'Шифратор'], ['MUX', 'Мултиплексор'], ['CMP', 'Компаратор'], ['FA', 'Суматор 1 бит'], ['ADD', 'Суматор 4 бита'], ['D7', 'Към 7 сегм.'], ['CNT', 'Брояч ’161'], ['CNT193', 'Брояч ’193'], ['SHR', 'Регистър']]]];
const PRE = { AND: 'G', OR: 'G', NOT: 'G', NAND: 'G', NOR: 'G', XOR: 'G', XNOR: 'G', BUF: 'G', IN: 'X', OUT: 'Y', NUM: 'N', HEX: 'H' };
class Editor {
  constructor(lab) {
    this.lab = lab; lab.editor = this; const r = lab.root;
    $('.pal', r).innerHTML = PAL.map(([g, a]) => `<div><h4>${g}</h4>${a.map(([t, n]) => `<button class="chip" data-add="${t}">${n}</button>`).join('')}</div>`).join('') + `<div><h4>Схема</h4><button class="chip" data-e="undo">Отмени</button><button class="chip" data-e="new">Нова</button><button class="chip" data-e="save">Запиши файл</button><label class="chip" tabindex="0">Отвори файл<input type="file" accept=".json,.txt" hidden></label></div>`;
    r.addEventListener('click', e => { const a = e.target.closest('[data-add]'), b = e.target.closest('[data-e]'); if (a) this.add(a.dataset.add); if (b) this[b.dataset.e](); });
    $('.pal input', r).addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); mkDoc(o.text); lab.undoStack.push(lab.text); lab.init = o.init; lab.load(o.text); lab.sch.fit(); this.pins(); this.save0(); } catch (x) { lab.say('Файлът не е записана схема от този редактор: ' + esc(x.message), 'warn'); } e.target.value = ''; });
    lab.onedit = () => { this.pins(); this.save0(); }; lab.onredraw = () => { this.pins(); this.save0(); }; this.pins();
  }
  save0() { store.set('draft', { text: this.lab.text = toText(this.lab.doc), init: this.lab.init }); }
  pins() { // видими точки за свързване
    const s = this.lab.sch, o = []; for (const p of Object.values(this.lab.doc.parts)) for (const q of pinList(p)) { const [x, y] = pinXY(p, q), k = p.id + '|' + q.id, free = !isOut(p, q) && !p.in[q.id]; o.push(`<g data-pin="${esc(k)}" class="pin${free ? ' free' : ''}${k === this.from ? ' on' : ''}"><circle class="hit" cx="${x * U}" cy="${y * U}" r="11"/><circle class="pd" cx="${x * U}" cy="${y * U}" r="4"/></g>`); }
    s.svg.querySelector('.pins')?.remove(); s.svg.insertAdjacentHTML('beforeend', `<g class="pins">${o.join('')}</g>`);
  }
  pin(k) {
    const L = this.lab, [id, q] = k.split('|'), p = L.doc.parts[id], out = isOut(p, pinList(p).find(x => x.id === q));
    if (!this.from) { this.from = k; this.pins(); L.say(out ? 'Сега натисни вход, към който да отиде проводникът.' : 'Сега натисни изход или вход. Натисни същия извод още веднъж, за да махнеш връзката му.'); return; }
    const [id2, q2] = this.from.split('|'), p2 = L.doc.parts[id2], out2 = isOut(p2, pinList(p2).find(x => x.id === q2)), same = this.from === k; this.from = null; L.say('');
    if (same) { if (!out && p.in[q]) L.change(() => { delete p.in[q]; }); else this.pins(); return; }
    if (out && out2) { L.say('Два изхода не се свързват заедно: биха си пречили. Използвай Z-буфери и шина.', 'warn'); this.pins(); return; }
    const ref = (P, Q) => pinList(P).filter(x => isOut(P, x))[0].id === Q ? P.id : P.id + '.' + Q;
    if (!out && !out2) { const a = p.in[q] || p2.in[q2]; if (!a) { L.say('Поне единият извод трябва да е изход или вече свързан вход.', 'warn'); this.pins(); return; } L.change(() => { p.in[q] = a; p2.in[q2] = a; }); return; }
    L.change(() => { if (out) p2.in[q2] = ref(p, q); else p.in[q] = ref(p2, q2); });
  }
  add(t) {
    const L = this.lab, D = L.doc.parts, clk = t === 'IN*', k193 = t === 'CNT193'; if (clk) t = 'IN'; if (k193) t = 'CNT'; const pre = clk ? 'C' : PRE[t] || t.replace('FF', '').replace(/^([NP])M$/, 'T$1'); let n = clk && !D.C ? '' : 1; while (D[pre + n]) n = (n || 0) + 1; const T = TYPES[t], v = L.sch.view;
    const p = { id: pre + n, t, x: 0, y: 0, in: {} }; if (T.gate) p.n = /NOT|BUF/.test(t) ? 1 : 2; if (t === 'BUS') p.n = 2; if (t === 'DEC' || t === 'MUX') p.n = 2; if (t === 'CNT') p.kind = k193 ? 193 : 161; if (clk) p.clk = 1;
    const def = { CNT: k193 ? { L: '1', MR: '0', 'C+': '1', 'C-': '1', D0: '0', D1: '0', D2: '0', D3: '0' } : { CEP: '1', CET: '1', PE: '1', MR: '1', D0: '0', D1: '0', D2: '0', D3: '0' }, ADD: { ci: '0' }, CMP: { L: '0', E: '1', G: '0' }, ENC: { EI: '0' }, D7: { E: '0', RBI: '1' } }[t]; if (def) Object.assign(p.in, def);
    const s = size(p), hit = (x, y) => Object.values(D).some(o => { const q = size(o); return x < o.x + q.w + 3 && o.x < x + s.w + 3 && y < o.y + q.h + 2 && o.y < y + s.h + 2; });
    const cx = Math.round((v[0] + v[2] * (/^(IN|NUM)$/.test(t) ? .15 : /^(OUT|HEX|SEG)$/.test(t) ? .85 : .5)) / U - s.w / 2), cy = Math.round((v[1] + v[3] * .5) / U - s.h / 2); let best = null; for (let r = 0; r < 60 && !best; r++) for (let a = 0; a < 24; a++) { const x = Math.round(cx + r * 1.6 * Math.cos(a * Math.PI / 12)), y = Math.round(cy + r * Math.sin(a * Math.PI / 12)); if (!hit(x, y)) { best = [x, y]; break; } } [p.x, p.y] = best || [cx, cy];
    L.change(() => { D[p.id] = p; }); L.select(p.id); if (p.x < v[0] / U || p.y < v[1] / U || p.x + s.w > (v[0] + v[2]) / U || p.y + s.h > (v[1] + v[3]) / U) L.sch.fit();
  }
  undo() { const L = this.lab, t = L.undoStack.pop(); if (t === undefined) return L.say('Няма какво да се отмени.'); const v = L.sch.view; L.load(t); L.sch.view = v; L.sch.box(); this.from = null; this.pins(); this.save0(); L.select(null); }
  new() { this.lab.init = undefined; this.lab.change(() => { this.lab.doc.parts = {}; }); this.lab.sch.fit(); this.lab.select(null); this.lab.say('Празна схема. „Отмени“ връща предишната.'); }
  save() { dl('shema.json', JSON.stringify({ text: toText(this.lab.doc), init: this.lab.init }), 'application/json'); }
  remove(id) { const L = this.lab; L.change(() => { delete L.doc.parts[id]; for (const p of Object.values(L.doc.parts)) for (const k in p.in) if (p.in[k] === id || p.in[k].startsWith(id + '.')) delete p.in[k]; }); L.select(null); }
  props(p) {
    const T = TYPES[p.t], o = [], f = (k, n, a) => o.push(`<label class="fld">${n} <input data-prop="${k}" ${a} value="${esc(p[k] ?? '')}"></label>`), c = (k, n) => o.push(`<label class="chk"><input type="checkbox" data-prop="${k}" ${p[k] ? 'checked' : ''}> ${n}</label>`);
    f('l', 'Надпис', 'type="text" maxlength="14"'); if (T.td) f('td', 'Закъснение, ns', `type="number" min="1" max="1000" placeholder="${T.td}"`); if (T.gate && !/NOT|BUF/.test(p.t) || p.t === 'BUS') f('n', 'Брой входове', 'type="number" min="2" max="8"'); if (/^(DEC|MUX)$/.test(p.t)) f('n', 'Адресни входове', 'type="number" min="1" max="4"');
    if (/FF$/.test(p.t)) { c('fall', 'Спадащ фронт'); c('s', 'Вход ~S'); c('r', 'Вход ~R'); } if (p.t === 'DL') c('r', 'Вход ~R'); if (p.t === 'DEC') c('low', 'Активна 0 на изходите'); if (p.t === 'IN') c('clk', 'Това е тактовият вход');
    return `<div class="props">${o.join('')}<button class="b" data-del="${esc(p.id)}">Изтрий елемента</button></div>`;
  }
  prop(id, e) { const L = this.lab, k = e.dataset.prop; let v = e.type === 'checkbox' ? (e.checked ? 1 : undefined) : e.type === 'number' ? (e.value === '' ? undefined : Math.min(+e.max, Math.max(+e.min, +e.value || +e.min))) : e.value.trim().replace(/\s+/g, '_') || undefined;
    L.change(() => { const p = L.doc.parts[id]; if (k === 'clk' && v) for (const q of Object.values(L.doc.parts)) delete q.clk; if (v === undefined) delete p[k]; else p[k] = k === 'l' ? String(v).replace(/_/g, ' ') : v; const ok = new Set(pinList(p).map(q => q.id)); for (const q in p.in) if (!ok.has(q)) delete p.in[q]; for (const o of Object.values(L.doc.parts)) for (const q in o.in) if (o.in[q].startsWith(id + '.') && !ok.has(o.in[q].slice(id.length + 1))) delete o.in[q]; }); L.select(id); }
}
