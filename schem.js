// Чертане на схеми: геометрия на елементите, автоматично трасиране и SVG. 1 единица = 10 px.
const U = 10;
const DX = { L: -1, R: 1, T: 0, B: 0 }, DY = { L: 0, R: 0, T: -1, B: 1 };

function size(p) {
  const T = TYPES[p.t];
  if (p.t === 'IN' || p.t === 'OUT') return { w: 4, h: 2 };
  if (T.gate) return { w: 6, h: 2 * p.n };
  if (T.matrix) return { w: 9 + 4 * p.n + 3 * p.m, h: 4 * p.n + 3 + 2 * p.and.length };
  const d = T.pins(p), rows = Math.max(...'LR'.split('').map(s => d[s] ? d[s].split(',').length : 0));
  return { w: T.w, h: 2 * rows };
}
function pinXY(p, q) {
  const { w, h } = size(p), T = TYPES[p.t];
  if (p.t === 'IN') return [p.x + 4, p.y + 1];
  if (p.t === 'OUT') return [p.x, p.y + 1];
  if (T.gate) return q.side === 'L' ? [p.x, p.y + 1 + 2 * q.k] : [p.x + 6, p.y + p.n];
  if (T.matrix) return q.side === 'L' ? [p.x, p.y + 3 + 4 * q.k] : [p.x + w, p.y + 2 + 3 * q.k];
  if (q.side === 'T') return [p.x + (w >> 1), p.y];
  if (q.side === 'B') return [p.x + (w >> 1), p.y + h];
  return [q.side === 'L' ? p.x : p.x + w, p.y + 1 + 2 * q.k];
}
// всички връзки по мрежи: {net: {src:{x,y,side}, sinks:[...]}}
function netsOf(doc) {
  const N = {}, lit = [];
  for (const p of Object.values(doc.parts)) for (const q of pinList(p)) {
    const [x, y] = pinXY(p, q), e = { x, y, side: q.side, p, q };
    if (isOut(p, q)) (N[p.id + '.' + q.id] ??= { sinks: [] }).src = e;
    else { const n = netOf(doc, p.in[q.id]); if (n === '0' || n === '1') lit.push({ ...e, v: +n }); else if (n) (N[n] ??= { sinks: [] }).sinks.push(e); }
  }
  const ind = []; // индикатор до вече показан изход: етикет вместо проводник
  for (const k in N) { if (!N[k].src) { delete N[k]; continue; } const o = N[k].sinks.find(e => e.p.t === 'OUT'); if (o) N[k].sinks = N[k].sinks.filter(e => e.p.t !== 'HEX' || !ind.push({ n: k, e, as: nameOf(o.p) })); }
  return { N, lit, ind };
}

