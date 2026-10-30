/* Uploaded map photos have their own coordinates and captions. */
(function(){
'use strict';
var currentMap=null,markers={},selected=null,z=30;
function clear(){Object.keys(markers).forEach(function(id){markers[id].marker.remove();});markers={};selected=null;}
function render(map,incidentId,visible){
 if(currentMap!==map){clear();currentMap=map;map.on('remove',clear);}
 var rows=Store.where('annotations',function(a){return a.tool==='image'&&a.scope==='sit'&&a.incident_id===incidentId&&a.geom&&a.geom.type==='Point';}),keep={};
 rows.forEach(function(a){keep[a.id]=true;var item=markers[a.id];
  if(!item){
   var el=document.createElement('article');el.className='map-upload-image';el.tabIndex=0;el.setAttribute('aria-label','Map image. Drag to move; edit caption below.');
   el.innerHTML='<div class="map-image-grip" title="Drag to move"><span>Image</span><button type="button" data-image-remove aria-label="Remove image">×</button></div><img draggable="false" alt="Uploaded map image"><textarea rows="2" aria-label="Image caption" placeholder="Add caption…"></textarea><span class="map-image-status" role="status"></span>';
   var input=el.querySelector('textarea'),img=el.querySelector('img');img.src=a.image_src;input.value=a.label||'';
   var marker=new maplibregl.Marker({element:el,draggable:true,anchor:'bottom'}).setLngLat(a.geom.coordinates).addTo(map);
   item=markers[a.id]={marker:marker,el:el,input:input};
   function front(){U.emit('annotation:image-selected');selected=a.id;Object.keys(markers).forEach(function(id){markers[id].el.classList.toggle('annotation-selected',id===a.id);});el.style.zIndex=++z;}
   el.addEventListener('pointerdown',front);el.addEventListener('focusin',front);
   ['click','dblclick'].forEach(function(name){el.addEventListener(name,function(e){e.stopPropagation();});});
   ['pointerdown','mousedown','touchstart','keydown'].forEach(function(name){input.addEventListener(name,function(e){e.stopPropagation();});});
   input.addEventListener('input',function(){Store.update('annotations',a.id,{label:input.value});});
   var remove=el.querySelector('[data-image-remove]');['pointerdown','mousedown','touchstart'].forEach(function(name){remove.addEventListener(name,function(e){e.stopPropagation();});});
   remove.onclick=function(e){e.stopPropagation();Store.remove('annotations',a.id);render(map,incidentId,visible);};
   marker.on('dragstart',front);marker.on('dragend',function(){var p=marker.getLngLat();Store.update('annotations',a.id,{geom:{type:'Point',coordinates:[p.lng,p.lat]}});});
   el.addEventListener('keydown',function(e){if(e.target===el&&(e.key==='Backspace'||e.key==='Delete')){e.preventDefault();e.stopPropagation();Store.remove('annotations',a.id);render(map,incidentId,visible);}});
  }
  item.el.style.display=visible?'':'none';
  if(document.activeElement!==item.input&&item.input.value!==(a.label||''))item.input.value=a.label||'';
  if(!item.marker.isDragging||!item.marker.isDragging())item.marker.setLngLat(a.geom.coordinates);
 });
 Object.keys(markers).forEach(function(id){if(!keep[id]){markers[id].marker.remove();delete markers[id];}});
}
function add(id,src,map,caption){
 var inc=Store.get('incidents',id);if(!inc)throw new Error('Open an incident first.');
 var p=map.getCenter();
 // Keep an otherwise blank incident's annotations across reloads.
 if(id==='INC-0423'&&!inc.report_form)Store.update('incidents',id,{report_form:{}});
 var row=Store.insert('annotations',{id:U.uid('IMG'),tool:'image',scope:'sit',incident_id:id,image_src:src,label:caption||'',geom:{type:'Point',coordinates:[p.lng,p.lat]},created_at:new Date().toISOString(),protected:false});
 render(map,id,true);return row;
}
function open(id,map,onSave){
 var src=null,loading=false,d=UI.dialog({title:'Upload map image',icon:'image',size:'mid',body:'<label class="incident-form-field">Image<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" data-map-image-file></label><p data-map-image-error role="status"></p><img data-map-image-preview hidden style="max-width:100%;max-height:240px;object-fit:contain"><label class="incident-form-field">Caption<textarea data-map-image-caption rows="2" placeholder="Add caption…"></textarea></label>',foot:'<button class="btn" data-map-image-cancel>Cancel</button><button class="btn primary" data-map-image-add disabled>Add to map</button>'});
 var button=d.el.querySelector('[data-map-image-add]'),error=d.el.querySelector('[data-map-image-error]');
 d.el.querySelector('[data-map-image-cancel]').onclick=function(){d.close();};
 d.el.querySelector('[data-map-image-file]').onchange=async function(e){loading=true;button.disabled=true;try{src=await PoiUpload.read(e.target.files[0]);var preview=d.el.querySelector('[data-map-image-preview]');preview.src=src;preview.hidden=false;error.textContent='';}catch(err){src=null;error.textContent=err.message;}finally{loading=false;button.disabled=!src;}};
 button.onclick=function(){if(loading||!src)return;try{var row=add(id,src,map,d.el.querySelector('[data-map-image-caption]').value);if(onSave)onSave(row);d.close();UI.toast('Image added. Drag to move; edit the caption below it.');}catch(e){error.textContent=e.message;}};
}
U.on('annotation:shape-selected',function(){selected=null;Object.keys(markers).forEach(function(id){markers[id].el.classList.remove('annotation-selected');});});
window.ImageAnnotations={render:render,open:open,add:add};
})();
