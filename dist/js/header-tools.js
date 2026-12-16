(function(){
'use strict';
var root=document.getElementById('globalSearch'),input=document.getElementById('globalSearchInput'),results=document.getElementById('globalSearchResults'),bell=document.getElementById('headerNotifications'),category='All',matches=[],esc=U.esc;
function allRows(){var rows=[];[['operators','Operator status'],['hourly','Hourly call load'],['command','Call overview'],['performance','PSP performance'],['lost','Lost calls'],['silent','Silent calls'],['resourceOverview','Resource overview'],['operationalIncidents','Priority incidents'],['unitBoard','Resource Details'],['resources','Incident resource log'],['alerts','Alerts'],['recentIncidentCalls','Recent incident calls'],['responseProgress','Response progress'],['divisionCoverage','Division coverage'],['resourceAvailability','Resource Status'],['suddenRush','Sudden Rush']].forEach(function(w){if(!Dash.hasWidget(w[0]))return;rows.push({type:'Widgets',name:w[1],detail:'Dashboard widget',id:w[0],resourceWidget:['resourceOverview','unitBoard','resources','divisionCoverage','resourceAvailability','suddenRush'].indexOf(w[0])>=0});});Store.all('incidents').forEach(function(i){
 var plan=SuddenRush.model(i), activeRush=Boolean(plan&&!plan.closed);
 var title=i.title||i.type||'';
 rows.push({type:'Incidents',name:Store.incidentLabel(i),detail:Store.isIncidentDraft(i)?'Blank incident':title+(activeRush?' · Sudden Rush':''),
   id:i.id,draft:Store.isIncidentDraft(i),activeRush:activeRush,
   search:[Store.incidentLabel(i),i.id,title,i.type,i.place,i.description,activeRush?'Sudden Rush':''].join(' ')});
});Store.all('units').forEach(function(u){rows.push({type:'Resources',name:u.callsign||u.name||u.id,detail:[u.kind,u.division,u.incident_id].filter(Boolean).join(' · '),id:u.id,lat:u.lat,lng:u.lng,incident:u.incident_id});});Store.all('traffic_cameras').forEach(function(c){rows.push({type:'Cameras',name:c.name||c.camera_id||c.id,detail:c.place||c.location||'Camera',id:c.id,lat:c.lat,lng:c.lng});});return rows;}
// Town centres are approximate navigation targets, independent of address lookup services.
var areas=[
 ['Bishan',1.3514,103.8489],['Ang Mo Kio',1.3699,103.8496],['Bedok',1.3240,103.9300],
 ['Bugis',1.3005,103.8558],['Changi',1.3570,103.9870],['Clementi',1.3153,103.7652],
 ['Hougang',1.3713,103.8924],['Jurong East',1.3331,103.7423],['Jurong West',1.3500,103.7190],
 ['Kallang',1.3115,103.8714],['Orchard',1.3043,103.8322],['Pasir Ris',1.3730,103.9493],
 ['Punggol',1.4053,103.9023],['Queenstown',1.2946,103.8060],['Sengkang',1.3917,103.8954],
 ['Serangoon',1.3506,103.8728],['Tampines',1.3532,103.9451],['Toa Payoh',1.3327,103.8474],
 ['Woodlands',1.4370,103.7866],['Yishun',1.4294,103.8350]
];
function placeRows(q){
 if(!q)return [];
 var refs=window.REF||{}, areasForSearch=areas.map(function(a){return {name:a[0],lat:a[1],lng:a[2],detail:'Town centre',zoom:15};});
 return areasForSearch.concat(refs.keyPlaces||[],refs.worshipPlaces||[]).filter(function(p){
  return p.name.toLowerCase().includes(q)&&Number.isFinite(p.lat)&&Number.isFinite(p.lng);
 }).sort(function(a,b){
  function rank(p){var n=p.name.toLowerCase();return n===q?0:n.startsWith(q)?1:2;}
  return rank(a)-rank(b);
 }).slice(0,4).map(function(p){
  return {type:'Places',name:p.name,detail:p.detail||p.category||'Map location',lat:p.lat,lng:p.lng,zoom:p.zoom||17};
 });
}
function hashtagRows(q){
 if(!q||(category!=='All'&&category!=='Incidents'))return [];
 var needle=q.replace(/^#/,'').toUpperCase(),counts=new Map();
 Store.all('incidents').forEach(function(i){
  if(!Store.validLocation(i)||Store.isIncidentDraft(i))return;
  new Set(OperationalFilters.incidentTags(i)).forEach(function(t){if(t.includes(needle))counts.set(t,(counts.get(t)||0)+1);});
 });
 return Array.from(counts).sort(function(a,b){return b[1]-a[1];}).map(function(pair){return {type:'Incidents',tag:pair[0],name:'#'+pair[0],detail:pair[1]+(pair[1]===1?' incident':' incidents')+' on map'};});
}
function incidentTypeRows(query){
 if(!query||(category!=='All'&&category!=='Incidents'))return [];
 var counts=new Map();
 Store.all('incidents').forEach(function(row){
  if(!row.type||Store.isIncidentDraft(row)||!Store.validLocation(row)||!row.type.toLowerCase().includes(query))return;
  counts.set(row.type,(counts.get(row.type)||0)+1);
 });
 return Array.from(counts).sort(function(a,b){return Number(b[0].toLowerCase()===query)-Number(a[0].toLowerCase()===query)||b[1]-a[1];}).slice(0,3).map(function(pair){
  return {type:'Incidents',incidentType:pair[0],name:'Show all · '+pair[0],detail:pair[1]+(pair[1]===1?' incident':' incidents')+' on map'};
 });
}
function close(){results.hidden=true;input.setAttribute('aria-expanded','false');}
function draw(){var q=input.value.trim().toLowerCase();results.hidden=false;input.setAttribute('aria-expanded','true');var data=allRows().filter(function(x){return !q||((x.search||[x.name,x.detail].join(' ')).toLowerCase().indexOf(q)>=0);});var cats=['All','Incidents','Resources','Cameras','Widgets'];var filtered=data.filter(function(x){return category==='All'||category===x.type||(category==='Resources'&&x.resourceWidget);});matches=hashtagRows(q).slice(0,q.startsWith('#')?9:2).concat(incidentTypeRows(q)).concat(category==='All'?placeRows(q):[],filtered).slice(0,9);results.innerHTML=(q?'<div class="search-caption">Search results</div>':'')+'<div class="search-tabs">'+cats.map(function(c){return '<button type="button" data-search-category="'+c+'" aria-pressed="'+(category===c)+'">'+c+'</button>';}).join('')+'</div><div class="search-result-list">'+(matches.length?matches.map(function(x,i){return '<button type="button" class="search-result" data-search-result="'+i+'"><span class="search-result-icon">'+U.ic(x.type==='Incidents'?'alert':x.type==='Resources'?'users':x.type==='Cameras'?'video':x.type==='Places'?'pin':'map',15)+'</span><span><b>'+esc(x.name)+'</b><small>'+esc(x.detail)+'</small></span><em>'+x.type+'</em></button>';}).join(''):'<div class="search-empty">No matching results. Try another search or category.</div>')+'</div>';}
function openResult(row){if(!row)return;close();input.value='';if(row.tag){App.setScreen('map');OperationalFilters.showTag(row.tag);return;}if(row.incidentType){App.setScreen('map');OperationalFilters.showIncidentType(row.incidentType);return;}if(row.type==='Incidents'){if(row.activeRush){App.openCase(row.id);Situation.focusSuddenRush();return;}if(row.draft){App.openCase(row.id);return;}OperationalFilters.clearIncidentFilters('map');MapView.setIncidentFilter('ids',[row.id]);MapView.setLayer('incidents',true);MapView.setLayer('incidentNumbers',true);App.setScreen('map');MapView.select(row.id,true);}else if(row.type==='Widgets'){Dash.openWidget(row.id);App.setScreen('dash');setTimeout(function(){var widget=document.querySelector('#dash [data-widget="'+row.id+'"]');if(widget){widget.scrollIntoView({behavior:'smooth',block:'center'});widget.classList.add('search-widget-highlight');setTimeout(function(){widget.classList.remove('search-widget-highlight');},2200);}else UI.toast('This widget is hidden or not in your current profile.');},80);}else if(row.type==='Places'){App.setScreen('map');MapView.flyTo(row.lat,row.lng,row.zoom);}else{App.setScreen('map');if(row.incident)MapView.select(row.incident,true);if(Number.isFinite(Number(row.lat))&&Number.isFinite(Number(row.lng)))MapView.flyTo(Number(row.lat),Number(row.lng),17);}}
input.addEventListener('focus',draw);input.addEventListener('input',draw);input.addEventListener('keydown',function(e){if(e.key==='Escape'){close();input.blur();}else if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();var b=results.querySelector('[data-search-result]');if(b)b.focus();}else if(e.key==='Enter'&&!results.hidden){e.preventDefault();openResult(matches[0]);}});
results.addEventListener('click',function(e){var c=e.target.closest('[data-search-category]'),b=e.target.closest('[data-search-result]');if(c){category=c.dataset.searchCategory;draw();}if(b)openResult(matches[+b.dataset.searchResult]);});
document.addEventListener('pointerdown',function(e){if(!root.contains(e.target))close();});
function recentNotifications(){
  var priority={immediate:0,review:1,history:2};
  return Notifications.entries().map(function(row){return {row:row,group:Notifications.triage(row)};})
    .sort(function(a,b){return priority[a.group]-priority[b.group];}).slice(0,8);
}
function paintNotifications(){
  var rows=recentNotifications();
  bell.querySelector('.notification-dot').hidden=!rows.some(function(entry){return entry.group!=='history';});
  bell.querySelector('.notification-list').innerHTML=rows.length?rows.map(function(entry){
    var row=entry.row,putv=row.kind==='putv';
    var text=Notifications.details(row)+(putv?' · '+(row.acknowledgedAt?'Acknowledged':'Needs acknowledgement'):'');
    var title=putv?'PUTV call received':row.kind==='shortfall'?'Resource shortfall · '+row.incidentId:row.incidentId||'Call update';
    return '<button type="button" class="notification-item '+(entry.group==='immediate'?'unread notification-immediate':entry.group==='review'?'unread':'')+'" data-header-notification="'+esc(row.id)+'"><span class="notification-indicator"></span><span><b>'+esc(title)+'</b><small>'+esc(text)+'</small><time>'+U.hhmm(row.time_ms)+'</time></span></button>';
  }).join(''):'<div class="search-empty">No notifications yet.</div>';
}
bell.addEventListener('toggle',function(){if(bell.open)paintNotifications();});
bell.addEventListener('click',function(e){
  var button=e.target.closest('[data-header-notification]');
  if(button){
    var entry=recentNotifications().find(function(item){return item.row.id===button.dataset.headerNotification;});
    if(!entry)return;
    var row=entry.row;
    bell.open=false;
    if(row.kind==='putv'){
      if(!row.acknowledgedAt)document.querySelector('[data-putv-acknowledge]')?.focus();
      else {App.setScreen('dash');Dash.openWidget('alerts');document.querySelector('#dash [data-widget="alerts"]')?.scrollIntoView({block:'center'});}
    }else{
      if(entry.group==='review'&&row.kind==='call')Notifications.markRead([row]);
      if(row.incidentId&&Store.get('incidents',row.incidentId)){
        App.openCase(row.incidentId);
        if(row.kind==='shortfall')Situation.focusSuddenRush();
      }
    }
  }
  if(e.target.closest('[data-notifications-read]'))Notifications.markRead(recentNotifications().filter(function(entry){return entry.group==='review';}).map(function(entry){return entry.row;}));
});
document.addEventListener('pointerdown',function(e){if(!bell.contains(e.target))bell.open=false;});
Store.ready.then(paintNotifications);
U.on('data',paintNotifications);
U.on('notifications',paintNotifications);
})();
