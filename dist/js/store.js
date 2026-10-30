/* store.js — data layer.
   1) Tries the built-in table API at "tables/<name>".
   2) If that is not available, falls back to the seed files + this browser's localStorage.
   The site works either way.

   Seeding is APPEND-ONLY: if the API is reachable but a seed row is missing, it is added.
   Nothing is ever deleted or replaced by seeding.

   Two separate data stores exist and never sync: the preview data (editor) and the live data
   (published site). If the live site looks empty, the data is not lost — use DATA > Export JSON
   in one place and DATA > Import JSON in the other. Do not rebuild the database. */
(function () {
  'use strict';

  var TABLES = ['incidents', 'units', 'calls', 'bodycams', 'divisions', 'intel_log', 'annotations',
    'ops_actions', 'deployments', 'caller_profiles', 'sightings', 'traffic_cameras', 'pois',
    'poi_potential', 'poi_images', 'poi_reports', 'identity_candidates', 'identity_probes',
    'identity_features', 'identifications'];

  var TIME_FIELDS = ['reported_at', 'time', 'started_at', 'taken_at', 'created_at', 'assigned_at', 'eta', 'decided_at', 'last_hit'];
  var JSON_FIELDS = ['geom', 'features', 'clothing', 'incident_ids', 'features_match', 'remarks', 'record_history', 'voi','route_waypoints','potential_route','report_form'];

  var db = {};
  var mode = 'local';        // 'api' or 'local'
  var apiNote = '';

  function listValue(value){
    if(Array.isArray(value))return value;
    if(typeof value==='string'){var text=value.trim();if(!text)return [];try{var parsed=JSON.parse(text);if(Array.isArray(parsed))return parsed;}catch(e){}return [value];}
    return [];
  }
  function hydrate(row) {
    var scenario=window.SCENARIO_ROWS&&window.SCENARIO_ROWS[row.id];
    if(scenario&&row.scenario_revision!==scenario.scenario_revision)Object.assign(row,clone(scenario));
    ['summary','caption','text','action','name','custody_note','author','decided_by'].forEach(function(key){
      if(typeof row[key]!=='string')return;
      row[key]=row[key].replace(/^Fictional demo: /,'').replace(/\. Synthetic demo image\./g,'.').replace(/, synthetic demo image\./g,'.').replace(/ \(fictional\)/g,'').replace(/ \(demo(?:, no login)?\)/g,'').replace(/Demo custody conflict: recorded in custody/g,'Recorded in custody').replace(/Demo record: not in custody/g,'Not in custody').replace(/ This is a recorded demo assignment, not a live dispatch integration\./g,'').replace(/No candidate confirmed by demo\./g,'No candidate confirmed.');
    });
    if(typeof row.ref==='string')row.ref=row.ref.replace(/^DEMO-/,'REF-');
    // Older saved demo image rows predate the bundled photo sources.
    // Fill missing sources only; preserve supplied/uploaded image URLs.
    if(row.poi_id&&!row.src&&window.SEED){
      var image=(SEED.poi_images||[]).filter(function(i){return i.id===row.id;})[0];
      if(image&&image.src)row.src=image.src;
    }
    JSON_FIELDS.forEach(function (f) {
      if (typeof row[f] === 'string' && /^[\[{]/.test(row[f])) {
        try { row[f] = JSON.parse(row[f]); } catch (e) {}
      }
    });
    ['features','clothing','remarks','features_match'].forEach(function(f){if(row[f]!=null)row[f]=listValue(row[f]);});
    TIME_FIELDS.forEach(function (f) {
      if (row[f] != null) row[f + '_ms'] = U.parseT(row[f]);
    });
    if (row.motion === 'false') row.motion = false;
    if (row.motion === 'true') row.motion = true;
    return row;
  }
  function clean(row) {
    // strip computed + system fields before sending
    var out = {};
    Object.keys(row).forEach(function (k) {
      if (/_ms$/.test(k) || k.charAt(0) === '_' || k === 'gs_project_id' || k === 'gs_table_name') return;
      out[k] = row[k];
    });
    return out;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- local overlay ----------
  function localOverlay(table) { return U.lsGet('db.' + table, { put: {}, del: {} }); }
  function saveOverlay(table, ov) { U.lsSet('db.' + table, ov); }

  function loadLocal() {
    TABLES.forEach(function (t) {
      var rows = clone((window.SEED && window.SEED[t]) || []);
      var ov = localOverlay(t);
      var byId = {};
      rows.forEach(function (r) { byId[r.id] = r; });
      Object.keys(ov.put).forEach(function (id) { byId[id] = ov.put[id]; });
      Object.keys(ov.del).forEach(function (id) { delete byId[id]; });
      db[t] = Object.keys(byId).filter(function(id){return !window.SCENARIO_REMOVED||(SCENARIO_REMOVED[t]||[]).indexOf(id)<0;}).map(function (id) { return hydrate(byId[id]); });
    });
  }

  // ---------- API ----------
  function fetchJSON(url, opts, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, ms || 4000);
      try {
        fetch(url, opts).then(function (r) {
          if (done) return;
          done = true; clearTimeout(timer);
          if (!r.ok) return reject(new Error('HTTP ' + r.status));
          var ct = r.headers.get('content-type') || '';
          if (ct.indexOf('json') === -1) return reject(new Error('not json'));
          return r.json().then(resolve, reject);
        }, function (e) { if (!done) { done = true; clearTimeout(timer); reject(e); } });
      } catch (e) { done = true; clearTimeout(timer); reject(e); }
    });
  }

  function apiList(table) {
    return fetchJSON('tables/' + table + '?page=1&limit=1000', { method: 'GET' }, 4000).then(function (j) {
      if (!j || !Array.isArray(j.data)) throw new Error('bad shape');
      return j.data;
    });
  }
  function apiSend(method, table, row) {
    if (mode !== 'api') return Promise.resolve();
    var url = 'tables/' + table + (method === 'POST' ? '' : '/' + encodeURIComponent(row.id));
    var body = method === 'DELETE' ? undefined : JSON.stringify(serial(clean(row)));
    return fetchJSON(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body }, 6000)
      .catch(function (e) { console.warn('[store] ' + method + ' ' + table + ' failed:', e.message); });
  }
  function serial(row) {
    var out = {};
    Object.keys(row).forEach(function (k) {
      var v = row[k];
      out[k] = (v && typeof v === 'object' && JSON_FIELDS.indexOf(k) !== -1) ? JSON.stringify(v) : v;
    });
    return out;
  }

  function loadApi() {
    return apiList('incidents').then(function () {
      mode = 'api';
      return Promise.all(TABLES.map(function (t) {
        return apiList(t).then(function (rows) {
          var have = {};
          rows.forEach(function (r) { have[r.id] = true; });
          var seed = (window.SEED && window.SEED[t]) || [];
          var missing = seed.filter(function (r) { return !have[r.id]; });
          // Append-only seeding: add what is missing, never delete or replace.
          missing.forEach(function (r) { apiSend('POST', t, r); });
          db[t] = rows.concat(clone(missing)).filter(function(r){return !window.SCENARIO_REMOVED||(SCENARIO_REMOVED[t]||[]).indexOf(r.id)<0;}).map(hydrate);
        }).catch(function () {
          db[t] = clone((window.SEED && window.SEED[t]) || []).map(hydrate);
        });
      }));
    });
  }

  var ready = loadApi().then(function () {
    apiNote = 'Table API connected (tables/...).';
  }).catch(function (e) {
    mode = 'local';
    apiNote = 'Table API not available (' + e.message + '). Using seed data + this browser only.';
    loadLocal();
  });

  // Clear linked browser records too, so saved edits cannot restore removed data.
  ready=ready.then(function(){
    var cleared=(window.CLEARED_INCIDENTS||[]).filter(function(id){var row=(db.incidents||[]).filter(function(r){return r.id===id;})[0];return !row||!row.report_form;}),pois={},removedImages={};
    (db.pois||[]).forEach(function(p){if(cleared.indexOf(p.incident_id)>=0)pois[p.id]=true;});
    TABLES.forEach(function(t){
      db[t]=(db[t]||[]).filter(function(r){
        var remove=cleared.indexOf(r.incident_id)>=0||!!pois[r.poi_id];
        if(remove){persistLocal(t,r,true);if(t==='poi_images')removedImages[r.id]=true;}
        return !remove;
      });
      if(mode==='local'){
        var ov=localOverlay(t);
        Object.keys(ov.put).forEach(function(id){var r=ov.put[id];if(cleared.indexOf(r.incident_id)>=0||pois[r.poi_id]){delete ov.put[id];ov.del[id]=1;}});
        (window.SCENARIO_REMOVED&&SCENARIO_REMOVED[t]||[]).forEach(function(id){delete ov.put[id];ov.del[id]=1;});
        saveOverlay(t,ov);
      }
    });
    cleared.forEach(function(id){
      var seed=(window.SEED.incidents||[]).filter(function(i){return i.id===id;})[0];if(!seed)return;
      var existing=(db.incidents||[]).findIndex(function(i){return i.id===id;});
      if(existing>=0&&db.incidents[existing].report_form)return;
      var row=hydrate(clone(seed));
      if(existing>=0)db.incidents[existing]=row;else(db.incidents=db.incidents||[]).push(row);
      persistLocal('incidents',row,false);
    });
    Object.keys(removedImages).forEach(function(id){U.lsSet('footageNote.'+id,'');});
    if(cleared.indexOf(U.lsGet('sitCase',null))>=0)U.lsSet('sitCase',null);
  });

  // ---------- public ----------
  function all(t) { return db[t] || []; }
  function get(t, id) { var l = all(t); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function poiForIncident(inc){
    if(!inc)return null;
    var linked=inc.poi_id&&get('pois',inc.poi_id);if(linked)return linked;
    return where('pois',function(p){return p.incident_id===inc.id;})[0]||null;
  }
  function where(t, fn) { return all(t).filter(fn); }

  function persistLocal(t, row, del) {
    if (mode === 'api') return;
    var ov = localOverlay(t);
    if (del) { ov.del[row.id] = 1; delete ov.put[row.id]; }
    else { ov.put[row.id] = clean(row); delete ov.del[row.id]; }
    saveOverlay(t, ov);
  }

  // ephemeral = true: live-generated demo rows kept in memory only (not saved).
  function insert(t, row, ephemeral) {
    if (!row.id) row.id = U.uid(t.slice(0, 3).toUpperCase());
    hydrate(row);
    if (ephemeral) row._live = true;
    (db[t] = db[t] || []).push(row);
    if (!ephemeral) { persistLocal(t, row); apiSend('POST', t, row); }
    U.emit('store:' + t, { op: 'insert', row: row });
    return row;
  }
  function update(t, id, patch, quiet) {
    var r = get(t, id);
    if (!r) return null;
    Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
    hydrate(r);
    if (!quiet) { persistLocal(t, r); apiSend('PUT', t, r); }
    U.emit('store:' + t, { op: 'update', row: r });
    return r;
  }
  function remove(t, id) {
    var l = all(t), r = get(t, id);
    if (!r) return;
    db[t] = l.filter(function (x) { return x.id !== id; });
    persistLocal(t, r, true);
    apiSend('DELETE', t, r);
    U.emit('store:' + t, { op: 'remove', row: r });
  }

  // Export everything (to copy preview data <-> live data). Import appends; never deletes.
  function exportAll() {
    var out = { exported_at: new Date().toISOString(), tables: {} };
    TABLES.forEach(function (t) { out.tables[t] = all(t).map(clean); });
    return out;
  }
  function importAll(obj) {
    var added = 0;
    if (!obj || !obj.tables) throw new Error('Not a data export file.');
    TABLES.forEach(function (t) {
      (obj.tables[t] || []).forEach(function (r) {
        if (!r.id || get(t, r.id)) return;   // append only
        insert(t, r); added++;
      });
    });
    return added;
  }

  window.Store = {
    ready: ready, listValue:listValue, poiForIncident:poiForIncident, all: all, get: get, where: where, insert: insert, update: update, remove: remove,
    exportAll: exportAll, importAll: importAll, TABLES: TABLES,
    mode: function () { return mode; }, note: function () { return apiNote; }
  };
})();
