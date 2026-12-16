/* Geographic footage still markers. Reference photos are excluded. */
(function(){
 'use strict';
 var esc=U.esc;
 function coordinate(value){return typeof value==='string'&&value.trim()?Number(value):value;}
 function validPoint(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;}
 function rows(incidentId){
  var sightings=Store.all('poi_images').map(function(img){
   var seed=(window.SEED.poi_images||[]).filter(function(s){return s.id===img.id;})[0]||{};
   var lat=coordinate(img.map_lat==null?seed.map_lat:img.map_lat);
   var lng=coordinate(img.map_lng==null?seed.map_lng:img.map_lng);
   var cameraId=img.camera_id||seed.camera_id;
   if(!validPoint(lat,lng)&&cameraId&&!img.sighting_summary&&!seed.sighting_summary){
    var camera=Store.get('traffic_cameras',cameraId)||Store.get('bodycams',cameraId);
    if(camera){lat=coordinate(camera.lat);lng=coordinate(camera.lng);}
   }
   var poi=Store.get('pois',img.poi_id);
   if(!poi||!img.src||(incidentId&&poi.incident_id!==incidentId))return null;
   var atIncident=false;
   if(!validPoint(lat,lng)&&(img.map_at_incident||img.source==='Uploaded POI photo')){
    var incident=Store.get('incidents',poi.incident_id);
    if(Store.validLocation(incident)&&!Store.isIncidentDraft(incident)){
     lat=incident.lat;lng=incident.lng;atIncident=true;
    }
   }
   if(!validPoint(lat,lng))return null;
   return {image:img,poi:poi,cameraId:cameraId,lat:lat,lng:lng,atIncident:atIncident,demo:img.map_location_demo==null?!!seed.map_location_demo:!!img.map_location_demo};
  }).filter(Boolean);
  if(!incidentId)return sightings;
  var attachments=IncidentImages.rows(incidentId).filter(function(row){
   return row.src&&Store.validLocation(row.map_point);
  }).map(function(row){
   var title=row.caption||row.filename||'Attached image';
   return {image:{id:row.id,src:row.src,caption:row.caption||'',source:title,map_attachment:true},
    poi:{id:row.id,name:title},lat:row.map_point.lat,lng:row.map_point.lng};
  });
  return sightings.concat(attachments);
 }
 function labelKey(r, field){return 'sighting.'+field+'.'+r.image.id;}
 function cameraLabel(r){return r.cameraId||r.image.camera_id||(r.image.map_attachment?'Attached image':r.image.source)||'Sighting';}
 function refreshDemoDescription(r,text){
  if(!r.image.simulation || !r.image.sighting_summary || typeof text!=='string')return text;
  return text.replace('Clearer frontal view supports the scripted UDS identification of Daniel Koh. Grey hoodie and dark bag visible.',r.image.description)
   .replace('CAM-03 provides a clearer side profile. UDS comparison identifies Daniel Koh; grey hoodie and dark shoulder bag visible.',r.image.description);
 }
 function attire(r){
  return refreshDemoDescription(r,U.lsGet(labelKey(r,'description'),r.image.description||r.image.observed_outfit||(r.image.source==='Uploaded POI photo'?'':r.image.caption)||''));
 }
 function captionText(r){
  var outfit=U.lsGet(labelKey(r,'outfit'),undefined);
  return refreshDemoDescription(r,U.lsGet(labelKey(r,'caption'),outfit ? SubjectDescription.summary(outfit) : r.image.sighting_summary||r.image.caption||attire(r))||'');
 }
 function photoCaption(r){
  var caption=captionText(r);
  var hidden=U.lsGet(labelKey(r,'captionHidden'),false);
  return '<div class="sighting-photo-caption" data-caption-id="'+esc(r.image.id)+'"><textarea aria-label="Edit photo caption" placeholder="Add caption" rows="1" '+(hidden?'hidden':'')+'>'+esc(caption)+'</textarea><button type="button" class="caption-toggle" title="'+(hidden?'Show':'Hide')+' caption" aria-label="'+(hidden?'Show':'Hide')+' caption" aria-expanded="'+(!hidden)+'">'+(hidden?'+':'−')+'</button></div>';
 }
 function wireCaption(root,r){
  var box=root.querySelector('[data-caption-id]'),field=box.querySelector('textarea'),button=box.querySelector('button');
  function each(action){document.querySelectorAll('[data-caption-id]').forEach(function(other){if(other.dataset.captionId===r.image.id)action(other);});}
  ['click','dblclick','mousedown','pointerdown','touchstart','keydown'].forEach(function(type){box.addEventListener(type,function(e){e.stopPropagation();});});
  field.oninput=function(){
   if(!U.lsSet(labelKey(r,'caption'),field.value)){UI.toast('Could not save the caption.');return;}
   each(function(other){if(other!==box)other.querySelector('textarea').value=field.value;});
   U.emit('sighting:caption',{id:r.image.id,value:field.value});
  };
  button.onclick=function(){
   var hide=!field.hidden;
   if(!U.lsSet(labelKey(r,'captionHidden'),hide)){UI.toast('Could not save caption visibility.');return;}
   each(function(other){
    var toggle=other.querySelector('button');other.querySelector('textarea').hidden=hide;
    toggle.textContent=hide?'+':'−';toggle.title=(hide?'Show':'Hide')+' caption';
    toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-expanded',String(!hide));
   });
  };
 }
 function sightingTime(r){
  var key=labelKey(r,'time');
  var captured=r.image.popup_captured||'';
  var recorded=captured.match(/\b([01]\d|2[0-3]):[0-5]\d\b/);
  var stamp=r.image.taken_at_ms;
  var uploaded=r.image.map_attachment||r.image.map_at_incident||r.image.source==='Uploaded POI photo';
  return U.lsGet(key,recorded?recorded[0]:!uploaded&&Number.isFinite(stamp)?U.hhmm(stamp):'');
 }
 function labelFields(r){
  var id=esc(r.image.id), camera=esc(cameraLabel(r));
  var shirt='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3c-1 3-7 3-8 0Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  return '<div class="sighting-label-fields">' +
   (r.cameraId?'<small class="sighting-camera-id">'+esc(r.cameraId)+'</small>':'') +
   '<input type="text" inputmode="text" maxlength="5" placeholder="HH:MM" title="Singapore time, 24-hour (HH:MM)" data-sighting-time="'+id+'" value="'+esc(sightingTime(r))+'" aria-label="Sighting time for '+camera+' (SGT)">' +
   '<button type="button" class="iconbtn sighting-outfit" data-sighting-outfit="'+id+'" title="Edit outfit" aria-label="Edit outfit for '+camera+'">'+shirt+'</button></div>';
 }
 function wireLabels(root,r){
  var time=root.querySelector('[data-sighting-time]'), shirt=root.querySelector('[data-sighting-outfit]');
  [time,shirt].forEach(function(control){
   ['pointerdown','mousedown','touchstart','click','dblclick','keydown'].forEach(function(type){
    control.addEventListener(type,function(e){e.stopPropagation();});
   });
  });
  time.addEventListener('change',function(){
   var entered=time.value.trim();
   var match=/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(entered);
   if(entered&&!match){time.value=sightingTime(r);UI.toast('Enter a 24-hour time, for example 17:02.');return;}
   time.value=match?match[1].padStart(2,'0')+':'+match[2]:'';
   if(!U.lsSet(labelKey(r,'time'),time.value)){
    time.value=sightingTime(r);
    UI.toast('Could not save the sighting time.');
    return;
   }
   document.querySelectorAll('[data-sighting-time]').forEach(function(other){
    if(other.dataset.sightingTime===r.image.id&&other!==time)other.value=time.value;
   });
   U.emit('sighting:time');
  });
  time.addEventListener('keydown',function(e){if(e.key==='Enter')time.blur();});
  shirt.addEventListener('click',function(){
   var key=labelKey(r,'outfit');
   var description=U.lsGet(key,undefined);
   if(description===undefined)description={notes:attire(r)};
   if(description?.notes)description={...description,notes:refreshDemoDescription(r,description.notes)};
   SubjectDescription.edit(description,shirt,function(saved){
    if(U.lsSet(key,saved)){
     document.querySelectorAll('[data-sighting-outfit]').forEach(function(button){
      if(button.dataset.sightingOutfit!==r.image.id)return;
      var target=button.closest('.footage-still-card,.footage-still-detail');
      var existing=target.querySelector('.sighting-photo-caption');
      if(existing)existing.remove();
      target.querySelector('.footage-photo-open,.footage-media').insertAdjacentHTML('afterend',photoCaption(r));
      wireCaption(target,r);
     });
     return true;
    }
    UI.toast('Could not save the sighting outfit.');
    return false;
   },function(){
    return Array.from(document.querySelectorAll('[data-sighting-outfit]'))
     .find(function(button){return button.dataset.sightingOutfit===r.image.id&&button.getClientRects().length;});
   });
  });
 }
 function html(r){
  return '<div class="footage-still-card"><button type="button" class="footage-photo-open" aria-label="Expand '+esc(cameraLabel(r))+' footage still">' +
   '<img src="'+esc(r.image.src)+'" alt="'+esc(r.image.caption||'Sighting photo')+'"></button>'+photoCaption(r)+labelFields(r)+'</div>';
 }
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
  var popupCamera=r.image.map_attachment?'Attached image':r.image.popup_camera||seed.popup_camera||r.image.source;
  var d=UI.dialog({title:opts.newSighting?((r.image.camera_id||'POLCAM')+' · New POI image'):(r.image.map_attachment?'Attached image':r.poi.name||('POI · '+r.poi.id)),movable:true,icon:'image',size:'mid',body:'<div class="footage-still-detail footage-compact-detail"><div class="footage-media"><img src="'+esc(popupSrc)+'" alt="'+esc(popupCamera||'Footage still')+'"></div><div class="footage-compact-info"><b>'+esc(popupCamera)+'</b>'+(opts.newSighting?'<p class="sighting-result">'+(opts.bestImproved?'Clearer image received. Main subject still updated.':opts.bestChanged?'New image received with equal clarity. Main subject still updated.':'New still added. Clearest subject image retained.')+'</p>':'')+'<button class="btn primary" data-related-footage>Related camera footage</button><p class="muted" data-footage-message hidden></p></div></div>',onClose:function(){if(player)player.pause();}});
  d.el.classList.add('footage-compact');
  var pane=d.el.querySelector('.footage-compact-info');
  var button=d.el.querySelector('[data-related-footage]');
  button.insertAdjacentHTML('beforebegin',labelFields(r));
  d.el.querySelector('.footage-media').insertAdjacentHTML('afterend',photoCaption(r));
  wireCaption(d.el,r);
  wireLabels(pane,r);
  if(window.POIUpdates&&r.image.match_confidence){
   if(POIUpdates.rejected(r.image.id)){
    button.insertAdjacentHTML('beforebegin','<p class="muted">Removed from subject</p>');
   }else{
    var remove=document.createElement('button');remove.className='btn';remove.textContent='Remove from subject';
    remove.onclick=function(){d.close();POIUpdates.reject(r.image.id);UI.toast('Sighting removed from subject.');};
    button.before(remove);
   }
  }
  button.hidden=!!r.image.map_attachment;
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
 function markerContent(el,r){
  var name=cameraLabel(r);
  var key='sighting.collapsed.'+r.image.id, collapsed=U.lsGet(key,false);
  var cardId=U.uid('sighting');
  el.classList.add('footage-still-marker','sighting-marker');
  el.innerHTML='<button type="button" class="sighting-camera-icon pin-wrap" aria-controls="'+cardId+'" title="Show sighting: '+esc(name)+'">'+Pins.html({kind:r.cameraId?'camera':'sighting'})+'</button>'+
   '<div id="'+cardId+'" class="sighting-card-content">'+html(r)+
   '<div class="sighting-card-actions"><button type="button" class="iconbtn sighting-collapse" aria-controls="'+cardId+'" title="Collapse sighting" aria-label="Collapse sighting">'+U.ic('chevD',15)+'</button></div></div>';
  var card=el.querySelector('.sighting-card-content'), icon=el.querySelector('.sighting-camera-icon'), down=el.querySelector('.sighting-collapse');
  var photo=el.querySelector('.footage-photo-open');
  icon.setAttribute('aria-label','Show sighting: '+name);
  photo.title=name;
  photo.addEventListener('click',function(e){e.stopPropagation();open(r);});
  wireCaption(el,r);
  wireLabels(el,r);
  function paint(){
   card.hidden=collapsed;icon.hidden=!collapsed;el.classList.toggle('collapsed',collapsed);
   icon.setAttribute('aria-expanded',String(!collapsed));
   down.setAttribute('aria-expanded',String(!collapsed));
  }
  function toggle(e,next){
   e.stopPropagation();collapsed=next;U.lsSet(key,next);paint();
   (next?icon:down).focus({preventScroll:true});
  }
  icon.onclick=function(e){toggle(e,false);};
  down.onclick=function(e){toggle(e,true);};
  ['click','dblclick','pointerdown','mousedown','touchstart'].forEach(function(type){
   el.addEventListener(type,function(e){e.stopPropagation();});
  });
  paint();
 }
 function gl(map,r){
  var el=document.createElement('div');
  markerContent(el,r);
  return new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([r.lng,r.lat]).addTo(map);
 }
 function leaflet(r){
  var marker=L.marker([r.lat,r.lng],{zIndexOffset:1100,icon:L.divIcon({className:'footage-still-leaf',iconSize:null})});
  marker.on('add',function(){
   var el=marker.getElement(),content=document.createElement('div');
   el.appendChild(content);
   markerContent(content,r);
   var align=function(){el.style.marginLeft=-content.offsetWidth/2+'px';el.style.marginTop=-content.offsetHeight+'px';};
   var observer=new ResizeObserver(align);
   observer.observe(content);align();
   marker.once('remove',function(){observer.disconnect();});
   L.DomEvent.disableClickPropagation(el);
  });
  return marker;
 }
 window.FootageStills={sightingTime:sightingTime,captionText:captionText,openImage:openImage,rows:rows,gl:gl,leaflet:leaflet};
})();
