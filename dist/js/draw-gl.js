/* Native geographic drawing for MapLibre. All saved geometry is GeoJSON [lng, lat].
   Preview, saved shapes and markers are anchored by the active map engine. */
(function () {
  'use strict';
  function attach(map, opts) {
    opts = opts || {};
    var selectedId=null,editor=null;
    var active = null, points = [], mouse = null, free = false, preview = null;
    var sourceId = opts.sourceId || 'drawing-preview';
    var ovalDrag=Draw.dragOval(map,'gl',function(){return active;},enabled,save);
    var tools = {}; Draw.TOOLS.forEach(function (t) { tools[t.id] = t; });
    function enabled() { return !opts.isActive || opts.isActive(); }
    function visible(a) { return !opts.isVisible || opts.isVisible(a); }
    function incidentId() { return typeof opts.incidentId === 'function' ? opts.incidentId() : opts.incidentId; }
    function hint(text) { if (opts.hintEl) { opts.hintEl.hidden = !text; opts.hintEl.textContent = text || ''; } }
    function buttons() { if (opts.toolbar) U.$$('[data-tool]', opts.toolbar).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === active); }); }
    function position(e) {
      // Use the actual pointer in this map's container, never a different map's camera.
      var p = e.point;
      if (e.originalEvent && e.originalEvent.clientX != null) {
        var box = map.getCanvas().getBoundingClientRect();
        p = [e.originalEvent.clientX - box.left, e.originalEvent.clientY - box.top];
      }
      var ll = map.unproject(p);
      return [ll.lng, ll.lat];
    }
    function distance(a, b) {
      var rad = Math.PI / 180, dlat = (b[1] - a[1]) * rad, dlng = (b[0] - a[0]) * rad;
      var h = Math.sin(dlat/2) ** 2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dlng/2) ** 2;
      return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0,1-h)));
    }
    function ring(a,b) { return [[a[0],a[1]],[b[0],a[1]],[b[0],b[1]],[a[0],b[1]],[a[0],a[1]]]; }
    function feature(g, c) { return {type:'Feature',properties:{color:c || '#FFB020'},geometry:g}; }
    function paint() {
      preview = preview || {type:'FeatureCollection',features:[]};
      if (!map.isStyleLoaded()) return;
      if (!map.getSource(sourceId)) {
        map.addSource(sourceId,{type:'geojson',data:preview});
        map.addLayer({id:sourceId+'-fill',type:'fill',source:sourceId,filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':['get','color'],'fill-opacity':.12}});
        map.addLayer({id:sourceId+'-line',type:'line',source:sourceId,filter:['all',['!=',['get','arrow_head'],true],['==',['geometry-type'],'Polygon']],paint:{'line-color':['get','color'],'line-width':5,'line-dasharray':[2,2]}});
        Draw.styledLines(map,sourceId,sourceId+'-path');
        map.addLayer({id:sourceId+'-point',type:'circle',source:sourceId,filter:['==',['geometry-type'],'Point'],paint:{'circle-color':['get','color'],'circle-radius':8,'circle-stroke-color':'#fff','circle-stroke-width':['case',['==',['get','selected'],true],2,1]}});
      } else map.getSource(sourceId).setData(preview);
    }
    function showPreview() {
      Draw.updateFinishButton(opts.toolbar,active,points.length);
      var t = tools[active], feats = [], all = points.slice();
      if (mouse && !free) all.push(mouse);
      if (t) {
        if (t.kind === 'circle' && all.length >= 2) feats = Draw.toGeoJSON([{id:'preview',tool:'cordon',geom:{type:'Point',coordinates:all[0]},radius:distance(all[0],all[all.length-1]),color:Draw.colorFor(active)}]).features;
        else if (t.kind === 'rect' && all.length >= 2) feats.push(feature({type:'Polygon',coordinates:[ring(all[0],all[all.length-1])]},Draw.colorFor(active)));
        else if (t.kind === 'poly' && all.length >= 3) feats.push(feature({type:'Polygon',coordinates:[all.concat([all[0]])]},Draw.colorFor(active)));
        else if (all.length >= 2) {
          var line = feature({type:'LineString',coordinates:all},Draw.colorFor(active));
          line.properties.line_style = Draw.lineStyleFor(active);
          line.properties.stroke_width = Draw.lineWidthFor(active);
          feats.push(line);
        }
        points.forEach(function (p) { feats.push(feature({type:'Point',coordinates:p},Draw.colorFor(active))); });
      }
      if(!active&&selectedId){var selected=Store.get('annotations',selectedId);if(selected&&visible(selected)&&!(selected.form_field&&Draw.isDragPoint(selected.tool)))feats=Draw.renderGeoJSON([selected]).features.map(function(f){f.properties.selected=true;return f;});}
      map.getContainer().querySelectorAll('[data-annotation-id]').forEach(function(el){var chosen=el.getAttribute('data-annotation-id')===selectedId;el.classList.toggle('annotation-selected',chosen);el.setAttribute('aria-selected',String(chosen));});
      preview = {type:'FeatureCollection',features:feats}; paint();
    }
    var syncColor=Draw.wireColor(opts.toolbar,function(){return enabled()?active:null;},function(){return enabled()&&selectedId?Store.get('annotations',selectedId):null;},showPreview,enabled);
    function restoreNavigation() { map.dragPan.enable(); map.doubleClickZoom.enable(); map.getCanvas().style.cursor = ''; }
    function cancel(keepTool) {ovalDrag.cancel();if(editor){var old=editor;editor=null;old.close();} selectedId=null;if(opts.onSelection)opts.onSelection(null);points = []; mouse = null; free = false; if (!keepTool) {active = null; restoreNavigation(); buttons(); syncColor();hint('');} showPreview(); }
    function select(id) {
      selectedId=null;cancel(false); active = id && tools[id] ? id : null; syncColor();buttons();Draw.updateFinishButton(opts.toolbar,active,0);
      if (!active) return;
      map.doubleClickZoom.disable(); if (active === 'freehand'||Draw.isDragPoint(active)) map.dragPan.disable();
      map.getCanvas().style.cursor = active === 'eraser' ? 'not-allowed' : 'crosshair';
      hint(tools[active].name + ': ' + tools[active].hint + ' Esc cancels.');
    }
    function save(tool,g,extra) {
      if (!Draw.validGeometry(g)) return;
      var row = {id:U.uid('ANN'),tool:tool,geom:g,line_style:Draw.lineStyleFor(tool),stroke_width:Draw.lineWidthFor(tool),color:Draw.colorFor(tool),label:tools[tool].name,created_at:new Date().toISOString(),author:'Ops Room',protected:false};
      Object.keys(extra || {}).forEach(function(k){row[k]=extra[k];});
      var id=incidentId(); if (id) row.incident_id=id;row.scope=id?'sit':'map';
      Store.insert('annotations',row);if(window.MapView)MapView.setLayer('markings',true);if(opts.onSave)opts.onSave(row);else UI.toast('Annotation saved. Click it, then Backspace to delete.');
      if(g.type==='Polygon')Draw.labelPolygon(map,'gl',row);
      if(tool==='hazard'){
        cancel(false);
        editor=Draw.labelIncidentLocation(map,'gl',row,function(){editor=null;});
      }
    }
    function finish() {
      var t=tools[active]; if (!t) return;
      if (t.kind === 'poly' && points.length >= 3) save(active,{type:'Polygon',coordinates:[points.concat([points[0]])]});
      else if ((t.kind === 'line' || t.kind === 'free') && points.length >= 2) save(active,{type:'LineString',coordinates:points.slice()});
      else if (t.kind === 'measure' && points.length >= 2) {var d=0;for(var i=1;i<points.length;i++)d+=distance(points[i-1],points[i]);UI.toast('Distance: '+U.fmtDist(d));}
      cancel(false);
    }
    function pickAt(p) {
      var best=null,bestDist=18;
      Store.all('annotations').filter(function(a){return visible(a) && Draw.accepts(a,incidentId()) && Draw.validGeometry(a.geom);}).forEach(function(a){
        var g=a.geom,coords=g.type==='Point'?[g.coordinates]:g.type==='Polygon'?g.coordinates[0]:g.coordinates;
        var projected=coords.map(function(c){return map.project(c);});
        if (a.tool==='cordon') {var c=map.project(g.coordinates),edge=map.project([g.coordinates[0]+(a.radius||50)/(111320*Math.cos(g.coordinates[1]*Math.PI/180)),g.coordinates[1]]);var r=Math.hypot(edge.x-c.x,edge.y-c.y);var d=Math.abs(Math.hypot(p.x-c.x,p.y-c.y)-r);if(d<bestDist){bestDist=d;best=a;}}
        projected.forEach(function(q,i){var d=Math.hypot(q.x-p.x,q.y-p.y);if(i){var prev=projected[i-1],dx=q.x-prev.x,dy=q.y-prev.y,t=Math.max(0,Math.min(1,((p.x-prev.x)*dx+(p.y-prev.y)*dy)/(dx*dx+dy*dy||1)));d=Math.min(d,Math.hypot(p.x-prev.x-t*dx,p.y-prev.y-t*dy));}if(d<bestDist){bestDist=d;best=a;}});
      });
      return best;
    }
    function selectAnnotation(a,coords,showActions){
      if(!enabled()||!a||!visible(a))return;
      U.emit('annotation:shape-selected');cancel(false);selectedId=a.id;syncColor();showPreview();
      if(opts.onSelection&&showActions!==false)opts.onSelection(a,coords||a.geom.coordinates);
      if(a.tool==='hazard'&&showActions!==false)editor=Draw.labelIncidentLocation(map,'gl',a,function(){editor=null;});
      hint(a.protected?'Protected reference shape.':(a.label||a.tool)+': selected. Backspace deletes; Escape deselects.');
    }
    function editLabel(a){
      if(!a||a.protected)return;if(editor)editor.save();selectAnnotation(a,null,false);
      var pin=Array.from(map.getContainer().querySelectorAll('[data-annotation-id]')).filter(function(el){return el.dataset.annotationId===a.id;})[0],label=pin&&pin.querySelector('.pin-name');
      if(!label)return;
      var original=label.textContent,done=false;label.contentEditable='true';label.setAttribute('role','textbox');label.setAttribute('aria-label','Edit annotation label');label.setAttribute('spellcheck','false');label.classList.add('annotation-label-editing');
      function stop(e){e.stopPropagation();}
      ['pointerdown','mousedown','click','dblclick'].forEach(function(type){label.addEventListener(type,stop);});
      function finish(save){if(done)return;done=true;var value=label.textContent.trim();label.contentEditable='false';label.removeAttribute('role');label.classList.remove('annotation-label-editing');label.removeEventListener('blur',blur);label.removeEventListener('keydown',key);label.removeEventListener('paste',paste);['pointerdown','mousedown','click','dblclick'].forEach(function(type){label.removeEventListener(type,stop);});editor=null;label.textContent=save&&value?value:original;if(save&&value&&value!==original){Store.update('annotations',a.id,{label:value});showPreview();}}
      function blur(){finish(true);}function key(e){e.stopPropagation();if(e.key==='Escape'){e.preventDefault();finish(false);}else if(e.key==='Enter'){e.preventDefault();finish(true);}}
      label.addEventListener('blur',blur);label.addEventListener('keydown',key);function paste(e){e.preventDefault();var text=e.clipboardData.getData('text/plain').replace(/[\r\n]+/g,' ');document.execCommand('insertText',false,text);}label.addEventListener('paste',paste);
      editor={save:function(){finish(true);},close:function(){finish(false);}};label.focus();var range=document.createRange();range.selectNodeContents(label);var selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    }
    function erase(a){selectAnnotation(a);}
    function deleteSelected(){var a=selectedId&&Store.get('annotations',selectedId);if(!a)return;if(a.protected){UI.toast('Protected reference shapes cannot be deleted.');return;}selectedId=null;syncColor();if(opts.onSelection)opts.onSelection(null);Store.remove('annotations',a.id);showPreview();hint('');UI.toast('Annotation removed');}
    function hit(e){var rows=Store.all('annotations').filter(function(a){return visible(a)&&Draw.accepts(a,incidentId())&&Draw.validGeometry(a.geom);}),found=null;
      if(map.queryRenderedFeatures){var hits=map.queryRenderedFeatures(e.point);hits.some(function(f){found=rows.filter(function(a){return f.properties&&(f.properties.id===a.id||f.properties.id===a.id+'-head');})[0];return !!found;});}
      return found||pickAt(map.project(position(e)));
    }
    if(opts.onManage)map.on('contextmenu',function(e){
      if(!enabled()||active||e.originalEvent.defaultPrevented)return;
      var a=hit(e);if(!a)return;
      e.preventDefault();e.originalEvent.preventDefault();opts.onManage(a,position(e));
    });
    map.on('click',function(e){
      if(!enabled()||free||active==='freehand')return;
      if(!active||active==='eraser'){var a=hit(e);if(a)selectAnnotation(a,position(e));else{selectedId=null;syncColor();if(opts.onSelection)opts.onSelection(null);showPreview();hint('');}return;}
      var t=tools[active],p=position(e);
      if(t.kind==='point') {if(active==='casualty'){var caseId=incidentId();cancel(false);CasualtyTemplate.open(caseId,p,null,opts.onSave);return;}if(Draw.isDragPoint(active))return;var tool=active,caseId=incidentId();if(t.needsLabel){if(editor)editor.save();hint('');editor=Draw.inlineLabel(map,'gl',p,{onSave:function(v){save(tool,{type:'Point',coordinates:p},{label:v,incident_id:caseId||null});cancel(false);},onClose:function(){editor=null;}});}else save(tool,{type:'Point',coordinates:p});return;}
      if(t.kind==='poly'&&points.length>=3&&map.project(points[0]).dist(map.project(p))<=10){finish();return;}
      if(!points.length || distance(points[points.length-1],p)>.01)points.push(p);
      if(points.length===2){if(t.kind==='circle'){save(active,{type:'Point',coordinates:points[0]},{radius:Math.max(1,Math.round(distance(points[0],points[1])))});points=[];}else if(t.kind==='rect'){save(active,{type:'Polygon',coordinates:[ring(points[0],points[1])]});points=[];}else if(t.kind==='arrow'){save(active,{type:'LineString',coordinates:points.slice()});points=[];}}
      showPreview();
    });
    map.on('dblclick',function(e){if(enabled()&&active&&['poly','line','measure'].indexOf(tools[active].kind)!==-1){e.preventDefault();finish();}});
    map.on('mousemove',function(e){if(!enabled()||!active)return;mouse=position(e);if(free&&(!points.length||distance(points[points.length-1],mouse)>.5))points.push(mouse);showPreview();});
    map.on('mousedown',function(e){if(!enabled()||active!=='freehand')return;free=true;points=[position(e)];});
    map.on('mouseup',function(){if(!free)return;free=false;finish();});
    map.on('mouseout',function(){if(free){free=false;finish();}mouse=null;showPreview();});
    map.on('style.load',paint);
    U.on('annotation:image-selected',function(){if(enabled())cancel(false);});
    U.on('store:annotations',function(){if(enabled())showPreview();});
    document.addEventListener('keydown',function(e){if(Draw.pointEditing()||!enabled()||UI.topDialog()||e.target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='Escape'){e.preventDefault();selectedId=null;cancel(false);}else if((e.key==='Backspace'||e.key==='Delete')&&(selectedId||points.length)){e.preventDefault();e.stopPropagation();if(selectedId)deleteSelected();else{points.pop();showPreview();}}else if(e.key==='Enter'&&active&&!e.target.closest('button')){e.preventDefault();finish();}},true);
    if(opts.toolbar){
      opts.toolbar.addEventListener('click',function(e){if(!enabled())return;if(e.target.closest('[data-finish-annotation]')){finish();return;}if(e.target.closest('[data-clear-annotations]')){cancel(false);Draw.clearAnnotations(incidentId());return;}var b=e.target.closest('[data-tool]');if(b){var id=b.getAttribute('data-tool');select(active===id?null:id);var menu=b.closest('details');if(menu)menu.open=false;return;}if(e.target.closest('[data-geo="export"]'))UI.download('sg-markings.geojson',JSON.stringify(Draw.toGeoJSON(Store.all('annotations').filter(function(a){return Draw.accepts(a,incidentId());})),null,2),'application/geo+json');});
      opts.toolbar.addEventListener('change',function(e){if(!enabled()||e.target.getAttribute('data-geo')!=='import')return;var f=e.target.files[0];if(!f)return;var r=new FileReader();r.onload=function(){try{var obj=JSON.parse(r.result),id=incidentId();if(Array.isArray(obj.features))obj.features.forEach(function(f){f.properties=f.properties||{};f.properties.incident_id=id||null;f.properties.scope=id?'sit':'map';});var res=Draw.fromGeoJSON(obj);UI.toast('Imported '+res.added+' annotations; skipped '+res.skipped+' invalid shapes.');}catch(err){UI.toast('Import failed: '+err.message);}e.target.value='';};r.readAsText(f);});
    }
    return {select:select,cancel:cancel,active:function(){return active;},selectAnnotation:selectAnnotation,selected:function(){return selectedId;},erase:erase,editLabel:editLabel,render:showPreview,setVisible:function(){}};
  }
  Draw.attachGL=attach;
})();
