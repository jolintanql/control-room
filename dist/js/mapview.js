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
    { id: 'roadcams', name: 'Incident cameras', def: true },
    { id: 'ltaTrafficCameras', name: 'LTA traffic cameras', def: false },
    { id: 'policeplaces', name: 'Police stations', def: false },
    { id: 'hospitals', name: 'Hospitals', def: false },
    { id: 'checkpoints', name: 'Checkpoints', def: false },
    { id: 'busstops', name: 'Bus stops', def: false },
    { id: 'transport', name: 'Transport hubs', def: false },
    { id: 'worship', name: 'Places of worship', def: true },
    { id: 'highrisk', name: 'High-risk sites', def: false },
    { id: 'highrise', name: 'High-rise', def: false },
    { id: 'buildings3d', name: '3D buildings', def: true }
  ];
  ['firestations','government','schools','preschools','embassies','carehomes','restrictedzones','aerodromes','armycamps'].forEach(function(id){LAYERS.push({id:id,name:id,def:false});});
  ReferenceOverlays.layers.forEach(function (layer) { LAYERS.push({id:layer.id,name:layer.label,def:false}); });
  var layerOn = U.lsGet('layers', {});
  delete layerOn.trail;
  if(layerOn.bodycams==null)layerOn.bodycams=false;
  LAYERS.forEach(function (l) { if (layerOn[l.id] == null) layerOn[l.id] = l.def; });
  if (!U.lsGet('map.cameraCoverage.v1', false)) {
    layerOn.roadcams = true;
    U.lsSet('layers', layerOn);
    U.lsSet('map.cameraCoverage.v1', true);
  }


  var resourceFilter = U.lsGet('map.resourceFilter', {division:'all',kind:'all'});
  if(!resourceFilter.status)resourceFilter.status='all';
  var incidentFilter=Object.assign({severity:'all',type:'all',query:'',ids:[]},U.lsGet('map.incidentFilter',{}));
  delete incidentFilter.status;incidentFilter.severity='all';incidentFilter.type='all';if(!Array.isArray(incidentFilter.ids))incidentFilter.ids=[];incidentFilter.query='';
  function incidentVisible(i){
    var query=String(incidentFilter.query||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    return Store.validLocation(i)&&(!incidentFilter.ids.length||incidentFilter.ids.indexOf(i.id)>=0)&&OperationalFilters.incident(i,'map')&&(incidentFilter.severity==='all'||i.severity===incidentFilter.severity)&&(incidentFilter.type==='all'||i.type===incidentFilter.type)&&(!query||String(i.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'').indexOf(query)>=0);
  }
  function setIncidentFilter(key,value){if(['severity','type','query','ids'].indexOf(key)<0)return;incidentFilter[key]=value;U.lsSet('map.incidentFilter',incidentFilter);render();}
  function resetFilters(){OperationalFilters.reset('map',false);incidentFilter={severity:'all',type:'all',query:'',ids:[]};resourceFilter={division:'all',kind:'all',status:'all'};U.lsSet('map.incidentFilter',incidentFilter);U.lsSet('map.resourceFilter',resourceFilter);render();}
  function unitVisible(u) { return OperationalFilters.unit(u,'map'); }
  function setResourceFilter(key, value) {
    if (key !== 'division' && key !== 'kind' && key !== 'status') return;
    resourceFilter[key] = value; U.lsSet('map.resourceFilter', resourceFilter); render();
  }
  function placeLayer(k) { return OperationalFilters.category(k); }
  var map, groups = {}, drawCtl, selectedId = null, mode3d = false;
  var callPopup = null;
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
        kind: kind, showCallsign:o.showCallsign, femaleCrew:o.femaleCrew, status:o.status, bearing:o.bearing, order:o.order, label: o.label || null, sub: o.sub || null, color: o.color,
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

  function clusterIncidents(rows, project, zoom) {
    var groups=[];
    rows.slice().sort(function(a,b){return String(a.id).localeCompare(String(b.id));}).forEach(function(row){
      var point=project(row);
      var bucket=zoom<17&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&groups.find(function(g){
        return Math.hypot(point.x-g.x,point.y-g.y)<=48;
      });
      if(zoom>=17)bucket=groups.find(function(g){return g.lat===row.lat&&g.lng===row.lng;});
      if(!bucket){groups.push({rows:[row],lat:row.lat,lng:row.lng,x:point.x,y:point.y});return;}
      var n=bucket.rows.length;
      bucket.lat=(bucket.lat*n+row.lat)/(n+1);bucket.lng=(bucket.lng*n+row.lng)/(n+1);
      bucket.rows.push(row);
    });
    return groups;
  }
  function incidentGroups(project, zoom) {
    var rows=Store.all('incidents').filter(incidentVisible);
    return OperationalFilters.hasIncidentHashtags('map')?clusterIncidents(rows,project,zoom):
      rows.map(function(row){return {rows:[row],lat:row.lat,lng:row.lng};});
  }
  function clusterButton(group, activate) {
    var label=group.rows.length+' matching incidents';
    var button=U.el('button','incident-cluster',String(group.rows.length));
    button.type='button';button.title=label;button.setAttribute('aria-label',label+'. Show incidents');
    button.addEventListener('click',function(e){e.stopPropagation();activate();});
    return button;
  }
  function canExpandCluster(group, zoom) {
    return zoom<17&&group.rows.some(function(row){return row.lat!==group.rows[0].lat||row.lng!==group.rows[0].lng;});
  }
  function clusterList(group, close) {
    var list=U.el('div','incident-cluster-list','<b>'+group.rows.length+' matching incidents</b>');
    group.rows.forEach(function(row){
      var b=U.el('button','btn sm','<strong>'+esc(Store.incidentLabel(row))+'</strong><span>'+esc(row.title||row.type||'Incident')+'</span>');
      b.type='button';b.onclick=function(){close();select(row.id,true);};list.appendChild(b);
    });
    return list;
  }
  function addLeafletCluster(group) {
    var position=[group.lat,group.lng];
    var button=clusterButton(group,function(){
      if(canExpandCluster(group,map.getZoom())){map.setView(position,Math.min(17,map.getZoom()+2),{animate:!U.lessMotion()});return;}
      L.popup({maxWidth:310}).setLatLng(position).setContent(clusterList(group,function(){map.closePopup();})).openOn(map);
    });
    var marker=L.marker(position,{keyboard:false,zIndexOffset:1300,icon:L.divIcon({className:'incident-cluster-anchor',html:button,iconSize:[40,40],iconAnchor:[20,20]})});
    groups.incidents.addLayer(marker);
  }
  function fitHashtagMatches() {
    var rows=Store.all('incidents').filter(incidentVisible);
    if(!rows.length){UI.toast('No mapped incidents match the selected filters.');return;}
    var points=rows.map(function(i){return [i.lng,i.lat];});
    var vector=window.View3D&&View3D.map();
    if(vector&&document.body.classList.contains('is3d')){
      var bounds=new maplibregl.LngLatBounds(points[0],points[0]);points.forEach(function(p){bounds.extend(p);});
      vector.fitBounds(bounds,{padding:40,maxZoom:15,pitch:vector.getPitch(),bearing:vector.getBearing(),duration:U.lessMotion()?0:500});
    }else if(map)map.fitBounds(points.map(function(p){return [p[1],p[0]];}),{padding:[40,40],maxZoom:15,animate:!U.lessMotion()});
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
      incident: z >= 13, unit: true, camera: z >= 14.5,
      ref: z >= 13.5
    };

    // Incidents. Only Critical / High open cases (the "serious" rule used everywhere else) come
    // in with their reference. The rest are dots until you zoom in — ten long names at island
    // scale is what buried the map.
    incidentGroups(function(row){return map.project([row.lat,row.lng],z);},z).forEach(function (group) {
      if(group.rows.length>1){addLeafletCluster(group);return;}
      var inc=group.rows[0];
      var ser = Rules.isSerious(inc);
      var show = ser || MapView.selected() === inc.id || named.incident;
      var m = pin('incident', ic('alert', 15), inc.lat, inc.lng, {
        label: layerOn.incidentNumbers ? Store.incidentLabel(inc) : null, sub: layerOn.incidentTypes ? inc.type : null, sev: inc.severity, serious: ser,
        side: 'top', zIndex: ser ? 900 : 500, rise: true });
      m.bindTooltip('<b>' + esc(inc.title) + '</b><br>' + UI.sevBadge(inc.severity) + ' ' + esc(inc.status) + ' · ' + esc(inc.place), { className: 'tip', direction: 'top', offset: [0, -14] });
      var clickTimer;
      m.on('click', function (event) {
        clearTimeout(clickTimer);
        if (!event.originalEvent?.detail) { showIncidentDetails(inc.id); return; }
        clickTimer = setTimeout(function () { showIncidentDetails(inc.id); }, 500);
      });
      m.on('dblclick', function (event) {
        clearTimeout(clickTimer);
        L.DomEvent.stop(event.originalEvent);
        App.openCase(inc.id);
      });
      m.on('remove', function () { clearTimeout(clickTimer); });
      groups.incidents.addLayer(m);
      track(m, show ? 3 : 0, inc.lng);
    });

    // Units. The callsign IS the point of these pins, so each is created with its name; the
    // settle() pass below hides only the names that would collide.
    Store.all('units').filter(unitVisible).forEach(function (u) {
      var femaleCrew=Pins.vehicleHasFemaleCrew(u);
      var m = pin('unit', ic(UI.UNIT_ICON[u.kind], 13), u.lat, u.lng, {
        label: u.callsign, showCallsign:true, femaleCrew:femaleCrew, color: unitColor(u.kind), key: u.kind, zIndex: 700, rise:true });
      m.bindTooltip('<b>' + esc(u.callsign) + '</b> · ' + esc(UI.UNIT_KIND[u.kind]) + '<br>' + esc(u.status) + (u.incident_id ? ' · ' + esc(u.incident_id) : ''), { className: 'tip', direction: 'bottom', offset: [0, 16] });
      m.on('add',function(){m.getElement().setAttribute('aria-label','Resource '+u.callsign+(femaleCrew?', female crew member onboard':''));});
      m.bindPopup(function(){
        return Pins.unitDetails(Store.get('units',u.id)||u);
      },{className:'unit-map-popup',maxWidth:260,minWidth:160,offset:[0,-18]});
      m._unitId=u.id;groups.units.addLayer(m);
      // a unit on a case outranks one that is merely available when names compete
      track(m, u.incident_id ? 2 : 1, u.lng);
    });

    renderCalls();

    // POI image annotations belong to Situation Picture only.

    Store.all('bodycams').forEach(function(b){
      if(!Store.validLocation(b)||!OperationalFilters.camera(b,'map',true))return;
      var title=b.id+' · '+Pins.feedStatus(b.status);
      L.marker([b.lat,b.lng],{icon:Pins.leafletIcon({kind:'bodycam',status:b.status}),title:title,alt:title})
        .on('click',function(){Cams.openBody(b.incident_id,b.id);}).addTo(groups.bodycams);
    });
    // road cameras
    Store.all('traffic_cameras').forEach(function (c) {
      if(!Store.validLocation(c)||!OperationalFilters.camera(c,'map',false))return;
      var m = pin('camera', ic('cctv', 11), c.lat, c.lng, {
        status:c.status, bearing: CameraCoverage.config(c).heading, label: named.camera ? c.id : null, sub: named.camera ? c.name : null,
        off: c.status === 'Offline', side: sideFor(c.lng), zIndex: 930 });
      m.bindTooltip('<b>' + esc(c.id) + '</b> · ' + esc(c.name) + '<br>' + esc(c.status) + (c.watch ? ' · VOI WATCH' : '') + '<br>' + esc(CameraCoverage.details(c)), { className: 'tip' });
      m.on('add', function () {
        var marker = m.getElement();
        marker.setAttribute('aria-label', c.name?.startsWith(c.id) ? c.name : c.id + ' · ' + c.name);
        marker.title=marker.getAttribute('aria-label')+' · Feed '+Pins.feedStatus(c.status);marker.setAttribute('aria-label',marker.title);
        marker.addEventListener('keydown', function (event) {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          m.fire('click');
        });
      });
      m.on('click', function () { CameraCoverage.select(map,c,function(){Cams.openRoad((c.incident_ids||[])[0],c.id);},m.getElement()); });
      groups.roadcams.addLayer(m);
      track(m, named.camera ? 1 : 0, c.lng);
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

    Store.all('annotations').filter(function(a){return Draw.accepts(a);}).forEach(function(a){Draw.renderAnno(a,groups.markings,null,true);});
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
      var callsign = el.querySelector('.pin-unit') !== null;
      // if a previous pass squeezed this pin, put the name back before measuring the real thing
      if (r.m._squeezed) { tag.innerHTML = r.m._nameHtml || tag.innerHTML; r.m._squeezed = false; }
      var box = rect(tag, 4);
      var hit = false;
      for (var i = 0; i < blocked.length && !hit; i++) if (overlap(box, blocked[i])) hit = true;
      for (var j = 0; j < placed.length && !hit; j++) if (overlap(box, placed[j])) hit = true;
      if (callsign) el.classList.toggle('pin-mute',hit);
      if (!hit) { placed.push(box); return; }
      if (callsign) return;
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
      var on = !!layerOn[k];
      if (on && !map.hasLayer(groups[k])) map.addLayer(groups[k]);
      if (!on && map.hasLayer(groups[k])) map.removeLayer(groups[k]);
    });
    var cameras = layerOn.roadcams ? Store.all('traffic_cameras').filter(function(c){
      return Store.validLocation(c)&&OperationalFilters.camera(c,'map',false);
    }) : [];
    CameraCoverage.render(map, cameras, true);
    LTATrafficCameras.renderLeaflet(map, layerOn.ltaTrafficCameras&&OperationalFilters.allowSnapshot('map'));
    ReferenceOverlays.renderLeaflet(map, layerOn);
    ReferencePlaces.renderLeaflet(map, layerOn);
    if (drawCtl) drawCtl.setVisible(!!layerOn.markings);
    U.emit('layers', layerOn);
  }
  function setLayer(id, v) { layerOn[id] = v; U.lsSet('layers', layerOn); if (id === 'incidentNumbers' || id === 'incidentTypes') render(); else applyLayers(); }

  function calls() {
    var incident = Store.get('incidents', selectedId);
    return incident ? Pins.orderedCalls(incident.id) : Store.all('calls');
  }

  function renderCalls() {
    if (!groups.calls) return;
    groups.calls.clearLayers();
    calls().filter(Store.validLocation).forEach(function (call) {
      L.marker([call.lat, call.lng], {
        icon: Pins.leafletIcon({kind:'call'}),
        title: call.id + ' · ' + U.hhmm(call.time_ms),
        alt: call.id,
        zIndexOffset: 400
      }).on('click', function () { openCall(call, false); }).addTo(groups.calls);
    });
  }

  function openCall(call, fly) {
    if (Store.get('incidents', call.incident_id) && call.incident_id !== selectedId) select(call.incident_id);
    if (!Store.validLocation(call)) {
      UI.dialog({title:'Call details',body:Pins.callDetails(call)});
      return;
    }
    if (fly) flyTo(call.lat, call.lng, 16);
    if (callPopup) callPopup.remove();
    var vector = window.View3D && View3D.map();
    if (vector && document.body.classList.contains('is3d')) callPopup = Pins.showCall(vector, call);
    else if (map) callPopup = L.popup({maxWidth:300, offset:[0,-12], className:'call-order-popup'})
      .setLatLng([call.lat,call.lng]).setContent(Pins.callDetails(call)).openOn(map);
  }

  function showIncidentDetails(id) {
    select(id);
    UI.showPanel('right');
    U.$('#rightBody .map-incident-compact')?.scrollIntoView({block:'nearest'});
  }

  function select(id, fly) {
    var changed = selectedId !== id;
    selectedId = id;
    if (changed) {
      if (callPopup) { callPopup.remove(); callPopup = null; }
      renderCalls();
      if (window.View3D) View3D.redraw();
    }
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
    const wrap = map.getContainer().parentNode;
    LocationScan.forMap(wrap).attach(map, true);
    MapMeasure.forMap(wrap).attach(map, true);
    map.zoomControl.setPosition('bottomleft');
    U.keepSized(map);
    map.on('moveend', function () { var c = map.getCenter(); U.lsSet('mapView', [c.lat, c.lng]); U.lsSet('mapZoom', map.getZoom()); });
    map.on('zoomend', function () { Pins.setLabelScale(map.getContainer(), map.getZoom()); render(); applyZoomLabels(); });
    Pins.setLabelScale(map.getContainer(), map.getZoom());
    ['incidents', 'units', 'calls', 'footagestills', 'roadcams', 'bodycams', 'policeplaces', 'hospitals', 'checkpoints', 'transport', 'worship', 'highrisk', 'highrise'].forEach(function (k) { groups[k] = L.layerGroup(); });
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
    ['incidents', 'units', 'calls', 'sightings', 'poi_images', 'traffic_cameras', 'annotations'].forEach(function (t) {
      U.on('store:' + t, function (d) { if (!d || !d.quiet) scheduleRender(); });
    });
  }
  var rT = null;
  function scheduleRender() { clearTimeout(rT); rT = setTimeout(render, 60); }

  function flyTo(lat, lng, z) {
    if(!Store.validLocation({lat:lat,lng:lng}))return;
    var vector = window.View3D && View3D.map();
    if (vector && document.body.classList.contains('is3d')) vector.flyTo({center:[lng,lat],zoom:z||16,duration:U.lessMotion()?0:600});
    else if (map) map.flyTo([lat,lng],z||16,{duration:U.lessMotion()?0:0.6});
  }

  window.MapView = {
    incidentGroups:incidentGroups,clusterButton:clusterButton,canExpandCluster:canExpandCluster,clusterList:clusterList,fitHashtagMatches:fitHashtagMatches,
    incidentVisible:incidentVisible,incidentFilter:function(){return incidentFilter;},setIncidentFilter:setIncidentFilter,resetFilters:resetFilters,unitVisible: unitVisible, placeLayer: placeLayer, resourceFilter: function(){return resourceFilter;}, setResourceFilter: setResourceFilter,
    LAYERS: LAYERS, init: init, render: render, setLayer: setLayer, layerOn: function () { return layerOn; },
    calls: calls, openCall: openCall, select: select, showIncidentDetails: showIncidentDetails, selected: function () { return selectedId; }, map: function () { return map; }, flyTo: flyTo, leafletIcon: Pins.leafletIcon, rootClass: 'pin-leaf',
    drawCtl: function () { return drawCtl; }
  };
})();
