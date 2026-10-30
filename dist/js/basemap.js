/* basemap.js: key-free OpenStreetMap raster tiles, with optional keyed providers. */
(function () {
  'use strict';

  var PROVIDERS = [
    { id: 'osm', name: 'OpenStreetMap (no key)', keyless: true,
      light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      dark: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' },
    { id: 'maptiler', name: 'MapTiler (free key)',
      light: 'https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key={key}',
      dark: 'https://api.maptiler.com/maps/streets-v2-dark/256/{z}/{x}/{y}.png?key={key}',
      attr: '&copy; MapTiler &copy; OpenStreetMap contributors' },
    { id: 'stadia', name: 'Stadia Maps (free key)',
      light: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png?api_key={key}',
      dark: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png?api_key={key}',
      attr: '&copy; Stadia Maps &copy; OpenMapTiles &copy; OpenStreetMap contributors' },
    { id: 'thunderforest', name: 'Thunderforest (free key)',
      light: 'https://tile.thunderforest.com/atlas/{z}/{x}/{y}.png?apikey={key}',
      dark: 'https://tile.thunderforest.com/transport-dark/{z}/{x}/{y}.png?apikey={key}',
      attr: '&copy; Thunderforest &copy; OpenStreetMap contributors' }
  ];

  function config() {
    var c = U.lsGet('basemap', null);
    if (!c && window.SITE_CONFIG && window.SITE_CONFIG.basemap) c = window.SITE_CONFIG.basemap;
    if (!c || !String(c.key || '').trim()) return { provider: 'osm', key: '' };
    return c;
  }
  function setConfig(c) { U.lsSet('basemap', c); U.emit('basemap'); }
  function provider() {
    var c = config();
    for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === c.provider) return PROVIDERS[i];
    return PROVIDERS[0];
  }

  /* Attach a basemap to a Leaflet map. Calls onState({state, msg}) with
     state: 'nokey' | 'ok' | 'error'. Re-run on theme/key change. */
  function attach(map, onState) {
    var layer = null, generation = 0;
    function build() {
      var current = ++generation;
      if (layer) { map.removeLayer(layer); layer = null; }
      var c = config(), p = provider();
      function loadProvider(selected) {
        var errs = 0, loads = 0;
        var url = selected[UI.theme() === 'dark' ? 'dark' : 'light'].replace('{key}', encodeURIComponent(c.key || ''));
        var candidate = L.tileLayer(url, { maxZoom: 19, attribution: selected.attr, updateWhenIdle: true, className: selected.keyless ? 'keyfree-street-tiles' : '' });
        layer = candidate;
        candidate.on('tileload', function () {
          if (current !== generation || layer !== candidate) return;
          loads++; onState({ state: 'ok' });
        });
        candidate.on('tileerror', function () {
          if (current !== generation || layer !== candidate) return;
          errs++;
          if (errs >= 4 && loads === 0) {
            if (!selected.keyless) { map.removeLayer(candidate); loadProvider(PROVIDERS[0]); }
            else onState({ state: 'error', msg: 'The street map could not load. Check your connection or try the 3D view.' });
          }
        });
        onState({ state: 'loading' });
        candidate.addTo(map);
      }
      loadProvider(p);
    }
    build();
    U.on('theme', build);
    U.on('basemap', build);
    return { rebuild: build };
  }

  window.Basemap = { providers: function () { return PROVIDERS; }, config: config, setConfig: setConfig, attach: attach, provider: provider };
})();
