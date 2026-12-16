(function () {
  'use strict';

  const source = 'https://data.gov.sg/datasets/d_6cdb6b405b25aaaacbaf7689bcc6fae0/view';
  const {timestamp, cameras} = window.LTA_TRAFFIC_CAMERAS;
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Singapore', day:'numeric', month:'short', year:'numeric'
  }).format(new Date(timestamp));
  const handles = new WeakMap();
  function attribution() {
    return '<a href="' + source + '" target="_blank" rel="noopener noreferrer">LTA via data.gov.sg</a>';
  }

  function note() {
    return '<p class="ops-source-note">' + cameras.length + ' public camera locations from ' + attribution() +
      ' · ' + U.esc(date) + ' snapshot.</p>';
  }

  function title(camera) { return 'LTA traffic camera ' + camera.id + ' · Feed unknown'; }

  function details(camera) {
    return '<strong>' + U.esc(title(camera)) + '</strong>' +
      '<div class="lta-camera-source">' + attribution() + ' · ' + U.esc(date) + ' snapshot</div>' +
      '<small>Viewing angle and range unavailable from LTA.</small>';
  }

  function renderLeaflet(map, enabled) {
    let group = handles.get(map);
    if (!group && enabled) {
      group = L.layerGroup(cameras.map(camera => {
        const marker = L.marker([camera.lat, camera.lng], {
          icon:Pins.leafletIcon({kind:'camera'}),
          title:title(camera), alt:title(camera), zIndexOffset:920
        }).bindPopup(() => details(camera), {className:'lta-camera-popup', offset:[0,-12]});
        return marker;
      }));
      handles.set(map, group);
    }
    if (group && enabled && !map.hasLayer(group)) group.addTo(map);
    if (group && !enabled && map.hasLayer(group)) group.remove();
  }

  function renderGL(map, enabled) {
    if (!enabled) {
      const entries = handles.get(map);
      if (!entries) return;
      entries.forEach(({marker,popup}) => { popup.remove(); marker.remove(); });
      handles.delete(map);
      return;
    }
    if (handles.has(map)) return;
    const entries = cameras.map(camera => {
      const popup = new maplibregl.Popup({className:'lta-camera-popup', offset:17});
      let marker;
      function open() {
        if (popup.isOpen()) popup.remove();
        else popup.setLngLat([camera.lng,camera.lat]).setHTML(details(camera)).addTo(map);
      }
      marker = Pins.make(map, {kind:'camera', lat:camera.lat, lng:camera.lng, title:title(camera), click:open});
      const el = marker.getElement();
      el.tabIndex = 0;
      el.setAttribute('role','button');
      el.setAttribute('aria-label',title(camera));
      el.addEventListener('keydown',function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          open();
        }
      });
      return {marker,popup};
    });
    handles.set(map, entries);
  }

  window.LTATrafficCameras = {note, renderLeaflet, renderGL};
})();
