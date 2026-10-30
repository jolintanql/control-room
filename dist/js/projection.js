/* projection.js — "Live" position of a person. THERE IS NO TRACKER.
   The site guesses between the last TWO real reports that show movement (motion !== false):
   it draws a line between them and moves the marker along it.
     - While guessing: hollow marker, tag "PROJECTED".
     - It stops at the last real report and never keeps going: solid marker, tag "LAST CONFIRMED".
     - The two reports used are shown so anyone can check.
   Reports marked motion:false (e.g. a photo being enlarged) are shown and counted but NOT used: tag "NO MOVE". */
(function () {
  'use strict';
  var esc = U.esc;
  var DUR = 14000;       // ms to replay the segment from report A to report B
  var state = {};        // poiId -> { start, key }
  var markers = [];      // { m, poiId }

  function sightings(poiId) { return Store.where('sightings', function (s) { return s.poi_id === poiId; }); }
  function pairFor(poiId) { return Rules.movementPair(sightings(poiId)); }

  function keyOf(pair) { return (pair.from ? pair.from.id : '-') + '>' + (pair.to ? pair.to.id : '-'); }
  function info(poiId) {
    var pair = pairFor(poiId);
    var st = state[poiId], k = keyOf(pair);
    if (!st || st.key !== k) st = state[poiId] = { start: Date.now(), key: k };
    var f = (!pair.from || U.lessMotion()) ? 1 : Math.min(1, (Date.now() - st.start) / DUR);
    var all = sightings(poiId);
    return {
      pair: pair, f: f, pos: Rules.lerpPos(pair, f), confirmed: f >= 1,
      total: all.length, noMove: all.filter(function (s) { return s.motion === false; }).length
    };
  }
  function restart(poiId) { var p = pairFor(poiId); state[poiId] = { start: Date.now(), key: keyOf(p) }; }

  // The projected marker uses the same shared pin as everything else, so the join between a pin
  // and its label is identical here too. leafletIcon is the flat map's builder (js/pins.js).
  function iconFor(i) {
    return (window.Pins && Pins.leafletIcon)({ kind: 'projected', confirmed: i.confirmed, side: 'right' });
  }
  function tipFor(poiId, i) {
    var p = Store.get('pois', poiId) || {};
    var a = i.pair.from, b = i.pair.to;
    return '<b>' + esc(p.name || poiId) + '</b><br>' +
      (i.confirmed ? '<b>LAST CONFIRMED</b> — position of the last real report. Not moving further.' : '<b>PROJECTED</b> — a guess between two real reports. No tracker.') +
      '<br>From: ' + (a ? esc(a.id) + ' ' + U.hhmm(a.time_ms) + ' · ' + esc(a.source) : '—') +
      '<br>To: ' + (b ? esc(b.id) + ' ' + U.hhmm(b.time_ms) + ' · ' + esc(b.source) : '—') +
      '<br>' + i.total + ' reports, ' + i.noMove + ' NO MOVE (not used)';
  }

  // Returns a Leaflet marker that self-updates as the replay advances.
  function marker(poiId, iconFn) {
    if (poiId === 'POI-02') return null;
    var i = info(poiId);
    if (!i.pos) return null;
    var m = L.marker(i.pos, { icon: iconFor(i), zIndexOffset: 1000, interactive: true });
    m._projConfirmed = i.confirmed;
    m.bindTooltip(tipFor(poiId, i), { className: 'tip' });
    m.on('click', function () { Person.open(poiId); });
    markers.push({ m: m, poiId: poiId });
    return m;
  }

  // Text block shown in the report so the guess can be checked.
  function boxHtml(poiId) {
    var i = info(poiId), a = i.pair.from, b = i.pair.to;
    if (!b) return '<div class="empty">No reports yet.</div>';
    return '<div class="proj-box" data-proj="' + esc(poiId) + '" data-c="' + (i.confirmed ? '1' : '0') + '">' +
      '<div class="proj-state">' + (i.confirmed ? '<span class="badge live" style="background:var(--crimson-600)">LAST CONFIRMED</span>' : '<span class="badge proj">PROJECTED</span>') +
      '<span class="muted" data-proj-txt>' + (i.confirmed ? 'Stopped at the last real report.' : 'Guessing along the line between two reports — ' + Math.round(i.f * 100) + '%') + '</span></div>' +
      '<div class="proj-bar"><i data-proj-bar style="width:' + Math.round(i.f * 100) + '%"></i></div>' +
      '<div class="proj-pair">' +
      '<div><div class="muted">Report A (from)</div>' + (a ? '<b>' + esc(a.id) + '</b> ' + U.hhmm(a.time_ms) + '<br>' + esc(a.source) : 'Only one moving report — nothing to guess.') + '</div>' +
      '<div><div class="muted">Report B (to, last real)</div><b>' + esc(b.id) + '</b> ' + U.hhmm(b.time_ms) + '<br>' + esc(b.source) + '</div>' +
      '</div><div class="muted" style="margin-top:6px;font-size:.88em">There is no tracker. ' + i.total + ' reports in total; ' + i.noMove + ' tagged NO MOVE are counted but not used to guess movement.</div></div>';
  }

  function tick() {
    markers = markers.filter(function (x) { return !!x.m._map; });
    markers.forEach(function (x) {
      var i = info(x.poiId);
      if (!i.pos) return;
      x.m.setLatLng(i.pos);
      if (x.m._projConfirmed !== i.confirmed) {
        x.m._projConfirmed = i.confirmed;
        x.m.setIcon(iconFor(i));
      }
      if (x.m.getTooltip()) x.m.setTooltipContent(tipFor(x.poiId, i));
    });
    U.$$('[data-proj]').forEach(function (box) {
      var id = box.getAttribute('data-proj'), i = info(id);
      var bar = box.querySelector('[data-proj-bar]');
      if (bar) bar.style.width = Math.round(i.f * 100) + '%';
      var wasConfirmed = box.getAttribute('data-c') === '1';
      if (wasConfirmed !== i.confirmed) { box.outerHTML = boxHtml(id); return; }
      var t = box.querySelector('[data-proj-txt]');
      if (t && !i.confirmed) t.textContent = 'Guessing along the line between two reports — ' + Math.round(i.f * 100) + '%';
    });
    U.$$('[data-proj]').forEach(function (box) { box.setAttribute('data-c', info(box.getAttribute('data-proj')).confirmed ? '1' : '0'); });
  }
  setInterval(tick, 250);

  U.on('store:sightings', function (d) { if (d && d.row) restart(d.row.poi_id); });

  window.Projection = { info: info, marker: marker, boxHtml: boxHtml, restart: restart };
})();
