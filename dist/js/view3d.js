/* view3d.js — 3D VECTOR view (press F, or click 3D VECTOR; back with 2D).
   Uses MapLibre GL with tiles.openfreemap.org (free, vector-only — which is why the 2D Leaflet map cannot use it).
   If MapLibre or the tiles fail, a notice is shown and the 2D map keeps working. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;
  var perspective = U.lsGet('mode3d', true);
  var gl = null, on = false, markers = [], glDraw = null, declutterPins = null, failed = false, pending = false;

  function supported() { return !!window.maplibregl; }

  function usePerspective() { return perspective && !Basemap.isArcGIS(); }
  function styleUrl(vectorOnly) { if (Basemap.isArcGIS()) {
      var style=Basemap.arcGISStyle(UI.theme());
      if(vectorOnly)style.sources.buildings={type:'vector',url:'https://tiles.openfreemap.org/planet'};
      return style;
    }
    return new URL(UI.theme() === 'dark' ? 'assets/map-styles/dark.json' : 'assets/map-styles/positron.json', document.baseURI).href; }

  function mapOptions(container, center, zoom, vectorOnly) {
    var flat=!vectorOnly&&Basemap.isArcGIS();
    return {container:container, style:styleUrl(vectorOnly), center:center, zoom:zoom,
      pitch:flat?0:45, bearing:flat?0:-18, maxPitch:flat?0:75, antialias:false, attributionControl:true};
  }
  function addBuildingLayer(map, layer) {
    map.addLayer(layer);
    // Keep road geometry below roofs and retain the style's label priority.
    map.getStyle().layers.filter(item => item.type === 'symbol').forEach(item => map.moveLayer(item.id));
  }
  function ensureBuildings(target) {
    if (!target || !target.isStyleLoaded()) return;
    var src = Object.keys(target.getStyle().sources || {}).filter(function (k) { return target.getStyle().sources[k].type === 'vector'; })[0];
    if (src && !target.getLayer('sg-3d-buildings')) {
      try {
        addBuildingLayer(target, {
          id: 'sg-3d-buildings', type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 12.5,
          paint: {
            'fill-extrusion-color': UI.theme() === 'dark' ? ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 12], 12], 0, '#37495D', 60, '#506780', 200, '#70869C'] : ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 12], 12], 0, '#D2DAE3', 200, '#879CB5'],
            'fill-extrusion-height': ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 12], 12],
            'fill-extrusion-base': ['to-number', ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0], 0],
            'fill-extrusion-opacity': 1
          }
        });
      } catch (e) { console.warn('3D buildings layer failed', e); }
    }
  }

  function addLayers() {
    if (!gl || !gl.isStyleLoaded()) return;
    ensureBuildings(gl);
    if (!gl.getSource('sg-highrise')) {
      gl.addSource('sg-highrise', { type: 'geojson', data: {
        type: 'FeatureCollection', features: REF.highRise.map(function (h) {
          var d = 0.00022, k = Math.cos(h.lat * Math.PI / 180);
          return { type: 'Feature', properties: { h: h.h, name: h.name }, geometry: { type: 'Polygon', coordinates: [[[h.lng - d / k, h.lat - d], [h.lng + d / k, h.lat - d], [h.lng + d / k, h.lat + d], [h.lng - d / k, h.lat + d], [h.lng - d / k, h.lat - d]]] } };
        }) } });
      addBuildingLayer(gl, { id: 'sg-highrise', type: 'fill-extrusion', source: 'sg-highrise', paint: { 'fill-extrusion-color': '#22D3EE', 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.55 } });
    }
    if (!gl.getSource('sg-anno')) {
      gl.addSource('sg-anno', { type: 'geojson', data: annoData() });
      gl.addLayer({ id: 'sg-anno-fill', type: 'fill', source: 'sg-anno', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity':['case',['==',['get','arrow_head'],true],1,0.15] } });
      gl.addLayer({ id: 'sg-anno-line', type: 'line', source: 'sg-anno', filter: ['all',['!=',['get','arrow_head'],true],['!=',['geometry-type'],'LineString'],['all',['!=', ['geometry-type'], 'Point'],['!=',['get','tool'],'route']]], paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
      gl.addLayer({id:'sg-anno-route',type:'line',source:'sg-anno',filter:['all',['!=',['geometry-type'],'LineString'],['==',['get','tool'],'route']],layout:{'line-cap':'round'},paint:{'line-color':['get','color'],'line-width':4,'line-dasharray':[0.1,2]}});
      Draw.styledLines(gl,'sg-anno','sg-anno-style');
      gl.addLayer({ id: 'sg-anno-pt', type: 'circle', source: 'sg-anno', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'color'], 'circle-radius': 7, 'circle-stroke-color': '#000', 'circle-stroke-width': 2 } });
    }
    applyVis();
  }
  function annoData() {
    var fc = Draw.renderGeoJSON(Store.all('annotations').filter(function (a) { return Draw.accepts(a) && Draw.validGeometry(a.geom); }));
    fc.features = fc.features.filter(function (f) { return f.geometry.type !== 'Point'; });
    fc.features.forEach(function (f) { f.properties.color = f.properties.color || '#FF4D5E'; });
    return fc;
  }
  function refreshAnno() { if (gl && gl.getSource && gl.isStyleLoaded() && gl.getSource('sg-anno')) gl.getSource('sg-anno').setData(annoData()); }
  U.on('store:annotations', refreshAnno);
  function applyVis() {
    if (!gl) return;
    var lo = MapView.layerOn();
    var ready = gl.isStyleLoaded();
    ReferenceOverlays.renderGL(gl, usePerspective() || gl.getPitch() > 0 ? {} : lo);
    if (!ready) return;
    ReferencePlaces.renderGL(gl, lo);
    if (gl.getLayer('sg-3d-buildings')) gl.setLayoutProperty('sg-3d-buildings', 'visibility', (usePerspective() && lo.buildings3d) ? 'visible' : 'none');
    if (gl.getLayer('sg-highrise')) gl.setLayoutProperty('sg-highrise', 'visibility', lo.highrise ? 'visible' : 'none');
    ['sg-anno-style-solid','sg-anno-style-dotted','sg-anno-fill', 'sg-anno-line', 'sg-anno-pt','sg-anno-route'].forEach(function (id) { if (gl.getLayer(id)) gl.setLayoutProperty(id, 'visibility', lo.markings ? 'visible' : 'none'); });
    drawMarkers();
  }
  // ---------- pins ----------
  // Every pin comes from Pins (js/pins.js): one element per pin, with the callsign
  // label INSIDE that element. That is what stops a label from floating away from
  // its pin as you zoom — see the note at the top of pins.js.
  // Labels are kept readable at wide zoom by only naming the quieter layers when
  // there is enough room for the text (labelsAt).
  function add(o) {
    var m = Pins.make(gl, o);
    if (m) markers.push(m);
    return m;
  }

  function addIncidentCluster(group) {
    var position=[group.lng,group.lat];
    var button=MapView.clusterButton(group,function(){
      if(MapView.canExpandCluster(group,gl.getZoom())){
        gl.easeTo({center:position,zoom:Math.min(17,gl.getZoom()+2),duration:U.lessMotion()?0:500});return;
      }
      var popup=new maplibregl.Popup({maxWidth:'310px',offset:20});
      popup.setLngLat(position).setDOMContent(MapView.clusterList(group,function(){popup.remove();})).addTo(gl);
      UI.mapPopup(popup,gl);
    });
    var anchor=U.el('div','incident-cluster-anchor');anchor.appendChild(button);
    var marker=new maplibregl.Marker({element:anchor}).setLngLat(position).addTo(gl);
    markers.push(marker);
  }
  function drawMarkers() {
    markers = Pins.clear(markers);
    if (!gl) return;
    var lo = MapView.layerOn();
    LTATrafficCameras.renderGL(gl, lo.ltaTrafficCameras&&OperationalFilters.allowSnapshot('map'));
    var z = gl.getZoom();
    var labelsAt = function (min) { return z >= min; };
    var c = gl.getCenter();
    // Names are hung away from the middle of the view so they do not bury the case pins.
    var sideOf = function (lng) { return lng < c.lng ? 'left' : 'right'; };

    // incidents — the serious ones are always named; the rest are dots until you zoom in.
    // Naming all ten at once is what buried the map, and the title alone is long enough.
    if (lo.incidents) MapView.incidentGroups(function(row){return gl.project([row.lng,row.lat]);},z).forEach(function (group) {
      if(group.rows.length>1){addIncidentCluster(group);return;}
      var i=group.rows[0];
      var ser = Rules.isSerious(i);
      var sel = MapView.selected() === i.id;
      add({ kind: 'incident',
        label: lo.incidentNumbers ? Store.incidentLabel(i) : null,
        sub: lo.incidentTypes ? i.type : null,
        title: i.title + ' · ' + i.place,
        lat: i.lat, lng: i.lng, sev: i.severity, serious: ser, side: 'top',
        click: function () { MapView.showIncidentDetails(i.id); },
        dblclick: function () { App.openCase(i.id); },
        doubleClickHint: 'Double-click to open SitPic' });
    });

    // units — always named, with the callsign in full. This is the layer the room works from.
    if (lo.units) Store.all('units').filter(MapView.unitVisible).forEach(function (u) {
      function openDetails(){
        var unit=Store.get('units',u.id)||u;
        if(unit.incident_id)MapView.select(unit.incident_id);
        Pins.showUnit(gl,unit,marker?.getOffset());
      }
      var femaleCrew=Pins.vehicleHasFemaleCrew(u);
      var marker=add({ kind: 'unit', id:u.id, key: u.kind, label: u.callsign, showCallsign:true, femaleCrew:femaleCrew,
        lat: u.lat, lng: u.lng, color: unitColor(u.kind),
        title: u.callsign + ' · ' + (UI.UNIT_KIND[u.kind] || u.kind) + ' · ' + u.status + ' · ' + (u.division || ''),
        click:openDetails });
      if(marker){
        var element=marker.getElement();
        element.tabIndex=0;
        element.setAttribute('role','button');
        element.setAttribute('aria-label','Resource '+u.callsign+(femaleCrew?', female crew member onboard':''));
        element.addEventListener('keydown',function(event){
          if(event.key==='Enter'||event.key===' '){event.preventDefault();openDetails();}
        });
      }
    });

    if (lo.calls) MapView.calls().filter(Store.validLocation).forEach(function (call) {
      add({kind:'call', lat:call.lat, lng:call.lng, title:call.id+' · '+U.hhmm(call.time_ms),
        click:function(){MapView.openCall(call, false);}});
    });

    if(lo.bodycams)Store.all('bodycams').forEach(function(b){
      if(Store.validLocation(b)&&OperationalFilters.camera(b,'map',true))add({kind:'bodycam',lat:b.lat,lng:b.lng,status:b.status,title:b.id,click:function(){Cams.openBody(b.incident_id,b.id);}});
    });
    var cameras = lo.roadcams ? Store.all('traffic_cameras').filter(function(c){return Store.validLocation(c)&&OperationalFilters.camera(c,'map',false);}) : [];
    CameraCoverage.render(gl, cameras);
    cameras.forEach(function (c2) {
      var marker = add({ kind: 'camera', status:c2.status, bearing: CameraCoverage.config(c2).heading, label: labelsAt(14.5) ? c2.id : null, sub: labelsAt(14.5) ? c2.name : null,
        lat: c2.lat, lng: c2.lng, title: c2.id + ' · ' + c2.name + ' · ' + CameraCoverage.details(c2), off: c2.status === 'Offline', side: sideOf(c2.lng), click:function(){CameraCoverage.select(gl,c2,function(){Cams.openRoad((c2.incident_ids||[])[0],c2.id);},marker?.getElement());} });
    });
    if (lo.highrise && labelsAt(13.5)) REF.highRise.forEach(function (h) {
      add({ kind: 'placard', label: h.h + ' m', icon: 'building', sub: h.name, lat: h.lat, lng: h.lng, side: sideOf(h.lng) });
    });

    // annotations — the shared shape list, using each tool's own icon and colour
    if (lo.markings) Store.all('annotations').forEach(function (an) {
      if(Draw.accepts(an)&&an.polygon_caption&&an.geom?.type==='Polygon'&&Draw.validGeometry(an.geom)){markers.push(Draw.polygonMarker(gl,an));return;}
      if (!Draw.accepts(an) || !Draw.validGeometry(an.geom) || an.tool === 'cordon' || an.geom.type !== 'Point') return;
      add({ kind: 'anno', tool: an.tool, id:an.id, size:an.size, width:an.width, height:an.height, dblclick:null, label: an.label || an.tool, color: an.color,
        protected: !!an.protected, lat: an.geom.coordinates[1], lng: an.geom.coordinates[0],
        side: sideOf(an.geom.coordinates[0]), click: function () { if (glDraw) glDraw.erase(an); } });
    });
    if (declutterPins) declutterPins();
  }

  // The unit colours are the same tokens the left-hand panel and the flat map use.
  function unitColor(kind) {
    return ({ frc: '#FF4D5E', patrol: '#60A5FA', k9: '#60A5FA', bike: '#34D399', foot: '#A1A1AA' })[kind] || (['amb','ambulance','pl','rt','fb','lfav','hmv'].indexOf(kind)>=0?'#FF9A3D':'#60A5FA');
  }

  // Keep the 3D canvas matched to its container. Returns true once it has a real size.
  function sizeToContainer() {
    if (!gl) return false;
    var el = U.$('#map3d');
    if (!el) return false;
    var w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
    if (w > 8 && h > 8) { gl.resize(); return true; }
    return false;
  }

  // Frame every open case at once. A pitched 3D view magnifies distances, so without this
  // most pins would sit off screen and the map would look empty.
  function fitToCases() {
    if (!gl) return;
    var pts = Store.where('incidents', function (i) { return Store.validLocation(i)&&i.status !== 'Closed'; }).map(function (i) { return [i.lng, i.lat]; });
    if (pts.length < 2) return;
    var b = new maplibregl.LngLatBounds(pts[0], pts[0]);
    pts.forEach(function (p) { b.extend(p); });
    var el = U.$('#map3d');
    var w = el ? el.clientWidth : 800, hgt = el ? el.clientHeight : 600;
    // The side panels sit outside the map column, so only a modest margin is needed —
    // just enough to clear the layer/legend overlays.
    var padX = Math.min(56, Math.round(w * 0.1));
    gl.fitBounds(b, { padding: { top: Math.round(hgt * 0.12), bottom: Math.round(hgt * 0.16), left: padX, right: padX }, pitch: perspective ? 45 : 0, bearing: perspective ? -18 : 0, maxZoom: 13.5, duration: 0 });
  }

  // Match the original monochrome dark map while keeping raised buildings legible.
  function boostContrast(target) {
    var mapTarget = target || gl;
    if (!mapTarget || !mapTarget.getStyle()) return;
    var dark = UI.theme() === 'dark';
    var set = function (id, prop, val) { try { if (mapTarget.getLayer(id)) mapTarget.setPaintProperty(id, prop, val); } catch (e) {} };
    var paint = function (id, props) { Object.keys(props).forEach(function (p) { set(id, p, props[p]); }); };

    if (dark) {
      // LAND is the background, so it must be the visible one. The default dark style paints
      // land and water almost identically, which makes the map read as an empty field — this
      // lifts the land and pushes the water down so the coastline is unmistakable.
      set('background', 'background-color', '#263647');
      paint('water', { 'fill-color': '#102334' });
      paint('waterway', { 'line-color': '#102334' });
      paint('landuse_residential', { 'fill-color': 'rgba(47,63,80,0.55)' });
      paint('landcover_wood', { 'fill-color': 'rgba(31,47,37,0.6)' });
      paint('landcover_grass', { 'fill-color': 'rgba(33,45,36,0.5)' });
      paint('landuse_park', { 'fill-color': 'rgba(31,47,37,0.5)' });
      paint('landuse_sand', { 'fill-color': '#3A3C36' });
      paint('building', { 'fill-color': '#242930', 'fill-outline-color': '#464D57' });
      // roads: the single most useful cue that a map is underneath the pins
      ['highway_motorway', 'highway_trunk', 'highway_primary'].forEach(function (id) {
        paint(id + '_casing', { 'line-color': '#14171B' });
        paint(id + '_inner', { 'line-color': '#555E69' });
        paint(id, { 'line-color': '#555E69' });
      });
      ['highway_major', 'highway_major_subtle', 'highway_minor'].forEach(function (id) {
        paint(id + '_casing', { 'line-color': '#1A1E23' });
        paint(id + '_inner', { 'line-color': '#383F49' });
        paint(id, { 'line-color': '#383F49' });
      });
      paint('highway_path', { 'line-color': '#39404A' });
      paint('aeroway-runway', { 'line-color': '#414954' });
      paint('aeroway-taxiway', { 'line-color': '#353C45' });
      paint('boundary_country_z0-4', { 'line-color': '#5A6470' });
      paint('boundary_country_z5-', { 'line-color': '#5A6470' });
      ['place_city', 'place_town', 'place_suburb', 'place_village', 'place_city_large', 'place_state', 'place_country_minor', 'place_country_major'].forEach(function (id) {
        paint(id, { 'text-color': '#A9B2BE', 'text-halo-color': '#14171B', 'text-halo-width': 1.4 });
      });
      ['water_name', 'water_name_point', 'water_name_line'].forEach(function (id) {
        paint(id, { 'text-color': '#5B7C93', 'text-halo-color': '#102334', 'text-halo-width': 1.1 });
      });
      ['road_major_label', 'highway_name_motorway', 'highway_name_other'].forEach(function (id) {
        paint(id, { 'text-color': '#8A93A0', 'text-halo-color': '#14171B', 'text-halo-width': 1.1 });
      });
    } else {
      set('background', 'background-color', '#EEF0ED');
      paint('water', { 'fill-color': '#9BC6DF' });
      paint('waterway', { 'line-color': '#659CBA' });
      paint('landuse_residential', { 'fill-color': '#E4E8E6' });
      paint('building', { 'fill-color': '#CCD4DB', 'fill-outline-color': '#96A2AF' });
      ['highway_motorway', 'highway_trunk', 'highway_primary',
       'highway_major', 'highway_major_subtle', 'highway_minor'].forEach(function (id, i) {
        paint(id + '_casing', { 'line-color': i < 3 ? '#8493A5' : '#A3AEB9' });
        paint(id + '_inner', { 'line-color': '#FFFFFF' });
        paint(id, { 'line-color': '#FFFFFF' });
      });
      paint('highway_path', { 'line-color': '#7D8D86' });
      var labels = { 'text-color': '#2C4053', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.2 };
      ['place_city', 'place_town', 'place_suburb', 'place_village', 'place_city_large',
       'road_major_label', 'highway_name_motorway', 'highway_name_other',
       'water_name', 'water_name_point', 'water_name_line'].forEach(function (id) { paint(id, labels); });
    }
    // the extruded buildings: keep them clearly above the land
    paint('sg-3d-buildings', {
      'fill-extrusion-color': ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], 12], 12], 0, dark ? '#37495D' : '#D2DAE3', 60, dark ? '#506780' : '#A4B2C2', 200, dark ? '#70869C' : '#71869F'],
      'fill-extrusion-opacity': 1
    });
    paint('sg-highrise', { 'fill-extrusion-color': '#22D3EE', 'fill-extrusion-opacity': 0.5 });
  }

  function notice(html) {
    var n = U.$('#mapNotice3d');
    if (!html) { n.hidden = true; return; }
    n.hidden = false; n.innerHTML = html;
  }

  function fallbackNotice() {
    notice('<span>3D is unavailable in this browser. Showing the map and markings in 2D.</span><button type="button" class="btn sm" data-view="3d">Retry 3D</button>');
  }
  function enter() {
    if (!supported()) { failed = true; fallbackNotice(); return; }
    // Never build the 3D map while the MAP screen is hidden: a 0 x 0 container gives a
    // blank canvas. If we are on another screen, just remember the choice and wait.
    if (App.screen() !== 'map') { on = true; U.lsSet('mode3d', perspective); updButtons(); pending = true; return; }
    pending = false;
    if (MapView.drawCtl()) MapView.drawCtl().cancel(false);
    on = true; U.lsSet('mode3d', perspective);
    var isNew = !gl;
    var box = U.$('#map3d'); box.hidden = false;
    var inc = Store.get('incidents', MapView.selected()) || Store.all('incidents')[0];
    var c = Store.validLocation(inc) ? {lat:inc.lat, lng:inc.lng} : {lat:1.30, lng:103.85}, z = 16;
    var savedCam = U.lsGet('cam3d', null);
    if (savedCam) { c = {lat:savedCam.lat, lng:savedCam.lng}; z = savedCam.zoom; }
    var n2 = U.$('#mapNotice'); if (n2) n2.style.display = 'none';
    var c2 = U.$('#noBaseCard'); if (c2) c2.style.display = 'none';
    document.body.classList.add('is3d');
    var isNew = !gl;
    if (isNew) {
      try {
        gl = new maplibregl.Map(mapOptions('map3d', [c.lng, c.lat], z));
        LocationScan.forMap(box.parentNode).attach(gl, false);
        MapMeasure.forMap(box.parentNode).attach(gl, false);
        glDraw = null; // Main Map is read-only for annotations.
        declutterPins = Pins.watch(gl, function () { return markers; }, {spread:true});
        gl.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left');
        gl.on('load', function () { sizeToContainer(); addLayers(); boostContrast(); });
        gl.on('style.load', function () { sizeToContainer(); boostContrast(); });
        gl.on('styledata', function () { setTimeout(addLayers, 50); });
        gl.on('idle', onIdle);
        gl.on('pitchend', applyVis);
        gl.on('moveend',function(){if(on&&OperationalFilters.hasIncidentHashtags('map'))drawMarkers();});
        gl.on('error', function (e) {
          if (Basemap.isArcGIS()) {
            if (e.sourceId === 'arcgis') Basemap.fallbackArcGIS();
            return;
          }
          // Keep the same style as Situation; a tile error must not change the palette.
          if (e && e.error && /tile|style|fetch|Failed/i.test(String(e.error.message || ''))) notice(ic('alert', 15) + '<span><b>3D TILES FAILED</b> — tiles.openfreemap.org did not respond. Check your connection and refresh to retry.</span>');
        });
      } catch (err) { failed = true; exit(); console.warn('3D map could not start',err); fallbackNotice(); return; }
    } else { gl.jumpTo({ center: [c.lng, c.lat], zoom: z }); gl.resize(); boostContrast(); }
    failed = false;
    notice('');
    // belt and braces: the style can finish loading after we get here, so re-apply the
    // contrast pass a few times until the layers exist.
    [120, 500, 1400, 3000].forEach(function (ms) { setTimeout(boostContrast, ms); });
    // try immediately, and keep trying until the container reports a real size
    var tries = 0;
    (function sizeLoop() {
      tries++;
      sizeToContainer();
      if (tries < 20 && U.$('#map3d').clientHeight < 40) setTimeout(sizeLoop, 120);
    })();
    // Start at street/building scale, matching the Situation view.
    gl.jumpTo({pitch:usePerspective() ? 45 : 0, bearing:usePerspective() ? -18 : 0});
    drawMarkers();
    updButtons();
  }
  function exit() {
    if (glDraw) glDraw.cancel(false);
    on = false; if(!failed)U.lsSet('mode3d', false);
    U.$('#map3d').hidden = true; notice('');
    var n2 = U.$('#mapNotice'); if (n2) n2.style.display = '';
    var c2 = U.$('#noBaseCard'); if (c2) c2.style.display = '';
    U.emit('basemap');
    document.body.classList.remove('is3d');
    if (gl) {
      var c = gl.getCenter();
      // remember where the 3D camera was, and hand the position back to the flat map
      U.lsSet('cam3d', { lat: c.lat, lng: c.lng, zoom: +gl.getZoom().toFixed(2) });
      var lm = MapView.map(); if (lm) lm.setView([c.lat, c.lng], Math.min(18, Math.round(gl.getZoom())));
    }
    updButtons();
  }
  function setPerspective(value) {
    perspective = !!value; U.lsSet('mode3d', perspective);
    if (!on) enter();
    if (gl) { gl.jumpTo({pitch:usePerspective() ? 45 : 0, bearing:usePerspective() ? -18 : 0}); applyVis(); }
    updButtons();
  }
  function toggle() { setPerspective(!perspective); }
  function updButtons() {
    U.$$('[data-view]').forEach(function (b) { var active = (b.getAttribute('data-view') === '3d') === perspective; b.classList.toggle('on', active); b.setAttribute('aria-pressed', String(active)); });
  }

  // Zoom settles -> redraw, so label density follows the zoom level (fewer names when the map is
  // wide out, which keeps the callsigns readable instead of piling on top of each other).
  function onIdle() {
    if (!on || !gl) return;
    if (gl.__lastLabelZoom != null && Math.abs(gl.__lastLabelZoom - gl.getZoom()) < 0.4) return;
    gl.__lastLabelZoom = gl.getZoom();
    drawMarkers();
  }

  U.on('layout', function () { if (sizeToContainer()) drawMarkers(); });
  U.on('layers', applyVis);
  U.on('theme', function () { if (gl) gl.setStyle(styleUrl()); });
  U.on('basemap:choice', function () {
    if (!gl) return;
    notice('');
    gl.setMaxPitch(Basemap.isArcGIS() ? 0 : 75);
    gl.jumpTo({pitch:usePerspective() ? 45 : 0, bearing:usePerspective() ? -18 : 0});
    gl.setStyle(styleUrl());
  });
  U.on('manhunt:motion',function(){if(!on||!gl)return;markers.forEach(function(marker){var opts=marker._opts;if(!opts||opts.kind!=='unit'||!opts.id)return;var unit=Store.get('units',opts.id);if(unit)marker.setLngLat([unit.lng,unit.lat]);});});
  U.on('live', function () { if (on) drawMarkers(); });
  var lastScreen = null;
  U.on('layout', function () {
    var screen = App.screen();
    if (pending && screen === 'map') enter();
    if (gl) {
      gl.resize();
      if (screen === 'map' && lastScreen === 'sit' && Situation.mini()) {
        var mini = Situation.mini(), center = mini.getCenter();
        gl.jumpTo({center:[center.lng, center.lat], zoom:mini.getZoom(), pitch:usePerspective() ? 45 : 0, bearing:usePerspective() ? -18 : 0});
        applyVis(); updButtons();
      }
    }
    lastScreen = screen;
  });
  // Redraw after the camera settles so label density follows the zoom level (fewer
  // names when the map is wide out, so the callsigns stay readable rather than piling up).
  U.on('store:annotations', function () { if (on) drawMarkers(); });
  U.on('store:poi_images', function () { if (on) drawMarkers(); });
  U.on('store:sightings', function () { if (on) drawMarkers(); });

  window.View3D = { mapOptions:mapOptions, ensureBuildings:ensureBuildings, setPerspective:setPerspective, enter: enter, exit: exit, toggle: toggle, isOn: function () { return on && usePerspective(); }, draw: function () { return glDraw; }, map: function () { return gl; }, sizeToContainer: sizeToContainer, redraw: drawMarkers, styleUrl: styleUrl, boostContrast: boostContrast, init: function () { perspective = U.lsGet('mode3d', true); updButtons(); setTimeout(enter, 300); } };
})();
