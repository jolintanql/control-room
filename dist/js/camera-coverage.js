(function () {
  'use strict';
  const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const rad = Math.PI / 180;
  const overlays = new WeakMap();
  // Illustrative optics for the authored INC-0412 demo cameras.
  const demo = {
    'CAM-01': [72, 62, 58], 'CAM-02': [25, 76, 95], 'CAM-03': [172, 68, 105],
    'CAM-04': [225, 82, 90], 'CAM-05': [213, 70, 110]
  };

  function config(camera) {
    const sample = camera.simulation && demo[camera.id];
    const index = compass.indexOf(String(camera.dir || '').trim().toUpperCase());
    const heading = Number.isFinite(camera.bearing_deg) ? ((camera.bearing_deg % 360) + 360) % 360 :
      sample ? sample[0] : index >= 0 ? index * 45 : null;
    const angle = Number.isFinite(camera.fov_deg) ? camera.fov_deg : sample ? sample[1] : null;
    const range = Number.isFinite(camera.coverage_range_m) ? camera.coverage_range_m : sample ? sample[2] : null;
    return {heading, angle, range};
  }

  function details(camera) {
    const {heading, angle} = config(camera);
    const direction = heading === null ? 'Direction unavailable' :
      compass[Math.round(heading / 45) % 8] + ' · ' + Math.round(heading) % 360 + '° bearing';
    const fov = angle > 0 && angle < 360 ? angle + '° field of view' : 'Field of view unavailable';
    return direction + ' · ' + fov + (camera.simulation ? ' · Simulated coverage' : '');
  }

  function offset(camera, heading, metres) {
    const angle = heading * rad;
    return [camera.lng + Math.sin(angle) * metres / (111320 * Math.cos(camera.lat * rad)),
      camera.lat + Math.cos(angle) * metres / 111320];
  }

  function overlayFor(map, leaflet) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'camera-coverage-overlay');
    svg.setAttribute('aria-hidden', 'true');
    const surface = map.getContainer();
    const cone = document.createElementNS(ns, 'path');
    cone.setAttribute('class', 'camera-view-cone');
    const leaders = document.createElementNS(ns, 'path');
    leaders.setAttribute('class', 'camera-nearby-incident-leaders');
    const bands = ['middle', 'near'].map(name => {
      const band = document.createElementNS(ns, 'path');
      band.setAttribute('class', 'camera-range-' + name);
      return band;
    });
    svg.append(cone, ...bands, leaders);

    const panel = document.createElement('section');
    panel.className = 'camera-coverage-panel leaflet-control';
    panel.setAttribute('aria-label', 'Selected camera');
    panel.hidden = true;
    panel.innerHTML = '<div><strong></strong><small role="status"></small></div>' +
      '<button type="button" class="btn sm">View footage</button>' +
      '<button type="button" class="btn sm camera-coverage-close" aria-label="Clear camera selection">×</button>';
    surface.append(svg, panel);
    const [footage, close] = panel.querySelectorAll('button');
    const project = ([lng, lat]) => leaflet ? map.latLngToContainerPoint([lat, lng]) : map.project([lng, lat]);
    const xy = p => p.x.toFixed(1) + ' ' + p.y.toFixed(1);
    let cameras = [];
    let selectedId = null;
    let frame = null;
    let openFootage;
    let returnFocus;

    const shifts = new WeakMap();
    const shiftsToTry = [60, 85, 115].flatMap(radius =>
      Array.from({length: 12}, (_, step) => {
        const bearing = step * Math.PI / 6;
        return [Math.round(radius * Math.cos(bearing)), Math.round(radius * Math.sin(bearing))];
      }));


    // Move the incident badge if its severity ring would overlap a camera.
    // The camera and coverage sector keep their geographic positions.
    function separateIncidents() {
      const bounds = surface.getBoundingClientRect();
      const cameraPoints = cameras.map(camera => project([camera.lng, camera.lat]));
      const incidents = Array.from(surface.querySelectorAll('.pin-incident .pin-dot'), dot => {
        const marker = dot.closest('.pin-leaf, .pin-wrap');
        const box = dot.getBoundingClientRect();
        const [dx, dy] = shifts.get(marker) || [0, 0];
        return {marker, redRing: dot.parentElement.classList.contains('pin-sev-critical'), x: box.left + box.width / 2 - bounds.left - dx,
          y: box.top + box.height / 2 - bounds.top - dy};
      });
      const nearCamera = (x, y) => cameraPoints.some(p => Math.hypot(x - p.x, y - p.y) < 60);
      const occupied = incidents.filter(p => !p.redRing || !nearCamera(p.x, p.y));
      const lines = [];
      for (const {marker, redRing, x, y} of incidents) {
        const overlapping = redRing && nearCamera(x, y);
        const shift = overlapping && shiftsToTry.find(([dx, dy]) => {
          const nextX = x + dx;
          const nextY = y + dy;
          return nextX > 26 && nextX < bounds.width - 26 && nextY > 26 && nextY < bounds.height - 26
            && !nearCamera(nextX, nextY)
            && !occupied.some(p => Math.hypot(nextX - p.x, nextY - p.y) < 46);
        });
        marker.classList.toggle('camera-overlap-incident', Boolean(overlapping && !shift));
        if (shift) {
          const [dx, dy] = shift;
          shifts.set(marker, shift);
          marker.style.translate = dx + 'px ' + dy + 'px';
          const destination = {x: x + dx, y: y + dy};
          occupied.push(destination);
          lines.push('M' + xy({x, y}) + 'L' + xy(destination));
        } else if (shifts.has(marker)) {
          marker.style.removeProperty('translate');
          shifts.delete(marker);
        }
      }
      leaders.setAttribute('d', lines.join(''));
    }

    function refresh() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!svg.isConnected || !surface.clientWidth) return;
        separateIncidents();
        [cone, ...bands].forEach(path => path.removeAttribute('d'));
        const camera = cameras.find(row => row.id === selectedId);
        if (!camera) return;
        const {heading, angle, range} = config(camera);
        if (heading === null || !(angle > 0 && angle < 360 && range > 0)) return;
        const origin = project([camera.lng, camera.lat]);
        [cone, ...bands].forEach((path, index) => {
          const distance = range * (3 - index) / 3;
          const arc = Array.from({length:25}, (_, i) =>
            project(offset(camera, heading - angle / 2 + angle * i / 24, distance)));
          if ([origin, ...arc].every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) {
            path.setAttribute('d', 'M' + xy(origin) + arc.map(p => 'L' + xy(p)).join('') + 'Z');
          }
        });
      });
    }

    function clear(restoreFocus = false) {
      selectedId = null;
      panel.hidden = true;
      openFootage = null;
      if (restoreFocus) returnFocus?.focus({preventScroll: true});
      returnFocus = null;
      refresh();
    }

    panel.addEventListener('click', event => event.stopPropagation());
    panel.addEventListener('dblclick', event => event.stopPropagation());
    panel.addEventListener('pointerdown', event => event.stopPropagation());
    close.onclick = () => clear(true);
    footage.onclick = () => openFootage?.();
    map.on('move', refresh);
    map.on('resize', refresh);
    const observer = new ResizeObserver(refresh);
    observer.observe(surface);
    map.on(leaflet ? 'unload' : 'remove', () => {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      svg.remove();
      panel.remove();
    });
    return {
      render(rows) {
        cameras = rows;
        if (selectedId && !rows.some(row => row.id === selectedId)) clear();
        refresh();
      },
      select(camera, open, pin) {
        if (camera.id === selectedId) { clear(); return; }
        selectedId = camera.id;
        openFootage = open;
        returnFocus = pin;
        const {heading, angle, range} = config(camera);
        const hasCoverage = heading !== null && angle > 0 && angle < 360 && range > 0;
        panel.querySelector('strong').textContent = angle > 0 && angle < 360
          ? camera.id + ' · ' + angle + '° field of view' : camera.id;
        panel.querySelector('small').textContent = hasCoverage
          ? compass[Math.round(heading / 45) % 8] + ' · ' + range + ' m' + (camera.simulation ? ' · Simulated coverage' : '')
          : 'Coverage area unavailable · ' + details(camera);
        panel.hidden = false;
        refresh();
      },
      clear
    };
  }

  function render(map, cameras, leaflet = false) {
    if (!overlays.has(map)) overlays.set(map, overlayFor(map, leaflet));
    overlays.get(map).render(cameras);
  }

  window.CameraCoverage = {
    config, details, render,
    select: (map, camera, open, pin) => overlays.get(map)?.select(camera, open, pin),
    clear: map => overlays.get(map)?.clear()
  };
})();