function route(doc, tags = []) {
  const { N, lit, ind } = netsOf(doc), P = Object.values(doc.parts);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of P) { const s = size(p); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + s.w); y1 = Math.max(y1, p.y + s.h); }
  if (!P.length) return { wires: {}, tags: [], lit, box: [0, 0, 60, 34] };
  const M = 6; x0 -= M; y0 -= M; x1 += M; y1 += M;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, id = (x, y) => (y - y0) * W + x - x0, D = [[1, 0], [0, 1], [-1, 0], [0, -1]], step = [1, W, -1, -W];
  const wall = new Uint8Array(W * H), near = new Uint8Array(W * H), useH = new Int32Array(W * H), useV = new Int32Array(W * H), node = new Int32Array(W * H); // node: завой, възел или извод
  for (const p of P) { const s = size(p); for (let x = p.x; x <= p.x + s.w; x++) for (let y = p.y; y <= p.y + s.h; y++) wall[id(x, y)] = 1;
    for (let x = p.x - 1; x <= p.x + s.w + 1; x++) for (let y = p.y - 1; y <= p.y + s.h + 1; y++) near[id(x, y)] = 1; }
  const out = e => [e.x + DX[e.side], e.y + DY[e.side]];
  const tagged = new Set(tags.map(t => netOf(doc, t))), names = Object.keys(N), num = {}, T = [];
  names.forEach((n, k) => num[n] = k + 1);
  for (const n of names) for (const e of [N[n].src, ...N[n].sinks]) { const [x, y] = out(e); node[id(x, y)] ||= num[n]; }
  for (const e of [...lit, ...ind.map(t => t.e)]) { const [x, y] = out(e); wall[id(x, y)] = 1; }
  const span = n => { const a = [N[n].src, ...N[n].sinks]; return Math.max(...a.map(e => e.x)) - Math.min(...a.map(e => e.x)) + Math.max(...a.map(e => e.y)) - Math.min(...a.map(e => e.y)); };
  const order = names.filter(n => N[n].sinks.length && !tagged.has(n)).sort((a, b) => span(a) - span(b));
  const g = new Float64Array(W * H * 4), from = new Int32Array(W * H * 4), seen = new Int32Array(W * H * 4); let stamp = 0;
  const wires = {}, fail = [];
  function link(sx, sy, side, k, tree) { // от извода до най-близката точка на дървото
    stamp++; let tx0 = 1e9, ty0 = 1e9, tx1 = -1, ty1 = -1; for (const c of tree) { const x = c % W, y = c / W | 0; tx0 = Math.min(tx0, x); tx1 = Math.max(tx1, x); ty0 = Math.min(ty0, y); ty1 = Math.max(ty1, y); }
    const hh = c => { const x = c % W, y = c / W | 0; return Math.max(tx0 - x, 0, x - tx1) + Math.max(ty0 - y, 0, y - ty1); };
    const Q = []; const push = (f, s) => { let i = Q.length; Q.push([f, s]); while (i) { const p = i - 1 >> 1; if (Q[p][0] <= f) break; Q[i] = Q[p]; i = p; } Q[i] = [f, s]; };
    const pop = () => { const r = Q[0], e = Q.pop(); if (Q.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= e[0]) break; Q[i] = Q[c]; i = c; } Q[i] = e; } return r; };
    const s0 = id(sx, sy), d0 = { R: 0, B: 1, L: 2, T: 3 }[side], st = s0 * 4 + d0; g[st] = 0; seen[st] = stamp; from[st] = -1; push(hh(s0), st);
    while (Q.length) {
      const [, s] = pop(), c = s >> 2, d = s & 3; if (seen[s] === -stamp) continue; seen[s] = -stamp;
      if (tree.has(c)) { const path = []; let q = s; while (q >= 0) { path.push(q >> 2); q = from[q]; } return path; }
      const x = c % W, y = c / W | 0;
      for (let e = 0; e < 4; e++) {
        if ((e + 2 & 3) === d && c !== s0) continue; if (c === s0 && e !== d && (e + 2 & 3) === d) continue;
        const nx = x + D[e][0], ny = y + D[e][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const m = c + step[e], bend = e !== d, hor = !(e & 1);
        if (bend && (useH[c] && useH[c] !== k || useV[c] && useV[c] !== k)) continue; // завой върху чужд проводник
        if (wall[m] || node[m] && node[m] !== k) continue;
        const same = hor ? useH[m] : useV[m], cross = hor ? useV[m] : useH[m]; if (same && same !== k) continue;
        if (tree.has(m) && cross && cross !== k) continue;
        const v = g[s] + 1 + (bend ? 4 : 0) + (cross && cross !== k ? 2.5 : 0) + (near[m] ? .6 : 0), t = m * 4 + e;
        if (Math.abs(seen[t]) !== stamp || seen[t] === stamp && v < g[t]) { g[t] = v; seen[t] = stamp; from[t] = s; push(v + hh(m), t); }
      }
    }
    return null;
  }
  for (const n of order) {
    const k = num[n], [ax, ay] = out(N[n].src), tree = new Set([id(ax, ay)]), segs = [], bad = [];
    const todo = [...N[n].sinks].sort((a, b) => Math.abs(a.x - ax) + Math.abs(a.y - ay) - Math.abs(b.x - ax) - Math.abs(b.y - ay));
    for (const e of todo) { const [x, y] = out(e), path = link(x, y, e.side, k, tree); if (!path) { bad.push(e); continue; }
      segs.push(path); path.forEach((c, i) => { tree.add(c); const a = path[i - 1], b = path[i + 1];
        for (const o of [a, b]) if (o !== undefined) Math.abs(o - c) === 1 ? useH[c] = k : useV[c] = k;
        if (a === undefined || b === undefined || Math.abs(a - c) !== Math.abs(b - c)) node[c] = k; }); }
    if (bad.length) fail.push([n, bad]);
    // отсечки -> броене на съседи за точките на свързване
    const deg = {}, E = new Set(); for (const s of segs) for (let i = 1; i < s.length; i++) { const a = Math.min(s[i], s[i - 1]), b = Math.max(s[i], s[i - 1]); if (!E.has(a + ',' + b)) { E.add(a + ',' + b); deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; } }
    for (const e of [N[n].src, ...todo.filter(e => !bad.includes(e))]) { const [x, y] = out(e), c = id(x, y); deg[c] = (deg[c] || 0) + 1; }
    const pt = c => [c % W + x0, (c / W | 0) + y0], lines = segs.map(s => s.map(pt)), stubs = [N[n].src, ...todo.filter(e => !bad.includes(e))].map(e => [[e.x, e.y], out(e)]);
    wires[n] = { paths: [...lines, ...stubs], dots: Object.keys(deg).filter(c => deg[c] > 2).map(c => pt(+c)) };
  }
  const tg = [...ind]; // етикети вместо проводници
  for (const n of names) { if (tagged.has(n)) { tg.push({ n, e: N[n].src, src: 1 }); N[n].sinks.forEach(e => tg.push({ n, e })); } }
  for (const [n, b] of fail) { tg.push({ n, e: N[n].src, src: 1, extra: 1 }); b.forEach(e => tg.push({ n, e })); }
  let bx0 = x0 + M, by0 = y0 + M, bx1 = x1 - M, by1 = y1 - M;
  for (const w of Object.values(wires)) for (const s of w.paths) for (const [x, y] of s) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  return { wires, tags: tg, lit, box: [bx0, by0, bx1, by1], fail: fail.length };
}

