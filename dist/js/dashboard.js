/* dashboard.js — Screen 3: DASHBOARD. The call-centre / command picture.
   Every number here is made up demo data. There is no login and no security.
   Cards: PSP performance + answered <10s, command bar (ongoing / queue / longest wait),
   hourly call load with chart, shift total, silent calls, lost calls, operator board. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  // ---------- operator board ----------
  var SITE_OF = { SY: 'Site 1', RZ: 'Site 1', KC: 'Site 2', JT: 'Site 1', LL: 'Site 2', OP: 'Site 1', JJ: 'Site 2', AN: 'Site 1', DL: 'Site 2', QW: 'Site 1', HB: 'Site 2' };
  function opsGroup(name, colour, list) {
    return { name: name, colour: colour, list: list };
  }
  var OPS = [
    opsGroup('Available', '#34D399', [
      { ini: 'SY', ext: '10201', langs: ['EN', 'CH'], site: 'Site 1', on: 179 },
      { ini: 'RZ', ext: '10206', langs: ['EN'], site: 'Site 1', on: 179 },
      { ini: 'KC', ext: '10208', langs: ['EN', 'CH'], site: 'Site 2', on: 179 },
      { ini: 'JT', ext: '10403', langs: ['EN', 'MS'], site: 'Site 1', on: 179 }
    ]),
    opsGroup('In call', '#FFB020', [
      { ini: 'LL', ext: '10403', langs: ['EN', 'TM'], site: 'Site 2', on: 179 },
      { ini: 'OP', ext: '10207', langs: ['EN', 'TM'], site: 'Site 1', on: 179 },
      { ini: 'SY', ext: '10306', langs: ['EN', 'CH'], site: 'Site 2', on: 179 }
    ]),
    opsGroup('On task', '#FDE68A', [
      { ini: 'JJ', ext: '15206', langs: ['EN', 'CH'], site: 'Site 2', on: 179 },
      { ini: 'AN', ext: '10807', langs: ['EN', 'MS'], site: 'Site 1', on: 179 }
    ]),
    opsGroup('Away', '#FF4D5E', [
      { ini: 'DL', ext: '10808', langs: ['EN', 'TM'], site: 'Site 2', on: 179 },
      { ini: 'QW', ext: '12253', langs: ['EN', 'TM'], site: 'Site 1', on: 179 }
    ])
  ];
  OPS.push(opsGroup('Logged out', '#8994A7', [{ini:'HB',ext:'10902',langs:['EN'],site:'Site 2',on:0}]));
  var LOGGED_OUT = 0;
  var preferences=U.lsGet('dashboardDisplay.v177',{}), hourlyTable=false;
  function pref(id){return preferences[id]||{};}
  function enabled(id,key){return pref(id)[key]!==false;}

  // ---------- hourly call load ----------
  // answered sums to 135, lost to 19, late to 8 -> 127/135 = 94.1% answered under 10s.
  var HOURS = [
    { h: '08:00 – 09:00', a: 12, l: 0, late: 0 },
    { h: '09:00 – 10:00', a: 17, l: 1, late: 1 },
    { h: '10:00 – 11:00', a: 20, l: 2, late: 1 },
    { h: '11:00 – 12:00', a: 24, l: 8, late: 6, low: true },
    { h: '12:00 – 13:00', a: 14, l: 2, late: 0 },
    { h: '13:00 – 14:00', a: 18, l: 1, late: 0 },
    { h: '14:00 – 15:00', a: 14, l: 1, late: 0 },
    { h: '15:00 – 16:00', a: 10, l: 1, late: 0 },
    { h: '16:00 – 17:00', a: 6, l: 4, late: 0, current: true },
    { h: '17:00 – 18:00', a: null, l: null, late: 0 },
    { h: '18:00 – 19:00', a: null, l: null, late: 0 },
    { h: '19:00 – 20:00', a: null, l: null, late: 0 }
  ];
  var liveAnswered = 0;   // grows during the shift so the board feels live

  // ---------- silent + lost calls ----------
  var SILENT = [
    { no: '9465 1387', t: 'T-2m', n: 1, flag: true, action: 'PUTV CALLER' },
    { no: '9784 6513', t: 'T-4m', n: 5, action: 'REPEATED CALLER' },
    { no: '6874 5913', t: 'T-6m', n: 1 },
    { no: '8453 1279', t: 'T-8m', n: 2 },
    { no: '8467 3125', t: 'T-11m', n: 2 },
    { no: '9744 7856', t: 'T-14m', n: 1 },
    { no: '6752 5167', t: 'T-17m', n: 2 },
    { no: '8953 1741', t: 'T-21m', n: 2 },
    { no: '9128 4470', t: 'T-25m', n: 1 },
    { no: '8014 2298', t: 'T-31m', n: 3, action: 'REPEATED CALLER' },
    { no: '9650 3312', t: 'T-38m', n: 1 },
    { no: '8834 9075', t: 'T-44m', n: 1 }
  ];
  var LOST = [
    { t: 'T-3m', dur: 90, no: '9465 1387', st: 'Successful' },
    { t: 'T-5m', dur: 45, no: '9784 6513', st: 'Successful' },
    { t: 'T-9m', dur: 23, no: '6874 5913', st: 'Successful' },
    { t: 'T-12m', dur: 200, no: '8453 1279', st: 'Successful' },
    { t: 'T-16m', dur: 90, no: '8467 3125', st: 'Caller called' },
    { t: 'T-18m', dur: 249, no: '9744 7856', st: 'Caller called' },
    { t: 'T-23m', dur: 12, no: '6752 5167', st: 'Unsuccessful' },
    { t: 'T-27m', dur: 63, no: '8953 1741', st: 'Unsuccessful' },
    { t: 'T-33m', dur: 63, no: '8953 1741', st: 'Unsuccessful' },
    { t: 'T-41m', dur: 63, no: '8953 1741', st: 'Unsuccessful' },
    { t: 'T-52m', dur: 63, no: '8953 1741', st: 'Unsuccessful' },
    { t: 'T-58m', dur: 63, no: '8953 1741', st: 'Unsuccessful' }
  ];
  var RANGES = [['15', 'Last 15 min', 15], ['30', 'Last 30 min', 30], ['60', 'Last hour', 60], ['shift', 'Whole shift', 1e9]];
  var range = U.lsGet('dashRange', 'shift');
  var siteF = U.lsGet('dashSite', 'All Sites'), langF = U.lsGet('dashLang', 'ALL');

  function inRange(t) { var r = RANGES.filter(function (x) { return x[0] === range; })[0] || RANGES[3]; return U.parseT(t) > Date.now() - r[2] * 60000; }
  function hm(s) { return Math.floor(s / 60) + 'm ' + U.pad(s % 60) + 's'; }

  // ---------- command bar ----------
  var bar = { ongoing: 42, queue: 5, wait: 10 };
  function bumpBar() {
    var open = Store.where('incidents', function (i) { return i.status !== 'Closed'; }).length;
    bar.ongoing = Math.max(20, 30 + open * 2 + (Math.random() < 0.5 ? -1 : 1));
    bar.queue = Math.max(0, 5 + (Math.random() < 0.35 ? 1 : 0) - (Math.random() < 0.35 ? 1 : 0));
    bar.wait = Math.max(2, 10 + (Math.random() < 0.2 ? 1 : 0) - (Math.random() < 0.2 ? 1 : 0));
  }
  bumpBar();

  var totA = HOURS.reduce(function (s, x) { return s + (x.a || 0); }, 0) + liveAnswered;
  var totL = HOURS.reduce(function (s, x) { return s + (x.l || 0); }, 0);
  var totLate = HOURS.reduce(function (s, x) { return s + (x.late || 0); }, 0);
  function pspAll() { return (totA - totLate) / Math.max(1, totA); }

  function kpi(l, v, sub, cls, small) {
    return '<div class="kpi' + (small ? ' sm' : '') + '"><div class="kl">' + l + '</div><div class="kv ' + (cls || '') + '">' + v +
      (sub ? ' <small>' + sub + '</small>' : '') + '</div></div>';
  }

  var PROFILES={
    ECG:{subtitle:'Call operations',accent:'#67b5f5',widgets:[['operators','Operator status',12,310],['hourly','Hourly call load',12,470],['command','Call overview',6,220],['performance','PSP performance',6,220],['lost','Lost calls',6,350],['silent','Silent calls',6,350]]},
    IWG:{subtitle:'Resources and incident coordination',accent:'#77cdb7',widgets:[['resourceOverview','Resource overview',12,190],['operationalIncidents','Priority incidents',6,330],['unitBoard','Resource roster',6,330],['resources','Incident resource log',12,330],['operationalActivity','Operational activity',12,280]]},
    SMO:{subtitle:'Resource oversight',accent:'#b3a3f4',widgets:[['resourceOverview','Resource overview',12,190],['unitBoard','Resource roster',8,330],['operationalIncidents','Priority incidents',4,330],['resources','Incident resource log',12,330],['operationalActivity','Operational activity',12,280]]}
  };
  var role=U.lsGet('dashboardRole.v199','ECG');if(!PROFILES[role])role='ECG';
  var DEFINITIONS=PROFILES[role].widgets,layouts,order,editing=false,resizing=false,layoutUndo=null;
  function loadProfile(){
    DEFINITIONS=PROFILES[role].widgets;
    layouts=U.lsGet('dashboardLayout.v199.'+role,role==='ECG'?U.lsGet('dashboardLayout.v2',{}):{});
    order=U.lsGet('dashboardOrder.v199.'+role,role==='ECG'?U.lsGet('dashboardOrder.v2',DEFINITIONS.map(function(d){return d[0];})):DEFINITIONS.map(function(d){return d[0];}));
    if(role==='ECG'&&!U.lsGet('dashboardTop.v177',false)){order=['operators','hourly'].concat(order.filter(function(id){return id!=='operators'&&id!=='hourly';}));layouts.operators=Object.assign({},layouts.operators,{span:12,height:310});layouts.hourly=Object.assign({},layouts.hourly,{span:12,height:470});saveLayout();U.lsSet('dashboardTop.v177',true);}
  }
  loadProfile();
  function paintUserMenu(){
    var menu=document.getElementById('dashboardUserMenu'),label=document.getElementById('dashboardUserLabel');
    if(label&&!window.MissionAccount)label.textContent=role;
    if(menu)menu.querySelectorAll('[data-dashboard-user]').forEach(function(button){var selected=button.dataset.dashboardUser===role;button.classList.toggle('on',selected);button.setAttribute('aria-pressed',String(selected));});
  }
  function changeProfile(next){if(!PROFILES[next]||resizing)return;saveLayout();role=next;layoutUndo=null;paintUserMenu();U.lsSet('dashboardRole.v199',role);editing=false;loadProfile();render();}
  var resolved=U.lsGet('lostCallResolved.v2',{}),showResolved=U.lsGet('lostShowResolved',false),resourceIncident=U.lsGet('resourceIncident','all'),resourceMode=U.lsGet('resourceMode','deployments');
  function config(id){var d=DEFINITIONS.filter(function(x){return x[0]===id;})[0],c=layouts[id]||{};return {span:[3,4,6,8,12].indexOf(+c.span)>=0?+c.span:d[2],height:Math.max(180,Math.min(1600,+c.height||d[3])),widthPct:c.widthPct>0?Math.min(100,c.widthPct):null,visible:c.visible!==false};}
  function saveLayout(){U.lsSet('dashboardLayout.v199.'+role,layouts);U.lsSet('dashboardOrder.v199.'+role,order);}
  function lostKey(r){return r.no+'|'+r.t;}
  function isResolved(r){return Object.prototype.hasOwnProperty.call(resolved,lostKey(r))?resolved[lostKey(r)]:r.st==='Successful';}
  function resourceCard(){
    var opts='<option value="all">All incidents</option>'+Store.all('incidents').map(function(i){return '<option value="'+esc(i.id)+'" '+(resourceIncident===i.id?'selected':'')+'>'+esc(i.id)+' · '+esc(i.title||i.type||i.status)+'</option>';}).join('');
    var rows=Store.where(resourceMode==='actions'?'ops_actions':'deployments',function(d){return resourceIncident==='all'||d.incident_id===resourceIncident;}).slice().sort(function(a,b){return (b.time_ms||b.assigned_at_ms||0)-(a.time_ms||a.assigned_at_ms||0);});
    return '<div class="card"><div class="card-h"><h2>Incident resource log</h2></div><div class="filter-row"><select aria-label="Resource log incident" data-resource-incident>'+opts+'</select><select aria-label="Resource log view" data-resource-mode><option value="deployments" '+(resourceMode==='deployments'?'selected':'')+'>Resource deployments</option><option value="actions" '+(resourceMode==='actions'?'selected':'')+'>Operational actions</option></select><span class="badge outline">'+rows.length+' entries</span></div><table class="dtable"><thead><tr><th>Time</th><th>Incident</th><th>Resource / officer</th><th>Role / action</th><th>Status</th><th>ETA</th></tr></thead><tbody>'+rows.map(function(d){var u=Store.get('units',d.unit_id)||{};return '<tr><td class="mono">'+U.hhmm(d.time_ms||d.assigned_at_ms)+'</td><td>'+esc(d.incident_id)+'</td><td><b>'+esc(u.callsign||u.name||d.unit_id||d.by)+'</b></td><td>'+esc(d.role||d.action)+'</td><td><span class="pill neut">'+esc(d.status||u.status||'Not recorded')+'</span></td><td class="mono">'+(d.eta_ms?U.hhmm(d.eta_ms):'—')+'</td></tr>';}).join('')+(rows.length?'':'<tr><td colspan="6" class="empty">No resources logged for this incident.</td></tr>')+'</tbody></table></div>';
  }
  function resourceOverview(){
    var units=Store.all('units'),deployed=units.filter(function(u){return !!u.incident_id;}),divisions={};
    deployed.forEach(function(u){var inc=Store.get('incidents',u.incident_id)||{};divisions[u.division||inc.division||'Unassigned']=true;});
    return '<div class="card resource-overview-card"><div class="card-h">'+ic('users',16)+'<h2>Resource overview</h2></div><div class="resource-metrics">'+
      [['Resources',units.length],['Deployed',deployed.length],['Unassigned',units.length-deployed.length],['Divisions deployed',Object.keys(divisions).length]].map(function(m){return '<div class="resource-metric"><small>'+m[0]+'</small><strong>'+m[1]+'</strong></div>';}).join('')+'</div></div>';
  }
  function operationalIncidents(){
    var list=Rules.sortIncidents(Store.where('incidents',function(i){return i.status!=='Closed'&&(!pref('operationalIncidents').severity||pref('operationalIncidents').severity==='all'||i.severity===pref('operationalIncidents').severity);})).slice(0,Number(pref('operationalIncidents').limit)||5);
    return '<div class="card"><div class="card-h">'+ic('alert',16)+'<h2>Priority incidents</h2></div><div class="dash-incident-list">'+list.map(function(i){var n=Store.where('units',function(u){return u.incident_id===i.id;}).length;return '<button class="dash-incident" data-dash-incident="'+esc(i.id)+'"><span class="dash-incident-top"><b>'+esc(i.id)+'</b><span class="pill '+(i.severity==='Critical'?'bad':i.severity==='High'?'warn':'neut')+'">'+esc(i.severity)+'</span></span><span>'+esc(i.title)+'</span><small>'+(enabled('operationalIncidents','location')?esc(i.place):'')+(enabled('operationalIncidents','location')&&enabled('operationalIncidents','units')?' · ':'')+(enabled('operationalIncidents','units')?n+' units':'')+'</small></button>';}).join('')+(list.length?'':'<div class="empty">No open incidents.</div>')+'</div></div>';
  }
  function unitBoard(){
    var rows=Store.all('units').filter(function(u){return (!pref('unitBoard').division||pref('unitBoard').division==='all'||u.division===pref('unitBoard').division)&&(!pref('unitBoard').deployment||pref('unitBoard').deployment==='all'||(pref('unitBoard').deployment==='deployed'?!!u.incident_id:!u.incident_id));}).slice().sort(function(a,b){return Number(!!b.incident_id)-Number(!!a.incident_id);});
    return '<div class="card"><div class="card-h">'+ic('users',16)+'<h2>Resource roster</h2><span class="num">'+rows.length+'</span></div><table class="dtable"><thead><tr><th>Call sign</th><th>Type</th><th>Incident</th><th>Status</th></tr></thead><tbody>'+rows.map(function(u){return '<tr><td><b>'+esc(u.callsign||u.name||u.id)+'</b></td><td>'+esc(u.type||u.kind||u.role||'Unit')+'</td><td class="mono">'+esc(u.incident_id||'Unassigned')+'</td><td><span class="pill '+(u.incident_id?'ok':'neut')+'">'+esc(u.status||'Not recorded')+'</span></td></tr>';}).join('')+(rows.length?'':'<tr><td colspan="4" class="empty">No resources available.</td></tr>')+'</tbody></table></div>';
  }
  function operationalActivity(){
    var rows=Store.all('ops_actions').slice().sort(function(a,b){return (b.time_ms||0)-(a.time_ms||0);}).slice(0,Number(pref('operationalActivity').limit)||8);
    return '<div class="card"><div class="card-h">'+ic('radio',16)+'<h2>Operational activity</h2></div><div class="dash-activity">'+rows.map(function(r){return '<div><time>'+U.hhmm(r.time_ms)+'</time><span><b>'+esc(r.incident_id||'Operations')+'</b><p>'+esc(r.action||r.note||r.description||'Resource update')+'</p><small>'+(enabled('operationalActivity','source')?esc(r.by||r.unit_id||'Control Room'):'')+'</small></span></div>';}).join('')+(rows.length?'':'<div class="empty">No operational updates.</div>')+'</div></div>';
  }
  function render(){
    var root=U.$('#dash');if(!root||resizing)return;root.classList.toggle('is-customizing',editing);
    order=order.filter(function(id){return DEFINITIONS.some(function(d){return d[0]===id;});});DEFINITIONS.forEach(function(d){if(order.indexOf(d[0])<0)order.push(d[0]);});
    var command=document.createElement('div');command.innerHTML=rowCommand();var pair=command.querySelectorAll('.card');
    var content={command:pair[1].outerHTML,performance:pair[0].outerHTML,resources:resourceCard(),hourly:hourlyCard(),silent:silentCard(),lost:lostCard(),operators:operatorCard(),resourceOverview:resourceOverview(),operationalIncidents:operationalIncidents(),unitBoard:unitBoard(),operationalActivity:operationalActivity()};
    root.dataset.role=role;root.style.setProperty('--dashboard-accent',PROFILES[role].accent);
    root.innerHTML='<div class="dashboard-toolbar"><div class="dashboard-heading"><small>MISSION DASHBOARD</small><h2>'+esc(PROFILES[role].subtitle)+'</h2></div><span class="spacer"></span><button class="btn" data-dashboard-config aria-expanded="'+editing+'">'+(editing?'Done':'Customize dashboard')+'</button><button class="btn" data-layout-undo '+(layoutUndo?'':'disabled')+'>Undo layout change</button><button class="btn" data-dashboard-reset>Reset layout</button></div>'+(editing?'<div class="dashboard-config">'+order.map(function(id){var c=config(id),d=DEFINITIONS.filter(function(d){return d[0]===id;})[0];return '<div class="widget-library-item"><label><input type="checkbox" data-widget-visible="'+id+'" '+(c.visible?'checked':'')+'> '+d[1]+'</label><button class="btn sm" data-widget-settings="'+id+'">Settings</button></div>';}).join('')+'<p>Drag the grip to move a widget. Drag its lower-right corner to resize. Changes save automatically for this profile.</p></div>':'')+'<div class="dashboard-grid">'+order.map(function(id){var c=config(id);if(!c.visible)return '';return '<section class="dash-widget '+((layouts[id]||{}).compact?'dense':'')+'" data-widget="'+id+'" data-wide="'+(c.span>=9||c.widthPct>=70)+'" style="flex-basis:'+(c.widthPct?c.widthPct+'%':'calc('+c.span/12*100+'% - '+(16*(1-c.span/12))+'px)')+';grid-column:span '+c.span+';height:'+c.height+'px;--widget-height:'+c.height+'px"><div class="widget-tools"><button type="button" class="widget-drag-handle" data-widget-drag="'+id+'" aria-label="Move '+id+' widget. Use arrow keys to reorder." title="Drag to move. Arrow keys also reorder.">⠿</button><button class="iconbtn widget-menu" data-widget-settings="'+id+'" aria-label="Configure '+id+' widget" title="Widget settings">⋯</button></div><div class="widget-content">'+configuredContent(id,content[id]).replace(/(<table\b[\s\S]*?<\/table>)/g,'<div class="dashboard-table-scroll" tabindex="0" role="region" aria-label="Scrollable table">$1</div>')+'</div><button class="widget-resize" aria-label="Resize '+id+' widget. Drag to resize or use arrow keys" data-widget-resize="'+id+'" title="Drag this corner to resize"></button></section>';}).join('')+'</div>';
  }
  function rememberLayout(){layoutUndo={role:role,layouts:JSON.parse(JSON.stringify(layouts)),order:order.slice()};}
  function moveWidget(id,target,after){
    if(id===target||order.indexOf(id)<0||order.indexOf(target)<0)return false;
    var next=order.filter(function(x){return x!==id;}),index=next.indexOf(target)+(after?1:0);next.splice(index,0,id);
    if(next.join('|')===order.join('|'))return false;
    rememberLayout();order=next;saveLayout();return true;
  }
  function initWidgetMoving(root){
    root.addEventListener('keydown',function(e){var h=e.target.closest('[data-widget-drag]');if(!h||!/^Arrow(Up|Down|Left|Right)$/.test(e.key))return;e.preventDefault();var id=h.dataset.widgetDrag,visible=order.filter(function(x){return config(x).visible;}),i=visible.indexOf(id),forward=e.key==='ArrowDown'||e.key==='ArrowRight',target=visible[i+(forward?1:-1)];if(target&&moveWidget(id,target,forward)){render();root.querySelector('[data-widget-drag="'+id+'"]').focus();UI.toast('Widget moved. Layout saved.');}});
    root.addEventListener('pointerdown',function(e){
      var handle=e.target.closest('[data-widget-drag]');if(!handle||e.button!==0)return;
      e.preventDefault();var id=handle.dataset.widgetDrag,widget=handle.closest('.dash-widget'),startX=e.clientX,startY=e.clientY,active=false,ghost=null,target=null,after=false,lastY=e.clientY,raf=0;
      handle.setPointerCapture(e.pointerId);resizing=true;
      function clearTargets(){root.querySelectorAll('.widget-drop-before,.widget-drop-after').forEach(function(w){w.classList.remove('widget-drop-before','widget-drop-after');});}
      function scroll(){if(!active)return;var scroller=root.closest('.screen')||root;var delta=lastY<110?-14:lastY>window.innerHeight-85?14:0;if(delta){var node=scroller;while(node&&node.scrollHeight<=node.clientHeight+1)node=node.parentElement;if(node)node.scrollTop+=delta;else window.scrollBy(0,delta);}raf=requestAnimationFrame(scroll);}
      function move(ev){lastY=ev.clientY;if(!active&&Math.hypot(ev.clientX-startX,ev.clientY-startY)<5)return;
        if(!active){active=true;widget.classList.add('widget-is-dragging');document.body.classList.add('widget-dragging');ghost=document.createElement('div');ghost.className='widget-drag-preview';ghost.textContent=DEFINITIONS.filter(function(d){return d[0]===id;})[0][1];document.body.appendChild(ghost);raf=requestAnimationFrame(scroll);}
        ghost.style.left=(ev.clientX+16)+'px';ghost.style.top=(ev.clientY+12)+'px';clearTargets();target=null;
        var hit=document.elementFromPoint(ev.clientX,ev.clientY),candidate=hit&&hit.closest('.dash-widget');if(candidate&&candidate!==widget&&root.contains(candidate)){var r=candidate.getBoundingClientRect();after=ev.clientY>r.top+r.height/2;target=candidate.dataset.widget;candidate.classList.add(after?'widget-drop-after':'widget-drop-before');}
      }
      function end(ev){cancelAnimationFrame(raf);handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',cancel);document.removeEventListener('keydown',escape);clearTargets();widget.classList.remove('widget-is-dragging');document.body.classList.remove('widget-dragging');if(ghost)ghost.remove();resizing=false;if(ev.type!=='pointercancel'&&target&&moveWidget(id,target,after)){render();root.querySelector('[data-widget-drag="'+id+'"]').focus();UI.toast('Widget moved. Layout saved.');}}
      function cancel(){end({type:'pointercancel'});}function escape(ev){if(ev.key==='Escape')cancel();}
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',cancel);document.addEventListener('keydown',escape);
    });
  }
  function rowCommand() {
    var psp = pspAll();
    return '<div class="drow c2">' +
      '<div class="card"><div class="card-h">' + ic('shield', 16) + '<h2>PSP performance</h2></div>' +
      '<div class="kpis">' + kpi('PSP answered with service', (psp * 100).toFixed(1) + '%', '', psp >= 0.9 ? 'good' : 'badk') +
      '<div class="mini-box"><div class="kl">' + ic('clock', 12) + 'Answered &lt;10s</div><div class="kv">' + (totA - totLate) + '<small> / ' + totA + '</small></div></div>' +
      '</div><div class="kpis" style="margin-top:12px">' +
      kpi('Shift answered', totA, '', 'good', true) + kpi('Shift lost', totL, '', 'badk', true) +
      kpi('Abandoned', Math.round(totL * 0.4), '', 'warnk', true) + '</div></div>' +
      '<div class="card"><div class="card-h">' + ic('radio', 16) + '<h2>Command bar</h2>' +
      '<span class="spacer"></span><span class="badge live">LIVE</span></div>' +
      '<div class="kpis">' +
      kpi('Ongoing calls', bar.ongoing, '', 'good') +
      kpi('In queue', bar.queue, '', bar.queue > 6 ? 'badk' : 'warnk') +
      kpi('Longest wait', bar.wait + ' <small>min</small>') +
      '</div><div class="legend2" style="margin-top:14px">' + ic('info', 12) + ' Updates every 15 seconds while the page is open.</div></div>' +
      '</div>';
  }
  function hourlyCard() {
    var table='<table class="dtable"><thead><tr><th>Hour</th><th>Answered</th><th>Lost</th><th>PSP</th></tr></thead><tbody>'+HOURS.map(function(x){var a=x.a==null?null:x.a+(x.current?liveAnswered:0);return '<tr><td>'+x.h+'</td><td>'+(a==null?'—':a)+'</td><td>'+(x.l==null?'—':x.l)+'</td><td>'+(a==null?'—':((a-x.late)/a*100).toFixed(1)+'%')+'</td></tr>';}).join('')+'</tbody></table>';
    var points=function(key){return HOURS.map(function(x,i){if(x.a==null)return '';var a=x.a+(x.current?liveAnswered:0),v=key==='a'?a:key==='l'?x.l:(a-x.late)/a*30;return (65+i*73)+','+(235-v/30*190);}).filter(Boolean).join(' ');};
    var chart='<svg class="call-load-chart" viewBox="0 0 940 280" role="img" aria-label="Hourly answered calls, lost calls and PSP percentage"><rect x="612" y="30" width="73" height="205" fill="#5aa9ff12"/><rect x="685" y="30" width="190" height="205" fill="#ffffff03"/>'+[0,10,20,30].map(function(n){var y=235-n/30*190;return '<line x1="65" y1="'+y+'" x2="875" y2="'+y+'" stroke="#ffffff14"/><text x="45" y="'+(y+4)+'" text-anchor="end">'+n+'</text><text x="892" y="'+(y+4)+'">'+Math.round(n/30*100)+'%</text>';}).join('')+'<text x="65" y="18">CALLS</text><text x="865" y="18">PSP %</text>'+HOURS.map(function(x,i){return '<text x="'+(65+i*73)+'" y="263" text-anchor="middle">'+x.h.slice(0,5)+'</text>';}).join('')+[['a','#E9EFF8','answered'],['l','#F57591','lost'],['p','#56D5AD','psp']].map(function(v){return enabled('hourly',v[2])?'<polyline points="'+points(v[0])+'" fill="none" stroke="'+v[1]+'" stroke-width="3" stroke-linejoin="round"/>':'';}).join('')+'<text x="627" y="38" fill="#79bdff">LIVE</text></svg>';
    return '<div class="card hourly-card"><div class="card-h"><h2>Hourly call load</h2><span class="spacer"></span><button class="btn sm" data-hourly-toggle aria-pressed="'+hourlyTable+'">'+(hourlyTable?'Show chart':'Hourly breakdown')+'</button></div><div class="hourly-meta"><span class="pill ok">PSP target ≥ 90%</span><span>08:00 – 20:00 · 12 h shift</span></div><div class="chart-key"><span style="color:#E9EFF8">● Answered</span><span style="color:#F57591">● Lost calls</span><span style="color:#56D5AD">● PSP %</span><span class="muted">Upcoming hours shown when available</span></div>'+(hourlyTable?table:chart)+(enabled('hourly','totals')?'<div class="hourly-totals"><span>SHIFT TOTAL</span><div>Answered <b>'+totA+'</b></div><div>Lost <b class="badk">'+totL+'</b></div><div>Live PSP <b class="good">'+(pspAll()*100).toFixed(1)+'%</b></div></div>':'')+'</div>';
  }
  function shiftCard() {
    var psp = pspAll();
    return '<div class="card"><div class="card-h">' + ic('clock', 16) + '<h2>Shift totals</h2><span class="spacer"></span><span class="badge outline">12 h shift</span></div>' +
      '<div class="kpis">' + kpi('Answered', totA, 'calls', 'good') + kpi('Lost', totL, 'calls', 'badk') + kpi('Live PSP', (psp * 100).toFixed(1) + '%', '', psp >= 0.9 ? 'good' : 'badk') + '</div>' +
      '<div class="facts" style="margin-top:14px">' +
      '<div class="fact"><div class="fl">Calls a minute (peak)</div><div class="fv">4.2</div></div>' +
      '<div class="fact"><div class="fl">Average answer</div><div class="fv">7 s</div></div>' +
      '<div class="fact"><div class="fl">Average call</div><div class="fv">2 m 14 s</div></div>' +
      '<div class="fact"><div class="fl">Operators on shift</div><div class="fv">' + (OPS.reduce(function (s, g) { return s + g.list.length; }, 0) + LOGGED_OUT) + '</div></div>' +
      '</div>' +
      '</div>';
  }
  function rangeSeg() {
    return '<span class="seg">' + RANGES.map(function (r) {
      return '<button data-range="' + r[0] + '" class="' + (range === r[0] ? 'on' : '') + '">' + r[1] + '</button>';
    }).join('') + '</span>';
  }
  function silentCard() {
    var rows = SILENT.filter(function (s) { return inRange(s.t); });
    return '<div class="card"><div class="card-h">' + ic('phone', 16) + '<h2>Silent calls</h2>' +
      '<span class="num">' + rows.length + '</span><span class="spacer"></span>' + rangeSeg() + '</div>' +
      '<table class="dtable"><thead><tr><th>No.</th><th>Phone no.</th><th>Time</th><th class="r">Count</th><th>Action / status</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (s, i) {
        return '<tr><td class="mono">' + (i === 0 && s.flag ? '<span class="badk">' + ic('alert', 12) + '</span> ' : '') + (i + 1) + '</td>' +
          '<td class="mono"><b>' + esc(s.no) + '</b></td><td class="mono">' + U.hhmmss(U.parseT(s.t)) + '</td>' +
          '<td class="r"><b>' + s.n + '</b>' + (s.n > 1 ? ' <span class="muted">' + ic('chevD', 12) + '</span>' : '') + '</td>' +
          '<td>' + (s.action ? '<span class="pill ' + (s.action === 'REPEATED CALLER' ? 'warn' : 'neut') + '">' + esc(s.action) + '</span>' : '<span class="muted">—</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty">No silent calls in this time range.</div></td></tr>') +
      '</tbody></table></div>';
  }
  function lostCard(){
    var rows=LOST.filter(function(r){return inRange(r.t)&&(showResolved||!isResolved(r));});
    return '<div class="card"><div class="card-h"><h2>Lost calls</h2><span class="num">'+rows.length+'</span></div><div class="filter-row">'+rangeSeg()+'<label><input type="checkbox" data-lost-show '+(showResolved?'checked':'')+'> Show resolved</label></div><table class="dtable"><thead><tr><th>Resolved</th><th>Start</th><th>Duration</th><th>Phone</th><th>Callback status</th></tr></thead><tbody>'+rows.map(function(r){return '<tr class="'+(isResolved(r)?'call-resolved':'')+'"><td><input type="checkbox" data-lost-resolve="'+esc(lostKey(r))+'" aria-label="Mark call from '+esc(r.no)+' at '+esc(r.t)+' resolved" '+(isResolved(r)?'checked':'')+'></td><td class="mono">'+U.hhmmss(U.parseT(r.t))+'</td><td>'+hm(r.dur)+'</td><td class="mono">'+esc(r.no)+'</td><td><span class="pill '+(isResolved(r)?'ok':'warn')+'">'+(isResolved(r)?'Resolved':esc(r.st))+'</span></td></tr>';}).join('')+(rows.length?'':'<tr><td colspan="5" class="empty">No unresolved lost calls. Enable Show resolved to review completed calls.</td></tr>')+'</tbody></table><p class="legend2">Tick a call after completing the callback. Untick it in Show resolved to reopen.</p></div>';
  }
  function operatorCard() {
    var hidden=pref('operators').hiddenOperators||[],all=OPS.filter(function(g){return enabled('operators',g.name);}).map(function(g){return {name:g.name,colour:(pref('operators').colours||{})[g.name]||g.colour,list:g.list.filter(function(p){return passFilter(p)&&hidden.indexOf(p.ext)<0;})};});
    return '<div class="card operator-card"><div class="card-h"><h2>Operator Status</h2><span class="spacer"></span><div class="operator-filters"><div class="operator-filter"><span class="muted">SITE</span><span class="seg">'+['All Sites','Site 1','Site 2'].map(function(v){return '<button data-site="'+v+'" class="'+(siteF===v?'on':'')+'">'+v+'</button>';}).join('')+'</span></div><div class="operator-filter"><span class="muted">LANG</span><span class="seg">'+['ALL','EN','CH','MS','TM'].map(function(v){return '<button data-lang="'+v+'" class="'+(langF===v?'on':'')+'">'+v+'</button>';}).join('')+'</span></div></div></div><div class="operator-status-totals">'+all.map(function(g){return '<div style="--status-colour:'+g.colour+'"><span>'+g.name+'</span><b>'+g.list.length+'</b></div>';}).join('')+'</div><div class="operator-strip">'+all.map(function(g){return '<div class="operator-status-group" style="--status-colour:'+g.colour+'"><span class="operator-group-label">'+g.name+'</span><div class="operator-group-people">'+g.list.map(function(p){return '<div class="operator-avatar-card" title="'+esc(p.ini+' · '+g.name)+'"><span class="operator-ring">'+p.ini+'</span>'+(enabled('operators','timer')?'<b class="operator-timer">'+Math.floor(p.on/60)+':'+U.pad(p.on%60)+'</b>':'')+(enabled('operators','languages')?'<div class="operator-language-chips">'+p.langs.map(function(l){return '<span>'+l+'</span>';}).join('')+'</div>':'')+(enabled('operators','extension')?'<small>Ext '+p.ext+'</small>':'')+(enabled('operators','site')?'<small>'+p.site+'</small>':'')+'</div>';}).join('')+(g.list.length?'':'<small class="muted">No operators</small>')+'</div></div>';}).join('')+'</div></div>';
  }
  function passFilter(p){return (siteF==='All Sites'||p.site===siteF)&&(langF==='ALL'||p.langs.indexOf(langF)>=0);}
  var CONTENT_FIELDS={
    lost:['Resolved','Start','Duration','Phone','Callback status'],silent:['No.','Phone no.','Time','Count','Action / status'],unitBoard:['Call sign','Type','Incident','Status'],resources:['Time','Incident','Resource / officer','Role / action','Status','ETA'],
    command:['Ongoing calls','In queue','Longest wait'],performance:['PSP answered with service','Shift answered','Shift lost','Abandoned'],shift:['Answered','Lost','Live PSP'],resourceOverview:['Resources','Deployed','Unassigned','Divisions deployed']
  };
  function configuredContent(id,html){
    if(!CONTENT_FIELDS[id])return html;var box=document.createElement('div');box.innerHTML=html;
    box.querySelectorAll('table').forEach(function(table){var headers=Array.from(table.querySelectorAll('thead th'));headers.forEach(function(th,index){if(enabled(id,'field:'+th.textContent.trim()))return;table.querySelectorAll('tr').forEach(function(row){if(row.children[index]&&row.children[index].colSpan===1)row.children[index].hidden=true;});});});
    box.querySelectorAll('.kpi,.resource-metric').forEach(function(metric){var label=metric.querySelector('.kl,small');if(label&&!enabled(id,'field:'+label.textContent.trim()))metric.hidden=true;});
    return box.innerHTML;
  }
  function widgetSettings(id){
    var c=config(id),d=DEFINITIONS.filter(function(x){return x[0]===id;})[0],draft=JSON.parse(JSON.stringify(pref(id)));
    var toggle=function(key,label){return '<label class="widget-option"><span>'+label+'</span><input type="checkbox" data-pref="'+key+'" '+(enabled(id,key)?'checked':'')+'></label>';};
    var extra=id==='operators'?'<h4>Display</h4>'+[['languages','Languages'],['extension','Extension'],['timer','Timer'],['site','Site']].map(function(x){return toggle(x[0],x[1]);}).join('')+'<h4>Status visibility & colour</h4>'+OPS.map(function(g){return '<div class="widget-status-option">'+toggle(g.name,g.name)+'<input type="color" aria-label="'+g.name+' colour" data-colour="'+g.name+'" value="'+((draft.colours||{})[g.name]||g.colour)+'"></div>';}).join('')+'<h4>Operators</h4><input type="search" data-operator-search placeholder="Search initials or extension" aria-label="Search operators"><div class="widget-operator-options">'+OPS.map(function(g){return g.list.map(function(p){return '<label class="widget-option" data-operator-row="'+p.ini.toLowerCase()+' '+p.ext+'"><span>'+p.ini+' <small>· '+p.ext+' · '+p.site+'</small></span><input type="checkbox" data-operator="'+p.ext+'" '+((draft.hiddenOperators||[]).indexOf(p.ext)<0?'checked':'')+'></label>';}).join('');}).join('')+'</div>':id==='hourly'?'<h4>Chart display</h4>'+[['answered','Answered calls'],['lost','Lost calls'],['psp','PSP percentage'],['totals','Shift totals']].map(function(x){return toggle(x[0],x[1]);}).join(''):'';
    function choice(key,label,options,fallback){return '<label class="widget-config-choice"><span>'+label+'</span><select data-config-value="'+key+'">'+options.map(function(pair){return '<option value="'+pair[0]+'" '+(String(draft[key]||fallback)===String(pair[0])?'selected':'')+'>'+pair[1]+'</option>';}).join('')+'</select></label>';}
    if(id==='operationalIncidents')extra='<h4>Incident filters</h4>'+choice('severity','Severity',[['all','All severities'],['Critical','Critical'],['High','High'],['Low','Low']],'all')+choice('limit','Incidents shown',[[3,'3'],[5,'5'],[10,'10'],[20,'20']],5)+'<h4>Details</h4>'+toggle('location','Location')+toggle('units','Deployed-unit count');
    if(id==='unitBoard')extra='<h4>Resource filters</h4>'+choice('division','Division',[['all','All divisions']].concat(Array.from(new Set(Store.all('units').map(function(u){return u.division;}).filter(Boolean))).sort().map(function(v){return [v,v];})),'all')+choice('deployment','Deployment',[['all','All resources'],['deployed','Deployed'],['unassigned','Unassigned']],'all');
    if(id==='operationalActivity')extra='<h4>Updates</h4>'+choice('limit','Updates shown',[[5,'5'],[8,'8'],[15,'15'],[30,'30']],8)+toggle('source','Show reporting officer / resource');
    if(CONTENT_FIELDS[id])extra+='<h4>'+(['lost','silent','unitBoard','resources'].indexOf(id)>=0?'Visible columns':'Visible metrics')+'</h4>'+CONTENT_FIELDS[id].map(function(label){return toggle('field:'+label,label);}).join('');
    var dialog=UI.dialog({title:d[1]+' configuration',body:'<div class="widget-config-form">'+extra+'</div>',foot:'<button class="btn" data-setting-reset>Reset configuration</button><button class="btn" data-setting-cancel>Cancel</button><button class="btn primary" data-setting-save>Save</button>'});
    dialog.el.classList.add('dashboard-settings-dialog');
    dialog.el.addEventListener('input',function(e){var t=e.target;if(t.hasAttribute('data-operator-search'))dialog.el.querySelectorAll('[data-operator-row]').forEach(function(row){row.hidden=row.dataset.operatorRow.indexOf(t.value.toLowerCase())<0;});});
    dialog.el.addEventListener('click',function(e){if(e.target.closest('[data-setting-cancel]'))dialog.close();if(e.target.closest('[data-setting-reset]')){delete preferences[id];U.lsSet('dashboardDisplay.v177',preferences);saveLayout();dialog.close();render();widgetSettings(id);}if(e.target.closest('[data-setting-save]')){dialog.el.querySelectorAll('[data-pref]').forEach(function(t){draft[t.dataset.pref]=t.checked;});dialog.el.querySelectorAll('[data-colour]').forEach(function(t){(draft.colours||(draft.colours={}))[t.dataset.colour]=t.value;});if(id==='operators')draft.hiddenOperators=Array.from(dialog.el.querySelectorAll('[data-operator]')).filter(function(t){return !t.checked;}).map(function(t){return t.dataset.operator;});dialog.el.querySelectorAll('[data-config-value]').forEach(function(t){draft[t.dataset.configValue]=t.value;});preferences[id]=draft;U.lsSet('dashboardDisplay.v177',preferences);dialog.close();render();}});
  }
  // ---------- live ----------
  function tickLive() {
    bumpBar();
    liveAnswered += Math.random() < 0.5 ? 1 : 0;
    OPS.forEach(function (g) { g.list.forEach(function (p) { p.on += 15; }); });
    if (Math.random() < 0.4) {
      SILENT.unshift({ no: (Math.random() < 0.5 ? '9' : '8') + (100 + Math.random() * 899 | 0) + ' ' + (1000 + Math.random() * 8999 | 0), t: new Date().toISOString(), n: 1 });
      if (SILENT.length > 16) SILENT.pop();
    }
    if (Math.random() < 0.3) {
      LOST.unshift({ t: new Date().toISOString(), dur: 10 + (Math.random() * 120 | 0), no: '9889 2013',
        st: ['Successful', 'Caller called', 'Unsuccessful'][Math.random() * 3 | 0] });
      if (LOST.length > 16) LOST.pop();
    }
    if (App.screen() === 'dash' && !U.$('#dash details[open]') && !editing) render();
  }

  function init() {
    paintUserMenu();
    var userMenu=document.getElementById('dashboardUserMenu');
    if(userMenu){
      userMenu.addEventListener('click',function(e){var button=e.target.closest('[data-dashboard-user]');if(!button)return;changeProfile(button.dataset.dashboardUser);userMenu.open=false;userMenu.querySelector('summary').focus();});
      document.addEventListener('pointerdown',function(e){if(!userMenu.contains(e.target))userMenu.open=false;});
      userMenu.addEventListener('keydown',function(e){if(e.key==='Escape'){userMenu.open=false;userMenu.querySelector('summary').focus();}});
    }
    U.$('#dash').addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-range]'))) { range = t.getAttribute('data-range'); U.lsSet('dashRange', range); render(); }
      if ((t = e.target.closest('[data-site]'))) { siteF = t.getAttribute('data-site'); U.lsSet('dashSite', siteF); render(); }
      if ((t = e.target.closest('[data-lang]'))) { langF = t.getAttribute('data-lang'); U.lsSet('dashLang', langF); render(); }
    });
    var root=U.$('#dash');initWidgetMoving(root);
    root.addEventListener('click',function(e){var t;if((t=e.target.closest('[data-widget-settings]'))){widgetSettings(t.dataset.widgetSettings);return;}if(e.target.closest('[data-hourly-toggle]')){hourlyTable=!hourlyTable;render();return;}if((t=e.target.closest('[data-dashboard-role]'))){changeProfile(t.dataset.dashboardRole);return;}if((t=e.target.closest('[data-dash-incident]'))){App.openCase(t.dataset.dashIncident);return;}if(e.target.closest('[data-dashboard-config]')){editing=!editing;render();}if(e.target.closest('[data-layout-undo]')&&layoutUndo&&layoutUndo.role===role){layouts=layoutUndo.layouts;order=layoutUndo.order;layoutUndo=null;saveLayout();render();return;}if(e.target.closest('[data-dashboard-reset]')){rememberLayout();layouts={};order=DEFINITIONS.map(function(d){return d[0];});saveLayout();render();}if((t=e.target.closest('[data-widget-hide]'))){var id=t.dataset.widgetHide;layouts[id]=Object.assign({},config(id),layouts[id],{visible:false});saveLayout();render();}if((t=e.target.closest('[data-widget-move]'))){var id=t.dataset.widgetMove,i=order.indexOf(id),j=Math.max(0,Math.min(order.length-1,i+Number(t.dataset.direction)));order.splice(i,1);order.splice(j,0,id);saveLayout();render();}});
    root.addEventListener('change',function(e){var t=e.target,id=t.dataset.widgetVisible||t.dataset.widgetWidth||t.dataset.widgetHeight||t.dataset.widgetDense;
      if(id){rememberLayout();var c=Object.assign({},config(id),layouts[id]);if(t.dataset.widgetVisible)c.visible=t.checked;if(t.dataset.widgetWidth)c.span=Number(t.value);if(t.dataset.widgetHeight)c.height=Math.max(180,Math.min(800,Number(t.value)||300));if(t.dataset.widgetDense)c.compact=t.checked;layouts[id]=c;saveLayout();render();}
      if(t.hasAttribute('data-lost-resolve')){resolved[t.dataset.lostResolve]=t.checked;U.lsSet('lostCallResolved.v2',resolved);render();}
      if(t.hasAttribute('data-lost-show')){showResolved=t.checked;U.lsSet('lostShowResolved',showResolved);render();}
      if(t.hasAttribute('data-resource-incident')){resourceIncident=t.value;U.lsSet('resourceIncident',resourceIncident);render();}
      if(t.hasAttribute('data-resource-mode')){resourceMode=t.value;U.lsSet('resourceMode',resourceMode);render();}
    });
    function resizeWidget(id,width,height){var widget=root.querySelector('[data-widget="'+id+'"]'),grid=widget.parentNode;var pct=Math.max(Math.min(220,grid.clientWidth),Math.min(grid.clientWidth,width))/grid.clientWidth*100;height=Math.round(Math.max(180,Math.min(1600,height)));layouts[id]=Object.assign({},config(id),layouts[id],{widthPct:pct,height:height,visible:true});widget.style.flexBasis=pct+'%';widget.style.height=height+'px';widget.style.setProperty('--widget-height',height+'px');}
    root.addEventListener('keydown',function(e){var handle=e.target.closest('[data-widget-resize]');if(!handle||!/^Arrow(Left|Right|Up|Down)$/.test(e.key))return;e.preventDefault();var widget=handle.closest('.dash-widget'),r=widget.getBoundingClientRect(),step=e.shiftKey?40:10;rememberLayout();resizeWidget(handle.dataset.widgetResize,r.width+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),r.height+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0));saveLayout();});
    root.addEventListener('pointerdown',function(e){var handle=e.target.closest('[data-widget-resize]');if(!handle||e.button!==0)return;e.preventDefault();var id=handle.dataset.widgetResize,widget=handle.closest('.dash-widget'),r=widget.getBoundingClientRect(),startX=e.clientX,startY=e.clientY;rememberLayout();resizing=true;widget.classList.add('is-resizing');handle.setPointerCapture(e.pointerId);
      function move(ev){resizeWidget(id,r.width+ev.clientX-startX,r.height+ev.clientY-startY);}
      function end(){resizing=false;widget.classList.remove('is-resizing');handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);saveLayout();render();}handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
    });
    U.on('data',function(){if(window.App&&App.screen()==='dash')render();});
    U.on('live', tickLive);
  }

  function openWidget(id){var target=PROFILES[role].widgets.some(function(w){return w[0]===id;})?role:Object.keys(PROFILES).find(function(r){return PROFILES[r].widgets.some(function(w){return w[0]===id;});});if(!target)return;if(target!==role){if(window.MissionAccount&&MissionAccount.switchProfile)MissionAccount.switchProfile(target);else changeProfile(target);UI.toast('Opened '+(target==='IWG'?'IMO':target)+' dashboard');}layouts[id]=Object.assign({},layouts[id],{visible:true});saveLayout();render();}
  window.Dash = { openWidget:openWidget,init: init, render: render, config:config, profile:function(){return role;},changeProfile:changeProfile, lostKey:lostKey, isResolved:isResolved };
})();
