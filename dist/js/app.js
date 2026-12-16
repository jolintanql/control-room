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
  // Restore the intended 3D map once for existing viewers of the copy. Their saved 2D state or
  // disabled extrusion layer can otherwise hide the buildings after a prior UI interaction.
  if (!U.lsGet('map.3dBuildings.v270', false)) {
    U.lsSet('mode3d', true);
    var visibleLayers = MapView.layerOn(); visibleLayers.buildings3d = true; U.lsSet('layers', visibleLayers);
    U.lsSet('map.3dBuildings.v270', true);
  }
  var screen = U.lsGet('screen', 'map');
  var lastBoardClick;
  var showAllLatestCalls = false;
  var latestCallsPreviewCount = 5;
  var urgencyFilters = [
    ['all', 'All', 'All'],
    ['Most Urgent', 'MU', 'Most Urgent'],
    ['Urgent', 'U', 'Urgent'],
    ['Non Urgent', 'NU', 'Non Urgent']
  ];
  var incFilter = U.lsGet('incidentList.filter.v222', 'all');
  var legacySeverityFilters = new Map([['critical','Most Urgent'], ['high','Urgent'], ['low','Non Urgent']]);
  incFilter = legacySeverityFilters.get(incFilter) || incFilter;
  if (!urgencyFilters.some(function (filter) { return filter[0] === incFilter; })) incFilter = 'all';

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
    var label=Store.incidentLabel(inc), urgency=Rules.incidentUrgency(inc);
    var meta=[label,inc.place].filter(Boolean).map(esc).join(' · ');
    return '<button type="button" class="tile incident-board-tile'+(sel?' sel':'')+(inc.status==='Closed'?' dim':'')+
      '" data-inc="'+esc(inc.id)+'" aria-pressed="'+sel+'" title="'+esc([inc.title,label,urgency,inc.place].filter(Boolean).join(' · '))+'">'+
      '<span class="tic">'+UI.sevBadge(inc.severity)+'</span>'+
      '<span class="tmain"><span class="tt">'+esc(inc.title||inc.type||label)+'</span><span class="ts">'+meta+
      (inc.reported_at_ms?' · <span data-ago="'+inc.reported_at_ms+'">'+U.ago(inc.reported_at_ms)+'</span>':'')+
      '</span></span></button>';
  }
  function renderLeft() {
    var body = U.$('#leftBody'), st = body.scrollTop;
    var lo = MapView.layerOn();
    function filterSelect(label,attr,key,value,values){return '<label class="map-filter-select">'+esc(label)+'<select '+attr+'="'+key+'">'+values.map(function(v){return '<option value="'+esc(v[0])+'"'+(value===v[0]?' selected':'')+'>'+esc(v[1])+'</option>';}).join('')+'</select></label>';}
    var incidentFilter=MapView.incidentFilter();
    var incidentControls='';
    var layerRows=[['incidents','Incidents'],['calls','Calls'],['units','Resources']];
    var displayRows=[['incidentNumbers','Incident numbers'],['incidentTypes','Incident types'],['highrisk','High-risk sites'],['highrise','High-rise'],['buildings3d','3D buildings']];
    var incidentOptionsOpen=!!body.querySelector('.incident-more[open]');
    body.innerHTML='<div class="map-layer-controls">'+OperationalFilters.html('map',{on:lo,incident:incidentControls,layers:layerRows,display:displayRows,incidentOptionsOpen:incidentOptionsOpen})+'</div>';
    body.scrollTop = st;
  }

  function incidentLists() {
    var all = Rules.sortIncidents(Store.all('incidents').filter(function(i){return !Store.isIncidentDraft(i);}));
    var shown = all.filter(function(i){return incFilter==='all'||Rules.incidentUrgency(i)===incFilter;});
    var sel = MapView.selected();
    var incHtml = '<div class="filter-row">' +
      urgencyFilters.map(function (filter) {
        var [value, label, title] = filter;
        var active = incFilter === value;
        var accessibleLabel = value === 'all' ? label : label + ' (' + title + ')';
        return '<button type="button" class="btn sm' + (active ? ' on' : '') + '" data-incf="' + value +
          '" aria-pressed="' + active + '" aria-label="' + accessibleLabel + '" title="' + title + '">' + label + '</button>';
      }).join('') + '</div>' +
      '<div class="incident-board-list" role="region" aria-label="Incidents" tabindex="0">'+
      (shown.length?shown.map(i=>incTile(i,i.id===sel)).join(''):'<p class="empty">No incidents match this filter.</p>')+'</div>';

    var allCalls = MapView.calls().slice().sort(function (a, b) { return b.time_ms - a.time_ms; });
    var calls = sel || showAllLatestCalls ? allCalls : allCalls.slice(0, latestCallsPreviewCount);
    var moreCalls = !sel && allCalls.length > latestCallsPreviewCount;
    var callHtml = calls.map(function (c) {
      var summary = Pins.callSummary(c) || c.id;
      return '<button type="button" class="map-call-row" data-call="' + esc(c.id) + '" title="' + esc(summary) + '">' +
        '<span class="map-call-time">' + U.hhmm(c.time_ms) + '</span><span class="map-call-summary">' + esc(summary) + '</span>' +
        '</button>';
    }).join('');

    return {
      cases: UI.section('l.incidents', 'Incidents', incHtml, {icon:'alert', count:shown.length}),
      calls: UI.section(sel?'r.incident-calls':'l.calls', sel ? 'Incident calls' : 'Latest calls',
        (callHtml ? '<div class="map-call-list'+(sel?'':' is-latest')+'" id="mapCallList"'+(sel?' tabindex="0"':'')+' role="region" aria-label="Call list">'+callHtml+'</div>' :
          '<p class="incident-links-empty">No calls recorded</p>') +
        (moreCalls ? '<button type="button" class="btn sm map-call-clear" data-latest-calls-more aria-controls="mapCallList" aria-expanded="'+showAllLatestCalls+'">'+
          (showAllLatestCalls?'Show fewer':'View more')+'</button>' : ''),
        {icon:'phone', count:allCalls.length, folded:!!sel})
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
    var listScroll=body.querySelector('.incident-board-list')?.scrollTop||0;
    function paint(html){
      body.innerHTML=html;
      var list=body.querySelector('.incident-board-list');
      if(list)list.scrollTop=listScroll;
      body.scrollTop=st;
    }
    var lists = incidentLists();
    var inc = Store.get('incidents', MapView.selected());
    if (!inc) {
      paint(lists.cases+lists.calls);
      return;
    }
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    var calls = Store.where('calls', function (c) { return c.incident_id === inc.id; });
    var narrative=String(inc.description||inc.summary||'Description not recorded.');
    if(inc.id==='INC-0412')narrative=narrative.replace(/^17:02\s*·\s*Bugis Street jewellery shop\.\s*/,'').replace('A man armed with a knife stole jewellery and fled on foot. One staff member sustained a minor forearm cut.','Knife-wielding man stole jewellery and fled on foot. One staff member sustained a minor forearm cut.');
    var sel = '<section class="map-incident-compact" aria-label="Incident preview"><div class="incident-preview-head"><h2>'+
      esc(Store.incidentLabel(inc)+' · '+(inc.title||inc.type||'Incident'))+'</h2>'+
      '<button type="button" class="iconbtn" data-close-incident-preview aria-label="Close incident preview" title="Close incident preview">×</button></div>'+
      '<div class="incident-meta">'+[Rules.incidentUrgency(inc),inc.place,inc.reported_at_ms?'Reported '+U.hhmm(inc.reported_at_ms):'',inc.division?divisionName(inc.division):''].filter(Boolean).map(esc).join(' · ')+'</div>'+
      '<p class="incident-narrative" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Edit incident description" data-inline-description="'+esc(inc.id)+'" data-original="'+esc(narrative)+'">'+esc(narrative)+'</p>'+
      '<div class="incident-metrics" aria-label="Incident counts"><span>Units <b>'+units.length+'</b></span><span>Casualties <b>'+esc(casualtyCount(inc))+'</b></span><span>Calls <b>'+calls.length+'</b></span></div><button type="button" class="btn sm incident-open-sitpic" data-open-case="'+esc(inc.id)+'">Open SitPic</button></section>';
    var deployment = units.length ? units.map(function (u) {
      return '<div class="tile" data-flyunit="' + u.id + '"><div class="tic k-' + u.kind + '">' + ic(UI.UNIT_ICON[u.kind], 14) + '</div>' +
        '<div class="tmain"><div class="tt">' + esc(u.callsign) + '</div><div class="ts">' + esc(divisionName(u.division)) + '</div></div>' +
        '<div class="tr">' + UI.statusBadge(u.status) + '</div></div>';
    }).join('') : '<div class="empty">No units deployed.</div>';
    paint(lists.cases + sel + UI.section('r.deployment', 'Deployed units', deployment, { icon:'users', count:units.length, folded:true }) + lists.calls);
  }
  function renderPanels() { renderLeft(); renderRight(); }

  function clock() {
    var now=new Date(),toolbarTime=U.$('#toolbarDateTime');if(toolbarTime){toolbarTime.dateTime=now.toISOString();toolbarTime.querySelector('[data-toolbar-date]').textContent=now.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Singapore'});toolbarTime.querySelector('[data-toolbar-time]').textContent=now.toLocaleTimeString('en-GB',{hour12:false,timeZone:'Asia/Singapore'})+' SGT';}

    SuddenRush.tick(now.getTime());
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
      if((t=e.target.closest('.incident-board-tile'))){
        var id=t.dataset.inc,now=performance.now(),double=e.detail>0&&lastBoardClick?.id===id&&now-lastBoardClick.at<400;
        lastBoardClick=e.detail>0&&!double?{id,at:now}:null;
        if(double){openCase(id);return;}
        MapView.select(id,true);
        var current=U.$('.incident-board-tile[data-inc="'+CSS.escape(id)+'"]');
        current?.scrollIntoView({block:'nearest'});
        current?.focus({preventScroll:true});
        return;
      }
      if ((t = e.target.closest('[data-inc]')) && !t.hasAttribute('data-bwc') && !t.hasAttribute('data-rcam')) { MapView.select(t.getAttribute('data-inc'), true); }
      if ((t = e.target.closest('[data-review-candidates]'))) SubjectReview.open(t.getAttribute('data-review-candidates'),null,'candidates');
      if ((t = e.target.closest('[data-open-case]'))) openCase(t.getAttribute('data-open-case'));
      if ((t = e.target.closest('[data-map-layer]'))) { var layer=t.getAttribute('data-map-layer'), next=!MapView.layerOn()[layer];
        if(next && View3D.isOn() && ReferenceOverlays.layers.some(function (item) { return item.id===layer; })) View3D.setPerspective(false);
        MapView.setLayer(layer,next); renderLeft(); }
      if ((t = e.target.closest('[data-resource-filter]'))) { MapView.setResourceFilter(t.getAttribute('data-resource-filter'),t.getAttribute('data-value')); renderLeft(); }
      if ((t = e.target.closest('[data-incf]'))) { incFilter = t.getAttribute('data-incf'); U.lsSet('incidentList.filter.v222', incFilter); renderRight(); }
      if ((t = e.target.closest('[data-flyinc]'))) { var i = Store.get('incidents', t.getAttribute('data-flyinc')); MapView.flyTo(i.lat, i.lng, 16); }
      if ((t = e.target.closest('[data-flyunit]'))) { var u = Store.get('units', t.getAttribute('data-flyunit')); MapView.flyTo(u.lat, u.lng, 17); }
      if (e.target.closest('[data-latest-calls-more]')) {
        showAllLatestCalls = !showAllLatestCalls;
        renderRight();
        var next = showAllLatestCalls ? U.$$('#mapCallList [data-call]')[latestCallsPreviewCount] : U.$('[data-latest-calls-more]');
        if (next) next.focus();
        return;
      }
      if(e.target.closest('[data-close-incident-preview]')){
        var selected=MapView.selected();
        lastBoardClick=null;
        MapView.select(null);
        (U.$('.incident-board-tile[data-inc="'+CSS.escape(selected)+'"]')||U.$('.incident-board-list'))?.focus({preventScroll:true});
        return;
      }
      if ((t = e.target.closest('[data-call]'))) {
        var call = Store.get('calls', t.getAttribute('data-call'));
        if (call) MapView.openCall(call, true);
      }
      if(e.target.closest('[data-reset-map-filters]')){MapView.resetFilters();renderLeft();renderRight();}
      if (e.target.closest('[data-settings]')) UI.showSettings();
      if ((t = e.target.closest('[data-view]'))) { View3D.setPerspective(t.getAttribute('data-view') === '3d'); }
    });
    document.addEventListener('focusin',function(e){if(e.target.matches('[data-incident-multi-search]')){var box=e.target.closest('.incident-multiselect');box.querySelector('.incident-multi-options').hidden=false;e.target.setAttribute('aria-expanded','true');}});
    document.addEventListener('input',function(e){if(!e.target.matches('[data-incident-multi-search]'))return;var box=e.target.closest('.incident-multiselect'),q=e.target.value.trim().toLowerCase(),n=0;box.querySelectorAll('[data-incident-multi-id]').forEach(function(b){b.hidden=b.dataset.incidentMultiId.toLowerCase().indexOf(q)<0;if(!b.hidden)n++;});box.querySelector('.incident-multi-options').hidden=false;box.querySelector('.incident-multi-empty').hidden=!!n;e.target.setAttribute('aria-expanded','true');});
    document.addEventListener('click',function(e){var item=e.target.closest('[data-incident-multi-id]');if(item){var id=item.dataset.incidentMultiId,ids=MapView.incidentFilter().ids.slice();if(ids.indexOf(id)>=0)ids=ids.filter(function(x){return x!==id;});else ids.push(id);MapView.setIncidentFilter('ids',ids);renderLeft();renderRight();var field=U.$('#leftBody [data-incident-multi-search]');if(field)field.focus();return;}if(!e.target.closest('.incident-multiselect'))U.$$('.incident-multi-options').forEach(function(el){el.hidden=true;});});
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
    U.$('#miniDrawTools').innerHTML = Draw.toolbarHtml('s');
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
