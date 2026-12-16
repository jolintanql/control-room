/* Nearby places use a bundled catalogue and existing dashboard reference points. */
(function () {
  'use strict';
  const kinds = {
    schools: ['Schools & tertiary institutions', 'SCH'],
    preschools: ['Preschools', 'PRE'],
    hospitals: ['Hospitals', 'HOS'],
    worship: ['Places of worship', 'POW'],
    policeplaces: ['Police stations', 'POL'],
    checkpoints: ['Checkpoints', 'CHK'],
    transport: ['Transport hubs', 'HUB'],
    firestations: ['Fire stations', 'SCDF'],
    carehomes: ['Care homes', 'CARE']
  };
  const earth = 6371000;
  const rad = Math.PI / 180;
  const svgNS = 'http://www.w3.org/2000/svg';

  function measure(from, to) {
    const lat = from.lat * rad;
    const otherLat = to.lat * rad;
    const lon = (to.lng - from.lng) * rad;
    const hav = Math.sin((otherLat - lat) / 2) ** 2 + Math.cos(lat) * Math.cos(otherLat) * Math.sin(lon / 2) ** 2;
    const bearing = Math.atan2(Math.sin(lon) * Math.cos(otherLat),
      Math.cos(lat) * Math.sin(otherLat) - Math.sin(lat) * Math.cos(otherLat) * Math.cos(lon));
    const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return {distance: earth * 2 * Math.asin(Math.sqrt(Math.min(1, hav))),
      direction: compass[(Math.round(bearing / rad / 45) + 8) % 8]};
  }

  function findPlaces(centre, radius, categories) {
    const catalogue = (window.SCAN_PRESCHOOLS || []).concat(window.SCAN_OSM_PLACES || []);
    const entries = catalogue.concat(
      REF.keyPlaces.map(place => ({...place, type: OperationalFilters.category(place)})),
      (REF.worshipPlaces || []).map(place => ({...place, type: 'worship'}))
    );
    const names = new Map();
    return entries.filter(place => categories.has(place.type))
      .map(place => ({...place, ...measure(centre, place)}))
      .filter(place => place.distance <= radius)
      .sort((a, b) => a.distance - b.distance)
      .filter(place => {
        const key = place.type + ':' + place.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const previous = names.get(key) || [];
        if (previous.some(other => measure(other, place).distance < 100)) return false;
        previous.push(place);
        names.set(key, previous);
        return true;
      });
  }

  function create(wrap) {
    let radius = 500;
    const stored = U.lsGet('scan.categories.v2', U.lsGet('scan.categories.v1', Object.keys(kinds)));
    if (Array.isArray(stored) && stored.length === 1 && stored[0] === 'preschools'
      && U.lsGet('scan.categories.v2', null) === null) {
      stored.unshift('schools');
      U.lsSet('scan.categories.v2', stored);
    }
    let categories = new Set((Array.isArray(stored) ? stored : Object.keys(kinds)).filter(key => kinds[key]));
    let armed = false;
    let centre = null;
    let results = [];
    let ring = [];
    let pinned = false;
    let activeMap;
    const adapters = [];
    const esc = U.esc;
    const hud = document.createElement('div');
    hud.className = 'location-scan';
    const toolbarToggle = wrap.closest('.sit-map-col')?.querySelector('[data-sit-scan]');
    if (toolbarToggle) toolbarToggle.innerHTML = U.ic('target', 15);
    hud.innerHTML = (toolbarToggle ? '' : '<button type="button" class="btn scan-toggle" title="Scan" aria-label="Scan" aria-pressed="false">'+U.ic('target',18)+'</button>') +
      '<section class="scan-panel" aria-label="Nearby locations" hidden>' +
      '<header><div><h3>Nearby locations</h3><div data-scan-count role="status"></div></div>' +
      '<button type="button" class="btn" data-scan-close aria-label="Close scan">×</button></header>' +
      '<div class="scan-settings"><label>Radius <select><option value="250">250 m</option><option value="500" selected>500 m</option><option value="1000">1 km</option></select></label>' +
      '<small data-scan-centre></small></div>' +
      '<details class="scan-categories"><summary>Location types <span data-category-count></span></summary>' +
      '<div class="scan-category-actions"><button type="button" class="btn sm" data-scan-all>Select all</button><button type="button" class="btn sm" data-scan-none>Clear selection</button></div>' +
      '<fieldset aria-label="Location types">' + Object.entries(kinds).map(([key, [name]]) =>
        '<label data-scan-type="' + key + '"><input type="checkbox" value="' + key + '"' + (categories.has(key) ? ' checked' : '') + '><i aria-hidden="true"></i><span>' + name + '</span></label>'
      ).join('') + '</fieldset></details><div class="scan-results"></div>' +
      '<div class="scan-attribution"><a href="https://data.gov.sg/datasets/d_61eefab99958fd70e6aab17320a71f1c/view" target="_blank" rel="noopener">ECDA</a> · ' +
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · ' +
      '<a href="https://data.gov.sg/datasets/d_bf4d24df9129d5a8ff8cf82e20959ee0/view" target="_blank" rel="noopener">URA</a></div>' +
      '<footer><button type="button" class="btn" data-scan-clear>Clear</button><button type="button" class="btn" data-scan-pin>Keep on map</button></footer></section>';
    wrap.append(hud);
    const toggle = toolbarToggle || hud.querySelector('.scan-toggle');
    const panel = hud.querySelector('.scan-panel');
    panel.id = toolbarToggle ? 'sit-scan-panel' : 'map-scan-panel';
    toggle.setAttribute('aria-controls', panel.id);
    const resultsBox = hud.querySelector('.scan-results');
    const count = hud.querySelector('[data-scan-count]');
    const coordinate = hud.querySelector('[data-scan-centre]');
    const pin = hud.querySelector('[data-scan-pin]');
    const clearButton = hud.querySelector('[data-scan-clear]');
    const categoryInputs = [...hud.querySelectorAll('.scan-categories input')];
    const categoryCount = hud.querySelector('[data-category-count]');
    const scansElsewhere = () => {
      if (centre) search(centre);
      else refresh();
    };
    function updateCategories() {
      categories = new Set(categoryInputs.filter(input => input.checked).map(input => input.value));
      U.lsSet('scan.categories.v2', [...categories]);
      U.emit('scan:categories', [...categories]);
      scansElsewhere();
    }
    categoryInputs.forEach(input => input.addEventListener('change', updateCategories));
    [[hud.querySelector('[data-scan-all]'), true], [hud.querySelector('[data-scan-none]'), false]]
      .forEach(([button, checked]) => {
        button.onclick = () => {
          categoryInputs.forEach(input => { input.checked = checked; });
          updateCategories();
        };
      });
    U.on('scan:categories', selected => {
      if (selected.length === categories.size && selected.every(key => categories.has(key))) return;
      categories = new Set(selected);
      categoryInputs.forEach(input => { input.checked = categories.has(input.value); });
      scansElsewhere();
    });
    refresh();

    function activate(value) {
      armed = value;
      toggle.setAttribute('aria-pressed', String(value));
      wrap.classList.toggle('scan-armed', value);
    }
    function draw(adapter) {
      if (!centre || adapter !== activeMap) {
        adapter.overlay.hidden = true;
        return;
      }
      adapter.overlay.hidden = false;
      const points = ring.map(adapter.project);
      adapter.outline.setAttribute('d', points.map((p, index) => (index ? 'L' : 'M') + p.x + ' ' + p.y).join(' ') + 'Z');
      const point = adapter.project([centre.lng, centre.lat]);
      adapter.origin.style.translate = point.x + 'px ' + point.y + 'px';
      adapter.markers.replaceChildren(...results.map(place => {
        const marker = document.createElement('span');
        const p = adapter.project([place.lng, place.lat]);
        marker.className = 'scan-map-pin';
        marker.dataset.scanType = place.type;
        marker.style.translate = p.x + 'px ' + p.y + 'px';
        marker.textContent = kinds[place.type][1];
        return marker;
      }));
    }

    function refresh() {
      categoryCount.textContent = categories.size + ' selected';
      count.textContent = !categories.size ? 'Select at least one location type.' : centre
        ? results.length + (results.length === 1 ? ' location found' : ' locations found')
        : 'Click a point on the map.';
      coordinate.textContent = centre ? centre.lat.toFixed(5) + ', ' + centre.lng.toFixed(5) : '';
      clearButton.disabled = !centre;
      pin.disabled = !centre || !categories.size;
      resultsBox.innerHTML = Object.entries(kinds).map(([key, [name, code]]) => {
        const matches = results.filter(place => place.type === key);
        if (!matches.length) return '';
        return '<h4 data-scan-type="' + key + '">' + name + '<span>' + matches.length + '</span></h4>' + matches.map(place =>
          '<div class="scan-row" data-scan-type="' + key + '"><b>' + code + '</b><span>' + esc(place.name) + '</span><small>' +
          Math.round(place.distance) + ' m ' + place.direction + '</small></div>').join('');
      }).join('') || (centre && categories.size ? '<p>No selected locations within this radius. Choose more location types or increase the radius.</p>' : '');
      adapters.forEach(draw);
    }

    function search(point) {
      centre = point;
      ring = MapMeasure.radiusBoundary(point, radius);
      results = findPlaces(point, radius, categories);
      refresh();
    }

    function clear() {
      centre = null;
      results = [];
      pinned = false;
      refresh();
    }

    function close() {
      activate(false);
      panel.hidden = true;
      if (!pinned) clear();
      toggle.focus();
    }

    toggle.addEventListener('click', () => {
      if (!panel.hidden) { close(); return; }
      activeMap = adapters.find(adapter => adapter.visible());
      if (!activeMap) return;
      activeMap.cancelDrawing?.();
      MapMeasure.forMap(wrap).pause();
      panel.hidden = false;
      activate(true);
      refresh();
    });
    hud.querySelector('[data-scan-close]').onclick = close;
    clearButton.onclick = () => { clear(); activate(true); toggle.focus(); };
    pin.onclick = () => { pinned = true; close(); };
    hud.querySelector('select').onchange = event => {
      radius = Number(event.target.value);
      if (centre) search(centre);
    };
    function closeOnEscape(event) {
      if (event.key === 'Escape' && !panel.hidden) close();
    }
    wrap.addEventListener('keydown', closeOnEscape);
    toolbarToggle?.addEventListener('keydown', closeOnEscape);

    return {
      attach(map, leaflet, cancelDrawing) {
        const surface = map.getContainer();
        const overlay = document.createElement('div');
        overlay.className = 'scan-overlay';
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
        const svg = document.createElementNS(svgNS, 'svg');
        const outline = document.createElementNS(svgNS, 'path');
        svg.append(outline);
        const markers = document.createElement('div');
        const origin = document.createElement('span');
        origin.className = 'scan-origin';
        overlay.append(svg, markers, origin);
        surface.append(overlay);
        const adapter = {
          overlay, outline, origin, markers, cancelDrawing,
          visible: () => overlay.isConnected && surface.getBoundingClientRect().width > 0,
          project: ([lng, lat]) => leaflet ? map.latLngToContainerPoint([lat, lng]) : map.project([lng, lat])
        };
        adapters.push(adapter);
        const rerender = () => {
          if (activeMap && !activeMap.visible() && adapter.visible()) activeMap = adapter;
          draw(adapter);
        };
        map.on('move', rerender);
        map.on('resize', rerender);
        new ResizeObserver(rerender).observe(surface);
        surface.addEventListener('click', event => {
          if (!armed || !adapter.visible() || event.target.closest('.leaflet-control, .maplibregl-ctrl, .leaflet-popup, .maplibregl-popup')) return;
          const rect = surface.getBoundingClientRect();
          const point = [event.clientX - rect.left, event.clientY - rect.top];
          event.stopImmediatePropagation();
          activeMap = adapter;
          pinned = false;
          const centrePoint = leaflet ? map.mouseEventToLatLng(event) : map.unproject(point);
          if (Number.isFinite(centrePoint.lat) && Number.isFinite(centrePoint.lng)) search(centrePoint);
        }, true);
      },
      armed: () => armed,
      reset() { activate(false); panel.hidden = true; clear(); },
      pause() {
        if (!armed) return;
        activate(false);
        panel.hidden = true;
        if (!pinned) clear();
      }
    };
  }

  const scans = new WeakMap();
  function forMap(wrap) {
    if (!scans.has(wrap)) scans.set(wrap, create(wrap));
    return scans.get(wrap);
  }
  window.LocationScan = {forMap};
})();
