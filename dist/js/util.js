/* util.js — shared helpers: DOM, time, icons, persistence.
   NOTE: There is no login and no security in this demo. Everything here is readable by anyone. */
(function () {
  'use strict';

  // ---------- persistence (localStorage, safe) ----------
  var LS_PREFIX = 'sgcr.';
  function lsGet(key, fallback) {
    try {
      var v = localStorage.getItem(LS_PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(LS_PREFIX + key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  // ---------- DOM ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  // ---------- time ----------
  // Stored offsets look like "T-42m", "T+3m", "T-2h", "T-1d", "T-90s".
  var NOW_BASE = Date.now();
  function parseT(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v;
    var m = /^T([+-])(\d+(?:\.\d+)?)([smhd])$/.exec(String(v).trim());
    if (m) {
      var n = parseFloat(m[2]);
      var mult = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[3]];
      return NOW_BASE + (m[1] === '-' ? -1 : 1) * n * mult;
    }
    var t = Date.parse(v);
    return isNaN(t) ? null : t;
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function hhmm(t) { return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t)); }
  function hhmmss(t) { return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(t)); }
  function ago(t) {
    if (t == null) return '—';
    var s = Math.round((Date.now() - t) / 1000);
    var fut = s < 0; s = Math.abs(s);
    var out;
    if (s < 60) out = s + 's';
    else if (s < 3600) out = Math.floor(s / 60) + 'm';
    else if (s < 86400) out = Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
    else out = Math.floor(s / 86400) + 'd';
    return fut ? 'in ' + out : out + ' ago';
  }
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ---------- geo ----------
  function distM(a, b) {
    var R = 6371000, toR = Math.PI / 180;
    var dLat = (b[0] - a[0]) * toR, dLng = (b[1] - a[1]) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function fmtDist(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km'; }

  // ---------- icons (simple line SVGs, 1.5 stroke) ----------
  var P = {
    dog: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M1 23H13.3C14.4 20.6 15 18.8 14.6 16.1L9.6 13 8.8 13.9 1 18.7ZM10 12.3 13.1 8C13.5 5.7 14 3.6 15.1 1.8Q15.4 1.3 15.7 2L16.7 5.4 17.3 5.2 18.5 2Q18.8 1.6 18.7 2.6L18.6 5.5Q20.6 6.1 20.7 7.7L23 9.1Q23.6 9.5 22.5 10.9 21.8 11.7 20.3 11.5L18 11.3Q16.8 11.4 15.1 15ZM15.3 3.4Q14.3 5.4 14.5 6.3 15.1 7.4 15.7 6.2 16 5.6 15.3 3.4ZM18.5 7.7Q19.6 7 19.8 7.8 19.8 8.5 18.5 7.7Z"/>',

    'unit-star':'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
    'unit-helmet':'<path d="M3 12a9 9 0 0 1 18 0v6h-6v-5H3z"/><path d="M4 14v5h7M16 19v3"/>',
    'unit-crossed':'<path d="m3 3 15 15M21 3 6 18M3 16l5 5M16 21l5-5M3 3l1 5 4-4zM21 3l-1 5-4-4z"/>',
    'unit-plane':'<path d="m12 2 2 8 8 5v3l-8-2v4l2 2H8l2-2v-4l-8 2v-3l8-5z"/>',
    'unit-boat':'<path d="m4 13 8-3 8 3-3 6H7zM8 11V6h8v5M12 6V3M12 10v7M3 21l3-1 3 1 3-1 3 1 3-1 3 1"/>',
    'unit-bus':'<rect x="4" y="3" width="16" height="16" rx="3"/><path d="M4 7h16M12 7v6M4 13h16M7 19v3M17 19v3"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/>',
    'unit-headset':'<path d="M5 11a7 7 0 0 1 14 0M19 18v2a1 1 0 0 1-1 1h-4"/><rect x="3" y="10" width="4" height="8" rx="1"/><rect x="17" y="10" width="4" height="8" rx="1"/>',
    'unit-drone':'<circle cx="4" cy="4" r="3"/><circle cx="20" cy="4" r="3"/><circle cx="4" cy="20" r="3"/><circle cx="20" cy="20" r="3"/><rect x="8" y="8" width="8" height="8" rx="2"/><path d="m6 6 3 3m9-3-3 3M6 18l3-3m9 3-3-3"/>',
    'unit-flame':'<path d="M12 2c2 5-3 6-1 10 1-2 3-3 4-5 4 4 6 7 4 11-3 7-14 5-14-2 0-4 4-5 7-14z"/>',
    'unit-gate':'<path d="M2 22V9h4v13M18 22V9h4v13M6 12h12M6 8h12M9 12v10M15 12v10M2 9l10-7 10 7"/>',

    policeman: '<path d="m5 5 7-3 7 3-1 3H6z"/><path d="M6 8h12M8 10a4 4 0 0 0 8 0"/><path d="M4 21v-2c0-3 3-5 8-5s8 2 8 5v2M9 15l3 3 3-3M12 18v3"/><rect x="16" y="17" width="2" height="2" rx=".4"/>',
    ambulance: '<path d="M3 17V7h11v11M14 10h4l3 5v3h-1M3 18h1M8 18h7M17 12h2"/><path d="M8 10v5M5.5 12.5h5"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',

    alert: '<path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
    phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    car: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6.7 3.5h10.6c1 0 1.6.5 2 1.4l2 4.8 1 .5v8.3H1.7v-8.3l1-.5 2-4.8c.4-.9 1-1.4 2-1.4ZM6.5 5l-1.7 4.3h14.4L17.5 5h-11ZM3.5 12v2.3l4 .7v-2.1l-4-.9Zm17 0-4 .9V15l4-.7V12Zm-11 2 .7 1.8h3.6l.7-1.8h-5Z"/><path fill="currentColor" stroke="none" d="M2.2 19h3.1v2H2.2zm16.5 0h3.1v2h-3.1zM.5 7.5h2.7v2H.5zm20.3 0h2.7v2h-2.7z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    paw: '<circle cx="12" cy="15" r="4"/><circle cx="6" cy="9" r="2"/><circle cx="10" cy="5.5" r="2"/><circle cx="14" cy="5.5" r="2"/><circle cx="18" cy="9" r="2"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7"/><path d="M9 6h3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5.5 7-5.5s6.2 2 7 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.8c2 .7 3.4 2.5 4 5.2"/>',
    camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3"/>',
    cctv: '<path d="M3 8l13-4 2 6-13 4z"/><path d="M8 13l1 4H4"/><path d="M4 14v6"/>',
    pin: '<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevD: '<path d="m6 9 6 6 6-6"/>',
    chevR: '<path d="m9 6 6 6-6 6"/>',
    chevL: '<path d="m15 6-6 6 6 6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
    eraser: '<path d="M8 20h12"/><path d="m4 15 9-9 6 6-7 7H8z"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>',
    upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M4 4h16"/>',
    cube: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5"/><path d="M12 12v10"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
    building: '<rect x="5" y="3" width="14" height="18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/><path d="M9 13h7M9 17h7"/>',
    shirt: '<path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c-.6 3-7.4 3-8 0Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    eyeOff: '<path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.8 5.3A11 11 0 0 1 12 5c6 0 10 7 10 7a15 15 0 0 1-2.6 3.2M6 6.7A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.3-1"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    report: '<path d="M5 3h14v18H5z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
    move: '<path d="M12 2v20M2 12h20"/><path d="m9 5 3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
    dock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    float: '<rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 3h13v13"/>',
    fold: '<path d="m7 15 5-5 5 5"/>',
    poly: '<path d="m12 3 9 7-4 11H7L3 10z"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    arrow: '<path d="M4 20 20 4"/><path d="M10 4h10v10"/>',
    straightLine: '<path d="M4 19L20 5"/>',
    route: '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 19h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6"/>',
    pen: '<path d="M4 20c4-1 4-7 8-8s4 4 8 2"/>',
    pencil: '<path d="m15.5 5.5 3 3M4 20l4.75-1 11.5-11.5a2.12 2.12 0 0 0-3-3L5.75 16 4 20z"/>',
    text: '<path d="M5 5h14M12 5v15"/>',
    incidentLocation: '<path d="M12 3 2 21h20z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
    hazard: '<path d="M12 3 2 21h20z"/><path d="M12 10v4M12 17h.01"/>',
    evidence: '<rect x="5" y="4" width="14" height="17" rx="1"/><path d="M9 2h6v4H9z"/><path d="m9 13 2 2 4-4"/>',
    note: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4"/>',
    cordon: '<rect x="3" y="3" width="18" height="18" rx="1" stroke-dasharray="3 2.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    radio: '<path d="M4 9h16v12H4z"/><path d="m6 9 12-6"/><circle cx="9" cy="15" r="2"/><path d="M14 13h4M14 17h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    rec: '<circle cx="12" cy="12" r="6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m3 18 6-5 4 3 3-2 5 4"/>',
    hospital: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 7v10M7 12h10"/>',
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14"/><path d="m8 21 2-4M16 21l-2-4"/>',
    gate: '<path d="M3 21V8l9-5 9 5v13"/><path d="M8 21v-7h8v7"/>'
  };
  function ic(name, size, extra) {
    var s = size || 16;
    return '<svg class="ic ' + (extra || '') + '" width="' + s + '" height="' + s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (P[name] || P.info) + '</svg>';
  }

  // ---------- events (tiny bus) ----------
  var handlers = {};
  function on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); }
  function emit(evt, data) { (handlers[evt] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); }

  // ---------- motion ----------
  function lessMotion() {
    if (lsGet('lessMotion', null) === true) return true;
    if (lsGet('lessMotion', null) === false) return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Leaflet measures its container once, at creation. If the container is hidden or has no
     size at that moment, the map thinks it is 0 x 0 — tiles are never requested and marker
     positions drift when you pan. This keeps every map properly measured. */
  function keepSized(map) {
    if (!map || (!map.invalidateSize && !map.resize)) return;
    var fix = function () { try { if (map.invalidateSize) map.invalidateSize(false); else map.resize(); } catch (e) {} };
    [0, 60, 220, 600, 1200].forEach(function (ms) { setTimeout(fix, ms); });
    if (window.ResizeObserver) { try { new ResizeObserver(fix).observe(map.getContainer()); } catch (e) {} }
    window.addEventListener('resize', fix);
    window.addEventListener('orientationchange', fix);
    U.on('layout', fix);
  }

  // ---------- draggable helper ----------
  function makeDraggable(box, handle, onEnd) {
    handle.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, input, select, textarea')) return;
      e.preventDefault();
      var r = box.getBoundingClientRect();
      var parentR = box.offsetParent ? box.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
      var ox = e.clientX - r.left, oy = e.clientY - r.top;
      function mv(ev) {
        box.style.left = Math.max(0, ev.clientX - ox - parentR.left) + 'px';
        box.style.top = Math.max(0, ev.clientY - oy - parentR.top) + 'px';
        box.style.right = 'auto'; box.style.bottom = 'auto';
      }
      function up() {
        document.removeEventListener('pointermove', mv);
        document.removeEventListener('pointerup', up);
        if (onEnd) onEnd({ left: box.style.left, top: box.style.top });
      }
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
    });
  }

  window.U = {
    lsGet: lsGet, lsSet: lsSet, $: $, $$: $$, esc: esc, el: el,
    parseT: parseT, hhmm: hhmm, hhmmss: hhmmss, ago: ago, uid: uid, pad: pad,
    distM: distM, fmtDist: fmtDist, ic: ic, on: on, emit: emit,
    lessMotion: lessMotion, makeDraggable: makeDraggable, keepSized: keepSized
  };
})();
