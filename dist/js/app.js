/* app.js — boots everything, renders the side panels of the MAP screen, screen switching and keys.
   Keys: 1 = MAP, 2 = SITUATION, 3 = DASHBOARD, F = 3D VECTOR / 2D, Esc = cancel drawing / close dialog. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;
  // Restore the original dark vector map as the primary view.
  if (!U.lsGet('map.referenceView.v135', false)) {
    U.lsSet('screen', 'map'); U.lsSet('mode3d', true); U.lsSet('theme', 'dark');
    U.lsSet('cam3d', null);
    var layers = MapView.layerOn(); layers.buildings3d = true; U.lsSet('layers', layers);
    U.lsSet('map.referenceView.v135', true);
  }
  // Show existing resources and their call signs on the map for this update.
  if (!U.lsGet('map.resources.v141', false)) {
    var resourceLayers = MapView.layerOn(); resourceLayers.units = true; U.lsSet('layers', resourceLayers);
    var resourceFilters = MapView.resourceFilter(); resourceFilters.division = 'all'; resourceFilters.kind = 'all';
    U.lsSet('map.resourceFilter', resourceFilters); U.lsSet('map.resources.v141', true);
  }
  if (!U.lsGet('demo.armedRobbery.v142', false)) {
    U.lsSet('screen','map'); U.lsSet('cam3d',null); U.lsSet('mode3d',true);
    MapView.select('INC-0412'); U.lsSet('demo.armedRobbery.v142',true);
  }
  var screen = U.lsGet('screen', 'map');
  var showAllIncidents = false;
  var seenCalls = null;   // call ids already shown; new ones animate ONCE
  var incFilter = U.lsGet('incidentList.filter.v222', 'all');
  if (['all','critical', 'high', 'low'].indexOf(incFilter) < 0) incFilter = 'all';

  function setScreen(s) {
    screen = s; U.lsSet('screen', s);
    U.$$('.screen').forEach(function (e) { e.classList.toggle('on', e.id === 'screen-' + s); });
    U.$$('[data-screen]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-screen') === s); b.setAttribute('aria-pressed', String(b.getAttribute('data-screen') === s)); });
    if (s === 'sit') Situation.render();
    if (s === 'dash') Dash.render();
    setTimeout(function () { U.emit('layout'); }, 20);
  }
  function openCase(id) {
    var inc = Store.get('incidents', id);
    if(!inc){UI.toast('Incident not found.');return;}
    Situation.openCase(id);
    setScreen('sit');
  }

  // ---------- left panel ----------
  function incTile(inc, sel) {
    var ser = Rules.isSerious(inc);
    return '<div class="tile' + (sel ? ' sel' : '') + (inc.status === 'Closed' ? ' dim' : '') + '" data-inc="' + inc.id + '">' +
      '<div class="tic' + (ser ? ' sev-' + inc.severity.toLowerCase() : '') + '">' + ic('alert', 15) + '</div>' +
      '<div class="tmain"><div class="tt">' + esc(inc.title) + '</div><div class="ts">' + esc(inc.id) + ' · ' + esc(inc.place) + ' · <span data-ago="' + inc.reported_at_ms + '">' + U.ago(inc.reported_at_ms) + '</span></div></div>' +
      '<div class="tr">' + UI.sevBadge(inc.severity) + '</div></div>';
  }
  function renderLeft() {
    var body = U.$('#leftBody'), st = body.scrollTop;
    var lo = MapView.layerOn();
    function filterSelect(label,attr,key,value,values){return '<label class="map-filter-select">'+esc(label)+'<select '+attr+'="'+key+'">'+values.map(function(v){return '<option value="'+esc(v[0])+'"'+(value===v[0]?' selected':'')+'>'+esc(v[1])+'</option>';}).join('')+'</select></label>';}
    var incidentFilter=MapView.incidentFilter();
    var incidentControls='';
    var layerRows=[['incidents','Incidents'],['calls','Calls'],['units','Resources']];
    var displayRows=[['incidentNumbers','Incident numbers'],['incidentTypes','Incident types'],['markings','Annotations'],['highrisk','High-risk sites'],['highrise','High-rise'],['buildings3d','3D buildings']];
    body.innerHTML='<div class="map-layer-controls">'+OperationalFilters.html('map',{on:lo,incident:incidentControls,layers:layerRows,display:displayRows})+'</div>';
    body.scrollTop = st;
  }

  function incidentLists() {
    var all = Rules.sortIncidents(Store.all('incidents'));
    var shown = all.filter(function(i){return incFilter==='all'||String(i.severity||'').toLowerCase()===incFilter;});
    var sel = MapView.selected();
    var visible = showAllIncidents ? shown : shown.slice(0,3);
    var incHtml = '<div class="filter-row">' +
      [['all','All'],['critical', 'Critical'], ['high', 'High'], ['low', 'Low']].map(function (f) {
        return '<button class="btn sm' + (incFilter === f[0] ? ' on' : '') + '" data-incf="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div>' +
      (shown.length ? visible.map(function (i) { return incTile(i, i.id === sel); }).join('') : '<div class="empty">No incidents.</div>') +
      (shown.length>3?'<button class="btn sm incident-list-toggle" data-inc-more aria-expanded="'+showAllIncidents+'">'+(showAllIncidents?'Show fewer':'View all '+shown.length+' incidents')+'</button>':'');

    var calls = Store.all('calls').slice().sort(function (a, b) { return b.time_ms - a.time_ms; }).slice(0, 12);
    var first = seenCalls === null; if (first) seenCalls = {};
    var callHtml = calls.map(function (c) {
      var isNew = !first && !seenCalls[c.id] && !U.lessMotion();
      seenCalls[c.id] = 1;
      var cp = Store.get('caller_profiles', c.caller_profile_id) || {};
      return '<div class="tile' + (isNew ? ' new-row' : '') + '" data-call="' + c.id + '"><div class="tic k-call">' + ic('phone', 14) + '</div>' +
        '<div class="tmain"><div class="tt">"' + esc(c.text) + '"</div><div class="ts">' + U.hhmm(c.time_ms) + ' · ' + esc(c.incident_id || '—') + ' · ' + esc(cp.label || '') + '</div></div>' +
        '<div class="tr">' + (c._live ? '<span class="badge live">NEW</span>' : '<span class="badge outline">' + esc(c.id.replace('CALL-', '')) + '</span>') + '</div></div>';
    }).join('');

    return {
      cases: UI.section('l.incidents', 'Incidents', incHtml, {icon:'alert', count:shown.length}),
      calls: UI.section('l.calls', 'Latest calls', callHtml || '<div class="empty">No calls.</div>', {icon:'phone', count:Store.all('calls').length})
    };
  }

  // Main map incident overview. Counts are scoped to the selected incident.
  function divisionName(id) {
    var d = Store.get('divisions', id);
    return d ? d.name + ' (' + d.code + ')' : (id || 'Not recorded');
  }
  function casualtyCount(inc) {
    var value = inc.casualty_count != null ? inc.casualty_count : inc.casualties;
    if (value != null && String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0) return Number(value);
    var injuries = String(inc.injuries || '').trim(), count = injuries.match(/^(\d+)\b/);
    if (count) return Number(count[1]);
    if (/^none\b/i.test(injuries)) return 0;
    return 'Not reported';
  }
  function renderRight() {
    var body = U.$('#rightBody'), st = body.scrollTop;if(body.querySelector('.incident-narrative:focus'))return;
    var lists = incidentLists();
    var inc = Store.get('incidents', MapView.selected());
    if (!inc) {
      body.innerHTML = lists.cases + '<div class="empty">Select an incident to see its description and deployment.</div>' + lists.calls;
      body.scrollTop = st;
      return;
    }
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    var calls = Store.where('calls', function (c) { return c.incident_id === inc.id; });
    var narrative=String(inc.description||inc.summary||'Description not recorded.');
    if(inc.id==='INC-0412')narrative=narrative.replace(/^17:02\s*·\s*Bugis Street jewellery shop\.\s*/,'').replace('A man armed with a knife stole jewellery and fled on foot. One staff member sustained a minor forearm cut.','Knife-wielding man stole jewellery and fled on foot. One staff member sustained a minor forearm cut.');
    var sel = '<section class="map-incident-compact" aria-label="Incident details"><h2><strong class="incident-number">'+esc(inc.id)+'</strong><span>'+esc(inc.type||inc.title)+'</span></h2>'+
      '<div class="incident-meta">'+esc(inc.place)+' · '+U.hhmm(inc.reported_at_ms)+' · '+esc(divisionName(inc.division))+'</div>'+
      '<p class="incident-narrative" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Edit incident description" data-inline-description="'+esc(inc.id)+'" data-original="'+esc(narrative)+'">'+esc(narrative)+'</p>'+
      '<div class="incident-metrics" aria-label="Incident counts"><span>Units <b>'+units.length+'</b></span><span>Casualties <b>'+esc(casualtyCount(inc))+'</b></span><span>Calls <b>'+calls.length+'</b></span></div></section>';
    var deployment = units.length ? units.map(function (u) {
      return '<div class="tile" data-flyunit="' + u.id + '"><div class="tic k-' + u.kind + '">' + ic(UI.UNIT_ICON[u.kind], 14) + '</div>' +
        '<div class="tmain"><div class="tt">' + esc(u.callsign) + '</div><div class="ts">' + esc(divisionName(u.division)) + '</div></div>' +
        '<div class="tr">' + UI.statusBadge(u.status) + '</div></div>';
    }).join('') : '<div class="empty">No units deployed.</div>';
    body.innerHTML = lists.cases + sel +
      UI.section('r.deployment', 'Deployed units', deployment, { icon: 'users', count: units.length }) + lists.calls;
    body.scrollTop = st;
  }
  function renderPanels() { renderLeft(); renderRight(); }

  function clock() {
    var now=new Date(),toolbarTime=U.$('#toolbarDateTime');if(toolbarTime){toolbarTime.dateTime=now.toISOString();toolbarTime.querySelector('[data-toolbar-date]').textContent=now.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Singapore'});toolbarTime.querySelector('[data-toolbar-time]').textContent=now.toLocaleTimeString('en-GB',{hour12:false,timeZone:'Asia/Singapore'})+' SGT';}

    U.$$('[data-ago]').forEach(function (e) { e.textContent = U.ago(+e.getAttribute('data-ago')); });

  }
  var lastLive = Date.now();

  function wire() {
    document.addEventListener('focusout',function(e){var el=e.target.closest('[data-inline-description]');if(!el)return;var value=el.textContent.trim();if(value!==el.dataset.original){el.dataset.original=value;Store.update('incidents',el.dataset.inlineDescription,{description:value,summary:value});}});
    document.addEventListener('keydown',function(e){var el=e.target.closest('[data-inline-description]');if(!el)return;if(e.key==='Escape'){e.preventDefault();el.textContent=el.dataset.original;el.blur();}else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();el.blur();}});
    document.addEventListener('paste',function(e){var el=e.target.closest('[data-inline-description]');if(!el)return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});

    document.addEventListener('click', function (e) {
      var t;

      if ((t = e.target.closest('[data-screen]'))) {
        var nextScreen = t.getAttribute('data-screen');
        if (nextScreen === 'sit') Situation.backToList();
        setScreen(nextScreen);
      }
      if ((t = e.target.closest('[data-inc]')) && !t.hasAttribute('data-bwc') && !t.hasAttribute('data-rcam')) { MapView.select(t.getAttribute('data-inc'), true); }
      if ((t = e.target.closest('[data-review-candidates]'))) SubjectReview.open(t.getAttribute('data-review-candidates'),null,'candidates');
      if ((t = e.target.closest('[data-open-case]'))) openCase(t.getAttribute('data-open-case'));
      if ((t = e.target.closest('[data-map-layer]'))) { var layer=t.getAttribute('data-map-layer'); MapView.setLayer(layer,!MapView.layerOn()[layer]); renderLeft(); }
      if ((t = e.target.closest('[data-resource-filter]'))) { MapView.setResourceFilter(t.getAttribute('data-resource-filter'),t.getAttribute('data-value')); renderLeft(); }
      if (e.target.closest('[data-inc-more]')) { showAllIncidents=!showAllIncidents;renderRight(); }
      if ((t = e.target.closest('[data-incf]'))) { showAllIncidents=false;incFilter = t.getAttribute('data-incf'); U.lsSet('incidentList.filter.v222', incFilter); renderRight(); }
      if ((t = e.target.closest('[data-flyinc]'))) { var i = Store.get('incidents', t.getAttribute('data-flyinc')); MapView.flyTo(i.lat, i.lng, 16); }
      if ((t = e.target.closest('[data-flyunit]'))) { var u = Store.get('units', t.getAttribute('data-flyunit')); MapView.flyTo(u.lat, u.lng, 17); }
      if ((t = e.target.closest('[data-call]'))) { var c = Store.get('calls', t.getAttribute('data-call')); if (c) { MapView.flyTo(c.lat, c.lng, 16); if (c.incident_id) MapView.select(c.incident_id); } }
      if(e.target.closest('[data-reset-map-filters]')){MapView.resetFilters();renderLeft();renderRight();}
      if (e.target.closest('[data-settings]')) UI.showSettings();
      if ((t = e.target.closest('[data-view]'))) { View3D.setPerspective(t.getAttribute('data-view') === '3d'); }
    });
    document.addEventListener('focusin',function(e){if(e.target.matches('[data-incident-multi-search]')){var box=e.target.closest('.incident-multiselect');box.querySelector('.incident-multi-options').hidden=false;e.target.setAttribute('aria-expanded','true');}});
    document.addEventListener('input',function(e){if(!e.target.matches('[data-incident-multi-search]'))return;var box=e.target.closest('.incident-multiselect'),q=e.target.value.trim().toLowerCase(),n=0;box.querySelectorAll('[data-incident-multi-id]').forEach(function(b){b.hidden=b.dataset.incidentMultiId.toLowerCase().indexOf(q)<0;if(!b.hidden)n++;});box.querySelector('.incident-multi-options').hidden=false;box.querySelector('.incident-multi-empty').hidden=!!n;e.target.setAttribute('aria-expanded','true');});
    document.addEventListener('click',function(e){var item=e.target.closest('[data-incident-multi-id]');if(item){var id=item.dataset.incidentMultiId,ids=MapView.incidentFilter().ids.slice();if(ids.indexOf(id)>=0)ids=ids.filter(function(x){return x!==id;});else ids.push(id);MapView.setIncidentFilter('ids',ids);showAllIncidents=false;renderLeft();renderRight();var field=U.$('#leftBody [data-incident-multi-search]');if(field)field.focus();return;}if(!e.target.closest('.incident-multiselect'))U.$$('.incident-multi-options').forEach(function(el){el.hidden=true;});});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&e.target.matches('[data-incident-multi-search]')){e.target.closest('.incident-multiselect').querySelector('.incident-multi-options').hidden=true;e.target.setAttribute('aria-expanded','false');e.stopPropagation();}});
    document.addEventListener('change', function (e) {
      var incidentKey=e.target.getAttribute&&e.target.getAttribute('data-incident-filter');
      if(incidentKey){MapView.setIncidentFilter(incidentKey,e.target.value);renderLeft();renderRight();}
      var resourceKey=e.target.getAttribute&&e.target.getAttribute('data-resource-select');
      if(resourceKey){MapView.setResourceFilter(resourceKey,e.target.value);renderLeft();}
      var l = e.target.getAttribute && e.target.getAttribute('data-layer');
      if (l) { MapView.setLayer(l, e.target.checked); renderLeft(); }
    });
    U.$('#themeBtn').onclick = function () { UI.applyTheme(UI.theme() === 'dark' ? 'light' : 'dark'); };

    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      if (e.key === 'Escape') { var d = UI.topDialog(); if (d) { d.close(); e.preventDefault(); } return; }
      if (UI.topDialog() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1') setScreen('map');
      else if (e.key === '2') { Situation.backToList(); setScreen('sit'); }
      else if (e.key === '3') setScreen('dash');
      else if ((e.key === 'f' || e.key === 'F') && screen === 'map') View3D.toggle();
    });

    U.on('select', renderRight);
    U.on('select', function () { renderLeft(); });
    U.on('live', function () { lastLive = Date.now(); renderPanels(); MapView.render(); });
    U.on('data', renderPanels);
    U.on('fold:all', renderPanels);
    U.on('motion', function () { UI.applyMotion(); });
  }

  function boot() {
    UI.applyTheme(U.lsGet('theme', 'dark'));
    UI.applyText(U.lsGet('textSmall', false));
    UI.applyMotion();
    U.$('#drawBar').innerHTML = Draw.toolbarHtml('m');
    U.$('#miniDrawBar').innerHTML = Draw.toolbarHtml('s');
    ['#drawBar','#miniDrawBar'].forEach(function(id){U.$(id).addEventListener('click',function(e){if(e.target.closest('[data-tool]'))U.$$('details.annotation-palette',this).forEach(function(d){d.open=false;});});});
    UI.initPanels();
    wire();
    Store.ready.then(function () {
      MapView.init();
      Situation.init();
      Dash.init();
      renderPanels();
      setScreen(screen);
      View3D.init();
      Live.start();
      setInterval(clock, 1000); clock();
      // Account entry provides the local-profile disclosure.
    });
  }

  window.App = { setScreen: setScreen, openCase: openCase, screen: function () { return screen; }, renderPanels: renderPanels };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
