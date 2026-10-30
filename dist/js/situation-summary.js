(function(){
'use strict';
function compact(v,max){var text=String(v||'').replace(/\s+/g,' ').trim();return text.length>(max||240)?text.slice(0,(max||240)-1)+'…':text;}
function build(inc){
 var form=inc.report_form||{},paragraphs=[],linked=function(table){return Store.where(table,function(r){return r.incident_id===inc.id;});};
 function text(v){return String(v||'').replace(/\s+/g,' ').trim();}
 function sentence(v){v=text(v);return v?(/[.!?]$/.test(v)?v:v+'.'):'';}
 function add(v){v=sentence(v);if(v&&paragraphs.indexOf(v)<0)paragraphs.push(v);}
 function time(row){var ms=row.time_ms||row.assigned_at_ms||Date.parse(row.time||row.assigned_at||'');return isFinite(ms)&&ms?U.hhmm(ms)+' SGT':'';}
 function where(a){
  if(text(a.location_name))return text(a.location_name);
  var g=a.geom,c=g&&(g.type==='Point'?g.coordinates:g.type==='LineString'?g.coordinates[0]:g.type==='Polygon'?g.coordinates[0][0]:null);if(!c)return 'the marked location';
  var options=Store.all('traffic_cameras').map(function(row){return {lat:row.lat,lng:row.lng,name:row.name};});
  if(window.REF)options=options.concat((REF.keyPlaces||[]).map(function(row){return {lat:row.lat,lng:row.lng,name:row.name||row.label};}));
  options.push({lat:inc.lat,lng:inc.lng,name:form.location||inc.place});
  var best=null,distance=Infinity;options.forEach(function(p){if(!p.name||!isFinite(p.lat)||!isFinite(p.lng))return;var d=Math.hypot((p.lng-c[0])*111320*Math.cos(c[1]*Math.PI/180),(p.lat-c[1])*111320);if(d<distance){best=p;distance=d;}});
  return best&&distance<200?'the marked location near '+text(best.name):'the marked location';
 }
 function note(a){var v=text(a.label),tool=Draw.TOOLS.filter(function(t){return t.id===a.tool;})[0];return !v||tool&&v===tool.name||v==='Hazard'?'':v;}
 var nature=text(form.nature||inc.type),place=text(form.location||inc.place),reported=form.time?form.time.replace('T',' at ')+' SGT':inc.reported_at_ms?U.hhmm(inc.reported_at_ms)+' SGT':'';
 add((nature||'The incident')+' was reported'+(place?' at '+place:'')+(reported?' at '+reported:''));
 add(form.message||inc.description||inc.summary);
 if(inc.weapon)add('The weapon information records '+text(inc.weapon));
 var poi=Store.poiForIncident(inc);
 if(poi){var identity=text(poi.identity_state||poi.status);add((poi.name&&poi.name!=='Unverified POI'?'The person of interest is recorded as '+poi.name:'The person of interest has not yet been identified')+(identity?' ('+identity+')':'')+(Array.isArray(poi.clothing)&&poi.clothing.length?', with recorded clothing described as '+poi.clothing.join(', '):''));}
 if(form.suspect1)add('The first suspect is described as '+form.suspect1);
 if(form.suspect2)add('The second suspect is described as '+form.suspect2);
 var events=[];
 linked('calls').forEach(function(c){events.push({ms:c.time_ms||Date.parse(c.time)||0,value:(time(c)?'At '+time(c)+', ':'')+'a caller reported: '+text(c.text||c.summary)});});
 Store.where('sightings',function(row){return row.incident_id===inc.id||poi&&row.poi_id===poi.id;}).forEach(function(row){events.push({ms:row.time_ms||Date.parse(row.time)||0,value:(time(row)?'At '+time(row)+', ':'')+(row.source?'a sighting from '+text(row.source):'a reported sighting')+' recorded '+text(row.note||row.description||'a possible person of interest')});});
 linked('intel_log').forEach(function(row){if(row.text)events.push({ms:row.time_ms||Date.parse(row.time)||0,value:(time(row)?'At '+time(row)+', ':'')+(row.source?text(row.source)+' reported: ':'an operational update recorded: ')+text(row.text)});});
 if(events.length)add(events.sort(function(a,b){return a.ms-b.ms;}).map(function(e){return sentence(e.value);}).join(' '));
 var units=linked('units'),resource=[];
 if(units.length)resource.push(units.length+' unit'+(units.length===1?' is':'s are')+' assigned to the incident: '+units.map(function(u){return text(u.callsign||u.call_sign||u.id)+(u.division?' from '+text(u.division):'')+(u.status?' ('+text(u.status)+')':'');}).join(', '));
 linked('deployments').sort(function(a,b){return (a.assigned_at_ms||0)-(b.assigned_at_ms||0);}).forEach(function(d){var u=Store.get('units',d.unit_id);resource.push((time(d)?'At '+time(d)+', ':'')+text(u&&(u.callsign||u.id)||d.callsign||d.unit_id||'a resource')+' was dispatched'+(d.eta_ms?', with an ETA of '+U.hhmm(d.eta_ms)+' SGT':''));});
 if(form.deployed)resource.push('The resource plan records '+text(form.deployed));
 if(form.commander)resource.push('Ground command is assigned to '+text(form.commander));
 if(form.talkgroup)resource.push('Communications use talk group '+text(form.talkgroup));
 if(resource.length)add(resource.map(sentence).join(' '));
 var injuries=form.casualties||inc.injuries;if(injuries)add('The casualty information records '+text(injuries));
 var counts=['p0','p1','p2','p3'].filter(function(k){return form[k]!==undefined&&form[k]!=='';}).map(function(k){return k.toUpperCase()+': '+form[k];});if(counts.length)add('The recorded casualty categories are '+counts.join(', '));
 ['rp','vaa','lup'].forEach(function(k){if(form[k])add(({rp:'The reporting point',vaa:'The vehicle assembly area',lup:'The link-up point'})[k]+' is recorded as '+text(form[k]));});
 if(form.opsplan)add('The Ops Plan is recorded as '+(form.opsplan==='Yes'?'activated':form.opsplan==='No'?'not activated':text(form.opsplan)));
 linked('annotations').filter(function(a){return a.scope!=='map';}).forEach(function(a){var label=note(a),at=where(a);
  if(a.form_field)return;
  if(a.tool==='casualty'){var data={};try{data=JSON.parse(a.casualty_data||'{}');}catch(e){}var details=['p0','p1','p2','p3'].filter(function(k){return data[k]!==undefined&&data[k]!=='';}).map(function(k){return k.toUpperCase()+': '+data[k];});if(data.injuries)details.push(text(data.injuries));if(data.assistance)details.push('medical assistance or evacuation: '+text(data.assistance));add('A casualty report at '+at+' records '+(details.join('; ')||label||'a casualty location'));}
  else if(a.tool==='hazard')add('The incident location is marked at '+at+(label?' with the note '+label:''));
  else if(a.tool==='rp'||a.tool==='vaa'||a.tool==='lup')add(({rp:'A reporting point',vaa:'A vehicle assembly area',lup:'A link-up point'})[a.tool]+' is marked at '+at+(label?' ('+label+')':''));
  else if(a.tool==='route'||a.tool==='arrow')add('An '+(a.tool==='arrow'?'indicated direction':'annotated route')+' begins at '+at+(label?', described as '+label:'')+'. This marks an operational indication rather than a verified movement');
  else if(a.tool==='polygon'||a.tool==='area'||a.tool==='cordon')add('A '+(a.tool==='cordon'?'cordon':'marked area')+' is recorded near '+at+(label?', described as '+label:''));
  else if(a.tool==='image')add('An image is attached at '+at+(label?', with the caption '+label:''));
  else if(a.tool==='note'||a.tool==='text') {if(label)add('An officer note at '+at+' states: '+label);}
  else add('A '+((Draw.symbol(a.tool)||{}).code||a.tool==='pin'&&'location pin'||a.tool)+' marker is positioned at '+at+(label?', labelled '+label:''));
 });
 return paragraphs.join(' ')||'No incident details have been entered.';
}
var drafts={};
function mount(inc){
 var report=U.$('#report');if(!report)return;
 var old=report.querySelector('.situation-summary');
 if(report.querySelector('[data-incident-empty]')){if(old)old.remove();return;}
 var description=report.querySelector('#mod-what .summary'),message=report.querySelector('[data-report-description]');
 var section=document.createElement('section');section.className='situation-summary';section.setAttribute('aria-label','Incident description');section.tabIndex=-1;
 var text=inc.situation_picture_summary||(description?description.textContent:message?message.textContent:inc.description||inc.summary||(inc.report_form||{}).message||'No incident information entered yet.');
 var editing=Object.prototype.hasOwnProperty.call(drafts,inc.id);
 section.innerHTML=editing?'<textarea class="description-editor" aria-label="Edit incident description" rows="4"></textarea><div class="description-actions"><button type="button" class="btn sm primary" data-description-save>Save</button><button type="button" class="btn sm" data-description-cancel>Cancel</button></div>':'<p>'+U.esc(text)+'</p><div class="description-actions"><button type="button" class="btn sm" data-description-edit>Edit</button><button type="button" class="btn sm" data-summarise-situation>Summarise situation picture</button></div>';
 if(editing){var input=section.querySelector('textarea');input.value=drafts[inc.id];input.oninput=function(){drafts[inc.id]=input.value;};section.querySelector('[data-description-cancel]').onclick=function(){delete drafts[inc.id];mount(Store.get('incidents',inc.id));};section.querySelector('[data-description-save]').onclick=function(){var current=Store.get('incidents',inc.id),value=drafts[inc.id].trim(),patch={description:value,summary:value,situation_picture_summary:value,situation_summary_at:new Date().toISOString()};if(current.report_form)patch.report_form=Object.assign({},current.report_form,{message:value});delete drafts[inc.id];Store.update('incidents',inc.id,patch);mount(Store.get('incidents',inc.id));UI.toast('Description saved.');};}
 else section.querySelector('[data-description-edit]').onclick=function(){drafts[inc.id]=text;mount(inc);var input=report.querySelector('.description-editor');if(input)input.focus();};
 if(old)old.replaceWith(section);
 else if(description)description.replaceWith(section);
 else if(message){message.closest('div').remove();var head=report.querySelector('.report-head');if(head)head.insertAdjacentElement('afterend',section);}
 else {var head=report.querySelector('.report-head');if(head)head.insertAdjacentElement('afterend',section);}
}
function generate(id){var inc=Store.get('incidents',id);if(!inc)return;Store.update('incidents',id,{situation_picture_summary:build(inc),situation_summary_at:new Date().toISOString()});mount(Store.get('incidents',id));var report=U.$('#report'),section=report.querySelector('.situation-summary');if(section){section.scrollIntoView({block:'nearest'});section.focus({preventScroll:true});}UI.toast('Incident description updated in the right panel.');}
window.SituationSummary={build:build,mount:mount,generate:generate};
})();
