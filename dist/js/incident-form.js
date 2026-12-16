/* Officer-entered situation report for INC-0423. */
(function(){
 'use strict';
 var ID='INC-0423',esc=U.esc,locationFields=['location','rp','vaa','lup'];
 var groups=[
  {id:'case',label:'Case',fields:[['number','Incident number','text'],['nature','Nature of case','incidentType',true],['severity','Severity','severity'],['location','Location','text',true],['time','Time (SGT)','datetime-local'],['message','Text of message','textarea']]},
  {id:'people',label:'People',fields:[['suspect1','Suspect 1 description','textarea'],['suspect2','Suspect 2 description','textarea'],['commander','Ground commander','commander'],['talkgroup','Talk group','text'],['casualties','Casualty information','textarea'],['p0','P0','number'],['p1','P1','number'],['p2','P2','number'],['p3','P3','number']]},
  {id:'resources',label:'Resources',fields:[['rp','Reporting point (RP)','text'],['vaa','Vehicle assembly area (VAA)','text'],['lup','Link-up point (LUP)','text'],['opsplan','Ops Plan activated','opsplan'],['deployed','Deployed resources','textarea']]}
 ];
 function value(d,key){return d[key]==null?'':String(d[key]);}
 function commanderOptions(current){
  var names=[];
  Store.all('units').forEach(function(unit){String(unit.crew||'').split(/\s*\/\s*/).forEach(function(name){name=name.replace(/\s*\+\s*dog\b.*$/i,'').trim();if(name&&names.indexOf(name)<0)names.push(name);});});
  names.sort(function(a,b){return a.localeCompare(b);});
  if(current&&names.indexOf(current)<0)names.unshift(current);
  return '<option value="">Select ground commander</option>'+names.map(function(name){return '<option value="'+esc(name)+'"'+(name===current?' selected':'')+'>'+esc(name)+'</option>';}).join('');
 }
 function incidentTypeOptions(current){
  var types=new Set(Store.all('incidents').map(function(incident){return incident.type;}).filter(Boolean));
  if(current)types.add(current);
  return '<option value="">Select incident type</option>'+Array.from(types).sort(function(a,b){return a.localeCompare(b);}).map(function(type){
   return '<option value="'+esc(type)+'"'+(type===current?' selected':'')+'>'+esc(type)+'</option>';
  }).join('');
 }
 function field(f,d){
  var name=f[0],type=f[2],v=value(d,name),a=' name="'+name+'" id="incident-form-'+name+'"'+(f[3]?' required':'');
  var control;
  if(type==='textarea')control='<textarea'+a+' rows="3">'+esc(v)+'</textarea>';
  else if(type==='incidentType')control='<select'+a+'>'+incidentTypeOptions(v)+'</select>';
  else if(type==='commander')control='<select'+a+'>'+commanderOptions(v)+'</select>';
  else if(type==='severity'||type==='opsplan'){
   var values=type==='severity'?['','Critical','High','Medium','Low']:['','Yes','No'];
   control='<select'+a+'>'+values.map(function(o){return '<option value="'+o+'"'+(o===v?' selected':'')+'>'+(o||'Select')+'</option>';}).join('')+'</select>';
  }else control='<input'+a+' type="'+type+'" value="'+esc(v)+'"'+(type==='number'?' min="0" step="1" inputmode="numeric"':name==='number'?' placeholder="INC_" maxlength="40"':'')+'>';
  if(locationFields.indexOf(name)>=0)control+='<span class="form-location-actions"><button type="button" class="btn sm" data-find-location="'+name+'">Find address</button></span><span class="form-location-result" data-location-result="'+name+'" aria-live="polite"></span>';
  return '<label class="incident-form-field '+(name==='message'||name==='casualties'||name==='deployed'?'full':type==='number'?'count':'')+'" for="incident-form-'+name+'"><span>'+esc(f[1])+(f[3]?' <small>Required</small>':'')+'</span>'+control+'</label>';
 }
 function sidePanel(inc){
  var d=inc.report_form;
  var filled=!Store.isIncidentDraft(inc);
  var head='<div class="report-head officer-report-head"><span class="rh-t">'+esc(Store.incidentLabel(inc))+' · Situation report</span><span class="sp"></span>'+(filled||inc.poi_upload?'<span class="officer-report-actions"><button type="button" class="btn sm" data-reset-incident-form>Reset data</button>'+(filled?'<button class="btn sm" data-edit-incident-form>Edit details</button>':'')+'</span>':'')+'</div>';
  if(!filled)return head+(inc.poi_upload?'<img class="officer-poi-photo" src="'+esc(inc.poi_upload)+'" alt="Uploaded POI">':'')+'<div class="incident-form-empty" data-incident-empty><p>Start with the case details and location.</p><button type="button" class="btn primary" data-edit-incident-form>Add incident details</button></div>';
  function detail(key,label,full){var v=value(d,key);return v.trim()?'<div'+(full?' class="full"':'')+'><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>':'';}
  function chip(v,label,warn){return '<span class="kchip'+(warn?' warn':'')+'"><b>'+esc(String(v))+'</b>'+esc(label||'')+'</span>';}
  var units=Store.where('units',function(u){return u.incident_id===inc.id;}),calls=Store.where('calls',function(c){return c.incident_id===inc.id;});
  var title=value(d,'nature')||inc.title||inc.id,severity=value(d,'severity')||inc.severity;
  var h=head+'<div class="pop-row" style="margin-top:0">'+(severity?UI.sevBadge(severity):'')+'<span class="badge outline">'+esc(Store.incidentLabel(inc))+'</span></div><h1>'+esc(title)+'</h1>';
  var context=[value(d,'location'),value(d,'time')?value(d,'time').replace('T',' · ')+' SGT':''].filter(Boolean);
  h+='<div class="muted officer-report-context">'+context.map(esc).join(' · ')+'</div>';
  var facts=chip(units.length,'units')+chip(calls.length,'calls');
  ['p0','p1','p2','p3'].forEach(function(key){if(value(d,key)!=='')facts+=chip(value(d,key),key.toUpperCase(),Number(d[key])>0);});
  h+='<section class="sec incident-overview" id="mod-what" aria-label="Incident overview"><div class="sec-body"><div class="kchips incident-facts">'+facts+'</div><p class="summary">'+esc(value(d,'message'))+'</p></div></section><div class="officer-report compact-officer-report">';
  var people=detail('suspect1','Suspect 1',true)+detail('suspect2','Suspect 2',true)+detail('commander','Ground commander')+detail('talkgroup','Talk group');
  if(inc.poi_upload||people)h+='<section aria-label="People"><h3>People</h3><div class="officer-people-layout">'+(inc.poi_upload?'<img class="officer-poi-photo" src="'+esc(inc.poi_upload)+'" alt="Uploaded POI">':'')+'<dl>'+people+'</dl></div></section>';
  if(value(d,'casualties'))h+='<section aria-label="Casualties"><h3>Casualties</h3><p class="officer-report-note">'+esc(value(d,'casualties'))+'</p></section>';
  var resources=detail('rp','Reporting point (RP)')+detail('vaa','Vehicle assembly area (VAA)')+detail('lup','Link-up point (LUP)')+detail('opsplan','Ops Plan activated')+detail('deployed','Deployed resources',true);
  if(resources)h+='<section aria-label="Resources"><h3>Resources</h3><dl>'+resources+'</dl></section>';
  return h+'</div>';
 }
 function apply(id,d){
  if(id!==ID)return null;
  var inc=Store.get('incidents',id);if(!inc)return null;
  var copy={};groups.forEach(function(g){g.fields.forEach(function(f){copy[f[0]]=value(d,f[0]).trim();});});
  copy.positions={};locationFields.forEach(function(key){var p=d.positions&&d.positions[key];if(copy[key]&&window.FormLocations&&FormLocations.valid(p)&&p.query===copy[key])copy.positions[key]={lat:p.lat,lng:p.lng,query:p.query,address:p.address||copy[key]};});
  var point=copy.positions.location;
  var patch={report_form:copy,title:copy.nature,type:copy.nature,place:copy.location,summary:copy.message,description:copy.message,has_ops_plan:copy.opsplan==='Yes',injuries:copy.casualties||null,report_form_saved_at:new Date().toISOString()};
  patch.severity=copy.severity;
  patch.reported_at=copy.time?copy.time+':00+08:00':null;
  if(!copy.time)patch.reported_at_ms=null;
  patch.casualty_count=['p0','p1','p2','p3'].reduce(function(n,k){return n+(Number(copy[k])||0);},0);
  if(!copy.nature||!point)return null;
  patch.lat=point.lat;patch.lng=point.lng;
  ['rp','vaa','lup'].forEach(function(key){var markerId='FORM-'+id+'-'+key.toUpperCase(),existing=Store.get('annotations',markerId),p=copy.positions[key];if(!p){if(existing)Store.remove('annotations',markerId);return;}var marker={id:markerId,incident_id:id,scope:'sit',tool:key,label:'',location_name:p.address,form_field:key,color:'#60A5FA',width:100,height:46,geom:{type:'Point',coordinates:[p.lng,p.lat]},created_at:new Date().toISOString()};if(existing)Store.update('annotations',markerId,marker);else Store.insert('annotations',marker);});
  var updated=Store.update('incidents',id,patch);U.emit('data');if(window.Situation&&Situation.showFormLocations)Situation.showFormLocations(updated);return updated;
 }
 function open(id){
  if(id!==ID)return;var inc=Store.get('incidents',id);if(!inc)return;
  var d=inc.report_form||{},positions=JSON.parse(JSON.stringify(d.positions||{}));
  var body='<form class="incident-report-form"><div class="incident-form-tabs" role="tablist" aria-label="Incident form sections">'+groups.map(function(g,i){return '<button type="button" role="tab" id="incident-tab-'+g.id+'" aria-controls="incident-pane-'+g.id+'" aria-selected="'+(!i)+'" data-form-tab="'+g.id+'">'+g.label+'</button>';}).join('')+'</div>'+groups.map(function(g,i){return '<section class="incident-form-pane" id="incident-pane-'+g.id+'" role="tabpanel" aria-labelledby="incident-tab-'+g.id+'"'+(i?' hidden':'')+'>'+(g.id==='people'?'<div class="incident-form-photo full"><label class="incident-form-field">POI photo<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" data-form-poi></label><img data-form-poi-preview hidden style="max-width:100%;max-height:180px;object-fit:contain"><span data-form-poi-error role="status"></span></div>':'')+g.fields.map(function(f){return field(f,d);}).join('')+'</section>';}).join('')+'<div class="incident-form-footer"><button type="button" class="btn" data-form-cancel>Cancel</button><button type="submit" class="btn primary">Save report</button></div></form>';
  var dialog=UI.dialog({title:Store.isIncidentDraft(inc)?'Add incident details':Store.incidentLabel(inc)+' · Incident form',icon:'report',size:'wide',movable:true,body:body});dialog.el.classList.add('incident-form-dialog');
  var form=dialog.el.querySelector('form'),photoSrc=null,photoPending=false;
  form.querySelector('[data-form-poi]').onchange=async function(e){photoPending=true;try{photoSrc=await PoiUpload.read(e.target.files[0]);var img=form.querySelector('[data-form-poi-preview]');img.src=photoSrc;img.hidden=false;form.querySelector('[data-form-poi-error]').textContent='';}catch(err){photoSrc=null;form.querySelector('[data-form-poi-error]').textContent=err.message;}finally{photoPending=false;}};
  function tab(id){form.querySelectorAll('[data-form-tab]').forEach(function(b){b.setAttribute('aria-selected',String(b.dataset.formTab===id));});form.querySelectorAll('.incident-form-pane').forEach(function(p){p.hidden=p.id!=='incident-pane-'+id;});}
  form.noValidate=true;
  function input(key){return form.querySelector('[name="'+key+'"]');}
  function result(key){return form.querySelector('[data-location-result="'+key+'"]');}
  function resolved(key,p){positions[key]=Object.assign({},p,{query:input(key).value.trim()});result(key).textContent='Map location set · '+p.address;}
  locationFields.forEach(function(key){if(positions[key]&&positions[key].query===input(key).value.trim())resolved(key,positions[key]);});
  async function resolve(key){
   var text=input(key).value.trim();if(!text||key!=='location'&&/^(na|n\/a|none|not applicable)$/i.test(text))return true;
   if(positions[key]&&positions[key].query===text&&FormLocations.valid(positions[key]))return true;
   var box=result(key);box.textContent='Finding address…';
   try{
    var matches=await FormLocations.search(text);if(input(key).value.trim()!==text)return false;
    if(matches.length===1){resolved(key,matches[0]);return true;}
    box.innerHTML='<span>Choose the matching location:</span><select aria-label="Choose '+key+' map location"><option value="">Select address</option>'+matches.map(function(p,i){return '<option value="'+i+'">'+esc(p.address)+'</option>';}).join('')+'</select>';
    box.querySelector('select').onchange=function(e){if(e.target.value!=='')resolved(key,matches[Number(e.target.value)]);};return false;
   }catch(e){box.textContent=e.message||'Address lookup unavailable. Try Find address again.';return false;}
  }
  form.addEventListener('input',function(e){if(locationFields.indexOf(e.target.name)>=0){delete positions[e.target.name];result(e.target.name).textContent='';}});
  form.addEventListener('click',async function(e){
   var b=e.target.closest('[data-form-tab]');if(b)tab(b.dataset.formTab);
   if(e.target.closest('[data-form-cancel]'))dialog.close();
   var find=e.target.closest('[data-find-location]');if(find){find.disabled=true;await resolve(find.dataset.findLocation);find.disabled=false;}
  });
  form.addEventListener('submit',async function(e){
   e.preventDefault();if(photoPending){UI.toast('Wait for the photo to finish loading.');return;}var invalid=Array.from(form.elements).find(function(el){return el.willValidate&&!el.checkValidity();});
   if(invalid){tab(invalid.closest('.incident-form-pane').id.replace('incident-pane-',''));invalid.reportValidity();invalid.focus();return;}
   var submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent='Locating…';
   try{
    for(var i=0;i<locationFields.length;i++){var key=locationFields[i];if(!(await resolve(key))){tab(key==='location'?'case':'resources');return;}}
    var data={};new FormData(form).forEach(function(v,k){data[k]=v;});data.positions=positions;
    if(photoSrc)PoiUpload.save(id,photoSrc);
    if(apply(id,data)){dialog.close();UI.toast('Report saved and locations plotted.');}
   }finally{submit.disabled=false;submit.textContent='Save report';}
  });
  requestAnimationFrame(function(){form.querySelector('[name="nature"]').focus();});
 }
 function resetIncident(id){
  var inc=Store.get('incidents',id);if(!inc||id!==ID)return;
  var ids={};ids[id]=true;var targets=[],shared=['incidents','divisions','units','bodycams','traffic_cameras','caller_profiles'];
  var changed=true;while(changed){changed=false;Store.TABLES.forEach(function(t){if(shared.indexOf(t)>=0)return;Store.all(t).forEach(function(r){if(ids[r.id])return;var linked=Object.keys(r).some(function(k){return /_id$/.test(k)&&ids[r[k]];});if(linked){ids[r.id]=true;targets.push([t,r.id]);changed=true;}});});}
  targets.reverse().forEach(function(row){Store.remove(row[0],row[1]);});
  ['units','bodycams','traffic_cameras'].forEach(function(t){Store.all(t).filter(function(r){return r.incident_id===id||r.home_incident_id===id;}).forEach(function(r){var patch={};if(r.incident_id===id)patch.incident_id=null;if(r.home_incident_id===id)patch.home_incident_id=null;Store.update(t,r.id,patch);});});
  Store.update('incidents',id,{situation_picture_summary:null,situation_summary_at:null,report_form:null,report_form_saved_at:null,poi_upload:null,poi_id:null,summary:'',description:'',casualty_count:0,injuries:null,weapon:null,voi:null,has_ops_plan:false,ops_plan:null,ops_plan_id:null,potential_route:[],route_waypoints:[],title:'',type:'',place:'',lat:null,lng:null,severity:'',reported_at:null,reported_at_ms:null});
  U.emit('data');U.emit('live');UI.toast('Incident draft cleared.');
 }
 function confirmReset(){var d=UI.dialog({title:'Reset incident data?',icon:'report',size:'mid',body:'<p>This clears the report, POI photos, attached images, calls, updates, deployments and annotations for this incident. Assigned resources will be unlinked. Other incidents are kept.</p><p>This cannot be undone.</p>',foot:'<button class="btn" data-reset-cancel>Cancel</button><button class="btn primary" data-reset-confirm>Reset incident data</button>'});d.el.querySelector('[data-reset-cancel]').onclick=function(){d.close();};d.el.querySelector('[data-reset-confirm]').onclick=function(){resetIncident(ID);d.close();};}
 document.addEventListener('click',function(e){if(e.target.closest('[data-edit-incident-form]'))open(ID);if(e.target.closest('[data-reset-incident-form]'))confirmReset();});

 function showOnMap(inc,map){if(!inc.report_form||!Store.validLocation(inc)||!map)return;var popup=new maplibregl.Popup({maxWidth:'350px',offset:26,closeButton:true,closeOnClick:false,className:'incident-report-callout'}).setLngLat([inc.lng,inc.lat]).setHTML(sidePanel(inc)).addTo(map);UI.mapPopup(popup,map);}
 window.IncidentForm={sidePanel:sidePanel,open:open,apply:apply,reset:resetIncident,showOnMap:showOnMap};
})();