const pretty = id => String(id).replace(/^n(?=[A-Z])/, '~').replace(/^([A-Z]\d*)n$/, '~$1');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// "~Q0" -> надчертано Q с долен индекс
function label(s, x, y, cls = '', anchor = 'middle') {
  const t = pretty(String(s)), low = t[0] === '~', b = low ? t.slice(1) : t, m = b.match(/^([A-Za-zА-я_]{1,4}?)(\d{1,2})([+−-]?)$/);
  const body = m ? `${esc(m[1])}<tspan dy="2.5" font-size=".74em">${m[2]}</tspan>${m[3] ? `<tspan dy="-2.5">${m[3]}</tspan>` : ''}` : esc(b);
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}${low ? ' ov' : ''}">${body}</text>`;
}
const html = s => esc(s).replace(/~([A-Za-zА-я]+[₀-₉0-9]*(?:[+−])?)/g, '<span class="ov">$1</span>').replace(/([A-Za-zА-я])_([A-Za-z0-9]+)/g, '$1<sub>$2</sub>');
const nameOf = p => pretty(p.l || p.id);
const plain = s => { const t = pretty(String(s)); return t[0] === '~' ? t.slice(1) + '\u0305' : t; };

function body(p, style) { // само чертежът на елемента, в единици * U
  const T = TYPES[p.t], { w, h } = size(p), X = p.x * U, Y = p.y * U, W = w * U, H = h * U, R = [];
  if (T.gate) {
    const cy = Y + H / 2, one = p.n === 1, bh = one ? 20 : Math.min(H, 64), t = cy - bh / 2 + (one ? 0 : 1), b = cy + bh / 2 - (one ? 0 : 1), or = /OR/.test(p.t), xor = /^XN?OR$/.test(p.t);
    const inset = (k) => { const y = Y + 10 + 20 * k; return y < t || y > b; };
    if (one && style !== 'iec') R.push(`<path class="body" d="M${X + 8} ${cy - 13}L${X + 44} ${cy}L${X + 8} ${cy + 13}Z"/><path class="ln" d="M${X} ${cy}h8M${X + 44} ${cy}H${X + 60}"/>`);
    else {
      const l = X + 8, r = X + 50; let back = `M${l} ${t}V${b}`;
      if (style === 'iec') { R.push(`<rect class="body" x="${l}" y="${one ? cy - 14 : Math.min(t, Y + 1)}" width="42" height="${one ? 28 : H - 2}"/>`, `<text class="gt" x="${l + 21}" y="${cy + 6}">${xor ? '=1' : or ? '≥1' : one ? '1' : '&amp;'}</text>`); }
      else if (style === 'ansi' && or) { R.push(`<path class="body" d="M${l} ${t}h10Q${r - 10} ${t + 1} ${r} ${cy}Q${r - 10} ${b - 1} ${l + 10} ${b}h-10Q${l + 11} ${cy} ${l} ${t}Z"/>`); if (xor) R.push(`<path class="ln" d="M${l - 5} ${t}Q${l + 6} ${cy} ${l - 5} ${b}"/>`); }
      else { R.push(`<path class="body" d="M${l} ${t}H${l + 20}A22 ${bh / 2 - 1} 0 0 1 ${l + 20} ${b}H${l}Z"/>`); if (xor) R.push(`<g class="ln"><circle cx="${l + 23}" cy="${cy}" r="7"/><path d="M${l + 16} ${cy}h14M${l + 23} ${cy - 7}v14"/></g>`); }
      if (style !== 'iec' && H > bh) R.push(`<path class="ln" d="M${l} ${Y + 6}V${t}M${l} ${b}V${Y + H - 6}"/>`);
      for (let k = 0; k < p.n; k++) { const y = Y + 10 + 20 * k, into = style === 'book' && or && !xor && !inset(k) ? 12 : style === 'ansi' && or && !inset(k) ? 4 : 0; R.push(`<path class="ln" d="M${X} ${y}H${l + into}"/>`); }
      R.push(`<path class="ln" d="M${r} ${cy}H${X + 60}"/>`);
    }
    if (T.neg) R.push(`<circle class="bub" cx="${one && style !== 'iec' ? X + 48 : X + 54}" cy="${cy}" r="4"/>`);
    return R.join('');
  }
  if (T.matrix) return matrix(p);
  R.push(`<rect class="body" x="${X}" y="${Y}" width="${W}" height="${H}" rx="2"/>`);
  if (/^(TRI|KEY|NM|PM)$/.test(p.t)) { const y = Y + 10; R.push(p.t === 'TRI' ? `<path class="ln" d="M${X + 26} ${y - 7}l18 7l-18 7Z"/>` : `<path class="ln" d="M${X + 22} ${y}h8l14 -7M${X + 46} ${y}h6"/>`); }
  for (const q of pinList(p)) {
    const [px, py] = pinXY(p, q).map(v => v * U), s = q.side, nm = (T.lab && T.lab[q.id]) || q.id.replace('_', '');
    if (q.low) R.push(`<circle class="bub" cx="${px + DX[s] * 4}" cy="${py + DY[s] * 4}" r="4"/>`);
    if (q.clk) R.push(`<path class="ln" d="M${px} ${py - 6}l8 6l-8 6"/>`);
    if (p.t === 'BUS' || T.show && p.t !== 'SEG' || p.t === 'NUM') continue;
    const o = q.clk ? 11 : 5; R.push(label(nm, px - DX[s] * o, py + (s === 'T' ? 13 : s === 'B' ? -5 : 4), 'pn', s === 'L' ? 'start' : s === 'R' ? 'end' : 'middle'));
  }
  const title = /^(BUS|TRI|KEY)$/.test(p.t) ? '' : p.t === 'NM' ? 'N' : p.t === 'PM' ? 'P' : T.sym || ({ SRL: 'SR', DL: 'D', DFF: '', JKFF: '', SRFF: '', TFF: 'T', DEC: 'DC', ENC: 'CD', MUX: 'MUX', CMP: 'COMP', CLA: 'CLA', D7: '2/7', CNT: 'CT', C290: 'CT10', SHR: 'RG' })[p.t] || '';
  if (title && !/^(SRL|DL)$/.test(p.t)) R.push(`<text class="bt" x="${X + W / 2}" y="${Y + (/^[NP]M$/.test(p.t) ? 34 : p.t === 'TFF' && !p.s ? 16 : H / 2 + 4)}">${title}</text>`);
  return R.join('');
}
function matrix(p) {
  const X = p.x * U, Y = p.y * U, { w, h } = size(p), n = p.n, m = p.m, top = Y + (4 * n + 3) * U, R = [], col = (k, c) => X + 30 + 40 * k + 20 * c, ax = X + 40 * n + 20, oc = k => ax + 40 + 30 * k, rows = p.and.length;
  R.push(`<rect class="body" x="${X}" y="${Y}" width="${w * U}" height="${h * U}" rx="2"/>`);
  for (let k = 0; k < n; k++) { const y = Y + 30 + 40 * k; R.push(`<path class="ln thin" d="M${X} ${y}H${col(k, 0)}V${Y + h * U - 6}M${col(k, 0)} ${y - 12}V${y}M${col(k, 0)} ${y - 12}H${col(k, 1)}V${Y + h * U - 6}"/><circle class="dot" cx="${col(k, 0)}" cy="${y}" r="2.6"/><circle class="bub" cx="${col(k, 1)}" cy="${y + 2}" r="4"/>`); }
  for (let r = 0; r < rows; r++) { const y = top + 10 + 20 * r; R.push(`<path class="ln thin" data-row="${r}" d="M${col(0, 0) - 10} ${y}H${ax + 4}M${ax + 20} ${y}H${oc(m - 1) + 8}"/><path class="body" d="M${ax + 4} ${y - 7}h7a7 7 0 0 1 0 14h-7Z"/>`); }
  for (let k = 0; k < m; k++) { const y = Y + 20 + 30 * k; R.push(`<path class="ln thin" d="M${oc(k)} ${Y + h * U - 6}V${y}H${X + w * U}"/>`); }
  for (let r = 0; r < rows; r++) { const y = top + 10 + 20 * r;
    [...p.and[r]].forEach((c, k) => { for (const j of [0, 1]) { const on = c === '*' || c === (j ? '0' : '1'); R.push(`<g class="fuse${p.mode === 'prom' ? ' fix' : ''}" data-f="and,${r},${k},${j}"><circle class="hit" cx="${col(k, j)}" cy="${y}" r="9"/>${on ? `<path class="x" d="M${col(k, j) - 4} ${y - 4}l8 8m0 -8l-8 8"/>` : ''}</g>`); } });
    for (let k = 0; k < m; k++) if (p.mode !== 'pal' || p.or[r][k] === '1') R.push(`<g class="fuse${p.mode === 'pal' ? ' fix' : ''}" data-f="or,${r},${k}"><circle class="hit" cx="${oc(k)}" cy="${y}" r="9"/>${p.or[r][k] === '1' ? `<circle class="x" cx="${oc(k)}" cy="${y}" r="4"/>` : ''}</g>`); }
  return R.join('');
}
function fuse(p, spec) { // натиснат възел в матрицата; връща true при промяна
  const [f, r, k, j] = spec.split(',');
  if (f === 'or') { if (p.mode === 'pal') return false; const a = [...p.or[r]]; a[k] = a[k] === '1' ? '0' : '1'; p.or[r] = a.join(''); return true; }
  if (p.mode === 'prom') return false;
  const a = [...p.and[r]], c = a[k], t = c === '1' || c === '*', n = c === '0' || c === '*', T = j === '0' ? !t : t, N = j === '1' ? !n : n; a[k] = T && N ? '*' : T ? '1' : N ? '0' : '-'; p.and[r] = a.join(''); return true;
}

