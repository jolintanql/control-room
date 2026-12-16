/* Persistent map reference layers shared by Map and Situation Picture. */
(function () {
  'use strict';

  const layers = [
    {id:'mrtlines', label:'MRT lines & stations', color:'#58C6FF'},
    {id:'parks', label:'Parks & reserves', color:'#65D49B', area:true},
    {id:'flyzones', label:'NParks drone restrictions', color:'#38AA72', area:true, outline:true},
    {id:'protectedzones', label:'Protected areas', color:'#F2A3FA', area:true}
  ];
  const mapStates = new WeakMap();
  const interchangeLabelZoom = 11;
  const stationLabelZoom = 13;
  const officialMap = 'https://www.onemap.gov.sg/droneQuery';

  function anyEnabled(on) {
    return layers.some(layer => !!on[layer.id]);
  }

  function controls(ctx, on) {
    const buttons = layers.map(layer =>
      '<button type="button" data-' + ctx + '-layer="' + layer.id + '" aria-pressed="' +
      !!on[layer.id] + '"><span class="reference-layer-swatch" aria-hidden="true" style="--layer-color:' +
      layer.color + '"></span>' + U.esc(layer.label) + '</button>'
    ).join('');
    return '<div class="ops-choice-chips ops-layer-chips">' + buttons + '</div>' +
      '';
  }

  function tooltip(feature, layer) {
    const {name, codes, stationCodes} = feature.properties;
    const code = stationCodes || codes;
    return U.esc(name || layer.label) + (code ? '<br><small>' + U.esc(code) + '</small>' : '');
  }

  function leafletOverlay(layer, map) {
    const stations = [];
    function bindStationLabel(shape, feature, named) {
      const {name, stationCodes} = feature.properties;
      const label = '<b>' + U.esc(name) + '</b>' +
        (stationCodes ? ' <span class="reference-station-code">' + U.esc(stationCodes) + '</span>' : '');
      shape.bindTooltip(label, {
        permanent:named, opacity:1, direction:'right', offset:[8, 0], className:'tip reference-station-label'
      });
    }
    const overlay = L.geoJSON(window.REFERENCE_OVERLAY_DATA[layer.id], {
      attribution:layer.area ? undefined : '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
      pointToLayer: function (feature, latlng) {
        return L.circleMarker(latlng, {
          pane:'reference-stations', radius: feature.properties.interchange ? 5 : 4,
          color:'#F4F9FF', weight:2.4, opacity:1, fillColor:'#182534', fillOpacity:1
        });
      },
      style: function (feature) {
        if (feature.geometry.type === 'Point') return {};
        return {
          color:feature.properties.color || layer.color,
          pane:layer.outline ? 'reference-drone' : layer.area ? 'reference-areas' : 'reference-rail',
          weight:layer.outline ? 2.4 : layer.area ? 1.5 : 3.6,
          opacity:layer.area && !layer.outline ? .82 : .95,
          fill:layer.area && !layer.outline,
          fillOpacity:.14,
          lineCap:'round', lineJoin:'round',
          dashArray:layer.outline ? '7 5' : undefined
        };
      },
      onEachFeature: function (feature, shape) {
        if (feature.geometry.type === 'Point') {
          stations.push([shape, feature]);
          return;
        }
        shape.bindTooltip(tooltip(feature, layer), {sticky:true, className:'tip'});
      }
    });
    if (stations.length) {
      let labelMode;
      function updateLabels() {
        const zoom = map.getZoom();
        const next = zoom >= stationLabelZoom ? 'all' : zoom >= interchangeLabelZoom ? 'interchanges' : 'hover';
        if (next === labelMode) return;
        labelMode = next;
        stations.forEach(([shape, feature]) => {
          shape.unbindTooltip();
          const named = labelMode === 'all' || (labelMode === 'interchanges' && feature.properties.interchange);
          bindStationLabel(shape, feature, named);
        });
      }
      overlay.on('add', () => { updateLabels(); map.on('zoomend', updateLabels); });
      overlay.on('remove', () => map.off('zoomend', updateLabels));
    }
    return overlay;
  }

  function renderLeaflet(map, on) {
    let rendered = mapStates.get(map);
    if (!rendered) {
      rendered = new Map();
      mapStates.set(map, rendered);
      ['reference-areas', 'reference-drone', 'reference-rail', 'reference-stations'].forEach((name, i) => {
        map.createPane(name).style.zIndex = 340 + i * 5;
      });
    }
    layers.forEach(layer => {
      if (on[layer.id] && !rendered.has(layer.id)) rendered.set(layer.id, leafletOverlay(layer, map));
      const overlay = rendered.get(layer.id);
      if (!overlay || map.hasLayer(overlay) === !!on[layer.id]) return;
      if (on[layer.id]) overlay.addTo(map).bringToBack();
      else overlay.remove();
    });
  }

  function addGLOverlay(map, layer, id, before) {
    if (!map.getSource(id)) {
      map.addSource(id, {type:'geojson', data:window.REFERENCE_OVERLAY_DATA[layer.id],
        ...(layer.area ? {} : {attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'})
      });
    }
    const edge = layer.area ? id + '-edge' : id;
    if (map.getLayer(edge)) return;
    if (layer.area && !layer.outline) {
      map.addLayer({id, type:'fill', source:id, paint:{
        'fill-color':layer.color, 'fill-opacity':.14
      }}, before);
    }
    const lineColor = layer.area ? layer.color : ['get', 'color'];
    map.addLayer({id:edge, type:'line', source:id,
      ...(layer.area ? {} : {filter:['==', ['geometry-type'], 'LineString']}),
      layout:{'line-join':'round', 'line-cap':'round'},
      paint:{'line-color':lineColor, 'line-width':layer.outline ? 2.4 : layer.area ? 1.5 : 3.6,
        'line-opacity':layer.area && !layer.outline ? .82 : .95,
        ...(layer.outline ? {'line-dasharray':[2.8, 2]} : {})
      }
    }, before);
    if (!layer.area) {
      const points = ['==', ['geometry-type'], 'Point'];
      map.addLayer({id:id + '-stations', type:'circle', source:id, filter:points,
        paint:{'circle-radius':['interpolate', ['linear'], ['zoom'], 11, 2.6, 15, 4.8],
          'circle-color':'#182534', 'circle-stroke-width':2.4, 'circle-stroke-color':'#F4F9FF'}
      }, before);
      const interchanges = ['==', ['get', 'interchange'], true];
      const light = document.documentElement.dataset.theme === 'light';
      const nameColor = light ? '#354a5c' : '#b9c8d5';
      const codeColor = light ? '#4f6373' : '#a5b4c2';
      function addStationLabels(suffix, filter, minzoom, size) {
        map.addLayer({id:id + suffix, type:'symbol', source:id, filter, minzoom,
          layout:{
            'text-field':['format', ['upcase',['get','name']], {}, ' ', {},
              ['coalesce',['get','stationCodes'],''], {'font-scale':.87,'text-color':codeColor}],
            'text-size':size, 'text-font':['Noto Sans Regular'], 'text-letter-spacing':.045,
            'text-variable-anchor':['right','left','top','bottom'], 'text-radial-offset':.7, 'text-padding':2
          },
          paint:{'text-color':nameColor, 'text-halo-color':nameColor, 'text-halo-width':.28}
        }, before);
      }
      addStationLabels('-labels', ['all', points, ['!', interchanges]], stationLabelZoom, 11);
      addStationLabels('-interchange-labels', ['all', points, interchanges], interchangeLabelZoom, 12);
    }
  }

  function renderGL(map, on) {
    const state = mapStates.get(map) || {};
    mapStates.set(map, state);
    state.on = on;
    if (!map.isStyleLoaded()) {
      if (!state.waiting) {
        state.waiting = true;
        map.once('idle', function () {
          state.waiting = false;
          renderGL(map, state.on);
        });
      }
      return;
    }
    const before = ['sg-anno-fill','mini-shape-area'].find(id => map.getLayer(id));
    const queryLayers = [];
    layers.forEach(layer => {
      const id = 'reference-' + layer.id;
      const renderedIds = layer.outline ? [id + '-edge'] : layer.area ? [id, id + '-edge'] :
        [id, id + '-stations', id + '-labels', id + '-interchange-labels'];
      if (on[layer.id]) {
        const insertBefore = layer.id === 'parks' && map.getLayer('reference-flyzones-edge') ?
          'reference-flyzones-edge' : layer.area && map.getLayer('reference-mrtlines') ? 'reference-mrtlines' : before;
        addGLOverlay(map, layer, id, insertBefore);
        queryLayers.push(...(layer.outline ? renderedIds : layer.area ? [id] : renderedIds.slice(0, 2)));
      }
      renderedIds.forEach(renderedId => {
        const visible = on[layer.id] ? 'visible' : 'none';
        if (map.getLayer(renderedId) && (map.getLayoutProperty(renderedId, 'visibility') || 'visible') !== visible) {
          map.setLayoutProperty(renderedId, 'visibility', visible);
        }
      });
    });
    state.queryLayers = queryLayers;
    if (!queryLayers.length) {
      state.popup?.remove();
      return;
    }
    if (state.popup) return;
    state.popup = new maplibregl.Popup({closeButton:false, closeOnClick:false, offset:10, className:'reference-layer-tooltip'});
    map.on('mousemove', function (e) {
      const active = state.queryLayers.filter(id => map.getLayer(id));
      if (!active.length) return;
      const p = e.point;
      const hits = map.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], {layers:active});
      const feature = hits.find(hit => hit.geometry.type === 'Point') || hits[0];
      if (feature) state.popup.setLngLat(e.lngLat).setHTML(tooltip(feature, {label:''})).addTo(map);
      else state.popup.remove();
    });
    map.getCanvas().addEventListener('mouseleave', () => state.popup.remove());
    map.on('movestart', () => state.popup.remove());
  }

  window.ReferenceOverlays = {layers, anyEnabled, controls, renderGL, renderLeaflet};
})();
