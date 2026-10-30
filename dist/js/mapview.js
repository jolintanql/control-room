/* mapview.js — Screen 1: MAP. Main Leaflet map with 11 layer switches, hover, click, popups.
   This screen does NOT show a list of free police units (they appear only as map pins). */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  var LAYERS = [
    { id: 'incidents', name: 'Incidents', def: true },
    { id: 'calls', name: 'Calls', def: true },
    { id: 'units', name: 'Resources', def: true },
    { id: 'markings', name: 'Markings', def: true },
    { id: 'incidentNumbers', name: 'Incident numbers', def: true },
    { id: 'incidentTypes', name: 'Incident types', def: true },
    { id: 'roadcams', name: 'Road cameras', def: false },
    { id: 'policeplaces', name: 'Police stations', def: false },
    { id: 'hospitals', name: 'Hospitals', def: false },
    { id: 'checkpoints', name: 'Checkpoints', def: false },
    { id: 'transport', name: 'Transport hubs', def: false },
    { id: 'worship', name: 'Places of worship', def: true },
    { id: 'highrisk', name: 'High-risk sites', def: false },
    { id: 'highrise', name: 'High-rise', def: false },
    { id: 'buildings3d', name: '3D buildings', def: true }
  ];
  ['firestations','government','schools','embassies','carehomes','protectedzones','restrictedzones','flyzones','aerodromes','armycamps'].forEach(function(id){LAYERS.push({id:id,name:id,def:false});});
  var layerOn = U.lsGet('layers', {});
  delete layerOn.trail;
  delete layerOn.bodycams; // Body cameras belong to Situation Picture only.
  LAYERS.forEach(function (l) { if (layerOn[l.id] == null) layerOn[l.id] = l.def; });

  var resourceFilter = U.lsGet('map.resourceFilter', {division:'all',kind:'all'});
  if(!resourceFilter.status)resourceFilter.status='all';
  var incidentFilter=Object.assign({severity:'all',type:'all',query:'',ids:[]},U.lsGet('map.incidentFilter',{}));
  delete incidentFilter.status;incidentFilter.severity='all';incidentFilter.type='all';if(!Array.isArray(incidentFilter.ids))incidentFilter.ids=[];incidentFilter.query='';
  function incidentVisible(i){
    var query=String(incidentFilter.query||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    return (!incidentFilter.ids.length||incidentFilter.ids.indexOf(i.id)>=0)&&OperationalFilters.incident(i,'map')&&(incidentFilter.severity==='all'||i.severity===incidentFilter.severity)&&(incidentFilter.type==='all'||i.type===incidentFilter.type)&&(!query||String(i.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'').indexOf(query)>=0);
  }
  function setIncidentFilter(key,value){if(['severity','type','query','ids'].indexOf(key)<0)return;incidentFilter[key]=value;U.lsSet('map.incidentFilter',incidentFilter);render();}
  function resetFilters(){OperationalFilters.reset('map',false);incidentFilter={severity:'all',type:'all',query:'',ids:[]};resourceFilter={division:'all',kind:'all',status:'all'};U.lsSet('map.incidentFilter',incidentFilter);U.lsSet('map.resourceFilter',resourceFilter);render();}
  function unitVisible(u) { return OperationalFilters.unit(u,'map'); }
  function setResourceFilter(key, value) {
    if (key !== 'division' && key !== 'kind' && key !== 'status') return;
    resourceFilter[key] = value; U.lsSet('map.resourceFilter', resourceFilter); render();
  }
  function placeLayer(k) { return OperationalFilters.category(k); }
  var map, groups = {}, drawCtl, selectedId = U.lsGet('selInc', null), mode3d = false;
  var labelZoom = [];   // markers whose names only show once the map is zoomed in enough

  /* One pin = one Leaflet marker, built by the shared Pins module (js/pins.js). The 3D vector
     map and the case map use the very same builder, so all three maps cannot diverge in either
     their looks or their behaviour. Pins.leafletIcon returns a square divIcon of the pin's own
     size with the anchor at its centre, so the dot lands exactly on the coordinate and the name —
     a child of that same element — keeps a constant distance from it at every zoom. */
  function pin(kind, inner, lat, lng, o) {
    o = o || {};
    return L.marker([lat, lng], {
      zIndexOffset: o.zIndex == null ? 600 : o.zIndex,
      riseOnHover: !!o.rise,
      icon: Pins.leafletIcon({
        kind: kind, order:o.order, label: o.label || null, sub: o.sub || null, color: o.color,
        key: o.key, sev: o.sev, serious: o.serious, tool: o.tool, protected: o.protected,
        nomove: o.nomove, confirmed: o.confirmed, off: o.off, icon: o.icon, side: o.side
      })
    });
  }

  // A label on its own (no icon), used at high zoom for things that are just a name.
  function lblPin(latlng, html, cls, side) {
    return L.marker(latlng, {
      interactive: false, keyboard: false, zIndexOffset: 250,
      icon: L.divIcon({ className: 'lbl-mk', iconSize: [0, 0], iconAnchor: [0, 0],
        html: '<span class="lbl ' + (cls || '') + '" style="' +
              (side === 'left' ? 'right:14px' : 'left:14px') + '">' + html + '</span>' })
    });
  }
  function unitColor(kind) {
    return ({ frc: '#FF4D5E', patrol: '#60A5FA', k9: '#60A5FA', bike: '#34D399', foot: '#A1A1AA' })[kind] || (['amb','ambulance','pl','rt','fb','lfav','hmv'].indexOf(kind)>=0?'#FF9A3D':'#60A5FA');
  }
  // Names are placed away from the middle so they do not sit on top of the case pins.
  function sideFor(lng) { return lng > 103.860 ? 'left' : 'right'; }
  function lbl(cls, txt) { return '<span class="lbl-t">' + esc(txt) + '</span>'; }
  function sevCls(s) { return 'sev-' + String(s || 'low').toLowerCase(); }

  function popupInc(inc) {
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    return '<div>' + UI.sevBadge(inc.severity) + ' ' + UI.statusBadge(inc.status) +
      '<div class="pop-title">' + esc(inc.title) + '</div>' +
      '<div class="muted">' + esc(inc.id) + ' · ' + esc(inc.place) + ' · ' + U.hhmm(inc.reported_at_ms) + '</div>' +
      '<div style="margin-top:6px">' + esc(inc.summary || '') + '</div>' +
      '<div class="muted" style="margin-top:6px">' + units.length + ' unit(s) assigned</div>' +
      '<div class="pop-row">' +
      (Rules.isSerious(inc) ? '<button class="btn sm primary" data-open-case="' + inc.id + '">' + ic('file', 13) + ' Open resources</button>'
        : '<span class="muted">No situation report — only Critical or High open cases get one.</span>') +
      '</div></div>';
  }

  function render() {
    if (!map) return;
    // Remove every pin, then plot them again from the current data. Nothing is reused between
    // renders, so a pin can never be left holding a stale position or a detached name.
    Object.keys(groups).forEach(function (k) { groups[k].clearLayers(); });
    labelZoom = [];
    pinIndex = [];
    var z = map.getZoom();
    var named = {
      incident: z >= 13, unit: true, call: z >= 15, camera: z >= 14.5,
      ref: z >= 13.5
    };

    // Incidents. Only Critical / High open cases (the "serious" rule used everywhere else) come
    // in with their reference. The rest are dots until you zoom in — ten long names at island
    // scale is what buried the map.
    Store.all('incidents').filter(incidentVisible).forEach(function (inc) {
      var ser = Rules.isSerious(inc);
      var show = ser || MapView.selected() === inc.id || named.incident;
      var m = pin('incident', ic('alert', 15), inc.lat, inc.lng, {
        label: layerOn.incidentNumbers ? inc.id : null, sub: layerOn.incidentTypes ? inc.type : null, sev: inc.severity, serious: ser,
        side: 'top', zIndex: ser ? 900 : 500, rise: true });
      m.bindTooltip('<b>' + esc(inc.title) + '</b><br>' + esc(inc.severity) + ' · ' + esc(inc.status) + ' · ' + esc(inc.place), { className: 'tip', direction: 'top', offset: [0, -14] });
      m.bindPopup(popupInc(inc), { maxWidth: 300 });
      m.on('click', function () { select(inc.id, false); });
      groups.incidents.addLayer(m);
      track(m, show ? 3 : 0, inc.lng);
    });

    // Units. The callsign IS the point of these pins, so each is created with its name; the
    // settle() pass below hides only the names that would collide.
    Store.all('units').filter(unitVisible).forEach(function (u) {
      var m = pin('unit', ic(UI.UNIT_ICON[u.kind], 13), u.lat, u.lng, {
        label: u.callsign, color: unitColor(u.kind), key: u.kind, side: sideFor(u.lng), zIndex: 700 });
      m.bindTooltip('<b>' + esc(u.callsign) + '</b> · ' + esc(UI.UNIT_KIND[u.kind]) + '<br>' + esc(u.status) + (u.incident_id ? ' · ' + esc(u.incident_id) : ''), { className: 'tip', direction: 'top', offset: [0, -12] });
      m.bindPopup('<div>' + UI.statusBadge(u.status) + '<div class="pop-title">' + esc(u.callsign) + '</div><div class="muted">' + esc(UI.UNIT_KIND[u.kind]) + ' · ' + esc(u.crew) + '</div>' +
        (u.incident_id ? '<div style="margin-top:6px">Assigned to ' + esc(u.incident_id) + '</div>' : '') + '</div>');
      m._unitId=u.id;groups.units.addLayer(m);
      // a unit on a case outranks one that is merely available when names compete
      track(m, u.incident_id ? 2 : 1, u.lng);
    });

    // Calls. 55 of them: the reference is drawn for all, the name waits until there is room.
    Store.all('calls').forEach(function (c) {
      var cp = Store.get('caller_profiles', c.caller_profile_id) || {};
      var m = pin('call', ic('phone', 11), c.lat, c.lng, {
        label: named.call ? c.id : null, side: sideFor(c.lng), zIndex: 400 });
      m.bindTooltip('<b>' + esc(c.id) + '</b> · ' + U.hhmm(c.time_ms) + '<br>' + esc(cp.label || 'Caller') + '<br><i>"' + esc(c.text) + '"</i>', { className: 'tip', direction: 'top', offset: [0, -10] });
      m.on('click', function () { if (c.incident_id) select(c.incident_id, true); });
      groups.calls.addLayer(m);
      track(m, named.call ? 1 : 0, c.lng);
    });

    // POI image annotations belong to Situation Picture only.

    // road cameras
    Store.all('traffic_cameras').forEach(function (c) {
      if(!OperationalFilters.camera(c,'map',false))return;
      var m = pin('camera', ic('cctv', 11), c.lat, c.lng, {
        label: named.camera ? c.id : null, sub: named.camera ? c.name : null,
        off: c.status === 'Offline', side: sideFor(c.lng), zIndex: 300 });
      m.bindTooltip('<b>' + esc(c.id) + '</b> · ' + esc(c.name) + '<br>' + esc(c.status) + (c.watch ? ' · VOI WATCH' : ''), { className: 'tip' });
      m.on('click', function () { Cams.openRoad(c.incident_ids && c.incident_ids[0], c.id); });
      groups.roadcams.addLayer(m);
      track(m, named.camera ? 1 : 0, c.lng);
    });
    // reference layers: names only, and only when zoomed in enough to hold them
    REF.keyPlaces.forEach(function (k) {
      var m = pin('placard', '', k.lat, k.lng, { label: named.ref ? k.name : null, icon: named.ref ? k.kind : null, side: sideFor(k.lng), zIndex: 100 });
      m.bindTooltip(esc(k.name), { className: 'tip' });
      if (groups[placeLayer(k)]) groups[placeLayer(k)].addLayer(m);
    });
    WorshipLayer.data().features.forEach(function(f){
      var points=f.geometry.coordinates[0].map(function(c){return [c[1],c[0]];});
      var halo=L.polygon(points,{color:'#FFF2C3',weight:4,opacity:0.45,fill:false,interactive:false});
      var highlight=L.polygon(points,{color:'#F2D16B',weight:2.2,opacity:1,fillColor:'#F2D16B',fillOpacity:0.28});
      highlight.bindTooltip('<b>'+esc(f.properties.name)+'</b><br>'+esc(f.properties.category),{className:'tip',sticky:true});
      groups.worship.addLayer(halo);groups.worship.addLayer(highlight);
    });
    REF.highRisk.forEach(function (h) {
      var c = L.circle([h.lat, h.lng], { radius: h.r, color: '#FF4D5E', weight: 1.5, dashArray: '3 4', fillColor: '#FF4D5E', fillOpacity: 0.08 });
      c.bindTooltip('<b>High-risk site</b><br>' + esc(h.name), { className: 'tip', sticky: true });
      groups.highrisk.addLayer(c);
    });
    REF.highRise.forEach(function (h) {
      var m = pin('placard', '', h.lat, h.lng, { label: named.ref ? h.h + ' m' : null, icon: named.ref ? 'building' : null, sub: named.ref ? h.name : null, side: sideFor(h.lng) });
      m.bindTooltip('<b>' + esc(h.name) + '</b><br>About ' + h.h + ' m tall', { className: 'tip' });
      groups.highrise.addLayer(m);
    });

    applyLayers();
    applyZoomLabels();
    settle();
  }

  // Pins whose name competes for room, with a rank so the important ones win (see settle()).
  var pinIndex = [];
  function track(m, rank, lng) {
    if (!rank) return;
    pinIndex.push({ m: m, rank: rank, side: sideFor(lng) });
  }

  /* ------------------------------------------------------------------
     SETTLE — name thinning.

     Why: twenty units sit in tight clusters. Left alone their names pile on top of each other and
     the map underneath becomes unreadable. Every name here is still tied to its own pin (that is
     what stops any floating); this step only decides WHICH names are worth showing, so a name is
     either readable or not drawn — never a smudge.

     A name that loses is not deleted: it collapses into the small numbered tag that stays pinned
     beside its dot, and the full callsign is always in the hover detail. The names come back as
     soon as you zoom in far enough for the pins to separate.

     Ranking: a unit committed to a case beats one that is merely available, and the selected case
     always keeps its name.
     ------------------------------------------------------------------ */
  function settle() {
    if (!map) return;
    var rows = pinIndex.slice();
    if (!rows.length) return;
    // reserve every dot first: a name must never be drawn across another pin
    var blocked = [];
    rows.forEach(function (r) {
      var el = r.m.getElement(); if (!el) return;
      var dot = el.querySelector('.pin-dot') || el;
      blocked.push(rect(dot, 0));
    });
    rows.sort(function (x, y) { return y.rank - x.rank; });
    var placed = [], n = 0;
    rows.forEach(function (r) {
      var el = r.m.getElement(); if (!el) return;
      var tag = el.querySelector('.pin-tag');
      if (!tag) { r.m._squeezed = false; return; }
      // if a previous pass squeezed this pin, put the name back before measuring the real thing
      if (r.m._squeezed) { tag.innerHTML = r.m._nameHtml || tag.innerHTML; r.m._squeezed = false; }
      var box = rect(tag, 4);
      var hit = false;
      for (var i = 0; i < blocked.length && !hit; i++) if (overlap(box, blocked[i])) hit = true;
      for (var j = 0; j < placed.length && !hit; j++) if (overlap(box, placed[j])) hit = true;
      if (!hit) { placed.push(box); return; }
      // Try a compact tag first: a short name has far less chance of colliding than a sentence.
      n++;
      r.m._nameHtml = r.m._nameHtml || tag.innerHTML;
      tag.innerHTML = '<span class="pin-num">' + n + '</span>';
      r.m._squeezed = true;
      var box2 = rect(tag, 4);
      var stillHit = false;
      for (var k = 0; k < blocked.length && !stillHit; k++) if (overlap(box2, blocked[k])) stillHit = true;
      for (var l = 0; l < placed.length && !stillHit; l++) if (overlap(box2, placed[l])) stillHit = true;
      if (stillHit) { el.classList.add('pin-mute'); }
      else { el.classList.remove('pin-mute'); placed.push(box2); }
    });
  }
  function rect(node, pad) {
    var r = node.getBoundingClientRect();
    return { l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad };
  }
  function overlap(a2, b2) { return !(a2.r <= b2.l || b2.r <= a2.l || a2.b <= b2.t || b2.b <= a2.t); }

  // Names that only appear once the map is far enough in for the text to fit. Each is its own
  // marker at the same lat/lng as its pin, so showing or hiding one never moves it.
  function applyZoomLabels() {
    var z = map ? map.getZoom() : 0;
    labelZoom.forEach(function (o) {
      var show = z >= (o.minZoom || 15);
      var grp = groups[o.group || 'calls'];
      if (show && !o.mk) { o.mk = lblPin(o.latlng, o.html, o.cls, o.side); grp.addLayer(o.mk); }
      else if (!show && o.mk) { grp.removeLayer(o.mk); o.mk = null; }
    });
  }

  function applyLayers() {
    Object.keys(groups).forEach(function (k) {
      if (k === 'markings') return;
      var on = !!layerOn[k];
      if (on && !map.hasLayer(groups[k])) map.addLayer(groups[k]);
      if (!on && map.hasLayer(groups[k])) map.removeLayer(groups[k]);
    });
    if (drawCtl) drawCtl.setVisible(!!layerOn.markings);
    U.emit('layers', layerOn);
  }
  function setLayer(id, v) { layerOn[id] = v; U.lsSet('layers', layerOn); if (id === 'incidentNumbers' || id === 'incidentTypes') render(); else applyLayers(); }

  function select(id, fly) {
    selectedId = id; U.lsSet('selInc', id);
    var inc = Store.get('incidents', id);
    if (inc && fly) flyTo(inc.lat, inc.lng, 16);
    U.emit('select', id);
  }

  function setNotice(st) {
    var n = U.$('#mapNotice'), el = U.$('#map');
    if (!n) return;
    el.classList.toggle('nobase', st.state !== 'ok' && st.state !== 'loading');
    var card = U.$('#noBaseCard');
    var dismissed = U.lsGet('noBaseDismissed', false);
    if (card) {
      var showCard = st.state === 'nokey' && !dismissed;
      card.hidden = !showCard;
    }
    if (st.state === 'nokey') {
      n.hidden = false; n.className = 'map-notice';
      n.innerHTML = ic('map', 16) + '<span><b>BASEMAP UNAVAILABLE</b> — the flat 2D map needs a key. Pins, drawing and reports still work.</span>' +
        '<button class="btn sm primary" data-view="3d">Use 3D — no key needed</button><button class="btn sm" data-settings>Add key</button>';
    } else if (st.state === 'error') {
      n.hidden = false; n.className = 'map-notice err';
      n.innerHTML = ic('alert', 16) + '<span><b>MAP TILES FAILED</b> — ' + esc(st.msg) + '</span><button class="btn sm" data-settings>Settings</button>';
    } else { n.hidden = true; if (card) card.hidden = true; }
  }

  // A card in the middle of the map, shown only when there is no key at all.
  // It says plainly what is missing and offers the option that needs no key.
  function noBaseCard() {
    var c = U.el('div', 'nobase-card');
    c.id = 'noBaseCard';
    c.hidden = true;
    c.innerHTML = '<div class="nb-ic">' + ic('map', 26) + '</div>' +
      '<h3>Map pictures are switched off</h3>' +
      '<p>The flat <b>2D</b> map needs a free key from MapTiler, Stadia Maps or Thunderforest, restricted to your website. ' +
      'Without it, this map shows no streets or buildings — but every pin, shape, call and report still works.</p>' +
      '<p class="nb-good">' + ic('check', 14) + ' The <b>3D</b> map needs no key and works now.</p>' +
      '<div class="nb-btns"><button class="btn primary" data-view="3d">' + ic('cube', 14) + ' Switch to 3D</button>' +
      '<button class="btn" data-settings>Add a free key</button>' +
      '<button class="btn sm" data-nb-dismiss>Hide this</button></div>';
    U.$('.map-wrap').appendChild(c);
    c.addEventListener('click', function (e) {
      if (e.target.closest('[data-nb-dismiss]')) { U.lsSet('noBaseDismissed', true); c.hidden = true; }
    });
  }

  function init() {
    if (!window.L) {
      U.$('#map').innerHTML = '<div class="empty" style="margin:80px auto;max-width:420px">' + ic('alert', 18) + '<br><b>Map library failed to load.</b><br>The rest of the site still works — use SITUATION (key 2) for case reports.</div>';
      return;
    }
    map = L.map('map', { zoomControl: true, minZoom: 10, maxZoom: 19, preferCanvas: false, worldCopyJump: false, maxBounds: [[1.10, 103.55], [1.52, 104.15]] })
      .setView(U.lsGet('mapView', [1.3360, 103.8300]), U.lsGet('mapZoom', 12));
    map.zoomControl.setPosition('bottomleft');
    U.keepSized(map);
    map.on('moveend', function () { var c = map.getCenter(); U.lsSet('mapView', [c.lat, c.lng]); U.lsSet('mapZoom', map.getZoom()); });
    map.on('zoomend', function () { render(); applyZoomLabels(); });
    ['incidents', 'units', 'calls', 'footagestills', 'roadcams', 'policeplaces', 'hospitals', 'checkpoints', 'transport', 'worship', 'highrisk', 'highrise'].forEach(function (k) { groups[k] = L.layerGroup(); });
    groups.markings = L.layerGroup();
    Basemap.attach(map, setNotice);
    drawCtl = null; // Annotation editing is available only in Situation.
    render();
    map.on('popupopen', function (e) {
      var b = e.popup.getElement().querySelector('[data-open-case]');
      if (b) b.addEventListener('click', function () { App.openCase(b.getAttribute('data-open-case')); });
    });
    U.on('layout', function () { requestAnimationFrame(function(){map.invalidateSize({pan:false});}); });
    U.on('mapresize', function () { setTimeout(function () { map.invalidateSize(); settle(); }, 30); });
    U.on('layers', function () { applyZoomLabels(); settle(); });
    U.on('manhunt:motion',function(){if(!map||!groups.units)return;groups.units.eachLayer(function(marker){if(!marker._unitId)return;var unit=Store.get('units',marker._unitId);if(unit)marker.setLatLng([unit.lat,unit.lng]);});});
    U.on('data', render);
    ['incidents', 'units', 'calls', 'sightings', 'poi_images', 'traffic_cameras'].forEach(function (t) {
      U.on('store:' + t, function (d) { if (!d || !d.quiet) scheduleRender(); });
    });
  }
  var rT = null;
  function scheduleRender() { clearTimeout(rT); rT = setTimeout(render, 60); }

  function flyTo(lat, lng, z) {
    var vector = window.View3D && View3D.map();
    if (vector && document.body.classList.contains('is3d')) vector.flyTo({center:[lng,lat],zoom:z||16,duration:U.lessMotion()?0:600});
    else if (map) map.flyTo([lat,lng],z||16,{duration:U.lessMotion()?0:0.6});
  }

  window.MapView = {
    incidentVisible:incidentVisible,incidentFilter:function(){return incidentFilter;},setIncidentFilter:setIncidentFilter,resetFilters:resetFilters,unitVisible: unitVisible, placeLayer: placeLayer, resourceFilter: function(){return resourceFilter;}, setResourceFilter: setResourceFilter,
    LAYERS: LAYERS, init: init, render: render, setLayer: setLayer, layerOn: function () { return layerOn; },
    select: select, selected: function () { return selectedId; }, map: function () { return map; }, flyTo: flyTo, leafletIcon: Pins.leafletIcon, rootClass: 'pin-leaf',
    drawCtl: function () { return drawCtl; }
  };
})();
