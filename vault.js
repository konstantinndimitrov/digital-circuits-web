// Сканираните страници. Локално са обикновени файлове в img/.
// В уеб версията (window.WEB) са шифровани в enc/ и се отварят с парола от настройките.
const Vault = (() => {
  const WEB = !!window.WEB, cache = new Map(); let key = null, meta = null;
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const open = async (k, name, buf) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12), additionalData: new TextEncoder().encode(name) }, k, buf.slice(12));
  // Ключът се пази в IndexedDB и не може да бъде изнесен. Самата парола не се пази никъде.
  const db = (mode, f) => new Promise((ok, no) => { const r = indexedDB.open('digital-circuits', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('k', mode), q = f(t.objectStore('k')); t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = () => no(t.error); }; });
  const load = async () => meta ||= await fetch('enc/meta.json', { cache: 'no-cache' }).then(r => { if (r.status === 404) throw Error('none'); if (!r.ok) throw Error('net'); return r.json(); });
  const check = async k => { const m = await load(); try { await open(k, 'check', un64(m.check)); return true; } catch { return false; } };
  const url = name => { if (!cache.has(name)) { const p = fetch('enc/' + name + '.bin').then(r => { if (!r.ok) throw Error('net'); return r.arrayBuffer(); }).then(b => open(key, name, new Uint8Array(b))).then(b => URL.createObjectURL(new Blob([b], { type: name.endsWith('png') ? 'image/png' : 'image/jpeg' }))); cache.set(name, p); p.catch(() => cache.delete(name)); } return cache.get(name); };
  const fill = async img => { const n = img.dataset.enc; if (!n || !key) return; try { const u = await url(n); if (img.dataset.enc === n) img.src = u; } catch { img.alt = 'Страницата не се зареди. Провери връзката и опитай пак.'; } };
  if (WEB) new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches('[data-enc]')) fill(n); n.querySelectorAll('[data-enc]').forEach(fill); } }).observe(document, { childList: true, subtree: true });
  return {
    WEB, get locked() { return WEB && !key; },
    attr: name => WEB ? `data-enc="${name}"` : `src="img/${name}"`,
    set(img, name) { if (!WEB) { img.src = 'img/' + name; return; } img.removeAttribute('src'); img.dataset.enc = name; fill(img); },
    lock: text => `<button class="lock" data-unlock><b>${text}</b><span>Включи учебника от настройките</span></button>`,
    async restore() { if (!WEB) return; try { const k = await db('readonly', s => s.get('key')); if (k && await check(k)) key = k; } catch {} },
    async unlock(pass, keep) {
      const m = await load(), raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
      const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(m.salt), iterations: m.iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      if (!await check(k)) return false;
      key = k; if (keep) await db('readwrite', s => s.put(k, 'key')).catch(() => {}); return true;
    },
    async off() { key = null; for (const p of cache.values()) p.then(URL.revokeObjectURL, () => {}); cache.clear(); await db('readwrite', s => s.delete('key')).catch(() => {}); }
  };
})();
