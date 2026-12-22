// Логически анализатор: колело = мащаб, влачене = преместване, клик = курсор A, Shift+клик = курсор B.
class Scope {
  constructor(cv, info) {
    this.cv = cv; this.info = info; this.rows = []; this.t0 = 0; this.span = 1000; this.follow = true; this.A = this.B = null; this.eng = null;
    const x = e => (e.clientX - cv.getBoundingClientRect().left - this.lw) / (cv.clientWidth - this.lw - 8), pts = new Map(); let d = null, moved = 0, pinch = 0;
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.25 : .8, Math.max(0, Math.min(1, x(e)))); }, { passive: false });
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, e.clientX); d = { x: e.clientX, t0: this.t0 }; moved = 0; });
    cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e.clientX);
      if (pts.size === 2) { const [a, b] = [...pts.values()], w = Math.abs(a - b); if (pinch && w) this.zoom(pinch / w, .5); pinch = w; moved = 99; return; }
      const dx = e.clientX - d.x; moved = Math.max(moved, Math.abs(dx)); if (moved > 4) { this.follow = false; this.t0 = Math.max(-this.span * .05, d.t0 - dx / (cv.clientWidth - this.lw - 8) * this.span); this.draw(); } });
    const up = e => { pts.delete(e.pointerId); pinch = 0; if (moved <= 4 && e.type === 'pointerup') { const f = x(e); if (f < 0) return; const t = this.snap(this.t0 + f * this.span); if (e.shiftKey || this.A !== null && this.B === null) this.B = t; else { this.A = t; this.B = null; } this.draw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    new ResizeObserver(() => this.draw()).observe(cv.parentElement);
  }
  snap(t) { let b = t, m = this.span * .012; for (const r of this.rows) for (const n of r.nets) for (const [q] of this.eng?.trace[n] || []) if (Math.abs(q - t) < m) { m = Math.abs(q - t); b = q; } return b; }
  zoom(f, c = .5) { const n = Math.min(Math.max(this.span * f, 40), 400000), t = this.t0 + this.span * c; if (!this.follow) this.t0 = Math.max(-n * .05, t - n * c); this.span = n; this.draw(); }
  fit() { this.follow = false; this.t0 = 0; this.span = Math.max(200, (this.eng?.t || 0) * 1.03); this.draw(); }
  height() { return this.rows.length * 26 + 30; }
  draw() {
    const cv = this.cv, w = cv.clientWidth, h = this.height(), k = devicePixelRatio || 1; if (!w || !this.eng) return;
    cv.style.height = h + 'px'; if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    const g = cv.getContext('2d'), now = this.eng.t; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
    g.font = '600 13px "Segoe UI", system-ui, sans-serif'; const lw = this.lw = Math.min(150, Math.max(54, ...this.rows.map(r => g.measureText(r.name).width + 22))), pw = w - lw - 8;
    if (this.follow) this.t0 = Math.max(0, now - this.span * .92);
    const X = t => lw + (t - this.t0) / this.span * pw, t1 = this.t0 + this.span;
    let st = 10 ** Math.floor(Math.log10(this.span / 4)); if (this.span / st > 16) st *= 5; else if (this.span / st > 8) st *= 2;
    g.lineWidth = 1; g.font = '11px "Cascadia Mono", Consolas, monospace'; g.textAlign = 'center';
    for (let t = Math.ceil(this.t0 / st) * st; t <= t1; t += st) { if (t < 0) continue; g.strokeStyle = '#26343b'; g.beginPath(); g.moveTo(X(t), 20); g.lineTo(X(t), h); g.stroke(); g.fillStyle = '#93a7ad'; g.fillText(ns(t), Math.max(lw + 16, X(t)), 13); }
    this.rows.forEach((r, i) => {
      const y = 25 + i * 26, hi = y + 4, lo = y + 20; g.textAlign = 'left'; g.font = '600 13px "Segoe UI", system-ui, sans-serif'; g.fillStyle = '#dfe8ea';
      const low = r.name[0] === '~', nm = low ? r.name.slice(1) : r.name; g.fillText(nm, 8, y + 17, lw - 14); if (low) { g.strokeStyle = '#dfe8ea'; g.beginPath(); g.moveTo(8, y + 4); g.lineTo(8 + Math.min(lw - 14, g.measureText(nm).width), y + 4); g.stroke(); }
      g.save(); g.beginPath(); g.rect(lw, y - 2, pw + 8, 27); g.clip();
      if (r.bus) { // шина: стойност в 16-ична система
        const ev = [...new Set(r.nets.flatMap(n => (this.eng.trace[n] || []).map(e => e[0])))].sort((a, b) => a - b), at = (n, t) => { let v = 2; for (const e of this.eng.trace[n] || []) { if (e[0] > t) break; v = e[1]; } return v; };
        let a = 0; while (a + 1 < ev.length && ev[a + 1] < this.t0) a++;
        for (let j = a; j < ev.length && ev[j] < t1; j++) { const p = X(ev[j]), q = X(Math.min(ev[j + 1] ?? now, now)); if (q - p < .5) continue; const b = r.nets.map(n => at(n, ev[j])), v = num(b); g.strokeStyle = '#e0b04a'; g.lineWidth = 1.3; const e = Math.min(3, (q - p) / 2); g.beginPath(); g.moveTo(p, y + 12); g.lineTo(p + e, hi); g.lineTo(q - e, hi); g.lineTo(q, y + 12); g.lineTo(q - e, lo); g.lineTo(p + e, lo); g.closePath(); g.stroke(); if (q - p > 14) { g.fillStyle = '#f2d48c'; g.textAlign = 'center'; g.font = '12px "Cascadia Mono", Consolas, monospace'; g.fillText(v === null ? '?' : v.toString(16).toUpperCase(), (Math.max(p, lw) + Math.min(q, w)) / 2, y + 16); } }
      } else {
        const tr = this.eng.trace[r.nets[0]] || []; let a = 0, b = tr.length; while (b - a > 1) { const m = a + b >> 1; tr[m][0] <= this.t0 ? a = m : b = m; }
        const Y = v => v === 1 ? hi : v === 0 ? lo : y + 12; g.lineWidth = 2;
        for (let j = a; j < tr.length && tr[j][0] < t1; j++) { const p = X(tr[j][0]), q = X(Math.min(tr[j + 1]?.[0] ?? now, now)), v = tr[j][1]; g.strokeStyle = ['#5aa9f0', '#ff7a3d', '#c78bf0', '#8b9a9f'][v]; if (v === 1) { g.fillStyle = '#ff7a3d22'; g.fillRect(p, hi, q - p, 16); } g.setLineDash(v === 3 ? [4, 4] : []); g.beginPath(); if (j) { g.moveTo(p, Y(tr[j - 1][1])); g.lineTo(p, Y(v)); } else g.moveTo(p, Y(v)); g.lineTo(q, Y(v)); g.stroke(); g.setLineDash([]); }
      }
      g.restore();
    });
    const line = (t, c, s) => { const x = X(t); if (x < lw || x > w) return; g.strokeStyle = c; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, 16); g.lineTo(x, h); g.stroke(); if (s) { g.fillStyle = c; g.fillRect(x - 8, h - 14, 16, 14); g.fillStyle = '#10191d'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.fillText(s, x, h - 3); } };
    line(now, '#5fd0b5'); if (this.A !== null) line(this.A, '#ffe08a', 'A'); if (this.B !== null) line(this.B, '#9fe3ff', 'B');
    const d = this.A !== null && this.B !== null ? Math.abs(this.B - this.A) : null;
    this.info.textContent = d ? `Δt = ${ns(d)}, 1/Δt = ${hz(1e9 / d)}` : this.A !== null ? `A = ${ns(this.A)}. Кликни още веднъж за курсор B.` : 'Кликни върху диаграмата, за да мериш време.';
  }
}
const ns = t => t >= 1e6 ? +(t / 1e6).toFixed(2) + ' ms' : t >= 1e3 ? +(t / 1e3).toFixed(2) + ' µs' : +t.toFixed(1) + ' ns';
const hz = f => f >= 1e9 ? +(f / 1e9).toFixed(2) + ' GHz' : f >= 1e6 ? +(f / 1e6).toFixed(2) + ' MHz' : f >= 1e3 ? +(f / 1e3).toFixed(2) + ' kHz' : +f.toFixed(1) + ' Hz';
