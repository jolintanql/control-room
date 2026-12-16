/* Uploaded map photos have their own coordinates and captions. */
(function(){
'use strict';
var currentMap=null,markers={},selected=null,z=30;
function clear(){Object.keys(markers).forEach(function(id){markers[id].marker.remove();});markers={};selected=null;}
function render(map,incidentId,visible,isVisible,onMarker){
 if(currentMap!==map){clear();currentMap=map;map.on('remove',clear);}
 var rows=Store.where('annotations',function(a){return a.tool==='image'&&a.scope==='sit'&&a.incident_id===incidentId&&a.geom&&a.geom.type==='Point';}),keep={};
 rows.forEach(function(a){keep[a.id]=true;var item=markers[a.id];
  if(!item){
   var el=document.createElement('article');el.className='map-upload-image';el.tabIndex=0;el.setAttribute('aria-label','Map image. Drag to move; edit caption below.');
   el.innerHTML='<div class="map-image-grip" title="Drag to move"><span>Image</span><button type="button" data-image-remove aria-label="Remove image">×</button></div><img draggable="false" alt="Uploaded map image"><textarea rows="2" aria-label="Image caption" placeholder="Add caption…"></textarea><span class="map-image-status" role="status"></span>';
   var input=el.querySelector('textarea'),img=el.querySelector('img');img.src=a.image_src;input.value=a.label||'';
   var marker=new maplibregl.Marker({element:el,draggable:true,anchor:'bottom'}).setLngLat(a.geom.coordinates).addTo(map);
   item=markers[a.id]={marker:marker,el:el,input:input};
   if(onMarker)onMarker(el,a,marker);
   function front(){U.emit('annotation:image-selected');selected=a.id;Object.keys(markers).forEach(function(id){markers[id].el.classList.toggle('annotation-selected',id===a.id);});el.style.zIndex=++z;}
   el.addEventListener('pointerdown',front);el.addEventListener('focusin',front);
   ['click','dblclick'].forEach(function(name){el.addEventListener(name,function(e){e.stopPropagation();});});
   ['pointerdown','mousedown','touchstart','keydown'].forEach(function(name){input.addEventListener(name,function(e){e.stopPropagation();});});
   input.addEventListener('input',function(){Store.update('annotations',a.id,{label:input.value});});
   var remove=el.querySelector('[data-image-remove]');['pointerdown','mousedown','touchstart'].forEach(function(name){remove.addEventListener(name,function(e){e.stopPropagation();});});
   remove.onclick=function(e){e.stopPropagation();Store.remove('annotations',a.id);};
   marker.on('dragstart',front);marker.on('dragend',function(){var p=marker.getLngLat();Store.update('annotations',a.id,{geom:{type:'Point',coordinates:[p.lng,p.lat]}});});
   el.addEventListener('keydown',function(e){if(e.target===el&&(e.key==='Backspace'||e.key==='Delete')){e.preventDefault();e.stopPropagation();Store.remove('annotations',a.id);}});
  }
  item.el.style.display=visible&&(!isVisible||isVisible(a))?'':'none';
  if(document.activeElement!==item.input&&item.input.value!==(a.label||''))item.input.value=a.label||'';
  if(!item.marker.isDragging||!item.marker.isDragging())item.marker.setLngLat(a.geom.coordinates);
 });
 Object.keys(markers).forEach(function(id){if(!keep[id]){markers[id].marker.remove();delete markers[id];}});
}
U.on('annotation:shape-selected',function(){selected=null;Object.keys(markers).forEach(function(id){markers[id].el.classList.remove('annotation-selected');});});
window.ImageAnnotations={render:render};
})();
