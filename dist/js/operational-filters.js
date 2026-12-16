(function(){
'use strict';
var esc=U.esc,states={map:Object.assign({},U.lsGet('ops.filters.map',{})),sit:Object.assign({},U.lsGet('ops.filters.sit',{}))};
['map','sit'].forEach(function(ctx){delete states[ctx].specialist;delete states[ctx].division;var status=states[ctx].resourceStatus;if(status==='On scene')states[ctx].resourceStatus='At scene';if(Array.isArray(status))states[ctx].resourceStatus=status.map(function(value){return value==='On scene'?'At scene':value;});U.lsSet('ops.filters.'+ctx,states[ctx]);});
var specialists=[['APD','Airport Police Department'],['PCG','Police Coast Guard'],['TP','Traffic Police'],['TRANSCOM','TransCom'],['SOC','SOC'],['GC','GC'],['PROCOM','ProCom'],['SECCOM','SecCom']];
var cameraTypes=[['POLCAM','PolCam'],['LTA','LTA'],['BWC','BWC'],['IVRS','IVVRS'],['MOBILEVIDEO','Mobile Video'],['DRONE','Drone']];
var divisions=['A','D','E','F','G','J','L'], resourceStates=['Available','En route','At scene'], availability=['Online','Offline'];
var statuses=['Emergency Call / Answer Emergency Call','Dispatched Resources','Acknowledged / Proceeding / Responding','Arrived / At Scene','Official Ease','Available','Vehicle Breakdown / Unable to Respond','Non-incident duties'];
var tags=['PERSONTRAPPED','PERSONINJURED','PROPERTYDAMAGED','FULLROADCLOSURE','LANECLOSURE','STRUCTURALDEFECTS','DANGERTOOTHERS'];
var places=[['policeplaces','Police stations'],['firestations','Fire stations'],['government','Government buildings'],['schools','Schools'],['preschools','Preschools'],['embassies','Foreign embassies'],['carehomes','Old folks homes'],['transport','Transport hubs'],['busstops','Bus stops (zoom 15+)'],['hospitals','Hospitals'],['worship','Places of worship'],['restrictedzones','Restricted areas / zones'],['aerodromes','Aerodromes'],['armycamps','Army camps']];
function norm(v){return String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function get(ctx,key){var v=states[ctx][key];return Array.isArray(v)?(v.length?v:'all'):(v||'all');}
function selected(ctx,key){var v=get(ctx,key);return v==='all'?[]:Array.isArray(v)?v:[v];}
function matches(ctx,key,fn){var v=selected(ctx,key);return !v.length||v.some(fn);}
var hashtagQueries={map:'',sit:''};
['map','sit'].forEach(function(ctx){var v=selected(ctx,'urgency').filter(function(x){return x!=='Non Response'&&x!=='By Appointment';});states[ctx].urgency=v;U.lsSet('ops.filters.'+ctx,states[ctx]);});
function incidentTags(i){
 var raw=i.hashtags||i.tags||[];
 var values=(Array.isArray(raw)?raw:String(raw).split(/[ ,]+/)).map(norm).filter(Boolean);
 if(Number(i.casualty_count)>0&&values.indexOf('PERSONINJURED')<0)values.push('PERSONINJURED');
 return values;
}
function recentTags(){var result=[];Store.all('incidents').slice().sort(function(a,b){return (b.reported_at_ms||Date.parse(b.reported_at)||0)-(a.reported_at_ms||Date.parse(a.reported_at)||0);}).forEach(function(i){incidentTags(i).forEach(function(v){if(result.indexOf(v)<0)result.push(v);});});tags.forEach(function(t){if(result.indexOf(t)<0)result.push(t);});return result;}
function unitKinds(){return Array.from(new Set(['frc','ert','irt','tl','k9','uav','trs','cnu','soc','gc','apd','tp','grf','cpc','pib','cmd','amb','pl','rt','fb','lfav','hmv'].concat(Store.all('units').map(function(u){return u.kind;})).filter(Boolean)));}

function category(row){return ({shield:'policeplaces',hospital:'hospitals',gate:'checkpoints',train:'transport',fire:'firestations'})[row.kind]||row.layer||row.category||row.kind;}
function unitStatus(u){var s=norm(u.status);if(/BREAKDOWN|UNABLE/.test(s))return statuses[6];if(/NONINCIDENT|DUT/.test(s))return statuses[7];if(/OFFICIALEASE|STANDDOWN/.test(s))return statuses[4];if(/AVAILABLE|FREE/.test(s))return statuses[5];if(/ARRIV|SCENE|ENGAG/.test(s))return statuses[3];if(/ACKNOW|PROCEED|RESPOND|ENROUTE/.test(s))return statuses[2];if(/DISPATCH|ASSIGN/.test(s))return statuses[1];if(/EMERGENCY|ANSWER/.test(s))return statuses[0];return u.status;}
var unitGroups=[['DIVISIONAL','Divisional']].concat(specialists.map(function(row){return [row[0],({TRANSCOM:'TransCom',PROCOM:'ProCom',SECCOM:'SecCom'})[row[0]]||row[0]];}),[['OTHER','Other units']]);
function unitGroup(u){
 var values=[u.specialist_unit,u.specialist,u.department,u.agency,u.kind].filter(Boolean).map(norm);
 var group=specialists.find(function(row){return values.includes(norm(row[0]))||values.includes(norm(row[1]));});
 if(group)return group[0];
 if(['CPC','PIB','CMD'].includes(norm(u.kind)))return 'PCG';
 var div=norm(u.division).replace(/^DIV/,'');
 if(divisions.includes(div)&&(!u.agency||['SPF','POLICE','SINGAPOREPOLICEFORCE'].includes(norm(u.agency)))&&!['AMB','PL','RT','FB','LFAV','HMV'].includes(norm(u.kind)))return 'DIVISIONAL';
 return 'OTHER';
}
function unit(u,ctx){
 return matches(ctx,'resourceStatus',function(v){var raw=unitStatus(u);return raw===v||(v==='At scene'&&raw===statuses[3])||(v==='En route'&&[statuses[0],statuses[1],statuses[2]].includes(raw));})&&matches(ctx,'resourceType',function(v){return norm(u.kind)===norm(v);});}
function incident(i,ctx){var status=norm(i.status);if(status==='ACTIVE')status='OPEN';if(status==='RESOLVED')status='CLOSED';var urgency=Rules.incidentUrgency(i),hashtags=incidentTags(i);return matches(ctx,'urgency',function(v){return norm(urgency)===norm(v);})&&matches(ctx,'incidentType',function(v){return i.type===v;})&&matches(ctx,'hashtag',function(v){return hashtags.indexOf(norm(v))>=0;});}
function camera(c,ctx,body){
 var raw=norm(c.camera_type||c.type||c.provider||c.source_type||(body?'BWC':''));
 var type=raw==='IVVRS'?'IVRS':raw;
 var choices=selected(ctx,'cameraType');
 return matches(ctx,'cameraStatus',function(v){return Pins.feedStatus(c.status)===v;})&&(!choices.length||choices.some(function(v){return (v==='IVVRS'?'IVRS':v)===type;}));
}
var layerBadges={
 sightings:['SIGHT','#922a36'],footagestills:['POI','#1d528b'],
 policeplaces:['NPC','#006b9e'],firestations:['SCDF','#943914'],
 government:['GOV','#425c80'],schools:['SCH','#006b9e'],embassies:['EMB','#653983'],
 carehomes:['CARE','#8a3d66'],hospitals:['HOSP','#a81e2b'],
 worship:['POW','#6225a4'],armycamps:['MIL','#3a5917'],
 transport:['HUB','#00677b'],busstops:['BUS','#267148'],checkpoints:['CP','#465467'],
 POLCAM:['POL','#145a76'],MOBILEVIDEO:['MOB','#145a76'],DRONE:['UAV','#145a76']
};
function layerSymbol(value){
 var overlay=ReferenceOverlays.layers.find(function(layer){return layer.id===value;});
 var color=overlay?overlay.color:({aerodromes:'#7797bf',restrictedzones:'#b68a39'})[value];
 if(color)return '<span class="layer-symbol layer-color-square" aria-hidden="true" style="--symbol-color:'+color+'"></span>';
 var badge=window.ReferencePlaces?.badgeFor(value)||layerBadges[value];
 return badge?'<span class="layer-symbol layer-symbol-badge" aria-hidden="true" style="--symbol-color:'+badge[1]+'">'+badge[0]+'</span>':'';
}
var expandedSpf = {map:false,sit:false};
var quickSpfKinds = ['frc','tl','ert','irt','patrol','foot','bike','k9','tp','uav'];

function picker(ctx,key,title,rows,on,referenceList,visibleCount,headerBulk){
 var pairs=rows.map(function(v){return Array.isArray(v)?v:[v,v];});
 var current=selected(ctx,key);
 var enabled=function(v){return on?!!on[v]:!current.length||current.includes(v);};
 var count=pairs.filter(function(pair){return enabled(pair[0]);}).length;
 function action(label,disabled){return '<button type="button" data-bulk="'+label+'" aria-label="'+label+' '+esc(title)+'"'+(disabled?' disabled':'')+'>'+label+'</button>';}
 var actions='<span class="picker-bulk">'+action('All',count===pairs.length)+'<i></i>'+action('None',count===0)+'</span>';
 function buttons(items){
  return '<div class="'+(referenceList?'reference-list':'picker-chips')+'">'+items.map(function(pair){
   return '<button type="button" data-pick="'+esc(pair[0])+'" aria-pressed="'+enabled(pair[0])+'">'+(referenceList?layerSymbol(pair[0]):'')+'<span>'+esc(pair[1])+'</span></button>';
  }).join('')+'</div>';
 }
 var first=pairs.slice(0,visibleCount);
 var remaining=pairs.slice(first.length);
 var body='<div class="layer-picker" role="group" aria-label="'+esc(title)+'" data-key="'+key+'" data-context="'+ctx+'" data-layer="'+!!on+'">'+
  (headerBulk?'':'<div class="picker-head"><b>'+esc(title)+'</b>'+actions+'</div>')+
  buttons(first)+(remaining.length?'<details class="picker-more" data-spf-more="'+ctx+'"'+(expandedSpf[ctx]?' open':'')+'><summary>More SPF resources</summary>'+buttons(remaining)+'</details>':'')+'</div>';
 return headerBulk?{body:body,actions:actions}:body;
}
function layersChanged(ctx,updates){
 if('roadcams' in updates)updates.bodycams=updates.roadcams;
 if(ctx==='sit'){U.emit('ops:locationLayers',updates);return;}
 if(window.View3D&&View3D.isOn()&&ReferenceOverlays.layers.some(function(l){return updates[l.id];}))View3D.setPerspective(false);
 Object.keys(updates).forEach(function(key){MapView.setLayer(key,updates[key]);});
}
document.addEventListener('click',function(e){
 var more=e.target.closest('[data-spf-more] > summary');
 if(more){
  var details=more.parentElement;
  expandedSpf[details.dataset.spfMore]=!details.open;
  return;
 }

 var button=e.target.closest('[data-pick],[data-bulk]');if(!button)return;
 var group=button.closest('.layer-picker')||button.closest('.sec-heading-row')?.parentElement.querySelector(':scope > .sec-body > .layer-picker');
 if(!group)return;
 var ctx=group.dataset.context,key=group.dataset.key;
 var keys=Array.from(group.querySelectorAll('[data-pick]'));
 var values=[],updates={};
 var allResourceKinds=key==='resourceType'?unitKinds():[];
 if(key==='resourceType'){
  var groupKinds=new Set(keys.map(function(item){return norm(item.dataset.pick);}));
  var current=selected(ctx,key).map(norm);
  values=allResourceKinds.filter(function(kind){
   var normalized=norm(kind);
   return !groupKinds.has(normalized)&&(!current.length||current.includes(normalized));
  });
 }
 keys.forEach(function(b){
  var yes=button.dataset.bulk?button.dataset.bulk==='All':(b===button)!==(b.getAttribute('aria-pressed')==='true');
  updates[b.dataset.pick]=yes;if(yes)values.push(b.dataset.pick);
 });
 if(group.dataset.layer==='true')layersChanged(ctx,updates);
 else {
  var total=key==='resourceType'?allResourceKinds.length:keys.length;
  states[ctx][key]=values.length===total?[]:values.length?values:['NONE'];
  if(key==='cameraType')layersChanged(ctx,{roadcams:true,ltaTrafficCameras:!!updates.LTA});
  else if(['resourceStatus','resourceType'].includes(key))reveal(ctx,key);
 }
 U.lsSet('ops.filters.'+ctx,states[ctx]);refresh();
});
function badge(n){return n?n+' filter'+(n===1?'':'s'):'All';}
function select(ctx,key,title,values){
 var quick=['incidentStatus','urgency','division','cameraType','cameraStatus','hashtag','specialist','resourceType'].indexOf(key)>=0;
 if(quick){var chosen=selected(ctx,key),query=hashtagQueries[ctx]||'';return '<fieldset class="ops-quick-filter" data-choice-group="'+key+'"><legend>'+esc(title)+'</legend>'+(key==='hashtag'?'<input type="search" class="ops-hashtag-search" data-ops-hashtag-search="'+ctx+'" placeholder="Search hashtags" aria-label="Search hashtags" value="'+esc(query)+'">':'')+'<div class="ops-choice-chips">'+[['all','All']].concat(values.map(function(v){return Array.isArray(v)?v:[v,v];})).map(function(pair){return '<button type="button" data-ops-choice="'+key+'" data-ops-context="'+ctx+'" data-value="'+esc(pair[0])+'" aria-pressed="'+(pair[0]==='all'?(!states[ctx]._cleared&&!chosen.length):chosen.indexOf(pair[0])>=0)+'"'+(key==='hashtag'&&pair[0]!=='all'&&chosen.indexOf(pair[0])<0&&(query?pair[1].toLowerCase().indexOf(query.toLowerCase().replace(/^#/,''))<0:values.slice(0,3).map(function(v){return Array.isArray(v)?v[0]:v;}).indexOf(pair[0])<0)?' hidden':'')+'>'+esc(pair[1])+'</button>';}).join('')+'</div>'+(key==='hashtag'?'<p class="ops-source-note" data-hashtag-empty'+(values.some(function(v){var p=Array.isArray(v)?v:[v,v];return p[1].toLowerCase().indexOf(query.toLowerCase().replace(/^#/,''))>=0;})?' hidden':'')+'>No matching hashtags.</p>':'')+'</fieldset>';}
 return '<label class="map-filter-select ops-field"><span>'+esc(title)+'</span><select data-ops-context="'+ctx+'" data-ops-filter="'+key+'"><option value="all">All</option>'+values.map(function(v){var pair=Array.isArray(v)?v:[v,v];return '<option value="'+esc(pair[0])+'"'+(get(ctx,key)===pair[0]?' selected':'')+'>'+esc(pair[1])+'</option>';}).join('')+'</select></label>';
}

var names={urgency:'Urgency',incidentType:'Type',hashtag:'Hashtag',division:'Division',specialist:'Specialist unit',resourceStatus:'Resource status',resourceType:'Resource type',cameraType:'Camera',cameraStatus:'Camera status'};
// Camera actions are contextual controls, never persistent map filters.
delete states.sit.incidentType;delete states.map.incidentStatus;delete states.sit.incidentStatus;delete states.map.cameraFunction;delete states.sit.cameraFunction;delete states.map.tagUrgency;delete states.sit.tagUrgency;
function switches(ctx,rows,on){return '<div class="ops-switches">'+rows.map(function(r){return '<button type="button" class="ops-layer-switch" role="switch" aria-checked="'+!!on[r[0]]+'" '+(ctx==='map'?'data-map-layer':'data-sit-layer')+'="'+r[0]+'"><span>'+esc(r[1])+'</span><i aria-hidden="true"></i></button>';}).join('')+'</div>';}
function layerChips(ctx,rows,on){return '<div class="ops-choice-chips ops-layer-chips" aria-label="Map layer visibility">'+rows.map(function(r){return '<button type="button" '+(ctx==='map'?'data-map-layer':'data-sit-layer')+'="'+r[0]+'" aria-pressed="'+!!on[r[0]]+'" title="'+esc(r[2]||r[1])+'">'+esc(r[1])+'</button>';}).join('')+'</div>';}
var filterGroups={incidents:['urgency','incidentType','hashtag'],resources:['resourceStatus','resourceType'],cameras:['cameraType']};
function groupRows(ctx,group){var rows=[];(filterGroups[group]||[]).forEach(function(key){selected(ctx,key).forEach(function(value){rows.push([key,value,value]);});});if(ctx==='map'&&group==='incidents'){var f=MapView.incidentFilter();(f.ids||[]).forEach(function(id){rows.push(['legacy:ids',id,id]);});if(f.severity!=='all')rows.push(['legacy:severity',f.severity]);}return rows;}
function groupFilters(ctx,group){var rows=groupRows(ctx,group);if(!rows.length)return '';return '<div class="ops-group-selected"><div class="ops-group-selected-head"><span>Selected</span><button type="button" data-ops-reset-group="'+group+'" data-ops-context="'+ctx+'">Clear</button></div><div class="ops-selected-chips">'+rows.map(function(r){var label=r[0]==='hashtag'?'#'+r[1]:r[1];return '<button type="button" data-ops-remove="'+esc(r[0])+'" data-ops-context="'+ctx+'"'+(r[2]?' data-remove-value="'+esc(r[2])+'"':'')+' aria-label="Remove '+esc(label)+'">'+esc(label)+' <span aria-hidden="true">×</span></button>';}).join('')+'</div></div>';}
function groupCount(ctx,group){var count=groupRows(ctx,group).length;return count?count:null;}
function locationButtons(ctx,on){
 return '<div class="place-checklist">'+places.map(function(p){
   return '<label><input type="checkbox" data-place-key="'+esc(p[0])+'" data-context="'+ctx+'"'+(on[p[0]]?' checked':'')+'><span>'+esc(p[1])+'</span></label>';
 }).join('')+'</div>';
}
function changePlaces(ctx,updates){
 if(ctx==='map'){Object.keys(updates).forEach(function(key){MapView.setLayer(key,updates[key]);});refresh();}
 else U.emit('ops:locationLayers',updates);
}
document.addEventListener('change',function(e){
 var box=e.target.closest('[data-place-key]');if(box)changePlaces(box.dataset.context,{[box.dataset.placeKey]:box.checked});
});
document.addEventListener('click',function(e){
 var button=e.target.closest('[data-place-bulk]');if(!button)return;
 var updates={};places.forEach(function(p){updates[p[0]]=button.dataset.placeBulk==='all';});
 changePlaces(button.dataset.context,updates);
});
function incidentUrgency(ctx){
 return picker(ctx,'urgency','Incident urgency',['Most Urgent','Urgent','Non Urgent']);
}
function mapIncidentFields(){
 var active=selected('map','incidentType')[0];
 var chip=active?'<div class="ops-selected-chips"><button type="button" data-ops-remove="incidentType" data-ops-context="map">'+esc(active)+' ×</button></div>':'';
 return chip+incidentUrgency('map');
}
function html(ctx,opts){opts=opts||{};var kinds=Array.from(new Set(['frc','ert','irt','tl','k9','uav','trs','cnu','soc','gc','apd','tp','grf','cpc','pib','cmd','amb','pl','rt','fb','lfav','hmv'].concat(Store.all('units').map(function(u){return u.kind;})).filter(Boolean))),fields=select.bind(null,ctx),prefix='ops.v216.'+ctx+'.',on=opts.on||{};
var incidentBody=(opts.incident||'')+(ctx==='map'?mapIncidentFields():incidentUrgency('sit'));
var incidents=Store.all('incidents').filter(function(i){return (!opts.incidentId||i.id===opts.incidentId)&&(ctx==='map'?MapView.incidentVisible(i):incident(i,ctx));}),units=Store.all('units').filter(function(u){return (!opts.incidentId||opts.allResources||u.incident_id===opts.incidentId||u.home_incident_id===opts.incidentId)&&unit(u,ctx);}),cams=Store.all('traffic_cameras').filter(function(c){return (!opts.incidentId||(c.incident_ids||[]).indexOf(opts.incidentId)>=0)&&camera(c,ctx,false);});if(ctx==='sit')cams=cams.concat(Store.all('bodycams').filter(function(c){return (!opts.incidentId||c.incident_id===opts.incidentId)&&camera(c,ctx,true);}));
var result='';if(!incidents.length&&!units.length&&!cams.length)result+='<div class="ops-no-results">No matching records. Remove a filter or clear all to broaden the view.</div>';
if(!incidents.length)incidentBody+='<p class="ops-no-results">No matching incidents. Clear or remove an incident filter.</p>';
function rowsFor(keys){return (opts.layers||[]).filter(function(r){return keys.indexOf(r[0])>=0;});}
function visibility(keys){var rows=rowsFor(keys);return rows.length?'<div class="ops-layer-row">'+layerChips(ctx,rows,on)+'</div>':'';}
var cameraBody=picker(ctx,'cameraType','Camera types',cameraTypes)+picker(ctx,'cameraStatus','Availability',availability);
var cameraCount=Number(!!selected(ctx,'cameraType').length)+Number(!!selected(ctx,'cameraStatus').length);
var resourceKinds=unitKinds(),scdfKinds=['amb','pl','rt','fb','lfav','hmv'];
var spfKinds=resourceKinds.filter(function(k){return !scdfKinds.includes(norm(k).toLowerCase());});
scdfKinds=scdfKinds.filter(function(k){return resourceKinds.some(function(type){return norm(type)===norm(k);});});
var orderedSpf=quickSpfKinds.filter(function(k){return spfKinds.includes(k);}).concat(spfKinds.filter(function(k){return !quickSpfKinds.includes(k);}));
function kindPairs(kinds){return kinds.map(function(k){return [k,k.toUpperCase()];});}
var unitFilters=picker(ctx,'resourceType','SPF',kindPairs(orderedSpf),null,false,10)+picker(ctx,'resourceType','SCDF',kindPairs(scdfKinds));
var incidentKey=ctx==='map'?'incidents':'incident';
var shownRows=rowsFor([incidentKey,'calls','sightings','footagestills']);
var layerChoices=picker(ctx,'incidentShow','Incidents & calls',shownRows,on,false,undefined,true);
var incidentFilterCount=Number(shownRows.some(function(r){return !on[r[0]];}))+groupCount(ctx,'incidents');
var incidentPanel=layerChoices.body+'<details class="incident-more"'+(opts.incidentOptionsOpen?' open':'')+'><summary>Incident options</summary><fieldset class="incident-dependent"'+(!on[incidentKey]?' disabled':'')+'>'+incidentBody+
 '</fieldset></details>';
var refs=ReferenceOverlays.layers;
var catalogue=[
 ['jurisdiction','Jurisdiction',['policeplaces','firestations'],['Police division boundaries','NPC boundaries','M-Sect / S-Sect areas','Neighbourhood Police Centres','Neighbourhood Police Posts','Police HQ and division HQs','Other police units','SCDF posts and HQs']],
 ['community','Sensitive sites',['schools','preschools','hospitals','carehomes','worship','armycamps'],['Polyclinics','Prisons']],
 ['land','Land use and public places',['parks'],['Forest, nature reserves and scrub','Hawker centres','Shopping malls','HDB multi-storey and basement carparks','Construction sites','Worker dormitories']],
 ['air','Aviation and restrictions',['aerodromes','flyzones','protectedzones','restrictedzones'],['5 km aerodrome buffer','Airbases']],
 ['transport','Transport',['mrtlines','transport','busstops','checkpoints'],[]],
 ['civic','Government and diplomatic sites',['government','embassies'],[]]
];
var catalogueRows=catalogue.map(function(g){
 var rows=g[2].map(function(key){var overlay=refs.find(function(r){return r.id===key;});if(key==='checkpoints')return [key,'Checkpoints'];return overlay?[key,overlay.label]:places.find(function(p){return p[0]===key;});});
 var pickerHtml=picker(ctx,'ref-'+g[0],g[1],rows,on,true,undefined,true);
 var body=pickerHtml.body;
 return UI.section(prefix+'ref-'+g[0],g[1],body,{folded:true,headerActions:pickerHtml.actions});
}).join('');
var displayBody=(window.DisplayPreferences?DisplayPreferences.controls():'')+switches(ctx,[['buildings3d','3D buildings']],on);
return UI.section(prefix+'display','Display',displayBody)+
result+UI.section(prefix+'incidents','Incidents & calls',incidentPanel,{headerActions:layerChoices.actions,count:incidentFilterCount?badge(incidentFilterCount):null})+
UI.section(prefix+'resources','Resources',unitFilters+picker(ctx,'resourceStatus','Status',resourceStates),{folded:false,count:badge(filterGroups.resources.filter(function(k){return selected(ctx,k).length;}).length)})+
UI.section(prefix+'cameras','Cameras',cameraBody,{folded:false,count:badge(cameraCount)})+
UI.section(prefix+'reference','Reference layers',catalogueRows,{folded:false});
}
function reveal(ctx,key){var group=Object.keys(filterGroups).find(function(g){return filterGroups[g].indexOf(key)>=0;}),layers=group==='resources'?['units']:group==='incidents'?[ctx==='map'?'incidents':'incident']:group==='cameras'?['roadcams']:[];if(ctx==='map')layers.forEach(function(id){MapView.setLayer(id,true);});else U.emit('ops:reveal',layers);}
function refresh(){if(window.MapView)MapView.render();if(window.View3D)View3D.redraw();U.emit('data');}
function reset(ctx,paint){states[ctx]={_cleared:true};hashtagQueries[ctx]='';U.lsSet('ops.filters.'+ctx,states[ctx]);if(ctx==='map'&&window.MapView)Object.keys(MapView.layerOn()).forEach(function(key){if(key!=='buildings3d'&&key!=='markings')MapView.setLayer(key,false);});if(ctx==='map'&&window.MapView){MapView.setIncidentFilter('severity','all');MapView.setIncidentFilter('type','all');MapView.setIncidentFilter('query','');MapView.setIncidentFilter('ids',[]);['division','kind','status'].forEach(function(key){MapView.setResourceFilter(key,'all');});}U.emit('ops:reset',ctx);if(paint!==false)refresh();}
document.addEventListener('change',function(e){var key=e.target.dataset.opsFilter,ctx=e.target.dataset.opsContext;if(!key||!states[ctx])return;states[ctx][key]=e.target.value||'all';reveal(ctx,key);U.lsSet('ops.filters.'+ctx,states[ctx]);refresh();});
document.addEventListener('click',function(e){var groupReset=e.target.closest('[data-ops-reset-group]');if(groupReset){var group=groupReset.dataset.opsResetGroup,context=groupReset.dataset.opsContext;(filterGroups[group]||[]).forEach(function(key){delete states[context][key];});if(context==='map'&&group==='incidents'){MapView.setIncidentFilter('severity','all');MapView.setIncidentFilter('query','');MapView.setIncidentFilter('ids',[]);}U.lsSet('ops.filters.'+context,states[context]);refresh();return;}var unitsButton=e.target.closest('[data-ops-units]');if(unitsButton){var context=unitsButton.dataset.opsUnits;var d=UI.dialog({title:'Unit selection',size:'mid',movable:true,body:'<div class="ops-unit-overlay">'+select(context,'specialist','Specialist units',specialists.map(function(v){return [v[0],v[0]==='TRANSCOM'?'TransCom':v[0]==='PROCOM'?'ProCom':v[0]==='SECCOM'?'SecCom':v[0]];}))+select(context,'resourceType','Resource types',unitKinds().map(function(k){return [k,k.toUpperCase()];}))+'</div>',foot:'<button class="btn primary" data-unit-done>Done</button>'});d.el.classList.add('ops-units-window');var box=d.el.querySelector('.dlg'),panel=unitsButton.closest('#sitLayersPanel, .panel.left'),anchor=(panel||unitsButton).getBoundingClientRect(),trigger=unitsButton.getBoundingClientRect(),gap=10,width=Math.min(380,window.innerWidth-24);box.style.width=width+'px';box.style.position='fixed';box.style.margin='0';var left=anchor.right+gap;if(left+width>window.innerWidth-12)left=anchor.left-width-gap;if(left<12)left=Math.max(12,window.innerWidth-width-12);var height=box.getBoundingClientRect().height;box.style.left=Math.round(left)+'px';box.style.top=Math.round(Math.max(12,Math.min(trigger.top,window.innerHeight-height-12)))+'px';d.el.querySelector('[data-unit-done]').onclick=function(){d.close();};return;}var choice=e.target.closest('[data-ops-choice]');if(choice){var ctx=choice.dataset.opsContext,key=choice.dataset.opsChoice;var value=choice.dataset.value,list=selected(ctx,key).slice();if(value==='all')list=[];else if(list.indexOf(value)>=0)list=list.filter(function(v){return v!==value;});else list.push(value);states[ctx][key]=list;if(key!=="cameraType"&&key!=="cameraStatus")reveal(ctx,key);var group=choice.closest('fieldset');if(group)group.querySelectorAll('[data-ops-choice]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.value==='all'?!list.length:list.indexOf(b.dataset.value)>=0));});U.lsSet('ops.filters.'+ctx,states[ctx]);refresh();if(ctx==='map'&&key==='hashtag'&&value!=='all'&&list.indexOf(value)>=0)MapView.fitHashtagMatches();return;}var b=e.target.closest('[data-ops-reset]');if(b){reset(b.dataset.opsReset);return;}b=e.target.closest('[data-ops-remove]');if(!b)return;var ctx=b.dataset.opsContext,key=b.dataset.opsRemove;if(key==='legacy:ids')MapView.setIncidentFilter('ids',MapView.incidentFilter().ids.filter(function(id){return id!==b.dataset.removeValue;}));else if(key.indexOf('legacy:')===0)MapView.setIncidentFilter(key.slice(7),key==='legacy:query'?'':'all');else{if(b.dataset.removeValue){states[ctx][key]=selected(ctx,key).filter(function(v){return v!==b.dataset.removeValue;});}else delete states[ctx][key];U.lsSet('ops.filters.'+ctx,states[ctx]);}refresh();});
function showIncidentType(type,key){
 filterGroups.incidents.forEach(function(key){delete states.map[key];});
 states.map[key||'incidentType']=type;
 U.lsSet('ops.filters.map',states.map);
 MapView.setIncidentFilter('type','all');
 MapView.setIncidentFilter('severity','all');
 MapView.setIncidentFilter('query','');
 MapView.setIncidentFilter('ids',[]);
 reveal('map','incidentType');
 refresh();
 MapView.fitHashtagMatches();
}
window.OperationalFilters={clearResourceFilters:function(ctx){delete states[ctx].resourceStatus;delete states[ctx].resourceType;U.lsSet('ops.filters.'+ctx,states[ctx]);},allowSnapshot:function(ctx){return !selected(ctx,'cameraStatus').length;},incidentTags:incidentTags,showTag:function(tag){showIncidentType(tag,'hashtag');},showIncidentType:showIncidentType,hasIncidentHashtags:function(ctx){return selected(ctx,'hashtag').length>0;},clearIncidentFilters:function(ctx){filterGroups.incidents.forEach(function(key){delete states[ctx][key];});U.lsSet('ops.filters.'+ctx,states[ctx]);},reset:reset,html:html,unit:unit,unitStatus:unitStatus,incident:incident,camera:camera,places:places,locationButtons:locationButtons,category:category};
})();
