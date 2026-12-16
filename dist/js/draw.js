/* draw.js — geographic drawing tools. Each view keeps its own annotation scope.
   Tools: Cordon, Area, Polygon, Arrow, Route, Freehand, Pin, Text, Hazard, Evidence, Note, + Measure, Eraser.
   Backspace removes the last point. Escape cancels everything. A preview is shown while drawing.
   Text and Note are edited directly at their geographic anchor.
   GeoJSON export (for QGIS) and import. Imports can never replace protected reference shapes. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  var TOOLS = [
    { id: 'cordon', name: 'Cordon', icon: 'cordon', color: '#FF4D5E', kind: 'circle', hint: 'Click the centre, then click the edge.' },
    { id: 'area', name: 'Area', icon: 'poly', color: '#FFB020', kind: 'rect', hint: 'Click one corner, then the opposite corner.' },
    { id: 'polygon', name: 'Polygon', icon: 'poly', color: '#A78BFA', kind: 'poly', hint: 'Click points. Enter or double-click to finish. Backspace = undo point.' },
    { id: 'arrow', name: 'Arrow', icon: 'arrow', color: '#FF4D5E', kind: 'arrow', hint: 'Click the start, then the tip.' },
    { id: 'route', name: 'Line', icon: 'straightLine', color: '#10B981', kind: 'line', hint: 'Click points. Enter or double-click to finish. Backspace = undo point.' },
    { id: 'freehand', name: 'Freehand', icon: 'pen', color: '#22D3EE', kind: 'free', hint: 'Press and drag to draw. Release to finish.' },
    { id: 'pin', name: 'Pin', icon: 'pin', color: '#E5484D', kind: 'point', hint: 'Click to place a pin.' },
    { id: 'text', name: 'Text', icon: 'text', color: '#60A5FA', kind: 'point', needsLabel: true, hint: 'Click where the text goes.' },
    { id: 'hazard', name: 'Incident location', icon: 'incidentLocation', color: '#FFB020', kind: 'point', hint: 'Click where the incident happened.' },
    { id: 'evidence', name: 'Evidence', icon: 'evidence', color: '#22D3EE', kind: 'point', hint: 'Click to mark evidence.' },
    { id: 'casualty', name: 'Casualty template', icon: 'ambulance', color: '#FF9A3D', kind: 'point', hint: 'Click the casualty location to fill in casualty information.' },
    { id: 'note', name: 'Note', icon: 'note', color: '#A78BFA', kind: 'point', needsLabel: true, multiline: true, hint: 'Click where the note goes.' },
    { id: 'measure', name: 'Measure', icon: 'ruler', color: '#1A1614', kind: 'measure', hint: 'Click points to measure. Not saved. Esc to clear.' },
    { id: 'eraser', name: 'Eraser', icon: 'eraser', color: '#000', kind: 'eraser', hint: 'Click a shape to select it. Backspace deletes. Reference shapes are protected.' }
  ];
  var SYMBOLS = [
    ['rp','RP','Reporting point','points','oval','#60A5FA'],
    ['vaa','VAA','Vehicle assembly area','points','oval','#60A5FA'],
    ['lup','LUP','Link-up point','points','oval','#60A5FA'],
    ['frc','FRC','Fast response car','police','police','#60A5FA','car'],
    ['grf','GRF','Ground response force','police','police','#60A5FA'],
    ['tl','TL','Team leader','police','police','#60A5FA'],
    ['irt','IRT','IRT','police','police','#60A5FA'],
    ['ert','ERT','ERT','police','police','#60A5FA'],
    ['k9','K9','K9','police','police','#60A5FA'],
    ['soc','SOC','SOC','police','police','#60A5FA'],
    ['gc','GC','GC','police','police','#60A5FA'],
    ['apd','APD','APD','police','police','#60A5FA'],
    ['pcg','PCG','PCG','police','police','#60A5FA'],
    ['trs','TRS','TRS','police','police','#60A5FA'],
    ['tp','TP','TP','police','police','#60A5FA'],
    ['cnu','CNU','CNU','police','police','#60A5FA'],
    ['uav','UAV','UAV','police','police','#60A5FA'],
    ['htuav','HTUAV','HTUAV Drone','police','police','#60A5FA','unit-drone'],
    ['cpc','CPC','CPC','coastal','police','#60A5FA','unit-boat'],
    ['pib','PIB','PIB','coastal','police','#60A5FA','unit-boat'],
    ['cmd','CMD','CMD','coastal','police','#60A5FA','unit-boat'],
    ['pl','PL','PL','scdfresources','police','#FF9A3D','car'],
    ['rt','RT','RT','scdfresources','police','#FF9A3D','car'],
    ['fb','FB','FB','scdfresources','police','#FF9A3D','unit-boat'],
    ['lfav','LFAV','LFAV','scdfresources','police','#FF9A3D','car'],
    ['hmv','HMV','HMV','scdfresources','police','#FF9A3D','car'],
    ['saf','SAF','SAF','agencies','police','#34D399','policeman'],
    ['scdf','SCDF','SCDF','agencies','police','#FF9A3D','policeman'],
    ['ambulance','AMB','Ambulance','scdfresources','agency','#FF9A3D','ambulance'],
    ['ica','ICA','ICA','agencies','agency','#A78BFA','unit-gate']
  ];
  SYMBOLS.forEach(function(s){TOOLS.push({id:s[0],code:s[1],name:s[2],group:s[3],symbol:s[4],color:s[5],icon:s[6]||({grf:'policeman',tl:'policeman',irt:'policeman',ert:'policeman',k9:'dog',soc:'unit-helmet',gc:'policeman',apd:'policeman',pcg:'unit-boat',trs:'policeman',tp:'bike',cnu:'unit-headset',uav:'unit-drone'}[s[0]]||'policeman'),kind:'point',hint:s[4]==='oval'?'Drag on the map to draw '+s[1]+'.':'Click the map to place '+s[1]+'.'});});
  function symbol(tool){return TOOLS.filter(function(t){return t.id===tool&&t.symbol;})[0]||null;}
  function pointBadge(){return '<svg class="point-badge-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="50" cy="50" rx="48" ry="46" vector-effect="non-scaling-stroke"/></svg>';}
  function symbolHtml(t){return (t.symbol==='oval'?pointBadge():ic(t.icon,20))+'<b class="annotation-symbol-code">'+esc(t.code)+'</b>';}
  var TOOL = {}; TOOLS.forEach(function (t) { TOOL[t.id] = t; });

  var colourPresets = {
    Red: '#ff4d5e', Amber: '#ffb020', Green: '#10b981', Blue: '#60a5fa',
    Cyan: '#22d3ee', Purple: '#a78bfa', White: '#eaf2ff'
  };

  function toolbarHtml(prefix) {
    var h = '';
    TOOLS.filter(function(t){return !t.symbol&&t.id!=='measure'&&t.id!=='eraser'&&t.id!=='area'&&t.id!=='evidence'&&t.id!=='freehand'&&t.id!=='note'&&t.id!=='casualty';}).forEach(function (t, i) {
      if (t.id === 'measure') h += '<span class="sep"></span>';
      h += '<button class="iconbtn" data-tool="' + t.id + '" title="' + t.name + '" aria-label="' + t.name + '">' + ic(t.icon, 15) + '</button>';
    });
    h+='<details class="annotation-palette annotation-notes" name="annotation-palette-'+esc(prefix||'map')+'"><summary title="Notes" aria-label="Notes">'+ic('note',15)+'</summary><div class="annotation-palette-items"><button class="annotation-tool" data-tool="note">'+ic('note',16)+'<span>Note</span></button><button class="annotation-tool" data-tool="casualty">'+ic('ambulance',16)+'<span>Casualty information</span></button></div></details>';
    if(prefix==='s'){
      h+='<button type="button" class="iconbtn" data-incident-upload title="Image" aria-label="Image">'+ic('image',15)+'</button><span class="sep"></span>';
    }else{
      h+='<label class="iconbtn" title="Import GeoJSON">'+ic('upload',15)+'<input type="file" accept=".geojson,.json,application/geo+json,application/json" data-geo="import" hidden></label>';
    }
    [['points','Points'],['police','Icons']].forEach(function(g){
      h+='<details class="annotation-palette'+(g[0]==='police'?' annotation-icons':'')+'" name="annotation-palette-'+esc(prefix||'map')+'"><summary title="'+g[1]+' markers">'+g[1]+'</summary><div class="annotation-palette-items">';
      var groups=g[0]==='police'?[['police','Police'],['coastal','Coastal'],['scdfresources','SCDF'],['agencies','Agencies']]:[[g[0],null]];
      groups.forEach(function(section){
        if(section[1])h+='<div class="annotation-group-heading">'+section[1]+'</div>';
        TOOLS.filter(function(t){return t.group===section[0];}).forEach(function(t){h+='<button class="annotation-tool" data-tool="'+t.id+'" title="'+esc(t.name)+'" aria-label="'+esc(t.name)+'" style="--symbol-color:'+t.color+'">'+(t.symbol==='oval'?'<span class="annotation-tool-oval">'+pointBadge()+'<b>'+t.code+'</b></span>':ic(t.icon,18)+'<span>'+t.code+'</span>')+'</button>';});
      });
      h+='</div></details>';
    });
    if(prefix==='s')h+='<div class="annotation-tool-options" data-tool-options hidden><strong data-tool-options-name></strong>';
    h+='<div class="annotation-colour-group" role="group" aria-label="Annotation colour">' +
      '<span class="annotation-colour-caption">Colour</span><div class="annotation-swatches">' +
      Object.entries(colourPresets).map(function(entry){
        var name=entry[0], colour=entry[1];
        return '<button type="button" class="annotation-swatch" data-annotation-colour="'+name+'" style="--swatch:'+colour+'" title="'+name+'" aria-label="'+name+'" aria-pressed="false">'+ic('check',13)+'</button>';
      }).join('')+'<output class="annotation-colour-current" aria-live="polite" aria-atomic="true"><i aria-hidden="true"></i><span></span></output></div></div>';
    h+='<details class="annotation-line-menu" name="annotation-palette-'+esc(prefix||'map')+'"><summary title="Line style and thickness" aria-label="Line style and thickness"><svg width="25" height="14" viewBox="0 0 25 14" aria-hidden="true"><path d="M2 7H23" stroke="currentColor" stroke-width="2"/></svg><span>Line style</span></summary><div class="annotation-line-options"><span>Style</span>'+['solid','dotted'].map(function(style){return '<button type="button" data-line-choice="'+style+'" aria-label="'+style+' line" aria-pressed="false"><svg width="72" height="16" viewBox="0 0 72 16"><path d="M4 8H68" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"'+(style==='dotted'?' stroke-dasharray="1 7"':'')+'/></svg><span>'+ (style==='solid'?'Solid':'Dotted')+'</span></button>';}).join('')+'<span>Weight</span>'+[2,4,6,8].map(function(weight){return '<button type="button" data-line-weight="'+weight+'" aria-label="'+weight+' pixel line" aria-pressed="false"><svg width="72" height="16" viewBox="0 0 72 16"><path d="M4 8H68" stroke="currentColor" stroke-width="'+weight+'" stroke-linecap="round"/></svg><span>'+weight+' px</span></button>';}).join('')+'</div></details>';
    if(prefix==='s')h+='</div>';
    return h;
  }

  function updateFinishButton(toolbar,tool,count) {
    var button=toolbar?.querySelector('[data-finish-annotation]');
    if(!button)return;
    var kind=TOOL[tool]?.kind, min=kind==='poly'?3:kind==='line'?2:0;
    button.hidden=!min;
    button.disabled=!min||count<min;
  }

  var customColors=U.lsGet?U.lsGet('annotationColors',{}):{};
  function colorFor(tool){return customColors[tool]||(TOOL[tool]||TOOL.pin).color;}
  function lineStyleFor(tool){return (U.lsGet('annotationLineStyles',{})||{})[tool]||(tool==='route'?'dotted':'solid');}
  function savedLineStyle(a){return a.line_style==='solid'||a.line_style==='dotted'?a.line_style:(a.tool==='route'?'dotted':'solid');}
  function lineWidthFor(tool){return Number((U.lsGet('annotationLineWidths',{})||{})[tool])||4;}
  function styledLines(map,source,prefix,filter){
    ['solid','dotted'].forEach(function(style){var spec={id:prefix+'-'+style,type:'line',source:source,filter:['all',['==',['geometry-type'],'LineString'],['==',['get','line_style'],style],filter||true],layout:{'line-cap':'round'},paint:{'line-color':['get','color'],'line-width':['coalesce',['get','stroke_width'],4]}};if(style==='dotted')spec.paint['line-dasharray']=[0.1,2];map.addLayer(spec);});
  }
  function wireColor(toolbar,getActive,getSelected,onChange,isEnabled){
    if(!toolbar||!toolbar.querySelector)return function(){};
    var swatches=U.$$('[data-annotation-colour]',toolbar);
    if(!swatches.length)return function(){};
    var currentColour=toolbar.querySelector('.annotation-colour-current');
    var colourDot=currentColour.querySelector('i'), colourName=currentColour.querySelector('span');
    var choices=Array.from(toolbar.querySelectorAll('[data-line-choice],[data-line-weight]'));
    var options=toolbar.querySelector('[data-tool-options]'), lineMenu=toolbar.querySelector('.annotation-line-menu');
    var currentTool=null, currentSelection=null;
    toolbar.addEventListener('click',function(e){var b=e.target.closest('[data-line-choice],[data-line-weight]');if(!b||b.disabled||isEnabled&&!isEnabled())return;var a=getSelected(),tool=getActive(),isWeight=b.hasAttribute('data-line-weight'),key=isWeight?'stroke_width':'line_style',v=isWeight?Number(b.dataset.lineWeight):b.dataset.lineChoice;
      if(a&&!a.protected&&a.geom.type==='LineString'){var patch={};patch[key]=v;Store.update('annotations',a.id,patch);}else if(tool){var pref=isWeight?'annotationLineWidths':'annotationLineStyles',settings=U.lsGet(pref,{});settings[tool]=v;U.lsSet(pref,settings);}onChange();sync();
    });
    function sync(){if(isEnabled&&!isEnabled())return;var a=getSelected(),tool=getActive(),allowed=a?!a.protected&&a.geom.type==='LineString':!!tool&&['line','free','arrow'].indexOf((TOOL[tool]||{}).kind)>=0;
      if(options){
        var selectedTool=a?a.tool:tool, annotationId=a?a.id:null;
        var definition=TOOL[selectedTool];
        options.hidden=!definition||!!a&&a.protected||definition.kind==='eraser'||definition.kind==='measure';
        options.querySelector('[data-tool-options-name]').textContent=definition?(a&&a.label||definition.name):'';
        lineMenu.hidden=!allowed;
        if(!allowed||selectedTool!==currentTool||annotationId!==currentSelection)lineMenu.open=false;
        currentTool=selectedTool;
        currentSelection=annotationId;
      }
      choices.forEach(function(b){b.disabled=!allowed;var isWeight=b.hasAttribute('data-line-weight'),v=isWeight?Number(b.dataset.lineWeight):b.dataset.lineChoice,current=isWeight?(a?Number(a.stroke_width)||4:lineWidthFor(tool)):(a?savedLineStyle(a):lineStyleFor(tool));b.setAttribute('aria-pressed',String(v===current));});
      var colour=a?(a.color||colorFor(a.tool)):tool?colorFor(tool):null;
      var selectedName=Object.keys(colourPresets).find(function(name){
        return colourPresets[name]===String(colour).toLowerCase();
      });
      swatches.forEach(function(swatch){
        swatch.disabled=(!a&&!tool)||!!a&&a.protected;
        swatch.setAttribute('aria-pressed',String(swatch.dataset.annotationColour===selectedName));
      });
      colourDot.hidden=!colour||!!selectedName;
      colourDot.style.backgroundColor=colour||'';
      colourName.textContent=colour?(selectedName||'Current colour'):'';
    }
    toolbar.addEventListener('click',function(e){
      if(isEnabled&&!isEnabled())return;
      var swatch=e.target.closest('[data-annotation-colour]');
      if(!swatch||swatch.disabled)return;
      var colour=colourPresets[swatch.dataset.annotationColour];
      var annotation=getSelected(),tool=getActive();
      if(annotation&&!annotation.protected){
        Store.update('annotations',annotation.id,{color:colour});
      }else if(!annotation&&tool){
        customColors[tool]=colour;
        U.lsSet('annotationColors',customColors);
      }
      onChange();
      U.emit('annotation-color');
    });
    U.on('annotation-color',sync);sync();return sync;
  }

  // ---------- geometry helpers ----------
  function circlePoly(c, r, n) {
    var pts = [], lat = c[1], lng = c[0];
    for (var i = 0; i <= (n || 48); i++) {
      var a = (i / (n || 48)) * Math.PI * 2;
      var dy = r * Math.cos(a) / 111320, dx = r * Math.sin(a) / (111320 * Math.cos(lat * Math.PI / 180));
      pts.push([lng + dx, lat + dy]);
    }
    return pts;
  }
  function arrowHead(a, b) {
    // a, b: [lat,lng]; returns 2 wing points
    var k = Math.cos(a[0] * Math.PI / 180);
    var dx = (b[1] - a[1]) * k, dy = b[0] - a[0];
    var len = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    var hl = Math.min(len * 0.16, 0.00035);
    var ang = Math.atan2(dy, dx);
    function wing(s) {
      var t = ang + Math.PI + s * 0.45;
      return [b[0] + Math.sin(t) * hl, b[1] + Math.cos(t) * hl / k];
    }
    return [wing(1), wing(-1)];
  }
  function ll(c) { return [c[1], c[0]]; }  // GeoJSON [lng,lat] -> Leaflet [lat,lng]
  function gj(p) { return [p.lng != null ? p.lng : p[1], p.lat != null ? p.lat : p[0]]; }

  function validCoord(c) { return Array.isArray(c) && c.length >= 2 && typeof c[0] === 'number' && typeof c[1] === 'number' && isFinite(c[0]) && isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90; }
  function validGeometry(g) {
    if (!g) return false;
    if (g.type === 'Point') return validCoord(g.coordinates);
    if (g.type === 'LineString') return Array.isArray(g.coordinates) && g.coordinates.length >= 2 && g.coordinates.every(validCoord);
    if (g.type === 'Polygon') return Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(function (ring) { return Array.isArray(ring) && ring.length >= 4 && ring.every(validCoord) && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]; });
    return false;
  }
  function annotationLabel(a) {
    if(a.tool!=='pin'||!a.incident_id||a.protected||a.form_field)return a.label||(TOOL[a.tool]||TOOL.pin).name;
    var sighting=a.sighting_details||{};
    var notes=String(sighting.notes||'').trim().replace(/\s+/g,' ');
    var summary=[sighting.time,sighting.source,notes.length>64?notes.slice(0,63)+'…':notes].filter(Boolean).join(' · ');
    if(summary)return summary;
    return /^Pin(?: \d{2}:\d{2})?$/i.test(a.label||'')?'':a.label||'';
  }
  function pointOptions(a) {
    var t = TOOL[a.tool] || TOOL.pin;
    var compact = a.tool==='pin' && !!a.incident_id && !a.protected && !a.form_field;
    var details = a.sighting_details || {};
    var label = annotationLabel(a);
    if (compact) {
      var note = String(details.notes || '').trim().replace(/\s+/g, ' ');
      if (note) label = note.length > 64 ? note.slice(0, 63) + '…' : note;
    }
    return {kind:'anno', tool:a.tool, id:a.id, size:a.size, width:a.width, height:a.height,
      label:label, compactSighting:compact, color:a.color||t.color, protected:!!a.protected,
      lat:a.geom.coordinates[1], lng:a.geom.coordinates[0], side:'right'};
  }
  function resizable(a) { return !!a && !a.protected && a.geom && a.geom.type==='Point' && ['cordon','text','note'].indexOf(a.tool)===-1; }
  var pointEditor=null;
  function resizePoint(a,map,engine) {
    a=Store.get('annotations',a.id)||a;
    if(!resizable(a)||!map)return;
    if(pointEditor)pointEditor.close();
    var opts=pointOptions(a), dims=Pins.dimensions(opts), w=dims.width,h=dims.height,coordinates=a.geom.coordinates.slice();
    var minW=symbol(a.tool)?40:24,minH=symbol(a.tool)&&symbol(a.tool).symbol==='oval'?24:minW;
    var wrap=document.createElement('div');wrap.className='map-point-controls';wrap.tabIndex=0;
    wrap.setAttribute('aria-label','Drag '+(a.label||a.tool)+' to move, or drag the handles to resize. Enter finishes.');
    wrap.innerHTML='<span class="point-control-frame"></span><button type="button" class="point-move-surface" aria-label="Drag icon to move" title="Drag icon to move"></button>'+['nw','n','ne','e','se','s','sw','w'].map(function(dir){return '<button type="button" class="point-resize-handle handle-'+dir+'" data-resize-handle="'+dir+'" aria-label="Resize '+dir+'" title="Drag to resize"></button>';}).join('')+'<small>Drag icon to move · Handles resize · Enter to finish</small>';
    var marker,drag=null,closed=false;
    if(engine==='gl')marker=new maplibregl.Marker({element:wrap,anchor:'center',pitchAlignment:'viewport',rotationAlignment:'viewport'}).setLngLat(a.geom.coordinates).addTo(map);
    else marker=L.marker(ll(a.geom.coordinates),{zIndexOffset:10000,keyboard:false,bubblingMouseEvents:false,icon:L.divIcon({className:'map-point-control-holder',html:wrap,iconSize:[w,h],iconAnchor:[w/2,h/2]})}).addTo(map);
    function project(c){return engine==='gl'?map.project(c):map.latLngToContainerPoint(ll(c));}
    function setPosition(){if(engine==='gl')marker.setLngLat(coordinates);else marker.setLatLng(ll(coordinates));}
    function sourceLayout(width,height){
      var current=Store.get('annotations',a.id),delta={x:0,y:0};
      if(current){var base=project(current.geom.coordinates),next=project(coordinates);delta={x:next.x-base.x,y:next.y-base.y};}
      map.getContainer().querySelectorAll('[data-annotation-id]').forEach(function(pin){
        if(pin.getAttribute('data-annotation-id')!==a.id)return;
        pin.style.setProperty('--pw',width+'px');pin.style.setProperty('--ph',height+'px');
        var box=pin.parentElement;box.style.width=width+'px';box.style.height=height+'px';box.style.translate=delta.x+'px '+delta.y+'px';
        if(engine!=='gl'){box.style.marginLeft=(-width/2)+'px';box.style.marginTop=(-height/2)+'px';}
      });
    }
    function layout(){
      wrap.style.width=w+'px';wrap.style.height=h+'px';
      if(engine!=='gl'){var box=marker.getElement();if(box){box.style.width=w+'px';box.style.height=h+'px';box.style.marginLeft=(-w/2)+'px';box.style.marginTop=(-h/2)+'px';}}
      setPosition();sourceLayout(w,h);
    }
    function move(e){
      if(!drag||e.pointerId!==drag.pointerId)return;e.preventDefault();
      var dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(drag.dir==='move'){
        var pixel={x:drag.center.x+dx,y:drag.center.y+dy};
        var llNext=engine==='gl'?map.unproject(pixel):map.containerPointToLatLng([pixel.x,pixel.y]);
        var next=[((llNext.lng+180)%360+360)%360-180,llNext.lat];
        if(validCoord(next)){coordinates=next;layout();}return;
      }
      w=Math.max(minW,Math.min(320,drag.w+(drag.dir.indexOf('e')!==-1?2*dx:drag.dir.indexOf('w')!==-1?-2*dx:0)));
      h=Math.max(minH,Math.min(320,drag.h+(drag.dir.indexOf('s')!==-1?2*dy:drag.dir.indexOf('n')!==-1?-2*dy:0)));
      layout();
    }
    function end(e){
      if(!drag||e.pointerId!==drag.pointerId)return;
      drag=null;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',cancelDrag);
      var current=Store.get('annotations',a.id);
      if(resizable(current)){Store.update('annotations',a.id,{width:Math.round(w),height:Math.round(h),geom:{type:'Point',coordinates:coordinates.slice()}});layout();}
      else close();
    }
    function cancelDrag(){drag=null;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',cancelDrag);var current=Store.get('annotations',a.id);if(current){var d=Pins.dimensions(pointOptions(current));w=d.width;h=d.height;coordinates=current.geom.coordinates.slice();layout();}}
    wrap.addEventListener('pointerdown',function(e){
      var handle=e.target.closest('[data-resize-handle]'),body=e.target.closest('.point-move-surface');if((!handle&&!body)||e.button!==0)return;
      e.preventDefault();e.stopPropagation();wrap.focus({preventScroll:true});
      drag={dir:handle?handle.getAttribute('data-resize-handle'):'move',x:e.clientX,y:e.clientY,w:w,h:h,center:project(coordinates),pointerId:e.pointerId};
      document.addEventListener('pointermove',move,{passive:false});document.addEventListener('pointerup',end);document.addEventListener('pointercancel',cancelDrag);
    });
    ['click','dblclick','mousedown','touchstart','wheel'].forEach(function(type){wrap.addEventListener(type,function(e){e.stopPropagation();});});
    function outside(e){if(!wrap.contains(e.target))close();}
    function key(e){
      if(e.target&&(e.target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)))return;
      if(['Escape','Enter','Backspace','Delete'].indexOf(e.key)===-1)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key==='Backspace'||e.key==='Delete'){var current=Store.get('annotations',a.id);if(resizable(current))Store.remove('annotations',a.id);}
      close();
    }
    function close(){
      if(closed)return;closed=true;cancelDrag();marker.remove();
      document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);map.off('remove',close);
      if(pointEditor&&pointEditor.id===a.id)pointEditor=null;
    }
    pointEditor={id:a.id,close:close,refresh:function(){if(!resizable(Store.get('annotations',a.id)))close();}};
    map.on('remove',close);document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);
    layout();wrap.focus({preventScroll:true});
    return pointEditor;
  }
  if(U.on)U.on('store:annotations',function(){if(pointEditor)pointEditor.refresh();});
  function accepts(a, incidentId) {
    if(a.tool==='image')return false;
    var scope=a.scope||(a.incident_id?'sit':'map');
    return incidentId ? scope==='sit' && a.incident_id===incidentId : scope==='map';
  }

  // ---------- render one annotation into a layer group ----------
  function renderAnno(a, group, onClick, readOnly) {
    var t = TOOL[a.tool] || TOOL.pin, col = a.color || t.color, layers = [];
    var g = a.geom || {};
    if (!validGeometry(g)) return [];
    var dash = a.protected ? '6 5' : null;
    var tipTxt = '<b>' + esc(annotationLabel(a) || 'Sighting') + '</b><br><span class="muted">' + esc(t.name) + (a.protected ? ' · PROTECTED REFERENCE' : '') + (a.author ? ' · ' + esc(a.author) : '') + (resizable(a)?' · Double-click to move or resize':'') + '</span>';
    if (a.tool === 'cordon' && g.type === 'Point') {
      layers.push(L.circle(ll(g.coordinates), { radius: a.radius || 50, color: col, weight: 2.5, dashArray: '8 6', fillOpacity: 0.12 }));
    } else if (g.type === 'Polygon') {
      layers.push(L.polygon(g.coordinates[0].map(ll), { color: col, weight: 2, dashArray: dash, fillOpacity: a.tool === 'area' ? 0.10 : 0.16 }));
    } else if (g.type === 'LineString') {
      var pts = g.coordinates.map(ll);
      layers.push(L.polyline(pts, { color: col, weight: Number(a.stroke_width)||4, dashArray: savedLineStyle(a)==='dotted'?'1 8':null, lineCap: 'round', opacity: 0.95 }));

      if (a.tool === 'arrow' && pts.length >= 2) {
        var w = arrowHead(pts[pts.length - 2], pts[pts.length - 1]);
        layers.push(L.polygon([pts[pts.length - 1], w[0], w[1]], { color: col, weight: 2, fillOpacity: 1 }));
      }
    } else if (g.type === 'Point') {
      layers.push(L.marker(ll(g.coordinates), { icon: Pins.leafletIcon(pointOptions(a)), keyboard: !!onClick && a.tool==='pin', title: a.tool==='pin' ? (annotationLabel(a)||'Sighting') : '' }));
    }
    layers.forEach(function (l) {
      if(g.type==='Polygon'&&a.polygon_caption)l.bindTooltip(esc(a.label),{permanent:true,direction:'center'});
      else l.bindTooltip(tipTxt, { className: 'tip', sticky: false, direction: 'top', offset: [0, -14] });
      var clickTimer;
      l.on('click',function(e){
        L.DomEvent.stop(e);if(!onClick)return;
        if(!readOnly&&resizable(a)){clearTimeout(clickTimer);clickTimer=setTimeout(function(){onClick(a,e);},500);}
        else onClick(a,e);
      });
      if(!readOnly&&resizable(a))l.on('dblclick',function(e){L.DomEvent.stop(e);clearTimeout(clickTimer);resizePoint(a,l._map,'leaflet');});
      l.on('remove',function(){clearTimeout(clickTimer);});
      group.addLayer(l);
    });
    return layers;
  }

  // ---------- GeoJSON ----------
  function toGeoJSON(list) {
    return {
      type: 'FeatureCollection',
      name: 'sg_control_room_markings',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
      features: list.map(function (a) {
        var geom = a.geom;
        if (a.tool === 'cordon') geom = { type: 'Polygon', coordinates: [circlePoly(a.geom.coordinates, a.radius || 50)] };
        return {
          type: 'Feature', geometry: geom,
          properties: { id: a.id, tool: a.tool, line_style:savedLineStyle(a), stroke_width:Number(a.stroke_width)||4, label: a.label || '', color: a.color || colorFor(a.tool), radius_m: a.radius || null, size: a.size || null, width:a.width||null, height:a.height||null,
            scope:a.scope||(a.incident_id?'sit':'map'), center: a.tool === 'cordon' ? a.geom.coordinates : null, incident_id: a.incident_id || null, protected: !!a.protected, author: a.author || '', created_at: a.created_at || '' }
        };
      })
    };
  }
  // Derive renderer-only arrow heads without changing the saved geographic geometry.
  function renderGeoJSON(list) {
    list = list.filter(function (a) { return validGeometry(a.geom); });
    var fc = toGeoJSON(list);
    list.forEach(function (a) {
      if (a.tool !== 'arrow' || a.geom.type !== 'LineString') return;
      var pts = a.geom.coordinates, tip = pts[pts.length - 1];
      var wings = arrowHead(ll(pts[pts.length - 2]), ll(tip));
      fc.features.push({ type: 'Feature', properties: { id: a.id + '-head', tool: 'arrow', arrow_head:true, color: a.color || TOOL.arrow.color }, geometry: { type: 'Polygon', coordinates: [[tip, gj(wings[0]), gj(wings[1]), tip]] } });
    });
    return fc;
  }
  function fromGeoJSON(obj) {
    if (!obj || obj.type !== 'FeatureCollection' || !Array.isArray(obj.features)) throw new Error('Not a GeoJSON FeatureCollection.');
    var existing = {};
    Store.all('annotations').forEach(function (a) { existing[a.id] = a; });
    var added = 0, renamed = 0, skipped = 0;
    obj.features.forEach(function (f) {
      if (!f || !f.geometry || !f.geometry.type) { skipped++; return; }
      var p = f.properties || {}, g = f.geometry;
      if (!validGeometry(g)) { skipped++; return; }
      var tool = TOOL[p.tool] && p.tool !== 'measure' && p.tool !== 'eraser' ? p.tool : (g.type === 'Point' ? 'pin' : g.type === 'LineString' ? 'route' : 'polygon');
      var id = p.id ? String(p.id) : '';
      // Protection: never replace an existing shape, and never accept the REF- prefix or protected flag from a file.
      if (!id || existing[id] || /^REF-/i.test(id)) { if (id) renamed++; id = U.uid('IMP'); }
      var row = { id: id, tool: tool, label: String(p.label || '').slice(0, 200), color: p.color || TOOL[tool].color, protected: false, line_style:p.line_style==='solid'?'solid':p.line_style==='dotted'?'dotted':lineStyleFor(tool),
        scope:p.scope==='sit'||p.scope==='map'?p.scope:(p.incident_id?'sit':'map'), incident_id: p.incident_id ? String(p.incident_id) : null, author: 'Imported', created_at: new Date().toISOString() };
      ['width','height'].forEach(function(k){if(typeof p[k]==='number'&&isFinite(p[k]))row[k]=Math.max(24,Math.min(320,p[k]));});
      if([2,4,6,8].indexOf(Number(p.stroke_width))>=0)row.stroke_width=Number(p.stroke_width);
      if(typeof p.size==='number'&&isFinite(p.size))row.size=Math.max(24,Math.min(144,p.size));
      if (tool === 'cordon' && validCoord(p.center) && isFinite(+p.radius_m) && +p.radius_m > 0) { row.geom = { type: 'Point', coordinates: p.center }; row.radius = +p.radius_m; }
      else if (tool === 'cordon') { row.tool = 'polygon'; row.geom = g; }
      else row.geom = g;
      Store.insert('annotations', row);if(window.MapView)MapView.setLayer('markings',true);
      if(opts.onSave)opts.onSave(row);
      if(row.geom.type==='Polygon')labelPolygon(map,'leaflet',row); existing[id] = row; added++;
    });
    return { added: added, renamed: renamed, skipped: skipped };
  }

  // A geographic editor, placed by the map engine rather than a dialog.
  function polygonCenter(g){
    var ring=g.coordinates[0],ys=ring.map(function(p){return p[1];});
    var y=(Math.min.apply(null,ys)+Math.max.apply(null,ys))/2,x=[];
    for(var i=1;i<ring.length;i++){
      var a=ring[i-1],b=ring[i];
      if((a[1]>y)!==(b[1]>y))x.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));
    }
    x.sort(function(a,b){return a-b;});
    var center=ring[0],width=0;
    for(var j=1;j<x.length;j+=2){
      if(x[j]-x[j-1]>width){width=x[j]-x[j-1];center=[x[j-1]+width/2,y];}
    }
    return center;
  }
  function labelPolygon(map,engine,row){
    requestAnimationFrame(function(){inlineLabel(map,engine,polygonCenter(row.geom),{placeholder:'Polygon label',onSave:function(value){
      if(Store.get('annotations',row.id))Store.update('annotations',row.id,{label:value,polygon_caption:true});
    }});});
  }
  function polygonMarker(map,row){
    var el=document.createElement('span');el.textContent=row.label;
    el.style.cssText='color:white;font-weight:700;text-shadow:0 1px 4px black,0 0 3px black;pointer-events:none';
    return new maplibregl.Marker({element:el,anchor:'center'}).setLngLat(polygonCenter(row.geom)).addTo(map);
  }
  function labelIncidentLocation(map,engine,row,onClose){
    if(row.protected || row.form_field || row.geom?.type!=='Point')return null;
    return inlineLabel(map,engine,row.geom.coordinates,{
      placeholder:'Label',
      above:true,
      value:row.label===TOOL.hazard.name?'':row.label,
      onSave:function(value){
        var current=Store.get('annotations',row.id);
        if(current&&!current.protected&&current.label!==value)Store.update('annotations',row.id,{label:value.slice(0,200)});
      },
      onClose:onClose
    });
  }
  function inlineLabel(map,engine,coordinates,opts){
    var wrap=document.createElement('div');wrap.className='map-inline-label';
    wrap.innerHTML='<textarea rows="1" aria-label="Annotation text"></textarea>';
    var input=wrap.querySelector('textarea'),marker,done=false;input.value=opts.value||'';input.placeholder=opts.placeholder||'';
    if(engine==='gl')marker=new maplibregl.Marker({element:wrap,anchor:opts.above?'bottom':'top-left',offset:opts.above?[0,-18]:[8,8]}).setLngLat(coordinates).addTo(map);
    else{L.DomEvent.disableClickPropagation(wrap);L.DomEvent.disableScrollPropagation(wrap);marker=L.marker([coordinates[1],coordinates[0]],{icon:L.divIcon({className:'map-inline-label-holder',html:wrap,iconSize:[220,36],iconAnchor:opts.above?[110,54]:[-8,-8]}),interactive:true,keyboard:false}).addTo(map);}
    ['click','dblclick','mousedown','pointerdown','wheel'].forEach(function(name){wrap.addEventListener(name,function(e){e.stopPropagation();});});
    function close(save){if(done)return;done=true;var value=input.value.trim();marker.remove();if(save&&value&&opts.onSave)opts.onSave(value);if(opts.onClose)opts.onClose();}
    input.addEventListener('keydown',function(e){e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close(false);}else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();close(true);}});
    input.addEventListener('blur',function(){close(true);});
    setTimeout(function(){if(!done)input.focus();},0);
    return {close:function(){close(false);},save:function(){close(true);}};
  }

  function isDragPoint(tool){var t=symbol(tool);return !!t&&t.symbol==='oval';}
  function dragOval(map,engine,getTool,isEnabled,onSave){
    var surface=engine==='gl'?map.getCanvas():map.getContainer(),gesture=null,marker=null,node=null;
    if(!surface.addEventListener)return {cancel:function(){}};
    function pixel(e){var rect=surface.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};}
    function coordinates(p){var ll=engine==='gl'?map.unproject(p):map.containerPointToLatLng([p.x,p.y]);return [ll.lng,ll.lat];}
    function shape(e){var end=pixel(e);return {width:Math.min(320,Math.max(40,Math.abs(end.x-gesture.start.x))),height:Math.min(320,Math.max(24,Math.abs(end.y-gesture.start.y))),coordinates:coordinates({x:(end.x+gesture.start.x)/2,y:(end.y+gesture.start.y)/2}),dx:Math.abs(end.x-gesture.start.x),dy:Math.abs(end.y-gesture.start.y)};}
    function preview(d){
      var o={kind:'anno',tool:gesture.tool,label:symbol(gesture.tool).code,width:d.width,height:d.height,color:colorFor(gesture.tool)};
      if(!node){node=document.createElement('div');node.className='map-oval-preview';
        if(engine==='gl')marker=new maplibregl.Marker({element:node,anchor:'center',pitchAlignment:'viewport',rotationAlignment:'viewport'}).setLngLat(d.coordinates).addTo(map);
        else marker=L.marker(ll(d.coordinates),{interactive:false,keyboard:false,zIndexOffset:9000,icon:L.divIcon({className:'map-oval-preview-holder',html:node,iconSize:[d.width,d.height],iconAnchor:[d.width/2,d.height/2]})}).addTo(map);
      }
      node.innerHTML=Pins.html(o);node.style.width=d.width+'px';node.style.height=d.height+'px';
      if(engine==='gl')marker.setLngLat(d.coordinates);else{marker.setLatLng(ll(d.coordinates));var box=marker.getElement();if(box){box.style.width=d.width+'px';box.style.height=d.height+'px';box.style.marginLeft=(-d.width/2)+'px';box.style.marginTop=(-d.height/2)+'px';}}
    }
    function move(e){if(!gesture||e.pointerId!==gesture.pointerId)return;e.preventDefault();preview(shape(e));}
    function cancel(){gesture=null;if(marker)marker.remove();marker=null;node=null;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',cancel);}
    function up(e){
      if(!gesture||e.pointerId!==gesture.pointerId)return;
      var tool=gesture.tool,d=shape(e),valid=isEnabled()&&getTool()===tool&&d.dx>=8&&d.dy>=6&&validCoord(d.coordinates);
      cancel();if(valid)onSave(tool,{type:'Point',coordinates:d.coordinates},{width:Math.round(d.width),height:Math.round(d.height),label:symbol(tool).code});
    }
    function down(e){
      var tool=getTool();if(!isEnabled()||!isDragPoint(tool)||e.button!==0)return;
      if(e.target.closest('button,input,select,textarea,.toolbar,.stills,.cf'))return;
      e.preventDefault();e.stopPropagation();cancel();gesture={tool:tool,start:pixel(e),pointerId:e.pointerId};
      document.addEventListener('pointermove',move,{passive:false});document.addEventListener('pointerup',up);document.addEventListener('pointercancel',cancel);
    }
    surface.addEventListener('pointerdown',down,true);
    map.on('remove',function(){cancel();surface.removeEventListener('pointerdown',down,true);});
    return {cancel:cancel};
  }

  // ---------- Controller per map ----------
  function attach(map, opts) {
    opts = opts || {};
    var group = L.layerGroup().addTo(map);
    var preview = L.layerGroup().addTo(map);
    var measureGroup = L.layerGroup().addTo(map);
    var active = null, pts = [], mouse = null, freeDrawing = false, hintEl = opts.hintEl, toolbar = opts.toolbar;
    var visible = true, selectedId=null,editor=null;
    var ovalDrag=dragOval(map,'leaflet',function(){return active;},enabled,function(tool,g,extra){save(Object.assign({tool:tool,geom:g},extra));});
    function enabled() { return !opts.isActive || opts.isActive(); }
    function eventPosition(e) {
      if (e.originalEvent && e.originalEvent.clientX != null) return map.mouseEventToLatLng(e.originalEvent);
      return e.latlng;
    }

    var labelFrame = null;
    function settleLabels() {
      if (labelFrame != null) return;
      labelFrame = requestAnimationFrame(function () {
        labelFrame = null;
        var labels = [];
        group.eachLayer(function (layer) { var el = layer.getElement && layer.getElement(); if (el && el.querySelector('.pin-tag')) labels.push({ pin: el, rank: 5 }); });
        Pins.declutter(labels, 3);
      });
    }
    map.on('moveend zoomend resize', settleLabels);
    function render() {
      group.clearLayers();
      if (!visible) return;
      Store.all('annotations').forEach(function (a) {
        if (!accepts(a, typeof opts.incidentId==='function'?opts.incidentId():opts.incidentId) || opts.filter && !opts.filter(a)) return;
        var drawn=renderAnno(a, group, selectAnnotation);
        if(a.id===selectedId)drawn.forEach(function(l){if(l.setStyle)l.setStyle({weight:6});});
      });
      settleLabels();
    }
    function selectAnnotation(annotation) {
      if(!enabled()||(active&&!(active==='pin'&&annotation.tool==='pin')))return;
      cancel(false);
      selectedId=annotation.id;
      syncColor();
      setHint(annotation.protected?'Protected reference shape.':'Selected annotation. Backspace deletes; Escape deselects.');
      if(opts.onSelection)opts.onSelection(annotation);
      render();
      if(annotation.tool==='hazard')editor=labelIncidentLocation(map,'leaflet',annotation,function(){editor=null;});
    }
    function erase(a) {
      if (a.protected) { UI.toast('That is a protected reference shape. It cannot be erased.'); return; }
      Store.remove('annotations', a.id);
      UI.toast('Shape removed');
    }
    function setVisible(v) { visible = v; render(); }

    function setHint(txt) {
      if (!hintEl) return;
      hintEl.hidden = !txt;
      hintEl.textContent = txt || '';
    }
    function updButtons() {
      if (!toolbar) return;
      U.$$('[data-tool]', toolbar).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === active); });
    }
    function select(id) {
      if (active === id) id = null;
      selectedId=null;cancel(true);
      if(opts.onSelection)opts.onSelection(null);
      active = id;syncColor();updateFinishButton(toolbar,active,0);
      updButtons();
      map.getContainer().style.cursor = id ? (id === 'eraser' ? 'not-allowed' : 'crosshair') : '';
      if (id === 'freehand'||isDragPoint(id)) map.dragging.disable(); else map.dragging.enable();
      if (id) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
      setHint(id ? TOOL[id].name.toUpperCase() + ' — ' + TOOL[id].hint + '  Esc cancels.' : '');
    }
    function cancel(keepTool) {
      ovalDrag.cancel();
      if(editor){var old=editor;editor=null;old.close();}
      pts = []; freeDrawing = false; preview.clearLayers();
      updateFinishButton(toolbar,keepTool?active:null,0);
      if (!keepTool) {
        measureGroup.clearLayers();
        selectedId = null; if(opts.onSelection)opts.onSelection(null);
        active = null; syncColor();updButtons(); map.getContainer().style.cursor = ''; map.dragging.enable(); map.doubleClickZoom.enable(); setHint('');
      }
    }

    var syncColor=wireColor(toolbar,function(){return enabled()?active:null;},function(){return enabled()&&selectedId?Store.get('annotations',selectedId):null;},function(){render();drawPreview();},enabled);
    function drawPreview() {
      updateFinishButton(toolbar,active,pts.length);
      preview.clearLayers();
      if (!active) return;
      var t = TOOL[active], col = colorFor(active), all = pts.slice();
      if (mouse && !freeDrawing) all.push(mouse);
      var o = { color: col, weight: 2, dashArray: '5 5', interactive: false };
      if (t.kind === 'circle' && pts.length === 1 && mouse) {
        var r = map.distance(pts[0], mouse);
        preview.addLayer(L.circle(pts[0], L.extend({ radius: r, fillOpacity: 0.08 }, o)));
        preview.addLayer(L.marker(mouse, { interactive: false, icon: L.divIcon({ className: 'measure-label', html: U.fmtDist(r), iconSize: null }) }));
      } else if (t.kind === 'rect' && pts.length === 1 && mouse) {
        preview.addLayer(L.rectangle([pts[0], mouse], L.extend({ fillOpacity: 0.08 }, o)));
      } else if (t.kind === 'poly' && all.length) {
        preview.addLayer(all.length > 2 ? L.polygon(all, L.extend({ fillOpacity: 0.08 }, o)) : L.polyline(all, o));
      } else if ((t.kind === 'line' || t.kind === 'arrow' || t.kind === 'free') && all.length) {
        o.weight = lineWidthFor(active);
        o.dashArray = lineStyleFor(active)==='dotted'?'1 8':null;
        o.lineCap = 'round';
        preview.addLayer(L.polyline(all, o));
        if (t.kind === 'arrow' && all.length === 2) { var w = arrowHead(all[0], all[1]); preview.addLayer(L.polyline([w[0], all[1], w[1]], o)); }
      } else if (t.kind === 'measure' && all.length) {
        preview.addLayer(L.polyline(all, L.extend({}, o, { color: UI.theme() === 'dark' ? '#F3EADB' : '#1A1614' })));
        if (all.length >= 2) {
          var d = 0; for (var i = 1; i < all.length; i++) d += map.distance(all[i - 1], all[i]);
          preview.addLayer(L.marker(all[all.length - 1], { interactive: false, icon: L.divIcon({ className: 'measure-label', html: U.fmtDist(d), iconSize: null, iconAnchor: [-8, 10] }) }));
        }
      }
      pts.forEach(function (p) { preview.addLayer(L.circleMarker(p, { radius: 4, color: col, weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false })); });
    }

    function save(row) {
      row.id = U.uid('ANN');
      try { map.invalidateSize(false); } catch (err) {}
      row.color = row.color || colorFor(row.tool);
      if(row.geom.type==='LineString'){row.line_style=lineStyleFor(row.tool);row.stroke_width=lineWidthFor(row.tool);}
      row.created_at = new Date().toISOString();
      row.author = 'Ops Room';
      row.protected = false;
      if (opts.incidentId) row.incident_id = typeof opts.incidentId === 'function' ? opts.incidentId() : opts.incidentId;
      row.scope=row.incident_id?'sit':'map';
      if (!validGeometry(row.geom)) return;
      Store.insert('annotations', row);if(window.MapView)MapView.setLayer('markings',true);
      if(opts.onSave)opts.onSave(row);
      if(row.geom.type==='Polygon')labelPolygon(map,'leaflet',row);
      if(row.tool==='hazard'){
        cancel(false);
        editor=labelIncidentLocation(map,'leaflet',row,function(){editor=null;});
      }
    }

    function finish() {
      var t = TOOL[active]; if (!t) return;
      var p = pts.slice();
      if (t.kind === 'poly' && p.length >= 3) {
        var ring = p.map(gj); ring.push(ring[0]);
        save({ tool: active, geom: { type: 'Polygon', coordinates: [ring] }, label: '' });
      } else if ((t.kind === 'line' || t.kind === 'free') && p.length >= 2) {
        save({ tool: active, geom: { type: 'LineString', coordinates: p.map(gj) }, label: '' });
      } else if (t.kind === 'measure') {
        if (p.length >= 2) {
          var d = 0; for (var i = 1; i < p.length; i++) d += map.distance(p[i - 1], p[i]);
          measureGroup.clearLayers();
          measureGroup.addLayer(L.polyline(p, { color: '#FFB020', weight: 3, dashArray: '2 6' }));
          measureGroup.addLayer(L.marker(p[p.length - 1], { icon: L.divIcon({ className: 'measure-label', html: 'Total ' + U.fmtDist(d), iconSize: null, iconAnchor: [-8, 10] }) }));
        }
      }
      pts = []; drawPreview();
    }

    map.on('click', function (e) {
      if (!enabled() || !active || active === 'eraser' || active === 'freehand') return;
      // Always place the point from a live container point, converted to a position.
      // e.latlng can be stale if the map's size changed since it last measured itself,
      // which is what made freshly drawn shapes appear to float.
      var t = TOOL[active], p = eventPosition(e);
      if (t.kind === 'point') {
        if(isDragPoint(active))return;
        var tool = active;
        if(tool==='casualty'&&opts.incidentId&&window.CasualtyTemplate){
          var incidentId=typeof opts.incidentId==='function'?opts.incidentId():opts.incidentId;
          cancel(false);CasualtyTemplate.open(incidentId,gj(p),null,opts.onSave);return;
        }
        if (t.needsLabel) {
          if(editor)editor.save();var caseId=typeof opts.incidentId==='function'?opts.incidentId():opts.incidentId;
          setHint('');
          editor=inlineLabel(map,'leaflet',gj(p),{onSave:function(v){save({tool:tool,geom:{type:'Point',coordinates:gj(p)},label:v,incident_id:caseId||null});cancel(false);},onClose:function(){editor=null;}});
        } else {
          save({ tool: tool, geom: { type: 'Point', coordinates: gj(p) }, label: t.code || t.name + ' ' + U.hhmm(Date.now()) });
        }
        return;
      }
      if(t.kind==='poly'&&pts.length>=3&&map.latLngToContainerPoint(p).distanceTo(map.latLngToContainerPoint(pts[0]))<=10){finish();return;}
      pts.push(p);
      if (t.kind === 'circle' && pts.length === 2) {
        save({ tool: active, geom: { type: 'Point', coordinates: gj(pts[0]) }, radius: Math.round(map.distance(pts[0], pts[1])), label: 'Cordon' });
        pts = [];
      } else if (t.kind === 'rect' && pts.length === 2) {
        var a = pts[0], b = pts[1];
        save({ tool: active, geom: { type: 'Polygon', coordinates: [[[a.lng, a.lat], [b.lng, a.lat], [b.lng, b.lat], [a.lng, b.lat], [a.lng, a.lat]]] }, label: 'Area' });
        pts = [];
      } else if (t.kind === 'arrow' && pts.length === 2) {
        save({ tool: active, geom: { type: 'LineString', coordinates: pts.map(gj) }, label: 'Arrow' });
        pts = [];
      }
      drawPreview();
    });
    map.on('dblclick', function (e) {
      if (!active) return;
      var k = TOOL[active].kind;
      if (k === 'poly' || k === 'line' || k === 'measure') {
        L.DomEvent.stop(e);
        // dblclick also fired two clicks; drop the duplicate last point
        if (pts.length > 1 && pts[pts.length - 1].equals(pts[pts.length - 2], 1e-7)) pts.pop();
        finish();
      }
    });
    map.on('mousemove', function (e) {
      if (!enabled()) return;
      mouse = eventPosition(e);
      if (freeDrawing) pts.push(mouse);
      if (active) drawPreview();
    });
    map.on('mousedown', function (e) {
      if (!enabled() || active !== 'freehand') return;
      freeDrawing = true; pts = [eventPosition(e)];
    });
    map.on('mouseup', function () {
      if (active !== 'freehand' || !freeDrawing) return;
      freeDrawing = false;
      if (pts.length > 2) finish(); else { pts = []; drawPreview(); }
    });
    map.on('mouseout', function () { mouse = null; if (active && !freeDrawing) drawPreview(); });

    function onKey(e) {
      if(pointEditor)return;
      if (!enabled() || (!active&&!selectedId)) return;
      if (UI.topDialog()) return;
      if (e.target && (e.target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
      if (!map.getContainer().offsetParent) return; // map not visible
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); selectedId=null;cancel(false);render(); return true; }
      if (e.key === 'Backspace') { e.preventDefault();if(selectedId){var a=Store.get('annotations',selectedId);if(a)erase(a);cancel(false);render();return true;} if (pts.length) { pts.pop(); drawPreview(); } return true; }
      if (e.key === 'Enter'&&!e.target.closest('button')) { e.preventDefault(); finish(); return true; }
    }
    document.addEventListener('keydown', onKey, true);

    if (toolbar) {
      toolbar.addEventListener('click', function (e) {
        if (!enabled()) return;
        if(e.target.closest('[data-finish-annotation]')){finish();select(active);return;}
        var b = e.target.closest('[data-tool]');
        if (b) { select(b.getAttribute('data-tool')); return; }
        var g = e.target.closest('[data-geo="export"]');
        if (g) {
          var list = Store.all('annotations');
          UI.download('sg-markings-' + new Date().toISOString().slice(0, 10) + '.geojson', JSON.stringify(toGeoJSON(list), null, 2), 'application/geo+json');
          UI.toast('Exported ' + list.length + ' shapes as GeoJSON');
        }
      });
      toolbar.addEventListener('change', function (e) {
        if (!enabled()) return;
        if (e.target.getAttribute('data-geo') !== 'import') return;
        var f = e.target.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var obj=JSON.parse(r.result),caseId=typeof opts.incidentId==='function'?opts.incidentId():opts.incidentId;
            if(Array.isArray(obj.features))obj.features.forEach(function(f){f.properties=f.properties||{};f.properties.incident_id=caseId||null;f.properties.scope=caseId?'sit':'map';});
            var res = fromGeoJSON(obj);
            UI.toast('Imported ' + res.added + ' shapes' + (res.renamed ? ' (' + res.renamed + ' given new ids — protected/existing shapes untouched)' : '') + (res.skipped ? ', skipped ' + res.skipped : ''));
          } catch (err) { UI.toast('Import failed: ' + err.message); }
          e.target.value = '';
        };
        r.readAsText(f);
      });
    }

    U.on('store:annotations', function () {
      if (selectedId && !Store.get('annotations', selectedId)) cancel(false);
      render();
    });
    render();
    return { render: render, select: select, cancel: cancel, setVisible: setVisible, selectAnnotation: selectAnnotation, selected: function () { return selectedId; }, active: function () { return active; } };
  }

  function clearAnnotations(incidentId){
    var rows=Store.all('annotations').filter(function(a){var scope=a.scope||(a.incident_id?'sit':'map');return incidentId?scope==='sit'&&a.incident_id===incidentId:scope==='map';});
    if(!rows.length){UI.toast('No annotations to clear.');return;}
    var dialog=UI.dialog({title:'Clear all annotations?',size:'mid',body:'<p>Remove all '+rows.length+' annotations from '+esc(incidentId||'this map')+', including uploaded images? Incident, call and resource markers remain.</p>',foot:'<button class="btn" data-clear-cancel>Cancel</button><button class="btn primary" data-clear-confirm>Clear annotations</button>'});
    dialog.el.querySelector('[data-clear-cancel]').onclick=function(){dialog.close();};dialog.el.querySelector('[data-clear-confirm]').onclick=function(){rows.forEach(function(a){Store.remove('annotations',a.id);});dialog.close();U.emit('data');UI.toast('Annotations cleared.');};
  }
  // A viewport-level tooltip stays visible outside toolbar dropdowns and map clips.
  (function annotationTooltips(){
    var tip=null,current=null;
    function hide(){if(tip)tip.hidden=true;if(current){var ids=(current.getAttribute('aria-describedby')||'').split(' ').filter(function(id){return id&&id!=='annotation-toolbar-tooltip';});if(ids.length)current.setAttribute('aria-describedby',ids.join(' '));else current.removeAttribute('aria-describedby');}current=null;}
    function control(target){return target&&target.closest&&target.closest('.toolbar button,.toolbar summary,.toolbar label[title],.toolbar label[data-tooltip-title]');}
    function show(el){
      if(!el||el.disabled)return;hide();var tool=TOOLS.filter(function(t){return t.id===el.dataset.tool;})[0],title=el.getAttribute('title')||el.dataset.tooltipTitle||el.getAttribute('aria-label')||(tool&&tool.name);if(!title)return;
      if(el.hasAttribute('title')){el.dataset.tooltipTitle=title;el.removeAttribute('title');}
      if(!tip){tip=document.createElement('div');tip.id='annotation-toolbar-tooltip';tip.className='annotation-toolbar-tooltip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);}
      tip.textContent=title;tip.hidden=false;current=el;el.setAttribute('aria-describedby',((el.getAttribute('aria-describedby')||'')+' '+tip.id).trim());
      var r=el.getBoundingClientRect(),box=tip.getBoundingClientRect(),left=Math.max(8,Math.min(innerWidth-box.width-8,r.left+r.width/2-box.width/2)),top=r.bottom+8;if(top+box.height>innerHeight-8)top=r.top-box.height-8;tip.style.left=left+'px';tip.style.top=Math.max(8,top)+'px';
    }
    document.addEventListener('pointerover',function(e){var el=control(e.target);if(el&&el!==current)show(el);});
    document.addEventListener('pointerout',function(e){if(current&&current.contains(e.target)&&!current.contains(e.relatedTarget))hide();});
    document.addEventListener('focusin',function(e){show(control(e.target));});document.addEventListener('focusout',hide);document.addEventListener('pointerdown',hide);document.addEventListener('keydown',function(e){if(e.key==='Escape')hide();});window.addEventListener('resize',hide);document.addEventListener('scroll',hide,true);
  })();

  window.Draw = { colourPresets: Object.freeze(colourPresets), labelIncidentLocation:labelIncidentLocation, labelPolygon:labelPolygon, polygonMarker:polygonMarker, annotationLabel:annotationLabel, renderAnno:renderAnno, clearAnnotations:clearAnnotations, lineWidthFor:lineWidthFor, lineStyleFor:lineStyleFor, styledLines:styledLines, dragOval:dragOval, isDragPoint:isDragPoint, pointEditing:function(){return !!pointEditor;}, resizable:resizable, resizePoint:resizePoint, colorFor:colorFor, wireColor:wireColor, updateFinishButton:updateFinishButton, symbol:symbol, symbolHtml:symbolHtml, validGeometry: validGeometry, pointOptions: pointOptions, accepts: accepts, TOOLS: TOOLS, toolbarHtml: toolbarHtml, attach: attach, inlineLabel:inlineLabel, toGeoJSON: toGeoJSON, renderGeoJSON: renderGeoJSON, fromGeoJSON: fromGeoJSON };
})();
