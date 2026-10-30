/* Reference-place highlights, independent of editable annotations. */
(function(){
 'use strict';
 var color='#F2D16B';
 function data(){return REF.worshipFootprints||{type:'FeatureCollection',features:[]};}
 function render(map,prefix,visible){
  if(!map||!map.isStyleLoaded())return;
  var fill=prefix+'-fill',line=prefix+'-edge',halo=prefix+'-outline-halo';
  if(!map.getSource(prefix))map.addSource(prefix,{type:'geojson',data:data()});
  if(!map.getLayer(fill))map.addLayer({id:fill,type:'fill',source:prefix,paint:{'fill-color':color,'fill-opacity':0.28}});
  if(!map.getLayer(halo))map.addLayer({id:halo,type:'line',source:prefix,paint:{'line-color':'#FFF2C3','line-width':4,'line-opacity':0.45}});
  if(!map.getLayer(line))map.addLayer({id:line,type:'line',source:prefix,paint:{'line-color':color,'line-width':2.2,'line-opacity':1}});
  [fill,halo,line].forEach(function(id){map.setLayoutProperty(id,'visibility',visible?'visible':'none');});
  var key='_worshipHover'+prefix;
  if(!map[key]){
   var popup=new maplibregl.Popup({closeButton:false,closeOnClick:false,className:'worship-hover',offset:8});
   map[key]=popup;
   map.on('mousemove',fill,function(e){
    if(!e.features||!e.features.length)return;
    var p=e.features[0].properties;
    popup.setLngLat(e.lngLat).setHTML('<b>'+U.esc(p.name)+'</b><br>'+U.esc(p.category)).addTo(map);
   });
   map.on('mouseleave',fill,function(){popup.remove();});
   map.on('movestart',function(){popup.remove();});
  }
  if(!visible&&map[key])map[key].remove();
 }
 window.WorshipLayer={render:render,data:data,color:color};
})();
