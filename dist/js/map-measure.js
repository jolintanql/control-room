/* Map measurements are drawn in geographic coordinates and saved on this device. */
(function () {
  'use strict';
  const earth = 6371000;
  const rad = Math.PI / 180;
  const svgNS = 'http://www.w3.org/2000/svg';
  const modes = ['Distance', 'Radius ring', 'Area', 'Travel time'];
  const radii = [100, 200, 300, 500, 1000, 1500, 2000];
  const colours = Object.fromEntries(Object.entries(Draw.colourPresets).filter(([name]) => name !== 'Amber'));
  const speeds = {Walking: 5, Cycling: 15, Driving: 40};
  const tools = new WeakMap();

  function length(points) {
    return points.slice(1).reduce((total, [lng, lat], i) =>
      total + U.distM([points[i][1], points[i][0]], [lat, lng]), 0);
  }

  function polygonArea(points) {
    const base = Math.sin(points[0][1] * rad);
    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const [lng, lat] = points[i];
      const [nextLng, nextLat] = points[(i + 1) % points.length];
      const delta = ((nextLng - lng + 540) % 360) - 180;
      area += delta * rad * (Math.sin(lat * rad) + Math.sin(nextLat * rad) - 2 * base);
    }
    return Math.abs(area) * earth ** 2 / 2;
  }

  function crossesItself(points) {
    const side = ([ax, ay], [bx, by], [x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    for (let i = 0; i < points.length - 2; i++) {
      const a = points[i], b = points[i + 1];
      for (let j = i + 2; j < points.length; j++) {
        if (i === 0 && j === points.length - 1) continue;
        const c = points[j], d = points[(j + 1) % points.length];
        if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
      }
    }
    return false;
  }

  function radiusBoundary(centre, radius) {
    const angle = radius / earth;
    const lat = centre.lat * rad;
    const lng = centre.lng * rad;
    return Array.from({length: 64}, (_, index) => {
      const bearing = index * Math.PI / 32;
      const y = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing));
      const x = lng + Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(y));
      return [x / rad, y / rad];
    });
  }

  function areaText(value) {
    return value >= 1e6 ? (value / 1e6).toFixed(2) + ' km²' : Math.round(value).toLocaleString('en-SG') + ' m²';
  }

  function describe({mode, points, radius, transport}) {
    const count = points.length;
    if (mode === 'Radius ring') {
      if (!count) return {detail: 'Click the map to set the centre.'};
      return {title: 'Radius ' + U.fmtDist(radius), detail: 'Across ' + U.fmtDist(2 * radius) +
        ' · Around ' + U.fmtDist(2 * Math.PI * radius) + ' · Area ' + areaText(Math.PI * radius ** 2)};
    }
    if (mode === 'Area') {
      if (count < 3) return {detail: count ? 'Add ' + (3 - count) + ' more ' + (count === 2 ? 'point.' : 'points.') : 'Click at least three points around the boundary.'};
      if (crossesItself(points)) return {detail: 'The boundary crosses itself. Undo a point and trace the outline in order.'};
      const area = polygonArea(points);
      if (area < 0.5) return {detail: 'Choose points that enclose an area.'};
      return {title: areaText(area), detail: 'Perimeter ' + U.fmtDist(length([...points, points[0]]))};
    }
    if (count < 2) return {detail: count ? 'Click to add the next point.' : 'Click to set the starting point.'};
    const distance = length(points);
    if (mode === 'Distance') {
      return {title: U.fmtDist(distance), detail: count === 2 ? 'Straight-line distance' : (count - 1) + ' segments · Click to extend the path'};
    }
    const minutes = Math.ceil(distance / (speeds[transport] * 1000) * 60);
    return {title: distance < speeds[transport] * 1000 / 60 ? 'Under 1 min' : 'About ' + minutes + ' min',
      detail: U.fmtDist(distance) + ' · ' + transport + ' at ' + speeds[transport] + ' km/h'};
  }

  function button(value, attribute, label = value) {
    return '<button type="button" class="btn" data-' + attribute + '="' + value + '" aria-pressed="false">' + label + '</button>';
  }

  function svgElement(tag, attrs) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  }

  function create(wrap) {
    const hud = U.el('div', 'map-measure');
    const toolbarToggle = wrap.closest('.sit-map-col')?.querySelector('[data-sit-measure]');
    if (toolbarToggle) toolbarToggle.innerHTML = U.ic('ruler', 15);
    hud.innerHTML = (toolbarToggle ? '' : '<button type="button" class="btn measure-toggle" title="Measure" aria-label="Measure" aria-expanded="false">'+U.ic('ruler',18)+'</button>') +
      '<section class="measure-panel" aria-label="Measurement toolbox" hidden>' +
      '<header><h3>Measure</h3><button type="button" class="btn sm" data-measure-close aria-label="Close Measure">Close</button></header>' +
      '<div class="measure-body"><div class="measure-modes" role="group" aria-label="Measurement type">' +
      modes.map(mode => button(mode, 'measure-mode')).join('') + '</div>' +
      '<fieldset data-measure-radii hidden><legend>Radius</legend><div class="measure-options">' +
      radii.map(radius => button(radius, 'measure-radius', radius < 1000 ? radius + ' m' : radius / 1000 + ' km')).join('') + '</div></fieldset>' +
      '<label data-measure-travel hidden>Mode of travel <select>' +
      Object.keys(speeds).map(mode => '<option>' + mode + '</option>').join('') +
      '</select><small>Estimate uses your drawn path and a fixed speed.</small></label>' +
      '<fieldset><legend>Colour</legend><div class="measure-colours">' +
      Object.entries(colours).map(([name, hex]) => '<button type="button" data-measure-colour="' + name + '" aria-label="' +
        name + '" title="' + name + '" aria-pressed="false" style="--measurement-colour:' + hex + '"></button>').join('') +
      '</div></fieldset><div class="measure-result" role="status" aria-atomic="true"><strong></strong><span></span></div>' +
      '<div class="measure-actions"><button type="button" class="btn" data-measure-undo>Undo</button>' +
      '<button type="button" class="btn" data-measure-clear>Clear</button>' +
      '<button type="button" class="btn" data-measure-save>Keep on map</button></div>' +
      '<details class="measure-saved" hidden><summary>Saved measurements <span></span></summary><ul></ul></details></div></section>';
    wrap.append(hud);
    const find = selector => hud.querySelector(selector);
    const panel = find('.measure-panel');
    const toggle = toolbarToggle || find('.measure-toggle');
    panel.id = toolbarToggle ? 'sit-measure-panel' : 'map-measure-panel';
    toggle.setAttribute('aria-controls', panel.id);
    const savedBox = find('.measure-saved');
    const resultTitle = find('.measure-result strong');
    const resultDetail = find('.measure-result span');
    const undo = find('[data-measure-undo]');
    const clear = find('[data-measure-clear]');
    const save = find('[data-measure-save]');
    const draft = {mode: 'Distance', points: [], radius: 500, colour: 'Blue', transport: 'Walking'};
    const adapters = [];
    let key = 'map.measurements.v1';
    let saved = readSaved(key);

    function readSaved(storageKey) {
      const entries = U.lsGet(storageKey, []);
      return Array.isArray(entries) ? entries : [];
    }

    function drawMeasurement(svg, item, project) {
      if (!item.points.length) return;
      const isRing = item.mode === 'Radius ring';
      const closed = isRing || (item.mode === 'Area' && item.points.length >= 3);
      const [lng, lat] = item.points[0];
      const boundary = isRing ? radiusBoundary({lng, lat}, item.radius) : item.points;
      const projected = boundary.map(project);
      const vertices = isRing ? [project(item.points[0])] : projected;
      if ([...projected, ...vertices].some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;

      const colour = (colours[item.colour] || colours.Blue);
      const group = svgElement('g', {color: colour});
      if (projected.length > 1) {
        const path = projected.map(({x, y}, index) => (index ? 'L' : 'M') + x + ' ' + y).join(' ') + (closed ? 'Z' : '');
        group.append(svgElement('path', {d: path, class: closed ? 'measure-path measure-fill' : 'measure-path'}));
      }
      vertices.forEach(({x, y}) => group.append(svgElement('circle', {cx: x, cy: y, r: 4})));
      const {title} = describe(item);
      if (title) {
        const {x, y} = vertices.at(-1);
        const text = svgElement('text', {x, y: y + 22, 'text-anchor': 'middle'});
        text.textContent = title;
        group.append(text);
      }
      svg.append(group);
    }

    function draw(adapter) {
      if (!adapter.visible()) return;
      adapter.svg.replaceChildren();
      for (const item of saved) drawMeasurement(adapter.svg, item, adapter.project);
      drawMeasurement(adapter.svg, draft, adapter.project);
    }

    function renderSaved() {
      savedBox.hidden = !saved.length;
      savedBox.querySelector('summary span').textContent = String(saved.length);
      const list = savedBox.querySelector('ul');
      list.replaceChildren();
      saved.forEach((item, index) => {
        const li = U.el('li');
        const label = item.mode === 'Radius ring' ? describe(item).title : item.mode + ' · ' + describe(item).title;
        const name = U.el('span');
        name.textContent = label;
        name.style.borderColor = (colours[item.colour] || colours.Blue);
        const remove = U.el('button', 'btn sm', 'Remove');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Remove ' + label);
        remove.onclick = () => {
          const next = saved.filter((_, i) => i !== index);
          if (!U.lsSet(key, next)) { UI.toast('Could not remove the saved measurement.'); return; }
          saved = next;
          renderSaved();
          adapters.forEach(draw);
          (saved.length ? savedBox.querySelector('summary') : toggle).focus();
        };
        li.append(name, remove);
        list.append(li);
      });
    }

    function refresh() {
      const result = describe(draft);
      resultTitle.textContent = result.title || '';
      resultDetail.textContent = result.detail;
      undo.disabled = clear.disabled = !draft.points.length;
      save.disabled = !result.title;
      find('[data-measure-radii]').hidden = draft.mode !== 'Radius ring';
      find('[data-measure-travel]').hidden = draft.mode !== 'Travel time';
      for (const property of ['mode', 'radius', 'colour']) {
        hud.querySelectorAll('[data-measure-' + property + ']').forEach(control => {
          control.setAttribute('aria-pressed', String(control.getAttribute('data-measure-' + property) === String(draft[property])));
        });
      }
      adapters.forEach(draw);
    }

    function pause(focus = false) {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      wrap.classList.remove('measure-armed');
      draft.points = [];
      refresh();
      if (focus) toggle.focus();
    }

    toggle.onclick = () => {
      if (!panel.hidden) { pause(true); return; }
      const active = adapters.find(adapter => adapter.visible());
      if (!active) return;
      active.cancelDrawing?.();
      LocationScan.forMap(wrap).pause();
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      wrap.classList.add('measure-armed');
      refresh();
    };
    find('[data-measure-close]').onclick = () => pause(true);
    undo.onclick = () => { draft.points.pop(); refresh(); };
    clear.onclick = () => { draft.points = []; refresh(); };
    save.onclick = () => {
      if (!describe(draft).title) return;
      const next = [...saved, {...draft}];
      if (!U.lsSet(key, next)) { UI.toast('Could not save the measurement on this device.'); return; }
      saved = next;
      draft.points = [];
      renderSaved();
      savedBox.open = true;
      savedBox.querySelector('summary').focus();
      refresh();
    };
    find('select').onchange = event => { draft.transport = event.target.value; refresh(); };
    panel.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {measureMode, measureRadius, measureColour} = button.dataset;
      if (measureMode && measureMode !== draft.mode) {
        const pathModes = ['Distance', 'Travel time'];
        if (!pathModes.includes(measureMode) || !pathModes.includes(draft.mode)) draft.points = [];
        draft.mode = measureMode;
      }
      if (measureRadius) draft.radius = Number(measureRadius);
      if (measureColour) draft.colour = measureColour;
      if (measureMode || measureRadius || measureColour) refresh();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden && adapters.some(adapter => adapter.visible())) pause(true);
    });
    renderSaved();
    refresh();

    return {
      attach(map, leaflet, cancelDrawing) {
        const surface = map.getContainer();
        const svg = svgElement('svg', {class: 'measure-overlay', 'aria-hidden': 'true'});
        surface.append(svg);
        let ready = !leaflet;
        const adapter = {
          svg, cancelDrawing,
          visible: () => ready && svg.isConnected && surface.getBoundingClientRect().width > 0,
          project: ([lng, lat]) => leaflet ? map.latLngToContainerPoint([lat, lng]) : map.project([lng, lat])
        };
        adapters.push(adapter);
        const rerender = () => draw(adapter);
        map.on('move', rerender);
        map.on('resize', rerender);
        new ResizeObserver(rerender).observe(surface);
        surface.addEventListener('click', event => {
          if (panel.hidden || !adapter.visible() ||
            event.target.closest('.leaflet-control, .maplibregl-ctrl, .leaflet-popup, .maplibregl-popup')) return;
          event.stopImmediatePropagation();
          const rect = surface.getBoundingClientRect();
          const {lng, lat} = leaflet ? map.mouseEventToLatLng(event) : map.unproject([event.clientX - rect.left, event.clientY - rect.top]);
          if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
          const previous = draft.points.at(-1);
          if (draft.mode === 'Radius ring') draft.points = [[lng, lat]];
          else if (!previous || (previous[0] !== lng || previous[1] !== lat)) draft.points.push([lng, lat]);
          refresh();
        }, true);
        // Keep a double-click from zooming while points are being placed.
        surface.addEventListener('dblclick', event => {
          if (!panel.hidden && adapter.visible() && !event.target.closest('.leaflet-control, .maplibregl-ctrl, .leaflet-popup, .maplibregl-popup')) {
            event.stopImmediatePropagation();
          }
        }, true);
        if (leaflet) map.whenReady(() => { ready = true; draw(adapter); });
        else draw(adapter);
      },
      armed: () => !panel.hidden,
      pause,
      setIncident(id) {
        const nextKey = 'sit.measurements.v1.' + id;
        if (key === nextKey) return;
        key = nextKey;
        saved = readSaved(key);
        renderSaved();
        pause();
      }
    };
  }

  function forMap(wrap) {
    if (!tools.has(wrap)) tools.set(wrap, create(wrap));
    return tools.get(wrap);
  }

  window.MapMeasure = {forMap, radiusBoundary};
})();
