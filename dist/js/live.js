/* live.js — the "live" feel. Every 15 seconds new demo events are generated:
   new calls, intel updates, person updates, and (occasionally) a new real report (sighting).
   These generated rows are kept in memory only (not saved), and are clearly demo data.
   Units that are searching drift slightly — unless the user asked for less motion. */
(function () {
  'use strict';
  var TICK_MS = 15000;
  var n = 0;

  var CALL_LINES = {
    'INC-0412': ['Think I saw a man with blue tote bag near Boon Keng MRT.', 'Man with limp walked past the coffee shop, black T-shirt.', 'Someone threw a grey hoodie into the bin at block 65.', 'Man asking about pawn shops, looked nervous.'],
    'INC-0415': ['Old uncle sitting alone at the bus interchange, looks lost.', 'Elderly man in slippers walking slowly along Lor 6.', 'Uncle with hearing aid asking for directions in Hokkien.'],
    'INC-0419': ['White MPV parked with front damage at multi-storey carpark.', 'Saw MPV speeding onto AYE.'],
    'INC-0421': ['Is the station closed? Lots of police at Exit H.', 'Man in cap watching the cordon from across the road.']
  };
  var INTEL_LINES = {
    'INC-0412': ['K9-2 still on scent, heading towards Kallang Bahru.', 'MRT staff checked Boon Keng platform — nothing found.', 'Shop owner confirms 3 trays taken, about $40,000.'],
    'INC-0415': ['Bus interchange staff asked to look out.', 'K9-4 arrived at Lor 4 and picked up scent.', 'Daughter on her way to the stall with recent photo.'],
    'INC-0419': ['Hospital: victim stable but serious.', 'LTA records: plate SLK 4821 D registered to rental firm.'],
    'INC-0421': ['Specialist team 2 minutes away.', 'Bag X-ray scheduled.', 'Station operator diverting passengers to Exit J.']
  };
  // next real reports for POI-01 (heading north) — added one at a time
  var NEXT_SIGHT = {
    'POI-01': [
      { lat: 1.31840, lng: 103.86580, source: 'Resident (live)', note: 'Seen near block 65 Kallang Bahru', motion: true },
      { lat: 1.31840, lng: 103.86580, source: 'Phone photo enlarged', note: 'Photo enlarged — not a new sighting', motion: false },
      { lat: 1.31990, lng: 103.86300, source: 'MB-07 (Cpl Teo)', note: 'Possible — man with limp, Boon Keng Rd', motion: true }
    ],
    'POI-02': [
      { lat: 1.33270, lng: 103.84720, source: 'Interchange staff (live)', note: 'Possible — sitting at berth 6', motion: true }
    ]
  };
  var sightIdx = { 'POI-01': 0, 'POI-02': 0 };
  var caller = ['CP-02', 'CP-04', 'CP-06', 'CP-09'];

  function pick(a) { return a[Math.random() * a.length | 0]; }
  function jitter(v, d) { return v + (Math.random() - 0.5) * d; }

  function tick() {
    n++;
    var cases = Store.where('incidents', function(inc){return Rules.isSerious(inc)&&!inc.simulation;});
    if (!cases.length) return;
    var inc = cases[n % cases.length];
    // new call (most ticks)
    if (CALL_LINES[inc.id] && Math.random() < 0.8) {
      Store.insert('calls', {
        id: 'CALL-L' + Date.now().toString(36).toUpperCase(), incident_id: inc.id, caller_profile_id: pick(caller),
        lat: jitter(inc.lat, 0.012), lng: jitter(inc.lng, 0.012), time: new Date().toISOString(), duration_s: 30 + (Math.random() * 120 | 0),
        text: pick(CALL_LINES[inc.id])
      }, true);
    }
    // intel update
    var inc2 = pick(cases);
    if (INTEL_LINES[inc2.id]) {
      Store.insert('intel_log', { incident_id: inc2.id, time: new Date().toISOString(), kind: pick(['Unit', 'Intel', 'Public', 'Ops']), text: pick(INTEL_LINES[inc2.id]) }, true);
    }
    // person updates + occasional new real report
    if (n % 3 === 0) {
      Object.keys(NEXT_SIGHT).forEach(function (pid) {
        var owner=Store.get('pois',pid),linked=owner&&Store.get('incidents',owner.incident_id);if(linked&&linked.simulation)return;
        var list = NEXT_SIGHT[pid], i = sightIdx[pid];
        if (i >= list.length) return;
        var s = list[i]; sightIdx[pid]++;
        var poi = Store.get('pois', pid);
        Store.insert('sightings', { id: 'S-L' + Date.now().toString(36).toUpperCase() + i, poi_id: pid, incident_id: poi.incident_id,
          lat: s.lat, lng: s.lng, time: new Date().toISOString(), source: s.source, motion: s.motion, note: s.motion === false ? s.note : 'Possible sighting: ' + s.note, verification: s.motion === false ? 'Image review' : 'Unverified' }, true);
        Store.insert('poi_reports', { poi_id: pid, time: new Date().toISOString(), author: 'Live', text: s.note + ' (' + s.source + ')' + (s.motion ? '' : ' — NO MOVE') }, true);
      });
    }
    // unit drift
    if (!U.lessMotion()) {
      Store.where('units', function (u) { return u.status === 'Searching' || u.status === 'En route'; }).forEach(function (u) {
        Store.update('units', u.id, { lat: jitter(u.lat, 0.0012), lng: jitter(u.lng, 0.0012) }, true);
      });
    }
    U.emit('live');
  }

  var timer = null;
  function start() { if (timer) return; timer = setInterval(tick, TICK_MS); }
  function now() { tick(); }

  window.Live = { start: start, tickNow: now, TICK_MS: TICK_MS };
})();
