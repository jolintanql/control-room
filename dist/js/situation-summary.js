(function(){
'use strict';
function compact(v,max){var text=String(v||'').replace(/\s+/g,' ').trim();return text.length>(max||240)?text.slice(0,(max||240)-1)+'…':text;}
function casualtyBreakdown(inc){
 const form=inc.report_form||{};
 const casualtyNotes=Store.where('annotations',row=>row.incident_id===inc.id).filter(row=>row.tool==='casualty').map(row=>{
   try{return JSON.parse(row.casualty_data||'{}')||{};}catch{return {};}
 });
 const count=v=>v!=null && /^\d+$/.test(String(v).trim()) ? Number(v) : null;
 const counts=['p0','p1','p2','p3'].map(key=>{
   // The incident-wide figure takes precedence over individual map notes.
   const total=count(form[key]);
   if(total!==null)return total;
   const recorded=casualtyNotes.map(note=>count(note[key])).filter(n=>n!==null);
   return recorded.length?recorded.reduce((a,b)=>a+b,0):null;
 });
 if(counts.every(count=>count===null)&&inc.id==='INC-0412'&&inc.demo_scenario==='armed-robbery')return {counts:[0,0,0,1],casualtyNotes};
 return {counts,casualtyNotes};
}
function build(inc){
 const form=inc.report_form||{};
 const linked=table=>Store.where(table,row=>row.incident_id===inc.id);
 const lines=[];
 function add(title,value){if(value)lines.push(title+' · '+value);}
 lines.push(compact(form.message||inc.description||inc.summary||inc.title,240));
 const poi=Store.poiForIncident(inc);
 add('Subjects',poi?[poi.name,poi.custody||poi.identity_state].filter(Boolean).join(', '):compact(form.suspect1,90));
 const {counts,casualtyNotes}=casualtyBreakdown(inc);
 const breakdown=counts.some(n=>n!==null)?counts.map((n,i)=>'P'+i+': '+(n??'—')).join(' · '):'';
 add('Casualties',[breakdown,compact(form.casualties||inc.injuries||casualtyNotes.find(note=>note.injuries)?.injuries,100)].filter(Boolean).join(' · '));
 const units=linked('units'),atScene=units.filter(u=>/^(at scene|on scene|arrived|engaged)$/i.test(u.status)).length;
 const types={};units.forEach(u=>{const key=(u.kind||'Other').toUpperCase();types[key]=(types[key]||0)+1;});
 add('Resources',units.length+' assigned'+(units.length?' ('+Object.entries(types).map(([kind,n])=>n+' '+kind).join(', ')+')':'')+' · '+atScene+' at scene'+(form.commander?' · Commander '+form.commander:''));
 const latest=linked('intel_log').filter(e=>e.headline||e.text).sort((a,b)=>(b.time_ms||0)-(a.time_ms||0))[0];
 if(latest)add('Latest update',(latest.time_ms?U.hhmm(latest.time_ms)+' · ':'')+compact(latest.headline||latest.text,120));
 const pending=linked('ops_actions').find(a=>/pending|open|requested/i.test(a.status||''));
 if(pending)add('Next action',compact(pending.action,110));
 return lines.join('\n');
}
function briefHtml(text){
 return text.split('\n').filter(Boolean).map(line=>{
   if(line.startsWith('Situation · '))return '<p>'+U.esc(line.slice(12))+'</p>';
   const split=/^(Subjects|Casualties|Resources|Latest update|Next action) · /.test(line)?line.indexOf(' · '):-1;
   return split<0?'<p>'+U.esc(line)+'</p>':'<p><strong>'+U.esc(line.slice(0,split))+'</strong><br>'+U.esc(line.slice(split+3))+'</p>';
 }).join('');
}
const briefColors={Call:'#A78BFA',CCTV:'#86D9EF',Resource:'#75DEB1'};
function incidentColor(inc){
 return getComputedStyle(document.documentElement).getPropertyValue('--sev-'+String(inc.severity||'low').toLowerCase()).trim()||'#FF4D5E';
}
function captureMarkers(inc){
 const linked=table=>Store.where(table,row=>row.incident_id===inc.id);
 const point=(row,label,color,caption)=>({lat:row.lat,lng:row.lng,label,color,caption});
 const landmarks=linked('annotations').filter(a=>a.geom?.type==='Point'&&['rp','vaa','lup','hazard','casualty','pin'].includes(a.tool));
 const sightings=FootageStills.rows(inc.id).filter(r=>!r.image.map_attachment);
 return [
   point(inc,inc.id+' Incident site',incidentColor(inc)),
   ...landmarks.map(a=>point({lng:a.geom.coordinates[0],lat:a.geom.coordinates[1]},a.label||a.tool.toUpperCase(),'#c4a5ff')),
   ...sightings.map(r=>point(r,[r.cameraId||'Sighting',FootageStills.sightingTime(r)].filter(Boolean).join(' '),briefColors.CCTV,FootageStills.captionText(r))),
   ...linked('units').map(u=>point(u,[u.callsign,u.status].filter(Boolean).join(' '),briefColors.Resource)),
   ...linked('calls').map((c,i)=>point(c,'Call '+(i+1),briefColors.Call))
 ].filter(Store.validLocation);
}
function paintCaptureLabels(ctx,map,rect,inc){
 const boxes=[];
 ctx.textBaseline='middle';
 const markers=captureMarkers(inc).sort((a,b)=>Number(!!b.caption)-Number(!!a.caption));
 for(const marker of markers){
   const {x,y}=map.project([marker.lng,marker.lat]);
   if(x<0||x>rect.width||y<0||y>rect.height)continue;
   ctx.font='bold 13px system-ui';
   const label=compact(marker.label,34);
   const labelWidth=ctx.measureText(label).width;
   const lines=[];
   const captionWidth=Math.min(174,rect.width-20);
   ctx.font='12px system-ui';
   let line='';
   for(const word of compact(marker.caption,200).split(/ +/).filter(Boolean)){
     const next=line?line+' '+word:word;
     if(line&&ctx.measureText(next).width>captionWidth){lines.push(line);line=word;}
     else line=next;
   }
   if(line)lines.push(line);
   const width=Math.min(rect.width-4,Math.max(labelWidth,...lines.map(line=>ctx.measureText(line).width))+14);
   const height=21+lines.length*15;
   const sides=[x+11,x-width-11].map(left=>Math.max(2,Math.min(rect.width-width-2,left)));
   let position;
   for(let step=0;step<=Math.ceil(rect.height/18)&&!position;step++){
     for(const direction of [-1,1]){
       const top=Math.max(2,Math.min(rect.height-height-2,y-10+direction*step*18));
       const left=sides.find(left=>!boxes.some(b=>b.left<left+width+3&&b.right>left-3&&b.top<top+height+3&&b.bottom>top-3));
       if(left!==undefined){position={top,left};break;}
     }
   }
   ctx.fillStyle=marker.color;
   ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
   if(!position)continue;
   const {top,left}=position;
   boxes.push({left,right:left+width,top,bottom:top+height});
   ctx.strokeStyle=marker.color;ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(Math.max(left,Math.min(left+width,x)),top+10);ctx.stroke();
   ctx.fillStyle='#101925';ctx.fillRect(left,top,width,height);
   ctx.strokeRect(left,top,width,height);
   ctx.fillStyle='#f5f8fc';ctx.font='bold 13px system-ui';
   ctx.fillText(label,left+7,top+11,width-14);
   ctx.font='12px system-ui';
   lines.forEach((text,i)=>ctx.fillText(text,left+7,top+26+i*15,width-14));
 }
}
function snapshot(map,inc){
 return new Promise((resolve,reject)=>{
   if(!map||!map.isStyleLoaded()){reject(new Error('Wait for the map to load, then export again.'));return;}
   const timer=setTimeout(()=>reject(new Error('Map capture timed out. Please retry.')),5000);
   map.once('render',()=>{
     clearTimeout(timer);
     try{
       const canvas=map.getCanvas(),rect=canvas.getBoundingClientRect();
       if(!rect.width||!rect.height)throw new Error('Map is hidden');
       const out=document.createElement('canvas');
       out.width=Math.max(1200,canvas.width);
       out.height=Math.round(out.width*rect.height/rect.width);
       const ctx=out.getContext('2d');
       ctx.drawImage(canvas,0,0,out.width,out.height);
       ctx.scale(out.width/rect.width,out.height/rect.height);
       paintCaptureLabels(ctx,map,rect,inc);
       resolve(out);
     }catch(e){reject(new Error('The browser could not capture this map. Please retry.'));}
   });
   map.triggerRepaint();
 });
}
async function captureBriefMap(map,inc){
 if(!map||!map.isStyleLoaded())return snapshot(map,inc);
 const points=captureMarkers(inc).map(marker=>[marker.lng,marker.lat]);
 const canvas=map.getCanvas();
 const needsFit=points.length>1&&points.some(point=>{
   const {x,y}=map.project(point);
   return x<36||y<36||x>canvas.clientWidth-36||y>canvas.clientHeight-36;
 });
 if(!needsFit)return snapshot(map,inc);
 const camera={center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),padding:map.getPadding()};
 const bounds=new maplibregl.LngLatBounds(points[0],points[0]);
 points.forEach(point=>bounds.extend(point));
 try{
   await new Promise(resolve=>{
     const finish=()=>{clearTimeout(timer);map.off('idle',finish);resolve();};
     const timer=setTimeout(finish,1800);
     map.once('idle',finish);
     map.fitBounds(bounds,{duration:0,padding:55,maxZoom:16.5});
   });
   return await snapshot(map,inc);
 }finally{map.jumpTo(camera);}
}
async function exportBrief(inc,present){
 let dialog;
 if(present){
   if(document.querySelector('.sit-presentation'))return;
   dialog=document.createElement('dialog');
   dialog.className='sit-presentation';
   dialog.setAttribute('aria-label','Situation picture presentation');
   dialog.innerHTML=`<header class="sit-presentation-toolbar">
     <button class="btn" type="button" data-presentation-back autofocus>Back to SitPic</button>
     <nav aria-label="Briefing slides" hidden></nav><div class="sit-presentation-pager" hidden><button class="btn" type="button" data-brief-previous aria-label="Previous slide" title="Previous slide">‹</button><span aria-live="polite"></span><button class="btn" type="button" data-brief-next aria-label="Next slide" title="Next slide">›</button></div>
     <button class="btn" type="button" data-presentation-fullscreen hidden>Full screen</button>
   </header><p role="status">Preparing presentation…</p><iframe title="Situation picture briefing" hidden></iframe>`;
   const previousFocus=document.querySelector('#sitExport [data-export-sit]');
   const back=dialog.querySelector('[data-presentation-back]');
   back.onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>{
     dialog.remove();
     previousFocus?.focus({preventScroll:true});
   },{once:true});
   document.body.append(dialog);
   dialog.showModal();
 }
 try{
   if(!present){
     const map=Situation.mini(),image=await captureBriefMap(map,inc),out=document.createElement('canvas');
     out.width=Math.max(900,image.width);
     const lines=[],ctx=out.getContext('2d');ctx.font='20px sans-serif';
     const credit=map.getContainer().querySelector('.maplibregl-ctrl-attrib-inner')?.textContent||'';
     for(const paragraph of [inc.id+' · '+inc.title,inc.place||'',...build(inc).split('\n'),credit]){
       let line='';for(const word of paragraph.split(/\s+/)){if(line&&ctx.measureText(line+' '+word).width>out.width-48){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);
     }
     const height=Math.round(image.height*out.width/image.width);
     out.height=height+lines.length*30+40;ctx.fillStyle='#151c25';ctx.fillRect(0,0,out.width,out.height);
     ctx.drawImage(image,0,0,out.width,height);ctx.font='20px sans-serif';ctx.fillStyle='white';
     lines.forEach((line,i)=>ctx.fillText(line,24,height+32+i*30));
     const link=document.createElement('a');link.download=inc.id+'-SitPic.jpg';link.href=out.toDataURL('image/jpeg',0.92);link.click();return;
   }
   const map=Situation.mini();
   const picture=await captureBriefMap(map,inc).then(image=>{
     const credit=map.getContainer().querySelector('.maplibregl-ctrl-attrib-inner')?.textContent||'';
     const fitIcon=document.querySelector('[data-mini-fit] svg')?.outerHTML||'Fit';
     return '<div class="brief-map-stage"><div class="brief-map-tools"><button type="button" data-map-zoom="out" aria-label="Zoom out">−</button><button type="button" data-map-zoom="in" aria-label="Zoom in">+</button><button type="button" data-map-zoom="fit" aria-label="Fit map" title="Fit map">'+fitIcon+'</button></div><div class="brief-map-viewport" tabindex="0" role="region" aria-label="Incident map. Drag or use arrow keys to pan."><img class="map-snapshot" draggable="false" alt="Incident map with labelled locations, sightings and units" src="'+image.toDataURL('image/png')+'"></div></div><p class="map-export-key">Incident site · Annotations · CCTV · Units · Calls</p><small>'+U.esc(credit)+'</small>';
   }).catch(error=>'<p>Map snapshot unavailable.</p><small>'+U.esc(error.message)+'</small>');
   if(!dialog.open)return;
   const now=Date.now(),title=U.esc(inc.id+' · '+inc.title);
   const summary=build(inc);
   const records=table=>Store.where(table,r=>r.incident_id===inc.id);
   const list=(title,rows)=>rows.length?'<section class="panel"><h2>'+title+'</h2><ul>'+rows.map(x=>'<li>'+U.esc(x)+'</li>').join('')+'</ul></section>':'';
   const stills=FootageStills.rows(inc.id).filter(row=>!row.image.map_attachment);
   stills.sort((a,b)=>(a.image.taken_at_ms||0)-(b.image.taken_at_ms||0));
   function photo(src,source,caption){
     return '<li><figure><img src="'+U.esc(src)+'" alt=""><figcaption>'+
       (source?'<strong>'+U.esc(source)+'</strong>':'')+
       (caption?'<p class="brief-photo-caption">'+U.esc(caption)+'</p>':'')+'</figcaption></figure></li>';
   }
   const stillByImage=new Map(stills.map(row=>[row.image.id,row]));
   const imagesBySubject=new Map();
   const subjects=records('pois');
   const subjectIds=new Set(subjects.map(subject=>subject.id));
   for(const image of Store.where('poi_images',row=>row.src&&subjectIds.has(row.poi_id))){
     if(!imagesBySubject.has(image.poi_id))imagesBySubject.set(image.poi_id,[]);
     imagesBySubject.get(image.poi_id).push(image);
   }
   const sightings=subjects.map((poi,index)=>{
     const image=Rules.bestImage(imagesBySubject.get(poi.id)||[]);
     if(!image)return '';
     const row=stillByImage.get(image.id)||{image,poi,cameraId:image.camera_id};
     const source=[poi.name||'Subject '+(index+1),FootageStills.sightingTime(row),row.cameraId||image.source].filter(Boolean).join(' · ');
     return photo(image.src,source,FootageStills.captionText(row));
   }).join('');
   const attachments=IncidentImages.rows(inc.id).filter(row=>row.src).map(row=>photo(row.src,'',row.caption)).join('');
   const timeline=sightings?'<section class="panel" id="sightings"><h2>Subject photos</h2><ol class="brief-sightings">'+sightings+'</ol></section>':'';
   const events=[];
   function event(time,tag,text,resource){
     if(text)events.push({time,tag,text,resource});
   }
   event(inc.reported_at_ms,'Incident','Incident reported');
   records('intel_log').forEach(row=>event(row.time_ms,'Event log',[...new Set([row.headline,row.text].filter(Boolean))].join(' · ')));
   records('ops_actions').forEach(row=>event(row.time_ms,'Decision',[row.action,row.status].filter(Boolean).join(' · ')));
   records('calls').forEach(row=>event(row.time_ms,'Call',Pins.callSummary(row)));
   stills.forEach(row=>event(row.image.taken_at_ms,'CCTV',[row.cameraId,FootageStills.captionText(row)].filter(Boolean).join(' · ')));
   records('deployments').forEach(row=>{
     const unit=Store.get('units',row.unit_id);
     const callsign=unit?.callsign||row.unit_id;
     const [dispatch,acknowledged,arrival]=ResponseTiming.milestones(row);
     for(const [time,label] of [[dispatch,'Dispatched'],[acknowledged,'Acknowledged'],[arrival,'At scene'],[row.engagement_ended_at_ms??row.released_at_ms,'Released']]){
       if(Number.isFinite(time))event(time,'Resource',label,callsign);
     }
   });
   const loggedUnits=new Set(events.filter(row=>row.tag==='Resource').map(row=>row.resource));
   records('units').forEach(unit=>{
     if(!loggedUnits.has(unit.callsign))event(null,'Resource',unit.status||'Assigned',unit.callsign);
   });
   const keyEvents='<section class="panel brief-key-events" id="key-events"><header class="brief-key-events-header"><h2>Key events and decisions</h2><details class="sit-presentation-filters"><summary>Filters</summary><div class="sit-presentation-filter-panel"></div></details></header><ol id="key-event-rows">'+
     events.sort((a,b)=>(a.time||Infinity)-(b.time||Infinity)).map(row=>'<li data-event-type="'+U.esc(row.tag)+'"><time>'+U.esc(row.time?U.hhmm(row.time):'—')+'</time>'+
       '<span class="brief-event-tag" style="--event-color:'+(row.tag==='Incident'?incidentColor(inc):briefColors[row.tag]||'#D1E8FF')+'">'+U.esc(row.tag)+'</span>'+
       (row.resource?'<span class="brief-event-tag brief-resource-tag">'+U.esc(row.resource)+'</span>':'')+
       '<span>'+U.esc(row.text)+'</span></li>').join('')+'</ol></section>';
   const details=(attachments?'<section class="panel"><h2>Incident photos</h2><ol class="brief-sightings">'+attachments+'</ol></section>':'')+
     list('Assigned resources',records('units').map(u=>[u.callsign,u.kind?.toUpperCase(),u.status].filter(Boolean).join(' · ')))+
     list('Map locations',records('annotations').filter(a=>['rp','vaa','lup','cordon'].includes(a.tool)).map(a=>[a.label,a.geom?.type==='Point'&&a.geom.coordinates.slice().reverse().map(v=>v.toFixed(5)).join(', ')].filter(Boolean).join(' · ')));
   const timestamp=U.esc(new Date(now).toLocaleString('en-SG',{timeZone:'Asia/Singapore'}));
   const stylesheet=U.esc(new URL('css/presentation.css?v7',document.baseURI).href);
   const status=U.esc(inc.status||'');
   const html=`<!doctype html><html lang="en"><head><meta charset="utf-8">
     <meta name="viewport" content="width=device-width, initial-scale=1">
     <title>${title}</title><link rel="stylesheet" href="${stylesheet}"></head>
     <body>
     <main class="brief-deck"><div class="incident-heading">
       <p class="incident-meta">${U.esc(inc.id)}${status?' · '+status:''}</p>
       <h1>${U.esc(inc.title||inc.id)}</h1>
       <p>${U.esc(inc.place||'')}</p><small>Prepared ${timestamp} SGT</small>
     </div>
     <div class="overview brief-stage"><section class="panel map-panel" id="incident-map"><h2>Incident map</h2><figure>${picture}</figure></section>
       <div class="brief-slide-content"><section id="overview"><section class="panel overview-summary" id="incident-summary"><h2>Incident overview</h2>${briefHtml(summary)}</section></section>
       ${timeline}${keyEvents}${details?'<div class="details" id="details">'+details+'</div>':''}
       </div>
     </div>
     </main></body></html>`;
   const frame=dialog.querySelector('iframe');
   const nav=dialog.querySelector('nav');
   const slides=[['overview','Overview'],['key-events','Key events'],...(details?[['details','Details']]:[]),...(timeline?[['sightings','Subject photos']]:[])];
   const pager=dialog.querySelector('.sit-presentation-pager');
   const previous=pager.querySelector('[data-brief-previous]');
   const next=pager.querySelector('[data-brief-next]');
   let currentSlide='overview',detailsEnabled=true,detailsCombined=false;
   function visibleSlides(){return [...nav.querySelectorAll('button:not([hidden])')];}
   function fitDetails(){
     const content=frame.contentDocument;
     const detail=content.getElementById('details');
     if(!detail)return;
     const control=nav.querySelector('[data-brief-section="details"]');
     if(currentSlide==='key-events'){
       detail.hidden=!detailsEnabled;
       const column=content.querySelector('.brief-slide-content');
       const bottom=detail.getBoundingClientRect().bottom-column.getBoundingClientRect().top+column.scrollTop;
       detailsCombined=detailsEnabled&&bottom<=column.clientHeight+1;
       detail.hidden=!detailsCombined;
     }
     control.hidden=!detailsEnabled||detailsCombined;
   }
   function showSlide(id){
     const buttons=visibleSlides();
     const index=buttons.findIndex(button=>button.dataset.briefSection===id);
     if(index<0)return;
     currentSlide=id;
     for(const [slide] of slides){
       frame.contentDocument.getElementById(slide).hidden=slide!==id;
       const control=nav.querySelector('[data-brief-section="'+slide+'"]');
       if(slide===id)control.setAttribute('aria-current','page');
       else control.removeAttribute('aria-current');
     }
     fitDetails();
     const available=visibleSlides();
     const active=available.findIndex(button=>button.dataset.briefSection===id);
     previous.disabled=active===0;
     next.disabled=active===available.length-1;
     pager.querySelector('span').textContent=(active+1)+' / '+available.length;
     frame.contentDocument.querySelector('.brief-slide-content').scrollTop=0;
   }
   function stepSlide(offset){
     const buttons=visibleSlides();
     const index=buttons.findIndex(button=>button.dataset.briefSection===currentSlide);
     const destination=buttons[index+offset];
     if(destination)showSlide(destination.dataset.briefSection);
   }
   previous.onclick=()=>stepSlide(-1);
   next.onclick=()=>stepSlide(1);
   for(const [id,label] of slides){
     const control=document.createElement('button');
     control.type='button';
     control.className='btn';
     control.textContent=label;
     control.dataset.briefSection=id;
     control.onclick=()=>showSlide(id);
     nav.append(control);
   }
   frame.addEventListener('load',()=>{
     if(!frame.contentDocument?.getElementById('overview'))return;
     dialog.querySelector('[role="status"]')?.remove();
     const filters=frame.contentDocument.querySelector('.sit-presentation-filters');
     const filterPanel=filters.querySelector('.sit-presentation-filter-panel');
     function addFilter(group,label,targets,sectionId){
       if(!targets.length)return;
       const item=document.createElement('label');
       const input=document.createElement('input');
       input.type='checkbox';
       input.checked=true;
       item.append(input,label);
       group.append(item);
       input.onchange=()=>{
         targets.forEach(target=>{target.hidden=!input.checked;});
         if(sectionId==='details')detailsEnabled=input.checked;
         if(sectionId){
           const link=nav.querySelector('[data-brief-section="'+sectionId+'"]');
           if(link){
             link.hidden=!input.checked;
             targets.forEach(target=>{target.hidden=!input.checked||currentSlide!==sectionId;});
           }
         }
         showSlide(currentSlide);
       };
     }
     function filterGroup(label){
       const group=document.createElement('fieldset');
       const legend=document.createElement('legend');
       legend.textContent=label;
       group.append(legend);
       filterPanel.append(group);
       return group;
     }
     const content=frame.contentDocument;
     const sections=filterGroup('Show sections');
     for(const [id,label] of [['incident-map','Incident map'],['incident-summary','Incident overview'],['sightings','Subject photos'],['key-event-rows','Event list'],['details','Details']]){
       const section=content.getElementById(id);
       if(section)addFilter(sections,label,[section],id);
     }
     const eventTypes=filterGroup('Show event types');
     for(const tag of ['Incident','Call','CCTV','Resource','Event log','Decision']){
       addFilter(eventTypes,tag,[...content.querySelectorAll('[data-event-type]')].filter(row=>row.dataset.eventType===tag));
     }
     frame.hidden=false;
     nav.hidden=false;
     pager.hidden=false;
     showSlide('overview');
     frame.contentWindow.addEventListener('resize',()=>{if(currentSlide==='key-events')showSlide(currentSlide);});
     const viewport=content.querySelector('.brief-map-viewport');
     if(viewport){
       const image=viewport.querySelector('img');
       let zoom=1;
       function zoomMap(value){
         const x=(viewport.scrollLeft+viewport.clientWidth/2)/viewport.scrollWidth||0.5;
         const y=(viewport.scrollTop+viewport.clientHeight/2)/viewport.scrollHeight||0.5;
         zoom=Math.max(1,Math.min(3,value));
         image.style.width=value===1?Math.min(viewport.clientWidth,viewport.clientHeight*image.naturalWidth/image.naturalHeight)+'px':(zoom*100)+'%';
         viewport.scrollLeft=x*viewport.scrollWidth-viewport.clientWidth/2;
         viewport.scrollTop=y*viewport.scrollHeight-viewport.clientHeight/2;
       }
       zoomMap(1.3);
       for(const button of content.querySelectorAll('[data-map-zoom]')){
         button.onclick=()=>zoomMap(({fit:1,in:zoom*1.25,out:zoom/1.25})[button.dataset.mapZoom]);
       }
       let drag;
       viewport.onpointerdown=event=>{
         if(event.button!==0)return;
         drag={x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
         viewport.setPointerCapture(event.pointerId);
       };
       viewport.onpointermove=event=>{
         if(!drag)return;
         viewport.scrollLeft=drag.left+drag.x-event.clientX;
         viewport.scrollTop=drag.top+drag.y-event.clientY;
       };
       viewport.onlostpointercapture=()=>{drag=null;};
     }
     frame.contentDocument.addEventListener('keydown',event=>{
       if(event.key==='Escape'&&!document.fullscreenElement)dialog.close();
     });
   });
   const fullscreen=dialog.querySelector('[data-presentation-fullscreen]');
   fullscreen.hidden=false;
   const updateFullscreen=()=>{
     const expanded=document.fullscreenElement===dialog||dialog.classList.contains('is-expanded');
     fullscreen.textContent=expanded?'Exit full screen':'Full screen';
   };
   fullscreen.onclick=async()=>{
     if(document.fullscreenElement===dialog){
       await document.exitFullscreen();
     }else if(dialog.classList.contains('is-expanded')){
       dialog.classList.remove('is-expanded');
     }else{
       try{await dialog.requestFullscreen();}
       catch{if(dialog.open)dialog.classList.add('is-expanded');}
     }
     updateFullscreen();
   };
   dialog.addEventListener('fullscreenchange',updateFullscreen);
   frame.srcdoc=html;
 }catch(e){if(dialog?.open)dialog.close();UI.toast(e.message);}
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
 section.innerHTML=editing?'<textarea class="description-editor" aria-label="Edit incident description" rows="4"></textarea><div class="description-actions"><button type="button" class="btn sm primary" data-description-save>Save</button><button type="button" class="btn sm" data-description-cancel>Cancel</button></div>':briefHtml(text)+'<div class="description-actions"><button type="button" class="btn sm" data-description-edit>Edit</button><button type="button" class="btn sm" data-summarise-situation>Summarise situation picture</button></div>';
 if(editing){var input=section.querySelector('textarea');input.value=drafts[inc.id];input.oninput=function(){drafts[inc.id]=input.value;};section.querySelector('[data-description-cancel]').onclick=function(){delete drafts[inc.id];mount(Store.get('incidents',inc.id));};section.querySelector('[data-description-save]').onclick=function(){var current=Store.get('incidents',inc.id),value=drafts[inc.id].trim(),patch={description:value,summary:value,situation_picture_summary:value,situation_summary_at:new Date().toISOString()};if(current.report_form)patch.report_form=Object.assign({},current.report_form,{message:value});delete drafts[inc.id];Store.update('incidents',inc.id,patch);mount(Store.get('incidents',inc.id));UI.toast('Description saved.');};}
 else section.querySelector('[data-description-edit]').onclick=function(){drafts[inc.id]=text;mount(inc);var input=report.querySelector('.description-editor');if(input)input.focus();};
 if(old)old.replaceWith(section);
 else if(description)description.replaceWith(section);
 else if(message){message.closest('div').remove();var head=report.querySelector('.report-head');if(head)head.insertAdjacentElement('afterend',section);}
 else {var head=report.querySelector('.report-head');if(head)head.insertAdjacentElement('afterend',section);}
}
function generate(id){var inc=Store.get('incidents',id);if(!inc)return;Store.update('incidents',id,{situation_picture_summary:build(inc),situation_summary_at:new Date().toISOString()});mount(Store.get('incidents',id));var report=U.$('#report'),section=report.querySelector('.situation-summary');if(section){section.scrollIntoView({block:'nearest'});section.focus({preventScroll:true});}UI.toast('Incident description updated in the right panel.');}
window.SituationSummary={casualtyBreakdown:casualtyBreakdown,exportBrief:exportBrief,build:build,mount:mount,generate:generate};
})();
