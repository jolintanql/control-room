/* Map layers for the public places already bundled with the dashboard. */
(function () {
  'use strict';

  const categories = {
    worship: 'Place of worship',
    schools: 'School or tertiary institution',
    preschools: 'Preschool',
    hospitals: 'Hospital',
    carehomes: 'Care home',
    policeplaces: 'Police station',
    firestations: 'Fire station',
    transport: 'Transport hub',
    busstops: 'LTA bus stop',
    checkpoints: 'Checkpoint'
  };
  const badges = {
    worship: ['POW', '#cbb0f4'],
    schools: ['SCH', '#84b8ff'],
    preschools: ['PRE', '#f7b96b'],
    hospitals: ['HOS', '#ff8f9f'],
    carehomes: ['CARE', '#afdb87'],
    policeplaces: ['POL', '#a0dbea'],
    firestations: ['SCDF', '#f29b83'],
    transport: ['HUB', '#80dbc4'],
    checkpoints: ['CHK', '#f5d86f'],
    bus: ['BUS', '#267148'],
    busstops: ['BUS', '#80dbc4'],
  };
  const badgeHeight = 22;
  const badgeWidth = code => 13 + code.length * 7;

  function badgeType(place) {
    if (place.type !== 'transport') return place.type;
    if (/\b(?:mrt|lrt)\b/i.test(place.name)) return 'rail';
    if (/\b(?:bus|interchange)\b/i.test(place.name)) return 'bus';
    return 'transport';
  }

  const attribution = '<a href="https://data.gov.sg/datasets/d_3f172c6feb3f4f92a2f47d93eed2908a/view">LTA Bus Stop</a> · ' + '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · ' +
    '<a href="https://data.gov.sg/datasets/d_61eefab99958fd70e6aab17320a71f1c/view">ECDA Preschool Locations</a>';
  const curated = REF.keyPlaces.map(place => ({...place, type:OperationalFilters.category(place)}))
    .concat(REF.worshipPlaces.map(place => ({...place, type:'worship'})));
  const busStops = (window.LTA_BUS_STOP_POINTS || []).map(([code,lng,lat]) => ({
    name:'Bus stop '+code, type:'busstops', lng, lat
  }));
  const catalogue = curated.concat(busStops, window.SCAN_OSM_PLACES || [], window.SCAN_PRESCHOOLS || []);
  const byName = new Map();
  const places = catalogue.filter(place => {
    if (!Object.hasOwn(categories, place.type) || !place.name || !Store.validLocation(place)) return false;
    const name = place.name.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
    const key = place.type + ':' + name;
    const seen = byName.get(key) || [];
    if (seen.some(other => Math.hypot(other.lat - place.lat, other.lng - place.lng) < .001)) return false;
    seen.push(place);
    byName.set(key, seen);
    return true;
  }).map(place => ({...place, badge:badgeType(place)})).filter(place => place.badge !== 'rail');
  const leafletState = new WeakMap();
  const glState = new WeakMap();
  const sourceId = 'dashboard-reference-places';
  const labelLayer = sourceId + '-labels';

  function placeTooltip(name, type) {
    return '<b>' + U.esc(name) + '</b><br><small>' + U.esc(categories[type]) + '</small>';
  }

  function drawLeafletBadges(map, state) {
    const viewport = map.getSize();
    const wanted = new Set();
    const boxes = [];
    places.forEach(place => {
      if (!state.enabled.has(place.type) || (place.type==='busstops' && map.getZoom()<15)) return;
      const [code] = badges[place.badge];
      const point = map.latLngToContainerPoint([place.lat, place.lng]);
      const halfWidth = badgeWidth(code) / 2;
      const halfHeight = badgeHeight / 2;
      const box = {left:point.x-halfWidth, right:point.x+halfWidth, top:point.y-halfHeight, bottom:point.y+halfHeight};
      if (box.right < 0 || box.bottom < 0 || box.left > viewport.x || box.top > viewport.y) return;
      if (boxes.some(other => box.left < other.right + 3 && box.right + 3 > other.left &&
        box.top < other.bottom + 3 && box.bottom + 3 > other.top)) return;
      boxes.push(box);
      wanted.add(place);
    });
    state.markers.forEach((marker, place) => {
      if (wanted.has(place)) return;
      state.group.removeLayer(marker);
      state.markers.delete(place);
    });
    wanted.forEach(place => {
      if (state.markers.has(place)) return;
      const [code, color] = badges[place.badge];
      const width = badgeWidth(code);
      const icon = L.divIcon({className:'reference-place-marker',
        iconSize:[width,badgeHeight], iconAnchor:[width/2,badgeHeight/2], tooltipAnchor:[0,-badgeHeight/2],
        html:'<span class="reference-place-badge" style="--place-color:'+color+'">'+code+'</span>'});
      const marker = L.marker([place.lat, place.lng], {pane:'dashboard-reference-places', title:place.name, icon})
        .bindTooltip(placeTooltip(place.name, place.type), {className:'tip', direction:'top'})
        .on('click', function () { this.openTooltip(); }).addTo(state.group);
      state.markers.set(place, marker);
    });
  }

  function renderLeaflet(map, on) {
    const enabled = Object.keys(categories).filter(type => on[type]);
    let state = leafletState.get(map);
    if (!state) {
      if (!enabled.length) return;
      map.createPane('dashboard-reference-places').style.zIndex = 390;
      state = {enabled:new Set(), group:L.layerGroup([], {attribution}), markers:new Map(), active:null};
      leafletState.set(map, state);
      map.on('moveend', () => {
        if (state.enabled.size) drawLeafletBadges(map, state);
      });
    }
    const selection = enabled.join('|');
    if (state.active === selection) return;
    state.active = selection;
    state.enabled = new Set(enabled);
    if (enabled.length && !map.hasLayer(state.group)) state.group.addTo(map);
    drawLeafletBadges(map, state);
    if (!enabled.length) state.group.remove();
  }

  function addBadgeImages(map) {
    for (const [type, [code, color]] of Object.entries(badges)) {
      const imageId = sourceId + '-' + type;
      if (map.hasImage(imageId)) continue;
      const pixelRatio = 2;
      const width = badgeWidth(code);
      const canvas = document.createElement('canvas');
      canvas.width = width * pixelRatio;
      canvas.height = badgeHeight * pixelRatio;
      const context = canvas.getContext('2d');
      context.scale(pixelRatio, pixelRatio);
      context.beginPath();
      context.roundRect(1, 1, width-2, badgeHeight-2, 4);
      context.fillStyle = '#0c1623';
      context.fill();
      context.strokeStyle = color;
      context.lineWidth = 1.5;
      context.stroke();
      context.fillStyle = color;
      context.font = '800 11px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(code, width/2, badgeHeight/2 + .5);
      map.addImage(imageId, context.getImageData(0,0,canvas.width,canvas.height), {pixelRatio});
    }
  }

  function renderGL(map, on) {
    if (!map.isStyleLoaded()) return;
    let state = glState.get(map);
    const enabled = Object.keys(categories).filter(type => on[type]);
    if (!map.getLayer(labelLayer)) {
      if (!enabled.length) return;
      if (!map.getSource(sourceId)) map.addSource(sourceId, {type:'geojson', attribution,
        data:{type:'FeatureCollection', features:places.map(place => ({
          type:'Feature', geometry:{type:'Point', coordinates:[place.lng, place.lat]},
          properties:{name:place.name, type:place.type, badge:sourceId + '-' + place.badge}
        }))}
      });
      addBadgeImages(map);
      map.addLayer({id:labelLayer, source:sourceId, type:'symbol', layout:{
        'icon-image':['get','badge'], 'icon-size':['step',['zoom'],['case',['==',['get','type'],'busstops'],0,1],15,1], 'icon-padding':2.5, 'icon-allow-overlap':false, 'icon-rotation-alignment':'viewport'
      }});
      if (state) state.active = null;
    }
    if (!state) {
      const popup = new maplibregl.Popup({closeButton:false, closeOnClick:false, offset:8, className:'reference-layer-tooltip'});
      state = {active:null, popup};
      glState.set(map, state);
      const showPlace = event => {
        const feature = event.features?.[0];
        if (!feature) return;
        const {name, type} = feature.properties;
        popup.setLngLat(feature.geometry.coordinates).setHTML(placeTooltip(name, type)).addTo(map);
      };
      map.on('mousemove', labelLayer, showPlace);
      map.on('click', labelLayer, showPlace);
      map.on('mouseleave', labelLayer, () => popup.remove());
      map.on('movestart', () => popup.remove());
    }
    const selection = enabled.join('|');
    if (state.active === selection) return;
    state.active = selection;
    state.popup.remove();
    map.setFilter(labelLayer, ['in', ['get','type'], ['literal', enabled]]);
    map.setLayoutProperty(labelLayer, 'visibility', enabled.length ? 'visible' : 'none');
  }

  window.ReferencePlaces = {renderGL, renderLeaflet, badgeFor: type => badges[type]};
})();
