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

  var ARC_ROOT = 'https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/';
  var arc = U.lsGet('arcgis.basemap', {});
  var activeArcGIS = false;
  var request = 0;

  function arcGISURL(theme, key, path) {
    return ARC_ROOT + (theme === 'dark' ? 'dark-gray' : 'light-gray') + '/static' + path + '?token=' + encodeURIComponent(key);
  }

  function attribution(theme) {
    return '&copy; <a href="https://www.esri.com/en-us/legal/terms/data-attributions">Esri</a>' +
      (arc[theme] ? ' · ' + U.esc(arc[theme]) : '');
  }

  function arcGISStyle(theme) {
    return {
      version:8,
      glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources:{arcgis:{type:'raster', tiles:[arcGISURL(theme, arc.key, '/tile/{z}/{y}/{x}')],
        tileSize:256, maxzoom:19, attribution:attribution(theme)}},
      layers:[{id:'arcgis-base',type:'raster',source:'arcgis'}]
    };
  }

  function isArcGIS() { return activeArcGIS; }

  function controls() {
    return '<div class="basemap-choice"><span class="basemap-choice-label">Basemap</span>' +
      '<div class="ops-choice-chips" role="group" aria-label="Basemap">' +
      '<button type="button" data-basemap-choice="current" aria-pressed="' + !activeArcGIS + '">Current map</button>' +
      '<button type="button" data-basemap-choice="arcgis" aria-pressed="' + activeArcGIS + '">ArcGIS</button>' +
      '<button type="button" class="basemap-config" data-arcgis-config' + (arc.key ? '' : ' hidden') + '>ArcGIS settings</button>' +
      '</div></div>';
  }

  function selectArcGIS(value) {
    if (activeArcGIS !== value) {
      activeArcGIS = value;
      U.lsSet('arcgis.basemap.active', value);
      U.emit('basemap:choice');
    }
    U.$$('[data-basemap-choice]').forEach(function (button) {
      button.setAttribute('aria-pressed', String((button.dataset.basemapChoice === 'arcgis') === value));
    });
    U.$$('[data-arcgis-config]').forEach(function (button) { button.hidden = !arc.key; });
  }

  function fallbackArcGIS() {
    if (!activeArcGIS) return;
    selectArcGIS(false);
    UI.toast('ArcGIS tiles could not load. Switched to Current map.');
  }

  async function verifyArcGIS(key) {
    var theme = UI.theme() === 'dark' ? 'dark' : 'light';
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 8000);
    try {
      var response = await fetch(arcGISURL(theme, key, '') + '&f=json', {signal:controller.signal});
      var metadata = await response.json();
      if (!response.ok || metadata.error || !metadata.tileInfo) throw new Error('Invalid basemap access');
      var tile = await fetch(arcGISURL(theme, key, '/tile/10/508/807'), {signal:controller.signal});
      if (!tile.ok || !(tile.headers.get('content-type') || '').startsWith('image/')) throw new Error('Invalid tile access');
      await tile.arrayBuffer();
      return {theme:theme, copyright:metadata.copyrightText || ''};
    } finally {
      clearTimeout(timer);
    }
  }

  async function connectArcGIS(key, dialog) {
    var attempt = ++request;
    var result;
    try {
      result = await verifyArcGIS(key);
    } catch (error) {
      if (attempt !== request) return;
      var message = 'ArcGIS could not load. Check the Static Basemap Tiles permission and site restriction, then try again.';
      if (dialog && dialog.el.isConnected) {
        dialog.el.querySelector('[data-arcgis-status]').textContent = message;
        dialog.el.querySelector('[data-arcgis-connect]').disabled = false;
      } else {
        UI.toast(message);
        arcGISSettings();
      }
      return;
    }
    if (attempt !== request || (dialog && !dialog.el.isConnected)) return;
    var refresh = activeArcGIS && arc.key !== key;
    arc = Object.assign(arc.key === key ? arc : {}, {key:key, [result.theme]:result.copyright});
    U.lsSet('arcgis.basemap', arc);
    selectArcGIS(true);
    if (refresh) U.emit('basemap:choice');
    if (dialog) dialog.close();
  }

  function arcGISSettings() {
    var dialog = UI.dialog({
      title:'ArcGIS basemap', icon:'map', size:'mid',
      body:'<p>Enter an ArcGIS API key with Static Basemap Tiles access. Restrict it to this site. The key is saved in this browser.</p>' +
        '<div class="field"><label for="arcgis-basemap-key">ArcGIS API key</label><input id="arcgis-basemap-key" type="password" autocomplete="off" spellcheck="false"></div>' +
        '<p data-arcgis-status role="status"></p>',
      foot:'<button class="btn" data-arcgis-cancel>Cancel</button><button class="btn primary" data-arcgis-connect>Connect</button>'
    });
    var input = dialog.el.querySelector('#arcgis-basemap-key');
    var status = dialog.el.querySelector('[data-arcgis-status]');
    var connect = dialog.el.querySelector('[data-arcgis-connect]');
    dialog.el.querySelector('[data-arcgis-cancel]').onclick = function () { dialog.close(); };
    connect.onclick = function () {
      var key = input.value.trim();
      if (!key) { status.textContent = 'Enter your ArcGIS API key.'; input.focus(); return; }
      connect.disabled = true;
      status.textContent = 'Checking ArcGIS access…';
      connectArcGIS(key, dialog);
    };
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); connect.click(); }
    });
    input.focus();
  }

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-arcgis-config]')) { arcGISSettings(); return; }
    var button = event.target.closest('[data-basemap-choice]');
    if (!button) return;
    if (button.dataset.basemapChoice === 'current') { request++; selectArcGIS(false); return; }
    if (!activeArcGIS) {
      if (arc.key) connectArcGIS(arc.key);
      else arcGISSettings();
    }
  });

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
      var c = config(), p = provider(), theme = UI.theme() === 'dark' ? 'dark' : 'light';
      function loadProvider(selected) {
        var errs = 0, loads = 0;
        var url = selected ? selected[theme].replace('{key}', encodeURIComponent(c.key || '')) : arcGISURL(theme, arc.key, '/tile/{z}/{y}/{x}');
        var candidate = L.tileLayer(url, {maxZoom:19, attribution:selected ? selected.attr : attribution(theme),
          updateWhenIdle:true, className:selected && selected.keyless ? 'keyfree-street-tiles' : ''});
        layer = candidate;
        candidate.on('tileload', function () {
          if (current !== generation || layer !== candidate) return;
          loads++; onState({ state: 'ok' });
        });
        candidate.on('tileerror', function () {
          if (current !== generation || layer !== candidate) return;
          errs++;
          if (errs >= 4 && loads === 0) {
            if (!selected) fallbackArcGIS();
            else if (!selected.keyless) { map.removeLayer(candidate); loadProvider(PROVIDERS[0]); }
            else onState({ state: 'error', msg: 'The street map could not load. Check your connection or try the 3D view.' });
          }
        });
        onState({ state: 'loading' });
        candidate.addTo(map);
      }
      loadProvider(activeArcGIS ? null : p);
    }
    build();
    U.on('theme', build);
    U.on('basemap', build);
    U.on('basemap:choice', build);
    return { rebuild: build };
  }

  window.Basemap = { providers: function () { return PROVIDERS; }, config: config, setConfig: setConfig, attach: attach, provider: provider,
    controls:controls, isArcGIS:isArcGIS, arcGISStyle:arcGISStyle, fallbackArcGIS:fallbackArcGIS };
})();
