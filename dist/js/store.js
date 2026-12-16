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
    'identity_features', 'identifications', 'incident_images'];

  var TIME_FIELDS = ['reported_at', 'time', 'started_at', 'taken_at', 'created_at', 'updated_at', 'assigned_at', 'dispatched_at', 'acknowledged_at', 'ack_at', 'arrived_at', 'at_scene_at', 'engaged_at', 'engagement_ended_at', 'released_at', 'returned_at', 'eta', 'decided_at', 'last_hit'];
  var JSON_FIELDS = ['geom', 'features', 'clothing', 'incident_ids', 'features_match', 'remarks', 'record_history', 'voi','route_waypoints','potential_route','report_form','expected_resource_types','sudden_rush_requirements','sudden_rush'];

  var db = {};
  var mode = 'local';        // 'api' or 'local'
  var apiNote = '';

  function listValue(value){
    if(Array.isArray(value))return value;
    if(typeof value==='string'){var text=value.trim();if(!text)return [];try{var parsed=JSON.parse(text);if(Array.isArray(parsed))return parsed;}catch(e){}return [value];}
    return [];
  }
  function hydrate(row) {
    if(row.id==='DEMO-CAND-2-0'&&row.training_ic==='DEMO-IC-9000'){
      var record=window.SEED.identity_candidates.find(function(candidate){return candidate.id===row.id;});
      if(record)row.training_ic=record.training_ic;
    }
    var scenario=window.SCENARIO_ROWS&&window.SCENARIO_ROWS[row.id];
    if(scenario&&row.scenario_revision!==scenario.scenario_revision)Object.assign(row,clone(scenario));
    ['status','deployment_status'].forEach(function(key){
      if(/^on scene$/i.test(row[key]))row[key]='At scene';
      if(/^pursuit check$/i.test(row[key]))row[key]='Engaged';
    });
    if(scenario&&typeof row.description==='string'&&row.description.replace(/\bESP\b/g,'UDS')===scenario.description)row.description=scenario.description;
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
    if(!row.incident_id && window.DEMO_RESOURCE_ASSIGNMENTS?.[row.id])row.incident_id=window.DEMO_RESOURCE_ASSIGNMENTS[row.id];
    if(row.callsign==='K9-G71'&&row.incident_id==='INC-0425')row.incident_id='INC-0426';
    if(row.id==='INC-0425'&&window.DEMO_RUSH_0425){
      if(row.title==='Serious road collision'){
        const seed=SEED.incidents.find(incident=>incident.id===row.id);
        Object.assign(row,{title:seed.title,type:seed.type,summary:seed.summary});
      }
      if(!Object.hasOwn(row,'sudden_rush') || row.sudden_rush?.type==='Traffic incident response'){
        row.sudden_rush=clone(DEMO_RUSH_0425);
      }
    }
    if(row.incident_id==='INC-0425'&&row.text==='Motorcycle and car collision.'){
      row.text='A large group is fighting. Two people appear injured.';
    }
    var demoRush=window.DEMO_RUSH_0424;
    if(demoRush&&row.id==='INC-0424'&&!Object.hasOwn(row,'sudden_rush')){
      row.sudden_rush=clone(demoRush.plan);
    }
    if(demoRush&&row.id===demoRush.assignment.id&&row.incident_id==='INC-0424'&&!Object.hasOwn(row,'sudden_rush_id')){
      ['sudden_rush_id','slot_number','division','role'].forEach(function(field){
        row[field]=row[field]??demoRush.assignment[field];
      });
    }
    var demoDispatch=window.DEMO_DISPATCH_TIMES?.[row.id];
    if(demoDispatch&&demoDispatch.incidentId===row.incident_id&&
      row.dispatch_timing_seed_revision!==demoDispatch.patch.dispatch_timing_seed_revision){
      Object.assign(row,demoDispatch.patch);
    }
    TIME_FIELDS.forEach(function (f) {
      if (row[f] != null) row[f + '_ms'] = U.parseT(row[f]);
    });
    if(row.id==='INC-0423'){
      var point=row.report_form&&row.report_form.positions&&row.report_form.positions.location;
      row.lat=validLocation(point)?point.lat:null;
      row.lng=validLocation(point)?point.lng:null;
      if(isIncidentDraft(row)){
        row.title=row.type=row.place=row.division=row.severity='';
        row.reported_at=row.reported_at_ms=null;
      }
    }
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
  function saveOverlay(table, ov) { return U.lsSet('db.' + table, ov); }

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
    if (mode !== 'api'||table==='incident_images') return Promise.resolve();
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
        if(t==='incident_images'){
          var overlay=localOverlay(t);
          db[t]=Object.values(overlay.put).map(hydrate);
          return Promise.resolve();
        }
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
        var remove=t!=='incident_images'&&t!=='annotations'&&(cleared.indexOf(r.incident_id)>=0||!!pois[r.poi_id]);
        if(remove){persistLocal(t,r,true);if(t==='poi_images')removedImages[r.id]=true;}
        return !remove;
      });
      if(mode==='local'){
        var ov=localOverlay(t);
        Object.keys(ov.put).forEach(function(id){var r=ov.put[id];if(t!=='incident_images'&&t!=='annotations'&&(cleared.indexOf(r.incident_id)>=0||pois[r.poi_id])){delete ov.put[id];ov.del[id]=1;}});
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
    if (mode === 'api'&&t!=='incident_images') return;
    var ov = localOverlay(t);
    if (del) { ov.del[row.id] = 1; delete ov.put[row.id]; }
    else { ov.put[row.id] = clean(row); delete ov.del[row.id]; }
    return saveOverlay(t, ov);
  }

  // ephemeral = true: live-generated demo rows kept in memory only (not saved).
  function insert(t, row, ephemeral) {
    if (!row.id) row.id = U.uid(t.slice(0, 3).toUpperCase());
    hydrate(row);
    if (ephemeral) row._live = true;
    var localNote=mode==='local'&&t==='ops_actions'&&row.status==='Note';
    if (!ephemeral && (t==='incident_images'||localNote) && !persistLocal(t,row)){
      throw new Error(localNote?'Browser storage is full or unavailable. The note was not saved.':
        'Browser storage is full or unavailable. Try a smaller image or remove an attachment.');
    }
    (db[t] = db[t] || []).push(row);
    if (!ephemeral && t!=='incident_images'&&!localNote) { persistLocal(t, row); apiSend('POST', t, row); }
    U.emit('store:' + t, { op: 'insert', row: row });
    return row;
  }
  function update(t, id, patch, quiet) {
    var r = get(t, id);
    if (!r) return null;
    if (!quiet && t==='incident_images' && !persistLocal(t,Object.assign({},r,patch)))
      throw new Error('Browser storage is full or unavailable. The map position was not saved.');
    var sightingUpdate = !quiet && t==='annotations' && Object.hasOwn(patch,'sighting_details');
    if (sightingUpdate && mode!=='api' && !persistLocal(t,Object.assign({},r,patch)))
      throw new Error('Browser storage is full or unavailable. The sighting could not be saved.');
    Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
    if(t==='incidents'&&!quiet&&!Object.hasOwn(patch,'updated_at'))r.updated_at=new Date().toISOString();
    hydrate(r);
    if (!quiet && t!=='incident_images') {
      if (!sightingUpdate) persistLocal(t, r);
      apiSend('PUT', t, r);
    }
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

  function validLocation(row) {
    return !!row&&Number.isFinite(row.lat)&&Number.isFinite(row.lng)&&Math.abs(row.lat)<=90&&Math.abs(row.lng)<=180;
  }
  function isIncidentDraft(row) {
    return !!row&&row.id==='INC-0423'&&!(row.report_form&&String(row.report_form.nature||'').trim());
  }
  function incidentLabel(row) {
    if(row.id!=='INC-0423')return row.id;
    return row.report_form&&String(row.report_form.number||'').trim()||'INC_';
  }

  window.Store = {
    validLocation:validLocation,isIncidentDraft:isIncidentDraft,incidentLabel:incidentLabel,
    ready: ready, listValue:listValue, poiForIncident:poiForIncident, all: all, get: get, where: where, insert: insert, update: update, remove: remove,
    exportAll: exportAll, importAll: importAll, TABLES: TABLES,
    mode: function () { return mode; }, note: function () { return apiNote; }
  };
})();
