/* situation.js — Screen 2: SITUATION.
   1) A LIST of the critical cases first (sorted by seriousness, then time).
   2) Click one and it opens the situation picture for that specific case.
   Only cases passing Rules.isSerious (Critical or High) get a report — the same rule as the MAP.
   Case facts live in the report column, never under the map.
   RESOURCES box: tabs UNITS / BODY CAMS / ROAD CAMS. Movable, can be made small, or closed.
   CASE MAP SHAPES: the case map is a 3D MapLibre map, not Leaflet. Its shapes (area, route,
   cordon ring) and its pins both come from the ONE shared "annotations" list and are refreshed
   on every change, so a shape drawn on the MAP screen shows up here straight away and a shape
   erased there disappears. A cordon is a centre Point + radius in metres: Leaflet can draw that
   as a real circle, MapLibre cannot, so `cordonRing` builds the same ring by hand. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  var view = U.lsGet('sitView', 'list');       // 'list' | 'detail'
  var curId = U.lsGet('sitCase', null);
  var incidentQuery='';
  var showAllIncidents = false;
  var severityFilter='all';
  if(['all','Critical','High','Medium','Low'].indexOf(severityFilter)<0)severityFilter='all';
  var listFilter = U.lsGet('sitFilter', 'all');   // 'open' | 'all' | 'critical'
  if(!U.lsGet('incidentList104',false)){listFilter='all';U.lsSet('sitFilter','all');U.lsSet('incidentList104',true);}
  var mini = null, miniGroups = {}, miniDraw = null, bodyCleanup = null;

  var sitResourceFilter=Object.assign({scope:'incident',division:'all',kind:'all',status:'all'},U.lsGet('sitResourceFilter',{}));
  function sitUnitVisible(u,inc){return OperationalFilters.unit(u,'sit')&&(sitResourceFilter.scope==='all'||u.incident_id===inc.id||u.home_incident_id===inc.id);}
  var MINI_LAYERS = [
    { id: 'incident', name: 'Incident', color: '#FF4D5E' },
    { id: 'units', name: 'Units', color: '#60A5FA' },
    { id: 'calls', name: 'Calls', color: '#A78BFA' },
    { id: 'sightings', name: 'Suspect seen', color: '#FF4D5E' },
    { id: 'footagestills', name: 'POI images', color: '#60A5FA' },
    { id: 'cameras', name: 'Cameras', color: '#22D3EE' },
    { id: 'potentialroute', name: 'Potential route', color: '#FFB020' },
    { id: 'guesses', name: 'Possible places', color: '#FFB020' },
    { id: 'worship', name: 'Places of worship', color: '#F2D16B' },
    { id: 'markings', name: 'Markings', color: '#A1A1AA' }
  ];
  var miniOn = U.lsGet('miniLayers', {});
  // Restore image annotations once after separating the views, then honour toggles.
  if(!U.lsGet('sitImagesRestored93',false)){miniOn.footagestills=true;U.lsSet('miniLayers',miniOn);U.lsSet('sitImagesRestored93',true);}
  var showTags=U.lsGet('situationMapTags',true);
  MINI_LAYERS.forEach(function (l) { if (miniOn[l.id] == null) miniOn[l.id] = true; });
  if(miniOn.roadcams==null)miniOn.roadcams=miniOn.cameras!==false;
  MapView.LAYERS.forEach(function(l){if(miniOn[l.id]==null)miniOn[l.id]=l.def;});
  if(miniOn.bodycams==null)miniOn.bodycams=miniOn.cameras!==false;
  var cfTab = U.lsGet('cf.tab', 'units');

  function seriousAll() { return Rules.sortIncidents(Store.where('incidents', Rules.isSerious)); }
  function filtered() {
    var l = Rules.sortIncidents(Store.all('incidents'));
    if (listFilter === 'critical') l = l.filter(function (i) { return i.severity === 'Critical'; });
    else if(listFilter==='closed')l=l.filter(function(i){return i.status==='Closed';});
    else if (listFilter === 'open') l = l.filter(function (i) { return i.status !== 'Closed'; });
    if(severityFilter!=='all')l=l.filter(function(i){return i.severity===severityFilter;});
    var query=incidentQuery.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(query)l=l.filter(function(i){return String(i.id).toUpperCase().replace(/[^A-Z0-9]/g,'').indexOf(query)>=0;});
    return l;
  }
  function countsOf(inc) {
    return {
      units: Store.where('units', function (u) { return u.incident_id === inc.id; }).length,
      calls: Store.where('calls', function (c) { return c.incident_id === inc.id; }).length,
      body: Cams.bodycamsFor(inc.id).length,
      road: Cams.roadcamsFor(inc.id).length,
      sight: inc.poi_id ? Store.where('sightings', function (s) { return s.poi_id === inc.poi_id; }).length : 0
    };
  }

  function sitLayerControls(){
    var coverage='';
    return '<div class="map-layer-controls situation-layer-controls">'+OperationalFilters.html('sit',{on:miniOn,incidentId:curId,allResources:sitResourceFilter.scope==='all',coverage:coverage,layers:[['incident','Incident'],['calls','Calls'],['units','Resources'],['sightings','Suspect seen'],['footagestills','POI images'],['roadcams','Road cameras'],['bodycams','Body cameras'],['potentialroute','Potential route'],['guesses','Possible places']],display:[['incidentNumbers','Incident numbers'],['incidentTypes','Incident types'],['markings','Annotations'],['highrisk','High-risk sites'],['highrise','High-rise'],['buildings3d','3D buildings']]})+'</div>';
  }
  function renderSitLayers(){var panel=U.$('#sitLayersBody');if(!panel)return;var y=panel.scrollTop;panel.innerHTML=sitLayerControls();panel.scrollTop=y;}
  function initSitLayersPanel(){
    var panel=U.$('#sitLayersPanel'),handle=U.$('#sitLayersHandle'),body=U.$('#sitDetail'),button=panel.querySelector('[data-sit-layers-float]');
    var state=Object.assign({floating:false,left:24,top:90},U.lsGet('sit.layers.panel.v218',{}));
    if(!U.lsGet('sit.layers.size.v182',false)){state.w=(U.lsGet('panel.left',{})||{}).w||320;U.lsSet('sit.layers.panel.v218',state);U.lsSet('sit.layers.size.v182',true);}
    function save(){U.lsSet('sit.layers.panel.v218',state);}
    function apply(){body.style.setProperty('--sit-layers-width',(state.w||320)+'px');panel.style.setProperty('--sit-layers-width',(state.w||320)+'px');panel.classList.toggle('sit-layers-floating',state.floating);body.classList.toggle('layers-out',state.floating);panel.style.left=state.floating?Math.max(0,Math.min(innerWidth-(state.w||320),state.left))+'px':'';panel.style.top=state.floating?Math.max(0,Math.min(innerHeight-80,state.top))+'px':'';button.innerHTML=ic(state.floating?'dock':'float',15);button.title=state.floating?'Dock map layers on left':'Pop out map layers';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(state.floating));if(state.floating)UI.bringToFront(panel);U.emit('layout');}
    button.addEventListener('click',function(){state.floating=!state.floating;save();apply();});
    var edge=U.el('div','map-layers-resize sit-layers-resize');edge.setAttribute('role','separator');edge.setAttribute('aria-label','Resize map layers panel');edge.setAttribute('aria-orientation','vertical');edge.setAttribute('tabindex','0');edge.setAttribute('aria-valuenow',state.w||320);edge.title='Drag to resize. Double-click to reset width.';panel.appendChild(edge);
    function resizeWidth(w){var report=U.$('#report'),reserved=report&&!report.classList.contains('floating')?report.getBoundingClientRect().width:0,max=Math.max(220,Math.min(600,innerWidth-reserved-300));state.w=Math.round(Math.max(220,Math.min(max,w)));edge.setAttribute('aria-valuenow',state.w);edge.setAttribute('aria-valuemin',220);edge.setAttribute('aria-valuemax',max);apply();}
    edge.addEventListener('pointerdown',function(e){if(e.button!==0)return;e.preventDefault();e.stopPropagation();var x=e.clientX,w=panel.getBoundingClientRect().width;edge.setPointerCapture(e.pointerId);panel.classList.add('panel-resizing');function move(ev){resizeWidth(w+ev.clientX-x);}function end(){edge.removeEventListener('pointermove',move);edge.removeEventListener('pointerup',end);edge.removeEventListener('pointercancel',end);panel.classList.remove('panel-resizing');save();U.emit('layout');}edge.addEventListener('pointermove',move);edge.addEventListener('pointerup',end);edge.addEventListener('pointercancel',end);});
    edge.addEventListener('dblclick',function(){delete state.w;save();apply();});
    edge.addEventListener('keydown',function(e){if(['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;e.preventDefault();resizeWidth(e.key==='Home'?220:e.key==='End'?600:panel.getBoundingClientRect().width+(e.key==='ArrowRight'?20:-20));save();});

    handle.addEventListener('pointerdown',function(e){if(e.button!==0||e.target.closest('button'))return;e.preventDefault();var rect=panel.getBoundingClientRect(),x=e.clientX,y=e.clientY,moving=false;handle.setPointerCapture(e.pointerId);
      function move(ev){if(!moving&&Math.hypot(ev.clientX-x,ev.clientY-y)<5)return;if(!moving){moving=true;state.floating=true;state.left=rect.left;state.top=rect.top;apply();}state.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,rect.left+ev.clientX-x));state.top=Math.max(0,Math.min(innerHeight-60,rect.top+ev.clientY-y));panel.style.left=state.left+'px';panel.style.top=state.top+'px';}
      function end(){handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);if(moving)save();}
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
    });
    handle.addEventListener('keydown',function(e){if(e.target!==handle)return;if(e.key==='Enter'){state.floating=!state.floating;save();apply();return;}if(state.floating&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)>=0){e.preventDefault();state.left+=e.key==='ArrowLeft'?-20:e.key==='ArrowRight'?20:0;state.top+=e.key==='ArrowUp'?-20:e.key==='ArrowDown'?20:0;save();apply();}});
    panel.addEventListener('pointerdown',function(){if(state.floating)UI.bringToFront(panel);});window.addEventListener('resize',apply);apply();
  }
  // ---------- list view ----------
  function hasOpsPlan(inc){
    if(inc.has_ops_plan!=null)return inc.has_ops_plan===true||inc.has_ops_plan==='true'||inc.has_ops_plan===1||inc.has_ops_plan==='1';
    if(inc.ops_plan_id)return true;
    var plan=inc.ops_plan;
    if(typeof plan==='string'){var value=plan.trim();return !!value&&!/^(none|false|null|not available)$/i.test(value);}
    return !!plan&&typeof plan==='object'&&Object.keys(plan).length>0;
  }
  function incidentRow(inc){
    var closed=inc.status==='Closed',plan=hasOpsPlan(inc);
    var description=inc.description||inc.summary||inc.title||'';
    return '<tr data-open-case="'+esc(inc.id)+'" title="'+esc(description)+'"><td><button class="incident-row-open" data-open-case="'+esc(inc.id)+'" title="'+esc(description)+'"><b class="mono">'+esc(inc.id)+'</b></button></td><td class="incident-description">'+esc(inc.title)+'</td><td>'+esc(inc.place)+'<small>'+esc(inc.division)+'</small></td><td>'+esc(inc.severity)+'</td><td>'+(plan?'Available':'No Ops Plan')+'</td><td>'+(closed?'Closed':'Open')+'</td><td class="mono">'+U.hhmm(inc.reported_at_ms)+'</td></tr>';
  }
  function renderList() {
    var focused=document.activeElement&&document.activeElement.matches('[data-sit-incident-search]'),selection=focused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
    U.$('#sitList').hidden = false;
    U.$('#sitDetail').hidden = true;
    U.$('#screen-sit').classList.add('list-mode');
    var all=Store.all('incidents'),list=filtered();
    var searching=!!incidentQuery.trim(),visible=showAllIncidents||searching?list:list.slice(0,3);
    var more=!searching&&list.length>3?'<button class="btn sm incident-list-toggle" data-sit-more aria-expanded="'+showAllIncidents+'">'+(showAllIncidents?'Show fewer':'View all '+list.length+' incidents')+'</button>':'';
    U.$('#sitList').innerHTML='<div class="board-head"><h1>Incidents</h1><span class="incident-list-count" aria-live="polite">'+list.length+' incidents</span><div class="incident-list-filters"><div class="seg">'+[['all','All'],['open','Open'],['closed','Closed']].map(function(f){return '<button data-sfilter="'+f[0]+'" class="'+(listFilter===f[0]?'on':'')+'">'+f[1]+'</button>';}).join('')+'</div></div></div><div class="incident-list-wrap"><table class="incident-list"><thead><tr><th>Incident number</th><th>Description</th><th>Location</th><th>Severity</th><th>Ops Plan</th><th>Status</th><th>Reported</th></tr></thead><tbody>'+visible.map(incidentRow).join('')+'</tbody></table>'+(list.length?'':'<div class="empty">No incidents match this filter.</div>')+more+'</div>';
    if(focused){var input=U.$('#sitList').querySelector('[data-sit-incident-search]');input.focus({preventScroll:true});if(selection&&selection[0]!=null)input.setSelectionRange(selection[0],selection[1]);}
  }

  function cardHtml(inc) {
    var c = countsOf(inc);
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; }).slice(0, 3);
    return '<button class="casecard" data-open-case="' + esc(inc.id) + '">' +
      '<div class="thumbmap"><canvas data-thumb="' + esc(inc.id) + '"></canvas>' +
      '<div class="ctop"><span>' + UI.sevBadge(inc.severity) + '</span></div></div>' +
      '<div class="cbody"><div class="cmeta"><span class="mono">' + esc(inc.id) + '</span><span>·</span><span>' + esc(inc.type) + '</span><span>·</span><span>' + U.hhmm(inc.reported_at_ms) + ' SGT</span></div>' +
      '<h3>' + esc(inc.title) + '</h3>' +
      '<div class="cmeta"><span>' + esc(inc.place) + '</span><span>·</span><span>' + esc(inc.division) + '</span></div>' +
      '<div class="cmeta" style="margin-top:6px">' + units.map(function (u) { return '<span class="badge outline">' + esc(u.callsign) + '</span>'; }).join('') +
      (c.units > 3 ? '<span class="badge outline">+' + (c.units - 3) + '</span>' : '') + '</div>' +
      '<div class="ccard-facts">' +
      '<div><b>' + c.units + '</b>units</div><div><b>' + c.calls + '</b>calls</div><div><b>' + c.body + '</b>bwc</div>' +
      '<div><b>' + c.road + '</b>road cams</div>' + (inc.poi_id ? '<div><b>' + c.sight + '</b>reports</div>' : '') + '</div>' +
      '</div></button>';
  }

  // Small picture of the case area, drawn straight from the same data as the big map.
  function paintThumb(cv) {
    var inc = Store.get('incidents', cv.getAttribute('data-thumb'));
    if (!inc) return;
    var w = cv.width = 640, h = cv.height = 360, c = cv.getContext('2d');
    var pts = [[inc.lat, inc.lng]];
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    var calls = Store.where('calls', function (c2) { return c2.incident_id === inc.id; });
    var cams = Cams.roadcamsFor(inc.id);
    units.forEach(function (u) { pts.push([u.lat, u.lng]); });
    calls.forEach(function (x) { pts.push([x.lat, x.lng]); });
    cams.forEach(function (x) { pts.push([x.lat, x.lng]); });
    var minLat = Math.min.apply(null, pts.map(function (p) { return p[0]; })) - 0.004;
    var maxLat = Math.max.apply(null, pts.map(function (p) { return p[0]; })) + 0.004;
    var minLng = Math.min.apply(null, pts.map(function (p) { return p[1]; })) - 0.004;
    var maxLng = Math.max.apply(null, pts.map(function (p) { return p[1]; })) + 0.004;
    function X(p) { return (p[1] - minLng) / (maxLng - minLng) * w; }
    function Y(p) { return h - (p[0] - minLat) / (maxLat - minLat) * h; }
    c.fillStyle = '#0B0B0D'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1;
    for (var g = 0; g <= 8; g++) {
      c.beginPath(); c.moveTo(w * g / 8, 0); c.lineTo(w * g / 8, h); c.stroke();
      c.beginPath(); c.moveTo(0, h * g / 8); c.lineTo(w, h * g / 8); c.stroke();
    }
    // roads: connect the points as a rough web
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 6; c.lineCap = 'round';
    var ordered = pts.slice().sort(function (a, b) { return a[1] - b[1]; });
    c.beginPath();
    ordered.forEach(function (p, i) { var x = X(p), y = Y(p); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); });
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, Y(inc)); c.lineTo(w, Y(inc)); c.stroke();
    function dot(p, color, r, glow) {
      var x = X(p), y = Y(p);
      if (glow) { var gd = c.createRadialGradient(x, y, 0, x, y, r * 3.2); gd.addColorStop(0, color); gd.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gd; c.beginPath(); c.arc(x, y, r * 3.2, 0, 7); c.fill(); }
      c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 2; c.stroke();
    }
    units.forEach(function (u) { dot([u.lat, u.lng], '#60A5FA', 5); });
    calls.forEach(function (x) { dot([x.lat, x.lng], '#A78BFA', 4); });
    cams.forEach(function (x) { dot([x.lat, x.lng], '#22D3EE', 4); });
    dot([inc.lat, inc.lng], inc.severity === 'Critical' ? '#FF4D5E' : '#FFB020', 8, true);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.font = 'bold 15px ui-monospace, monospace';
    c.fillText(inc.place.toUpperCase(), 14, h - 14);
    c.fillStyle = 'rgba(255,255,255,.32)'; c.fillText('CASE AREA — SHOWN FROM LIVE DATA', 14, 22);
  }

  // ---------- detail view ----------
  function openCase(id) {
    var inc = Store.get('incidents', id);
    if (!inc) { UI.toast('Incident not found.'); return; }
    if(inc.demo_scenario&&!U.lsGet('demo.evidence.v143',false)){miniOn.potentialroute=true;miniOn.cameras=true;miniOn.calls=true;miniOn.footagestills=true;U.lsSet('miniLayers',miniOn);U.lsSet('demo.evidence.v143',true);}
    if(curId!==id)Cams.closePreview();
    curId = id; view = 'detail';
    U.lsSet('sitCase', id); U.lsSet('sitView', 'detail');
    render();
  }
  function backToList() {
    Cams.closePreview();
    view = 'list'; U.lsSet('sitView', 'list'); closeBody(); render();
  }

  function renderDetail() {
    U.$('#sitList').hidden = true;
    U.$('#sitDetail').hidden = false;
    U.$('#screen-sit').classList.remove('list-mode');
    var list = filtered();
    var inc = Store.get('incidents', curId);
    if (!inc) { inc = list[0] || Rules.sortIncidents(Store.all('incidents'))[0]; curId = inc ? inc.id : null; U.lsSet('sitCase', curId); }
    if (!inc) { U.$('#caseBar').innerHTML = '<span class="muted">No incidents.</span>'; U.$('#report').innerHTML = '<div class="empty">No incidents.</div>'; return; }
    var pinned=Store.get('incidents','INC-0423');
    var required=[inc];if(pinned&&pinned.id!==inc.id)required.push(pinned);
    var shortcuts=Rules.sortIncidents(required.concat(list.filter(function(i){return !required.some(function(r){return r.id===i.id;});}).slice(0,3-required.length)));
    U.$('#caseBar').innerHTML =
      '<button class="back" data-sback>' + ic('chevL', 14) + ' View all incidents (' + list.length + ')</button>' +
      '<span class="muted" style="font-size:.82em;letter-spacing:.08em;font-weight:700;white-space:nowrap;margin-left:6px">JUMP TO</span>' +
      shortcuts.map(function (i) {
        return '<button class="case-tab' + (i.id === curId ? ' on' : '') + '" data-case="' + esc(i.id) + '" data-incident-description="' + esc(i.description || i.summary || i.title || '') + '"><b>' + esc(i.id) + '</b></button>';
      }).join('');
    var rep = U.$('#report'), st = rep.scrollTop, same = rep.getAttribute('data-case') === inc.id;
    restoreEvidenceVisibility(inc);
    renderStills(inc);
    rep.innerHTML = reportHtml(inc);
    SituationSummary.mount(inc);
    renderSitLayers();
    rep.setAttribute('data-case', inc.id);
    rep.scrollTop = same ? st : 0;
    Person.paintAll(rep);
    Person.wirePhotos(rep);
    if (!same) closeBody();
    renderCF(inc);
    renderStills(inc);
    buildMini(inc);
    applyLock();
    ensureReportChrome();
  }

  // Applies the master/slave rule. With the switch ON the report is an accordion: one module
  // is open at a time, and inside it only the sub-heading you asked for is open.
  // With it OFF, every heading folds on its own.
  //   openEl  — the heading element that was clicked (its module becomes the open one)
  //   subKey  — a sub-heading to leave open inside that module
  function applyLock(openEl, subKey) {
    var on = locked();
    var secs = U.$$('#report .rsec');
    var modules = secs.filter(function (s) { return !s.closest('.subs'); });
    if (on) {
      // work out which module should be the open one
      var mod = null;
      if (openEl) {
        var owner = openEl.parentNode;
        mod = owner.closest('.subs') ? owner.closest('.rsec.has-subs') : owner;
        if (mod && mod.getAttribute('data-sec') && openEl.parentNode.closest('.subs') && !subKey) subKey = openEl.parentNode.getAttribute('data-sec');
      }
      if (!mod) {
        var marked = modules.filter(function (s) { return s.getAttribute('data-open') === '1'; });
        mod = marked[0] || modules.filter(function (s) { return !s.classList.contains('folded'); })[0] || modules[1] || modules[0];
      }
      // opening a module that has sub-modules also opens its first sub-heading, so the
      // user is not left looking at an open module with nothing inside
      if (!subKey && mod) {
        var firstSub = mod.querySelector('.subs > .rsec');
        if (firstSub) subKey = firstSub.getAttribute('data-sec');
      }
      var modKey = mod ? mod.getAttribute('data-sec') : null;
      secs.forEach(function (s) {
        var key = s.getAttribute('data-sec');
        var isSub = !!s.closest('.subs');
        var open;
        if (isSub) open = (s.closest('.rsec.has-subs') === mod) && key === subKey;
        else open = key === modKey;
        s.classList.toggle('folded', !open);
        s.setAttribute('data-open', open ? '1' : '0');
        var hd = s.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(open));
      });
    } else {
      secs.forEach(function (s) {
        var key = s.getAttribute('data-sec');
        var empty = !s.querySelector('.own') || s.querySelector('.own').textContent.trim() === '';
        var fold = empty ? true : UI.isFolded(key, key.indexOf('.calls') !== -1);
        s.classList.toggle('folded', fold);
        s.removeAttribute('data-open');
        var hd = s.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(!fold));
      });
    }
    var lockBtn = U.$('[data-lock]');
    if (lockBtn) {
      lockBtn.classList.toggle('on', on);
      lockBtn.setAttribute('aria-pressed', String(on));
      lockBtn.innerHTML = ic(on ? 'lock' : 'layers', 13) + (on ? ' One at a time' : ' Fold as a set');
      lockBtn.title = on ? 'Only one heading stays open; the rest fold with it' : 'Each heading folds on its own';
    }
  }

  function render() {
    if (view === 'list') renderList(); else renderDetail();
  }

  // ---------- foldable report section (same fold store as every other section) ----------
  function rsec(key, title, body, opts) {
    opts = opts || {};
    // A section folds itself when there is nothing to show; otherwise it remembers the
    // user's choice. 'own' is what the module shows on its own, 'subs' are its slaves.
    var empty = !body || body.replace(/<[^>]*>/g, '').trim() === '' || /^\s*<div class="empty"/.test(String(body));
    var f = empty ? true : UI.isFolded(key, opts.folded);
    var own = body;
    if (opts.own != null) {
      own = opts.own;
      if (opts.subs) own += '<div class="subs">' + opts.subs + '</div>';
    }
    return '<section class="sec rsec' + (f ? ' folded' : '') + (opts.subs ? ' has-subs' : '') + '" data-sec="' + esc(key) + '"' +
      (opts.id ? ' id="' + esc(opts.id) + '"' : '') + '>' +
      '<div class="sec-head" role="button" tabindex="0" aria-expanded="' + (!f) + '" title="Click to fold or open">' +
      ic('chevD', 13, 'chev') + '<span class="ttl">' + esc(title) + '</span>' +
      (opts.count != null && opts.count !== '' ? '<span class="cnt"' + (opts.cntKey ? ' data-cnt="' + opts.cntKey + '"' : '') + '>' + esc(String(opts.count)) + '</span>' : '') +
      (opts.tag ? '<span class="mtag">' + esc(opts.tag) + '</span>' : '') + '</div>' +
      '<div class="sec-body"><div class="own">' + own + '</div></div></section>';
  }

  // The master/slave setting: when locked, only the first heading of each module shows and
  // everything subordinate to it folds away. One switch rules them all.
  function locked() { return U.lsGet('rp.lock', false) === true; }

  // ---------- Subject stills: the clearest picture, on the map ----------
  var stillsMin = U.lsGet('stills.min', false);
  var stillSig = null;

  function stillsOrder(poiId) {
    var imgs = Store.where('poi_images', function (i) { return i.poi_id === poiId; });
    return { keys: Rules.keyImages(imgs), rest: Rules.supportingImages(imgs), all: imgs };
  }
  function stillsHtml(inc) {
    var poi=Store.poiForIncident(inc);
    if(!poi)return '<div class="stills-empty">No person of interest on this case.</div>';
    var image=Rules.bestImage(Store.where('poi_images',function(img){return img.poi_id===poi.id;}));
    if(!image)return '<div class="stills-empty">No pictures yet.</div>';
    return '<div class="stills-body">'+
      '<div class="stills-name"><span>'+esc(poi.identity_state==='confirmed'?'Confirmed suspect':poi.identity_state==='candidates'?'ESP candidates':poi.identity_state==='unverified'?'Unverified POI':poi.role==='Suspect'?'Suspect name':'Name')+'</span><strong>'+esc(poi.identity_state&&poi.identity_state!=='confirmed'?'Identity pending':poi.name||'Name unavailable')+'</strong></div>'+
      '<div class="stills-row"><button class="still" data-still="'+esc(image.id)+'" data-poi="'+esc(poi.id)+'" aria-label="View image of '+esc(poi.name)+'" title="'+esc(image.camera_id||image.source)+'">'+
      '<span class="ph"><img data-poi-image="'+esc(image.id)+'" src="'+esc(image.src)+'" alt="'+esc(poi.name)+'" loading="eager" decoding="async"></span>'+
      '<span class="cap">'+esc(image.camera_id||image.source)+(image.camera_id?' · '+esc(U.hhmm(image.taken_at_ms)):'')+'</span></button></div>'+(image.match_confidence&&poi.identity_state!=='confirmed'?'<div class="stills-match">'+esc(image.match_confidence)+'% match confidence · provisional</div>':'')+'</div>';
  }

  function wireScrub(el) {
    var row = el.querySelector('.stills-row'), bar = el.querySelector('.stills-scrub');
    if (!row || !bar) return;
    var h = bar.querySelector('i');
    function sync() {
      var max = row.scrollWidth - row.clientWidth;
      var w = Math.max(10, (row.clientWidth / Math.max(1, row.scrollWidth)) * 100);
      h.style.width = w + '%';
      h.style.left = (max > 4 ? (row.scrollLeft / max) * (100 - w) : 0) + '%';
      bar.style.opacity = max > 4 ? '1' : '0.3';
    }
    row.addEventListener('scroll', sync);
    bar.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var r = bar.getBoundingClientRect();
      function move(ev) {
        var f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        row.scrollLeft = f * (row.scrollWidth - row.clientWidth) - row.clientWidth * f * 0.0;
      }
      function up() { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); }
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      move(e);
    });
    sync();
  }

  function onStillsClick(e) {
    var t;
    if ((t = e.target.closest('[data-stills-toggle]'))) {
      stillsMin = !stillsMin; U.lsSet('stills.min', stillsMin);
      var el = U.$('.stills'); if (el) { el.classList.toggle('min', stillsMin); t.innerHTML = ic(stillsMin ? 'chevD' : 'fold', 14); t.title = stillsMin ? 'Open pictures' : 'Fold pictures'; t.setAttribute('aria-expanded', String(!stillsMin)); }
      return;
    }
    if ((t = e.target.closest('[data-still]'))) { Person.open(t.getAttribute('data-poi'), t.getAttribute('data-still')); return; }
    if (e.target.closest('[data-stills-better]')) { var p2=Store.poiForIncident(Store.get('incidents',curId));p2=p2&&p2.id; if (p2) Person.addBetter(p2); }
  }

  function renderStills(inc) {
    var wrap = U.$('#sitMapWrap'); if (!wrap) return;
    var el = wrap.querySelector('.stills');
    if(inc&&inc.id==='INC-0423'){if(el)el.hidden=true;return;}
    if(el)el.hidden=false;
    var scroll = 0;
    if (el && el.querySelector('.stills-row')) scroll = el.querySelector('.stills-row').scrollLeft;
    if (!el) {
      el = U.el('div', 'stills single-subject');
      el.innerHTML = '<div class="stills-head" role="button" tabindex="0">' +
        '<span class="title">SUBJECT STILLS</span>' +
        '<span class="spacer" style="flex:1"></span>' +
        '<button class="iconbtn" data-stills-toggle title="Fold pictures">' + ic('fold', 14) + '</button></div>' +
        '<div data-stills-content></div>';
      wrap.appendChild(el);
      el.addEventListener('click', onStillsClick);
      var savedPos=U.lsGet('stills.pos',null);
      if(savedPos){el.style.left=savedPos.left;el.style.top=savedPos.top;el.style.right='auto';el.style.bottom='auto';}
      var head=el.querySelector('.stills-head');head.classList.add('movable-head');head.title='Drag to move subject stills';
      ['pointerdown','dblclick'].forEach(function(type){head.addEventListener(type,function(e){e.stopPropagation();});});
      U.makeDraggable(el,head,function(){
        el.style.left=Math.max(0,Math.min(parseFloat(el.style.left)||0,wrap.clientWidth-el.offsetWidth))+'px';
        el.style.top=Math.max(0,Math.min(parseFloat(el.style.top)||0,wrap.clientHeight-el.offsetHeight))+'px';
        U.lsSet('stills.pos',{left:el.style.left,top:el.style.top});
      });
    }
    var content = el.querySelector('[data-stills-content]');
    var linkedPoi=Store.poiForIncident(inc);
    var selected=linkedPoi&&Rules.bestImage(Store.where('poi_images',function(img){return img.poi_id===linkedPoi.id;}));
    var sig=selected?selected.id:'';
    var changed = stillSig !== null && stillSig !== sig;
    content.innerHTML = stillsHtml(inc);
    Person.wirePhotos(content);
    el.classList.toggle('min', !!stillsMin);
    var row = el.querySelector('.stills-row');
    if (row) row.scrollLeft = scroll;
    wireScrub(el);
    if (changed) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    stillSig = sig;
    requestAnimationFrame(function(){
      if(!el.isConnected||!wrap.clientWidth||!wrap.clientHeight)return;
      var left=Math.max(8,Math.min(parseFloat(el.style.left)||12,Math.max(8,wrap.clientWidth-el.offsetWidth-8)));
      var top=Math.max(8,Math.min(parseFloat(el.style.top)||12,Math.max(8,wrap.clientHeight-el.offsetHeight-8)));
      el.style.left=left+'px';el.style.top=top+'px';el.style.right='auto';el.style.bottom='auto';
    });
  }

  // ---------- report ----------
  function timelineItems(inc) {
    var items = [];
    items.push({ t: inc.reported_at_ms, k: 'ops', txt: '<b>Case opened</b> — ' + esc(inc.title) });
    Store.where('calls', function (c) { return c.incident_id === inc.id; }).forEach(function (c) {
      var cp = Store.get('caller_profiles', c.caller_profile_id) || {};
      items.push({ id:c.id, headline:'Caller report', source:cp.label||'Caller', verification:'Unverified', t: c.time_ms, k: 'call', txt: '<b>Call ' + esc(c.id) + '</b> (' + esc(cp.label || 'caller') + '): "' + esc(c.text) + '"', live: c._live });
    });
    Store.where('sightings', function (s) { return s.incident_id === inc.id; }).forEach(function (s) {
      items.push({ id:s.id, headline:s.note, source:s.source, verification:s.verification||(s.motion===false?'Image review':'Unverified'), t: s.time_ms, k: 'sight', txt: '<b>Seen</b> — ' + esc(s.note) + ' <span class="muted">(' + esc(s.source) + ')</span>' + (s.motion === false ? ' <span class="badge nomove">NO MOVE</span>' : '') });
    });
    Store.where('ops_actions', function (o) { return o.incident_id === inc.id; }).forEach(function (o) {
      items.push({ id:o.id, headline:o.action, source:o.by, verification:o.status, t: o.time_ms, k: 'ops', txt: '<b>Action</b> — ' + esc(o.action) + ' · ' + esc(o.by) + ' ' + UI.statusBadge(o.status) });
    });
    Store.where('intel_log', function (o) { return o.incident_id === inc.id; }).forEach(function (o) {
      items.push({ id:o.id, headline:o.headline||String(o.text||o.kind+' update').split(/[.!?]\s/)[0], source:o.source||o.kind, verification:o.verification||'Reported', t: o.time_ms, k: o.kind==='Urgent'?'urgent':o.kind==='Unit'?'unit':'intel', txt: '<b>' + esc(o.kind) + '</b> — ' + esc(o.text), live: o._live });
    });
    return items.sort(function (a, b) { return b.t - a.t; });
  }

  // Recover the hidden demo images once, including a saved direct-detail view.
  function restoreEvidenceVisibility(inc) {
    if(!inc.demo_scenario||U.lsGet('demo.images.v145',false))return;
    stillsMin=false;U.lsSet('stills.min',false);
    U.lsSet('stills.pos',{left:'12px',top:'12px'});
    miniOn.footagestills=true;miniOn.cameras=true;
    U.lsSet('miniLayers',miniOn);U.lsSet('demo.images.v145',true);
    var el=U.$('#sitMapWrap .stills');
    if(el){el.style.left='12px';el.style.top='12px';}
  }
  function orderedCalls(inc) { return Pins.orderedCalls(inc.id); }
  function callsHtml(inc) {
    var calls=orderedCalls(inc);
    return '<ol class="evidence-call-order">'+calls.map(function(c,i){var cp=Store.get('caller_profiles',c.caller_profile_id)||{};return '<li><button data-call-id="'+esc(c.id)+'" data-fly="'+c.lat+','+c.lng+'"><span class="evidence-call-number">'+(i+1)+'</span><span><strong class="call-description">'+esc(Pins.callSummary(c))+'</strong><small><b>'+esc(c.id)+(i===0?' · FIRST CALL':'')+'</b> · '+U.hhmmss(c.time_ms)+'</small><small>'+esc(cp.label||'Caller')+(cp.language?' · '+esc(cp.language):'')+' · Unverified report</small></span></button></li>';}).join('')+'</ol>'+(calls.length?'':'<div class="empty">No calls received.</div>');
  }

  function reportHtml(inc) {
    if(inc.id==='INC-0423'&&window.IncidentForm)return IncidentForm.sidePanel(inc);
    var poi = Store.poiForIncident(inc);
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    var calls = Store.where('calls', function (c) { return c.incident_id === inc.id; });
    var c = countsOf(inc);
    var deps = Store.where('deployments', function (d) { return d.incident_id === inc.id; }).sort(function (a, b) { return a.assigned_at_ms - b.assigned_at_ms; });
    var disp = deps[0], arrive = deps[0];
    var K = function (n) { return 'rp.' + inc.id + '.' + n; };
    var h = '<div class="report-head">' + ic('report', 14) + '<span class="rh-t">' + esc(inc.id) + ' · Situation report</span>' +
      '<span class="sp"></span><button class="iconbtn" data-rp="float" title="Pop out report" aria-label="Pop out report">' + ic('float', 15) + '</button></div>' +
      '<div class="pop-row" style="margin-top:0">' + UI.sevBadge(inc.severity) + '<span class="badge outline">' + esc(inc.id) + '</span><span class="badge outline">' + esc(inc.type) + '</span></div>' +
      '<h1>' + esc(inc.title) + '</h1><div class="muted">' + esc(inc.place) + ' · ' + esc(inc.division) + ' · reported ' + U.hhmm(inc.reported_at_ms) + (inc.simulation ? '' : ' (<span data-ago="' + inc.reported_at_ms + '">' + U.ago(inc.reported_at_ms) + '</span>)') + '</div>';

    var chips = [
      ['units', units.length, 'units'], ['calls', Store.where('calls', function (x) { return x.incident_id === inc.id; }).length, 'calls']
    ].map(function (x) { return '<span class="kchip"><b data-cnt="' + x[2] + '">' + x[1] + '</b>' + x[0] + '</span>'; }).join('');
    if (disp) chips += '<span class="kchip"><b>' + U.hhmm(disp.assigned_at_ms) + '</b>dispatch</span>';
    if (arrive && arrive.eta_ms) chips += '<span class="kchip"><b>' + U.hhmm(arrive.eta_ms) + '</b>ETA</span>';
    chips += '<span class="kchip"><b>' + esc(inc.weapon || 'none') + '</b>weapon</span>';
    if (inc.voi) chips += '<span class="kchip warn"><b>' + esc(inc.voi.plate) + '</b>vehicle</span>';
    h += window.Manhunt ? Manhunt.html(inc) : '';
    if (inc.injuries) {
      var injuryText = inc.id === 'INC-0412' ? '1 minor injury' : String(inc.injuries);
      chips += '<span class="kchip warn injury-chip" title="'+esc(inc.injuries)+'"><b>'+esc(injuryText)+'</b></span>';
    }
    var what = '<div class="kchips incident-facts">' + chips + '</div><p class="summary">' + esc(inc.summary) + '</p>';
    h += '<section class="sec incident-overview" id="mod-what" aria-label="Incident overview"><div class="sec-body">' + what + '</div></section>';

    if (poi) {
      // slaves of the person module: the sighting trail list
      var rows = Store.where('sightings', function (x) { return x.poi_id === poi.id && x.motion !== false; }).sort(function (a, b) { return b.time_ms - a.time_ms; });
      var trail = rows.length ? rows.map(function (x) {
        return '<div class="tile" data-fly="' + x.lat + ',' + x.lng + '"><div class="tic" style="color:#FF4D5E">' + ic(x.motion === false ? 'image' : 'eye', 14) + '</div>' +
          '<div class="tmain"><div class="tt">' + esc(x.note) + '</div><div class="ts">' + U.hhmm(x.time_ms) + ' · ' + esc(x.source) + (x.verification?' · '+esc(x.verification):'') + '</div></div>' +
          '<div class="tr">' + (x.motion === false ? '<span class="badge nomove">NO MOVE</span>' : '<span class="badge outline">' + esc(x.id) + '</span>') + '</div></div>';
      }).join('') : '<div class="empty">No reports yet.</div>';
      var personOwn = Person.profileHtml(poi.id);
      h += rsec(K('person'), 'Person of interest', personOwn,
        { id: 'mod-person', count: rows.length + ' reports', cntKey: 'reports',
          own: personOwn,
          subs: rsec(K('trail'), 'Sightings', trail, { folded: true }) });
    }
    h += rsec(K('calls'), 'Calls · arrival order', callsHtml(inc), { folded: false, count: calls.length + ' calls', cntKey: 'calls', id: 'mod-calls' });
    h += rsec(K('live163'), 'Operational updates', '<div data-livefeed>' + feedHtml(inc) + '</div>', { folded: false, id: 'mod-live' });
    return h;
  }
  function fact(l, v) { return '<div class="fact"><div class="fl">' + esc(l) + '</div><div class="fv">' + esc(v) + '</div></div>'; }
  var seenFeed = {}, feedReady = {}, feedExpanded = {};
  function feedHtml(inc) {
    var all = timelineItems(inc).filter(function(it){return it.k!=='call'&&it.k!=='sight';});
    var expanded=!!feedExpanded[inc.id],items=expanded?all:all.slice(0,5);
    var html='<div class="timeline operational-feed">'+items.map(function(it,index){
      var key=inc.id+'.'+(it.id||('opened.'+it.t));
      var fresh=feedReady[inc.id]&&!seenFeed[key]&&!U.lessMotion();
      var pending=/pending|awaiting|requested|in progress/i.test(it.verification||'');
      var tone=it.k==='urgent'?'urgent':pending?'pending':'resource';
      var status=it.k==='urgent'?'Urgent':pending?it.verification:it.verification||'Recorded';
      var headline=String(it.headline||'Incident opened');
      if(headline.length>90)headline=headline.slice(0,87)+'…';
      return '<details class="update-entry op-'+tone+(index===0?' op-latest':'')+(fresh?' op-new':'')+'" data-update="'+esc(it.id||key)+'"><summary><span class="op-topline"><time>'+U.hhmm(it.t)+'</time><span>'+esc(it.source||'Control Room')+'</span>'+(index===0?'<b class="op-latest-label">Latest</b>':'')+'</span><strong>'+esc(headline)+'</strong><span class="op-bottomline"><span class="update-status">'+esc(status)+'</span><span class="op-detail-hint">Details '+ic('chevD',12)+'</span></span></summary><div class="update-detail">'+it.txt+'</div></details>';
    }).join('')+'</div>';
    all.forEach(function(it){seenFeed[inc.id+'.'+(it.id||('opened.'+it.t))]=true;});feedReady[inc.id]=true;
    if(all.length>5)html+='<button class="btn sm op-history-toggle" data-feed-history aria-expanded="'+expanded+'">'+(expanded?'Show latest 5':'View earlier updates · '+(all.length-5))+'</button>';
    return all.length?html:'<div class="empty">No operational updates yet.</div>';
  }
  function refreshFeed(inc,f){
    var open=U.$$('details[open][data-update]',f).map(function(d){return d.getAttribute('data-update');});
    var scroll=f.parentElement;
    while(scroll&&scroll!==document.body&&!(/auto|scroll/.test(getComputedStyle(scroll).overflowY)&&scroll.scrollHeight>scroll.clientHeight))scroll=scroll.parentElement;
    var position=scroll?scroll.scrollTop:0,anchor=null,top=0;
    if(scroll&&position>0){var box=scroll.getBoundingClientRect();anchor=U.$$('details[data-update]',f).filter(function(d){var r=d.getBoundingClientRect();return r.bottom>box.top&&r.top<box.bottom;})[0];if(anchor)top=anchor.getBoundingClientRect().top;}
    var id=anchor&&anchor.getAttribute('data-update');
    f.innerHTML=feedHtml(inc);
    U.$$('details[data-update]',f).forEach(function(d){d.open=open.indexOf(d.getAttribute('data-update'))>=0;});
    if(scroll){var next=id&&U.$$('details[data-update]',f).filter(function(d){return d.getAttribute('data-update')===id;})[0];scroll.scrollTop=next?position+next.getBoundingClientRect().top-top:position;}
  }

  // ---------- case file ----------
  function cfBody(inc) {
    if (cfTab === 'units') {
      var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
      if (!units.length) return '<div class="empty">No units on this case.</div>';
      return units.map(function (u) {
        var dp = Store.where('deployments', function (d) { return d.unit_id === u.id && d.incident_id === inc.id; })[0];
        return '<div class="tile" data-fly="' + u.lat + ',' + u.lng + '"><div class="tic k-' + u.kind + '">' + ic(UI.UNIT_ICON[u.kind], 15) + '</div>' +
          '<div class="tmain"><div class="tt">' + esc(u.callsign) + ' · ' + esc(UI.UNIT_KIND[u.kind]) + '</div><div class="ts">' + esc(u.crew) + (dp ? ' · ' + esc(dp.role) : '') + '</div></div>' +
          '<div class="tr">' + UI.statusBadge(u.status) + (dp && dp.eta_ms > Date.now() ? '<span class="muted" style="font-size:.8em">ETA ' + U.hhmm(dp.eta_ms) + '</span>' : '') + '</div></div>';
      }).join('');
    }
    if (cfTab === 'body') return Cams.bodyTiles(inc.id);
    return Cams.roadTiles(inc.id);
  }
  function cfHtml(inc) {
    var c = countsOf(inc);
    return '<div class="cf-head">' + ic('file', 15) + '<span class="title">RESOURCES · ' + esc(inc.id) + '</span>' +
      '<button class="iconbtn" data-cf="min" title="Make small">' + ic('minus', 14) + '</button>' +
      '<button class="iconbtn" data-cf="close" title="Close">' + ic('x', 14) + '</button></div>' +
      '<div class="cf-tabs" role="tablist">' +
      [['units', 'UNITS'], ['body', 'BODY CAMS'], ['road', 'ROAD CAMS']].map(function (t) {
        return '<button role="tab" aria-selected="' + (cfTab === t[0]) + '" class="' + (cfTab === t[0] ? 'on' : '') + '" data-cftab="' + t[0] + '">' + t[1] + '<span class="cnt">' + c[t[0]] + '</span></button>';
      }).join('') + '</div><div class="cf-body">' + cfBody(inc) + '</div>';
  }
  function renderCF(inc) {
    if (!inc) return;
    var col = U.$('#sitMapWrap'); if (!col) return;
    var cf = col.querySelector('.casefile'), reopen = col.querySelector('.cf-reopen');
    var closed = U.lsGet('cf.closed', false);
    col.classList.toggle('cf-closed', !!closed);
    if (closed) {
      if (cf) cf.remove();
      if (!reopen) { reopen = U.el('button', 'btn cf-reopen', ic('file', 14) + ' Resources'); col.appendChild(reopen); reopen.onclick = function () { U.lsSet('cf.closed', false); renderCF(Store.get('incidents', curId)); }; }
      return;
    }
    if (reopen) reopen.remove();
    if (!cf) {
      cf = U.el('div', 'casefile'); col.appendChild(cf);
      var pos = U.lsGet('cf.pos', null);
      if (pos) { cf.style.left = pos.left; cf.style.top = pos.top; cf.style.right = 'auto'; }
      cf.addEventListener('click', function (e) {
        var t = e.target.closest('[data-cftab]');
        if (t) { cfTab = t.getAttribute('data-cftab'); U.lsSet('cf.tab', cfTab); renderCF(Store.get('incidents', curId)); return; }
        var a = e.target.closest('[data-cf]');
        if (a && a.getAttribute('data-cf') === 'min') { cf.classList.toggle('min'); U.lsSet('cf.min', cf.classList.contains('min')); }
        if (a && a.getAttribute('data-cf') === 'close') { U.lsSet('cf.closed', true); renderCF(Store.get('incidents', curId)); }
      });
    }
    var st = cf.querySelector('.cf-body') ? cf.querySelector('.cf-body').scrollTop : 0;
    cf.innerHTML = cfHtml(inc);
    cf.classList.toggle('min', !!U.lsGet('cf.min', false));
    cf.querySelector('.cf-body').scrollTop = st;
    U.makeDraggable(cf, cf.querySelector('.cf-head'), function (p) { U.lsSet('cf.pos', p); });
  }

  // ---------- case map ----------
  // This is the SAME kind of map as the main MAP screen: the keyless 3D vector map
  // (MapLibre + OpenFreeMap), scoped to the case area. It uses no key, so unlike a flat
  // 2D tiled map it always shows streets and buildings. The view is locked for the case
  // unless the user unlocks it.
  var miniCaseId = null;
  var MARKER_ID = {
    incident: 'incident', units: 'units', calls: 'calls', sightings: 'sightings',
    cameras: 'cambody', cameraRoad: 'camroad', guesses: 'guesses'
  };

  function miniFeat(id, kind, lng, lat, opts) {
    opts = opts || {};
    var p = { id: id, kind: kind, label: opts.label || '', sub: opts.sub || '', move: opts.move || '',
      sev: opts.sev || '', status: opts.status || '', watch: !!opts.watch };
    return { type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [lng, lat] } };
  }
  function miniColl() { if (!mini) return; return mini.getSource('case-data'); }

  function miniData(inc) {
    var f = [];
    f.push(miniFeat('inc-' + inc.id, 'incident', inc.lng, inc.lat, { label: inc.title, sub: inc.place, sev: inc.severity, status: inc.status }));
    // the shared markings list, so both maps show the same shapes from one list
    Store.all('annotations').forEach(function (a) {
      if (!a.geom || !Draw.accepts(a, inc.id)) return;
      if (a.geom.type === 'LineString') {
        f.push({ type: 'Feature', properties: { id: 'anno-' + a.id, kind: 'markings', label: a.label || '', sub: a.tool, move: a.tool, protected: !!a.protected },
          geometry: { type: 'LineString', coordinates: a.geom.coordinates } });
      } else if (a.geom.type === 'Polygon') {
        f.push({ type: 'Feature', properties: { id: 'anno-' + a.id, kind: 'markings', label: a.label || '', sub: a.tool, move: a.tool, protected: !!a.protected },
          geometry: { type: 'Polygon', coordinates: a.geom.coordinates } });
      } else if (a.tool === 'cordon' && a.radius) {
        f.push(miniFeat('anno-' + a.id, 'markings', a.geom.coordinates[0], a.geom.coordinates[1], { label: a.label || 'Cordon', sub: a.tool, move: a.tool, protected: !!a.protected }));
      } else {
        f.push(miniFeat('anno-' + a.id, 'markings', a.geom.coordinates[0], a.geom.coordinates[1], { label: a.label || a.tool, sub: a.tool, move: a.tool, protected: !!a.protected }));
      }
    });
    Store.where('units', function (u) { return u.incident_id === inc.id || u.home_incident_id === inc.id; }).forEach(function (u) {
      f.push(miniFeat('u-' + u.id, 'units', u.lng, u.lat, { label: u.callsign, sub: UI.UNIT_KIND[u.kind], status: u.status, move: u.kind }));
    });
    Store.where('calls', function (c) { return c.incident_id === inc.id; }).forEach(function (c) {
      f.push(miniFeat('c-' + c.id, 'calls', c.lng, c.lat, { label: c.id, sub: '"' + c.text + '"', sub2: U.hhmm(c.time_ms) }));
    });
    if (inc.poi_id) {
      Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).forEach(function (x) {
        f.push(miniFeat('s-' + x.id, 'sightings', x.lng, x.lat, { label: x.note, sub: x.source, move: x.motion === false ? 'no' : 'yes', status: U.hhmm(x.time_ms) }));
      });
      Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) {
        f.push(miniFeat('g-' + x.id, 'guesses', x.lng, x.lat, { label: 'GUESS \u00b7 ' + x.confidence, sub: x.label, move: x.confidence }));
      });
    }
    Cams.roadcamsFor(inc.id).forEach(function (c) {
      f.push(miniFeat('r-' + c.id, 'cameraRoad', c.lng, c.lat, { label: c.id, sub: c.name, status: c.status, watch: c.watch }));
    });
    Cams.bodycamsFor(inc.id).forEach(function (b) {
      f.push(miniFeat('b-' + b.id, 'cambody', b.lng, b.lat, { label: b.id, sub: b.officer, status: b.status }));
    });
    // the sighting trail, drawn as a dashed line between the real moving reports
    if (inc.poi_id) {
      var mv = Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; })
        .sort(function (a, b) { return a.time_ms - b.time_ms; });
      if (mv.length > 1) {
        f.push({ type: 'Feature', properties: { id: 'trail', kind: 'trail' },
          geometry: { type: 'LineString', coordinates: mv.map(function (x) { return [x.lng, x.lat]; }) } });
      }
    }
    return { type: 'FeatureCollection', features: f };
  }

  function miniLabel(f) {
    var p = f.properties;
    var name = { incident: 'alert', units: 'car', calls: 'phone', sightings: 'eye', guesses: 'pin', cameraRoad: 'cctv', cambody: 'video' }[p.kind] || 'pin';
    var sm = Store.all('units').filter(function (u) { return u.callsign === p.label; })[0];
    var icName = p.kind === 'units' && sm ? (UI.UNIT_ICON[sm.kind] || 'car') : name;
    return { name: icName, sev: p.sev, kind: p.kind, status: p.status };
  }

  function miniLayersDef() {
    // The SHOW chips are the user's own choice for this map. On first use they are seeded from
    // the main map's layer state, then this map remembers its own settings.
    var lo = MapView.layerOn();
    var seed = U.lsGet('miniLayersSeeded', false);
    if (!seed) {
      miniOn.units = lo.units !== false;
      miniOn.calls = lo.calls !== false;
      miniOn.sightings = lo.trail !== false;
      miniOn.cameras = lo.roadcams !== false;
      U.lsSet('miniLayers', miniOn); U.lsSet('miniLayersSeeded', true);
    }
    return {
      // every chip honours its own stored state, including Incident
      incident: miniOn.incident !== false&&OperationalFilters.incident(Store.get('incidents',curId)||{},'sit'),
      units: miniOn.units !== false,
      calls: miniOn.calls !== false,
      sightings: miniOn.sightings !== false,
      footagestills: miniOn.footagestills !== false,
      guesses: miniOn.guesses !== false,
      potentialroute: miniOn.potentialroute !== false,
      markings: miniOn.markings !== false,
      worship: miniOn.worship !== false,
      policeplaces:miniOn.policeplaces!==false,hospitals:miniOn.hospitals!==false,checkpoints:miniOn.checkpoints!==false,transport:miniOn.transport!==false,highrisk:miniOn.highrisk!==false,highrise:miniOn.highrise!==false,buildings3d:miniOn.buildings3d!==false,incidentNumbers:miniOn.incidentNumbers!==false,incidentTypes:miniOn.incidentTypes!==false,
      // Road and body camera visibility is configured separately.
      camroad: miniOn.roadcams!==false,
      cambody: miniOn.bodycams!==false
    };
  }

  function buildMini(inc) {
    if (!window.maplibregl) {
      U.$('#miniMap').innerHTML = '<div class="empty" style="margin:60px">3D map library failed to load. The report still works.</div>';
      return;
    }
    if (mini && !mini.getLayer('mini-incident') && !mini._loadFired) {
      // the style is still coming up — try again shortly
      setTimeout(function () { buildMini(Store.get('incidents', curId) || inc); }, 250);
      return;
    }
    if (!mini) {
      mini = new maplibregl.Map(View3D.mapOptions('miniMap', [inc.lng, inc.lat], 15));
      declutterMini = Pins.watch(mini, function () { return miniMarkers; }, {spread:true});
      mini.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      // Keep fit directly below the compass in the same navigation control.
      var navigation=mini.getContainer().querySelector('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-group');
      if(navigation)navigation.appendChild(U.$('#miniToggles'));
      mini.on('style.load', function () { View3D.ensureBuildings(mini); View3D.boostContrast(mini); });
      mini.on('load', function () {
        View3D.ensureBuildings(mini); View3D.boostContrast(mini);
        mini._loadFired = true;
        sizeMini();
        // The pins are DOM markers, so they only need the style to be ready — no tile loading.
        setTimeout(function () { miniSetup(inc);if(window.POIUpdates)POIUpdates.anchor(mini); }, 120);
      });
      mini.on('error', function (e) {
        if (e && e.error && /tile|style|fetch|Failed/i.test(String(e.error.message || '')))
          miniNotice(ic('alert', 15) + '<span><b>CASE MAP TILES FAILED</b> — tiles.openfreemap.org did not respond. Pins still shown.</span>');
      });
      U.keepSized(mini);
      U.on('mapresize', function () { sizeMini(); });
    }
    // refresh the data for this case
    // NOTE: the source deliberately has no promoteId — setting one made MapLibre drop every
    // feature, which is why the case map drew no pins at all.
    var src = miniColl();
    if (src) src.setData(miniData(inc));
    sizeMini();
    if (miniCaseId !== inc.id) { if (miniDraw) miniDraw.cancel(false); miniCaseId = inc.id; setTimeout(function () { fitMini(inc); }, 60); }
    if (!mini.__idleWired) {
      mini.__idleWired = true;
      mini.on('idle', function () {
        if (mini.__lastLabelZoom != null && Math.abs(mini.__lastLabelZoom - mini.getZoom()) < 0.4) return;
        mini.__lastLabelZoom = mini.getZoom();
        var incNow = Store.get('incidents', curId);
        if (incNow) drawMiniMarkers(incNow);
      });
    }
    miniDraw = miniDraw || miniDrawInit();
    if(mini._loadFired){drawMiniMarkers(inc);refreshMiniShapes(inc);}
  }

  // ---------- case map drawing ----------
  // The pins are DOM markers, positioned by MapLibre itself. This is the same approach the
  // main 3D map uses, and it does not depend on vector-tile loading — which is why it is
  // reliable here. The trail line and area fills use one small GeoJSON source, added once the
  // map has settled.
  var miniMarkers = [], miniShapesReady = false, declutterMini = null;

  function miniSetup(inc) {
    if (!mini) return;
    drawMiniMarkers(inc);
    addMiniShapes(inc, 0);
  }

  function clearMiniMarkers() {
    miniMarkers.forEach(function (m) { try { m.remove(); } catch (e) {} });
    miniMarkers = [];
  }

  function drawMiniMarkers(inc) {
    ImageAnnotations.render(mini,inc.id,miniLayersDef().markings);
    if (!mini) return;
    var lo = miniLayersDef();OperationalFilters.places.forEach(function(p){if(lo[p[0]]==null)lo[p[0]]=miniOn[p[0]]===true;});
    clearMiniMarkers();
    var z = mini.getZoom();
    // Labels are shown for the things that matter at any zoom, and only for the
    // quieter layers when there is room. Every label lives inside its own pin
    // element (see js/pins.js), so none of them can float off its marker.
    var named = function (min) { return z >= min; };
    var visibleCameras=lo.camroad?Cams.roadcamsFor(inc.id):[],caseCalls=lo.calls?orderedCalls(inc):[],shownStills=lo.footagestills?FootageStills.rows(inc.id):[];
    function closeTo(a,b){return Math.hypot((a.lat-b.lat)*111320,(a.lng-b.lng)*111320*Math.cos(a.lat*Math.PI/180))<20;}
    function represented(s){return visibleCameras.some(function(c){return c.time_ms&&Math.abs(c.time_ms-s.time_ms)<=180000&&closeTo(c,s);})||(lo.calls&&orderedCalls(inc).some(function(c){return Math.abs(c.time_ms-s.time_ms)<=180000&&closeTo(c,s);}));}

    var add = function (o) {
      try {
        var m = Pins.make(mini, o);
        if (m) miniMarkers.push(m);
        return m;
      } catch (e) { return null; }
    };
    renderMiniReferences();
    WorshipLayer.render(mini,'mini-worship',!!lo.worship);
    if(z>=14)REF.keyPlaces.forEach(function(k){if(lo[MapView.placeLayer(k)])add({kind:'placard',label:k.name,icon:k.kind,lat:k.lat,lng:k.lng,side:'right'});});
    if(lo.highrisk&&z>=14)REF.highRisk.forEach(function(h){add({kind:'placard',label:h.name,icon:'alert',lat:h.lat,lng:h.lng,side:'right'});});
    if(lo.highrise&&z>=14)REF.highRise.forEach(function(h){add({kind:'placard',label:h.name,sub:h.h+' m',icon:'building',lat:h.lat,lng:h.lng,side:'right'});});
    // the incident
    if (lo.incident) add({ kind: 'incident', label:lo.incidentNumbers?inc.id:null, title:inc.title+' · '+inc.place, sub:lo.incidentTypes?inc.type:null,
      sev: inc.severity, serious: true, lat: inc.lat, lng: inc.lng, side: 'right',click:function(){if(window.IncidentForm)IncidentForm.showOnMap(inc,mini);} });
    if(lo.units&&inc.id==='INC-0412'&&window.VehicleMotion)add({kind:'placard',label:VehicleMotion.npc,lat:VehicleMotion.origin[1],lng:VehicleMotion.origin[0],side:'right'});
    // units \u2014 always named, with the callsign
    if (lo.units) Store.where('units', function (u) { return sitUnitVisible(u,inc); }).forEach(function (u) {
      var unitCams=lo.cambody?Cams.bodycamsFor(inc.id).filter(function(b){return b.unit_id===u.id;}):[],unitCam=unitCams[0];
      var unitMarker=add({ kind: 'unit', id:u.id, key: u.kind, label: u.callsign, sub: u.status,cameraId:unitCam&&unitCam.id,cameraCount:unitCams.length,click:unitCam?function(){Cams.previewBody(inc.id,unitCam.id,mini);}:null,
        color: unitColor(u.kind), lat: u.lat, lng: u.lng, side: 'right' });
      if(unitMarker&&u.at_npc)unitMarker.setOffset([u.id==='U-FRCA1'?-17:17,0]);
    });
    // calls
    if (lo.calls) caseCalls.forEach(function (c,i) {
      var callMarker=add({ kind: 'call', order:i+1, label:null, sub:null, description:Pins.callSummary(c), click:function(){Pins.showCall(mini,c,i+1,callMarker&&callMarker.getOffset());},
        lat: c.lat, lng: c.lng, side: 'right', title: c.id + ' \u00b7 ' + U.hhmm(c.time_ms) + ' \u2014 ' + c.text });
      // Calls stay independent evidence. Offset only their display when another
      // evidence marker occupies the same screen area, without changing coordinates.
      var nearby=visibleCameras.concat(shownStills).concat(lo.incident?[inc]:[]);
      var point=mini.project([c.lng,c.lat]);
      if(callMarker&&nearby.some(function(other){
        var p=mini.project([other.lng,other.lat]);
        return Math.hypot(p.x-point.x,p.y-point.y)<42;
      }))callMarker.setOffset([-42,8]);
    });
    if (inc.poi_id && inc.poi_id !== 'POI-02') {
      // sightings, with the no-move ones marked
      if (lo.sightings) {
        Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).forEach(function (x) {
          if(represented(x))return;
          add({ kind: 'sighting', nomove: x.motion === false, lat: x.lat, lng: x.lng,
            title: U.hhmm(x.time_ms) + ' \u00b7 ' + x.source + (x.motion === false ? ' \u2014 NO MOVE' : '') + ' \u2014 ' + x.note });
        });
        // the projected position, drawn the same way the main map draws it
        var info = Projection.info(inc.poi_id);
        if (info.pos&&!inc.demo_scenario) add({ kind: 'projected', confirmed: info.confirmed, lat: info.pos[0], lng: info.pos[1],
          sub: info.confirmed ? 'stopped at last report' : 'a guess between two reports', side: 'right' });
      }
      // the guesses
      if (lo.guesses) {
        Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) {
          if(inc.demo_scenario&&visibleCameras.some(function(c){return closeTo(c,x);}))return;
          add({ kind: 'guess', conf: x.confidence === 'HIGH' ? '#FF4D5E' : x.confidence === 'MEDIUM' ? '#FFB020' : null,
            label: named(13) ? x.label : null, sub: x.confidence,
            lat: x.lat, lng: x.lng, side: 'right',
            title: 'GUESS \u00b7 ' + x.confidence + ' \u2014 ' + x.label + '. ' + x.reason });
        });
      }
    }
    if(lo.footagestills) shownStills.forEach(function(r){miniMarkers.push(FootageStills.gl(mini,r));});
    // cameras
    Cams.roadcamsFor(inc.id).forEach(function (c) {
      if (!OperationalFilters.camera(c,'sit',false)||!lo.camroad) return;
      var cameraMarker=add({ kind: 'camera', label: null, sub:null, off: c.status === 'Offline',
        lat: c.lat, lng: c.lng, side: 'right',
        title: c.id + ' \u00b7 ' + c.name + ' \u00b7 ' + c.status,
        click: function () { Cams.previewRoad(inc.id, c.id, mini,cameraMarker&&cameraMarker.getOffset()); } });
    });
    Cams.bodycamsFor(inc.id).forEach(function (b) {
      if (!OperationalFilters.camera(b,'sit',true)||!lo.cambody||(lo.units&&Store.where('units',function(u){return u.id===b.unit_id&&closeTo(u,b);}).length)) return;
      var bodyMarker=add({ kind: 'bodycam', label: b.id, sub:null,
        lat: b.lat, lng: b.lng, side: 'right',
        title: b.id + ' \u00b7 ' + b.officer + ' \u00b7 ' + b.status,
        click: function () { Cams.previewBody(inc.id, b.id, mini,bodyMarker&&bodyMarker.getOffset()); } });
    });
    // the shared shapes.
    // Polygon annotations and routes render as shapes only. Point symbols retain their markers.
    if (lo.markings) Store.all('annotations').forEach(function (an) {
      if (!Draw.validGeometry(an.geom) || !Draw.accepts(an, inc.id) || an.tool==='route' || an.tool==='cordon' || an.geom.type!=='Point') return;
      var def = (window.Draw && Draw.TOOLS.filter(function (t) { return t.id === an.tool; })[0]) || { name: an.tool, icon: 'pin' };
      var col = an.color || '#FFB020';
      var tip = (an.label || def.name) + (an.protected ? ' \u00b7 PROTECTED REFERENCE' : '') + ' \u2014 ' + def.name;
      var coords=an.geom.type==='Point'?an.geom.coordinates:an.geom.type==='Polygon'?an.geom.coordinates[0][0]:an.geom.coordinates[0];
      var lat = coords[1], lng = coords[0];
      add({ kind: 'anno', tool: an.tool, id:an.id, size:an.size, width:an.width, height:an.height, dblclick:an.tool==='pin'?function(){if(miniDraw)miniDraw.editLabel(an);}:Draw.resizable(an)?function(){Draw.resizePoint(an,mini,'gl');}:null, label: an.label || def.name, color: col,
        protected: !!an.protected, lat: lat, lng: lng, side: 'right', title: tip, click: function () { if (miniDraw) miniDraw.erase(an);if(an.tool==='casualty')CasualtyTemplate.open(inc.id,an.geom.coordinates,an,function(){miniOn.markings=true;applyMini();}); } });
    });
    if (declutterMini) declutterMini();
  }

  // Kept so any older caller still works. The pin colours now come from Pins.
  function annoColor(tool, own) { return own || (window.Draw && Draw.TOOLS.filter(function (t) { return t.id === tool; })[0] || {}).color || '#FFB020'; }

  // The unit colours are the same tokens the flat map and the panels use.
  function unitColor(kind) {
    return ({ frc: '#FF4D5E', patrol: '#60A5FA', k9: '#60A5FA', bike: '#34D399', foot: '#A1A1AA' })[kind] || (['amb','ambulance','pl','rt','fb','lfav','hmv'].indexOf(kind)>=0?'#FF9A3D':'#60A5FA');
  }

  // ---------- shapes for the case map ----------
  // The trail line, the area / route outlines AND the cordon circles.
  // A cordon is stored as a centre Point plus a radius in metres. The flat 2D map draws it as a
  // real dashed circle (L.circle), but this map used to draw nothing at all for it — just a bare
  // pin sitting on its own, which is what made the cordon look like it was floating with no
  // shape around it. MapLibre has no metre-radius circle, so the ring is approximated here with
  // the same maths draw.js uses, so both maps show the same cordon.
  function cordonRing(lng, lat, r, n) {
    var pts = [], k = Math.cos(lat * Math.PI / 180), steps = n || 64;
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      pts.push([lng + (r * Math.cos(a)) / (111320 * k), lat + (r * Math.sin(a)) / 111320]);
    }
    return pts;
  }

  // Every annotation that has a SHAPE (not just a point) becomes a feature for this map.
  function annoShapeFeats() {
    if (!miniLayersDef().markings) return [];
    return Draw.renderGeoJSON(Store.all('annotations').filter(function (a) { return Draw.accepts(a, curId); })).features.filter(function (f) { return f.geometry.type !== 'Point'; }).map(function (f) { f.properties.kind = 'marking'; return f; });
  }

  function trailFeats(inc) {
    if (!inc || !inc.poi_id || inc.poi_id === 'POI-02'||(inc.demo_scenario&&miniLayersDef().potentialroute&&inc.potential_route&&inc.potential_route.length>1)) return [];
    var mv = Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; })
      .sort(function (a, b) { return a.time_ms - b.time_ms; });
    if (mv.length < 2) return [];
    return [{ type: 'Feature', properties: { kind: 'trail' },
      geometry: { type: 'LineString', coordinates: mv.map(function (x) { return [x.lng, x.lat]; }) } }];
  }

  // Push the current shape list into the case map. Safe to call any time: it updates the source
  // in place when it exists and creates it when it does not. This is what keeps the shapes from
  // going stale when a shape is added, moved or erased while the case map is open — previously
  // the source was built once and never refreshed, so new shapes never appeared here at all.
  function potentialRouteFeats(inc) {
    if(!inc||inc.demo_scenario!=='armed-robbery'||!miniLayersDef().potentialroute||!inc.potential_route||inc.potential_route.length<2)return [];
    return [{type:'Feature',properties:{kind:'potential-route',color:'#FFB020',label:'Reported route, illustrative'},geometry:{type:'LineString',coordinates:inc.potential_route||[]}}];
  }

  function refreshMiniShapes(inc) {
    if (!mini) return;
    inc = inc || Store.get('incidents', curId);
    var feats = trailFeats(inc).concat(annoShapeFeats(),potentialRouteFeats(inc));
    var fc = { type: 'FeatureCollection', features: feats };
    var src = mini.getSource('case-shapes');
    if (src) { try { src.setData(fc); } catch (e) {} miniShapesReady = true; return; }
    if (!feats.length) { miniShapesReady = true; return; }
    try {
      mini.addSource('case-shapes', { type: 'geojson', data: fc });
      mini.addLayer({ id: 'mini-shape-halo', type: 'line', source: 'case-shapes',
        filter: ['==', ['get', 'kind'], 'trail'], paint: { 'line-color': '#FF4D5E', 'line-width': 8, 'line-opacity': 0.15 } });
      mini.addLayer({ id: 'mini-shape-trail', type: 'line', source: 'case-shapes',
        filter: ['==', ['get', 'kind'], 'trail'], paint: { 'line-color': '#FF4D5E', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
      // colour comes from the shape itself, so a cordon keeps its own red instead of every
      // shape being painted the same amber.
      mini.addLayer({ id: 'mini-shape-area', type: 'fill', source: 'case-shapes',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': ['coalesce', ['get', 'color'], '#FFB020'], 'fill-opacity':['case',['==',['get','arrow_head'],true],1,0.14] } });
      mini.addLayer({ id: 'mini-shape-line', type: 'line', source: 'case-shapes',
        filter: ['all',['!=',['get','arrow_head'],true],['!=',['geometry-type'],'LineString'],['all',['!=', ['get', 'kind'], 'trail'],['!=',['get','kind'],'potential-route'],['!=',['get','tool'],'route']]],
        paint: { 'line-color': ['coalesce', ['get', 'color'], '#FFB020'], 'line-width': 2.5, 'line-dasharray': [3, 2] } });
      mini.addLayer({id:'mini-shape-route',type:'line',source:'case-shapes',filter:['all',['!=',['geometry-type'],'LineString'],['==',['get','tool'],'route']],layout:{'line-cap':'round'},paint:{'line-color':['get','color'],'line-width':4,'line-dasharray':[0.1,2]}});
      mini.addLayer({id:'mini-shape-potential-route',type:'line',source:'case-shapes',filter:['==',['get','kind'],'potential-route'],layout:{'line-cap':'round'},paint:{'line-color':'#FFB020','line-width':4,'line-dasharray':[0.1,2]}});
      Draw.styledLines(mini,'case-shapes','mini-annotation-style',['==',['get','kind'],'marking']);
      miniShapesReady = true;
    } catch (e) {
      var d2 = (inc && inc.id) || curId;
      setTimeout(function () { refreshMiniShapes(Store.get('incidents', d2)); }, 1200);
    }
  }

  // kept for the callers that only know about the old name
  function addMiniShapes(inc, depth) {
    if (!mini) return;
    if (depth > 6) return;
    refreshMiniShapes(inc);
    if (!miniShapesReady) setTimeout(function () { addMiniShapes(inc, (depth || 0) + 1); }, 1200);
  }

  // kept for callers that used the old source-based path
  function miniPaint(k) {
    return { 'circle-radius': 6, 'circle-color': '#FFB020', 'circle-stroke-color': '#000', 'circle-stroke-width': 1.5 };
  }
  function ensureMiniData(inc) { addMiniShapes(inc, 0); }

  // kept for compatibility; the pins are DOM markers now
  function miniPaint(k) {
    return { 'circle-radius': 6, 'circle-color': '#FFB020', 'circle-stroke-color': '#000', 'circle-stroke-width': 1.5 };
  }


  function renderMiniReferences(){
    if(!mini||!mini.isStyleLoaded())return;var lo=miniLayersDef();View3D.ensureBuildings(mini);
    if(mini.getLayer('sg-3d-buildings'))mini.setLayoutProperty('sg-3d-buildings','visibility',lo.buildings3d?'visible':'none');
    if(!mini.getSource('sit-reference-areas')){
      var features=[];
      REF.highRisk.forEach(function(h){var ring=[],r=h.r||100;for(var i=0;i<=48;i++){var t=i/48*Math.PI*2;ring.push([h.lng+Math.cos(t)*r/(111320*Math.cos(h.lat*Math.PI/180)),h.lat+Math.sin(t)*r/111320]);}features.push({type:'Feature',properties:{kind:'risk',name:h.name},geometry:{type:'Polygon',coordinates:[ring]}});});
      REF.highRise.forEach(function(h){var d=.00022,k=Math.cos(h.lat*Math.PI/180);features.push({type:'Feature',properties:{kind:'height',h:h.h,name:h.name},geometry:{type:'Polygon',coordinates:[[[h.lng-d/k,h.lat-d],[h.lng+d/k,h.lat-d],[h.lng+d/k,h.lat+d],[h.lng-d/k,h.lat+d],[h.lng-d/k,h.lat-d]]]}});});
      mini.addSource('sit-reference-areas',{type:'geojson',data:{type:'FeatureCollection',features:features}});
      mini.addLayer({id:'sit-risk-fill',type:'fill',source:'sit-reference-areas',filter:['==',['get','kind'],'risk'],paint:{'fill-color':'#FF4D5E','fill-opacity':.08}});
      mini.addLayer({id:'sit-risk-line',type:'line',source:'sit-reference-areas',filter:['==',['get','kind'],'risk'],paint:{'line-color':'#FF4D5E','line-width':1.5,'line-dasharray':[3,4]}});
      mini.addLayer({id:'sit-highrise',type:'fill-extrusion',source:'sit-reference-areas',filter:['==',['get','kind'],'height'],paint:{'fill-extrusion-color':'#22D3EE','fill-extrusion-height':['get','h'],'fill-extrusion-opacity':.5}});
    }
    ['sit-risk-fill','sit-risk-line'].forEach(function(id){mini.setLayoutProperty(id,'visibility',lo.highrisk?'visible':'none');});mini.setLayoutProperty('sit-highrise','visibility',lo.highrise?'visible':'none');
  }
  function applyMini() {
    if (!mini) return;
    renderMiniReferences();
    var on = miniLayersDef();
    ImageAnnotations.render(mini,curId,on.markings);
    U.$('#miniMap').setAttribute('data-show-tags',String(showTags));
    var tagsButton=U.$('[data-mini-tags]');if(tagsButton){tagsButton.classList.toggle('off',!showTags);tagsButton.setAttribute('aria-pressed',String(showTags));}
    refreshMiniShapes(Store.get('incidents', curId));
    // the shape layers are best-effort; the pins do not depend on them
    if(mini.getLayer('mini-shape-potential-route'))mini.setLayoutProperty('mini-shape-potential-route','visibility',on.potentialroute?'visible':'none');
    ['mini-shape-halo', 'mini-shape-trail'].forEach(function (id) {
      if (mini.getLayer(id)) mini.setLayoutProperty(id, 'visibility', on.sightings ? 'visible' : 'none');
    });
    ['mini-annotation-style-solid','mini-annotation-style-dotted','mini-shape-area', 'mini-shape-line','mini-shape-route'].forEach(function (id) {
      if (mini.getLayer(id)) mini.setLayoutProperty(id, 'visibility', on.markings ? 'visible' : 'none');
    });
    U.$$('[data-mini]').forEach(function (b) {
      var k = b.getAttribute('data-mini');
      var onK = k === 'cameras' ? (on.camroad && on.cambody) : !!on[k];
      b.classList.toggle('off', !onK);
      b.setAttribute('aria-pressed', String(!!onK));
    });
    // the pins are DOM markers, so they are redrawn rather than toggled by layer visibility
    var incNow = Store.get('incidents', curId);
    if (incNow) drawMiniMarkers(incNow);
  }

  function sizeMini() { if (mini) { try { mini.resize(); } catch (e) {} } }

  function fitMini(inc) {
    if (!mini || !inc) return;
    // Frame the CASE, not the whole island: the reference shapes belong to other stations and
    // are up to 17 km away, so including them shrank the case pins to a cluster.
    var pts = [[inc.lng, inc.lat]];
    var positions=inc.report_form&&inc.report_form.positions||{};Object.keys(positions).forEach(function(key){var p=positions[key];if(Number.isFinite(p.lat)&&Number.isFinite(p.lng))pts.push([p.lng,p.lat]);});
    Store.where('units', function (u) { return u.incident_id === inc.id || u.home_incident_id === inc.id; }).forEach(function (u) { pts.push([u.lng, u.lat]); });
    Store.where('calls', function (c) { return c.incident_id === inc.id; }).forEach(function (c) { pts.push([c.lng, c.lat]); });
    if (inc.poi_id) {
      Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).forEach(function (x) { pts.push([x.lng, x.lat]); });
      Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) { pts.push([x.lng, x.lat]); });
    }
    FootageStills.rows(inc.id).forEach(function(r){pts.push([r.lng,r.lat]);});
    Cams.roadcamsFor(inc.id).forEach(function (c) { pts.push([c.lng, c.lat]); });
    Cams.bodycamsFor(inc.id).forEach(function (b) { pts.push([b.lng, b.lat]); });
    var b = new maplibregl.LngLatBounds(pts[0], pts[0]);
    pts.forEach(function (p) { b.extend(p); });
    var el = U.$('#miniMap');
    var w = el ? el.clientWidth : 600, h = el ? el.clientHeight : 500;
    var padX = Math.min(70, Math.round(w * 0.12));
    mini.fitBounds(b, { padding: { top: 70, bottom: Math.round(h * 0.18), left: padX, right: padX }, pitch: 45, bearing: -18, maxZoom: 16.5, duration: 0 });
    miniNotice('');
  }

  function miniNotice(html) {
    var n = U.$('#miniNotice'); if (!n) return;
    if (!html) { n.hidden = true; return; }
    n.hidden = false; n.className = 'map-notice'; n.innerHTML = html;
  }

  // keep the case map pointed at its case; the user can unlock to look around freely
  function miniDrawInit() {
    if (!mini) return null;
    return Draw.attachGL(mini, { toolbar: U.$('#miniDrawBar'), hintEl: U.$('#miniHint'), sourceId: 'case-drawing-preview',onSave:function(row){if(row.tool==='text'||row.tool==='note'){showTags=true;U.lsSet('situationMapTags',true);}miniOn.markings=true;U.lsSet('miniLayers',miniOn);applyMini();}, incidentId: function () { return curId; }, isActive: function () { return App.screen() === 'sit' && view === 'detail'; } });
  }
  // ---------- body camera, inside the case ----------
  function openBodyInCase(incId, camId) {
    if (App.screen() !== 'sit') App.setScreen('sit');
    if (curId !== incId || view !== 'detail') { curId = incId; view = 'detail'; U.lsSet('sitCase', incId); U.lsSet('sitView', 'detail'); render(); }
    var ov = U.$('#bodyOverlay');
    if (bodyCleanup) bodyCleanup();
    var vid = U.uid('v');
    var inc = Store.get('incidents', incId);
    ov.hidden = false;
    ov.innerHTML = '<div class="cf-head" style="cursor:default">' + ic('video', 15) + '<span class="title">BODY CAMERAS · ' + esc(inc.id) + ' — inside this case</span>' +
      '<button class="btn sm" data-bclose>' + ic('chevL', 13) + ' Back to case map</button></div>' +
      '<div style="padding:12px;flex:1;min-height:0">' + Cams.bodyViewerHtml(vid, incId) + '</div>';
    bodyCleanup = Cams.wireViewer(ov, vid, incId, camId);
    ov.querySelector('[data-bclose]').onclick = closeBody;
  }
  function closeBody() {
    var ov = U.$('#bodyOverlay'); if (!ov) return;
    if (bodyCleanup) { bodyCleanup(); bodyCleanup = null; }
    ov.hidden = true; ov.innerHTML = '';
  }

  // ---------- light refresh ----------
  function refreshLive() {
    if (App.screen() !== 'sit') return;
    if (view === 'list') { renderList(); return; }
    var inc = Store.get('incidents', curId); if (!inc) return;
    var f = U.$('[data-livefeed]'); if (f) refreshFeed(inc,f);
    // keep the chip values and heading pills current — they are replaced in place so the
    // user's scroll position and fold state are untouched
    var counts = {
      units: Store.where('units', function (u) { return u.incident_id === inc.id; }).length,
      calls: Store.where('calls', function (x) { return x.incident_id === inc.id; }).length,
      bodycams: Cams.bodycamsFor(inc.id).length,
      roadcams: Cams.roadcamsFor(inc.id).length,
      reports: inc.poi_id ? Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).length : 0
    };
    U.$$('#report [data-cnt]').forEach(function (el) {
      var k = el.getAttribute('data-cnt');
      if (counts[k] == null) return;
      if (k === 'reports') el.textContent = counts[k] + ' reports';
      else if (k === 'calls' && /calls/.test(el.textContent)) el.textContent = counts[k] + ' calls';
      else el.textContent = counts[k];
    });
    var callList=U.$('.evidence-call-order');if(callList){var temp=document.createElement('div');temp.innerHTML=callsHtml(inc);var next=temp.querySelector('.evidence-call-order');if(next)callList.innerHTML=next.innerHTML;}
    renderCF(inc);
    renderStills(inc);
  }

  // ---------- report column: resize, float, slim ----------
  var RW = { min: 300, max: 900 };
  function reportState() {
    return U.lsGet('rp.state', { w: null, floating: false, slim: false, left: null, top: null, h: null });
  }
  function saveReport(st) { U.lsSet('rp.state', st); }
  function applyReport() {
    var st = reportState(), el = U.$('#report'), body = U.$('#sitDetail');
    if (!el) return;
    el.classList.toggle('floating', !!st.floating);
    el.classList.remove('slim');
    el.style.width = (st.floating && st.w) ? st.w + 'px' : '';
    if (st.floating) {
      if (!el.style.zIndex) UI.bringToFront(el);
      el.style.left = st.left || '40px'; el.style.top = st.top || '80px';
      el.style.height = (st.h || 520) + 'px'; el.style.maxHeight = 'calc(100vh - 120px)';
    } else {
      el.style.left = ''; el.style.top = ''; el.style.height = ''; el.style.maxHeight = ''; el.style.zIndex = '';
    }
    if (body) {
      // single-column grid only when the report is lifted out, so the map fills the space
      body.classList.toggle('report-out', !!st.floating);
      // docked: drive the column width from the grid so the map takes what is left
      body.style.gridTemplateColumns = '';
      body.style.setProperty('--report-width',st.w ? st.w+'px' : '32%');
    }
    var popButton=el.querySelector('[data-rp="float"]');
    if(popButton){
      var label=st.floating?'Dock report':'Pop out report';
      popButton.title=label;popButton.setAttribute('aria-label',label);
      popButton.setAttribute('aria-pressed',String(!!st.floating));
      popButton.innerHTML=ic(st.floating?'dock':'float',15);
    }
    var grab = el.querySelector('.rp-grab');
    if (grab) grab.setAttribute('aria-valuenow', Math.round(el.getBoundingClientRect().width));
    var wEl = el.querySelector('.rp-bar .rp-w b');
    if (wEl) wEl.textContent = Math.round(el.getBoundingClientRect().width);
  }
  function ensureReportChrome() {
    var el = U.$('#report'); if (!el) return;
    var st = reportState();
    var existing = el.querySelector('.rp-grab');
    if (existing) {
      // already present for this render — just refresh the width readout
      var w = el.querySelector('.rp-bar .rp-w b'); if (w) w.textContent = Math.round(el.getBoundingClientRect().width);
      var slimBtn = el.querySelector('.rp-bar [data-rp="slim"]');
      if (slimBtn) slimBtn.classList.toggle('on', !!st.slim);
      var floatBtn = el.querySelector('.rp-bar [data-rp="float"]');
      if (floatBtn) { floatBtn.classList.toggle('on', !!st.floating); floatBtn.title = st.floating ? 'Dock back' : 'Float this report'; }
      return;
    }
    // the resize handle on the right edge (drag left/right)
    var grab = U.el('div', 'rp-grab');
    grab.setAttribute('role', 'separator');
    grab.setAttribute('aria-orientation', 'vertical');
    grab.title = 'Drag to resize';
    el.appendChild(grab);
    grab.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var st = reportState();
      if (st.floating) return;                 // floating windows use the corner instead
      var startX = e.clientX, startW = el.getBoundingClientRect().width;
      grab.setPointerCapture && grab.setPointerCapture(e.pointerId);
      el.classList.add('resizing');
      function mv(ev) {
        var w = Math.max(RW.min, Math.min(RW.max, startW - (ev.clientX - startX)));
        st.w = Math.round(w); saveReport(st);
        var b = U.$('#sitDetail'); if (b) b.style.setProperty('--report-width',st.w+'px');
      }
      function up() {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
        el.classList.remove('resizing'); U.emit('layout');
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
    // Native corner resizing stays attached to the floating window while its content scrolls.
    if (!el._rpResizeObserver && typeof ResizeObserver !== 'undefined') {
      el._rpResizeObserver=new ResizeObserver(function(){
        var current=reportState();if(!current.floating)return;
        var rect=el.getBoundingClientRect();
        current.w=Math.round(rect.width);current.h=Math.round(rect.height);saveReport(current);
      });
      el._rpResizeObserver.observe(el);
    }
    // persistent listeners, bound once to the element that survives re-renders
    if (!el._rpBound) {
      el._rpBound = true;
      // With the accordion switch on, clicking a heading switches which module is open
      // instead of folding just that one.
      el.addEventListener('click', function (e) {
        if (!locked()) return;
        var h = e.target.closest('.rsec > .sec-head');
        if (!h || e.target.closest('button, input, select')) return;
        e.stopPropagation();
        e.preventDefault();
        applyLock(h, null);
      }, true);
      // one click handler for every report control, including the dock-back button in the header
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-rp]'); if (!b) return;
        var st2 = reportState(), a = b.getAttribute('data-rp');
        if (a === 'slim') { st2.slim = !st2.slim; if (st2.slim) st2.floating = false; }
        if (a === 'float') { st2.floating = !st2.floating; if (st2.floating) { st2.w = st2.w || Math.round(el.getBoundingClientRect().width); st2.h = st2.h || 520; } }
        saveReport(st2); applyReport(); U.emit('mapresize');
      });
      // drag the header to move the report while it is floating
      el.addEventListener('pointerdown', function (e) {
        var st2 = reportState();
        if (!st2.floating) return;
        if (!e.target.closest('.report-head') && !e.target.closest('.rp-bar')) return;
        if (e.target.closest('button, input, select, .rp-grab, .rp-corner')) return;
        e.preventDefault();
        var r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        function mv(ev) {
          st2.left = Math.max(0, Math.min(window.innerWidth-r.width, ev.clientX - ox)) + 'px';
          st2.top = Math.max(50, Math.min(window.innerHeight-60, ev.clientY - oy)) + 'px';
          el.style.left = st2.left; el.style.top = st2.top; saveReport(st2);
        }
        function up() { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); }
        document.addEventListener('pointermove', mv);
        document.addEventListener('pointerup', up);
      });
      U.on('layout', applyReport);
      applyReport();
    }
  }

  function wireIncidentTooltip() {
    var bar=U.$('#caseBar'),tip=document.createElement('div'),active=null;
    tip.id='incidentDescriptionTooltip';tip.className='incident-description-tooltip';
    tip.setAttribute('role','tooltip');tip.hidden=true;document.body.appendChild(tip);
    function hide(){
      if(active)active.removeAttribute('aria-describedby');
      active=null;tip.hidden=true;
    }
    function show(button){
      if(!button)return;
      hide();active=button;
      tip.textContent=button.getAttribute('data-incident-description');
      button.setAttribute('aria-describedby',tip.id);tip.hidden=false;
      var r=button.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
      tip.style.top=Math.max(8,Math.min(r.bottom+8,window.innerHeight-h-8))+'px';
    }
    bar.addEventListener('pointerover',function(e){
      var b=e.target.closest('[data-incident-description]');
      if(b&&b!==active)show(b);
    });
    bar.addEventListener('pointerout',function(e){
      if(active&&!active.contains(e.relatedTarget))hide();
    });
    bar.addEventListener('focusin',function(e){show(e.target.closest('[data-incident-description]'));});
    bar.addEventListener('focusout',hide);
    document.addEventListener('click',hide);
    document.addEventListener('scroll',hide,true);
    document.addEventListener('keydown',function(e){if(e.key==='Escape')hide();});
    window.addEventListener('resize',hide);
  }
  function init() {
    initSitLayersPanel();
    wireIncidentTooltip();
    U.$('#sitListWrap').addEventListener('input',function(e){if(!e.target.matches('[data-sit-incident-search]'))return;incidentQuery=e.target.value;if(incidentQuery.trim()){listFilter='all';severityFilter='all';U.lsSet('sitFilter','all');U.lsSet('sitSeverityFilter','all');}showAllIncidents=false;renderList();});
    U.$('#sitListWrap').addEventListener('change',function(e){if(!e.target.matches('[data-sit-severity]'))return;severityFilter=e.target.value;showAllIncidents=false;U.lsSet('sitSeverityFilter',severityFilter);renderList();});
    U.$('#sitListWrap').addEventListener('click', function (e) {
      var t = e.target.closest('[data-open-case]');
      if (t) openCase(t.getAttribute('data-open-case'));
      if(e.target.closest('[data-sit-more]')){showAllIncidents=!showAllIncidents;renderList();}
      var f = e.target.closest('[data-sfilter]');
      if (f) { showAllIncidents=false;listFilter = f.getAttribute('data-sfilter'); U.lsSet('sitFilter', listFilter); renderList(); }
    });
    U.on('ops:place',function(change){miniOn[change.key]=change.value;U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();});
    U.on('ops:reset',function(ctx){if(ctx!=='sit')return;Object.keys(miniOn).forEach(function(key){miniOn[key]=false;});U.lsSet('miniLayers',miniOn);sitResourceFilter={scope:'incident',division:'all',kind:'all',status:'all'};U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();renderSitLayers();});U.on('ops:reveal',function(layers){layers.forEach(function(key){miniOn[key]=true;});U.lsSet('miniLayers',miniOn);applyMini();});
    U.$('#sitLayersPanel').addEventListener('change',function(e){var key=e.target.dataset.sitResource;if(!key)return;sitResourceFilter[key]=e.target.value;U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();renderSitLayers();});
    U.$('#sitLayersPanel').addEventListener('click', function (e) {
      var layer=e.target.closest('[data-sit-layer]');if(layer){var key=layer.dataset.sitLayer;miniOn[key]=miniOn[key]===false;U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();return;}
      if(e.target.closest('[data-sit-layer-reset]')){OperationalFilters.reset('sit',false);MapView.LAYERS.forEach(function(l){miniOn[l.id]=l.def;});sitResourceFilter={scope:'incident',division:'all',kind:'all',status:'all'};U.lsSet('miniLayers',miniOn);U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();render();return;}
    });
    U.$('#report').addEventListener('click', function (e) {
      if(e.target.closest('[data-summarise-situation]')){SituationSummary.generate(curId);return;}
      if(e.target.closest('[data-feed-history]')){feedExpanded[curId]=!feedExpanded[curId];var inc=Store.get('incidents',curId),f=U.$('[data-livefeed]');if(inc&&f)refreshFeed(inc,f);return;}
      var lk = e.target.closest('[data-lock]');
      if (lk) { U.lsSet('rp.lock', !locked()); applyLock(); return; }
      var b = e.target.closest('[data-report-all]');
      if (!b) return;
      var fold = b.getAttribute('data-report-all') === '1';
      U.$$('#report .rsec').forEach(function (sec) {
        sec.classList.toggle('folded', fold);
        UI.setFolded(sec.getAttribute('data-sec'), fold);
        var hd = sec.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(!fold));
      });
      // "Open all" means the user wants to work section by section
      if (!fold && locked()) { U.lsSet('rp.lock', false); applyLock(); }
    });
    ensureReportChrome();
    U.$('#caseBar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-case]'); if (b) openCase(b.getAttribute('data-case'));
      if (e.target.closest('[data-sback]')) {showAllIncidents=true;backToList();}
    });
    U.$('#miniToggles').innerHTML='<button type="button" class="map-fit-button" data-mini-fit aria-label="Fit case on map" title="Fit case">'+'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="2"/><path d="M9 6H6v3m9-3h3v3M6 15v3h3m9-3v3h-3"/></svg>'+'</button>';
    U.$('#miniToggles').addEventListener('click', function (e) {
      if(e.target.closest('[data-summarise-situation]')){SituationSummary.generate(curId);return;}
      if(e.target.closest('[data-mini-tags]')){showTags=!showTags;U.lsSet('situationMapTags',showTags);applyMini();return;}
      if (e.target.closest('[data-mini-fit]')) { fitMini(Store.get('incidents', curId)); return; }
      var b = e.target.closest('[data-mini]'); if (!b) return;
      var k = b.getAttribute('data-mini'); miniOn[k] = !miniOn[k]; U.lsSet('miniLayers', miniOn); applyMini();
    });
    document.addEventListener('click', function (e) {
      var f = e.target.closest('[data-fly]');
      if (f && mini && App.screen() === 'sit') {
        var p = f.getAttribute('data-fly').split(',');
        var callId=f.getAttribute('data-call-id'),call=callId&&Store.get('calls',callId);
        if(call){miniOn.calls=true;U.lsSet('miniLayers',miniOn);applyMini();var rows=Pins.orderedCalls(call.incident_id);Pins.showCall(mini,call,rows.findIndex(function(c){return c.id===call.id;})+1);}
        try { mini.flyTo({ center: [+p[1], +p[0]], zoom: 17, duration: U.lessMotion() ? 0 : 500 }); } catch (err) {}
      }
    });
    setInterval(function () {
      U.$$('[data-ago]').forEach(function (el) { el.textContent = U.ago(+el.getAttribute('data-ago')); });
    }, 1000);
    U.on('live', refreshLive);
    // Keep the case map's shapes and pins in step with the shared lists. Without this the
    // shapes froze at whatever existed when the case was first opened.
    U.on('store:annotations', function () {
      if (!mini) return;
      refreshMiniShapes(Store.get('incidents', curId));
      var incNow = Store.get('incidents', curId);
      if (incNow) drawMiniMarkers(incNow);
    });
    function refreshSubject(){
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);if(!inc)return;
      var poi=Store.poiForIncident(inc),own=U.$('#mod-person > .sec-body > .own');
      if(poi&&own){own.innerHTML=Person.profileHtml(poi.id);Person.paintAll(own);}
      else if(!!poi!==!!own){render();return;}
      renderStills(inc);
    }
    ['pois','incidents','identifications'].forEach(function(t){U.on('store:'+t,refreshSubject);});
    U.on('store:poi_images',function(){
      refreshSubject();
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);if(!inc)return;
      renderStills(inc);if(mini)drawMiniMarkers(inc);
    });
    U.on('layout',function(){requestAnimationFrame(function(){if(App.screen()==='sit'&&view==='detail'){sizeMini();var inc=Store.get('incidents',curId);if(inc)renderStills(inc);}});});
    U.on('store:sightings', function () {
      if (!mini) return;
      refreshMiniShapes(Store.get('incidents', curId));
    });
    U.on('data', function () { if (App.screen() === 'sit') {render();if(mini&&window.POIUpdates)POIUpdates.anchor(mini);} });
    U.on('manhunt:motion',function(){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412'||!mini)return;
      miniMarkers.forEach(function(marker){var opts=marker._opts;if(!opts||opts.kind!=='unit'||!opts.id)return;var unit=Store.get('units',opts.id);if(!unit)return;marker.setLngLat([unit.lng,unit.lat]);if(unit.at_npc)marker.setOffset([unit.id==='U-FRCA1'?-17:17,0]);else marker.setOffset([0,0]);var element=marker.getElement();if(element)element.title=unit.callsign+' · '+unit.status+' · '+(unit.destination||'');});
    });
    U.on('manhunt:arrival',function(){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412')return;
      refreshLive();if(mini)applyMini();
    });
    U.on('manhunt:step',function(update){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412')return;
      if(mini&&(!window.Manhunt||!Manhunt.isPlaying()))fitMini(Store.get('incidents',curId));
      if(update&&update.imageId){
        stillsMin=false;U.lsSet('stills.min',false);renderStills(Store.get('incidents',curId));
        var image=Store.get('poi_images',update.imageId);
        if(image&&image.camera_id&&mini){
          miniOn.cameras=true;U.lsSet('miniLayers',miniOn);applyMini();
          if(window.POIUpdates&&POIUpdates.pending()){
            POIUpdates.anchor(mini);
          }else Manhunt.setSightingWindow(Cams.previewRoad(curId,image.camera_id,mini));
        }
      }
    });
    ['intel_log','ops_actions'].forEach(function(table){U.on('store:'+table,function(){if(App.screen()==='sit'&&view==='detail')refreshLive();});});
  }

  // exposure for the verifier
  window.__mini = { map: function () { return mini; }, fit: function () { return fitMini(Store.get('incidents', curId)); }, apply: function () { return applyMini(); }, defs: function () { return miniLayersDef(); }, on: function () { return miniOn; } };

  window.Situation = {
    init: init, render: render, openCase: openCase, backToList: backToList, current: function () { return curId; },
    view: function () { return view; }, openBodyInCase: openBodyInCase, closeBody: closeBody, serious: seriousAll,
    paintThumb: paintThumb, countsOf: countsOf, mini: function () { return mini; }, draw: function () { return miniDraw; },
    showFormLocations:function(inc){if(!inc||curId!==inc.id)return;miniOn.markings=true;U.lsSet('miniLayers',miniOn);applyMini();if(miniDraw)miniDraw.render();fitMini(inc);},
    refreshMiniShapes: function () { return refreshMiniShapes(Store.get('incidents', curId)); },
    renderStills: renderStills, rsec: rsec
  };
})();
