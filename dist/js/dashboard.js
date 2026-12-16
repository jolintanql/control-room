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
      { ini: 'SY', name: 'Sarah Yeo', ext: '10201', langs: ['EN', 'CH'], site: 'Site 1', on: 48 },
      { ini: 'RZ', name: 'Ryan Zheng', ext: '10206', langs: ['EN'], site: 'Site 1', on: 165 },
      { ini: 'KC', name: 'Karen Chua', ext: '10208', langs: ['EN', 'CH'], site: 'Site 2', on: 92 },
      { ini: 'JT', name: 'Jonathan Tan', ext: '10403', langs: ['EN', 'MS'], site: 'Site 1', on: 214 }
    ]),
    opsGroup('In call', '#FFB020', [
      { ini: 'LL', name: 'Lydia Lim', ext: '10403', langs: ['EN', 'TM'], site: 'Site 2', on: 74 },
      { ini: 'OP', name: 'Oliver Pillai', ext: '10207', langs: ['EN', 'TM'], site: 'Site 1', on: 310 },
      { ini: 'SY', name: 'Samuel Yap', ext: '10306', langs: ['EN', 'CH'], site: 'Site 2', on: 185 }
    ]),
    opsGroup('On task', '#FDE68A', [
      { ini: 'JJ', name: 'Jasmine Jiang', ext: '15206', langs: ['EN', 'CH'], site: 'Site 2', on: 380 },
      { ini: 'AN', name: 'Aisha Noor', ext: '10807', langs: ['EN', 'MS'], site: 'Site 1', on: 915 }
    ]),
    opsGroup('Away', '#FF4D5E', [
      { ini: 'DL', name: 'Daniel Lee', ext: '10808', langs: ['EN', 'TM'], site: 'Site 2', on: 125 },
      { ini: 'QW', name: 'Qistina Wong', ext: '12253', langs: ['EN', 'TM'], site: 'Site 1', on: 280 }
    ])
  ];
  OPS.push(opsGroup('Logged out', '#8994A7', [{ini: 'HB', name: 'Hannah Boh', ext:'10902',langs:['EN'],site:'Site 2',on:0}]));
  var operatorClockStart=Date.now();
  var operatorWarningSeconds={'In call':300,'On task':900};
  function operatorElapsed(person,status,now){
    return person.on+(status==='Logged out'?0:Math.max(0,Math.floor((now-operatorClockStart)/1000)));
  }
  function operatorClockText(seconds){
    return Math.floor(seconds/60)+':'+U.pad(seconds%60);
  }
  function refreshOperatorTimers(root,now){
    root.querySelectorAll('[data-operator-start-seconds]').forEach(function(card){
      var status=card.dataset.operatorStatus;
      var elapsed=operatorElapsed({on:Number(card.dataset.operatorStartSeconds)},status,now);
      var timer=card.querySelector('.operator-timer');
      if(timer){
        timer.textContent=operatorClockText(elapsed);
        timer.setAttribute('aria-label','Time in status: '+hm(elapsed));
      }
      var warning=card.querySelector('.operator-duration-warning');
      if(warning)warning.hidden=elapsed<operatorWarningSeconds[status];
    });
  }
  var LOGGED_OUT = 0;
  var preferences=U.lsGet('dashboardDisplay.v177',{}), activeWidget, hourlyResizeTimer=null;
  var lostPreferences=preferences.lost;
  if(lostPreferences&&lostPreferences['field:Received']===undefined&&lostPreferences['field:Start']!==undefined){
    lostPreferences['field:Received']=lostPreferences['field:Start'];
  }
  function pref(id){
    return (activeWidget&&widgetType(activeWidget)===id?layouts[activeWidget]?.display:null)||preferences[id]||{};
  }
  function withWidget(id, action){
    var previous=activeWidget;
    activeWidget=id;
    try{return action();}finally{activeWidget=previous;}
  }
  function enabled(id,key){return pref(id)[key]!==false;}
  function useHourlyTable(){
    var width=widgetElement(activeWidget)?.clientWidth||window.innerWidth;
    var mode=view('hourlyMode','auto');
    return mode==='table'||(mode==='auto'&&width<900);
  }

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
  var liveAnswered = 0;
  var siteLiveAnswered=[0,0];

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
    { t: 'T-1m', dur: 34, no: '9834 2716' },
    { t: 'T-2m', dur: 52, no: '8216 4739' },
    { t: 'T-4m', dur: 19, no: '9648 2375' },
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
  var lostRange=U.lsGet('lostCallRange','shift');

  function inLostRange(timestamp,now){
    if(!Number.isFinite(timestamp)||timestamp>now)return false;
    var minutes=Number(view('lostRange',lostRange));
    if([15,30,60].includes(minutes))return timestamp>=now-minutes*60000;
    // Desk shifts change at 08:00 and 20:00 Singapore time.
    var offset=8*3600000, shiftStart=new Date(now+offset);
    var hour=shiftStart.getUTCHours();
    shiftStart.setUTCHours(hour<8?-4:hour<20?8:20,0,0,0);
    return timestamp>=shiftStart.getTime()-offset;
  }
  var siteOptions=['All Sites','Site 1','Site 2'];
  var siteF = U.lsGet('dashSite', 'All Sites'), langF = U.lsGet('dashLang', 'ALL');
  var metricSites=U.lsGet('dashboardMetricSites',{});
  var recentCallIncident=U.lsGet('dashboardRecentCallIncident','all');

  function inRange(t) { var r = RANGES.filter(function (x) { return x[0] === view('range',range); })[0] || RANGES[3]; return U.parseT(t) > Date.now() - r[2] * 60000; }
  function hm(s) { return Math.floor(s / 60) + 'm ' + U.pad(s % 60) + 's'; }

  // ---------- command bar ----------
  var bar = { ongoing: 42, queue: 5, wait: 10 };
  var siteBars=[];
  function bumpBar() {
    var open = Store.where('incidents', function (i) { return !Store.isIncidentDraft(i)&&i.status !== 'Closed'; }).length;
    bar.ongoing = Math.max(20, 30 + open * 2 + (Math.random() < 0.5 ? -1 : 1));
    bar.queue = Math.max(0, 5 + (Math.random() < 0.35 ? 1 : 0) - (Math.random() < 0.35 ? 1 : 0));
    bar.wait = Math.max(2, 10 + (Math.random() < 0.2 ? 1 : 0) - (Math.random() < 0.2 ? 1 : 0));
    var ongoing=Math.round(bar.ongoing*.57);
    var queue=Math.ceil(bar.queue/2);
    siteBars=[{ongoing:ongoing,queue:queue,wait:queue?bar.wait:0},
      {ongoing:bar.ongoing-ongoing,queue:bar.queue-queue,wait:bar.queue-queue?Math.max(1,bar.wait-3):0}];
    bar.wait=Math.max(siteBars[0].wait,siteBars[1].wait);
  }
  bumpBar();

  var totA = HOURS.reduce(function (s, x) { return s + (x.a || 0); }, 0) + liveAnswered;
  var totL = HOURS.reduce(function (s, x) { return s + (x.l || 0); }, 0);
  var totLate = HOURS.reduce(function (s, x) { return s + (x.late || 0); }, 0);
  function pspRate(answered, late, lost, shortDrops) {
    var eligible=answered+lost-shortDrops;
    return eligible>0?(answered-late)/eligible:null;
  }
  function pspText(rate){return rate===null?'—':(rate*100).toFixed(1)+'%';}
  function pspAll() { return pspRate(totA+liveAnswered,totLate,totL,0); }

  // The demo's original shift totals are shared between two explicitly seeded sites.
  var firstSiteTotals={answered:78,lost:9,late:3,abandoned:3};
  function performanceTotals(site) {
    var all={answered:totA+liveAnswered,lost:totL,late:totLate,abandoned:Math.round(totL*.4)};
    if(site==='All Sites')return all;
    var first={...firstSiteTotals,answered:firstSiteTotals.answered+siteLiveAnswered[0]};
    if(site==='Site 1')return first;
    return {answered:all.answered-first.answered,lost:all.lost-first.lost,
      late:all.late-first.late,abandoned:all.abandoned-first.abandoned};
  }

  function metricSite(id) {
    var site=view('site',metricSites[id]);
    return siteOptions.includes(site)?site:'All Sites';
  }

  function metricSiteFilter(id) {
    return '<label class="dash-site-filter"><span>Site</span><select data-metric-site="'+id+
      '" aria-label="'+esc(WIDGETS.get(id)[1])+' site">'+siteOptions.map(function(site){
        return '<option'+(site===metricSite(id)?' selected':'')+'>'+site+'</option>';
      }).join('')+'</select></label>';
  }

  function kpi(l, v, sub, cls, small) {
    return '<div class="kpi' + (small ? ' sm' : '') + '"><div class="kl">' + l + '</div><div class="kv ' + (cls || '') + '">' + v +
      (sub ? ' <small>' + sub + '</small>' : '') + '</div></div>';
  }

  var PROFILES={
    ECG:{subtitle:'Call operations',accent:'#67b5f5',widgets:[['operators','Operator status',12,310],['hourly','Hourly call load',12,470],['command','Call overview',6,220],['performance','PSP performance',6,220],['recentIncidentCalls','Recent incident calls',12,360],['lost','Lost calls',6,350],['silent','Silent calls',6,350],['alerts','Alerts',12,440]]},
    IWG:{subtitle:'Incident coordination',accent:'#77cdb7',widgets:[['responseProgress','Response progress',6,430],['operationalIncidents','Priority incidents',6,430],['suddenRush','Sudden Rush',12,420],['resourceOverview','Resource overview',12,190],['resourceAvailability','Resource Status',12,500],['unitBoard','Resource Details',12,330],['resources','Incident Resource Log',12,400],['alerts','Alerts',12,440]]},
    SMO:{subtitle:'Resource oversight',accent:'#b3a3f4',widgets:[['resourceOverview','Resource overview',12,190],['resourceAvailability','Resource Status',12,500],['suddenRush','Sudden Rush',12,420,false],['divisionCoverage','Division coverage',6,420],['unitBoard','Resource Details',6,420],['operationalIncidents','Priority incidents',12,330],['resources','Incident Resource Log',12,400],['alerts','Alerts',12,440]]}
  };
  var WIDGETS=new Map();
  Object.values(PROFILES).forEach(function(profile){
    profile.widgets.forEach(function(widget){if(!WIDGETS.has(widget[0]))WIDGETS.set(widget[0],widget);});
  });
  var WIDTH_STEPS=[3,4,6,8,12];
  function widthBasis(span){return 'calc('+span/12*100+'% - '+(1-span/12)+' * var(--dashboard-widget-gap, 16px))';}

  var role=U.lsGet('dashboardRole.v199','ECG');if(!PROFILES[role])role='ECG';
  var DEFINITIONS=PROFILES[role].widgets,layouts,order,resizing=false,widgetLibrary=null;
  function loadProfile(){
    DEFINITIONS=PROFILES[role].widgets;
    layouts=U.lsGet('dashboardLayout.v199.'+role,role==='ECG'?U.lsGet('dashboardLayout.v2',{}):{});
    order=U.lsGet('dashboardOrder.v199.'+role,role==='ECG'?U.lsGet('dashboardOrder.v2',DEFINITIONS.map(function(d){return d[0];})):DEFINITIONS.map(function(d){return d[0];}));
    if(role==='ECG'&&!U.lsGet('dashboardTop.v177',false)){order=['operators','hourly'].concat(order.filter(function(id){return id!=='operators'&&id!=='hourly';}));layouts.operators=Object.assign({},layouts.operators,{span:12,height:310});layouts.hourly=Object.assign({},layouts.hourly,{span:12,height:470});saveLayout();U.lsSet('dashboardTop.v177',true);}
  }
  loadProfile();
  function changeProfile(next){
    if(!PROFILES[next]||resizing||next===role)return;
    closeWidgetLibrary();
    saveLayout();
    role=next;
    U.lsSet('dashboardRole.v199',role);
    loadProfile();
    render();
  }
  var resolved=U.lsGet('lostCallResolved.v2',{}),resourceMode=U.lsGet('resourceMode','deployments');
  function widgetType(id){return layouts[id]?.type||id;}
  function widgetName(id){return layouts[id]?.name||WIDGETS.get(widgetType(id))[1];}
  function widgetElement(id){return document.querySelector('#dash [data-widget-instance="'+id+'"]');}
  function view(key,fallback){return layouts[activeWidget]?.view?.[key]??fallback;}
  function setWidgetView(control,key,value,focusSelector){
    var id=control.closest('[data-widget-instance]').dataset.widgetInstance;
    var saved=layouts[id]||(layouts[id]={});
    saved.view={...saved.view,[key]:value};
    saveLayout();
    if(focusSelector){
      render();
      widgetElement(id)?.querySelector(focusSelector)?.focus({preventScroll:true});
    }
  }
  function config(id){
    var profileDefault=DEFINITIONS.find(function(widget){return widget[0]===id;});
    var defaults=profileDefault||WIDGETS.get(widgetType(id)),saved=layouts[id]||{};
    return {
      span:WIDTH_STEPS.includes(+saved.span)?+saved.span:defaults[2],
      height:Math.max(180,Math.min(1600,+saved.height||defaults[3])),
      widthPct:saved.widthPct>0?Math.min(100,saved.widthPct):null,
      visible:saved.visible??Boolean(profileDefault&&defaults[4]!==false)
    };
  }
  function saveLayout(){U.lsSet('dashboardLayout.v199.'+role,layouts);U.lsSet('dashboardOrder.v199.'+role,order);}
  var callbackChoices=[
    ['No Action Taken','pending'],['Caller Calls Back','positive'],['Officer Calls Back – Failed 1','negative'],
    ['Officer Calls Back – Failed 2','negative'],['Officer Calls Back – Successful','positive']
  ];
  var callbackOverrides=U.lsGet('lostCallCallbacks',{}), callbackAudit=U.lsGet('lostCallAudit',[]);
  function lostKey(r){return r.no+'|'+r.t;}
  function lostCallerKey(row){return String(row.no||'').replace(/[^0-9]/g,'')||lostKey(row);}
  function canConfirmCallback(status){
    return ['Caller Calls Back','Officer Calls Back – Failed 2','Officer Calls Back – Successful'].includes(status);
  }
  function callbackRecord(row){
    var key=lostKey(row),saved=callbackOverrides[key];
    var raw=typeof saved==='string'?saved:saved?.status||row.st;
    var legacy={'Successful':'Officer Calls Back – Successful','Callback successful':'Officer Calls Back – Successful','Caller called':'Caller Calls Back','Caller calls back':'Caller Calls Back','Unsuccessful':'Officer Calls Back – Failed 1','Call unsuccessful':'Officer Calls Back – Failed 1'};
    var status=legacy[raw]||raw;
    if(!callbackChoices.some(choice=>choice[0]===status)||(!saved&&resolved[key]===false))status='No Action Taken';
    return {status:status,confirmed:canConfirmCallback(status)&&saved?.confirmed===true,resolvedAt:saved?.resolvedAt};
  }
  function isResolved(row){return callbackRecord(row).confirmed;}
  function callbackControl(row){
    var status=callbackRecord(row).status,key=esc(lostKey(row));
    var tone=callbackChoices.find(choice=>choice[0]===status)[1];
    return '<select class="callback-select" data-callback-tone="'+tone+'" data-callback-status="'+key+'" aria-label="Callback status for '+esc(row.no)+'">'+
      callbackChoices.map(choice=>'<option data-callback-tone="'+choice[1]+'"'+(choice[0]===status?' selected':'')+'>'+choice[0]+'</option>').join('')+
      '</select>';
  }
  function callbackCheckbox(row){
    var record=callbackRecord(row);
    return '<input type="checkbox" data-callback-confirm="'+esc(lostKey(row))+'" aria-label="Confirm resolution for '+esc(row.no)+' at '+U.hhmmss(U.parseT(row.t))+'"'+
      (record.confirmed?' checked':'')+(canConfirmCallback(record.status)?'':' disabled')+'>';
  }

  function urgencyLabel(urgency){
    return '<span class="pill urgency-label">'+esc(urgency||'Urgency not recorded')+'</span>';
  }

  function resourceViewMode(){
    return pref('resources').resourceMode||view('resourceMode',resourceMode);
  }

  var logUrgencies=['Most Urgent','Urgent','Non Urgent'];
  function resourceFilters(status,urgency,query){
    var statusButtons=['all','active','closed'].map(function(key){
      return '<button type="button" class="btn sm" data-resource-status="'+key+'" aria-pressed="'+
        (status===key)+'">'+key.charAt(0).toUpperCase()+key.slice(1)+'</button>';
    }).join('');
    var options=[['all','All urgencies']].concat(logUrgencies.map(function(label){return [label,label];}),[['other','Other / unrecorded']]);
    return '<div class="res-log-tools"><div role="group" aria-label="Incident status">'+statusButtons+
      '</div><div class="res-log-selects">'+
      '<input type="search" data-resource-search aria-label="Search incidents" placeholder="Search incidents" value="'+esc(query)+'">'+
      '<select data-resource-urgency aria-label="Urgency">'+options.map(function(option){
        return '<option value="'+esc(option[0])+'"'+(option[0]===urgency?' selected':'')+'>'+esc(option[1])+'</option>';
      }).join('')+'</select></div></div>';
  }

  function resourceCard(){
    var status=view('resourceStatus','all'),urgency=view('resourceUrgency','all');
    var mode=resourceViewMode(),query=view('resourceQuery','');
    return '<div class="card res-log'+(mode==='actions'?' res-log-actions':'')+'"><div class="card-h"><h2>Incident Resource Log</h2></div>'+
      resourceFilters(status,urgency,query)+'<div data-resource-results>'+resourceResults(status,urgency,mode,query)+'</div></div>';
  }

  function incidentSearchKey(value){
    return String(value||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  }

  function resourceResults(status,urgency,mode,query){
    var search=incidentSearchKey(query);
    var rows=Store.where('incidents',function(incident){
      if(Store.isIncidentDraft(incident))return false;
      var closed=/^(closed|resolved)$/i.test(incident.status||'');
      if(status!=='all'&&closed!==(status==='closed'))return false;
      var level=Rules.incidentUrgency(incident);
      if(urgency!=='all'&&(urgency==='other'?logUrgencies.includes(level):level!==urgency))return false;
      return !search||[incident.id,Store.incidentLabel(incident),incident.title,incident.type,incident.description,incident.summary,incident.place]
        .some(function(value){return incidentSearchKey(value).includes(search);});
    });
    if(mode==='actions')return legacyResourceCard(rows,status==='all'&&urgency==='all'&&!search);
    var byIncident=new Map();
    Store.all('deployments').forEach(function(d){
      if(!byIncident.has(d.incident_id))byIncident.set(d.incident_id,[]);
      byIncident.get(d.incident_id).push(d);
    });
    var showTimes=enabled('resources','responseTimes');
    return '<div class="res-log-rows'+(showTimes?'':' res-log-no-times')+'">'+
      (rows.length?'<div class="res-log-head"><span>Incident</span><span>Urgency</span><span>Description</span>'+
        (showTimes?'<span class="res-log-time-title">Response times</span>':'')+'<span class="res-log-count-title">Resources</span></div>':'')+
      rows.map(function(i){
      var closed=/^(closed|resolved)$/i.test(i.status||''), start=i.reported_at_ms, now=ResponseTiming.clock(i.id);
      var assigned=(byIncident.get(i.id)||[]).map(function(d){return {d:d,u:Store.get('units',d.unit_id)||{},times:deploymentTimes(d)};});
      var rush=i.sudden_rush?SuddenRush.model(i):null;
      var current=assigned.filter(function(a){
        return ![a.d.returned_at_ms,a.d.released_at_ms,a.d.engagement_ended_at_ms].some(Number.isFinite);
      });
      var expected=rush?rush.slots.map(function(slot){return deploymentTimes(slot.current);}):current.map(function(a){return a.times;});
      if(!expected.length)expected=assigned.map(function(a){return a.times;});
      var complete=closed||rush?.closed;
      var last=[0,1,2].map(function(index){
        var valid=expected.map(function(times){return times[index];}).filter(function(t){return Number.isFinite(t)&&t>=start;});
        return valid.length&&(complete||valid.length===expected.length)?Math.max(...valid):null;
      });
      var timingIncident=rush?.closed?{...i,status:'Closed',closed_at:rush.end}:i;
      var counts=['FRC','ERT','IRT','TL'].map(function(kind){
        var count=new Set(assigned.filter(function(a){return String(a.u.kind||a.d.unit_type||'').toUpperCase()===kind;}).map(function(a){return a.d.unit_id||a.d.id;})).size;
        return '<span><small>'+kind+'</small><b>'+count+'</b></span>';
      }).join('');
      return '<details class="res-incident" data-resource-row="'+esc(i.id)+'" '+(view('resourceOpen:'+i.id,false)?'open':'')+'><summary><span class="res-incident-id">'+esc(Store.incidentLabel(i))+'<small>'+(closed?'Closed':'Open')+'</small></span><span class="res-incident-urgency">'+urgencyLabel(Rules.incidentUrgency(i))+'</span>'+
        '<span class="res-incident-description"><b>'+esc(i.title||i.type||'Incident')+'</b><small>'+esc(i.place||'Location not recorded')+'</small></span>'+(showTimes?ResponseTiming.summary(timingIncident,last,now):'')+'<span class="res-counts">'+counts+'</span><span class="res-chevron" aria-hidden="true">⌄</span></summary><div>'+assigned.map(function(a){
        return '<div class="res-unit"><span>'+esc(a.d.division||a.u.division||'Division not recorded')+'</span><span><b>'+esc(String(a.u.kind||a.d.unit_type||'Resource').toUpperCase())+' · '+esc(a.u.callsign||a.d.unit_id||'Not recorded')+'</b><small>'+esc(a.d.role||'')+'</small></span>'+(showTimes?ResponseTiming.unit(i,a.d,now):'')+deploymentDetails(a.d,closed)+'</div>';
      }).join('')+(assigned.length?'':'<p class="res-log-note">No deployments recorded.</p>')+'</div></details>';
    }).join('')+(rows.length?'':'<div class="empty">No incidents match your search and filters.</div>')+'</div>';
  }
  document.addEventListener('click',function(e){
    var tab=e.target.closest('[data-resource-status]');
    if(tab)setWidgetView(tab,'resourceStatus',tab.dataset.resourceStatus,'[data-resource-status="'+tab.dataset.resourceStatus+'"]');
    var summary=e.target.closest('summary');
    var row=summary&&summary.parentElement;
    if(row?.hasAttribute('data-resource-row'))setWidgetView(summary,'resourceOpen:'+row.dataset.resourceRow,!row.open);
  });
  function legacyResourceCard(incidents,unfiltered){
    var ids=new Set(incidents.map(function(incident){return incident.id;}));
    var rows=Store.where('ops_actions',function(row){return unfiltered||ids.has(row.incident_id);})
      .slice().sort(function(a,b){return (b.time_ms||b.assigned_at_ms||0)-(a.time_ms||a.assigned_at_ms||0);});
    return '<span class="badge outline">'+rows.length+' entries</span><table class="dtable"><thead><tr><th>Time</th><th>Incident</th><th>Resource / officer</th><th>Role / action</th><th>Status</th><th>ETA</th></tr></thead><tbody>'+rows.map(function(d){var u=Store.get('units',d.unit_id)||{};return '<tr><td class="mono">'+U.hhmm(d.time_ms||d.assigned_at_ms)+'</td><td>'+esc(d.incident_id)+'</td><td><b>'+esc(u.callsign||u.name||d.unit_id||d.by)+'</b></td><td>'+esc(d.role||d.action)+'</td><td><span class="pill neut">'+esc(d.status||u.status||'Not recorded')+'</span></td><td class="mono">'+(d.eta_ms?U.hhmm(d.eta_ms):'—')+'</td></tr>';}).join('')+(rows.length?'':'<tr><td colspan="6" class="empty">No operational actions match your search and filters.</td></tr>')+'</tbody></table>';
  }
  function resourceOverview(){
    var units=Store.all('units'),deployed=units.filter(function(u){return !!u.incident_id;}),divisions={};
    deployed.forEach(function(u){var inc=Store.get('incidents',u.incident_id)||{};divisions[u.division||inc.division||'Unassigned']=true;});
    return '<div class="card resource-overview-card"><div class="card-h"><h2>Resource overview</h2></div><div class="resource-metrics">'+
      [['Resources',units.length],['Deployed',deployed.length],['Divisions deployed',Object.keys(divisions).length]].map(function(m){return '<div class="resource-metric"><small>'+m[0]+'</small><strong>'+m[1]+'</strong></div>';}).join('')+'</div></div>';
  }
  var primaryResourceTypes=['FRC','TL','ERT','IRT'];

  function openIncidents(){
    return Store.all('incidents').filter(function(i){
      return !Store.isIncidentDraft(i)&&!/^(closed|resolved)$/i.test(String(i.status||'').trim());
    });
  }
  function operationalIncidents(){
    var selected=view('urgency','all');
    var division=view('priorityDivision','all');
    var settings=pref('operationalIncidents');
    var incidents=Rules.sortIncidents(openIncidents().filter(function(i){
      return !settings.severity||settings.severity==='all'||i.severity===settings.severity;
    }));
    var divisions=[...new Set(incidents.map(i=>divisionKey(i.division)||'Not recorded'))].sort();
    if(division!=='all')incidents=incidents.filter(i=>(divisionKey(i.division)||'Not recorded')===division);
    var types=['Most Urgent','Urgent','Non Urgent','Non Response'];
    var options=['all'].concat(types);
    var urgencyById=new Map(incidents.map(function(i){return [i.id,Rules.incidentUrgency(i)];}));
    if(incidents.some(function(i){return !types.includes(urgencyById.get(i.id));}))options.push('Other');
    if(!options.includes(selected))selected='all';

    function matches(i,urgency){
      var current=urgencyById.get(i.id);
      return urgency==='all'||(urgency==='Other'?!types.includes(current):current===urgency);
    }

    var filters=options.map(function(urgency){
      var count=incidents.filter(function(i){return matches(i,urgency);}).length;
      return '<button type="button" class="response-stage" data-priority-urgency="'+esc(urgency)+'" aria-pressed="'+(selected===urgency)+'">'+
        '<strong>'+count+'</strong><span>'+esc(urgency==='all'?'All open':urgency)+'</span></button>';
    }).join('');
    var list=incidents.filter(function(i){return matches(i,selected);});
    if(selected==='all')list=list.slice(0,Number(settings.limit)||5);
    return '<div class="card"><div class="card-h"><h2>Priority incidents</h2><label>Division <select data-priority-division>'+['all',...divisions].map(value=>'<option value="'+esc(value)+'"'+(value===division?' selected':'')+'>'+esc(value==='all'?'All divisions':value)+'</option>').join('')+'</select></label></div>'+
      '<div class="response-stages priority-urgencies" role="group" aria-label="Filter by incident urgency">'+filters+'</div><div class="dash-incident-list">'+
      list.map(function(i){
        var count=Store.where('units',function(u){return u.incident_id===i.id;}).length;
        var meta=[];
        if(enabled('operationalIncidents','location')&&i.place)meta.push(i.place);
        if(enabled('operationalIncidents','units'))meta.push(count+' '+(count===1?'unit':'units'));
        var urgency=urgencyById.get(i.id);
        var linked=Rules.linkedIncidents(i).length;
        var linkBadge=linked?'<span class="badge outline incident-linked-badge">'+linked+' linked</span>':'';
        return '<button type="button" class="dash-incident" data-dash-incident="'+esc(i.id)+'"><span class="dash-incident-top">'+
          '<b>'+esc(Store.incidentLabel(i))+'</b>'+urgencyLabel(urgency)+linkBadge+'</span>'+
          '<span>'+esc(i.title||i.type||'Incident')+'</span>'+(meta.length?'<small>'+esc(meta.join(' · '))+'</small>':'')+'</button>';
      }).join('')+(list.length?'':'<div class="empty">No open incidents match this urgency.</div>')+'</div></div>';
  }

  function divisionKey(value){
    var key=String(value??'').trim().toUpperCase();
    return /^(?:DIV[- ]?)?[A-Z]$/.test(key)?'DIV-'+key.slice(-1):key;
  }
  function divisionRows(){
    var rows=new Map();
    Store.all('divisions').forEach(function(d){
      rows.set(divisionKey(d.id||d.code),{label:[d.code,d.name].filter(Boolean).join(' · ')||d.id,
        expectedTypes:Array.isArray(d.expected_resource_types)?d.expected_resource_types.map(resourceTypeName):[]});
    });
    return rows;
  }
  function resourceTypeName(type){return String(type||'').trim().toUpperCase();}
  function unitType(unit){return resourceTypeName(unit.kind||unit.type||unit.role)||'Unknown';}
  function isAvailable(unit){return !unit.incident_id&&/^available$/i.test(String(unit.status||'').trim());}
  var resourceStatuses=['Dispatched','Acknowledged','At scene','Official Ease','Available'];
  function availabilityStatus(unit){
    var status=String(unit.status||'').trim();
    var operationalStatus=OperationalFilters.unitStatus(unit);
    switch(operationalStatus){
      case 'Dispatched Resources': return 'Dispatched';
      case 'Acknowledged / Proceeding / Responding': return 'Acknowledged';
      case 'Arrived / At Scene': return 'At scene';
      case 'Official Ease': return 'Official Ease';
      case 'Available': return unit.incident_id?'Assigned':'Available';
      default: return status||'Not recorded';
    }
  }
  function matchesAvailabilityStatus(unit,status){
    return availabilityStatus(unit).toLowerCase()===status;
  }
  function availabilityDivisions(units){
    var divisions=divisionRows();
    units.forEach(function(unit){
      var key=divisionKey(unit.division);
      if(!divisions.has(key))divisions.set(key,{label:key||'Division not recorded',expectedTypes:[]});
    });
    return divisions;
  }
  function availabilityTypes(divisions,units){
    var types=new Set();
    divisions.forEach(function(division){division.expectedTypes.forEach(function(type){types.add(type);});});
    units.forEach(function(unit){types.add(unitType(unit));});
    return primaryResourceTypes.concat(Array.from(types).filter(function(type){return !primaryResourceTypes.includes(type);}).sort());
  }
  function resourceStatusHeading(grouped,statusControl){
    return '<div class="card-h availability-heading resource-status-heading"><h2>Resource Status</h2>'+
      '<div class="resource-status-controls"><select class="availability-status-filter" aria-label="Resource grouping" data-availability-grouping>'+
      '<option value="division"'+(!grouped?' selected':'')+'>By division</option>'+
      '<option value="type"'+(grouped?' selected':'')+'>By resource type</option></select>'+
      (statusControl||'')+'</div></div>';
  }

  function latestResourceDeployments(){
    var byUnit=new Map();
    Store.all('deployments').forEach(function(deployment){
      var id=deployment.unit_id,incident=deployment.incident_id;
      if(!id||!incident)return;
      if(!byUnit.has(id))byUnit.set(id,new Map());
      var assignments=byUnit.get(id);
      var time=deployment.dispatched_at_ms??deployment.assigned_at_ms??deployment.engaged_at_ms??0;
      var prior=assignments.get(incident);
      if(!prior||time>=prior.time)assignments.set(incident,{deployment:deployment,time:time});
    });
    return byUnit;
  }

  function resourceTypeStage(unit,assignment,incident){
    var status=availabilityStatus(unit);
    if(status==='Available'||status==='Official Ease')return status;
    if(/^(closed|resolved)$/i.test(incident?.status||''))return status;
    var ended=assignment&&(Number.isFinite(assignment.engagement_ended_at_ms)||
      Number.isFinite(assignment.released_at_ms)||Number.isFinite(assignment.returned_at_ms));
    var deploymentStatus=String(assignment?.deployment_status||assignment?.status||'').trim();
    if(!ended&&(/^engaged$/i.test(String(unit.status||'').trim())||/^engaged$/i.test(deploymentStatus)||
      (!deploymentStatus&&Number.isFinite(assignment?.engaged_at_ms))))return 'Engaged';
    return status;
  }

  function resourceTypeRows(){
    var units=Store.all('units'),divisions=availabilityDivisions(units);
    var deployments=latestResourceDeployments();
    var visibleDivisions=new Map(Array.from(divisions).filter(function(pair){
      return enabled('resourceAvailability','division:'+pair[0]);
    }));
    var expected=new Set(Array.from(visibleDivisions.values()).flatMap(function(div){return div.expectedTypes;}));
    var rows=availabilityTypes(divisions,units).filter(function(type){
      return enabled('resourceAvailability','type:'+type);
    }).map(function(type){return {type:type,available:0,deployed:0,engaged:0,groups:new Map()};});
    var byType=new Map(rows.map(function(row){return [row.type,row];}));
    units.forEach(function(unit){
      var row=byType.get(unitType(unit)),division=visibleDivisions.get(divisionKey(unit.division));
      if(!row||!division)return;
      var reference=unit.incident_id||'';
      var incident=reference?Store.get('incidents',reference):null;
      var assignment=deployments.get(unit.id)?.get(reference)?.deployment;
      var stage=resourceTypeStage(unit,assignment,incident);
      var closed=/^(closed|resolved)$/i.test(incident?.status||'');
      var bucket=stage==='Available'?'available':closed?'':stage==='Engaged'?'engaged':
        ['Dispatched','Acknowledged','At scene','Assigned'].includes(stage)?'deployed':'';
      if(bucket)row[bucket]++;
      if(!row.groups.has(reference))row.groups.set(reference,{id:reference,incident:incident,units:[],committed:0});
      var group=row.groups.get(reference);
      group.units.push({callsign:unit.callsign||unit.name||unit.id,division:division.label,status:stage});
      if(bucket==='engaged'||bucket==='deployed')group.committed++;
    });
    var urgencyRank={'Most Urgent':0,'Urgent':1,'Non Urgent':2};
    rows.forEach(function(row){
      row.gap=!row.available&&expected.has(row.type);
      row.groups=Array.from(row.groups.values()).map(function(group){
        group.label=group.incident?Store.incidentLabel(group.incident):group.id||'Unassigned';
        group.urgency=group.incident?Rules.incidentUrgency(group.incident):'';
        group.units.sort(function(a,b){return a.callsign.localeCompare(b.callsign,undefined,{numeric:true});});
        return group;
      }).sort(function(a,b){
        return Number(!!a.id)-Number(!!b.id)||(urgencyRank[a.urgency]??3)-(urgencyRank[b.urgency]??3)||
          a.label.localeCompare(b.label);
      });
    });
    return {rows:rows,hasDivisions:visibleDivisions.size>0};
  }

  function resourceTypeGroup(group){
    var heading=group.incident?'<button type="button" class="resource-type-incident" data-dash-incident="'+esc(group.id)+'">'+esc(group.label)+'</button>':
      '<strong>'+esc(group.label)+'</strong>';
    var count=group.id?group.committed:group.units.length;
    return '<section class="resource-type-group" aria-label="'+esc(group.label)+'"><header>'+heading+
      (group.urgency?'<span>'+esc(group.urgency)+'</span>':'')+
      '<span class="resource-type-group-count">'+count+(group.id?' committed':count===1?' unit':' units')+'</span></header>'+
      '<ul>'+group.units.map(function(unit){
        return '<li><strong>'+esc(unit.callsign)+'</strong><span>'+esc(unit.division)+'</span><span>'+esc(unit.status)+'</span></li>';
      }).join('')+'</ul></section>';
  }

  function resourceTypeView(){
    var result=resourceTypeRows();
    if(!result.rows.length||!result.hasDivisions)return '<p class="empty">Select a '+(result.hasDivisions?'resource type':'division')+' in Display settings.</p>';
    return '<div class="resource-type-list" aria-label="Resource status by type">'+
      '<div class="resource-type-grid resource-type-labels" aria-hidden="true"><span>Resource</span><span>Available</span><span>Deployed</span><span>Engaged</span></div>'+
      result.rows.map(function(row){
        var title=UI.UNIT_KIND[row.type.toLowerCase()];
        if(!title||title.toUpperCase()===row.type)title=row.type;
        else title+=' ('+row.type+')';
        return '<details data-availability-type-row="'+esc(row.type)+'"'+(view('availabilityTypeOpen:'+row.type,false)?' open':'')+'>'+
          '<summary class="resource-type-grid"><strong>'+esc(title)+'</strong>'+
          '<span aria-label="'+row.available+' available'+(row.gap?', expected coverage has no available units':'')+'">'+row.available+
          (row.gap?'<span class="gap-mark" aria-hidden="true">!</span>':'')+'</span>'+
          '<span aria-label="'+row.deployed+' deployed">'+row.deployed+'</span>'+
          '<span aria-label="'+row.engaged+' engaged">'+row.engaged+'</span>'+
          '<span class="resource-type-chevron" aria-hidden="true">'+ic('chevD',14)+'</span></summary>'+
          (row.groups.length?row.groups.map(resourceTypeGroup).join(''):'<p class="empty">No units in the selected divisions.</p>')+'</details>';
      }).join('')+'</div>';
  }

  function exportResourceTypeRows(){
    var header=['Resource type','Available','Deployed','Engaged','Assigned incident','Urgency','Assigned units committed','Callsign','Division','Status'];
    return [header,...resourceTypeRows().rows.flatMap(function(row){
      return [[row.type,row.available,row.deployed,row.engaged],...row.groups.flatMap(function(group){
        return group.units.map(function(unit){
          return [row.type,'','','',group.label,group.urgency,group.id?group.committed:'',unit.callsign,unit.division,unit.status];
        });
      })];
    })];
  }

  function resourceAvailability(){
    if(view('availabilityGrouping','division')==='type')return '<div class="card">'+resourceStatusHeading(true)+'<div data-resource-type-view>'+resourceTypeView()+'</div></div>';
    var units=Store.all('units'),divisions=availabilityDivisions(units);
    var options=resourceStatuses.map(function(label){return [label.toLowerCase(),label];});
    var counts=new Map();
    var selected=view('availabilityStatus','available');
    var status=availabilityStatus({status:selected}).toLowerCase();
    if(!options.some(function(option){return option[0]===status;}))status='available';
    var statusLabel=options.find(function(option){return option[0]===status;})[1];
    units.forEach(function(unit){
      var division=divisionKey(unit.division),type=unitType(unit);
      if(!counts.has(division))counts.set(division,new Map());
      var byType=counts.get(division);
      var count=byType.get(type)||0;
      byType.set(type,count+Number(matchesAvailabilityStatus(unit,status)));
    });
    var columns=availabilityTypes(divisions,units).filter(function(type){return enabled('resourceAvailability','type:'+type);});
    if(!columns.length)return '<div class="card">'+resourceStatusHeading(false)+'<p class="empty">Select a resource type in Display settings.</p></div>';
    var visibleDivisions=Array.from(divisions).filter(function(pair){return enabled('resourceAvailability','division:'+pair[0]);});
    var body=visibleDivisions.map(function(pair){
      var key=pair[0],division=pair[1],available=counts.get(key)||new Map();
      return '<tr><th scope="row">'+esc(division.label)+'</th>'+columns.map(function(type){
        var count=available.get(type)||0;
        var gap=status==='available'&&count===0&&(available.has(type)||division.expectedTypes.includes(type));
        var label=division.label+', '+type+', '+count+' · '+statusLabel+(gap?', expected coverage has no available units':'');
        return '<td><button type="button" class="availability-cell'+(gap?' availability-gap':'')+
          '" data-availability-division="'+esc(key)+'" data-availability-type="'+esc(type)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+
          count+(gap?'<span class="gap-mark" aria-hidden="true">!</span>':'')+'</button></td>';
      }).join('')+'</tr>';
    }).join('');
    var statusControl='<select class="availability-status-filter" aria-label="Resource status" data-availability-status-filter>'+
      options.map(function(pair){return '<option value="'+esc(pair[0])+'"'+(status===pair[0]?' selected':'')+'>'+esc(pair[1])+'</option>';}).join('')+'</select>';
    return '<div class="card">'+resourceStatusHeading(false,statusControl)+
      '<table class="dtable availability-matrix" aria-label="Resources by division and type"><thead><tr><th scope="col">Division</th>'+
      columns.map(function(type){return '<th scope="col">'+esc(type)+'</th>';}).join('')+'</tr></thead><tbody>'+body+
      (body?'':'<tr><td colspan="'+(columns.length+1)+'" class="empty">'+(divisions.size?'Select a division in Display settings.':'No divisions recorded.')+'</td></tr>')+'</tbody></table></div>';
  }
  function sortRoster(rows){
    var rank={FRC:0,TL:0,ERT:1,IRT:2};
    return rows.sort(function(a,b){
      var priority=role==='IWG'?(rank[unitType(a)]??3)-(rank[unitType(b)]??3):0;
      return priority||Number(!!b.incident_id)-Number(!!a.incident_id);
    });
  }
  var resourceDetailColumns=['Call sign','Division','Type','Incident','Incident type','Incident urgency','Status'];
  function rosterTable(rows,firstColumn){
    var divisions=divisionRows();
    var columns=resourceDetailColumns.includes(firstColumn)?
      [firstColumn,...resourceDetailColumns.filter(function(column){return column!==firstColumn;})]:resourceDetailColumns;
    return '<table class="dtable"><thead><tr>'+columns.map(function(column){return '<th scope="col">'+column+'</th>';}).join('')+
      '</tr></thead><tbody>'+sortRoster(rows).map(function(unit){
        var incident=Store.get('incidents',unit.incident_id);
        var division=divisions.get(divisionKey(unit.division))?.label||unit.division||'—';
        var status=availabilityStatus(unit);
        var cells={
          'Call sign':'<b>'+esc(unit.callsign||unit.name||unit.id)+'</b>',
          'Division':esc(division),
          'Type':esc(unitType(unit)),
          'Incident':'<span class="mono">'+esc(incident?Store.incidentLabel(incident):unit.incident_id||'Unassigned')+'</span>',
          'Incident type':esc(incident?.type||'—'),
          'Incident urgency':esc(incident?Rules.incidentUrgency(incident)||'—':'—'),
          'Status':'<span class="pill '+(status==='Available'?'ok':'neut')+'">'+esc(status)+'</span>'
        };
        return '<tr>'+columns.map(function(column){return '<td>'+cells[column]+'</td>';}).join('')+'</tr>';
      }).join('')+(rows.length?'':'<tr><td colspan="'+columns.length+'" class="empty">No matching resources.</td></tr>')+'</tbody></table>';
  }
  function unitBoard(){
    var settings=pref('unitBoard'),units=Store.all('units');
    var types=Array.from(new Set(units.map(unitType))).sort(function(a,b){return a.localeCompare(b);});
    var type=view('detailsResourceType','all');
    if(type!=='all'&&!types.includes(type))type='all';
    var rows=units.filter(function(unit){
      return (type==='all'||unitType(unit)===type)&&
        (!settings.division||settings.division==='all'||divisionKey(unit.division)===divisionKey(settings.division))&&
        (!settings.deployment||settings.deployment==='all'||(settings.deployment==='deployed'?!!unit.incident_id:!unit.incident_id));
    });
    return '<div class="card"><div class="card-h availability-heading"><h2>Resource Details</h2>'+
      '<select class="availability-status-filter" aria-label="Resource type" data-details-resource-type>'+
      [['all','All resource types'],...types.map(function(label){return [label,label];})].map(function(pair){
        return '<option value="'+esc(pair[0])+'"'+(type===pair[0]?' selected':'')+'>'+esc(pair[1])+'</option>';
      }).join('')+'</select><span class="num">'+rows.length+'</span></div>'+rosterTable(rows,settings.firstColumn)+'</div>';
  }
  function openAvailabilityRoster(cell){
    var division=cell.dataset.availabilityDivision,type=cell.dataset.availabilityType;
    var label=divisionRows().get(division)?.label||division||'Division not recorded';
    var filter=cell.closest('.dash-widget').querySelector('[data-availability-status-filter]');
    var status=filter.value;
    var rows=Store.all('units').filter(function(u){
      return divisionKey(u.division)===division&&unitType(u)===type&&matchesAvailabilityStatus(u,status);
    });
    showDashboardDetails(cell,'Resource Details','<p class="dashboard-matrix-note">'+
      esc(label+' · '+type+' · '+filter.selectedOptions[0].textContent)+' · '+rows.length+' '+(rows.length===1?'unit':'units')+'</p>'+
      '<div class="dashboard-table-scroll" tabindex="0" role="region" aria-label="Filtered resource details">'+rosterTable(rows)+'</div>','is-wide');
  }

  function deploymentTimes(deployment){
    return ResponseTiming.milestones(deployment);
  }
  function elapsed(start,end){
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return '—';
    var seconds=Math.floor((end-start)/1000);
    return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  }
  function deploymentDetails(d,closed){
    var [dispatch,ack,arrival]=deploymentTimes(d);
    var start=d.engaged_at_ms,end=d.engagement_ended_at_ms??d.released_at_ms;
    var status=d.deployment_status||d.status;
    var active=!closed&&!Number.isFinite(end)&&(status?/^engaged$/i.test(String(status).trim()):Number.isFinite(start));
    status=status||(Number.isFinite(end)?'Released':Number.isFinite(start)?'Engaged':Number.isFinite(arrival)?'At scene':Number.isFinite(ack)?'Acknowledged':Number.isFinite(dispatch)?'Dispatched':'Not recorded');
    return (enabled('resources','deploymentStatus')?'<span class="res-deployment-status"><small>Deployment</small><span class="pill neut">'+esc(status)+'</span></span>':'')+
      (enabled('resources','engagement')?'<span class="res-engagement"><small>Engagement</small><strong'+(active&&Number.isFinite(start)?' data-engagement-start="'+start+'"':'')+'>'+
      elapsed(start,active?Date.now():end)+'</strong></span>':'');
  }

  function activeRushPlans(){
    return openIncidents().map(incident=>({incident,data:SuddenRush.model(incident)}))
      .filter(item=>item.data&&!item.data.closed)
      .sort((a,b)=>{
        const gap=item=>item.data.counts.required-item.data.counts.dispatched;
        return gap(b)-gap(a)||(a.data.activation||0)-(b.data.activation||0);
      });
  }
  function rushNextAction(counts){
    const dispatch=Math.max(0,counts.required-counts.dispatched);
    const arrival=Math.max(0,counts.required-counts.arrived);
    if(dispatch)return dispatch+(dispatch===1?' unit':' units')+' still to dispatch';
    if(arrival)return arrival+(arrival===1?' unit':' units')+' still to arrive';
    return counts.required?'All required units arrived':'No required units recorded';
  }
  function rushActivationDetail({incident,data}){
    const stamp=time=>Number.isFinite(time)?U.hhmmss(time):'—';
    const points=Store.where('annotations',row=>row.incident_id===incident.id&&row.tool==='rp');
    const reporting=points.map(point=>point.label||(point.geom?.type==='Point'?point.geom.coordinates.slice().reverse().map(n=>Number(n).toFixed(5)).join(', '):'Reporting point')).join(' · ');
    return '<section class="sr-selected-activation" aria-label="Selected activation"><header><div><h3>'+esc(Store.incidentLabel(incident)+' · '+(data.plan.type||incident.type||'Sudden Rush'))+
      '</h3><p>Ground commander <b>'+esc(data.commander)+'</b> <span>·</span> Reporting point <b>'+esc(reporting||'Not recorded')+'</b></p></div>'+
      '<button type="button" class="btn sm" data-dash-sr-incident="'+esc(incident.id)+'" data-sr-section="map">Open map</button></header>'+
      '<div class="dashboard-table-scroll" role="region" tabindex="0" aria-label="Required resource slots"><table class="dtable sr-slot-table"><thead><tr>'+
      '<th scope="col">Slot / resource</th><th scope="col">Callsign</th><th scope="col">Status</th><th scope="col">Dispatched</th><th scope="col">Acknowledged</th><th scope="col">Arrived</th></tr></thead><tbody>'+
      data.slots.map(slot=>{
        const unit=slot.current?.unit_id&&Store.get('units',slot.current.unit_id);
        return '<tr><th scope="row">'+esc([slot.number,slot.type?.toUpperCase()].filter(value=>value!=null).join(' · '))+'</th>'+
          '<td>'+esc(unit?.callsign||slot.current?.unit_id||'—')+'</td><td>'+esc(SuddenRush.stageFor(slot).label)+'</td>'+
          (slot.current?deploymentTimes(slot.current):[null,null,null]).map(time=>'<td>'+esc(stamp(time))+'</td>').join('')+'</tr>';
      }).join('')+(data.slots.length?'':'<tr><td colspan="6" class="empty">No resource slots recorded.</td></tr>')+'</tbody></table></div></section>';
  }
  function suddenRush(){
    var divisions=divisionRows();
    var byDivision=new Map();
    var requirements=new Set();
    var activePlans=activeRushPlans();
    var selected=activePlans.find(item=>item.incident.id===view('rushIncident',null))||activePlans[0];
    var monitor=activePlans.map(({incident,data})=>{
      const {counts,activation}=data,dispatched=counts.dispatched;
      const elapsedLabel=Number.isFinite(activation)?'<span data-sr-elapsed="'+activation+'">'+esc(elapsed(activation,Date.now()))+'</span>':'—';
      return '<button type="button" class="sr-activation-row" data-rush-incident="'+esc(incident.id)+'" aria-pressed="'+(incident.id===selected.incident.id)+'">'+
        '<span><strong>'+esc(Store.incidentLabel(incident)+' · '+(incident.type||data.plan.type||'Sudden Rush'))+'</strong><small>'+elapsedLabel+' elapsed</small></span>'+
        '<strong class="'+(counts.required>dispatched?'sr-action-gap':'')+'">'+esc(rushNextAction(counts))+'</strong>'+
        '<span><b>'+counts.acknowledged+' / '+dispatched+'</b><small>Acknowledged</small></span>'+
        '<span><b>'+counts.arrived+' / '+counts.required+'</b><small>Arrived</small></span></button>';
    }).join('');

    function row(key){
      if(!byDivision.has(key))byDivision.set(key,{required:null,dispatched:new Set(),acknowledged:new Set(),arrived:new Set()});
      return byDivision.get(key);
    }

    openIncidents().forEach(function(i){
      if(i.sudden_rush)return;
      Object.entries(i.sudden_rush_requirements||{}).forEach(function(pair){
        var key=divisionKey(pair[0]),required=pair[1];
        if(!key||!Number.isInteger(required)||required<0)return;
        requirements.add(i.id);
        var entry=row(key);
        entry.required=(entry.required||0)+required;
      });
    });
    Store.all('deployments').forEach(function(d){
      if(!requirements.has(d.incident_id))return;
      var unit=Store.get('units',d.unit_id);
      var division=divisionKey(d.division||unit?.division);
      var entry=row(division);
      var [dispatch,ack,arrival]=deploymentTimes(d);
      var status=String(d.deployment_status||d.status||'').trim();
      var arrived=Number.isFinite(arrival)||Number.isFinite(d.engaged_at_ms)||/^(arrived|at scene|on scene|engaged)$/i.test(status);
      var dispatched=arrived||Number.isFinite(dispatch)||Number.isFinite(ack)||/^(dispatched|en route|acknowledged)$/i.test(status);
      var key=JSON.stringify([d.incident_id,d.unit_id||d.id]);
      if(dispatched)entry.dispatched.add(key);
      if(arrived||Number.isFinite(ack)||/^acknowledged$/i.test(status))entry.acknowledged.add(key);
      if(arrived)entry.arrived.add(key);
    });
    var keys=Array.from(new Set([...divisions.keys(),...byDivision.keys()]));
    if(pref('suddenRush').divisions==='targeted')keys=keys.filter(function(key){return byDivision.has(key);});
    var html=keys.map(function(key){
      var data=row(key),known=data.required!==null;
      var shortfall=known?Math.max(0,data.required-data.dispatched.size):null;
      return '<tr><th scope="row">'+esc(divisions.get(key)?.label||key||'Division not recorded')+'</th><td>'+
        (data.required??'—')+'</td><td>'+data.dispatched.size+'</td><td>'+data.acknowledged.size+'</td><td>'+data.arrived.size+
        '</td><td'+(shortfall>0?' class="gap-mark"':'')+'>'+(shortfall??'—')+'</td></tr>';
    }).join('');
    return '<div class="card"><div class="card-h sr-dashboard-heading"><h2>Sudden Rush</h2>'+
      '<span class="sr-incident-count"><b>'+activePlans.length+'</b> active '+(activePlans.length===1?'incident':'incidents')+'</span></div>'+
      (monitor?'<div class="sr-activation-list" role="group" aria-label="Active Sudden Rush incidents">'+monitor+'</div>'+rushActivationDetail(selected):'<p class="empty">No active Sudden Rush incidents.</p>')+
      (requirements.size?'<details class="sudden-rush" data-sudden-rush '+(view('rushExpanded',false)?'open':'')+'>'+
      '<summary>Division breakdown · resource targets without activation</summary>'+
      '<p class="dashboard-matrix-note">Shortfall is the number of required units still to dispatch. — means no target recorded.</p>'+
      '<table class="dtable rush-matrix" aria-label="Resource targets by division"><thead><tr><th scope="col">Division</th><th scope="col">Required</th>'+
      '<th scope="col">Dispatched</th><th scope="col">Acknowledged</th><th scope="col">Arrived</th><th scope="col">Shortfall</th></tr></thead><tbody>'+
      html+'</tbody></table></details>':'')+'</div>';
  }

  var alertTypes={putv:'PUTV',shortfall:'Resource shortfall',call:'Incident calls'};

  function alertTitle(row){
    return row.kind==='putv'?'PUTV call received':row.incidentId||'Call update';
  }

  function alertStatus(row,group){
    if(row.endedAt)return row.targetMet?'Dispatch target met':'Activation ended';
    if(row.kind==='putv')return row.acknowledgedAt?'Acknowledged · '+U.hhmmss(U.parseT(row.acknowledgedAt)):'Needs acknowledgement';
    return group==='history'?'Reviewed':group==='immediate'?'Review now':'Needs review';
  }

  function alertGroups(rows){
    var grouped=new Map();
    rows.forEach(function(row){
      var key=row.kind==='call'&&row.incidentId?'calls:'+row.incidentId:row.id;
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(row);
    });
    return Array.from(grouped.values());
  }

  var alertCategories={putv:'Calls',call:'Incidents',shortfall:'Resources'};
  function alertSeverity(row){
    var incident=row.incidentId&&Store.get('incidents',row.incidentId);
    if(row.kind==='putv'||(incident&&Rules.incidentUrgency(incident)==='Most Urgent'))return 'Critical';
    return row.kind==='shortfall'?'High':'Routine';
  }
  function alertRows(){
    var scope=view('alertScope','Active'),query=view('alertQuery','').trim().toLowerCase();
    var sort=view('alertSort','Newest first');
    return Notifications.entries().filter(row=>{
      var state=Notifications.alertState(row);
      var active=!state.snoozed&&!state.dismissed&&!state.closed&&!state.resolved&&!state.recovered&&!row.endedAt;
      if(scope==='Active'&&!active||scope==='History'&&active||scope==='Unread'&&state.read)return false;
      return [alertTitle(row),row.incidentId,Notifications.details(row),alertCategories[row.kind]].join(' ').toLowerCase().includes(query);
    }).sort((a,b)=>{
      if(sort==='Unacknowledged first'){
        var order=Number(Notifications.alertState(a).acknowledged)-Number(Notifications.alertState(b).acknowledged);
        if(order)return order;
      }
      if(sort==='Severity'){
        var rank={Critical:0,High:1,Routine:2},priority=rank[alertSeverity(a)]-rank[alertSeverity(b)];
        if(priority)return priority;
      }
      return (b.time_ms||0)-(a.time_ms||0);
    });
  }
  function alertsCard(){
    var group=view('alertGrouping','Severity');
    var lanes=group==='Severity'?['Critical','High','Routine']:['Incidents','Resources','Calls'];
    var rows=alertRows();
    var unread=Notifications.entries().filter(row=>!Notifications.alertState(row).read).length;
    function select(field,label,items){
      return '<label>'+label+' <select data-alert-filter="'+field+'">'+items.map(item=>'<option'+(view(field,items[0])===item?' selected':'')+'>'+item+'</option>').join('')+'</select></label>';
    }
    return '<div class="card alerts-card"><div class="card-h"><h2>Alerts</h2><span class="num" aria-label="'+unread+' unread">'+unread+'</span></div>'+
      '<div class="alert-board-controls"><input type="search" data-alert-search aria-label="Search alerts" placeholder="Search alerts" value="'+esc(view('alertQuery',''))+'">'+
      select('alertGrouping','Group by',['Severity','Source'])+select('alertScope','Show',['Active','Unread','History','All'])+
      select('alertSort','Sort',['Newest first','Severity','Unacknowledged first'])+'</div><div class="alerts-board">'+
      lanes.map(lane=>{
        var items=rows.filter(row=>(group==='Severity'?alertSeverity(row):alertCategories[row.kind])===lane);
        return '<section class="alerts-lane" data-alert-lane="'+lane+'" aria-label="'+lane+'" tabindex="-1"><header><h3>'+lane+'</h3><strong class="alerts-lane-count">'+items.length+'</strong></header>'+
          (items.length?'<ul class="alerts-list">'+items.map(alertRow).join('')+'</ul>':'<p class="empty">No matching alerts</p>')+'</section>';
      }).join('')+'</div></div>';
  }

  function alertRow(row){
    var state=Notifications.alertState(row),id=esc(row.id);
    var source=alertCategories[row.kind],severity=alertSeverity(row);
    var title=row.kind==='shortfall'?'Resource shortfall':row.kind==='putv'?'PUTV call received':'Incident call';
    var status=state.closed?'Closed':state.resolved?'Resolved':state.recovered?'Recovered':row.endedAt?'Source ended':state.snoozed?'Snoozed':state.dismissed?'Dismissed':state.escalated?'Escalated':state.acknowledged?'Acknowledged':'Pending';
    return '<li class="alert-compact-row" data-alert-entry="'+id+'"><button type="button" class="alert-row-main" data-alert-details="'+id+'">'+
      '<span class="alert-row-top"><strong>'+title+'</strong><time>'+esc(Number.isFinite(row.time_ms)?U.hhmmss(row.time_ms):'')+'</time></span>'+
      '<span class="alert-row-context"><span>'+esc(row.incidentId||source)+'</span><span class="alert-row-preview">'+esc(Notifications.details(row))+'</span></span>'+
      '<span class="alert-row-action">'+severity+' · '+status+(state.read?'':' · Unread')+'</span></button></li>';
  }

  function openAlertDetails(anchor,row){
    var state=Notifications.alertState(row);
    var actions=[['acknowledge','Acknowledge'],['follow-up','Add follow-up'],['escalate','Escalate'],['snooze','Snooze 5 min'],['dismiss','Dismiss'],['resolve','Resolve'],['close','Close alert']].filter(([action])=>{
      if(state.closed)return false;
      if(state.resolved)return action==='close';
      if(action==='close'||action==='acknowledge'&&state.acknowledged)return false;
      return !(row.kind==='putv'&&!state.acknowledged&&['snooze','dismiss','resolve'].includes(action));
    });
    var history=(state.audit||[]).map(item=>'<li>'+esc(U.hhmmss(item.time)+' · '+item.actor+' · '+item.action+(item.note?' · '+item.note:''))+'</li>').join('');
    var acknowledgement=state.acknowledgedAt?'<p>'+esc('Acknowledged by '+state.acknowledgedBy+' at '+U.hhmmss(state.acknowledgedAt))+'</p>':'';
    var rule=row.kind==='shortfall'?'Dispatch shortfall · target '+row.required+' units':row.kind==='putv'?'PUTV · acknowledgement required':'New call linked to an incident';
    var panel=showDashboardDetails(anchor,'Alert details','<p>'+esc(alertSeverity(row)+' · '+alertCategories[row.kind])+'</p><p>'+esc(rule)+'</p>'+
      '<p>'+esc(Notifications.details(row))+'</p>'+acknowledgement+(row.incidentId?'<button type="button" class="btn sm" data-alert-call="'+esc(row.id)+'">Open '+esc(row.incidentId)+'</button>':'')+
      (actions.some(([action])=>action==='follow-up')?'<p><textarea rows="2" data-alert-note aria-label="Follow-up note" placeholder="Follow-up note"></textarea></p>':'')+
      '<div class="alert-board-controls">'+actions.map(([action,label])=>'<button type="button" class="btn sm" data-alert-lifecycle="'+action+'">'+label+'</button>').join('')+'</div>'+
      (history?'<h3>Activity</h3><ol>'+history+'</ol>':''));
    panel.addEventListener('click',event=>{
      var button=event.target.closest('[data-alert-lifecycle]');
      if(!button)return;
      var action=button.dataset.alertLifecycle,note=panel.querySelector('[data-alert-note]')?.value.trim();
      if(action==='follow-up'&&!note){panel.querySelector('[data-alert-note]').focus();return;}
      if(action==='acknowledge'&&row.kind==='putv')acknowledgePutv(row.id);
      Notifications.alertAction(row,action,role,action==='follow-up'?note:'');
      var updated=[...document.querySelectorAll('[data-alert-details]')].find(item=>item.dataset.alertDetails===row.id);
      if(updated)openAlertDetails(updated,row);
      else closeDashboardPopup(false);
    });
  }

  function alertScrollPositions(body){
    return Array.from(body.querySelectorAll('.alerts-list'),function(list){
      return {
        lane:list.closest('[data-alert-lane]').dataset.alertLane,top:list.scrollTop,
        open:U.$$('[data-alert-incident][open]',list).map(function(group){return group.dataset.alertIncident;})
      };
    });
  }

  function restoreAlertScroll(body,positions){
    positions.forEach(function(position){
      var list=body.querySelector('[data-alert-lane="'+position.lane+'"] .alerts-list');
      if(!list)return;
      U.$$('[data-alert-incident]',list).forEach(function(group){
        group.open=position.open.includes(group.dataset.alertIncident);
      });
      list.scrollTop=position.top;
    });
  }

  function repaintAlerts(){
    if(App.screen()!=='dash')return;
    U.$$('#dash [data-widget="alerts"]').forEach(function(widget){
      var body=widget.querySelector('.widget-content'), y=body.scrollTop,positions=alertScrollPositions(body);
      var focused=body.contains(document.activeElement)?document.activeElement:null;
      var lane=focused?.closest('[data-alert-lane]')?.dataset.alertLane;
      var openIncident=focused?.closest('[data-alert-incident]')?.dataset.alertIncident;
      var action=focused&&['data-alert-details','data-alert-call','data-alert-review','data-alert-ack'].find(function(attribute){
        return focused.hasAttribute(attribute);
      });
      var id=widget.dataset.widgetInstance;
      body.innerHTML=withWidget(id,function(){return widgetContent(id,alertsCard());});
      body.scrollTop=y;
      restoreAlertScroll(body,positions);
      if(focused){
        var replacement=action&&body.querySelector('['+action+'="'+CSS.escape(focused.getAttribute(action))+'"]');
        var section=lane&&body.querySelector('[data-alert-lane="'+lane+'"]');
        var summary=openIncident&&section?.querySelector('[data-alert-incident="'+CSS.escape(openIncident)+'"] > summary');
        (replacement||summary||section)?.focus({preventScroll:true});
      }
    });
  }

  function recentCallGroups() {
    var grouped=new Map();
    Store.all('calls').filter(function(call){return call.incident_id&&Number.isFinite(call.time_ms);})
      .sort(function(a,b){return b.time_ms-a.time_ms;}).forEach(function(call){
        if(!grouped.has(call.incident_id)){
          var incident=Store.get('incidents',call.incident_id);
          if(!incident||Store.isIncidentDraft(incident))return;
          grouped.set(incident.id,{incident:incident,calls:[]});
        }
        grouped.get(call.incident_id).calls.push(call);
      });
    return Array.from(grouped.values());
  }

  function recentIncidentCalls(){
    var groups=recentCallGroups();
    var incident=view('recentCallIncident',recentCallIncident);
    var selected=groups.some(function(group){return group.incident.id===incident;})?incident:'all';
    var remaining=Number(pref('recentIncidentCalls').limit)||6;
    var sections=groups.filter(function(group){return selected==='all'||group.incident.id===selected;}).map(function(group){
      var rows=group.calls.slice(0,remaining), incident=group.incident;
      remaining-=rows.length;
      if(!rows.length)return '';
      return '<section class="recent-call-group"><header><b>'+esc(Store.incidentLabel(incident))+'</b><span>'+
        esc(incident.title||incident.type)+'</span><small>'+rows.length+' of '+group.calls.length+'</small></header>'+
        rows.map(function(call){
          return '<button class="persona-row" type="button" data-dash-call="'+esc(call.id)+'"><time>'+
            U.hhmm(call.time_ms)+'</time><span><strong>'+esc(Pins.callSummary(call)||call.id)+'</strong></span></button>';
        }).join('')+'</section>';
    }).join('');
    return '<div class="card"><div class="card-h"><h2>Recent incident calls</h2></div>'+
      '<label class="dash-site-filter recent-call-filter"><span>Incident</span><select data-recent-call-incident aria-label="Filter recent calls by incident">'+
      '<option value="all">All incidents</option>'+groups.map(function(group){
        var incident=group.incident;
        return '<option value="'+esc(incident.id)+'"'+(incident.id===selected?' selected':'')+'>'+
          esc(Store.incidentLabel(incident)+' · '+(incident.title||incident.type))+'</option>';
      }).join('')+'</select></label><div class="persona-list">'+(sections||'<p class="empty">No recent incident calls.</p>')+'</div></div>';
  }

  var responseStages=[['unassigned','No unit assigned'],['assigned','Assigned'],['on-scene','At scene']];
  function responseProgress(){
    var stages = new Map();
    Store.all('units').forEach(function(unit){
      if(!unit.incident_id || stages.get(unit.incident_id)==='on-scene')return;
      var onScene=/^(arrived|on scene|at scene|engaged)$/i.test(String(unit.status||'').trim());
      stages.set(unit.incident_id,onScene?'on-scene':'assigned');
    });
    var rows=Rules.sortIncidents(openIncidents()).map(function(incident){return {incident:incident,stage:stages.get(incident.id)||'unassigned'};});
    var responseFilter=view('responseFilter','all');
    var visible=rows.filter(function(row){return responseFilter==='all'||row.stage===responseFilter;})
      .slice(0,Number(pref('responseProgress').limit)||5);
    var filters=[['all','All open']].concat(responseStages).map(function(stage){
      var count=stage[0]==='all'?rows.length:rows.filter(function(row){return row.stage===stage[0];}).length;
      return '<button type="button" class="response-stage" data-response-stage="'+stage[0]+'" aria-pressed="'+(responseFilter===stage[0])+'">'+
        '<strong>'+count+'</strong><span>'+stage[1]+'</span></button>';
    }).join('');
    return '<div class="card"><div class="card-h"><h2>Response progress</h2></div>'+
      '<div class="response-stages" role="group" aria-label="Filter by response stage">'+filters+'</div><div class="persona-list">'+
      visible.map(function(row){
        var incident=row.incident,stage=responseStages.find(function(option){return option[0]===row.stage;});
        return '<button type="button" class="persona-row" data-dash-incident="'+esc(incident.id)+'">'+
          '<span><strong>'+esc(Store.incidentLabel(incident))+'</strong><small>'+esc(incident.type||incident.title)+'</small></span>'+
          '<span class="response-stage-label" data-stage="'+row.stage+'">'+stage[1]+'</span></button>';
      }).join('')+(visible.length?'':'<p class="empty">No open incidents in this stage.</p>')+'</div></div>';
  }

  function divisionCoverage(){
    var byDivision = new Map();
    Store.all('divisions').forEach(function(division){
      byDivision.set(division.id,{name:[division.code,division.name].filter(Boolean).join(' · '),available:0,assigned:0,total:0});
    });
    Store.all('units').forEach(function(unit){
      var key=unit.division || '';
      if(!byDivision.has(key))byDivision.set(key,{name:key||'Division not recorded',available:0,assigned:0,total:0});
      var division=byDivision.get(key);
      if(unit.incident_id)division.assigned++;
      else if(isAvailable(unit))division.available++;
      division.total++;
    });
    var rows=Array.from(byDivision.values()).sort(function(a,b){
      return (pref('divisionCoverage').order==='division'?0:a.available-b.available)||a.name.localeCompare(b.name);
    });
    var byCode=pref('divisionCoverage').order==='division';
    return '<div class="card"><div class="card-h"><h2>Division coverage</h2><small class="muted">'+
      (byCode?'Division code':'Fewest available first')+'</small></div>'+
      '<table class="dtable division-coverage"><thead><tr><th scope="col">Division</th><th scope="col">Available</th><th scope="col">Assigned</th></tr></thead><tbody>'+
      rows.map(function(division){
        var available=division.total?100*division.available/division.total:0;
        var assigned=division.total?100*division.assigned/division.total:0;
        var description=division.total?Math.round(available)+'% available · '+Math.round(assigned)+'% assigned · '+division.total+' units on roster':'No units recorded';
        return '<tr><th scope="row">'+esc(division.name)+'<span class="division-coverage-bar" role="img" aria-label="'+esc(description)+'" title="'+esc(description)+'">'+
          '<span style="width:'+available+'%"></span><span style="width:'+assigned+'%"></span></span></th>'+
          '<td class="division-available"><b>'+division.available+'</b></td><td><b>'+division.assigned+'</b></td></tr>';
      }).join('')+(rows.length?'':'<tr><td colspan="3" class="empty">No divisions recorded.</td></tr>')+'</tbody></table></div>';
  }
  function dashboardMenuIcon(){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';}
  function dashboardToolbar(){
    return '<div class="dashboard-toolbar"><div class="dashboard-heading"><h2>'+esc(PROFILES[role].subtitle)+'</h2></div>'+
      '<span class="spacer"></span><div class="dashboard-layout-actions">'+
      '<button type="button" class="btn dashboard-add-widget" data-widget-library aria-controls="dashboard-widget-library" aria-expanded="false">'+ic('layers',14)+' Widget library</button>'+
      '<details class="dashboard-layout-menu"><summary class="iconbtn" aria-label="Dashboard layout options" title="Layout options">'+dashboardMenuIcon()+
      '</summary><div><button type="button" data-dashboard-reset>Restore default layout</button></div></details></div></div>';
  }
  var widgetDescriptions={operators:'Officer availability and workload',hourly:'Calls and performance over time',command:'Current call queue and demand',performance:'Call answering performance',lost:'Follow up unanswered calls',silent:'Review repeated silent calls',resourceOverview:'Available and deployed resources',operationalIncidents:'Incidents requiring attention',unitBoard:'Unit assignments and current status',resources:'Deployment history by incident',alerts:'Notification history and PUTV acknowledgements',recentIncidentCalls:'Recent call reports linked to incidents',responseProgress:'Open incidents by current response stage',divisionCoverage:'Available and assigned units by division',resourceAvailability:'Resource counts by division, type and status',suddenRush:'Required, dispatched and arrived resources by division'};
  function closeWidgetLibrary(){
    if(!widgetLibrary)return;
    widgetLibrary.remove();
    widgetLibrary=null;
    var trigger=U.$('[data-widget-library]');
    if(trigger)trigger.setAttribute('aria-expanded','false');
  }

  function paintWidgetLibrary(){
    if(!widgetLibrary)return;
    var query=widgetLibrary.querySelector('input').value.trim().toLowerCase();
    var items=[...new Set([...WIDGETS.keys(),...order])];
    var onDashboard=items.filter(function(id){return config(id).visible;}).length;
    var showAdded=widgetLibrary.dataset.list==='added';
    widgetLibrary.querySelectorAll('[data-library-list]').forEach(function(button){
      var added=button.dataset.libraryList==='added';
      button.setAttribute('aria-pressed',String(showAdded===added));
      button.textContent=added?'On dashboard ('+onDashboard+')':'Available ('+(items.length-onDashboard)+')';
    });
    var matching=items.filter(function(id){
      return config(id).visible===showAdded&&
        (widgetName(id)+' '+widgetDescriptions[widgetType(id)]).toLowerCase().includes(query);
    });
    widgetLibrary.querySelector('[data-widget-catalogue]').innerHTML=matching.map(function(id){
      var name=esc(widgetName(id)),action=showAdded?'Remove':'Add';
      return '<div class="widget-catalogue-row"><span class="widget-catalogue-text"><strong>'+name+'</strong><small>'+
        esc(widgetDescriptions[widgetType(id)])+'</small></span><button type="button" class="btn sm" data-library-widget="'+id+
        '" aria-label="'+action+' '+name+'">'+action+'</button></div>';
    }).join('')||'<p class="empty">'+(query?'No widgets match your search.':showAdded?'Your dashboard is empty.':'All widgets are already on your dashboard.')+'</p>';
  }

  function openWidgetLibrary(){
    var trigger=U.$('[data-widget-library]');
    if(widgetLibrary){closeWidgetLibrary();trigger.focus();return;}
    widgetLibrary=document.createElement('section');
    widgetLibrary.className='dashboard-widget-library';
    widgetLibrary.id='dashboard-widget-library';
    widgetLibrary.dataset.list='available';
    widgetLibrary.setAttribute('aria-label','Widget library');
    widgetLibrary.innerHTML='<div class="widget-library-head"><h3>Widget library</h3>'+
      '<button type="button" class="iconbtn" data-library-close aria-label="Close widget library">'+ic('x',16)+'</button></div>'+
      '<div class="widget-library-controls"><div role="group" aria-label="Widget list">'+
      '<button type="button" class="btn" data-library-list="available"></button>'+
      '<button type="button" class="btn" data-library-list="added"></button></div>'+
      '<label class="widget-library-search">'+ic('search',15)+
      '<input type="search" aria-label="Search widgets" placeholder="Search widgets"></label></div>'+
      '<div class="widget-library-results" data-widget-catalogue></div>';
    widgetLibrary.addEventListener('input',paintWidgetLibrary);
    widgetLibrary.addEventListener('click',function(event){
      var close=event.target.closest('[data-library-close]');
      if(close){closeWidgetLibrary();U.$('[data-widget-library]').focus();return;}
      var tab=event.target.closest('[data-library-list]');
      if(tab){widgetLibrary.dataset.list=tab.dataset.libraryList;paintWidgetLibrary();return;}
      var button=event.target.closest('[data-library-widget]');
      if(!button)return;
      var id=button.dataset.libraryWidget,visible=!config(id).visible;
      layouts[id]=Object.assign({},layouts[id],{visible:visible});
      if(visible&&!order.includes(id))order.push(id);
      saveLayout();
      render();
      widgetLibrary.querySelector('[data-library-list][aria-pressed="true"]').focus({preventScroll:true});
      UI.toast(widgetName(id)+(visible?' added.':' removed.'));
    });
    widgetLibrary.addEventListener('keydown',function(event){
      if(event.key==='Escape'){event.preventDefault();closeWidgetLibrary();U.$('[data-widget-library]').focus();}
    });
    trigger.setAttribute('aria-expanded','true');
    U.$('#dash .dashboard-grid').before(widgetLibrary);
    paintWidgetLibrary();
    widgetLibrary.querySelector('input').focus();
  }

  function widgetMarkup(id, content) {
    var c=config(id), name=esc(widgetName(id));
    var basis=c.widthPct?c.widthPct+'%':widthBasis(c.span);
    return '<section class="dash-widget '+((layouts[id]||{}).compact?'dense':'')+'" data-widget="'+widgetType(id)+'" data-widget-instance="'+id+'"'+
      ((c.widthPct||layouts[id]?.manualWidth)?' data-custom-width':'')+(layouts[id]?.manualHeight?' data-custom-height':'')+' style="flex-basis:'+basis+';--custom-widget-width:'+basis+';--widget-height:'+c.height+'px">'+
      '<div class="widget-tools"><button type="button" class="widget-drag-handle" data-widget-drag="'+id+'" aria-label="Move '+name+' widget. Use arrow keys to reorder." title="Drag to move. Arrow keys also reorder.">⠿</button>'+
      '<button type="button" class="iconbtn widget-menu" data-widget-settings="'+id+'" aria-controls="widget-settings-'+id+'" aria-haspopup="dialog" aria-expanded="false" aria-label="'+name+' options" title="Widget options">'+dashboardMenuIcon()+'</button>'+
      '</div>'+
      '<div class="widget-content">'+widgetContent(id,content)+'</div>'+
      '<button type="button" class="dashboard-resize-grip edge" data-dashboard-resize="width" aria-label="Resize '+name+' width. Use Left and Right arrow keys." title="Drag edge to resize width"></button>'+
      '<button type="button" class="dashboard-resize-grip corner" data-dashboard-resize="both" aria-label="Resize '+name+'. Use arrow keys to adjust width and height." title="Drag corner to resize width and height"></button></section>';
  }

  function widgetContent(id, content) {
    if(layouts[id]?.name){
      content=content.replace(/(<h2\b[^>]*>)[\s\S]*?(<\/h2>)/,function(_,start,end){return start+esc(widgetName(id))+end;});
    }
    return configuredContent(widgetType(id),content).replace(/(<table\b[\s\S]*?<\/table>)/g,'<div class="dashboard-table-scroll" tabindex="0" role="region" aria-label="Scrollable table">$1</div>');
  }

  var dashboardPopup=null;

  function positionDashboardPopup(){
    if(!dashboardPopup)return;
    var {panel,anchor}=dashboardPopup;
    var rect=anchor.getBoundingClientRect(),margin=10,gap=6;
    if(!anchor.isConnected||!anchor.getClientRects().length||rect.bottom<0||rect.top>window.innerHeight){
      closeDashboardPopup(false);
      return;
    }
    var width=panel.offsetWidth,height=panel.offsetHeight;
    var below=rect.bottom+gap,above=rect.top-gap-height;
    var top=below+height>window.innerHeight-margin&&above>=margin?above:below;
    panel.style.left=Math.max(margin,Math.min(rect.right-width,window.innerWidth-width-margin))+'px';
    panel.style.top=Math.max(margin,Math.min(top,window.innerHeight-height-margin))+'px';
  }

  function closeDashboardPopup(restoreFocus){
    if(!dashboardPopup)return;
    var {panel,anchor}=dashboardPopup;
    dashboardPopup=null;
    panel.remove();
    anchor.setAttribute('aria-expanded','false');
    if(restoreFocus)anchor.focus({preventScroll:true});
  }

  function showDashboardPopup(anchor,panel){
    closeDashboardPopup(false);
    dashboardPopup={anchor:anchor,panel:panel};
    panel.setAttribute('popover','manual');
    panel.setAttribute('role','dialog');
    anchor.setAttribute('aria-expanded','true');
    anchor.closest('.dash-widget, .dashboard-toolbar').append(panel);
    panel.showPopover();
    positionDashboardPopup();
    panel.querySelector('[data-popup-focus], [data-dashboard-popup-close]')?.focus({preventScroll:true});
  }

  function popupHeading(title){
    return '<div class="dashboard-popup-heading"><h3>'+esc(title)+'</h3>'+
      '<button type="button" class="iconbtn" aria-label="Close" data-dashboard-popup-close>'+ic('x',15)+'</button></div>';
  }

  function showDashboardDetails(anchor,title,body,variant){
    var panel=document.createElement('section');
    panel.className='dashboard-popup'+(variant?' '+variant:'');
    panel.setAttribute('aria-label',title);
    panel.innerHTML=popupHeading(title)+'<div class="dashboard-popup-body">'+body+'</div>';
    showDashboardPopup(anchor,panel);
    return panel;
  }

  var widgetBodies={command:callOverviewCard,performance:performanceCard,resources:resourceCard,hourly:hourlyCard,silent:silentCard,lost:lostCard,operators:operatorCard,resourceOverview:resourceOverview,operationalIncidents:operationalIncidents,unitBoard:unitBoard,alerts:alertsCard,recentIncidentCalls:recentIncidentCalls,responseProgress:responseProgress,divisionCoverage:divisionCoverage,resourceAvailability:resourceAvailability,suddenRush:suddenRush};

  function render(){
    var root=U.$('#dash');if(!root||resizing)return;
    closeDashboardPopup(false);
    var matrixScroll=new Map(),alertScroll=new Map();
    if(root.dataset.role===role)root.querySelectorAll('[data-widget="alerts"]').forEach(function(widget){
      var body=widget.querySelector('.widget-content');
      alertScroll.set(widget.dataset.widgetInstance,{top:body.scrollTop,lanes:alertScrollPositions(body)});
    });
    if(root.dataset.role===role)root.querySelectorAll('[data-widget="resourceAvailability"]').forEach(function(widget){
      matrixScroll.set(widget.dataset.widgetInstance,widget.querySelector('.dashboard-table-scroll')?.scrollLeft||0);
    });
    order=order.filter(function(id){return WIDGETS.has(widgetType(id));});DEFINITIONS.forEach(function(d,index){
      if(order.includes(d[0]))return;
      var previous=DEFINITIONS[index-1],position=previous?order.indexOf(previous[0])+1:0;
      order.splice(position,0,d[0]);
    });
    root.dataset.role=role;
    document.body.dataset.dashboardProfile=role;
    root.style.setProperty('--dashboard-accent',PROFILES[role].accent);
    root.innerHTML=dashboardToolbar()+'<div class="dashboard-grid">'+order.map(function(id){
      return config(id).visible?withWidget(id,function(){return widgetMarkup(id,widgetBodies[widgetType(id)]());}):'';
    }).join('')+'</div>';
    if(widgetLibrary){
      root.querySelector('[data-widget-library]').setAttribute('aria-expanded','true');
      root.querySelector('.dashboard-grid').before(widgetLibrary);
    }
    root.querySelectorAll('[data-widget="hourly"]').forEach(function(widget){
      var id=widget.dataset.widgetInstance, body=widget.querySelector('.widget-content');
      withWidget(id,function(){
        if(Boolean(body.querySelector('table'))!==useHourlyTable())body.innerHTML=widgetContent(id,hourlyCard());
      });
    });
    matrixScroll.forEach(function(scrollLeft,id){
      var scroller=widgetElement(id)?.querySelector('.dashboard-table-scroll');
      if(scroller)scroller.scrollLeft=scrollLeft;
    });
    alertScroll.forEach(function(position,id){
      var body=widgetElement(id)?.querySelector('.widget-content');
      if(body){
        body.scrollTop=position.top;
        restoreAlertScroll(body,position.lanes);
      }
    });
    paintWidgetLibrary();
  }
  function moveWidget(id,target,after){
    if(id===target||order.indexOf(id)<0||order.indexOf(target)<0)return false;
    var next=order.filter(function(x){return x!==id;}),index=next.indexOf(target)+(after?1:0);next.splice(index,0,id);
    if(next.join('|')===order.join('|'))return false;
    order=next;saveLayout();return true;
  }
  function initWidgetMoving(root){
    root.addEventListener('keydown',function(e){var h=e.target.closest('[data-widget-drag]');if(!h||!/^Arrow(Up|Down|Left|Right)$/.test(e.key))return;e.preventDefault();var id=h.dataset.widgetDrag,visible=order.filter(function(x){return config(x).visible;}),i=visible.indexOf(id),forward=e.key==='ArrowDown'||e.key==='ArrowRight',target=visible[i+(forward?1:-1)];if(target&&moveWidget(id,target,forward)){render();root.querySelector('[data-widget-drag="'+id+'"]').focus();}});
    root.addEventListener('pointerdown',function(e){
      var handle=e.target.closest('[data-widget-drag]');if(!handle||e.button!==0)return;
      e.preventDefault();var id=handle.dataset.widgetDrag,widget=handle.closest('.dash-widget'),startX=e.clientX,startY=e.clientY,active=false,ghost=null,target=null,after=false,lastY=e.clientY,raf=0;
      handle.setPointerCapture(e.pointerId);resizing=true;
      function clearTargets(){root.querySelectorAll('.widget-drop-before,.widget-drop-after').forEach(function(w){w.classList.remove('widget-drop-before','widget-drop-after','widget-drop-horizontal');});}
      function scroll(){if(!active)return;var scroller=root.closest('.screen')||root;var delta=lastY<110?-14:lastY>window.innerHeight-85?14:0;if(delta){var node=scroller;while(node&&node.scrollHeight<=node.clientHeight+1)node=node.parentElement;if(node)node.scrollTop+=delta;else window.scrollBy(0,delta);}raf=requestAnimationFrame(scroll);}
      function move(ev){lastY=ev.clientY;if(!active&&Math.hypot(ev.clientX-startX,ev.clientY-startY)<5)return;
        if(!active){active=true;widget.classList.add('widget-is-dragging');document.body.classList.add('widget-dragging');ghost=document.createElement('div');ghost.className='widget-drag-preview';ghost.textContent=widgetName(id);document.body.appendChild(ghost);raf=requestAnimationFrame(scroll);}
        ghost.style.left=(ev.clientX+16)+'px';ghost.style.top=(ev.clientY+12)+'px';clearTargets();target=null;
        var grid=root.querySelector('.dashboard-grid'),bounds=grid.getBoundingClientRect();
        if(ev.clientX<bounds.left||ev.clientX>bounds.right||ev.clientY<bounds.top||ev.clientY>bounds.bottom)return;
        var nearest=Infinity,candidate,rect;
        grid.querySelectorAll(':scope > .dash-widget').forEach(function(item){
          if(item===widget)return;
          var r=item.getBoundingClientRect();
          var distance=Math.hypot(Math.max(r.left-ev.clientX,0,ev.clientX-r.right),Math.max(r.top-ev.clientY,0,ev.clientY-r.bottom));
          if(distance<nearest){nearest=distance;candidate=item;rect=r;}
        });
        if(!candidate)return;
        var nearTop=ev.clientY<rect.top+Math.min(rect.height*.24,65);
        var nearBottom=ev.clientY>rect.bottom-Math.min(rect.height*.24,65);
        after=nearBottom||!nearTop&&ev.clientX>rect.left+rect.width/2;
        target=candidate.dataset.widgetInstance;candidate.classList.add(after?'widget-drop-after':'widget-drop-before');
        candidate.classList.toggle('widget-drop-horizontal',!nearTop&&!nearBottom);
      }
      function end(ev){cancelAnimationFrame(raf);handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',cancel);handle.removeEventListener('lostpointercapture',cancel);document.removeEventListener('keydown',escape);clearTargets();widget.classList.remove('widget-is-dragging');document.body.classList.remove('widget-dragging');if(ghost)ghost.remove();resizing=false;if(ev.type!=='pointercancel'&&target&&moveWidget(id,target,after)){render();root.querySelector('[data-widget-drag="'+id+'"]').focus();}}
      function cancel(){end({type:'pointercancel'});}function escape(ev){if(ev.key==='Escape')cancel();}
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',cancel);handle.addEventListener('lostpointercapture',cancel);document.addEventListener('keydown',escape);
    });
  }
  function performanceCard() {
    var totals=performanceTotals(metricSite('performance'));
    var inTarget=totals.answered-totals.late;
    var shortDrops=0; // The demo aggregate has no short-drop events.
    var eligible=totals.answered+totals.lost-shortDrops;
    var psp=pspRate(totals.answered,totals.late,totals.lost,shortDrops);
    return '<div class="card psp-card"><div class="card-h"><h2>PSP performance</h2></div>'+
      metricSiteFilter('performance')+
      '<div class="psp-lead">'+kpi('PSP', pspText(psp), '', psp>=.9?'good':'badk')+
      kpi('Answered within 10s', inTarget, '/ '+eligible, '')+'</div>'+
      '<div class="psp-totals">'+kpi('Shift answered', totals.answered, '', '', true)+
      kpi('Shift lost', totals.lost, '', 'badk', true)+kpi('Abandoned', totals.abandoned, '', 'warnk', true)+'</div></div>';
  }
  function callOverviewCard() {
    var current=siteBars[siteOptions.indexOf(metricSite('command'))-1]||bar;
    var metrics = [
      ['In queue', current.queue, current.queue > 6 ? 'badk' : '', 'queue'],
      ['Longest wait', current.wait, '', 'wait'],
      ['Ongoing calls', current.ongoing, '', 'ongoing']
    ];
    return '<div class="card call-overview-card"><div class="card-h"><h2>Call overview</h2></div>'+metricSiteFilter('command')+
      '<div class="call-overview-metrics">'+metrics.map(function (metric) {
        var unit = metric[3] === 'wait' ? ' <small>min</small>' : '';
        return '<div class="kpi call-overview-metric" data-call-metric="'+metric[3]+'">'+
          '<div class="kl">'+metric[0]+'</div><div class="kv '+metric[2]+'">'+metric[1]+unit+'</div></div>';
      }).join('')+'</div></div>';
  }
  function hourlyCard() {
    var metrics=[
      ['answered','Answered','var(--chart-answered,#E9EFF8)'],
      ['lost','Lost','var(--chart-lost,#F57591)'],
      ['psp','PSP','var(--chart-psp,#56D5AD)']
    ].filter(function(metric){return enabled('hourly',metric[0]);});
    var table='<table class="dtable"><thead><tr><th>Hour</th>'+metrics.map(function(metric){return '<th>'+metric[1]+'</th>';}).join('')+
      '</tr></thead><tbody>'+HOURS.map(function(hour){
        var answered=hour.a==null?null:hour.a+(hour.current?liveAnswered:0);
        var values={answered:answered,lost:hour.l,psp:answered==null?null:pspText(pspRate(answered,hour.late,hour.l,0))};
        return '<tr><td>'+hour.h+'</td>'+metrics.map(function(metric){return '<td>'+(values[metric[0]]??'—')+'</td>';}).join('')+'</tr>';
      }).join('')+'</tbody></table>';
    var legend=metrics.map(function(metric){return '<span style="color:'+metric[2]+'">● '+metric[1]+'</span>';}).join('');
    var x0=70,xStep=112,plotTop=40,plotBottom=250,plotRight=x0+HOURS.length*xStep,liveX=x0+8*xStep,futureX=liveX+xStep;
    var points=function(key){return HOURS.map(function(x,i){if(x.a==null)return '';var a=x.a+(x.current?liveAnswered:0),v=key==='a'?a:key==='l'?x.l:(pspRate(a,x.late,x.l,0)||0)*30;return (x0+i*xStep)+','+(plotBottom-v/30*(plotBottom-plotTop));}).filter(Boolean).join(' ');};
    var chart='<svg class="call-load-chart" viewBox="0 0 1480 300" role="img" aria-label="Hourly answered calls, lost calls and PSP percentage"><rect x="'+liveX+'" y="'+plotTop+'" width="'+xStep+'" height="'+(plotBottom-plotTop)+'" fill="var(--chart-live-bg,#5aa9ff12)"/><rect x="'+futureX+'" y="'+plotTop+'" width="'+(plotRight-futureX)+'" height="'+(plotBottom-plotTop)+'" fill="var(--chart-future-bg,#ffffff03)"/>'+[0,10,20,30].map(function(n){var y=plotBottom-n/30*(plotBottom-plotTop);return '<line x1="'+x0+'" y1="'+y+'" x2="'+plotRight+'" y2="'+y+'" stroke="var(--chart-grid,#ffffff14)"/><text x="48" y="'+(y+4)+'" text-anchor="end">'+n+'</text><text x="1430" y="'+(y+4)+'">'+Math.round(n/30*100)+'%</text>';}).join('')+'<line x1="'+x0+'" y1="'+(plotBottom-0.9*(plotBottom-plotTop))+'" x2="'+plotRight+'" y2="'+(plotBottom-0.9*(plotBottom-plotTop))+'" stroke="var(--chart-psp,#56D5AD)" stroke-opacity=".35" stroke-dasharray="5 6"/><text x="'+(plotRight-4)+'" y="'+(plotBottom-0.9*(plotBottom-plotTop)-5)+'" text-anchor="end" class="chart-target-label">90% target</text><text x="'+x0+'" y="24">CALLS</text><text x="'+plotRight+'" y="24" text-anchor="end">PSP %</text>'+HOURS.map(function(x,i){return '<text x="'+(x0+i*xStep)+'" y="280" text-anchor="middle">'+x.h.slice(0,5)+'</text>';}).join('')+[['a','var(--chart-answered,#E9EFF8)','answered'],['l','var(--chart-lost,#F57591)','lost'],['p','var(--chart-psp,#56D5AD)','psp']].map(function(v){return enabled('hourly',v[2])?'<polyline points="'+points(v[0])+'" fill="none" stroke="'+v[1]+'" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>':'';}).join('')+'<text x="'+(liveX+8)+'" y="56" class="chart-live-label" fill="#79bdff">LIVE</text></svg>';
    var tableMode=useHourlyTable();
    var rosterButton=enabled('hourly','shiftRoster')?'<button type="button" class="btn sm" data-hourly-roster>'+ic('users',14)+' Shift roster <b>'+OPS.reduce(function(total,group){return total+group.list.length;},0)+'</b></button>':'';
    return '<div class="card hourly-card"><div class="card-h"><h2>Hourly call load</h2><span class="spacer"></span>'+rosterButton+'<button class="btn sm" data-hourly-toggle aria-pressed="'+(view('hourlyMode','auto')!=='auto')+'">'+(tableMode?'Show chart':'Hourly breakdown')+'</button></div><div class="hourly-meta"><span class="pill ok">PSP target ≥ 90%</span><span>08:00 to 20:00 · 12 h shift</span></div><div class="chart-key">'+legend+'<span class="muted">Upcoming hours shown when available</span></div>'+(tableMode?table:chart)+(enabled('hourly','totals')?'<div class="hourly-totals"><span>SHIFT TOTAL</span><div>Answered <b>'+totA+'</b></div><div>Lost <b class="badk">'+totL+'</b></div><div>Live PSP <b class="good">'+(pspAll()*100).toFixed(1)+'%</b></div></div>':'')+'</div>';
  }
  function openShiftRoster(anchor){
    var people=OPS.flatMap(function(group){
      return group.list.map(function(operator){return {...operator,status:group.name,colour:group.colour};});
    }).sort(function(a,b){return a.name.localeCompare(b.name);});
    var rows=people.map(function(person){
      var info=[person.ext,person.langs.join('/'),person.site].join(' · ');
      return '<li data-shift-person="'+esc((person.name+' '+info+' '+person.status).toLowerCase())+'" data-shift-person-site="'+esc(person.site)+'">'+
        '<span class="shift-roster-avatar" style="--operator-ring:'+esc(person.colour)+'">'+esc(person.ini)+'</span>'+
        '<span><b>'+esc(person.name)+'</b><small>'+esc(info)+'</small></span><span class="shift-roster-status">'+esc(person.status)+'</span></li>';
    }).join('');
    var panel=showDashboardDetails(anchor,'Shift roster',
      '<div class="shift-roster-filters"><input type="search" placeholder="Search operators" aria-label="Search operators">'+
      '<select aria-label="Operator site">'+siteOptions.map(function(site){return '<option>'+esc(site)+'</option>';}).join('')+'</select></div>'+
      '<p class="shift-roster-count" aria-live="polite"></p><ul class="shift-roster-list">'+rows+'</ul>','shift-roster-popup');
    var search=panel.querySelector('input'),site=panel.querySelector('select');
    function filter(){
      var term=search.value.trim().toLowerCase(),shown=0;
      panel.querySelectorAll('[data-shift-person]').forEach(function(row){
        row.hidden=!row.dataset.shiftPerson.includes(term)||(site.selectedIndex!==0&&row.dataset.shiftPersonSite!==site.value);
        if(!row.hidden)shown++;
      });
      panel.querySelector('.shift-roster-count').textContent=shown+' of '+people.length+' shown';
    }
    search.addEventListener('input',filter);
    site.addEventListener('change',filter);
    filter();
    search.focus({preventScroll:true});
  }

  function shiftCard() {
    var psp = pspAll();
    return '<div class="card"><div class="card-h"><h2>Shift totals</h2><span class="spacer"></span><span class="badge outline">12 h shift</span></div>' +
      '<div class="kpis">' + kpi('Answered', totA, 'calls', 'good') + kpi('Lost', totL, 'calls', 'badk') + kpi('Live PSP', pspText(psp), '', psp >= 0.9 ? 'good' : 'badk') + '</div>' +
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
      return '<button data-range="' + r[0] + '" class="' + (view('range',range) === r[0] ? 'on' : '') + '">' + r[1] + '</button>';
    }).join('') + '</span>';
  }
  var putvSimulation=U.lsGet('dashboardPutvSimulation',null);

  function putvPending(){
    return !!putvSimulation&&!putvSimulation.acknowledgedAt;
  }

  function renderPutvAlert(){
    var existing=U.$('.putv-alert');
    if(!putvPending()){
      existing?.remove();
      return;
    }
    if(existing)return;
    var toast=U.el('section','putv-alert','<div class="putv-alert-icon" aria-hidden="true">'+ic('alert',19)+'</div>'+
      '<div class="putv-alert-message" role="alert"><strong>PUTV call received</strong>'+
      '<div class="putv-alert-details"><span>Caller <b>'+esc(putvSimulation.no)+'</b></span>'+
      '<time datetime="'+esc(putvSimulation.t)+'">'+U.hhmmss(U.parseT(putvSimulation.t))+'</time></div></div>'+
      '<button type="button" class="btn" data-putv-acknowledge>Acknowledge</button>');
    toast.querySelector('[data-putv-acknowledge]').onclick=function(){
      if(acknowledgePutv('putv:'+putvSimulation.t))U.$('[data-simulate-putv]')?.focus({preventScroll:true});
    };
    document.body.prepend(toast);
  }

  function acknowledgePutv(id){
    var stamp=Notifications.acknowledge(id);
    if(!stamp)return false;
    if(putvSimulation&&id==='putv:'+putvSimulation.t){
      putvSimulation.acknowledgedAt=stamp;
      U.lsSet('dashboardPutvSimulation',putvSimulation);
      renderPutvAlert();
      if(App.screen()==='dash')U.$$('#dash [data-widget="silent"]').forEach(function(widget){
        var instance=widget.dataset.widgetInstance;
        widget.querySelector('.widget-content').innerHTML=withWidget(instance,function(){return widgetContent(instance,silentCard());});
      });
    }
    return true;
  }

  function simulatePutvCall(){
    if(putvPending())return;
    putvSimulation={no:'8000 0001',t:new Date().toISOString(),n:1,flag:true,action:'PUTV CALLER'};
    U.lsSet('dashboardPutvSimulation',putvSimulation);
    Notifications.addPutv(putvSimulation);
    render();
    renderPutvAlert();
    U.$('[data-putv-acknowledge]')?.focus({preventScroll:true});
  }

  function silentCard() {
    var rows = (putvSimulation?[putvSimulation,...SILENT]:SILENT).filter(function (s) { return inRange(s.t); });
    return '<div class="card"><div class="card-h"><h2>Silent calls</h2>' +
      '<span class="num">' + rows.length + '</span></div><div class="filter-row silent-calls-controls">'+rangeSeg()+
      '<button type="button" class="btn sm" data-simulate-putv'+(putvPending()?' disabled':'')+'>Simulate PUTV call</button></div>'+
      '<table class="dtable silent-calls-table"><thead><tr><th>No.</th><th>Phone no.</th><th>Time</th><th class="r">Count</th><th>Action / status</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (s, i) {
        return '<tr'+(s.action==='PUTV CALLER'?' class="silent-putv-row"':'')+'><td class="mono">' + (s.flag ? '<span class="badk">' + ic('alert', 12) + '</span> ' : '') + (i + 1) + '</td>' +
          '<td class="mono"><b>' + esc(s.no) + '</b></td><td class="mono">' + U.hhmmss(U.parseT(s.t)) + '</td>' +
          '<td class="r"><b>' + s.n + '</b>' + (s.n > 1 ? ' <span class="muted">' + ic('chevD', 12) + '</span>' : '') + '</td>' +
          '<td>' + (s.action ? '<span class="pill ' + (s.flag?'bad':s.action === 'REPEATED CALLER' ? 'warn' : 'neut') + '">' + esc(s.action) + '</span>'+
          (s===putvSimulation&&s.acknowledgedAt?' <small class="muted">Acknowledged</small>':'') : '<span class="muted">—</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty">No silent calls in this time range.</div></td></tr>') +
      '</tbody></table></div>';
  }
  function lostCard(){
    var now=Date.now();
    var callers=new Map();
    LOST.filter(row=>inLostRange(U.parseT(row.t),now))
      .sort((a,b)=>U.parseT(b.t)-U.parseT(a.t)).forEach(row=>{
        var key=lostCallerKey(row);
        if(!callers.has(key))callers.set(key,[]);
        callers.get(key).push(row);
      });
    var rows=[...callers.values()].map(calls=>calls[0]);
    var pending=rows.filter(function(row){return !isResolved(row);}).sort(function(a,b){return U.parseT(b.t)-U.parseT(a.t);});
    var completed=rows.filter(isResolved).sort(function(a,b){
      return (callbackRecord(a).resolvedAt||0)-(callbackRecord(b).resolvedAt||0)||U.parseT(b.t)-U.parseT(a.t);
    });
    var filters='<div class="filter-row lost-time-filter" role="group" aria-label="Lost call received time">'+
      '<span>Received</span><span class="seg">'+RANGES.map(function(rangeOption){
        var [id,label]=rangeOption, selected=view('lostRange',lostRange)===id;
        return '<button type="button" data-lost-range="'+id+'" class="'+(selected?'on':'')+
          '" aria-pressed="'+selected+'">'+(id==='shift'?'Current shift':label)+'</button>';
      }).join('')+'</span></div>';
    function groupedMarkup(items){
      return items.map(row=>{
        var attempts=callers.get(lostCallerKey(row));
        var history=attempts.length>1?attempts.map(call=>U.hhmmss(U.parseT(call.t))+' · '+hm(call.dur)).join(' / '):'';
        return '<tr data-lost-call-row="'+esc(lostKey(row))+'"><td class="mono"'+(history?' title="'+esc(history)+'"':'')+'>'+
          U.hhmmss(U.parseT(row.t))+'</td><td>'+hm(row.dur)+'</td><td class="mono">'+esc(row.no)+'</td><td>'+
          callbackControl(row)+'</td><td class="lost-confirm-cell">'+callbackCheckbox(row)+'</td></tr>';
      }).join('');
    }
    var expanded=view('resolvedExpanded',false),completedId='lost-completed-'+(activeWidget||'lost');
    return '<div class="card lost-calls-card"><div class="card-h"><h2>Lost calls</h2><span class="num" aria-label="'+
      pending.length+' pending">'+pending.length+'</span></div>'+filters+
      '<table class="dtable lost-calls-table"><thead><tr><th>Received</th><th>Duration</th><th>Phone</th><th>Callback status</th><th scope="col" class="lost-confirm-cell">Resolved</th></tr></thead>'+
      '<tbody data-lost-pending>'+groupedMarkup(pending)+
      (pending.length?'':'<tr><td colspan="5" class="empty">No pending lost calls in this time range.</td></tr>')+'</tbody>'+
      (completed.length?'<tbody><tr class="lost-completed-label"><th colspan="5" scope="rowgroup">'+
        '<button type="button" data-lost-resolved-toggle aria-expanded="'+expanded+'" aria-controls="'+completedId+'">'+
        ic('chevR',14)+'<span>Marked as resolved</span><span class="lost-completed-count">'+completed.length+'</span></button></th></tr></tbody>'+
        '<tbody id="'+completedId+'" data-lost-completed'+(expanded?'':' hidden')+'>'+groupedMarkup(completed)+'</tbody>':'')+
      '</table></div>';
  }
  function operatorFilter(label, attribute, options, selected) {
    return '<div class="operator-filter" role="group" aria-label="'+label+'">'+
      '<span class="operator-filter-label">'+label+'</span><span class="seg">'+
      options.map(function (option) {
        var active = selected === option;
        return '<button type="button" data-'+attribute+'="'+esc(option)+'" class="'+(active?'on':'')+
          '" aria-pressed="'+active+'">'+esc(option==='ALL'?'All':option)+'</button>';
      }).join('')+'</span></div>';
  }

  function operatorAvatar(person,status) {
    var tooltipId = 'operator-name-'+activeWidget+'-'+person.site.replace(/\s+/g,'-')+'-'+person.ext;
    var elapsed=operatorElapsed(person,status,Date.now());
    var threshold=operatorWarningSeconds[status];
    var warningText=status==='In call'?'Call duration at least 5 minutes':'Task duration at least 15 minutes';
    var languages = person.langs.map(function (language) { return '<span>'+esc(language)+'</span>'; }).join('');
    return '<div class="operator-avatar-card" data-operator-start-seconds="'+person.on+'" data-operator-status="'+esc(status)+'" tabindex="0" aria-describedby="'+tooltipId+'">'+
      '<span class="operator-ring">'+esc(person.ini)+(threshold?'<span class="operator-duration-warning" role="img" aria-label="'+warningText+'" title="'+warningText+'"'+(elapsed<threshold?' hidden':'')+'>!</span>':'')+'</span>'+
      (enabled('operators','timer')?'<b class="operator-timer" aria-label="Time in status: '+esc(hm(elapsed))+'">'+operatorClockText(elapsed)+'</b>':'')+
      (enabled('operators','languages')?'<div class="operator-language-chips">'+languages+'</div>':'')+
      (enabled('operators','extension')?'<small>Ext '+esc(person.ext)+'</small>':'')+
      (enabled('operators','site')?'<small>'+esc(person.site)+'</small>':'')+
      '<span class="operator-full-name" role="tooltip" id="'+tooltipId+'">'+esc(person.name)+'</span></div>';
  }

  function operatorKey(person) {return person.site+'/'+person.ext;}
  function operatorIncluded(person,settings) {
    var hidden=settings.hiddenOperators||[];
    return !hidden.includes(operatorKey(person))&&!hidden.includes(person.ext);
  }
  function operatorGroups() {
    var settings = pref('operators');
    return OPS.filter(function (group) {
      return enabled('operators',group.name);
    }).map(function (group) {
      return {
        name: group.name,
        colour: group.colour,
        people: group.list.filter(function (person) {
          return passFilter(person) && operatorIncluded(person,settings);
        })
      };
    });
  }
  function operatorCard() {
    var groups=operatorGroups();
    var totals = groups.map(function (group) {
      return '<div style="--status-base:'+esc(group.colour)+'"><span>'+esc(group.name)+'</span><b>'+group.people.length+'</b></div>';
    }).join('');
    var avatars = groups.map(function (group) {
      return '<div class="operator-status-group" role="group" aria-label="'+esc(group.name)+
        '" style="--status-base:'+esc(group.colour)+'"><div class="operator-group-people">'+
        (group.people.length?group.people.map(function(person){return operatorAvatar(person,group.name);}).join(''):'<small class="muted">No operators</small>')+
        '</div></div>';
    }).join('');
    return '<div class="card operator-card"><div class="card-h"><h2>Operator Status</h2>'+
      '<span class="spacer"></span><div class="operator-filters">'+
      operatorFilter('Site','site',['All Sites','Site 1','Site 2'],view('site',siteF))+
      operatorFilter('Language','lang',['ALL','EN','CH','MS','TM'],view('language',langF))+
      '</div></div><div class="operator-status-totals">'+totals+'</div>'+
      '<div class="operator-strip">'+avatars+'</div></div>';
  }
  function passFilter(p){
    var site=view('site',siteF),language=view('language',langF);
    return (site==='All Sites'||p.site===site)&&(language==='ALL'||p.langs.includes(language));
  }
  var CONTENT_FIELDS={
    lost:['Received','Duration','Phone','Callback status','Resolved'],silent:['No.','Phone no.','Time','Count','Action / status'],unitBoard:resourceDetailColumns,resources:['Time','Incident','Resource / officer','Role / action','Status','ETA'],
    suddenRush:['Required','Dispatched','Acknowledged','Arrived','Shortfall'],
    command:['Ongoing calls','In queue','Longest wait'],performance:['PSP','Answered <10s','Shift answered','Shift lost','Abandoned'],shift:['Answered','Lost','Live PSP'],resourceOverview:['Resources','Deployed','Divisions deployed']
  };
  function configuredContent(id,html){
    if(!CONTENT_FIELDS[id])return html;var box=document.createElement('div');box.innerHTML=html;
    box.querySelectorAll('table').forEach(function(table){var headers=Array.from(table.querySelectorAll('thead th'));headers.forEach(function(th,index){if(enabled(id,'field:'+th.textContent.trim()))return;table.querySelectorAll('tr').forEach(function(row){var cell=row.children[index];if(cell&&cell.colSpan===1)cell.hidden=true;});});});
    box.querySelectorAll('.kpi,.resource-metric').forEach(function(metric){var label=metric.querySelector('.kl,small');if(label&&!enabled(id,'field:'+label.textContent.trim()))metric.hidden=true;});
    return box.innerHTML;
  }
  function operatorRosterOptions(settings) {
    var people=OPS.flatMap(function(g){return g.list;}).sort(function(a,b){return a.name.localeCompare(b.name);});
    return operatorFilter('Site','operator-site',siteOptions,'All Sites')+
      '<input type="search" data-operator-search placeholder="Search name or extension" aria-label="Search operators">'+
      '<div class="widget-operator-options">'+[true,false].map(function(included){
        var members=people.filter(function(person){return operatorIncluded(person,settings)===included;});
        return '<div class="widget-operator-group" data-operator-group="'+included+'"><h5>'+
          (included?'Included':'Excluded')+' <span data-operator-count>'+members.length+'</span></h5><div data-operator-members>'+
          members.map(function(person){
            var meta=person.ext+' · '+person.site;
            return '<label class="widget-option" data-operator-location="'+esc(person.site)+'" data-operator-row="'+
              esc([person.name,person.ini,meta].join(' ').toLowerCase())+'"><span><b>'+
              esc(person.name)+'</b><small>'+esc(meta)+'</small></span><input type="checkbox" data-operator="'+
              esc(operatorKey(person))+'"'+(included?' checked':'')+'></label>';
          }).join('')+'</div><p class="muted" data-operator-empty'+(members.length?' hidden':'')+'>No '+(included?'included':'excluded')+' operators match these filters.</p></div>';
      }).join('')+'</div>';
  }

  function exportWidget(widget,format) {
    var id=widget.dataset.widget;
    var content=widget.querySelector('.widget-content');
    var instance=widget.dataset.widgetInstance;
    var rows=withWidget(instance,function(){return widgetExportRows(id,content);});
    var name=widgetName(instance).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||id;
    if(format==='xlsx'){
      UI.download(name+'.xlsx',WidgetXlsx.file(rows),WidgetXlsx.mime);
      return;
    }
    var csv=rows.map(function(row){
      return row.map(function(value){
        var cell=String(value??'');
        // Keep free text inert when opened in spreadsheet software.
        if(/^\s*[=+@-]|^[\t\r]/.test(cell)&&!/^[-+]?\d+(\.\d+)?%?$/.test(cell))cell="'"+cell;
        return '"'+cell.replace(/"/g,'""')+'"';
      }).join(',');
    }).join('\r\n');
    UI.download(name+'.csv','\uFEFF'+csv,'text/csv;charset=utf-8');
  }

  function widgetExportRows(id,content) {
    function value(node) {
      if(!node)return '';
      var control=node.querySelector('input[type="checkbox"],select');
      if(control)return control.type==='checkbox'?(control.checked?'Yes':'No'):control.selectedOptions[0]?.textContent.trim()||'';
      var labelled=node.querySelector('[data-availability-type]');
      return labelled?labelled.firstChild.textContent.trim():node.textContent.trim().replace(/\s+/g,' ');
    }
    function list(selector,mapper) {return Array.from(content.querySelectorAll(selector),mapper);}
    function tableRows(table) {
      return Array.from(table.rows).filter(function(row){return !row.querySelector('td.empty,td > .empty,th[scope="rowgroup"]');})
        .map(function(row){return Array.from(row.cells).filter(function(cell){return !cell.hidden;}).map(value);});
    }
    if(id==='alerts')return [['Alert','Source','Severity','Time','Incident','Description','Read','Acknowledged','Lifecycle'],...alertRows().map(row=>{
      var state=Notifications.alertState(row);
      return [row.id,alertCategories[row.kind],alertSeverity(row),row.time_ms?U.hhmmss(row.time_ms):'',row.incidentId,Notifications.details(row),state.read?'Yes':'No',state.acknowledged?'Yes':'No',(state.audit||[]).map(item=>[U.hhmmss(item.time),item.actor,item.action,item.note].filter(Boolean).join(' · ')).join(' / ')];
    })];
    var tables=Array.from(content.querySelectorAll('table'));
    if(id==='hourly'){
      var metrics=[['answered','Answered'],['lost','Lost'],['psp','PSP']].filter(function(metric){return enabled('hourly',metric[0]);});
      return [['Hour',...metrics.map(function(metric){return metric[1];})]].concat(HOURS.map(function(hour){
        var answered=hour.a==null?null:hour.a+(hour.current?liveAnswered:0);
        var values={answered:answered,lost:hour.l,psp:answered?pspText(pspRate(answered,hour.late,hour.l,0)):''};
        return [hour.h,...metrics.map(function(metric){return values[metric[0]];})];
      }));
    }
    if(id==='operators'){
      var columns=[['extension','Extension',function(person){return person.ext;}],
        ['site','Site',function(person){return person.site;}],['languages','Languages',function(person){return person.langs.join(', ');}],
        ['timer','Time in status',function(person,status){return hm(operatorElapsed(person,status,Date.now()));}]].filter(function(col){return enabled('operators',col[0]);});
      return [['Operator','Status',...columns.map(function(col){return col[1];})]].concat(operatorGroups().flatMap(function(group){
        return group.people.map(function(person){return [person.name,group.name,...columns.map(function(col){return col[2](person,group.name);})];});
      }));
    }
    if(id==='resourceOverview'||id==='performance'||id==='command'){
      var selected=content.querySelector('[data-metric-site]');
      var header=selected?['Site','Metric','Value']:['Metric','Value'];
      return [header].concat(list('.kpi:not([hidden]),.resource-metric:not([hidden])',function(metric){
        var label=value(metric.querySelector('.kl,small')),total=value(metric.querySelector('.kv,strong'));
        return selected?[selected.value,label,total]:[label,total];
      }));
    }
    if(id==='recentIncidentCalls'){
      return [['Incident','Description','Call','Time','Call summary']].concat(list('[data-dash-call]',function(button){
        var call=Store.get('calls',button.dataset.dashCall);
        var incident=call&&Store.get('incidents',call.incident_id);
        return [incident?Store.incidentLabel(incident):'',incident?.title,button.dataset.dashCall,
          value(button.querySelector('time')),value(button.querySelector('strong'))];
      }));
    }
    if(id==='divisionCoverage')return tables.length?tableRows(tables[0]):[];
    if(id==='alerts'){
      return [['Time','Alert','Category','Details','Status']].concat(Notifications.entries().map(function(row){
        return [U.hhmmss(row.time_ms),alertTitle(row),alertTypes[row.kind],Notifications.details(row),
          alertStatus(row,Notifications.triage(row))];
      }));
    }
    if(id==='operationalIncidents'){
      return [['Incident','Urgency','Description','Details']].concat(list('.dash-incident',function(row){
        return ['b','.pill',':scope > span:nth-child(2)','small'].map(function(selector){return value(row.querySelector(selector));});
      }));
    }
    if(id==='responseProgress'){
      return [['Incident','Type','Stage']].concat(list('[data-dash-incident]',function(row){
        return ['strong','small','.response-stage-label'].map(function(selector){return value(row.querySelector(selector));});
      }));
    }
    if(id==='suddenRush'){
      var rush=[['Type','Plan','Status','Incident','Activated','Elapsed','Progress','Commander','Division','Required','Dispatched','Acknowledged','Arrived','Still to dispatch']];
      rush.push(...activeRushPlans().map(({incident,data})=>{
        const {counts}=data;
        return ['Activation',data.plan.type,data.plan.status,Store.incidentLabel(incident),
          Number.isFinite(data.activation)?U.hhmmss(data.activation):'',elapsed(data.activation,Date.now()),rushNextAction(counts),
          data.commander,'',counts.required,counts.dispatched,counts.acknowledged,counts.arrived,Math.max(0,counts.required-counts.dispatched)];
      }));
      var targets=content.querySelector('.rush-matrix');
      if(targets){
        rush.push(...tableRows(targets).slice(1).map(function(row){
          var header=Array.from(targets.rows[0].cells).filter(function(cell){return !cell.hidden;}).map(value);
          var metrics=['Required','Dispatched','Acknowledged','Arrived','Shortfall'].map(function(label){return row[header.indexOf(label)];});
          return ['Division targets','','','','','','','',row[0],...metrics];
        }));
      }
      return rush;
    }
    if(id==='resourceAvailability'&&view('availabilityGrouping','division')==='type')return exportResourceTypeRows();
    if(id==='resourceAvailability'&&tables.length){
      var status=content.querySelector('[data-availability-status-filter]').selectedOptions[0].textContent;
      return tableRows(tables[0]).map(function(row,index){return [index===0?'Resource status':status,...row];});
    }
    if(tables.length)return tables.flatMap(function(table){return tableRows(table);});
    if(id==='resources'){
      var details=[['Incident','Description','Division','Resource','Assignment','Dispatch','Acknowledged','At scene','Deployment status','Engagement','Urgency']];
      list('[data-resource-row]',function(row){
        var reference=Store.get('incidents',row.dataset.resourceRow);
        var incident=reference?Store.incidentLabel(reference):row.dataset.resourceRow;
        var title=value(row.querySelector('.res-incident-description b'));
        row.querySelectorAll('.res-unit').forEach(function(unit){
          var times=Array.from(unit.querySelectorAll('.response-timing strong'),value);
          details.push([incident,title,value(unit.children[0]),value(unit.children[1].querySelector('b')),
            value(unit.children[1].querySelector('small')),times[0],times[1],times[2],
            value(unit.querySelector('.res-deployment-status .pill')),value(unit.querySelector('.res-engagement strong')),
            value(row.querySelector('.res-incident-urgency .pill'))]);
        });
      });
      return details;
    }
    return [[WIDGETS.get(id)[1]],[value(content.querySelector('.empty'))||'No records']];
  }

  function widgetSettings(widget, section, resetDisplay){
    var id=widget.dataset.widget, instance=widget.dataset.widgetInstance;
    var name=widgetName(instance);
    var draft=resetDisplay?{}:withWidget(instance,function(){return pref(id);});
    function checkbox(key,label){
      return '<label><input type="checkbox" data-pref="'+esc(key)+'" '+(draft[key]!==false?'checked':'')+'><span>'+esc(label)+'</span></label>';
    }
    var toggle=function(key,label){return '<label class="widget-option"><span>'+esc(label)+'</span><input type="checkbox" role="switch" data-pref="'+esc(key)+'" '+(draft[key]!==false?'checked':'')+'></label>';};
    var extra=id==='operators'?'<h4>Operator details</h4>'+[['languages','Language chips'],['extension','Extension number'],['timer','Status timer'],['site','Site']].map(function(x){return toggle(x[0],x[1]);}).join('')+'<h4>Visible statuses</h4>'+OPS.map(function(g){return toggle(g.name,g.name);}).join(''):id==='hourly'?'<h4>Chart display</h4>'+[['answered','Answered calls'],['lost','Lost calls'],['psp','PSP percentage'],['totals','Shift totals'],['shiftRoster','Shift roster']].map(function(x){return toggle(x[0],x[1]);}).join(''):'';
    function choice(key,label,options,fallback){return '<label class="widget-config-choice"><span>'+label+'</span><select data-config-value="'+key+'">'+options.map(function(pair){return '<option value="'+pair[0]+'" '+(String(draft[key]||fallback)===String(pair[0])?'selected':'')+'>'+pair[1]+'</option>';}).join('')+'</select></label>';}
    if(id==='operationalIncidents')extra='<h4>Incident filters</h4>'+choice('severity','Severity',[['all','All severities'],['Critical','Critical'],['High','High'],['Low','Low']],'all')+choice('limit','Incidents shown',[[3,'3'],[5,'5'],[10,'10'],[20,'20']],5)+'<h4>Details</h4>'+toggle('location','Location')+toggle('units','Deployed-unit count');
    if(id==='unitBoard')extra=choice('firstColumn','First column',resourceDetailColumns.map(function(label){return [label,label];}),'Call sign')+'<h4>Resource filters</h4>'+choice('division','Division',[['all','All divisions']].concat(Array.from(new Set(Store.all('units').map(function(u){return u.division;}).filter(Boolean))).sort().map(function(v){return [v,v];})),'all')+choice('deployment','Deployment',[['all','All resources'],['deployed','Deployed'],['unassigned','Unassigned']],'all');
    if(id==='recentIncidentCalls')extra=choice('limit','Calls shown',[[4,'4'],[6,'6'],[10,'10']],6);
    if(id==='responseProgress')extra=choice('limit','Incidents shown',[[3,'3'],[5,'5'],[10,'10']],5);
    if(id==='divisionCoverage')extra=choice('order','Sort divisions',[['availability','Fewest available first'],['division','Division code']],'availability');
    if(id==='resourceAvailability'){
      var units=Store.all('units'),divisions=availabilityDivisions(units);
      extra='<fieldset class="availability-settings-group"><legend>Divisions</legend><div>'+
        Array.from(divisions,function(pair){return checkbox('division:'+pair[0],pair[1].label);}).join('')+'</div></fieldset>'+
        '<fieldset class="availability-settings-group availability-types"><legend>Resource types</legend><div>'+
        availabilityTypes(divisions,units).map(function(type){return checkbox('type:'+type,type);}).join('')+'</div></fieldset>';
    }
    if(id==='suddenRush')extra=choice('divisions','Divisions shown',[['all','All divisions'],['targeted','Divisions with targets or deployments']],'all');
    if(id==='resources'){
      var currentMode=resetDisplay?'deployments':withWidget(instance,resourceViewMode);
      extra=choice('resourceMode','View',[['deployments','Resource deployments'],['actions','Operational actions']],currentMode)+
        '<h4>Deployment details</h4>'+toggle('responseTimes','Dispatch, acknowledgement and arrival times')+
        toggle('deploymentStatus','Deployment status')+toggle('engagement','Engagement duration');
    }else if(id==='unitBoard'){
      extra+='<fieldset class="availability-settings-group"><legend>Visible columns</legend><div>'+
        resourceDetailColumns.map(function(label){return checkbox('field:'+label,label);}).join('')+
        '</div></fieldset>';
    }else if(CONTENT_FIELDS[id]){
      extra+='<h4>'+(['lost','silent','resources','suddenRush'].includes(id)?'Visible columns':'Visible metrics')+
        '</h4>'+CONTENT_FIELDS[id].map(function(label){return toggle('field:'+label,label);}).join('');
    }
    var title, body, primary='Save';
    if(section==='rename'){
      title='Rename widget';
      body='<label class="widget-name-field"><span>Widget name</span><input type="text" maxlength="80" data-widget-name value="'+esc(name)+'" required></label>';
    }else if(section==='operators'){
      title='Manage operators';
      body=operatorRosterOptions(draft);
    }else{
      title='Display settings';
      body=extra;
      if(resetDisplay)primary='Save defaults';
    }
    var panel=document.createElement('form');
    panel.className='dashboard-popup widget-settings-panel widget-settings-'+section+
      ((id==='resourceAvailability'||id==='unitBoard')&&section==='display'?' availability-settings-panel':'');
    panel.id='widget-settings-'+instance;
    panel.dataset.widgetSection=section;
    panel.setAttribute('aria-label',title+' for '+name);
    panel.innerHTML='<div class="dashboard-popup-heading widget-editor-heading">'+
      '<button type="button" class="iconbtn" aria-label="Back to widget options" data-widget-options-back>'+ic('chevL',16)+'</button>'+
      '<h3>'+esc(title)+'</h3><button type="button" class="iconbtn" aria-label="Close" data-dashboard-popup-close>'+ic('x',15)+'</button></div>'+
      '<div class="widget-config-form dashboard-popup-body">'+body+'</div>'+
      '<div class="widget-settings-actions">'+
      (section==='display'&&!resetDisplay?'<button type="button" class="btn" data-setting-reset>Reset to defaults</button>':'')+
      '<button type="submit" class="btn primary">'+primary+'</button></div>';
    return panel;
  }

  function openWidgetOptions(trigger) {
    var widget=trigger.closest('.dash-widget'),instance=widget.dataset.widgetInstance,name=widgetName(instance);
    var panel=document.createElement('section');
    panel.className='dashboard-popup widget-options-menu';
    panel.id='widget-settings-'+instance;
    panel.setAttribute('aria-label',name+' options');
    panel.innerHTML='<h3>'+esc(name)+'</h3>'+
      '<button type="button" data-widget-section="rename" data-popup-focus>'+ic('pencil',16)+'Rename</button>'+
      (widget.dataset.widget==='alerts'?'':'<button type="button" data-widget-section="display">'+ic('eye',16)+'Display settings</button>')+
      (widget.dataset.widget==='operators'?'<button type="button" data-widget-section="operators">'+ic('users',16)+'Manage operators</button>':'')+
      '<div class="widget-menu-divider"></div>'+
      '<button type="button" data-widget-duplicate>'+ic('layers',16)+'Duplicate</button>'+
      '<button type="button" data-widget-export="csv">'+ic('download',16)+'Export CSV</button>'+
      '<button type="button" data-widget-export="xlsx">'+ic('download',16)+'Export Excel (.xlsx)</button>'+
      '<div class="widget-menu-divider"></div>'+
      '<button type="button" class="widget-menu-remove" data-widget-hide="'+instance+'">'+ic('x',16)+'Remove widget</button>';
    showDashboardPopup(trigger,panel);
  }

  function openWidgetSettings(trigger,section,resetDisplay) {
    var panel=widgetSettings(trigger.closest('.dash-widget'),section,resetDisplay);
    showDashboardPopup(trigger,panel);
    var input=panel.querySelector('[data-widget-name], [data-operator-search]');
    if(input){
      input.focus({preventScroll:true});
      if(section==='rename')input.select();
    }
  }

  function applyWidgetSettings(panel) {
    var widget=panel.closest('.dash-widget'),id=widget.dataset.widget,instance=widget.dataset.widgetInstance;
    var section=panel.dataset.widgetSection;
    if(section==='rename'){
      var input=panel.querySelector('[data-widget-name]'),name=input.value.trim();
      if(!name){
        input.setCustomValidity('Enter a widget name.');
        input.reportValidity();
        return;
      }
      (layouts[instance]||(layouts[instance]={})).name=name;
      saveLayout();
    }else{
      var current=withWidget(instance,function(){return pref(id);});
      var draft={...current};
      delete draft.colours;
      panel.querySelectorAll('[data-pref]').forEach(function(input){draft[input.dataset.pref]=input.checked;});
      panel.querySelectorAll('[data-config-value]').forEach(function(input){draft[input.dataset.configValue]=input.value;});
      if(section==='operators')draft.hiddenOperators=Array.from(panel.querySelectorAll('[data-operator]:not(:checked)'),function(input){return input.dataset.operator;});
      if(id==='unitBoard'&&draft.firstColumn!==(current.firstColumn||'Call sign')){
        draft['field:'+draft.firstColumn]=true;
      }
      if(layouts[instance]?.type||id==='resourceAvailability'||id==='resources'||id==='unitBoard'){
        (layouts[instance]||(layouts[instance]={})).display=draft;
        saveLayout();
      }else{
        preferences[id]=draft;
        U.lsSet('dashboardDisplay.v177',preferences);
      }
    }
    if(section==='rename'){
      render();
      widget=widgetElement(instance);
    }else{
      closeDashboardPopup(false);
      var body=widget.querySelector('.widget-content');
      var scroll=body.scrollTop,left=body.querySelector('.dashboard-table-scroll')?.scrollLeft||0;
      body.innerHTML=withWidget(instance,function(){return widgetContent(instance,widgetBodies[id]());});
      body.scrollTop=scroll;
      var table=body.querySelector('.dashboard-table-scroll');
      if(table)table.scrollLeft=left;
    }
    widget.querySelector('[data-widget-settings]').focus({preventScroll:true});
  }

  function duplicateWidget(widget){
    var id=widget.dataset.widgetInstance,type=widgetType(id),copy=U.uid('widget');
    var source=widgetName(id),names=new Set(order.map(widgetName)),number=1,name;
    do{
      var suffix=number===1?' copy':' copy '+number;
      name=source.slice(0,80-suffix.length)+suffix;
      number++;
    }while(names.has(name));
    layouts[copy]={
      ...config(id),...structuredClone(layouts[id]||{}),type:type,name:name,visible:true,
      display:structuredClone(withWidget(id,function(){return pref(type);}))
    };
    delete layouts[copy].display.colours;
    order.splice(order.indexOf(id)+1,0,copy);
    saveLayout();
    render();
    var trigger=widgetElement(copy).querySelector('[data-widget-settings]');
    trigger.focus();
    openWidgetSettings(trigger,'rename');
  }

  function filterOperatorRoster(panel) {
    var site=panel.querySelector('[data-operator-site][aria-pressed="true"]').dataset.operatorSite;
    var query=panel.querySelector('[data-operator-search]').value.trim().toLowerCase();
    panel.querySelectorAll('[data-operator-group]').forEach(function(group){
      var count=0;
      group.querySelectorAll('[data-operator-row]').forEach(function(row){
        row.hidden=(site!=='All Sites'&&row.dataset.operatorLocation!==site)||!row.dataset.operatorRow.includes(query);
        if(!row.hidden)count++;
      });
      group.querySelector('[data-operator-count]').textContent=count;
      group.querySelector('[data-operator-empty]').hidden=!!count;
    });
  }

  function initWidgetSettings(root) {
    document.addEventListener('pointerdown',function(event){
      if(dashboardPopup&&!dashboardPopup.panel.contains(event.target)&&!dashboardPopup.anchor.contains(event.target)){
        closeDashboardPopup(false);
      }
    });
    document.addEventListener('keydown',function(event){
      if(event.key==='Escape'&&dashboardPopup){
        event.preventDefault();
        closeDashboardPopup(true);
      }
    });
    document.addEventListener('scroll',positionDashboardPopup,true);
    window.addEventListener('resize',positionDashboardPopup);
    U.on('layout',positionDashboardPopup);
    root.addEventListener('click',function(event){
      var trigger=event.target.closest('[data-widget-settings]');
      if(trigger){
        if(dashboardPopup?.anchor===trigger)closeDashboardPopup(true);
        else openWidgetOptions(trigger);
        return;
      }
      var sectionButton=event.target.closest('button[data-widget-section]');
      if(sectionButton){openWidgetSettings(dashboardPopup.anchor,sectionButton.dataset.widgetSection);return;}
      if(event.target.closest('[data-widget-options-back]')){openWidgetOptions(dashboardPopup.anchor);return;}
      var siteButton=event.target.closest('[data-operator-site]');
      if(siteButton){
        var panel=siteButton.closest('.widget-settings-panel');
        panel.querySelectorAll('[data-operator-site]').forEach(function(button){
          button.classList.toggle('on',button===siteButton);
          button.setAttribute('aria-pressed',String(button===siteButton));
        });
        filterOperatorRoster(panel);
        return;
      }
      var copyButton=event.target.closest('[data-widget-duplicate]');
      if(copyButton){duplicateWidget(copyButton.closest('.dash-widget'));return;}
      var exportButton=event.target.closest('[data-widget-export]');
      if(exportButton){exportWidget(exportButton.closest('.dash-widget'),exportButton.dataset.widgetExport);closeDashboardPopup(true);return;}
      if(event.target.closest('[data-dashboard-popup-close], [data-setting-cancel]')){
        closeDashboardPopup(true);
        return;
      }
      if(event.target.closest('[data-setting-reset]')){
        openWidgetSettings(dashboardPopup.anchor,'display',true);
      }
    });
    root.addEventListener('contextmenu',function(event){
      var header=event.target.closest('.card-h');
      if(!header)return;
      var widget=header.closest('.dash-widget');
      if(!widget)return;
      event.preventDefault();
      openWidgetOptions(widget.querySelector('[data-widget-settings]'));
    });
    root.addEventListener('input',function(event){
      var input=event.target,panel=input.closest('.widget-settings-panel');
      if(!panel)return;
      if(input.hasAttribute('data-widget-name'))input.setCustomValidity('');
      if(input.hasAttribute('data-operator-search'))filterOperatorRoster(panel);
    });
    root.addEventListener('change',function(event){
      if(!event.target.matches('[data-operator]'))return;
      var input=event.target,panel=input.closest('.widget-settings-panel');
      var destination=panel.querySelector('[data-operator-group="'+input.checked+'"] [data-operator-members]');
      var row=input.closest('[data-operator-row]');
      var next=Array.from(destination.children).find(function(other){return other.dataset.operatorRow.localeCompare(row.dataset.operatorRow)>0;});
      destination.insertBefore(row,next||null);
      filterOperatorRoster(panel);
      input.focus({preventScroll:true});
    });
    root.addEventListener('submit',function(event){
      if(!event.target.matches('.widget-settings-panel'))return;
      event.preventDefault();
      applyWidgetSettings(event.target);
    });
  }
  // ---------- live ----------
  function tickLive() {
    bumpBar();
    if(Math.random()<0.5){
      siteLiveAnswered[Math.random()<.57?0:1]++;
      liveAnswered++;
    }
    if (Math.random() < 0.4) {
      SILENT.unshift({ no: (Math.random() < 0.5 ? '9' : '8') + (100 + Math.random() * 899 | 0) + ' ' + (1000 + Math.random() * 8999 | 0), t: new Date().toISOString(), n: 1 });
      if (SILENT.length > 16) SILENT.pop();
    }
    if (Math.random() < 0.3) {
      LOST.unshift({ t: new Date().toISOString(), dur: 10 + (Math.random() * 120 | 0), no: '9889 2013' });
      if (LOST.length > 16) LOST.pop();
    }
    if (App.screen() === 'dash') {
      document.querySelectorAll('#dash [data-engagement-start]').forEach(function(timer){
        timer.textContent=elapsed(Number(timer.dataset.engagementStart),Date.now());
      });
    }
    if (App.screen() === 'dash' && !U.$('#dash details[open]') && !widgetLibrary && !dashboardPopup) {
      var active = document.activeElement;
      var tooltipId = active.classList.contains('operator-avatar-card') && active.getAttribute('aria-describedby');
      if(active.closest('.priority-urgencies,.availability-matrix,.resource-type-list,.sudden-rush,[data-widget-settings],[data-widget-drag],[data-dashboard-resize],[data-lost-resolved-toggle],.alerts-card,[data-resource-search],select'))return;
      render();
      var next=tooltipId?document.getElementById(tooltipId)?.parentElement:null;
      if (next) next.focus({preventScroll:true});
    }
  }

  function init() {
    renderPutvAlert();
    window.addEventListener('resize',function(){clearTimeout(hourlyResizeTimer);hourlyResizeTimer=setTimeout(function(){if(App.screen()==='dash'&&!dashboardPopup)render();},140);});
    var userMenu=document.getElementById('dashboardUserMenu');
    if(userMenu){
      document.addEventListener('pointerdown',function(e){if(!userMenu.contains(e.target))userMenu.open=false;});
      userMenu.addEventListener('keydown',function(e){if(e.key==='Escape'){userMenu.open=false;userMenu.querySelector('summary').focus();}});
    }
    U.$('#dash').addEventListener('click', function (e) {
      var t;
      if(e.target.closest('[data-simulate-putv]')){simulatePutvCall();return;}
      var details=e.target.closest('[data-alert-details]');
      if(details){
        var row=Notifications.entries().find(row=>row.id===details.dataset.alertDetails);
        if(row){
          if(!Notifications.alertState(row).read)Notifications.alertAction(row,'read',role);
          var anchor=[...document.querySelectorAll('[data-alert-details]')].find(item=>item.dataset.alertDetails===row.id);
          if(anchor)openAlertDetails(anchor,row);
        }
        return;
      }
      var acknowledge=e.target.closest('[data-alert-ack]');
      if(acknowledge){acknowledgePutv(acknowledge.dataset.alertAck);return;}
      var review=e.target.closest('[data-alert-review]');
      if(review){
        var notice=Notifications.entries().find(function(row){return row.id===review.dataset.alertReview;});
        if(notice?.kind==='call'&&notice.incidentId){
          Notifications.markRead(Notifications.entries().filter(function(row){
            return row.kind==='call'&&row.incidentId===notice.incidentId&&Notifications.triage(row)===Notifications.triage(notice);
          }));
        }else if(notice)Notifications.review(notice);
        return;
      }
      var alertCall=e.target.closest('[data-alert-call]');
      if(alertCall){
        var entry=Notifications.entries().find(function(row){return row.id===alertCall.dataset.alertCall;});
        if(entry?.incidentId&&Store.get('incidents',entry.incidentId)){
          App.openCase(entry.incidentId);
          if(entry.kind==='shortfall')Situation.focusSuddenRush();
          if(entry.kind==='call')requestAnimationFrame(function(){
            var calls=U.$('#mod-calls');
            if(calls?.classList.contains('folded'))calls.querySelector('.sec-head')?.click();
            calls?.scrollIntoView({block:'nearest'});
          });
        }
        return;
      }
      var filters={'data-range':'range','data-lost-range':'lostRange','data-site':'site','data-lang':'language'};
      var attribute=Object.keys(filters).find(function(name){
        t=e.target.closest('['+name+']');
        return Boolean(t);
      });
      if(attribute){
        var value=t.getAttribute(attribute);
        setWidgetView(t,filters[attribute],value,'['+attribute+'="'+CSS.escape(value)+'"]');
      }
    });
    var root=U.$('#dash');initWidgetMoving(root);initWidgetSettings(root);
    root.addEventListener('toggle',function(e){
      var row=e.target;
      if(!row.matches('[data-availability-type-row]'))return;
      var instance=row.closest('[data-widget-instance]').dataset.widgetInstance;
      var key='availabilityTypeOpen:'+row.dataset.availabilityTypeRow;
      if(withWidget(instance,function(){return view(key,false);})!==row.open)setWidgetView(row,key,row.open);
    },true);
    root.addEventListener('click',function(e){var t;
    if(e.target.closest('[data-widget-library]')){openWidgetLibrary();return;}
    if((t=e.target.closest('[data-lost-resolved-toggle]'))){
      var expanded=t.getAttribute('aria-expanded')==='false';
      t.setAttribute('aria-expanded',String(expanded));
      document.getElementById(t.getAttribute('aria-controls')).hidden=!expanded;
      setWidgetView(t,'resolvedExpanded',expanded);
      return;
    }
    if((t=e.target.closest('[data-hourly-roster]'))){openShiftRoster(t);return;}
    if((t=e.target.closest('[data-hourly-toggle]'))){
      var id=t.closest('.dash-widget').dataset.widgetInstance;
      var mode=withWidget(id,useHourlyTable)?'chart':'table';
      setWidgetView(t,'hourlyMode',mode,'[data-hourly-toggle]');
      return;
    }
    if((t=e.target.closest('[data-availability-division]'))){openAvailabilityRoster(t);return;}
    if((t=e.target.closest('[data-priority-urgency]'))){
      setWidgetView(t,'urgency',t.dataset.priorityUrgency,'[data-priority-urgency][aria-pressed="true"]');
      return;
    }
    if((t=e.target.closest('[data-rush-incident]'))){
      setWidgetView(t,'rushIncident',t.dataset.rushIncident,'[data-rush-incident][aria-pressed="true"]');
      return;
    }
    if((t=e.target.closest('[data-sudden-rush] > summary'))){
      setWidgetView(t,'rushExpanded',!t.closest('details').open);
    }
    if((t=e.target.closest('[data-response-stage]'))){
      setWidgetView(t,'responseFilter',t.dataset.responseStage,'[data-response-stage="'+t.dataset.responseStage+'"]');
      return;
    }
    if((t=e.target.closest('[data-dash-call]'))){
      var call=Store.get('calls',t.dataset.dashCall);
      if(call)showDashboardDetails(t,'Call details',Pins.callDetails(call));
      return;
    }if((t=e.target.closest('[data-dash-sr-incident]'))){App.openCase(t.dataset.dashSrIncident);Situation.focusSuddenRush(t.dataset.srSection);return;}if((t=e.target.closest('[data-dash-incident]'))){App.openCase(t.dataset.dashIncident);return;}if(e.target.closest('[data-dashboard-reset]')){
      var menu=root.querySelector('.dashboard-layout-menu');
      menu.open=false;
      var panel=showDashboardDetails(menu.querySelector('summary'),'Restore default layout?',
        '<p>Restore the standard widget positions, sizes and visibility for this profile?</p>'+
        '<div class="widget-settings-actions"><button type="button" class="btn" data-dashboard-popup-close>Cancel</button>'+
        '<button type="button" class="btn primary" data-restore-confirm>Restore defaults</button></div>');
      panel.querySelector('[data-restore-confirm]').onclick=function(){
        closeDashboardPopup(false);
        layouts={};
        order=DEFINITIONS.map(function(widget){return widget[0];});
        saveLayout();
        render();
        UI.toast('Default layout restored.');
      };
      return;
    }if((t=e.target.closest('[data-widget-hide]'))){
      var id=t.dataset.widgetHide;
      var visible=order.filter(function(instance){return config(instance).visible;});
      var index=visible.indexOf(id),next=visible[index+1]||visible[index-1];
      layouts[id]=Object.assign({},layouts[id],{visible:false});
      saveLayout();
      render();
      var focus=(next&&widgetElement(next)?.querySelector('[data-widget-settings]'))||
        root.querySelector('[data-widget-library]');
      focus?.focus({preventScroll:true});
      UI.toast('Widget removed. You can add it back from the Widget library.');
      return;
    }});
    root.addEventListener('change',function(e){
      var t=e.target;
      if(t.hasAttribute('data-metric-site')&&siteOptions.includes(t.value)){
        setWidgetView(t,'site',t.value,'[data-metric-site]');
      }
      if(t.hasAttribute('data-recent-call-incident')){
        setWidgetView(t,'recentCallIncident',t.value,'[data-recent-call-incident]');
      }
      if(t.matches('[data-callback-status], [data-callback-confirm]')){
        var key=t.dataset.callbackStatus||t.dataset.callbackConfirm;
        var row=LOST.find(row=>lostKey(row)===key);
        if(!row)return;
        var old=callbackRecord(row),status=t.dataset.callbackStatus?t.value:old.status;
        if(!callbackChoices.some(choice=>choice[0]===status))return;
        var confirmed=!!t.dataset.callbackConfirm&&canConfirmCallback(status)&&t.checked;
        var now=Date.now();
        LOST.filter(call=>lostCallerKey(call)===lostCallerKey(row)).forEach(call=>{
          var linkedKey=lostKey(call);
          callbackOverrides[linkedKey]={status,confirmed,resolvedAt:confirmed?now:null};
          callbackAudit.push({key:linkedKey,status,confirmed,profile:role,changedAt:now});
        });
        U.lsSet('lostCallCallbacks',callbackOverrides);
        U.lsSet('lostCallAudit',callbackAudit);
        var id=t.closest('.dash-widget').dataset.widgetInstance;
        root.querySelectorAll('[data-widget="lost"]').forEach(function(widget){
          var instance=widget.dataset.widgetInstance;
          widget.querySelector('.widget-content').innerHTML=withWidget(instance,function(){return widgetContent(instance,lostCard());});
        });
        var updated=widgetElement(id);
        var select=Array.from(updated.querySelectorAll('[data-callback-status]')).find(control=>control.dataset.callbackStatus===key&&!control.closest('[hidden]'));
        (select||updated.querySelector('[data-lost-resolved-toggle]'))?.focus({preventScroll:true});
        UI.toast(confirmed?'Resolution confirmed.':t.dataset.callbackConfirm?'Call reopened.':'Callback status saved.');
      }
      if(t.hasAttribute('data-alert-filter'))setWidgetView(t,t.dataset.alertFilter,t.value,'[data-alert-filter="'+t.dataset.alertFilter+'"]');
      if(t.hasAttribute('data-priority-division'))setWidgetView(t,'priorityDivision',t.value,'[data-priority-division]');
      if(t.hasAttribute('data-details-resource-type'))setWidgetView(t,'detailsResourceType',t.value,'[data-details-resource-type]');
      if(t.hasAttribute('data-availability-grouping'))setWidgetView(t,'availabilityGrouping',t.value,'[data-availability-grouping]');
      if(t.hasAttribute('data-availability-status-filter'))setWidgetView(t,'availabilityStatus',t.value,'[data-availability-status-filter]');
      if(t.hasAttribute('data-resource-urgency'))setWidgetView(t,'resourceUrgency',t.value,'[data-resource-urgency]');
      if(t.hasAttribute('data-resource-search'))saveLayout();
    });
    root.addEventListener('input',function(event){
      var input=event.target;
      if(input.matches('[data-alert-search]')){
        var start=input.selectionStart,end=input.selectionEnd,id=input.closest('[data-widget-instance]').dataset.widgetInstance;
        setWidgetView(input,'alertQuery',input.value,'[data-alert-search]');
        widgetElement(id)?.querySelector('[data-alert-search]')?.setSelectionRange(start,end);
        return;
      }
      if(!input.matches('[data-resource-search]'))return;
      var widget=input.closest('.dash-widget'),id=widget.dataset.widgetInstance;
      var saved=layouts[id]||(layouts[id]={});
      saved.view={...saved.view,resourceQuery:input.value};
      widget.querySelector('[data-resource-results]').innerHTML=withWidget(id,function(){
        return widgetContent(id,resourceResults(view('resourceStatus','all'),view('resourceUrgency','all'),
          resourceViewMode(),input.value));
      });
    });
    function resizeChanges(widget,start,dx,dy){
      var changes={};
      if(dx){
        var gridWidth=widget.parentElement.clientWidth;
        var minWidth=Math.min(gridWidth,parseFloat(getComputedStyle(widget).getPropertyValue('--widget-min-width')));
        var width=Math.round(Math.max(minWidth,Math.min(gridWidth,start.width+dx)));
        if(width!==start.width)changes.widthPct=100*width/gridWidth;
      }
      if(dy){
        var height=Math.round(Math.max(180,Math.min(1600,start.height+dy)));
        if(height!==start.height)changes.height=height;
      }
      return changes;
    }

    function previewSize(widget,changes,original){
      var basis=changes.widthPct===undefined?original.basis:changes.widthPct+'%';
      widget.toggleAttribute('data-custom-width',changes.widthPct!==undefined||original.customWidth);
      widget.style.flexBasis=basis;
      widget.style.setProperty('--custom-widget-width',basis);
      widget.toggleAttribute('data-custom-height',changes.height!==undefined||original.customHeight);
      widget.style.setProperty('--widget-height',changes.height===undefined?original.cssHeight:changes.height+'px');
    }

    function commitSize(widget,grip,changes){
      if(!Object.keys(changes).length)return;
      var id=widget.dataset.widgetInstance,content=widget.querySelector('.widget-content');
      var scrollTop=content.scrollTop;
      if(changes.widthPct!==undefined)changes.manualWidth=true;
      if(changes.height!==undefined)changes.manualHeight=true;
      layouts[id]=Object.assign({},layouts[id],changes);
      saveLayout();
      render();
      var updated=widgetElement(id);
      updated.querySelector('.widget-content').scrollTop=scrollTop;
      updated.querySelector('[data-dashboard-resize="'+grip.dataset.dashboardResize+'"]').focus({preventScroll:true});
    }

    root.addEventListener('keydown',function(event){
      var grip=event.target.closest('[data-dashboard-resize]');
      if(!grip||resizing)return;
      var step=event.shiftKey?40:12;
      var dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;
      var dy=grip.dataset.dashboardResize==='both'?(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0):0;
      if(!dx&&!dy)return;
      event.preventDefault();
      var widget=grip.closest('.dash-widget');
      commitSize(widget,grip,resizeChanges(widget,{width:widget.offsetWidth,height:widget.offsetHeight},dx,dy));
    });

    root.addEventListener('pointerdown',function(event){
      var grip=event.target.closest('[data-dashboard-resize]');
      if(!grip||event.button!==0||resizing)return;
      event.preventDefault();
      grip.focus({preventScroll:true});
      var widget=grip.closest('.dash-widget');
      var start={
        width:widget.offsetWidth,height:widget.offsetHeight,
        basis:widget.style.flexBasis,cssHeight:widget.style.getPropertyValue('--widget-height'),
        customWidth:widget.hasAttribute('data-custom-width'),customHeight:widget.hasAttribute('data-custom-height')
      };
      var zoom=widget.getBoundingClientRect().width/start.width||1,changes={};
      resizing=true;
      widget.classList.add('is-resizing');
      grip.setPointerCapture(event.pointerId);

      function move(moveEvent){
        var dx=(moveEvent.clientX-event.clientX)/zoom;
        var dy=grip.dataset.dashboardResize==='both'?(moveEvent.clientY-event.clientY)/zoom:0;
        changes=resizeChanges(widget,start,Math.abs(dx)>=2?dx:0,Math.abs(dy)>=2?dy:0);
        previewSize(widget,changes,start);
      }

      function finish(endEvent){
        grip.removeEventListener('pointermove',move);
        grip.removeEventListener('pointerup',finish);
        grip.removeEventListener('lostpointercapture',finish);
        resizing=false;
        widget.classList.remove('is-resizing');
        if(endEvent.type==='pointerup')commitSize(widget,grip,changes);
        else previewSize(widget,{},start);
      }

      grip.addEventListener('pointermove',move);
      grip.addEventListener('pointerup',finish);
      grip.addEventListener('lostpointercapture',finish);
    });
    U.on('data',function(){if(window.App&&App.screen()==='dash'&&!dashboardPopup)render();});
    var resourceTypeUpdate;
    ['units','deployments','incidents'].forEach(function(table){
      U.on('store:'+table,function(){
        if(App.screen()!=='dash'||resourceTypeUpdate||!root.querySelector('[data-resource-type-view]'))return;
        resourceTypeUpdate=requestAnimationFrame(function(){
          resourceTypeUpdate=null;
          if(App.screen()!=='dash')return;
          root.querySelectorAll('[data-resource-type-view]').forEach(function(body){
            var focused=body.contains(document.activeElement)?document.activeElement:null;
            var row=focused?.closest('[data-availability-type-row]');
            var instance=body.closest('[data-widget-instance]').dataset.widgetInstance;
            var type=row?.dataset.availabilityTypeRow;
            var incident=focused?.dataset.dashIncident;
            body.innerHTML=withWidget(instance,resourceTypeView);
            if(type){
              var updated=body.querySelector('[data-availability-type-row="'+CSS.escape(type)+'"]');
              var selector=incident?'[data-dash-incident="'+CSS.escape(incident)+'"]':'summary';
              (updated?.querySelector(selector)||updated?.querySelector('summary'))?.focus({preventScroll:true});
            }
          });
        });
      });
    });
    var rushUpdate;
    ['incidents','deployments'].forEach(function(table){
      U.on('store:'+table,function(){
        if(App.screen()!=='dash'||rushUpdate)return;
        rushUpdate=requestAnimationFrame(function(){
          rushUpdate=null;
          if(App.screen()!=='dash')return;
          root.querySelectorAll('[data-widget="resources"]').forEach(function(widget){
            var body=widget.querySelector('.widget-content'),instance=widget.dataset.widgetInstance;
            var focus=document.activeElement,summary=focus.closest?.('[data-resource-row]')?.dataset.resourceRow;
            var scroll=body.scrollTop;
            if(body.contains(focus)&&focus.matches('select,[data-resource-search]'))return;
            body.innerHTML=withWidget(instance,function(){return widgetContent(instance,resourceCard());});
            body.scrollTop=scroll;
            if(summary)body.querySelector('[data-resource-row="'+CSS.escape(summary)+'"] > summary')?.focus({preventScroll:true});
          });
          root.querySelectorAll('[data-widget="suddenRush"]').forEach(function(widget){
            var body=widget.querySelector('.widget-content'),instance=widget.dataset.widgetInstance;
            var focused=body.contains(document.activeElement)?document.activeElement:null;
            var id=focused?.dataset.dashSrIncident,section=focused?.dataset.srSection;
            var hadSummary=focused?.matches('summary'),activated=focused?.dataset.rushIncident,scroll=body.scrollTop;
            body.innerHTML=withWidget(instance,function(){return widgetContent(instance,suddenRush());});
            body.scrollTop=scroll;
            if(activated)body.querySelector('[data-rush-incident="'+CSS.escape(activated)+'"]')?.focus({preventScroll:true});
            if(id)U.$$('[data-dash-sr-incident]',body).find(function(b){return b.dataset.dashSrIncident===id&&b.dataset.srSection===section;})?.focus({preventScroll:true});
            if(hadSummary)body.querySelector('summary')?.focus({preventScroll:true});
          });
        });
      });
    });
    U.on('notifications',repaintAlerts);
    U.on('live', tickLive);
    setInterval(function(){if(App.screen()==='dash'){ResponseTiming.refresh(root);refreshOperatorTimers(root,Date.now());}},1000);
  }

  function hasWidget(id){
    return DEFINITIONS.some(function(widget){return widget[0]===id;})||Boolean(WIDGETS.has(id)&&layouts[id]?.visible);
  }
  function openWidget(id){
    if(!hasWidget(id))return;
    layouts[id]=Object.assign({},layouts[id],{visible:true});
    saveLayout();
    render();
  }
  window.Dash = { openWidget:openWidget,hasWidget:hasWidget,init: init, render: render, config:config, profile:function(){return role;},changeProfile:changeProfile, lostKey:lostKey, isResolved:isResolved };
})();
