/* Clock-driven incident playback with timestamped arrivals and manual controls. */
(function(){
 'use strict';
 var ID='INC-0412',KEY='manhunt.step.v181';
 var steps=[
  {time:'17:02',title:'Armed robbery reported',summary:'Knife robbery at Bugis jewellery shop. Suspect in black cap and long sleeves fled on foot.'},
  {time:'17:03',title:'Ground resources dispatched',summary:'FRC-A1 and C-12 dispatched. Suspect remains at large.'},
  {time:'17:05',title:'First street CCTV sighting',summary:'Possible POI near Rochor Road: similar physique, grey hoodie, no cap. Outfit change under review.'},
  {time:'17:08',title:'ESP identification at CAM-03',summary:'CAM-03 provides a clearer profile near Jalan Besar MRT. ESP match awaiting confirmation.'},
  {time:'17:11',title:'Two conflicting reports',summary:'Visual contact lost near Veerasamy Road. Two conflicting reports under review.'},
  {time:'17:12',title:'Northbound Jalan Besar lead retained',summary:'Northbound Jalan Besar lead retained. Conflicting Bugis report rejected; identity unconfirmed.'},
  {time:'17:14',title:'Ground contact near Kitchener Road',summary:'C-12 has visual contact near Kitchener Road. Man initially refuses to stop; identity unconfirmed.'},
  {time:'17:17',title:'Arrest and property recovery',summary:'One male arrested near Kitchener Road. Knife secured and suspected stolen jewellery recovered.'}
 ];
 var saved=Number(U.lsGet(KEY,0)),index=Number.isInteger(saved)?Math.max(0,Math.min(steps.length-1,saved)):0;
 var rawAll=Store.all;
 function at(i){return Date.parse('2026-10-09T'+steps[i].time+':00+08:00');}
 var cursor=Number(U.lsGet('manhunt.clock.v183',at(index))),playing=false,playTimer=null,lastTick=0;
 if(!Number.isFinite(cursor)||cursor<at(index)||cursor>at(Math.min(index+1,steps.length-1)))cursor=at(index);
 var pace=Number(U.lsGet('manhunt.pace.v183',5));if([1,5,10].indexOf(pace)<0)pace=5;
 function cutoff(){return cursor;}
 function clockLabel(){return new Date(cursor+8*3600000).toISOString().slice(11,19);}
 function remember(){U.lsSet('manhunt.clock.v183',cursor);}
 function paintControls(){
  document.querySelectorAll('[data-manhunt-clock]').forEach(function(el){el.textContent=clockLabel()+' SGT';});
  document.querySelectorAll('[data-manhunt-play]').forEach(function(el){el.textContent=playing?'Pause':index===steps.length-1?'Play again':cursor>at(0)?'Resume live':'Start live';el.setAttribute('aria-pressed',String(playing));});
  document.querySelectorAll('[data-manhunt-next]').forEach(function(el){el.disabled=playing||index===steps.length-1;});
  document.querySelectorAll('[data-manhunt-state]').forEach(function(el){el.textContent=playing?'LIVE':index===steps.length-1?'Complete':'Paused';el.classList.toggle('running',playing);});
  document.querySelectorAll('[data-manhunt-progress]').forEach(function(el){el.value=cursor-at(0);});
 }
 function pause(){playing=false;clearInterval(playTimer);playTimer=null;remember();paintControls();}
 function signature(){return ['calls','deployments','intel_log','ops_actions','sightings','traffic_cameras','poi_images'].map(function(table){return Store.all(table).filter(owned).map(function(r){return r.id;}).join(',');}).join('|')+'|'+Store.all('units').filter(owned).map(function(u){return u.id+':'+u.status;}).join(',');}
 function tick(){
  if(!playing)return;
  var elapsed=Math.min(1000,Math.max(0,Date.now()-lastTick));lastTick=Date.now();
  var target=Math.min(at(steps.length-1),cursor+elapsed*pace);
  if(index<steps.length-1&&target>=at(index+1)){
   // Advance one stage at a time. Never batch missed sightings after an inactive tab.
   go(index+1);if(index===steps.length-1)pause();
  }else{
   var before=signature();cursor=target;
   if(signature()!==before){remember();U.emit('manhunt:arrival',{time:cursor});}
  }
  U.emit('manhunt:motion',{time:cursor});paintControls();
 }
 function play(){
  if(playing)return;
  if(index===steps.length-1)go(0);
  playing=true;lastTick=Date.now();playTimer=setInterval(tick,100);paintControls();
 }

 function owned(r){return r.scenario_revision==='bugis-manhunt-193';}
 function latestObservation(until){
  var images=rawAll('poi_images').filter(function(img){return owned(img)&&img.poi_id==='POI-01'&&img.taken_at_ms<=until;}).sort(function(a,b){return b.taken_at_ms-a.taken_at_ms;});
  var image=images[0];return image&&image.description?image.camera_id+' · '+image.description:'';
 }
 function project(table,rows){
  var until=cutoff(),end=index===steps.length-1;
  return rows.filter(function(r){
   if(!owned(r))return true;
   var t=r.time_ms||r.assigned_at_ms||r.started_at_ms||r.taken_at_ms;
   if(t&&t>until)return false;
   if(table==='units'&&(r.id==='U-FRCA1'||r.id==='U-C12'))return true;
   if(table==='units')return rawAll('deployments').some(function(d){return d.unit_id===r.id&&d.assigned_at_ms<=until;});
   if(table==='poi_potential')return index>=4&&(r.id!=='PP-02'||index>=5);
   return true;
  }).map(function(r){
   if(!owned(r))return r;
   if(table==='incidents'&&r.id===ID){
    var route=(r.route_waypoints||[]).filter(function(point){return Date.parse(point.time)<=until;}).map(function(point){return point.coordinates;});
    return Object.assign({},r,{status:end?'Resolved':'Active',summary:'17:02 · Bugis Street jewellery shop. A man armed with a knife stole jewellery and fled on foot. One staff member sustained a minor forearm cut.',weapon:end?r.weapon:'Knife reported · not recovered',injuries:end?r.injuries:index>=2?'1 staff member: minor forearm cut, officers providing assistance.':'1 staff member: minor forearm cut reported; medical assistance requested.',resolved_at:end?r.resolved_at:null,potential_route:route,route_note:index>=5?r.route_note:index>=4?'Northbound Jalan Besar report remains provisional. Conflicting Bugis report awaits review. Dotted links illustrate reported movement.':'Reported sightings are revealed as updates arrive. Dotted links illustrate movement, not a verified continuous track.'});
   }
   if(table==='pois'&&r.id==='POI-01'){
    var chosen=Rules.bestImage(rawAll('poi_images').filter(function(img){return img.poi_id===r.id&&img.taken_at_ms<=until;}));
    if(chosen&&chosen.clothing){
     var identity=chosen.identity_confirmation?'confirmed':chosen.esp_candidates_available?'candidates':'unverified';
     r=Object.assign({},r,{name:identity==='confirmed'?'Daniel Koh':'Unverified POI',role:identity==='confirmed'?'Suspect':'POI',identity_state:identity,identity_source:identity==='unverified'?null:'ESP',clothing:chosen.clothing,sighting_confidence:chosen.match_confidence||null});
    }
   }
   if(table==='pois'&&r.id==='POI-01'&&!end)return Object.assign({},r,{custody:r.identity_state==='confirmed'?'At large':'At large · identity unconfirmed',caution:'Knife reported. Not recovered.',remarks:r.identity_state==='confirmed'?['Daniel Koh confirmed from the clearer camera image.']:[latestObservation(until),index>=4?'Compare each report with the initial POI description. Identity remains unconfirmed.':'Initial description from shop CCTV. Identity remains unconfirmed.']});
   if(table==='pois'&&r.id==='POI-01'&&end)return Object.assign({},r,{remarks:r.identity_state==='confirmed'?['Daniel Koh confirmed from the clearer camera image. Arrest recorded at 17:17.']:r.remarks});
   if(table==='units'){
    var u=Object.assign({},r);
    var moving=window.VehicleMotion&&VehicleMotion.position(r.id,until);
    if(moving){Object.assign(u,moving,{home_incident_id:ID});if(until<at(1))u.incident_id=null;}
    if(r.id==='U-FA3')u.status=index<2?'En route':'Scene support';
    if(r.id==='U-MB07'&&index<6){u.lat=1.30775;u.lng=103.85725;u.status='Checking report';}
    return u;
   }
   if(table==='ops_actions'&&r.id==='OA-MH-02'&&index===4)return Object.assign({},r,{status:'Pending'});
   if(table==='deployments'&&r.unit_id==='U-C12'&&index<6)return Object.assign({},r,{role:index<3?'Ground response at shop':'Check northbound Jalan Besar sightings'});
   if(table==='bodycams'&&window.VehicleMotion){var owner=VehicleMotion.position(r.unit_id,until);if(owner)return Object.assign({},r,{lat:owner.lat,lng:owner.lng});}
   if(table==='poi_potential'&&r.id==='PP-03'&&index===4)return Object.assign({},r,{reason:'Conflicting 17:11 report: light clothing and no dark bag. Camera comparison pending.'});
   return r;
  });
 }
 Store.all=function(table){return project(table,rawAll(table));};
 Store.get=function(table,id){return Store.all(table).filter(function(r){return r.id===id;})[0]||null;};
 Store.where=function(table,predicate){return Store.all(table).filter(predicate);};
 Store.poiForIncident=function(inc){return inc&&(Store.get('pois',inc.poi_id)||Store.where('pois',function(p){return p.incident_id===inc.id;})[0])||null;};
 var controlPosition=U.lsGet('manhunt.controlPosition',null),minimized=!!U.lsGet('manhunt.minimized',false);
 function placeControl(panel,x,y){var r=panel.getBoundingClientRect();x=Math.max(8,Math.min(innerWidth-r.width-8,x));y=Math.max(8,Math.min(innerHeight-r.height-8,y));panel.style.left=x+'px';panel.style.top=y+'px';panel.style.right='auto';panel.style.bottom='auto';return {x:x,y:y};}
 document.addEventListener('pointerdown',function(e){var handle=e.target.closest('[data-manhunt-drag]');if(!handle||e.button!==0||e.target.closest('button'))return;e.preventDefault();var panel=handle.closest('.manhunt-controls'),r=panel.getBoundingClientRect(),x=e.clientX,y=e.clientY;handle.setPointerCapture(e.pointerId);panel.classList.add('manhunt-dragging');function move(ev){controlPosition=placeControl(panel,r.left+ev.clientX-x,r.top+ev.clientY-y);}function end(){handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);panel.classList.remove('manhunt-dragging');if(controlPosition)U.lsSet('manhunt.controlPosition',controlPosition);}handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);});
 document.addEventListener('keydown',function(e){var handle=e.target.closest('[data-manhunt-drag]');if(!handle||e.target.closest('button')||['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)<0)return;e.preventDefault();var panel=handle.closest('.manhunt-controls'),r=panel.getBoundingClientRect(),step=e.shiftKey?40:10;controlPosition=placeControl(panel,r.left+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),r.top+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0));U.lsSet('manhunt.controlPosition',controlPosition);});
 window.addEventListener('resize',function(){document.querySelectorAll('.manhunt-controls').forEach(function(panel){if(controlPosition){controlPosition=placeControl(panel,controlPosition.x,controlPosition.y);U.lsSet('manhunt.controlPosition',controlPosition);}});});
 function html(inc){
  if(!inc||inc.id!==ID)return '';
  var next=steps[index+1];
  return '<div class="manhunt-controls'+(minimized?' minimized':'')+'"'+(controlPosition?' style="left:'+Math.max(8,Math.min(innerWidth-330,controlPosition.x))+'px;top:'+Math.max(8,Math.min(innerHeight-240,controlPosition.y))+'px;right:auto;bottom:auto"':'')+'><div class="manhunt-live-heading" data-manhunt-drag tabindex="0" role="group" aria-label="Move playback panel. Drag or use arrow keys." title="Drag to move"><span class="manhunt-live-state '+(playing?'running':'')+'" data-manhunt-state>'+(playing?'LIVE':index===steps.length-1?'Complete':'Paused')+'</span><time data-manhunt-clock>'+clockLabel()+' SGT</time><button type="button" class="manhunt-minimize" data-manhunt-minimize aria-expanded="'+(!minimized)+'" aria-label="'+(minimized?'Expand demo controls':'Minimise demo controls')+'" title="'+(minimized?'Expand demo controls':'Minimise demo controls')+'">'+(minimized?'＋':'−')+'</button></div><div class="manhunt-step"><span>Update '+(index+1)+' of '+steps.length+'</span><b>'+U.esc(steps[index].title)+'</b></div><div class="manhunt-actions"><button class="btn primary" data-manhunt-play aria-pressed="'+playing+'">'+(playing?'Pause':index===steps.length-1?'Play again':cursor>at(0)?'Resume live':'Start live')+'</button><button class="btn sm" data-manhunt-next '+(playing||!next?'disabled':'')+'>Next</button><button class="btn sm" data-manhunt-reset>Restart</button></div><div class="manhunt-pace"><label for="manhuntPace">Playback pace</label><select id="manhuntPace" data-manhunt-pace>'+[[1,'Real time'],[5,'5× · about 3 min'],[10,'10× · about 90 sec']].map(function(option){return '<option value="'+option[0]+'" '+(pace===option[0]?'selected':'')+'>'+option[1]+'</option>';}).join('')+'</select></div><progress data-manhunt-progress value="'+(cursor-at(0))+'" max="'+(at(steps.length-1)-at(0))+'" aria-label="Incident playback progress"></progress></div>';

 }
 var sightingWindow=null;
 function go(n){
  if(n===0&&window.POIUpdates)POIUpdates.reset();
  var previous=Store.where('poi_images',function(img){return img.poi_id==='POI-01';});
  var previousBest=Rules.bestImage(previous);
  if(sightingWindow){sightingWindow.close();sightingWindow=null;}
  index=Math.max(0,Math.min(steps.length-1,n));cursor=at(index);remember();U.lsSet(KEY,index);
  if(window.Cams&&Cams.closePreview)Cams.closePreview();
  if(window.Situation&&Situation.closeBody)Situation.closeBody();
  var available=Store.where('poi_images',function(img){return img.poi_id==='POI-01';});
  var fresh=available.filter(function(img){return !previous.some(function(old){return old.id===img.id;});}).sort(function(a,b){return b.taken_at_ms-a.taken_at_ms;})[0];
  if(index===0)fresh=available[0];
  if(fresh&&index>0&&window.POIUpdates)POIUpdates.offer(fresh);
  var best=Rules.bestImage(available);
  var improved=!!(best&&(!previousBest||(Rules.CLARITY_RANK[best.clarity]||0)>(Rules.CLARITY_RANK[previousBest.clarity]||0)));
  U.emit('data');U.emit('manhunt:step',{imageId:fresh&&fresh.id,bestImproved:improved,bestChanged:!!(fresh&&best&&best.id===fresh.id&&(!previousBest||previousBest.id!==best.id))});
 }
 document.addEventListener('click',function(e){
  var toggle=e.target.closest('[data-manhunt-minimize]');if(toggle){minimized=!minimized;U.lsSet('manhunt.minimized',minimized);var panel=toggle.closest('.manhunt-controls');panel.classList.toggle('minimized',minimized);toggle.textContent=minimized?'＋':'−';toggle.setAttribute('aria-expanded',String(!minimized));toggle.setAttribute('aria-label',minimized?'Expand demo controls':'Minimise demo controls');toggle.title=toggle.getAttribute('aria-label');if(controlPosition){var r=panel.getBoundingClientRect();controlPosition=placeControl(panel,r.left,r.top);U.lsSet('manhunt.controlPosition',controlPosition);}return;}
  var start=e.target.closest('[data-manhunt-play]'),next=e.target.closest('[data-manhunt-next]'),reset=e.target.closest('[data-manhunt-reset]');
  if(start){if(playing)pause();else play();return;}
  if(next&&!next.disabled){pause();go(index+1);paintControls();}
  if(reset){var resume=playing;pause();go(0);if(resume)play();paintControls();}
 });
 document.addEventListener('change',function(e){if(!e.target.matches('[data-manhunt-pace]'))return;var value=Number(e.target.value);if([1,5,10].indexOf(value)>=0){pace=value;U.lsSet('manhunt.pace.v183',pace);lastTick=Date.now();}});
 document.addEventListener('visibilitychange',function(){if(document.hidden&&playing)pause();});
 window.Manhunt={setSightingWindow:function(dialog){sightingWindow=dialog;},html:html,next:function(){pause();go(index+1);},reset:function(){pause();go(0);},play:play,pause:pause,isPlaying:function(){return playing;},clock:cutoff,step:function(){return index;},steps:steps};
})();
