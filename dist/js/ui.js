/* ui.js — panels, foldable sections, dialogs, toasts, theme, settings. */
(function () {
  'use strict';
  var $ = U.$, esc = U.esc, ic = U.ic;

  // A shared stack for map previews, popout panels and dialog windows.
  var windowLayer = 13000;
  var windowSelector = '.dlg-back,.panel.floating,.report.floating,.pwin,.candidate-widget,.camera-preview:not(.anchored),.map-popup-window,[data-floating-window]';
  function bringToFront(el) {
    if (!el) return;
    var surface = el.closest(windowSelector) || el;
    surface.style.zIndex = String(++windowLayer);
    var index = openDialogs.findIndex(function (d) { return d.el === surface; });
    if (index >= 0) openDialogs.push(openDialogs.splice(index, 1)[0]);
  }
  ['pointerdown', 'focusin'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      var surface = e.target.closest && e.target.closest(windowSelector);
      if (surface) bringToFront(surface);
    }, true);
  });
  // Keep the map's own pixel positioning, but lift its popup outside the map's
  // isolated stacking context so it can be focused above other windows.
  function mapPopup(popup, map) {
    var element = popup.getElement(), container = map.getContainer();
    var layer = U.el('div', 'map-popup-window');
    document.body.appendChild(layer); layer.appendChild(element);
    function position() {
      var rect = container.getBoundingClientRect();
      layer.style.left = rect.left + 'px'; layer.style.top = rect.top + 'px';
      layer.style.width = rect.width + 'px'; layer.style.height = rect.height + 'px';
      layer.hidden = !container.getClientRects().length || !rect.width || !rect.height;
    }
    position(); bringToFront(layer);
    var observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : null;
    if (observer) observer.observe(container);
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    map.on('resize', position);
    function close() {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
      map.off('resize', position); map.off('remove', remove);
      layer.remove();
    }
    function remove() { popup.remove(); }
    popup.on('close', close); map.on('remove', remove);
    return popup;
  }

  // ---------- fold state (survives every re-render & the 1-second refresh) ----------
  var fold = U.lsGet('fold', {});
  function isFolded(key, def) { return fold[key] == null ? !!def : !!fold[key]; }
  function setFolded(key, v) { fold[key] = !!v; U.lsSet('fold', fold); }

  // Build a foldable section. key must be stable.
  function section(key, title, bodyHtml, opts) {
    opts = opts || {};
    var f = isFolded(key, opts.folded);
    var head = '<div class="sec-head" role="button" tabindex="0" aria-expanded="' + (!f) + '">' + ic('chevD', 14, 'chev') +
      (opts.icon ? ic(opts.icon, 14) : '') + '<span>' + esc(title) + '</span>' +
      (opts.count != null ? '<span class="count">' + esc(opts.count) + '</span>' : '') +
      (opts.extra || '') + '</div>';
    if (opts.headerActions) head = '<div class="sec-heading-row">' + head + opts.headerActions + '</div>';
    return '<div class="sec' + (f ? ' folded' : '') + '" data-sec="' + esc(key) + '">' +
      head + '<div class="sec-body">' + bodyHtml + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var h = e.target.closest('.sec-head');
    if (!h || e.target.closest('button, input, select, label')) return;
    var s = h.closest('[data-sec]'), key = s.getAttribute('data-sec');
    var f = !s.classList.contains('folded');
    s.classList.toggle('folded', f);
    h.setAttribute('aria-expanded', String(!f));
    setFolded(key, f);
  });
  document.addEventListener('keydown', function (e) {
    var h = e.target.closest && e.target.closest('.sec-head');
    if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); h.click(); }
  });
  function foldAll(v) {
    U.$$('.sec').forEach(function (s) {
      s.classList.toggle('folded', v);
      setFolded(s.getAttribute('data-sec'), v);
    });
    U.$$('.panel[data-panel]').forEach(function (p) {
      var st = panelState(p.getAttribute('data-panel'));
      st.folded = v; savePanel(p.getAttribute('data-panel'), st); applyPanel(p);
    });
    var cf = $('.casefile');
    if (cf) { cf.classList.toggle('min', v); U.lsSet('cf.min', v); }
    U.emit('fold:all', v);
  }

  // ---------- panels: fold / float / dock / hide ----------
  function panelState(id) { return U.lsGet('panel.' + id, { folded: false, floating: false, hidden: false, left: null, top: null }); }
  function savePanel(id, st) { U.lsSet('panel.' + id, st); }
  function applyPanel(p) {
    var id = p.getAttribute('data-panel'), st = panelState(id);
    if(id==='left'){if(st.w)p.style.setProperty('--map-layers-width',st.w+'px');else p.style.removeProperty('--map-layers-width');}
    p.classList.toggle('folded', !!st.folded && !st.floating);
    p.classList.toggle('floating', !!st.floating);
    p.classList.toggle('hiddenp', !!st.hidden);
    if (st.floating) {
      p.style.left = st.left || (id === 'left' ? '20px' : 'auto');
      p.style.top = st.top || '80px';
      p.style.right = st.left ? 'auto' : (id === 'right' ? '20px' : 'auto');
      bringToFront(p);
    } else { p.style.left = p.style.top = p.style.right = p.style.zIndex = ''; }
    var fb = p.querySelector('[data-pact="float"]');
    if (fb) { fb.innerHTML = ic(st.floating ? 'dock' : 'float', 15); fb.title = st.floating ? 'Dock panel' : 'Float panel'; }
    var fo = p.querySelector('[data-pact="fold"]');
    if (fo) { fo.innerHTML = ic(st.folded ? (id === 'left' ? 'chevR' : 'chevL') : (id === 'left' ? 'chevL' : 'chevR'), 15); fo.title = st.folded ? 'Open panel' : 'Fold panel'; }
    renderRestore();
    setTimeout(function () { U.emit('layout'); }, 0);
  }
  function renderRestore() {
    var bar = $('#restoreBar'); if (!bar) return;
    var html = '';
    U.$$('.panel[data-panel]').forEach(function (p) {
      var id = p.getAttribute('data-panel');
      if (panelState(id).hidden) html += '<button class="btn sm" data-restore="' + id + '">' + ic('eye', 13) + ' Show ' + esc(p.getAttribute('data-name')) + '</button>';
    });
    bar.innerHTML = html;
  }
  function initPanels() {
    U.$$('.panel[data-panel]').forEach(function (p) {
      var id = p.getAttribute('data-panel');
      applyPanel(p);
      if(id==='left'){
        var edge=U.el('div','map-layers-resize');edge.setAttribute('role','separator');edge.setAttribute('aria-orientation','vertical');edge.setAttribute('aria-label','Resize map layers panel');edge.setAttribute('tabindex','0');edge.title='Drag to resize. Double-click to reset width.';p.appendChild(edge);
        function bounds(){var right=document.querySelector('#screen-map .panel.right'),reserved=right&&!right.classList.contains('floating')&&!right.classList.contains('hiddenp')?right.getBoundingClientRect().width:0;return {min:240,max:Math.max(240,Math.min(600,innerWidth-reserved-320))};}
        function width(w){var b=bounds(),next=Math.round(Math.max(b.min,Math.min(b.max,w)));p.style.setProperty('--map-layers-width',next+'px');edge.setAttribute('aria-valuenow',next);edge.setAttribute('aria-valuemin',b.min);edge.setAttribute('aria-valuemax',b.max);return next;}
        edge.setAttribute('aria-valuenow',Math.round(p.getBoundingClientRect().width));
        edge.addEventListener('pointerdown',function(e){if(e.button!==0)return;e.preventDefault();e.stopPropagation();var start=e.clientX,initial=p.getBoundingClientRect().width,current=initial,frame=0;p.classList.add('panel-resizing');edge.setPointerCapture(e.pointerId);
          function move(ev){current=width(initial+ev.clientX-start);if(!frame)frame=requestAnimationFrame(function(){frame=0;U.emit('layout');});}
          function end(){edge.removeEventListener('pointermove',move);edge.removeEventListener('pointerup',end);edge.removeEventListener('pointercancel',end);p.classList.remove('panel-resizing');var st=panelState(id);st.w=current;savePanel(id,st);U.emit('layout');}
          edge.addEventListener('pointermove',move);edge.addEventListener('pointerup',end);edge.addEventListener('pointercancel',end);
        });
        edge.addEventListener('dblclick',function(){var st=panelState(id);delete st.w;savePanel(id,st);applyPanel(p);});
        edge.addEventListener('keydown',function(e){if(['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;e.preventDefault();var b=bounds(),w=p.getBoundingClientRect().width;w=width(e.key==='Home'?b.min:e.key==='End'?b.max:w+(e.key==='ArrowRight'?20:-20));var st=panelState(id);st.w=w;savePanel(id,st);U.emit('layout');});
      }
      p.querySelector('.panel-head').addEventListener('click', function (e) {
        var b = e.target.closest('[data-pact]'); if (!b) return;
        var st = panelState(id), a = b.getAttribute('data-pact');
        if (a === 'fold') st.folded = !st.folded;
        if (a === 'float') { st.floating = !st.floating; st.folded = false; }
        if (a === 'hide') st.hidden = true;
        savePanel(id, st); applyPanel(p);
      });
      U.makeDraggable(p, p.querySelector('.panel-head'), function (pos) {
        var st = panelState(id);
        if (!st.floating) return;
        st.left = pos.left; st.top = pos.top; savePanel(id, st);
      });
    });
    document.addEventListener('click', function (e) {
      var r = e.target.closest('[data-restore]'); if (!r) return;
      var id = r.getAttribute('data-restore'), st = panelState(id);
      st.hidden = false; savePanel(id, st); applyPanel($('.panel[data-panel="' + id + '"]'));
    });
  }

  // ---------- dialogs (z-index 9500) ----------
  var openDialogs = [];
  function dialog(opts) {
    var back = U.el('div', 'dlg-back');
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', opts.movable ? 'false' : 'true');
    if (opts.movable) back.classList.add('window-back');
    back.innerHTML = '<div class="dlg ' + (opts.size || '') + '">' +
      '<div class="dlg-head">' + (opts.icon ? ic(opts.icon, 18) : '') + '<h3>' + esc(opts.title) + '</h3>' + (opts.headExtra || '') +
      '<button class="iconbtn" data-close title="Close (Esc)">' + ic('x', 16) + '</button></div>' +
      '<div class="dlg-body">' + (opts.body || '') + '</div>' +
      (opts.foot ? '<div class="dlg-foot">' + opts.foot + '</div>' : '') + '</div>';
    document.body.appendChild(back);
    var api = {
      el: back, body: back.querySelector('.dlg-body'),
      close: function (result) {
        if (!back.parentNode) return;
        back.parentNode.removeChild(back);
        openDialogs = openDialogs.filter(function (d) { return d !== api; });
        if (opts.onClose) opts.onClose(result);
      }
    };
    back.addEventListener('mousedown', function (e) { if (e.target === back) api.close(); });
    back.querySelector('[data-close]').addEventListener('click', function () { api.close(); });
    if (opts.movable) {
      var box=back.querySelector('.dlg'), head=back.querySelector('.dlg-head');
      head.classList.add('movable-head');head.title='Drag to move this window';
      head.addEventListener('pointerdown',function(e){
        if(e.target.closest('button,input,select,textarea'))return;
        var r=box.getBoundingClientRect();box.style.position='fixed';box.style.margin='0';
        box.style.left=r.left+'px';box.style.top=r.top+'px';box.style.width=r.width+'px';
      });
      U.makeDraggable(box,head,function(){
        var r=box.getBoundingClientRect();box.style.left=Math.max(0,Math.min(r.left,window.innerWidth-r.width))+'px';
        box.style.top=Math.max(0,Math.min(r.top,window.innerHeight-r.height))+'px';
      });
    }
    openDialogs.push(api);
    bringToFront(back);
    var first = back.querySelector('input, textarea, select');
    if (first) setTimeout(function () { first.focus(); }, 30);
    return api;
  }
  function topDialog() { return openDialogs[openDialogs.length - 1] || null; }

  // Text prompt. Resolves to string, or null if cancelled. Cancel => caller saves nothing.
  function prompt(title, label, def, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var done = false;
      var d = dialog({
        title: title, icon: opts.icon || 'text',
        body: '<div class="field"><label>' + esc(label) + '</label>' +
          (opts.multiline ? '<textarea data-in>' + esc(def || '') + '</textarea>' : '<input data-in value="' + esc(def || '') + '">') +
          '</div>' + (opts.help ? '<div class="note-box">' + opts.help + '</div>' : ''),
        foot: '<button class="btn" data-cancel>Cancel</button><button class="btn primary" data-ok>' + esc(opts.ok || 'Save') + '</button>',
        onClose: function () { if (!done) { done = true; resolve(null); } }
      });
      var inp = d.el.querySelector('[data-in]');
      function ok() {
        var v = inp.value.trim();
        if (opts.minLen && v.length < opts.minLen) { toast('Please write at least ' + opts.minLen + ' characters.'); inp.focus(); return; }
        if (!v) { inp.focus(); return; }
        done = true; d.close(); resolve(v);
      }
      d.el.querySelector('[data-ok]').addEventListener('click', ok);
      d.el.querySelector('[data-cancel]').addEventListener('click', function () { d.close(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !opts.multiline) { e.preventDefault(); ok(); } });
    });
  }

  // At most 3 toasts on screen. A toast with a "group" key replaces the previous one of the same group.
  function toast(msg, group) {
    var box = $('#toasts');
    if (group) { var old = box.querySelector('[data-group="' + group + '"]'); if (old) old.parentNode.removeChild(old); }
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    var t = U.el('div', 'toast', esc(msg));
    if (group) t.setAttribute('data-group', group);
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3200);
  }

  // ---------- theme / text size / motion ----------
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    U.lsSet('theme', t);
    var b = $('#themeBtn'); if (b) b.innerHTML = '<span>Appearance</span><span>' + (t === 'dark' ? 'Dark' : 'Light') + ' ' + ic(t === 'dark' ? 'sun' : 'moon', 16) + '</span>';
    U.emit('theme', t);
  }
  function theme() { return document.documentElement.getAttribute('data-theme') || 'dark'; }
  function applyText(small) {
    document.documentElement.classList.toggle('text-small', !!small);
    U.lsSet('textSmall', !!small);
  }
  function applyMotion() {
    document.documentElement.classList.toggle('reduce', U.lessMotion());
  }

  // ---------- "No security" explanation ----------
  function showNoSecurity() {
    dialog({
      title: 'No login. No security.', icon: 'lock', size: 'mid',
      body: '<div class="note-box warn">There is no login, no user accounts and no access control of any kind. ' +
        'Anyone can open this page, read all of its code and data, and change the data. Nothing here is protected or encrypted, and nothing pretends to be.</div>' +
        '<p>Do not enter real personal information.</p>' +
        '<p class="muted">Data: ' + esc(Store.note()) + '</p>'
    });
  }

  // ---------- Settings ----------
  function showSettings() {
    var bm = Basemap.config();
    var d = dialog({
      title: 'Settings', icon: 'settings', size: 'mid',
      body:
        '<div class="note-box" style="margin-bottom:10px">The 2D map uses OpenStreetMap and the 3D map uses OpenFreeMap. Both work without an API key.</div>' +
        '<div class="sub-h">Basemap provider</div>' +
        '<div class="note-box" style="margin-bottom:10px">Choose OpenStreetMap for the key-free map, or add a key for another provider. Keys are saved in this browser.</div>' +
        '<div class="field"><label>Provider</label><select data-prov>' +
        Basemap.providers().map(function (p) { return '<option value="' + p.id + '"' + (p.id === bm.provider ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>API key</label><input data-key value="' + esc(bm.key || '') + '" placeholder="Paste your key"></div>' +
        '<div class="sub-h">Display</div>' +
        '<label class="sw" style="margin-bottom:6px"><input type="checkbox" data-small' + (document.documentElement.classList.contains('text-small') ? ' checked' : '') + '><span class="knob"></span>Smaller text (13px)</label>' +
        '<label class="sw"><input type="checkbox" data-motion' + (U.lessMotion() ? ' checked' : '') + '><span class="knob"></span>Less motion (stops moving markers and animations)</label>' +
        '<div class="sub-h">Data</div>' +
        '<div class="note-box" style="margin-bottom:8px">' + esc(Store.note()) + '<br>The preview data and the live website data are two separate stores and never sync. If the live site looks empty, nothing is lost: export here and import there. Import only adds rows — it never deletes.</div>' +
        '<div class="pop-row"><button class="btn" data-exp>' + ic('download', 14) + ' Export all data (JSON)</button>' +
        '<label class="btn">' + ic('upload', 14) + ' Import data (JSON)<input type="file" accept=".json,application/json" data-imp hidden></label></div>',
      foot: '<button class="btn" data-close2>Close</button><button class="btn primary" data-save>Save</button>'
    });
    d.el.querySelector('[data-close2]').onclick = function () { d.close(); };
    d.el.querySelector('[data-save]').onclick = function () {
      Basemap.setConfig({ provider: d.el.querySelector('[data-prov]').value, key: d.el.querySelector('[data-key]').value.trim() });
      applyText(d.el.querySelector('[data-small]').checked);
      U.lsSet('lessMotion', d.el.querySelector('[data-motion]').checked);
      applyMotion(); U.emit('motion');
      d.close(); toast('Settings saved');
    };
    d.el.querySelector('[data-exp]').onclick = function () {
      download('sg-control-room-data.json', JSON.stringify(Store.exportAll(), null, 2), 'application/json');
    };
    d.el.querySelector('[data-imp]').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try { var n = Store.importAll(JSON.parse(r.result)); toast('Imported ' + n + ' new rows'); U.emit('data'); }
        catch (err) { toast('Import failed: ' + err.message); }
      };
      r.readAsText(f);
    };
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.parentNode.removeChild(a); }, 500);
  }

  function sevBadge(s) {
    var level = String(s || '').toLowerCase();
    var tone = {critical:'red', high:'yellow', medium:'yellow', low:'green'}[level] || 'neutral';
    var label = s || 'Severity not recorded';
    return '<span class="severity-triangle severity-'+tone+'" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+ic('alert',18)+'</span>';
  }
  function statusBadge(s) {
    var cls = { 'Live': 'live', 'At scene': 'ok', 'Available': 'ok', 'Online': 'ok', 'Searching': 'warn', 'En route': 'warn', 'Cordon': 'warn',
      'Engaged': 'bad', 'Recorded': 'outline', 'Offline': 'bad', 'Degraded': 'warn', 'Active': 'bad', 'Pending': 'warn', 'Closed': 'outline', 'Done': 'ok' }[s] || 'outline';
    return '<span class="badge ' + cls + '">' + esc(s) + '</span>';
  }
  var UNIT_ICON = { frc: 'car', patrol: 'car', k9: 'dog', bike: 'bike', foot: 'policeman' };
  var UNIT_KIND = { frc: 'Fast Response Car', patrol: 'Patrol car', k9: 'K9 unit', bike: 'Motorcycle', foot: 'Foot patrol' };
  Object.assign(UNIT_ICON,{"ert": "policeman", "irt": "policeman", "tl": "policeman", "htuav": "unit-drone", "trs": "policeman", "cnu": "unit-headset", "soc": "unit-helmet", "gc": "policeman", "apd": "policeman", "tp": "bike", "grf": "policeman", "cpc": "unit-boat", "pib": "unit-boat", "cmd": "unit-boat", "amb": "ambulance", "ambulance": "ambulance", "pl": "car", "rt": "car", "fb": "unit-boat", "lfav": "car", "hmv": "car"});
  Object.assign(UNIT_KIND,{"ert": "ERT", "irt": "IRT", "tl": "TL", "htuav": "HTUAV Drone", "trs": "TRS", "cnu": "CNU", "soc": "SOC", "gc": "GC", "apd": "APD", "tp": "TP", "grf": "GRF", "cpc": "CPC", "pib": "PIB", "cmd": "CMD", "amb": "Ambulance", "ambulance": "Ambulance", "pl": "PL", "rt": "RT", "fb": "FB", "lfav": "LFAV", "hmv": "HMV"});

  function showPanel(id) {
    var panel = $('.panel[data-panel="' + id + '"]');
    if (!panel) return;
    var state = panelState(id);
    if (!state.folded && !state.hidden) return;
    state.folded = false;
    state.hidden = false;
    savePanel(id, state);
    applyPanel(panel);
    U.emit('layout');
  }

  window.UI = {
    showPanel: showPanel,
    bringToFront: bringToFront, mapPopup: mapPopup,
    section: section, isFolded: isFolded, setFolded: setFolded, foldAll: foldAll,
    initPanels: initPanels, dialog: dialog, topDialog: topDialog, prompt: prompt, toast: toast,
    applyTheme: applyTheme, theme: theme, applyText: applyText, applyMotion: applyMotion,
    showNoSecurity: showNoSecurity, showSettings: showSettings, download: download,
    sevBadge: sevBadge, statusBadge: statusBadge, UNIT_ICON: UNIT_ICON, UNIT_KIND: UNIT_KIND
  };
})();