class Schematic {
  constructor(host, { onPart, onWire, style = 'book' } = {}) { this.host = host; this.style = style; this.onPart = onPart; this.onWire = onWire; this.view = null; }
  draw(doc, tags) {
    this.doc = doc; const r = this.r = route(doc, tags), o = [], P = Object.values(doc.parts), lw = s => plain(s).length * 7.6 + 8;
    let [a, b, c, d] = r.box.map(v => v * U);
    for (const p of P) { if (p.t === 'IN') a = Math.min(a, p.x * U - lw(nameOf(p)) - (p.clk ? 26 : 0)); if (p.t === 'OUT') c = Math.max(c, p.x * U + 42 + lw(nameOf(p))); }
    for (const t of r.tags) { const z = lw(t.n) + 18; if (t.e.side === 'L') a = Math.min(a, t.e.x * U - z); if (t.e.side === 'R') c = Math.max(c, t.e.x * U + z); }
    this.full = [a - 16, b - 26, c - a + 32, d - b + 46]; this.view = [...this.full];
    for (const n in r.wires) { const w = r.wires[n], path = w.paths.filter(s => s.length > 1).map(s => 'M' + s.filter((q, i) => !i || i === s.length - 1 || !((s[i - 1][0] === q[0] && q[0] === s[i + 1][0]) || (s[i - 1][1] === q[1] && q[1] === s[i + 1][1]))).map(q => q[0] * U + ' ' + q[1] * U).join('L')).join('');
      o.push(`<g class="net" data-n="${esc(n)}"><path class="hitw" d="${path}"/><path class="wire" d="${path}"/>${w.dots.map(q => `<circle class="dot" cx="${q[0] * U}" cy="${q[1] * U}" r="3.4"/>`).join('')}</g>`); }
    for (const t of r.tags) { const e = t.e, x = e.x * U, y = e.y * U, s = e.side, dx = DX[s] * 10, dy = DY[s] * 10, nm = t.n.replace(/\.Y$/, '').replace(/\.(Qn?)$/, (m, q) => '.' + q), f = nm.match(/^(\w+)\.Qn$/), g = nm.match(/^F(\d)\.Q$/), txt = t.as ? t.as : f ? '~' + f[1].replace('F', 'Q') : g ? 'Q' + g[1] : nm;
      o.push(`<g class="net tag" data-n="${esc(t.n)}"><path class="wire" d="M${x} ${y}l${dx} ${dy}"/>${s === 'L' || s === 'R' ? label(txt, x + dx * 1.3, y + 4, 'tg', s === 'L' ? 'end' : 'start') : label(txt, x, y + dy * 1.2 + (s === 'B' ? 10 : 0), 'tg')}</g>`); }
    for (const e of r.lit) { const x = e.x * U, y = e.y * U, s = e.side; o.push(`<g class="v${e.v} lit"><path class="wire" d="M${x} ${y}l${DX[s] * 10} ${DY[s] * 10}"/><text x="${x + DX[s] * 16}" y="${y + DY[s] * 18 + 4}" text-anchor="middle">${e.v}</text></g>`); }
    for (const p of P) o.push(this.part(p));
    this.host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Схема">${o.join('')}</svg>`;
    this.svg = this.host.firstChild; this.svg.style.setProperty('--ar', (this.full[2] / this.full[3]).toFixed(3)); this.box();
    this.nets = {}; this.svg.querySelectorAll('.net').forEach(e => (this.nets[e.dataset.n] ??= []).push(e));
    this.parts = {}; this.svg.querySelectorAll('.part').forEach(e => this.parts[e.dataset.id] = e);
    this.val = {};
  }
  part(p) {
    const { w, h } = size(p), X = p.x * U, Y = p.y * U, T = TYPES[p.t]; let o = '', a = '';
    if (p.t === 'IN') { o = `<rect class="io" x="${X}" y="${Y}" width="40" height="20" rx="10"/><circle class="knob" cx="${X + 11}" cy="${Y + 10}" r="7"/><text class="iov" x="${X + 28}" y="${Y + 15}">0</text>` + label(nameOf(p), X - 7, Y + 15, 'nm', 'end') + (p.clk ? `<path class="ln" d="M${X - 30 - plain(nameOf(p)).length * 8} ${Y + 15}h4v-9h7v9h4"/>` : ''); a = ` tabindex="0" role="switch" aria-label="Вход ${esc(plain(nameOf(p)))}"`; }
    else if (p.t === 'OUT') o = `<circle class="lamp" cx="${X + 20}" cy="${Y + 10}" r="10"/><path class="ln" d="M${X} ${Y + 10}h10"/><text class="iov" x="${X + 20}" y="${Y + 15}">0</text>` + label(nameOf(p), X + 38, Y + 15, 'nm', 'start');
    else {
      o = body(p, this.style);
      if (p.t === 'NUM' || p.t === 'HEX') o += `<text class="hex" x="${X + (p.t === 'NUM' ? 26 : 36)}" y="${Y + 52}">0</text>`;
      if (p.t === 'NUM') { o += label(nameOf(p), X + 27, Y - 7, 'nm'); a = ` tabindex="0" role="button" aria-label="Число ${esc(p.id)}: натисни за +1"`; }
      else if (p.t === 'SEG') { const s = (k, x, y, v) => `<path class="sg" data-s="${k}" d="M${X + x} ${Y + y}l${v ? '0 44' : '34 0'}"/>`; o += s('a', 38, 22) + s('b', 76, 26, 1) + s('c', 76, 78, 1) + s('d', 38, 126) + s('e', 34, 78, 1) + s('f', 34, 26, 1) + s('g', 38, 74); }
      else if (p.t !== 'HEX' && !T.show) o += T.gate ? label(p.id, X + 29, p.n === 1 ? Y - 7 : Math.max(Y, Y + h * 5 - 32) - 4, 'gn') : label(p.l || p.id, X + w * 5, Y - (p.s ? 14 : 6), 'gn', p.s ? 'end' : 'middle');
      if (!a) a = ` tabindex="0" role="button" aria-label="${esc(T.name)} ${esc(plain(p.id))}"`;
    }
    return `<g class="part t-${p.t}" data-id="${esc(p.id)}"${a}><rect class="hitp" x="${X - 4}" y="${Y - 6}" width="${w * U + 8}" height="${h * U + 12}"/>${o}</g>`;
  }
  box() { this.svg.setAttribute('viewBox', this.view.join(' ')); }
  zoom(f, cx = .5, cy = .5) { const v = this.view, w = Math.min(Math.max(v[2] * f, 160), this.full[2] * 3), k = w / v[2]; v[0] += v[2] * (1 - k) * cx; v[1] += v[3] * (1 - k) * cy; v[2] = w; v[3] *= k; this.box(); }
  fit() { this.view = [...this.full]; this.box(); }
  at(ev) { const m = this.svg.getScreenCTM().inverse(); return [ev.clientX * m.a + m.e, ev.clientY * m.d + m.f]; }
  net(n, v, hot) {
    if (this.val[n] === v && !hot) return; this.val[n] = v;
    for (const e of this.nets[n] || []) { e.classList.remove('v0', 'v1', 'v2', 'v3'); e.classList.add('v' + v); if (hot) { e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); } }
  }
  sync(eng) { // показания на входове, изходи и индикатори
    for (const n in eng.nets) this.net(n, eng.nets[n].v);
    for (const p of Object.values(this.doc.parts)) { const e = this.parts[p.id]; if (!e) continue;
      if (p.t === 'IN' || p.t === 'OUT') { const v = eng.val(p.id); if (e._v !== v) { e._v = v; e.classList.remove('v0', 'v1', 'v2', 'v3'); e.classList.add('v' + v); e.querySelector('.iov').textContent = '01XZ'[v]; if (p.t === 'IN') e.setAttribute('aria-checked', v === 1); } }
      else if (p.t === 'NUM' || p.t === 'HEX') { const b = pinList(p).map(q => p.t === 'NUM' ? eng.read(p.id + '.' + q.id) : eng.read(netOf(this.doc, p.in[q.id]))), n = num(b); e.querySelector('.hex').textContent = n === null ? '?' : n.toString(16).toUpperCase(); }
      else if (p.t === 'SEG') e.querySelectorAll('.sg').forEach(s => s.classList.toggle('on', (!p.en || eng.read(netOf(this.doc, p.in.EN)) === 1) && eng.read(netOf(this.doc, p.in[s.dataset.s])) === 1));
      e.classList.toggle('stuck', p.stuck !== undefined && !p.hidden); }
  }
}
