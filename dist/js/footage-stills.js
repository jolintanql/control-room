/* Geographic footage still markers. Reference photos are excluded. */
(function(){
 'use strict';
 var esc=U.esc;
 function rows(incidentId){
  return Store.all('poi_images').map(function(img){
   var seed=(window.SEED.poi_images||[]).filter(function(s){return s.id===img.id;})[0]||{};
   var lat=img.map_lat==null?seed.map_lat:img.map_lat, lng=img.map_lng==null?seed.map_lng:img.map_lng;
   lat=typeof lat==='string'&&lat.trim()?Number(lat):lat;lng=typeof lng==='string'&&lng.trim()?Number(lng):lng;
   var poi=Store.get('pois',img.poi_id);
   if(!poi||!img.src||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||incidentId&&poi.incident_id!==incidentId)return null;
   return {image:img,poi:poi,lat:lat,lng:lng,demo:img.map_location_demo==null?!!seed.map_location_demo:!!img.map_location_demo};
  }).filter(Boolean);
 }
 function noteKey(r){return 'footageNote.'+r.image.id;}
 function noteValue(r){
  var key=noteKey(r),migration='footageNote.description.v185.'+r.image.id;
  var value=U.lsGet(key,'');
  if(!U.lsGet(migration,false)){
   var description=r.image.description||'';
   if(description&&value.indexOf(description)!==0)value=description+(value.trim()?'\n\n'+value:'');
   U.lsSet(key,value);U.lsSet(migration,true);
  }
  return value;
 }
 function noteHtml(r,compact){
  var value=compact?U.lsGet(noteKey(r),''):noteValue(r),empty=!value.trim();
  var input='<textarea class="footage-note" data-footage-note="'+esc(r.image.id)+'" rows="2" aria-label="Notes for '+esc(r.poi.id)+' footage still" placeholder="Add text…"'+(compact&&empty?' hidden':'')+'>'+esc(value)+'</textarea>';
  var remove='<button type="button" class="footage-note-remove"'+(empty?' hidden':'')+'>Remove note</button>';
  return compact?'<span class="footage-note-wrap"><button type="button" class="footage-note-toggle" aria-expanded="'+(!empty)+'"'+(!empty?' hidden':'')+'>Add note</button>'+input+remove+'</span>':'<span class="footage-note-editor">'+input+remove+'</span>';
 }
 function fitNote(input){
  if(input.hidden||!input.isConnected)return;
  input.style.height='auto';
  input.style.height=(input.scrollHeight+2)+'px';
 }
 function syncNote(input){
  var wrap=input.closest('.footage-note-wrap,.footage-note-editor');if(!wrap)return;
  var editing=document.activeElement===input,empty=!input.value.trim(),button=wrap.querySelector('.footage-note-toggle'),remove=wrap.querySelector('.footage-note-remove');
  if(button){input.hidden=empty&&!editing;button.hidden=!input.hidden;button.setAttribute('aria-expanded',String(!input.hidden));}
  if(remove)remove.hidden=empty;
  fitNote(input);
 }
 function saveNote(input,r){
  U.lsSet(noteKey(r),input.value);
  U.lsSet('footageNote.description.v185.'+r.image.id,true);
  document.querySelectorAll('[data-footage-note]').forEach(function(other){
   if(other.getAttribute('data-footage-note')!==r.image.id)return;
   other.value=input.value;syncNote(other);
  });
 }
 function wireNotes(root,r){
  var input=root.querySelector('[data-footage-note]');if(!input)return;
  requestAnimationFrame(function(){fitNote(input);});
  var wrap=input.closest('.footage-note-wrap'),button=wrap&&wrap.querySelector('.footage-note-toggle');
  if(button){
   ['pointerdown','mousedown','dblclick','keydown'].forEach(function(type){button.addEventListener(type,function(e){e.stopPropagation();});});
   button.addEventListener('click',function(e){e.stopPropagation();input.hidden=false;button.hidden=true;button.setAttribute('aria-expanded','true');input.focus();fitNote(input);});
  }
  var remove=root.querySelector('.footage-note-remove');
  if(remove){
   ['pointerdown','mousedown','dblclick','keydown'].forEach(function(type){remove.addEventListener(type,function(e){e.stopPropagation();});});
   remove.addEventListener('click',function(e){e.stopPropagation();input.value='';input.blur();saveNote(input,r);syncNote(input);});
  }
  ['pointerdown','mousedown','click','dblclick','keydown'].forEach(function(type){input.addEventListener(type,function(e){e.stopPropagation();});});
  input.addEventListener('blur',function(){syncNote(input);});
  input.addEventListener('input',function(){saveNote(input,r);fitNote(input);});
 }
 function fitAllNotes(){document.querySelectorAll('[data-footage-note]').forEach(fitNote);}
 window.addEventListener('resize',fitAllNotes);
 if(document.fonts)document.fonts.ready.then(fitAllNotes);
 function html(r){return '<span class="footage-still-card"><button type="button" class="footage-photo-open" aria-label="Expand '+esc(r.poi.id)+' footage still"><img src="'+esc(r.image.src)+'" alt="'+esc(r.image.caption||'POI footage still')+'"><span>'+esc(r.image.camera_id||r.poi.id)+' · '+esc(U.hhmm(r.image.taken_at_ms))+'</span></button>'+noteHtml(r,true)+'</span>';}
 function relatedClip(r){
  var img=r.image,seed=(window.SEED.poi_images||[]).filter(function(i){return i.id===img.id;})[0]||{};
  var clip=img.footage_clip||img.clip||seed.footage_clip||seed.clip;
  if(clip)return {clip:clip,still:img.src,name:img.footage_name||seed.footage_name||img.source,note:img.footage_note||seed.footage_note,start:Number(img.footage_start_s||seed.footage_start_s)||0};
  var cameraId=img.camera_id||seed.camera_id;
  var camera=cameraId&&(Store.get('traffic_cameras',cameraId)||Store.get('bodycams',cameraId));
  // A shared incident link alone does not establish that the video contains this sighting.
  if(camera&&camera.clip&&Store.listValue(camera.poi_image_ids).indexOf(img.id)>=0)return camera;
  return null;
 }
 function open(r,opts){
  opts=opts||{};
  var player;
  var seed=(window.SEED.poi_images||[]).filter(function(i){return i.id===r.image.id;})[0]||{};
  var popupSrc=r.image.popup_src||seed.popup_src||r.image.src;
  var popupCamera=r.image.popup_camera||seed.popup_camera||r.image.source;
  var clipNote=r.image.footage_note||seed.footage_note;
  var captured=r.image.popup_captured||seed.popup_captured||(U.hhmm(r.image.taken_at_ms)+' · '+r.image.clarity+' clarity');
  var d=UI.dialog({title:opts.newSighting?((r.image.camera_id||'POLCAM')+' · New POI image'):(r.poi.name||('POI · '+r.poi.id)),movable:true,icon:'image',size:'mid',body:'<div class="footage-still-detail footage-compact-detail"><div class="footage-media"><img src="'+esc(popupSrc)+'" alt="'+esc(popupCamera||'Footage still')+'"></div><div class="footage-compact-info"><b>'+esc(popupCamera)+'</b><p>'+esc(captured)+'</p>'+(opts.newSighting?'<p class="sighting-result">'+(opts.bestImproved?'Clearer image received. Main subject still updated.':opts.bestChanged?'New image received with equal clarity. Main subject still updated.':'New still added. Clearest subject image retained.')+'</p>':'')+(clipNote?'<p class="muted">'+esc(clipNote)+'</p>':'')+'<button class="btn primary" data-related-footage>Related camera footage</button><p class="muted" data-footage-message hidden></p></div></div>',onClose:function(){if(player)player.pause();}});
  d.el.classList.add('footage-compact');
  var pane=d.el.querySelector('.footage-compact-info');
  var notes=document.createElement('label');notes.className='footage-note-label';notes.innerHTML='Notes'+noteHtml(r);pane.appendChild(notes);wireNotes(notes,r);
  var button=d.el.querySelector('[data-related-footage]');
  button.onclick=function(){
   if(player)return;
   var cam=relatedClip(r),message=d.el.querySelector('[data-footage-message]');
   if(!cam){message.textContent='No CCTV clip linked to this sighting.';message.hidden=false;return;}
   pane.querySelector('b').textContent=cam.name||popupCamera;
   if(cam.note){message.textContent=cam.note;message.hidden=false;}
   var media=d.el.querySelector('.footage-media');
   media.innerHTML='<video controls playsinline preload="metadata" poster="'+esc(cam.still||r.image.src)+'"><source src="'+esc(cam.clip)+'" type="video/mp4"></video>';
   player=media.querySelector('video');
   player.addEventListener('loadedmetadata',function(){if(cam.start>0&&cam.start<player.duration)player.currentTime=cam.start;});
   player.addEventListener('error',function(){message.textContent='This CCTV clip could not load.';message.hidden=false;});
   player.querySelector('source').addEventListener('error',function(){message.textContent='This CCTV clip could not load.';message.hidden=false;});
   player.play().catch(function(){message.textContent='Press Play to view the CCTV footage.';message.hidden=false;});
   button.textContent='Showing related footage';button.disabled=true;
  };
  return d;
 }
 function openImage(id,opts){var img=Store.get('poi_images',id);if(!img)return null;var poi=Store.get('pois',img.poi_id);if(!poi)return null;return open({image:img,poi:poi},opts);}
 function gl(map,r){var el=document.createElement('div');el.className='footage-still-marker';el.innerHTML=html(r);el.querySelector('.footage-photo-open').title=r.image.source;wireNotes(el,r);el.querySelector('.footage-photo-open').addEventListener('click',function(e){e.stopPropagation();open(r);});return new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([r.lng,r.lat]).addTo(map);}
 function leaflet(r){var m=L.marker([r.lat,r.lng],{zIndexOffset:1100,icon:L.divIcon({className:'footage-still-leaf',html:html(r),iconSize:[160,180],iconAnchor:[80,180]})});m.on('add',function(){var el=m.getElement();wireNotes(el,r);el.querySelector('.footage-photo-open').onclick=function(e){e.stopPropagation();open(r);};L.DomEvent.disableClickPropagation(el);});return m;}
 window.FootageStills={openImage:openImage,rows:rows,gl:gl,leaflet:leaflet};
})();
