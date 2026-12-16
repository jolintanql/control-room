/* situation.js — Screen 2: SITUATION.
   1) A LIST of the critical cases first (sorted by seriousness, then time).
   2) Click one and it opens the situation picture for that specific case.
   Only cases passing Rules.isSerious (Critical or High) get a report — the same rule as the MAP.
   Case facts live in the report column, never under the map.
   RESOURCES box: tabs UNITS / BODY CAMS / ROAD CAMS. Movable, can be made small, or closed.
   CASE MAP SHAPES: the case map is a 3D MapLibre map, not Leaflet. Its shapes (area, route,
   cordon ring) and its pins both come from the ONE shared "annotations" list and are refreshed
   on every change, so a shape drawn on the MAP screen shows up here straight away and a shape
   erased there disappears. A cordon is a centre Point + radius in metres: Leaflet can draw that
   as a real circle, MapLibre cannot, so `cordonRing` builds the same ring by hand. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  var draftMapCenter=[103.8198,1.3521];
  var view = U.lsGet('sitView', 'list');       // 'list' | 'detail'
  var curId = U.lsGet('sitCase', null);
  var incidentQuery='';
  var severityFilter='all';
  if(['all','Critical','High','Medium','Low'].indexOf(severityFilter)<0)severityFilter='all';
  var listFilter = U.lsGet('sitFilter', 'all');   // 'open' | 'all' | 'critical'
  if(!U.lsGet('incidentList104',false)){listFilter='all';U.lsSet('sitFilter','all');U.lsSet('incidentList104',true);}
  var mini = null, miniGroups = {}, miniDraw = null, bodyCleanup = null, miniStartFailed = false;

  var sitResourceFilter=Object.assign({scope:'incident',division:'all',kind:'all',status:'all'},U.lsGet('sitResourceFilter',{}));
  function sitUnitVisible(u,inc){return OperationalFilters.unit(u,'sit')&&(sitResourceFilter.scope==='all'||u.incident_id===inc.id||u.home_incident_id===inc.id);}
  var MINI_LAYERS = [
    { id: 'incident', name: 'Incident', color: '#FF4D5E' },
    { id: 'units', name: 'Units', color: '#60A5FA' },
    { id: 'calls', name: 'Calls', color: '#A78BFA' },
    { id: 'sightings', name: 'Suspect seen', color: '#FF4D5E' },
    { id: 'footagestills', name: 'POI images', color: '#60A5FA' },
    { id: 'cameras', name: 'Cameras', color: '#22D3EE' },
    { id: 'potentialroute', name: 'Potential route', color: '#FFB020' },
    { id: 'guesses', name: 'Possible places', color: '#FFB020' },
    { id: 'worship', name: 'Places of worship', color: '#F2D16B' },
    { id: 'markings', name: 'Markings', color: '#A1A1AA' }
  ];
  var miniOn = U.lsGet('miniLayers', {});
  // Restore image annotations once after separating the views, then honour toggles.
  if(!U.lsGet('sitImagesRestored93',false)){miniOn.footagestills=true;U.lsSet('miniLayers',miniOn);U.lsSet('sitImagesRestored93',true);}
  var showTags=U.lsGet('situationMapTags',true);
  MINI_LAYERS.forEach(function (l) { if (miniOn[l.id] == null) miniOn[l.id] = true; });
  if(miniOn.roadcams==null)miniOn.roadcams=miniOn.cameras!==false;
  MapView.LAYERS.forEach(function(l){if(miniOn[l.id]==null)miniOn[l.id]=l.def;});
  if(miniOn.bodycams==null)miniOn.bodycams=miniOn.cameras!==false;


  // Visibility preferences are local to this incident. They never delete source records.
  var itemVisibilityKey = 'sit.itemVisibility';
  var itemVisibility = U.lsGet(itemVisibilityKey, {}) || {};
  var mapItems = new Map(), itemPopups = new Map();
  function visibilityFor(id) {
    return itemVisibility[id] || {hidden:{}};
  }
  function hiddenItem(key, id) {
    return Object.prototype.hasOwnProperty.call(visibilityFor(id || curId).hidden, key);
  }
  function annotationItem(a) {
    var tool = Draw.TOOLS.find(function (t) { return t.id === a.tool; });
    var type = a.tool === 'image' ? 'Uploaded image' : tool ? tool.name : 'Annotation';
    return {key:'anno:'+a.id,label:Draw.annotationLabel(a)||(isSightingPin(a)?'Sighting':type),group:'Annotations',detail:type,annotationId:a.id};
  }
  function mapItem(kind, id, label, group, detail) {
    return {key:kind+':'+id,label:label,group:group,detail:detail||''};
  }
  function closeItemPopup(key) {
    itemPopups.forEach(function (popup, popupKey) {
      if (key && key !== popupKey) return;
      itemPopups.delete(popupKey);
      if(popup.remove)popup.remove();else popup.close();
    });
  }
  function showItemPopup(key, open) {
    if (hiddenItem(key)) return;
    closeItemActions();
    var family = key.indexOf('call:')===0 ? 'call:' : null;
    itemPopups.forEach(function (popup, popupKey) {
      if(family ? popupKey.indexOf(family)===0 : popupKey.indexOf('camera:')===0||popupKey.indexOf('bodycam:')===0)closeItemPopup(popupKey);
    });
    var popup = open(), item = mapItems.get(key);
    if (popup) {
      itemPopups.set(key,popup);
      var element = popup.getElement && popup.getElement();
      var footer = element && element.querySelector(element.classList.contains('camera-preview')?'footer':'.call-order-detail, .camera-preview footer');
      if(item&&footer)footer.appendChild(hideButton(item,false));
    }
    return popup;
  }
  function updateVisibility(id, change) {
    var current = visibilityFor(id);
    var next = {hidden:Object.assign({},current.hidden)};
    change(next);
    itemVisibility[id] = next;
    U.lsSet(itemVisibilityKey,itemVisibility);
    if (id !== curId) return;
    itemPopups.forEach(function (_,key) { if(hiddenItem(key,id))closeItemPopup(key); });
    if(window.POIUpdates&&mini)POIUpdates.anchor(mini);
    if (miniDraw && miniDraw.selected && miniDraw.selected() && hiddenItem('anno:'+miniDraw.selected(),id)) miniDraw.cancel(false);
    applyMini();
    if (miniDraw) miniDraw.render();
    updateVisibilityButton();
  }
  function visibilityMenu() { return U.$('[data-sit-hidden-menu]'); }
  function updateVisibilityButton() {
    var menu = visibilityMenu();
    if (!menu) return;
    var state = visibilityFor(curId), rows = Object.values(state.hidden).filter(function (row) { return !row.key.startsWith('call-label:'); }), n = rows.length;
    var count = menu.querySelector('b');
    count.textContent = n || '';
    count.hidden = !n;
    menu.querySelector('summary').setAttribute('aria-label', n ? 'Hidden items, '+n+' hidden' : 'Hidden items');
    menu.querySelector('[data-sit-items-restore]').hidden = !n;
    menu.querySelector('[data-sit-hidden-list]').innerHTML = n ? rows.map(function (row) {
      var a=row.annotationId&&Store.get('annotations',row.annotationId);
      if(a)row=annotationItem(a);
      var detail=row.detail&&row.detail!==row.label?row.detail:row.group;
      return '<div class="sit-item-row"><span><strong>'+esc(row.label)+'</strong><small>'+esc(detail)+'</small></span>'+
        '<button type="button" class="btn sm" data-sit-item-show="'+esc(row.key)+'" aria-label="Show '+esc(row.label)+'">Show</button></div>';
    }).join('') : '<p class="muted sit-hidden-empty">No hidden items</p>';
  }
  var undoNode=null, undoTimer=null;
  function clearUndo() {
    clearTimeout(undoTimer);
    if(undoNode)undoNode.remove();
    undoNode=null;
  }
  function hideMapItem(item) {
    var id=curId;
    if(!item||!id||hiddenItem(item.key,id))return;
    closeItemActions();
    updateVisibility(id,function(next){next.hidden[item.key]=item;});
    clearUndo();
    var toast=U.el('div','toast sit-hide-toast','<span role="status">'+esc(item.label)+' hidden</span><button type="button">Undo</button>');
    toast.querySelector('button').onclick=function(){
      if(hiddenItem(item.key,id))updateVisibility(id,function(next){delete next.hidden[item.key];});
      var focused=toast.contains(document.activeElement);clearUndo();
      if(focused&&visibilityMenu())visibilityMenu().querySelector('summary').focus();
      UI.toast(item.label+' shown');
    };
    U.$('#toasts').appendChild(toast);undoNode=toast;
    function scheduleUndo(){clearTimeout(undoTimer);undoTimer=setTimeout(clearUndo,6500);}
    toast.addEventListener('pointerenter',function(){clearTimeout(undoTimer);});
    toast.addEventListener('pointerleave',function(){if(!toast.contains(document.activeElement))scheduleUndo();});
    toast.addEventListener('focusin',function(){clearTimeout(undoTimer);});
    toast.addEventListener('focusout',function(e){if(!toast.contains(e.relatedTarget))scheduleUndo();});
    scheduleUndo();
  }
  function hideButton(item, compact) {
    var button=U.el('button',compact?'iconbtn sit-image-hide':'btn sm sit-hide-item',ic('eyeOff',14)+(compact?'':' Hide from map'));
    button.type='button';button.title='Hide from map';button.setAttribute('aria-label','Hide '+item.label+' from map');
    button.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();hideMapItem(item);});
    return button;
  }
  function wireHiddenMenu() {
    var menu=visibilityMenu();
    menu.querySelector('summary').insertAdjacentHTML('afterbegin',ic('eye',15));
    var moveSelected=U.$('[data-sit-move-selected]');
    moveSelected.addEventListener('click',function(){
      var annotation=Store.get('annotations',miniDraw?.selected());
      if(annotation)moveAnnotation(annotation.id);
    });
    var hideSelected=U.$('[data-sit-hide-selected]');
    hideSelected.insertAdjacentHTML('afterbegin',ic('eyeOff',14));
    hideSelected.addEventListener('click',function(){
      var id=miniDraw&&miniDraw.selected&&miniDraw.selected(), a=id&&Store.get('annotations',id);
      if(!a)return;
      hideMapItem(annotationItem(a));
      menu.querySelector('summary').focus();
    });
    menu.addEventListener('toggle',function(){
      if(!menu.open)return;
      closeItemActions();
      var panel=menu.querySelector('.sit-hidden-panel'), box=menu.getBoundingClientRect();
      panel.style.left=Math.min(0,innerWidth-12-box.left-panel.offsetWidth)+'px';
      updateVisibilityButton();
    });
    menu.addEventListener('click',function(e){
      var show=e.target.closest('[data-sit-item-show]'), all=e.target.closest('[data-sit-items-restore]');
      if(!show&&!all)return;
      updateVisibility(curId,function(next){if(all)next.hidden={};else delete next.hidden[show.dataset.sitItemShow];});
      (menu.querySelector('[data-sit-item-show]')||menu.querySelector('summary')).focus();
    });
    document.addEventListener('pointerdown',function(e){if(menu.open&&!menu.contains(e.target))menu.open=false;});
    U.on('layout',function(){if(App.screen()!=='sit'){menu.open=false;closeItemActions();clearUndo();}});
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}
    });
    updateVisibilityButton();
  }
  function confirmAnnotationDeletion(item) {
    var a=Store.get('annotations',item.annotationId);
    if(!a||a.protected)return;
    var dialog=UI.dialog({title:'Delete annotation?',size:'annotation-confirm',
      body:'<p>This annotation will be permanently removed.</p>',
      foot:'<button type="button" class="btn" data-delete-cancel>Cancel</button><button type="button" class="btn primary" data-delete-confirm>Delete</button>'});
    var cancel=dialog.el.querySelector('[data-delete-cancel]');
    cancel.onclick=function(){dialog.close();};
    dialog.el.querySelector('[data-delete-confirm]').onclick=function(){
      dialog.close();closeItemActions();
      var latest=Store.get('annotations',a.id);
      if(!latest||latest.protected)return;
      if(miniDraw&&miniDraw.selected()===a.id)miniDraw.cancel(false);
      Store.remove('annotations',a.id);UI.toast('Annotation deleted.');
    };
    cancel.focus();
  }
  var itemActions=null;
  function closeItemActions() {
    if(itemActions){var popup=itemActions;itemActions=null;popup.remove();}
  }
  function isSightingPin(annotation) {
    return annotation.tool==='pin'&&!annotation.protected&&!annotation.form_field;
  }
  function sightingDescription(outfit) {
    if(!outfit)return '';
    const choices=keys=>keys.flatMap(key=>(outfit[key]||[]).map(item=>[item.colour,item.label].filter(Boolean).join(' '))).join(', ');
    const rows=[
      ['Appearance',choices(['sex','build','age','height'])],
      ['Clothing',choices(['top','bottom','shoes','accessories'])],
      ['Weapon',outfit.weapon?.[0]?.label==='Weapon seen' ? outfit.weaponDetail||'Seen' : ''],
      ['Tattoo',outfit.tattoo?.[0]?.label==='Tattoo seen' ? outfit.tattooDetail||'Seen' : ''],
      ['Other details',outfit.notes]
    ];
    return rows.filter(([,value])=>value).map(([label,value])=>label+': '+value).join('\n');
  }
  function sightingNotes(details) {
    const previous=SubjectDescription.summary(details.outfit);
    const current=sightingDescription(details.outfit);
    const note=String(details.notes??previous).trimEnd();
    if(previous && (note===previous || note.endsWith('\n'+previous))){
      return [note.slice(0,-previous.length).trimEnd(),current].filter(Boolean).join('\n');
    }
    return note;
  }
  function openSightingPin(annotation, position) {
    closeItemActions();
    var sources=['Subject of interest 1','Subject of interest 2','Weapon','Other'];
    var details=annotation.sighting_details||{};
    var body=U.el('form','sit-pin-details',
      '<h3>Sighting details</h3>' +
      '<div class="sighting-fields">' +
      '<div class="sighting-meta-row"><select name="sightingType" aria-label="Sighting type">'+sources.map(function(source){
        return '<option value="'+source+'">'+source.replace('Subject of interest','Subject')+'</option>';
      }).join('')+'</select><input type="time" name="spotted" aria-label="Sighting time in Singapore"></div><input name="source_detail" aria-label="Other sighting type" placeholder="Specify item" maxlength="120" hidden>' +
      '<img class="sighting-image-preview" alt="Sighting image" hidden>' +
      '<textarea name="notes" aria-label="Notes" placeholder="Add sighting notes" rows="4"></textarea>'+
      '<div class="sighting-tools">'+[['image','Upload image'],['shirt','Describe clothing']].map(([icon,label])=>
        '<button type="button" class="iconbtn" data-sight-tool="'+icon+'" aria-label="'+label+'" title="'+label+'">'+ic(icon,18)+'</button>').join('')+
      '</div>'+
      '<input hidden name="photo" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp">'+
      '<p class="sighting-upload-status" role="status" hidden></p>' +
      '</div>' +
      '<button class="btn primary sm sighting-save" type="submit">Save sighting</button>');
    body.setAttribute('aria-label','Sighting details');
    for(const type of ['pointerdown','mousedown','touchstart','dblclick'])body.addEventListener(type,event=>event.stopPropagation());
    body.addEventListener('keydown',function(event){if(event.key!=='Escape')event.stopPropagation();});
    var fields=body.elements;
    function localMinute(ms){return new Date(ms+8*3600000).toISOString().slice(0,16);}
    var created=Date.parse(annotation.created_at)||Date.now();
    var initial=localMinute(created);
    if(/^\d{2}:\d{2}$/.test(details.time))initial=initial.slice(0,11)+details.time;
    if(details.spotted_at && Number.isFinite(Date.parse(details.spotted_at)))initial=localMinute(Date.parse(details.spotted_at));
    const sightingDate=initial.slice(0,10);
    fields.spotted.value=initial.slice(11,16);
    fields.spotted.required=true;
    body.querySelector('[data-sight-tool="image"]').onclick=()=>fields.photo.click();
    let outfit=details.outfit||null;
    const shirt=body.querySelector('[data-sight-tool="shirt"]');
    shirt.onclick=()=>SubjectDescription.edit(outfit,shirt,value=>{
      const previous=sightingDescription(outfit);
      const text=fields.notes.value.trimEnd();
      const observation=previous && (text===previous || text.endsWith('\n'+previous)) ? text.slice(0,-previous.length).trimEnd() : text;
      outfit=value;
      fields.notes.value=[observation,sightingDescription(outfit)].filter(Boolean).join('\n');
      shirt.setAttribute('aria-pressed',String(!!value));
    });
    shirt.setAttribute('aria-pressed',String(!!outfit));
    fields.notes.value=sightingNotes(details);
    var preview=body.querySelector('.sighting-image-preview');
    var status=body.querySelector('.sighting-upload-status');
    var submit=body.querySelector('.sighting-save');
    var source='', pending=false, request=0, imageDraft;
    var image=details.image_src||'';
    if(image){preview.src=image;preview.hidden=false;}
    function showStatus(message){
      status.textContent=message;
      status.hidden=!message;
    }
    function chooseSource(choice,focus){
      source=choice;
      fields.sightingType.value=choice;
      fields.source_detail.hidden=choice!=='Other';
      if(focus&&choice==='Other')fields.source_detail.focus();
    }
    var storedSource=details.sighting_type||'';
    chooseSource(sources.includes(storedSource)?storedSource:storedSource?'Other':sources[0],false);
    if(storedSource&&!sources.includes(storedSource))fields.source_detail.value=storedSource;
    fields.sightingType.onchange=()=>chooseSource(fields.sightingType.value,true);
    fields.photo.addEventListener('change',async function(){
      var file=fields.photo.files[0];
      if(!file)return;
      var token=++request;
      pending=true;
      submit.disabled=true;
      showStatus('Preparing image…');
      try{
        var src=await PoiUpload.read(file);
        if(token!==request||!body.isConnected)return;
        imageDraft=src;
        preview.src=src;
        preview.hidden=false;
        showStatus('');
      }catch(error){
        if(token!==request||!body.isConnected)return;
        fields.photo.value='';
        showStatus(error.message);
      }finally{
        if(token===request&&body.isConnected){pending=false;submit.disabled=false;}
      }
    });
    body.addEventListener('click',function(e){e.stopPropagation();});
    var popup=new maplibregl.Popup({className:'sit-pin-details-popup',offset:18,closeOnClick:false,focusAfterOpen:false})
      .setLngLat(position).setDOMContent(body).addTo(mini);
    popup.on('close',function(){if(itemActions===popup)itemActions=null;});
    UI.mapPopup(popup,mini);
    itemActions=popup;
    function saveSighting(e){
      e.preventDefault();
      var current=Store.get('annotations',annotation.id);
      if(!current||curId!==current.incident_id){showStatus('This sighting is no longer open.');return;}
      if(pending||!body.reportValidity())return;
      var saved=Object.assign({},current.sighting_details,{
        time:fields.spotted.value,
        outfit:outfit,
        spotted_at:new Date(sightingDate+'T'+fields.spotted.value+':00+08:00').toISOString(),
        sighting_type:source==='Other'?fields.source_detail.value.trim()||'Other':source,
        notes:fields.notes.value.trim()
      });
      if(imageDraft)saved.image_src=imageDraft;
      try{
        Store.update('annotations',annotation.id,{sighting_details:saved});
      }catch(error){
        showStatus(error.message);
        return;
      }
      closeItemActions();
      applyMini();
      UI.toast('Sighting saved.');
    }
    body.addEventListener('submit',saveSighting);

  }
  function openItemActions(item,coords,offset,focus) {
    if(!mini||!item||!coords||hiddenItem(item.key))return;
    closeItemActions();
    var menu=visibilityMenu();if(menu)menu.open=false;
    var body=U.el('div','sit-item-popover');
    body.addEventListener('click',function(e){e.stopPropagation();});
    body.appendChild(hideButton(item,false));
    var a=item.annotationId&&Store.get('annotations',item.annotationId);
    if(a&&!a.protected){
      var edit=U.el('details','sit-item-edit','<summary class="iconbtn" aria-label="More annotation actions" title="More actions">⋯</summary>'+
        (canMoveAnnotation(a)?'<button type="button" class="btn sm" data-move-annotation>Move annotation</button>':'')+
        '<button type="button" class="btn sm" data-delete-annotation>Delete annotation</button>');
      var move=edit.querySelector('[data-move-annotation]');
      if(move)move.onclick=function(){moveAnnotation(a.id);};
      edit.querySelector('[data-delete-annotation]').onclick=function(){edit.open=false;confirmAnnotationDeletion(item);};
      body.appendChild(edit);
    }
    var popup=new maplibregl.Popup({className:'sit-item-action-popup',offset:offset||18,closeButton:false,closeOnClick:false,focusAfterOpen:false})
      .setLngLat(coords).setDOMContent(body).addTo(mini);
    itemActions=popup;
    popup.on('close',function(){if(itemActions===popup)itemActions=null;});
    UI.mapPopup(popup,mini);
    if(focus)body.querySelector('button').focus();
  }
  function watchMapItem(element,item,marker) {
    if (!element||!item) return;
    function open(e) {
      e.preventDefault();e.stopPropagation();
      var a=item.annotationId&&Store.get('annotations',item.annotationId);
      openItemActions(a?annotationItem(a):item,marker.getLngLat(),marker.getOffset(),e.type==='keydown');
    }
    element.addEventListener('contextmenu',open);
    element.addEventListener('keydown',function(e){if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')open(e);});
  }
  function imageHideAction(element,item,marker) {
    watchMapItem(element,item,marker);
    var button=hideButton(item,true);
    ['pointerdown','mousedown','touchstart'].forEach(function(type){button.addEventListener(type,function(e){e.stopPropagation();});});
    (element.querySelector('.sighting-card-actions, .map-image-grip')||element).appendChild(button);
  }

  function seriousAll() { return Rules.sortIncidents(Store.where('incidents', Rules.isSerious)); }
  function filtered() {
    var l = Rules.sortIncidents(Store.all('incidents'));
    if (listFilter === 'critical') l = l.filter(function (i) { return i.severity === 'Critical'; });
    else if(listFilter==='closed')l=l.filter(function(i){return i.status==='Closed';});
    else if (listFilter === 'open') l = l.filter(function (i) { return i.status !== 'Closed'; });
    if(severityFilter!=='all')l=l.filter(function(i){return i.severity===severityFilter;});
    var query=incidentQuery.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(query)l=l.filter(function(i){return (i.id+' '+Store.incidentLabel(i)).toUpperCase().replace(/[^A-Z0-9]/g,'').indexOf(query)>=0;});
    return l;
  }
  function countsOf(inc) {
    return {
      units: Store.where('units', function (u) { return u.incident_id === inc.id; }).length,
      calls: Store.where('calls', function (c) { return c.incident_id === inc.id; }).length,
      body: Cams.bodycamsFor(inc.id).length,
      road: Cams.roadcamsFor(inc.id).length,
      sight: inc.poi_id ? Store.where('sightings', function (s) { return s.poi_id === inc.poi_id; }).length : 0
    };
  }

  function sitLayerControls(incidentOptionsOpen){
    var coverage='';
    return '<div class="map-layer-controls situation-layer-controls">'+OperationalFilters.html('sit',{on:miniOn,incidentOptionsOpen:incidentOptionsOpen,incidentId:curId,allResources:sitResourceFilter.scope==='all',coverage:coverage,layers:[['incident','Incident'],['calls','Calls'],['units','Resources'],['sightings','Suspect seen'],['footagestills','POI images'],['bodycams','Body cameras'],['potentialroute','Potential route'],['guesses','Possible places']],display:[['incidentNumbers','Incident numbers'],['incidentTypes','Incident types'],['markings','Annotations'],['highrisk','High-risk sites'],['highrise','High-rise'],['buildings3d','3D buildings']]})+'</div>';
  }
  function renderSitLayers(){var panel=U.$('#sitLayersBody');if(!panel)return;var y=panel.scrollTop;panel.innerHTML=sitLayerControls(!!panel.querySelector('.incident-more[open]'));panel.scrollTop=y;}
  var collapsedPanels=Object.assign({layers:false,report:false},U.lsGet('sit.panels.collapsed',{}));
  function syncPanelCollapse() {
    var detail=U.$('#sitDetail');
    ['layers','report'].forEach(function(key){
      var panel=U.$(key==='layers'?'#sitLayersPanel':'#report');
      var collapsed=!!collapsedPanels[key];
      panel.hidden=collapsed;
      detail.classList.toggle(key+'-out',collapsed||panel.classList.contains(key==='layers'?'sit-layers-floating':'floating'));
      U.$('[data-sit-panel-tab][data-sit-collapse="'+key+'"]').hidden=!collapsed;
      detail.classList.toggle(key+'-collapsed',collapsed);
      var control=panel.querySelector('[data-sit-collapse]');
      if(control)control.setAttribute('aria-expanded',String(!collapsed));
    });
  }
  function wirePanelCollapse() {
    U.$('#sitLayersPanel [data-sit-collapse]').innerHTML=ic('chevL',15);
    U.$$('.sit-panel-tab i').forEach(function(icon){
      icon.innerHTML=ic(icon.parentElement.dataset.sitCollapse==='layers'?'chevR':'chevL',15);
    });
    U.$('#sitDetail').addEventListener('click',function(event){
      var button=event.target.closest('[data-sit-collapse]');
      if(!button)return;
      var key=button.dataset.sitCollapse;
      if(key!=='layers'&&key!=='report')return;
      collapsedPanels[key]=!collapsedPanels[key];
      U.lsSet('sit.panels.collapsed',collapsedPanels);
      syncPanelCollapse();
      var selector='[data-sit-collapse="'+key+'"]';
      var next=collapsedPanels[key]?U.$('[data-sit-panel-tab]'+selector):U.$((key==='layers'?'#sitLayersPanel':'#report')+' '+selector);
      if(next)next.focus({preventScroll:true});
      requestAnimationFrame(function(){
        sizeMini();
      });
    });
    syncPanelCollapse();
  }
  function initSitLayersPanel(){
    var panel=U.$('#sitLayersPanel'),handle=U.$('#sitLayersHandle'),body=U.$('#sitDetail'),button=panel.querySelector('[data-sit-layers-float]');
    var state=Object.assign({floating:false,left:24,top:90},U.lsGet('sit.layers.panel.v218',{}));
    if(!U.lsGet('sit.layers.size.v182',false)){state.w=(U.lsGet('panel.left',{})||{}).w||320;U.lsSet('sit.layers.panel.v218',state);U.lsSet('sit.layers.size.v182',true);}
    function save(){U.lsSet('sit.layers.panel.v218',state);}
    function apply(){body.style.setProperty('--sit-layers-width',(state.w||320)+'px');panel.style.setProperty('--sit-layers-width',(state.w||320)+'px');panel.classList.toggle('sit-layers-floating',state.floating);body.classList.toggle('layers-out',state.floating||collapsedPanels.layers);panel.style.left=state.floating?Math.max(0,Math.min(innerWidth-(state.w||320),state.left))+'px':'';panel.style.top=state.floating?Math.max(0,Math.min(innerHeight-80,state.top))+'px':'';button.innerHTML=ic(state.floating?'dock':'float',15);button.title=state.floating?'Dock map layers on left':'Pop out map layers';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(state.floating));if(state.floating)UI.bringToFront(panel);U.emit('layout');}
    button.addEventListener('click',function(){state.floating=!state.floating;save();apply();});
    var edge=U.el('div','map-layers-resize sit-layers-resize');edge.setAttribute('role','separator');edge.setAttribute('aria-label','Resize map layers panel');edge.setAttribute('aria-orientation','vertical');edge.setAttribute('tabindex','0');edge.setAttribute('aria-valuenow',state.w||320);edge.title='Drag to resize. Double-click to reset width.';panel.appendChild(edge);
    function resizeWidth(w){var report=U.$('#report'),reserved=report&&!report.classList.contains('floating')?report.getBoundingClientRect().width:0,max=Math.max(220,Math.min(600,innerWidth-reserved-300));state.w=Math.round(Math.max(220,Math.min(max,w)));edge.setAttribute('aria-valuenow',state.w);edge.setAttribute('aria-valuemin',220);edge.setAttribute('aria-valuemax',max);apply();}
    edge.addEventListener('pointerdown',function(e){if(e.button!==0)return;e.preventDefault();e.stopPropagation();var x=e.clientX,w=panel.getBoundingClientRect().width;edge.setPointerCapture(e.pointerId);panel.classList.add('panel-resizing');function move(ev){resizeWidth(w+ev.clientX-x);}function end(){edge.removeEventListener('pointermove',move);edge.removeEventListener('pointerup',end);edge.removeEventListener('pointercancel',end);panel.classList.remove('panel-resizing');save();U.emit('layout');}edge.addEventListener('pointermove',move);edge.addEventListener('pointerup',end);edge.addEventListener('pointercancel',end);});
    edge.addEventListener('dblclick',function(){delete state.w;save();apply();});
    edge.addEventListener('keydown',function(e){if(['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;e.preventDefault();resizeWidth(e.key==='Home'?220:e.key==='End'?600:panel.getBoundingClientRect().width+(e.key==='ArrowRight'?20:-20));save();});

    handle.addEventListener('pointerdown',function(e){if(e.button!==0||e.target.closest('button'))return;e.preventDefault();var rect=panel.getBoundingClientRect(),x=e.clientX,y=e.clientY,moving=false;handle.setPointerCapture(e.pointerId);
      function move(ev){if(!moving&&Math.hypot(ev.clientX-x,ev.clientY-y)<5)return;if(!moving){moving=true;state.floating=true;state.left=rect.left;state.top=rect.top;apply();}state.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,rect.left+ev.clientX-x));state.top=Math.max(0,Math.min(innerHeight-60,rect.top+ev.clientY-y));panel.style.left=state.left+'px';panel.style.top=state.top+'px';}
      function end(){handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);if(moving)save();}
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
    });
    handle.addEventListener('keydown',function(e){if(e.target!==handle)return;if(e.key==='Enter'){state.floating=!state.floating;save();apply();return;}if(state.floating&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)>=0){e.preventDefault();state.left+=e.key==='ArrowLeft'?-20:e.key==='ArrowRight'?20:0;state.top+=e.key==='ArrowUp'?-20:e.key==='ArrowDown'?20:0;save();apply();}});
    panel.addEventListener('pointerdown',function(){if(state.floating)UI.bringToFront(panel);});window.addEventListener('resize',apply);apply();
  }
  // ---------- list view ----------
  function hasOpsPlan(inc){
    if(inc.has_ops_plan!=null)return inc.has_ops_plan===true||inc.has_ops_plan==='true'||inc.has_ops_plan===1||inc.has_ops_plan==='1';
    if(inc.ops_plan_id)return true;
    var plan=inc.ops_plan;
    if(typeof plan==='string'){var value=plan.trim();return !!value&&!/^(none|false|null|not available)$/i.test(value);}
    return !!plan&&typeof plan==='object'&&Object.keys(plan).length>0;
  }
  var expandedIncidentGroups = new Set();
  var incidentListMarkup = null;

  function incidentRow(inc, master, children) {
    var closed=inc.status==='Closed',plan=hasOpsPlan(inc);
    var description=inc.description||inc.summary||inc.title||'';
    var rowId='sit-incident-'+inc.id;
    if(Store.isIncidentDraft(inc))return '<tr data-open-case="'+esc(inc.id)+'"><td><button class="incident-row-open" data-open-case="'+esc(inc.id)+'" aria-label="Open blank incident"><b class="mono">INC_</b></button></td><td colspan="6" class="incident-description muted">Blank incident</td></tr>';
    var parent=master||Rules.masterIncident(inc);
    var expanded=expandedIncidentGroups.has(inc.id);
    var count=children.length;
    var control=count?'<button type="button" class="incident-links-toggle" data-incident-links="'+esc(inc.id)+'" aria-expanded="'+expanded+'" aria-controls="'+
      esc(children.map(function(child){return 'sit-incident-'+child.id;}).join(' '))+'">'+ic('chevR',14)+' '+count+' linked</button>':'';
    var urgencyRank=['Most Urgent','Urgent','Non Urgent'];
    var ownUrgency=urgencyRank.indexOf(Rules.incidentUrgency(inc));
    var higher=children.filter(function(child){
      var rank=urgencyRank.indexOf(Rules.incidentUrgency(child));
      return child.status!=='Closed' && rank!==-1 && (ownUrgency===-1||rank<ownUrgency);
    }).map(Rules.incidentUrgency).sort(function(a,b){return urgencyRank.indexOf(a)-urgencyRank.indexOf(b);})[0];
    var branch=master?' class="incident-linked-row" data-linked-to="'+esc(master.id)+'"'+(expandedIncidentGroups.has(master.id)?'':' hidden'):'';
    var note=parent&&!master?'<small>Linked to '+esc(Store.incidentLabel(parent))+'</small>':'';
    var urgency=esc(Rules.incidentUrgency(inc)||'—');
    return '<tr id="'+esc(rowId)+'" data-open-case="'+esc(inc.id)+'" title="'+esc(description)+'"'+branch+'><td><button class="incident-row-open" data-open-case="'+esc(inc.id)+'" title="'+esc(description)+'"><b class="mono">'+esc(Store.incidentLabel(inc))+'</b></button>'+control+note+'</td><td class="incident-description">'+esc(inc.title)+'</td><td>'+esc(inc.place)+'<small>'+esc(inc.division)+'</small></td><td>'+urgency+(higher?'<small class="incident-linked-urgency">Linked: '+esc(higher)+'</small>':'')+'</td><td>'+(plan?'Available':'No Ops Plan')+'</td><td>'+(closed?'Closed':'Open')+'</td><td class="mono">'+(inc.reported_at_ms?U.hhmm(inc.reported_at_ms):'')+'</td></tr>';
  }

  function incidentRows(list) {
    var included=new Set(list.map(function(incident){return incident.id;}));
    return list.map(function(incident){
      var master=Rules.masterIncident(incident);
      if(master&&included.has(master.id))return '';
      var children=Rules.linkedIncidents(incident).filter(function(child){return included.has(child.id);});
      return incidentRow(incident,null,children)+children.map(function(child){return incidentRow(child,incident,[]);}).join('');
    }).join('');
  }

  function renderList() {
    var previousTable=U.$('#sitList .incident-list-wrap');
    var activeGroup=document.activeElement?.dataset.incidentLinks;
    var focused=document.activeElement&&document.activeElement.matches('[data-sit-incident-search]'),selection=focused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
    U.$('#sitList').hidden = false;
    U.$('#sitDetail').hidden = true;
    U.$('#screen-sit').classList.add('list-mode');
    var list=filtered();
    var markup='<div class="board-head"><h1>Incidents</h1><span class="incident-list-count" aria-live="polite">'+list.length+' incidents</span><div class="incident-list-filters"><div class="seg">'+[['all','All'],['open','Open'],['closed','Closed']].map(function(f){return '<button data-sfilter="'+f[0]+'" class="'+(listFilter===f[0]?'on':'')+'">'+f[1]+'</button>';}).join('')+'</div></div></div><div class="incident-list-wrap"><table class="incident-list"><thead><tr><th>Incident number</th><th>Description</th><th>Location</th><th>Urgency</th><th>Ops Plan</th><th>Status</th><th>Reported</th></tr></thead><tbody>'+incidentRows(list)+'</tbody></table>'+(list.length?'':'<div class="empty">No incidents match this filter.</div>')+'</div>';
    if(markup===incidentListMarkup)return;
    incidentListMarkup=markup;
    U.$('#sitList').innerHTML=markup;
    if(previousTable){
      var table=U.$('#sitList .incident-list-wrap');
      table.scrollTop=previousTable.scrollTop;
      table.scrollLeft=previousTable.scrollLeft;
    }
    if(activeGroup)U.$$('[data-incident-links]',U.$('#sitList')).find(function(button){return button.dataset.incidentLinks===activeGroup;})?.focus({preventScroll:true});
    if(focused){var input=U.$('#sitList').querySelector('[data-sit-incident-search]');input.focus({preventScroll:true});if(selection&&selection[0]!=null)input.setSelectionRange(selection[0],selection[1]);}
  }

  function cardHtml(inc) {
    var c = countsOf(inc);
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; }).slice(0, 3);
    return '<button class="casecard" data-open-case="' + esc(inc.id) + '">' +
      '<div class="thumbmap"><canvas data-thumb="' + esc(inc.id) + '"></canvas>' +
      '<div class="ctop"><span>' + UI.sevBadge(inc.severity) + '</span></div></div>' +
      '<div class="cbody"><div class="cmeta"><span class="mono">' + esc(inc.id) + '</span><span>·</span><span>' + esc(inc.type) + '</span><span>·</span><span>' + U.hhmm(inc.reported_at_ms) + ' SGT</span></div>' +
      '<h3>' + esc(inc.title) + '</h3>' +
      '<div class="cmeta"><span>' + esc(inc.place) + '</span><span>·</span><span>' + esc(inc.division) + '</span></div>' +
      '<div class="cmeta" style="margin-top:6px">' + units.map(function (u) { return '<span class="badge outline">' + esc(u.callsign) + '</span>'; }).join('') +
      (c.units > 3 ? '<span class="badge outline">+' + (c.units - 3) + '</span>' : '') + '</div>' +
      '<div class="ccard-facts">' +
      '<div><b>' + c.units + '</b>units</div><div><b>' + c.calls + '</b>calls</div><div><b>' + c.body + '</b>bwc</div>' +
      '<div><b>' + c.road + '</b>road cams</div>' + (inc.poi_id ? '<div><b>' + c.sight + '</b>reports</div>' : '') + '</div>' +
      '</div></button>';
  }

  // Small picture of the case area, drawn straight from the same data as the big map.
  function paintThumb(cv) {
    var inc = Store.get('incidents', cv.getAttribute('data-thumb'));
    if (!Store.validLocation(inc)) return;
    var w = cv.width = 640, h = cv.height = 360, c = cv.getContext('2d');
    var pts = [[inc.lat, inc.lng]];
    var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
    var calls = Store.where('calls', function (c2) { return c2.incident_id === inc.id; });
    var cams = Cams.roadcamsFor(inc.id);
    units.forEach(function (u) { pts.push([u.lat, u.lng]); });
    calls.forEach(function (x) { pts.push([x.lat, x.lng]); });
    cams.forEach(function (x) { pts.push([x.lat, x.lng]); });
    var minLat = Math.min.apply(null, pts.map(function (p) { return p[0]; })) - 0.004;
    var maxLat = Math.max.apply(null, pts.map(function (p) { return p[0]; })) + 0.004;
    var minLng = Math.min.apply(null, pts.map(function (p) { return p[1]; })) - 0.004;
    var maxLng = Math.max.apply(null, pts.map(function (p) { return p[1]; })) + 0.004;
    function X(p) { return (p[1] - minLng) / (maxLng - minLng) * w; }
    function Y(p) { return h - (p[0] - minLat) / (maxLat - minLat) * h; }
    c.fillStyle = '#0B0B0D'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1;
    for (var g = 0; g <= 8; g++) {
      c.beginPath(); c.moveTo(w * g / 8, 0); c.lineTo(w * g / 8, h); c.stroke();
      c.beginPath(); c.moveTo(0, h * g / 8); c.lineTo(w, h * g / 8); c.stroke();
    }
    // roads: connect the points as a rough web
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 6; c.lineCap = 'round';
    var ordered = pts.slice().sort(function (a, b) { return a[1] - b[1]; });
    c.beginPath();
    ordered.forEach(function (p, i) { var x = X(p), y = Y(p); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); });
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, Y(inc)); c.lineTo(w, Y(inc)); c.stroke();
    function dot(p, color, r, glow) {
      var x = X(p), y = Y(p);
      if (glow) { var gd = c.createRadialGradient(x, y, 0, x, y, r * 3.2); gd.addColorStop(0, color); gd.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gd; c.beginPath(); c.arc(x, y, r * 3.2, 0, 7); c.fill(); }
      c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 2; c.stroke();
    }
    units.forEach(function (u) { dot([u.lat, u.lng], '#60A5FA', 5); });
    calls.forEach(function (x) { dot([x.lat, x.lng], '#A78BFA', 4); });
    cams.forEach(function (x) { dot([x.lat, x.lng], '#22D3EE', 4); });
    dot([inc.lat, inc.lng], inc.severity === 'Critical' ? '#FF4D5E' : '#FFB020', 8, true);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.font = 'bold 15px ui-monospace, monospace';
    c.fillText(inc.place.toUpperCase(), 14, h - 14);
    c.fillStyle = 'rgba(255,255,255,.32)'; c.fillText('CASE AREA — SHOWN FROM LIVE DATA', 14, 22);
  }

  // ---------- detail view ----------
  var lastResourceCase=null;
  function revealCaseResources(){
    OperationalFilters.clearResourceFilters('sit');
    miniOn.units=true;
    U.lsSet('miniLayers',miniOn);
  }
  function openCase(id) {
    var inc = Store.get('incidents', id);
    if (!inc) { UI.toast('Incident not found.'); return; }
    if(inc.demo_scenario&&!U.lsGet('demo.evidence.v143',false)){miniOn.potentialroute=true;miniOn.cameras=true;miniOn.calls=true;miniOn.footagestills=true;U.lsSet('miniLayers',miniOn);U.lsSet('demo.evidence.v143',true);}
    if(curId!==id){
      CameraCoverage.clear(mini);
      LocationScan.forMap(U.$('#sitMapWrap')).reset();
      closeCaseOverlays();
      clearMiniMarkers();
      mapItems.clear();
    }
    if(id!=='INC-0412'&&id!=='INC-0423')U.lsSet('sitRecentCase',id);
    curId = id; view = 'detail';
    U.lsSet('sitCase', id); U.lsSet('sitView', 'detail');
    render();
  }
  function closeCaseOverlays() {
    if(cancelMapPlacement)cancelMapPlacement();
    clearTimeout(miniFitTimer);
    [Cams.closePreview,closeItemPopup,closeItemActions,closeBody,clearUndo,function(){
      var menu=visibilityMenu();if(menu)menu.open=false;
    }].forEach(function(close){
      try{close();}catch(error){console.warn('Could not close a situation overlay',error);}
    });
  }
  function backToList() {
    closeCaseOverlays();
    lastResourceCase=null;
    view = 'list'; U.lsSet('sitView', 'list'); render();
  }

  var caseBarMarkup=null;
  function caseShortcuts(inc,list) {
    // Keep the primary case and draft pinned, and remember the last other case opened.
    var primary=Store.get('incidents','INC-0412'), draft=Store.get('incidents','INC-0423');
    var fixed=[primary,draft].filter(Boolean);
    var other=fixed.some(function(row){return row.id===inc.id;})
      ? Store.get('incidents',U.lsGet('sitRecentCase',null)) : inc;
    if(!other||fixed.some(function(row){return row.id===other.id;})){
      other=list.find(function(row){return !fixed.some(function(pin){return pin.id===row.id;});});
    }
    return [primary,other,draft].filter(Boolean);
  }
  function renderCaseBar(inc,list) {
    var bar=U.$('#caseBar');
    var markup='<button type="button" class="back" data-sback>'+ic('chevL',14)+' Back to incidents</button>'+
      '<span class="muted" style="font-size:.82em;letter-spacing:.08em;font-weight:700;white-space:nowrap;margin-left:6px">JUMP TO</span>'+
      caseShortcuts(inc,list).map(function(row){
        return '<button type="button" class="case-tab" data-case="'+esc(row.id)+'"><b>'+esc(Store.incidentLabel(row))+'</b></button>';
      }).join('')+

      '<div class="case-bar-activity"><span>Last updated <span data-case-last-updated></span></span></div>';
    // Live updates must not replace a tab while it is focused or being clicked.
    if(markup!==caseBarMarkup){
      bar.innerHTML=markup;caseBarMarkup=markup;
      U.$$('[data-case]',bar).forEach(function(button){
        button.addEventListener('click',function(){openCase(button.dataset.case);});
      });
      bar.querySelector('[data-sback]').addEventListener('click',backToList);
    }
    U.$$('[data-case]',bar).forEach(function(button){
      var row=Store.get('incidents',button.dataset.case), selected=button.dataset.case===inc.id;
      button.classList.toggle('on',selected);
      if(selected)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
      if(row)button.setAttribute('data-incident-description',row.description||row.summary||row.title||'Blank incident');
    });
    refreshCaseActivity(inc);
  }
  function renderDetail() {
    U.$('#sitList').hidden = true;
    U.$('#sitDetail').hidden = false;
    U.$('#screen-sit').classList.remove('list-mode');
    var list = filtered();
    var inc = Store.get('incidents', curId);
    if (!inc) { inc = list[0] || Rules.sortIncidents(Store.all('incidents'))[0]; curId = inc ? inc.id : null; U.lsSet('sitCase', curId); }
    if(inc?.sudden_rush && lastResourceCase!==inc.id){
      revealCaseResources();
      sitResourceFilter.scope='incident';
      U.lsSet('sitResourceFilter',sitResourceFilter);
    }
    lastResourceCase=inc?.id;

    U.$('#simulatorHost').innerHTML = inc && window.Manhunt ? Manhunt.html(inc) : '';
    if (!inc) { clearReportWidgets();clearSuddenRush();caseBarMarkup=null;U.$('#caseBar').innerHTML = '<span class="muted">No incidents.</span>'; U.$('#report').innerHTML = '<div class="empty">No incidents.</div>'; return; }
    if(inc.id!=='INC-0412'&&inc.id!=='INC-0423')U.lsSet('sitRecentCase',inc.id);
    renderCaseBar(inc,list);
    var rep = U.$('#report'), st = rep.scrollTop, same = rep.getAttribute('data-case') === inc.id;
    restoreEvidenceVisibility(inc);
    updateVisibilityButton();
    var sectionScroll=clearReportWidgets();
    rep.innerHTML = reportHtml(inc);
    refreshSuddenRush(inc);
    SituationSummary.mount(inc);
    renderSitLayers();
    rep.setAttribute('data-case', inc.id);
    rep.scrollTop = same ? st : 0;
    Person.paintAll(rep);
    Person.wirePhotos(rep);
    mountReportWidgets(inc,same?sectionScroll:new Map());
    if (!same) closeBody();
    renderCF(inc);
    renderStills(inc);
    applyLock();
    ensureReportChrome();
    MapMeasure.forMap(U.$('#sitMapWrap')).setIncident(inc.id);
    openMini(inc);
  }

  // Applies the master/slave rule. With the switch ON the report is an accordion: one module
  // is open at a time, and inside it only the sub-heading you asked for is open.
  // With it OFF, every heading folds on its own.
  //   openEl  — the heading element that was clicked (its module becomes the open one)
  //   subKey  — a sub-heading to leave open inside that module
  function applyLock(openEl, subKey) {
    var on = locked();
    var secs = U.$$('#report .rsec');
    var modules = secs.filter(function (s) { return !s.closest('.subs'); });
    if (on) {
      // work out which module should be the open one
      var mod = null;
      if (openEl) {
        var owner = openEl.parentNode;
        mod = owner.closest('.subs') ? owner.closest('.rsec.has-subs') : owner;
        if (mod && mod.getAttribute('data-sec') && openEl.parentNode.closest('.subs') && !subKey) subKey = openEl.parentNode.getAttribute('data-sec');
      }
      if (!mod) {
        var marked = modules.filter(function (s) { return s.getAttribute('data-open') === '1'; });
        mod = marked[0] || modules.filter(function (s) { return !s.classList.contains('folded'); })[0] || modules[1] || modules[0];
      }
      // opening a module that has sub-modules also opens its first sub-heading, so the
      // user is not left looking at an open module with nothing inside
      if (!subKey && mod) {
        var firstSub = mod.querySelector('.subs > .rsec');
        if (firstSub) subKey = firstSub.getAttribute('data-sec');
      }
      var modKey = mod ? mod.getAttribute('data-sec') : null;
      secs.forEach(function (s) {
        var key = s.getAttribute('data-sec');
        var isSub = !!s.closest('.subs');
        var open;
        if (isSub) open = (s.closest('.rsec.has-subs') === mod) && key === subKey;
        else open = key === modKey;
        s.classList.toggle('folded', !open);
        s.setAttribute('data-open', open ? '1' : '0');
        var hd = s.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(open));
      });
    } else {
      secs.forEach(function (s) {
        var key = s.getAttribute('data-sec');
        var empty = !s.querySelector('.own') || s.querySelector('.own').textContent.trim() === '';
        var foldedDefault = s.id==='mod-linked-incidents'?!!s.querySelector('.incident-links-empty'):key.indexOf('.calls') !== -1;
        var fold = empty ? true : UI.isFolded(key, foldedDefault);
        s.classList.toggle('folded', fold);
        s.removeAttribute('data-open');
        var hd = s.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(!fold));
      });
    }
    var lockBtn = U.$('[data-lock]');
    if (lockBtn) {
      lockBtn.classList.toggle('on', on);
      lockBtn.setAttribute('aria-pressed', String(on));
      lockBtn.innerHTML = ic(on ? 'lock' : 'layers', 13) + (on ? ' One at a time' : ' Fold as a set');
      lockBtn.title = on ? 'Only one heading stays open; the rest fold with it' : 'Each heading folds on its own';
    }
  }

  function render() {
    if (view === 'list') renderList(); else renderDetail();
  }

  // ---------- foldable report section (same fold store as every other section) ----------
  function rsec(key, title, body, opts) {
    opts = opts || {};
    // A section folds itself when there is nothing to show; otherwise it remembers the
    // user's choice. 'own' is what the module shows on its own, 'subs' are its slaves.
    var empty = !body || body.replace(/<[^>]*>/g, '').trim() === '' || /^\s*<div class="empty"/.test(String(body));
    var f = empty ? true : UI.isFolded(key, opts.folded);
    var own = body;
    if (opts.own != null) {
      own = opts.own;
      if (opts.subs) own += '<div class="subs">' + opts.subs + '</div>';
    }
    var widget = '<section class="sec rsec' + (f ? ' folded' : '') + (opts.subs ? ' has-subs' : '') + '" data-sec="' + esc(key) + '"' +
      (opts.id ? ' id="' + esc(opts.id) + '"' : '') + '>' +
      '<div class="sec-head" role="button" tabindex="0" aria-expanded="' + (!f) + '" title="' +
      (opts.id?'Click to fold or open. Drag to pop out.':'Click to fold or open') + '">' +
      ic('chevD', 13, 'chev') + '<span class="ttl">' + esc(title) + '</span>' +
      (opts.count != null && opts.count !== '' ? '<span class="cnt"' + (opts.cntKey ? ' data-cnt="' + opts.cntKey + '"' : '') + '>' + esc(String(opts.count)) + '</span>' : '') +
      (opts.tag ? '<span class="mtag">' + esc(opts.tag) + '</span>' : '') + '</div>' +
      (opts.id?'<button type="button" class="iconbtn report-widget-toggle" data-report-widget-toggle></button>':'') +
      '<div class="sec-body"><div class="own">' + own + '</div></div>' +
      (opts.id?reportResizeHandle(title):'') + '</section>';
    if(!opts.id)return widget;
    return '<div class="report-widget-slot" data-report-widget-slot="'+esc(opts.id)+'" data-widget-title="'+esc(title)+'">'+widget+'</div>';
  }

  // The master/slave setting: when locked, only the first heading of each module shows and
  // everything subordinate to it folds away. One switch rules them all.
  function locked() { return U.lsGet('rp.lock', false) === true; }

  // ---------- Person of Interest ----------
  var subjectSightingsOpen=new Map();

  function recordCaption(poi){
    if(poi.identity_state!=='confirmed'||!poi.confirmed_record_id)return '';
    var saved=Store.get('identity_candidates',poi.confirmed_record_id);
    var bundled=(window.SEED.identity_candidates||[]).find(function(record){return record.id===poi.confirmed_record_id;});
    var record=Object.assign({},bundled,saved);
    var history=Store.listValue(record.record_history);
    var historyHtml=history.length?'<ul class="subject-record-history">'+history.map(function(entry){var date=String(entry.date||'').slice(0,4),summary=[entry.title,entry.status].filter(Boolean).join(' · ');return '<li>'+(date?'<b>'+esc(date)+'</b>':'')+(summary?'<span>'+esc(summary)+'</span>':'')+'</li>';}).join('')+'</ul>':'No history on file';
    return '<dl class="subject-record-caption"><dt>IC</dt><dd>'+esc(record.training_ic||'Unavailable')+'</dd><dt>History</dt><dd>'+historyHtml+'</dd><dt>Marks</dt><dd>'+esc(record.distinguishing_mark||'None recorded')+'</dd></dl>';
  }
  var selectedSubjectByCase={};
  function selectedSubject(inc){
    if(!inc)return null;
    var subject=Store.get('pois',selectedSubjectByCase[inc.id]);
    return subject&&subject.incident_id===inc.id?subject:Store.poiForIncident(inc);
  }
  function subjectSelector(inc,active){
    var subjects=Store.where('pois',function(person){return person.incident_id===inc.id;});
    if(subjects.length<2)return '';
    return '<div class="subject-switch" role="group" aria-label="Select subject">'+subjects.map(function(person,index){
      var image=Rules.bestImage(Store.where('poi_images',function(img){return img.poi_id===person.id;}));
      return '<button type="button" data-select-subject="'+esc(person.id)+'" aria-pressed="'+(active.id===person.id)+'">'+
       (image?'<img src="'+esc(image.src)+'" alt="">':'')+'<span>Suspect '+(index+1)+'</span></button>';
    }).join('')+'</div>';
  }
  function subjectDescriptionHtml(poi,hideObserved) {
    var observed=poi.operator_description||{};
    function values(keys){
      return keys.flatMap(function(key){return (observed[key]||[]).map(function(item){
        return [item.colour,item.label].filter(Boolean).join(' ');
      });}).filter(Boolean);
    }
    var clothing=values(['top','bottom','shoes','accessories']);
    var features=values(['sex','age','height','build']);
    if(!clothing.length&&!hideObserved)clothing=Store.listValue(poi.clothing);
    if(!features.length&&!hideObserved)features=Store.listValue(poi.features);
    var fields=[['Appearance',features],['Clothing',clothing]];
    var body=fields.filter(function(pair){return pair[1].length;}).map(function(pair){
      return '<div><dt>'+pair[0]+'</dt><dd>'+pair[1].map(esc).join(' · ')+'</dd></div>';
    }).join('');
    return '<section class="subject-appearance"><div class="subject-appearance-head"><h3>Description</h3>'+
      '<button type="button" class="btn sm" data-subject-outfit="'+esc(poi.id)+'">'+
      (SubjectDescription.summary(poi.operator_description)?'Edit description':'Describe subject')+'</button></div>'+
      (body?'<dl>'+body+'</dl>':'')+(observed.notes?'<p>'+esc(observed.notes)+'</p>':'')+
      (body||observed.notes?'':'<p class="muted">No description recorded.</p>')+'</section>';
  }

  function subjectSightingsHtml(poi) {
    var rows=Store.where('sightings',function(row){return row.poi_id===poi.id&&row.motion!==false;})
      .sort(function(a,b){return (b.time_ms||0)-(a.time_ms||0);});
    if(!rows.length)return '';
    return '<details class="subject-sightings" data-subject-sightings="'+esc(poi.id)+'"'+
      (subjectSightingsOpen.get(poi.id)?' open':'')+'><summary>Sightings <span>'+rows.length+'</span></summary><ul>'+
      rows.map(function(row){
        var meta=[row.source,row.verification].filter(Boolean).join(' · ');
        var time=Number.isFinite(row.time_ms)?U.hhmm(row.time_ms):'—';
        var content='<time>'+esc(time)+'</time><span><strong>'+esc(row.note||'Sighting')+'</strong>'+
          (meta?'<small>'+esc(meta)+'</small>':'')+'</span>';
        return '<li>'+(Store.validLocation(row)?'<button type="button" data-subject-sighting="'+esc(row.id)+'" data-fly="'+
          row.lat+','+row.lng+'">'+content+'</button>':'<div>'+content+'</div>')+'</li>';
      }).join('')+'</ul></details>';
  }

  function stillsHtml(inc) {
    var poi=selectedSubject(inc);
    if(!poi)return '<div class="stills-empty">No person of interest on this case.</div>';
    var opening=openingCallOnly(inc.id);
    var image=opening?null:Rules.bestImage(Store.where('poi_images',function(img){return img.poi_id===poi.id;}));
    var identity=poi.identity_state;
    return subjectSelector(inc,poi)+'<div class="stills-body">'+
      '<div class="stills-name"><span>'+esc(identity==='confirmed'?'Confirmed suspect':identity==='candidates'?'UDS candidates':identity==='unverified'?'Unverified POI':poi.role==='Suspect'?'Suspect name':'Name')+'</span><strong>'+
      esc(identity&&identity!=='confirmed'?'Identity pending':poi.name||'Name unavailable')+'</strong></div>'+
      (image?'<div class="stills-row"><button type="button" class="still" data-subject-photo="'+esc(image.id)+'" data-poi="'+esc(poi.id)+'" aria-label="'+
        esc('View image of '+poi.name)+'" title="'+esc(image.camera_id||image.source)+'"><span class="ph"><img data-poi-image="'+esc(image.id)+'" src="'+
        esc(image.src)+'" alt="'+esc(poi.name)+'" loading="eager" decoding="async"></span><span class="cap"><span>'+esc(image.camera_id||image.source)+
        '</span>'+(image.camera_id?'<time>'+esc(FootageStills.sightingTime({image:image}))+'</time>':'')+'</span></button></div>'+
        (image.match_confidence&&identity!=='confirmed'?'<div class="stills-match">'+esc(image.match_confidence)+'% match confidence · provisional</div>':''):
        '<div class="stills-empty">No pictures yet.</div>')+
      (!opening?recordCaption(poi):'')+
      (identity==='candidates'&&!opening?SubjectReview.identityHtml(poi,image):'')+
      subjectDescriptionHtml(poi,opening)+(opening?'':subjectSightingsHtml(poi))+'</div>';
  }

  function renderStills(inc) {
    var widget=U.$('#mod-person'),content=widget?.querySelector('[data-stills-content]');
    if(!content)return;
    var markup=stillsHtml(inc);
    if(content._subjectMarkup===markup)return;
    var focused=content.contains(document.activeElement)?document.activeElement:null;
    var attribute=focused&&['data-subject-photo','data-subject-outfit','data-subject-sighting','data-select-subject','data-subject-sightings']
      .find(function(key){return focused.hasAttribute(key)||focused.parentElement?.hasAttribute(key);});
    var value=attribute&&(focused.getAttribute(attribute)||focused.parentElement.getAttribute(attribute));
    content._subjectMarkup=markup;
    content.innerHTML=markup;
    Person.wirePhotos(content);
    if(attribute&&value){
      var replacement=content.querySelector('['+attribute+'="'+CSS.escape(value)+'"]');
      (attribute==='data-subject-sightings'?replacement?.querySelector('summary'):replacement)?.focus({preventScroll:true});
    }
  }

  // ---------- report ----------
  var caseDateTime = new Intl.DateTimeFormat('en-SG', {
    timeZone:'Asia/Singapore', day:'2-digit', month:'short', year:'numeric',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
  });

  function refreshCaseActivity(inc) {
    var stamp=U.$('[data-case-last-updated]');
    if(!stamp)return;
    var latest=-Infinity,now=Date.now();
    function record(timestamp){
      if(Number.isFinite(timestamp)&&timestamp<=now&&timestamp>latest)latest=timestamp;
    }
    record(inc.reported_at_ms);
    record(inc.updated_at_ms);
    ['calls','sightings','ops_actions','intel_log','deployments'].forEach(function(table){
      Store.where(table,function(row){return row.incident_id===inc.id;}).forEach(function(row){
        if(table==='deployments'){
          ResponseTiming.milestones(row).forEach(record);
          record(row.engaged_at_ms);
          record(row.engagement_ended_at_ms??row.released_at_ms);
        }else record(row.time_ms);
      });
    });
    var date=Number.isFinite(latest)?new Date(latest):null;
    var markup=date?'<time datetime="'+date.toISOString()+'">'+esc(caseDateTime.format(date))+'</time>':'Not recorded';
    if(stamp.innerHTML!==markup)stamp.innerHTML=markup;
  }

  // Recover the hidden demo images once, including a saved direct-detail view.
  function restoreEvidenceVisibility(inc) {
    if(!inc.demo_scenario||U.lsGet('demo.images.v145',false))return;
    miniOn.footagestills=true;miniOn.cameras=true;
    U.lsSet('miniLayers',miniOn);U.lsSet('demo.images.v145',true);
  }
  function orderedCalls(inc) { return Pins.orderedCalls(inc.id); }
  function callsHtml(inc) {
    var calls=orderedCalls(inc);
    if (!calls.length) return '<p class="incident-links-empty">No calls recorded</p>';
    return '<ol class="evidence-call-order">'+calls.map(function(c,i){
      var summary=Pins.callSummary(c)||c.id;
      return '<li><button type="button" class="evidence-call-row" data-call-id="'+esc(c.id)+'" data-fly="'+c.lat+','+c.lng+'" title="'+esc(summary)+'">'+
        '<span class="evidence-call-number">'+(i+1)+'</span><span class="map-call-time">'+U.hhmmss(c.time_ms)+'</span>'+
        '<span class="map-call-summary">'+esc(summary)+'</span></button></li>';
    }).join('')+'</ol>';
  }

  function incidentLinksContent(inc) {
    var master=Rules.masterIncident(inc);
    var linked=Rules.linkedIncidents(master||inc).filter(function(row){return row.id!==inc.id;});
    var cases=master?[master,...linked]:linked;
    var content=cases.length?'<ul class="incident-links-list">'+cases.map(function(row){
      var status=/^(closed|resolved)$/i.test(row.status||'')?'Closed':'Open';
      var meta=[row===master?'Master incident':null,Rules.incidentUrgency(row),status].filter(Boolean).join(' · ');
      return '<li><button type="button" class="incident-report-link" data-open-linked-case="'+esc(row.id)+'">'+
        '<b>'+esc(Store.incidentLabel(row))+'</b><span>'+esc(row.title)+'</span><small>'+esc(meta)+'</small></button></li>';
    }).join('')+'</ul>':'<p class="incident-links-empty">No linked incidents</p>';
    return {count:cases.length,content:content};
  }

  function incidentLinksReport(inc){
    if(Store.isIncidentDraft(inc))return '';
    var links=incidentLinksContent(inc);
    return rsec('rp.'+inc.id+'.linkedIncidents','Linked Incidents',links.content,
      {id:'mod-linked-incidents',count:links.count+' linked',folded:!links.count});
  }

  function refreshIncidentLinks(inc){
    var section=U.$('#mod-linked-incidents');
    if(!section)return;
    var links=incidentLinksContent(inc),count=section.querySelector('.sec-head .cnt');
    var body=section.querySelector(':scope > .sec-body > .own');
    count.textContent=links.count+' linked';
    if(body.innerHTML===links.content)return;
    var focused=body.contains(document.activeElement)?document.activeElement.dataset.openLinkedCase:null;
    body.innerHTML=links.content;
    if(focused){
      var next=body.querySelector('[data-open-linked-case="'+CSS.escape(focused)+'"]')||section.querySelector('.sec-head');
      next.focus({preventScroll:true});
    }
  }

  function reportHtml(inc) {
    if(inc.id==='INC-0423'&&window.IncidentForm)return IncidentForm.sidePanel(inc);
    var poi = selectedSubject(inc);
    var calls = Store.where('calls', function (c) { return c.incident_id === inc.id; });
    var K = function (n) { return 'rp.' + inc.id + '.' + n; };
    var h = '<div class="report-head">' + ic('report', 14) + '<span class="rh-t">Situation report</span>' +
      '<span class="sp"></span><button class="iconbtn" data-rp="float" title="Pop out report" aria-label="Pop out report">' + ic('float', 15) + '</button></div>' +
      '<div class="pop-row" style="margin-top:0">' + UI.sevBadge(inc.severity) + '<span class="badge outline">' + esc(inc.id) + '</span>' +
      (inc.type && !String(inc.title).toLowerCase().includes(inc.type.toLowerCase()) ? '<span class="badge outline">' + esc(inc.type) + '</span>' : '') +
      (Number.isFinite(inc.reported_at_ms) ? '<span class="badge outline">Reported ' + U.hhmm(inc.reported_at_ms) + '</span>' : '') + '</div>' +
      '<h1>' + esc(inc.title) + '</h1><div class="muted">' + [inc.place,inc.division].filter(Boolean).map(esc).join(' · ') + '</div>';
    var chips = '';
    chips += '<span class="kchip"><b>' + esc(inc.weapon || 'none') + '</b>weapon</span>';
    if (inc.voi) chips += '<span class="kchip warn"><b>' + esc(inc.voi.plate) + '</b>vehicle</span>';
    var counts=SituationSummary.casualtyBreakdown(inc).counts;
    counts.forEach(function(count,index){
      chips+='<span class="kchip casualty-priority'+(count>0?' warn':'')+'" aria-label="P'+index+
        ': '+(count??'not recorded')+'">P'+index+' <b>'+(count??'—')+'</b></span>';
    });
    var what = '<div class="kchips incident-facts">' + chips + '</div><p class="summary">' + esc(inc.summary) + '</p>';
    h += '<section class="sec incident-overview" id="mod-what" aria-label="Incident overview"><div class="sec-body">' + what + '</div></section>'+incidentLinksReport(inc);


    h+=rsec(K('resources'),'Resources',cfBody(inc),{id:'mod-resources',count:deploymentCount(inc)+' deployed',folded:false});
    h+=rsec(K('surveillance'),'Surveillance','<h4>Body cameras</h4>'+Cams.bodyTiles(inc.id)+'<h4>Road cameras</h4>'+Cams.roadTiles(inc.id),{id:'mod-surveillance',folded:true});
    if(poi)h+=rsec(K('person'),'Person of Interest',
      '<div class="subject-card-content single-subject" data-stills-content>'+stillsHtml(inc)+'</div>',
      {id:'mod-person',folded:false});
    h += rsec(K('calls'), 'Calls · arrival order', callsHtml(inc), { folded: false, count: calls.length + ' calls', cntKey: 'calls', id: 'mod-calls' });
    return h;
  }
  function fact(l, v) { return '<div class="fact"><div class="fl">' + esc(l) + '</div><div class="fv">' + esc(v) + '</div></div>'; }
  // ---------- case file ----------
  function refreshResourceTimers(){
    if(App.screen()==='sit'&&view==='detail')ResponseTiming.refresh(U.$('#sitDetail'));
  }

  function cfBody(inc) {
    {
      var units = Store.where('units', function (u) { return u.incident_id === inc.id; });
      var deploymentsByUnit=new Map();
      Store.where('deployments',function(row){return row.incident_id===inc.id;}).forEach(function(row){
        var previous=deploymentsByUnit.get(row.unit_id);
        var timestamp=row.dispatched_at_ms??row.assigned_at_ms;
        var previousTimestamp=previous?.dispatched_at_ms??previous?.assigned_at_ms;
        if(!previous||(Number.isFinite(timestamp)&&(!Number.isFinite(previousTimestamp)||timestamp>=previousTimestamp))){
          deploymentsByUnit.set(row.unit_id,row);
        }
      });
      var rush=SuddenRush.model(inc),assigned=new Set();
      var roster=(rush?.slots||[]).map(function(slot){
        var dp=slot.current;
        if(dp?.unit_id)assigned.add(dp.unit_id);
        return {unit:dp?.unit_id?Store.get('units',dp.unit_id):null,dp:dp,slot:slot};
      }).concat(units.filter(function(unit){return !assigned.has(unit.id);}).map(function(unit){
        return {unit:unit,dp:deploymentsByUnit.get(unit.id)};
      }));
      if(!roster.length)return '<div class="empty">No units on this case.</div>';
      var now=Date.now(),clock=ResponseTiming.clock(inc.id);
      var search=roster.length>8?'<label class="cf-unit-search">'+ic('search',13)+
        '<input type="search" data-cf-unit-query aria-label="Search units" placeholder="Search callsign, type or status"></label>':'';
      var rows=roster.map(function(entry){
        var u=entry.unit,dp=entry.dp,slot=entry.slot,stage=slot?SuddenRush.stageFor(slot):null;
        var callsign=u?.callsign||dp?.unit_id||u?.id||slot?.type||'Unit';
        var kind=u?.kind||slot?.type;
        var type=UI.UNIT_KIND[kind]||kind;
        var role=dp?.role||slot?.role,division=u?.division||slot?.division;
        var prior=slot?.handover?slot.history.filter(function(row){return row!==dp;}).map(function(row){
          var previous=Store.get('units',row.unit_id)?.callsign||row.unit_id||'Previous unit';
          var status=row.return_to?'Returned to '+row.return_to:row.deployment_status||row.status||'Previous assignment';
          return previous+' · '+status;
        }).join('; '):'';
        var detail=[callsign,type,u?.crew,role,dp?.eta_ms>now?'ETA '+U.hhmm(dp.eta_ms):'',prior].filter(Boolean).join(' · ');
        var status=stage?.label||u?.status||'Not recorded';
        var handover=slot?.handover?'<span class="cf-handover" role="img" aria-label="'+esc('Slot '+slot.number+' handover'+(prior?' · '+prior:''))+
          '" title="'+esc(prior||'Handover')+'">'+esc(slot.number)+'</span>':'';
        var link=Store.validLocation(u)?'<button type="button" data-cf-unit="'+esc(u.id)+'" data-fly="'+
          u.lat+','+u.lng+'" title="'+esc(detail)+'" aria-label="'+esc('Locate '+callsign)+'">'+esc(callsign)+'</button>':esc(callsign);
        var timingIncident=slot&&rush.closed?{...inc,status:'Closed',closed_at:rush.end}:inc;
        return '<tr data-cf-unit-search="'+esc([callsign,kind,type,status,division,role,prior].filter(Boolean).join(' ').toLowerCase())+'">'+
          '<th scope="row" title="'+esc(detail)+'">'+link+handover+'</th><td><span class="cf-unit-status'+
          (stage?' sr-stage-'+stage.key:'')+'" title="'+esc(status)+'">'+esc(status)+'</span></td>'+
          ResponseTiming.unit(timingIncident,dp,clock,'table')+'</tr>';
      }).join('');
      return search+'<table class="cf-unit-roster" aria-label="Assigned units"><thead><tr>'+
        ['Callsign','Status','Dispatch','Ack','At scene'].map(function(label){return '<th scope="col">'+label+'</th>';}).join('')+
        '</tr></thead><tbody>'+rows+
        '<tr data-cf-no-results hidden><td colspan="5">No matching units.</td></tr></tbody></table>';
    }

  }
  var cancelMapPlacement = null;
  function pickCaseMapPoint(caseId,message,onPick){
    if(caseId!==curId||view!=='detail')return;
    if(cancelMapPlacement)cancelMapPlacement();
    var map=mini;
    if(!map){UI.toast('Wait for the map to finish loading.');return;}
    cancelMiniDrawing();
    closeItemActions();
    var wrap=U.$('#sitMapWrap'), surface=map.getContainer();
    LocationScan.forMap(wrap).pause();
    MapMeasure.forMap(wrap).pause();
    var prompt=U.el('div','sit-photo-placement');
    prompt.setAttribute('role','status');
    prompt.innerHTML='<span>'+esc(message)+'</span><button type="button" class="btn sm">Cancel</button>';
    wrap.appendChild(prompt);
    surface.classList.add('sit-placing-photo');
    function cancel(){
      surface.classList.remove('sit-placing-photo');
      map.off('click',pick);
      surface.removeEventListener('click',pickOverMarker,true);
      document.removeEventListener('keydown',onKey);
      prompt.remove();
      cancelMapPlacement=null;
    }
    function onKey(event){if(event.key==='Escape'){event.preventDefault();cancel();}}
    function pick(event){
      if(App.screen()!=='sit'||view!=='detail'||curId!==caseId){cancel();return;}
      var point=event.latlng||event.lngLat;
      if(!Store.validLocation(point))return;
      cancel();
      try { onPick(point); } catch(error) { UI.toast(error.message); }
    }
    function pickOverMarker(event){
      if(!event.target.closest('.maplibregl-marker'))return;
      if(event.target.closest('input,textarea,select,.sighting-card-content,.map-upload-image'))return;
      event.preventDefault();
      event.stopPropagation();
      var rect=surface.getBoundingClientRect();
      var pixel=[event.clientX-rect.left,event.clientY-rect.top];
      var point=map.unproject(pixel);
      pick({latlng:point});
    }
    cancelMapPlacement=cancel;
    prompt.querySelector('button').onclick=cancel;
    document.addEventListener('keydown',onKey);
    map.on('click',pick);
    surface.addEventListener('click',pickOverMarker,true);
  }

  function canMoveAnnotation(a){
    return !!a&&!a.protected&&!a.form_field&&Draw.validGeometry(a.geom);
  }
  function showSelectedAnnotationActions(a){
    U.$('[data-sit-hide-selected]').hidden=!a;
    U.$('[data-sit-move-selected]').hidden=!canMoveAnnotation(a);
  }
  function moveAnnotation(id){
    var annotation=Store.get('annotations',id);
    if(!canMoveAnnotation(annotation))return;
    pickCaseMapPoint(annotation.incident_id,'Click the map to move the annotation',function(point){
      var a=Store.get('annotations',id);
      if(!canMoveAnnotation(a)||a.incident_id!==curId)throw new Error('This annotation is no longer available.');
      var geometry=a.geom, coords=geometry.coordinates;
      var vertices=geometry.type==='Point'?[coords]:geometry.type==='LineString'?coords:coords[0];
      var bounds=vertices.reduce(function(b,c){
        return [Math.min(b[0],c[0]),Math.min(b[1],c[1]),Math.max(b[2],c[0]),Math.max(b[3],c[1])];
      },[Infinity,Infinity,-Infinity,-Infinity]);
      var dx=point.lng-(bounds[0]+bounds[2])/2,dy=point.lat-(bounds[1]+bounds[3])/2;
      function shift(c){return [c[0]+dx,c[1]+dy].concat(c.slice(2));}
      var moved={type:geometry.type,coordinates:geometry.type==='Point'?[point.lng,point.lat].concat(coords.slice(2)):
        geometry.type==='LineString'?coords.map(shift):coords.map(function(ring){return ring.map(shift);})};
      if(!Draw.validGeometry(moved))throw new Error('Choose a location where the entire annotation fits on the map.');
      Store.update('annotations',id,{geom:moved});
      UI.toast('Annotation moved.');
    });
  }

  function placeIncidentImage(row) {
    pickCaseMapPoint(row.incident_id,'Click the map to place the photo',function(point){
      miniOn.footagestills=true;
      U.lsSet('miniLayers',miniOn);
      if(hiddenItem('still:'+row.id,curId)){
        delete itemVisibility[curId].hidden['still:'+row.id];
        U.lsSet(itemVisibilityKey,itemVisibility);
      }
      Store.update('incident_images',row.id,{map_point:{lat:point.lat,lng:point.lng}});
      renderSitLayers();
      UI.toast('Photo placed on SIT PIC.');
    });
  }
  function uploadIncidentImage() {
    var id=curId;
    IncidentImages.openUpload(id,function(row){
      if(id!==curId||view!=='detail')return;
      placeIncidentImage(row);
    });
  }
  function openIncidentImages() {
    var id=curId;
    var gallery=IncidentImages.list(id);
    if(!gallery){uploadIncidentImage();return;}
    var dialog=UI.dialog({
      title:'Incident images',icon:'image',size:'mid',
      body:gallery,
      foot:'<button type="button" class="btn primary" data-add-image>Upload image</button>'
    });
    dialog.el.classList.add('incident-image-dialog');
    dialog.el.setAttribute('aria-label','Incident images');
    dialog.el.querySelector('[data-add-image]').onclick=function(){
      dialog.close();
      if(curId===id&&view==='detail')uploadIncidentImage();
    };
    dialog.body.addEventListener('click',function(event){
      var image=event.target.closest('[data-incident-image]');
      if(!image)return;
      dialog.close();
      IncidentImages.view(id,image.dataset.incidentImage,null,placeIncidentImage);
    });
  }
  var cfUnitQueries=new Map();
  function filterCaseUnits(cf,query){
    var words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var matching=0;
    cf.querySelectorAll('[data-cf-unit-search]').forEach(function(row){
      row.hidden=!words.every(function(word){return row.dataset.cfUnitSearch.includes(word);});
      if(!row.hidden)matching++;
    });
    var empty=cf.querySelector('[data-cf-no-results]');
    if(empty)empty.hidden=matching>0;
  }

  function renderCF(inc) {
    if (!inc) return;
    var widget=U.$('#mod-resources');
    if(!widget)return;
    var body=widget.querySelector('.own');
    var query=cfUnitQueries.get(inc.id)||'';
    body.innerHTML=cfBody(inc);
    var input=body.querySelector('[data-cf-unit-query]');
    if(input){input.value=query;filterCaseUnits(widget,query);}
    widget.querySelector('.cnt').textContent=deploymentCount(inc)+' deployed';
  }

  function deploymentCount(inc){
    var units=new Set(Store.where('units',function(unit){return unit.incident_id===inc.id;}).map(function(unit){return unit.id;}));
    var rush=SuddenRush.model(inc);
    (rush?.slots||[]).forEach(function(slot){if(slot.current?.unit_id)units.add(slot.current.unit_id);});
    return units.size;
  }

  // ---------- case map ----------
  // This is the SAME kind of map as the main MAP screen: the keyless 3D vector map
  // (MapLibre + OpenFreeMap), scoped to the case area. It uses no key, so unlike a flat
  // 2D tiled map it always shows streets and buildings. The view is locked for the case
  // unless the user unlocks it.
  var miniCaseId = null, miniHadLocation=false, miniFitTimer=null;
  var MARKER_ID = {
    incident: 'incident', units: 'units', calls: 'calls', sightings: 'sightings',
    cameras: 'cambody', cameraRoad: 'camroad', guesses: 'guesses'
  };

  function miniFeat(id, kind, lng, lat, opts) {
    opts = opts || {};
    var p = { id: id, kind: kind, label: opts.label || '', sub: opts.sub || '', move: opts.move || '',
      sev: opts.sev || '', status: opts.status || '', watch: !!opts.watch };
    return { type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [lng, lat] } };
  }
  function miniColl() { if (!mini) return; return mini.getSource('case-data'); }

  function miniData(inc) {
    var f = [];
    if(Store.isIncidentDraft(inc))return {type:'FeatureCollection',features:f};
    if(Store.validLocation(inc))f.push(miniFeat('inc-' + inc.id, 'incident', inc.lng, inc.lat, { label: inc.title, sub: inc.place, sev: inc.severity, status: inc.status }));
    // the shared markings list, so both maps show the same shapes from one list
    Store.all('annotations').forEach(function (a) {
      if (!a.geom || !Draw.accepts(a, inc.id)) return;
      if (a.geom.type === 'LineString') {
        f.push({ type: 'Feature', properties: { id: 'anno-' + a.id, kind: 'markings', label: a.label || '', sub: a.tool, move: a.tool, protected: !!a.protected },
          geometry: { type: 'LineString', coordinates: a.geom.coordinates } });
      } else if (a.geom.type === 'Polygon') {
        f.push({ type: 'Feature', properties: { id: 'anno-' + a.id, kind: 'markings', label: a.label || '', sub: a.tool, move: a.tool, protected: !!a.protected },
          geometry: { type: 'Polygon', coordinates: a.geom.coordinates } });
      } else if (a.tool === 'cordon' && a.radius) {
        f.push(miniFeat('anno-' + a.id, 'markings', a.geom.coordinates[0], a.geom.coordinates[1], { label: a.label || 'Cordon', sub: a.tool, move: a.tool, protected: !!a.protected }));
      } else {
        f.push(miniFeat('anno-' + a.id, 'markings', a.geom.coordinates[0], a.geom.coordinates[1], { label: a.label || a.tool, sub: a.tool, move: a.tool, protected: !!a.protected }));
      }
    });
    Store.where('units', function (u) { return u.incident_id === inc.id || u.home_incident_id === inc.id; }).forEach(function (u) {
      f.push(miniFeat('u-' + u.id, 'units', u.lng, u.lat, { label: u.callsign, sub: UI.UNIT_KIND[u.kind], status: u.status, move: u.kind }));
    });
    Store.where('calls', function (c) { return c.incident_id === inc.id; }).forEach(function (c) {
      f.push(miniFeat('c-' + c.id, 'calls', c.lng, c.lat, { label: c.id, sub: '"' + c.text + '"', sub2: U.hhmm(c.time_ms) }));
    });
    if (inc.poi_id) {
      Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).forEach(function (x) {
        f.push(miniFeat('s-' + x.id, 'sightings', x.lng, x.lat, { label: x.note, sub: x.source, move: x.motion === false ? 'no' : 'yes', status: U.hhmm(x.time_ms) }));
      });
      Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) {
        f.push(miniFeat('g-' + x.id, 'guesses', x.lng, x.lat, { label: 'GUESS \u00b7 ' + x.confidence, sub: x.label, move: x.confidence }));
      });
    }
    Cams.roadcamsFor(inc.id).forEach(function (c) {
      f.push(miniFeat('r-' + c.id, 'cameraRoad', c.lng, c.lat, { label: c.id, sub: c.name, status: c.status, watch: c.watch }));
    });
    Cams.bodycamsFor(inc.id).forEach(function (b) {
      f.push(miniFeat('b-' + b.id, 'cambody', b.lng, b.lat, { label: b.id, sub: b.officer, status: b.status }));
    });
    // the sighting trail, drawn as a dashed line between the real moving reports
    if (inc.poi_id) {
      var mv = Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; })
        .sort(function (a, b) { return a.time_ms - b.time_ms; });
      if (mv.length > 1) {
        f.push({ type: 'Feature', properties: { id: 'trail', kind: 'trail' },
          geometry: { type: 'LineString', coordinates: mv.map(function (x) { return [x.lng, x.lat]; }) } });
      }
    }
    return { type: 'FeatureCollection', features: f };
  }

  function miniLabel(f) {
    var p = f.properties;
    var name = { incident: 'alert', units: 'car', calls: 'phone', sightings: 'eye', guesses: 'pin', cameraRoad: 'cctv', cambody: 'video' }[p.kind] || 'pin';
    var sm = Store.all('units').filter(function (u) { return u.callsign === p.label; })[0];
    var icName = p.kind === 'units' && sm ? (UI.UNIT_ICON[sm.kind] || 'car') : name;
    return { name: icName, sev: p.sev, kind: p.kind, status: p.status };
  }

  function openingCallOnly(id){return id==='INC-0412'&&window.Manhunt&&Manhunt.step()===0;}
  function replayShows(key){return curId!=='INC-0412'||!window.Manhunt||Manhunt.shows(key);}
  function miniLayersDef() {
    // The SHOW chips are the user's own choice for this map. On first use they are seeded from
    // the main map's layer state, then this map remembers its own settings.
    var lo = MapView.layerOn();
    var seed = U.lsGet('miniLayersSeeded', false);
    if (!seed) {
      if(miniOn.units==null)miniOn.units = lo.units !== false;
      miniOn.calls = lo.calls !== false;
      miniOn.sightings = lo.trail !== false;
      miniOn.cameras = lo.roadcams !== false;
      U.lsSet('miniLayers', miniOn); U.lsSet('miniLayersSeeded', true);
    }
    if(openingCallOnly(curId))return {incident:true};
    return {
      // every chip honours its own stored state, including Incident
      incident: miniOn.incident !== false&&OperationalFilters.incident(Store.get('incidents',curId)||{},'sit'),
      units: miniOn.units !== false&&replayShows('resources'),
      calls: miniOn.calls !== false&&replayShows('calls'),
      sightings: miniOn.sightings !== false&&replayShows('cctv'),
      footagestills: miniOn.footagestills !== false&&replayShows('cctv'),
      guesses: miniOn.guesses !== false,
      potentialroute: miniOn.potentialroute !== false&&replayShows('route'),
      markings: miniOn.markings !== false&&replayShows('annotations'),
      worship: miniOn.worship !== false,
      policeplaces:miniOn.policeplaces!==false,hospitals:miniOn.hospitals!==false,checkpoints:miniOn.checkpoints!==false,transport:miniOn.transport!==false,highrisk:miniOn.highrisk!==false,highrise:miniOn.highrise!==false,buildings3d:miniOn.buildings3d!==false,incidentNumbers:miniOn.incidentNumbers!==false,incidentTypes:miniOn.incidentTypes!==false,
      // Road and body camera visibility is configured separately.
      camroad: miniOn.roadcams!==false&&replayShows('cctv'),
      cambody: miniOn.bodycams!==false&&replayShows('cctv')
    };
  }

  var sightingDate = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Singapore', day:'numeric', month:'short'
  });
  function sightingPinOptions(row) {
    var time = Number.isFinite(row.time_ms) ? row.time_ms : null;
    var subject = /^POI-0*(\d+)$/i.exec(row.poi_id || '');
    var summary = [time === null ? '' : sightingDate.format(time) + ' ' + U.hhmm(time), row.source, row.note];
    const fromCamera=Boolean(row.camera_id)||/camera|cctv|polcam|\bcam-\d+/i.test(row.source||'');
    return {kind:fromCamera?'camera':'sighting', fixedPosition:fromCamera, lat:row.lat, lng:row.lng, side:'top', color:'#4C86F7',
      label:subject ? 'S' + subject[1] : row.poi_id || 'Sighting',
      sub:summary[0], sightingTime:time, verified:row.verified,
      title:summary.filter(Boolean).join(' · ')};
  }
  function closeTo(a,b){return Math.hypot((a.lat-b.lat)*111320,(a.lng-b.lng)*111320*Math.cos(a.lat*Math.PI/180))<20;}
  function nearbySightings(inc, stills) {
    if (!inc.poi_id || inc.poi_id === 'POI-02') return [];
    return Store.where('sightings', function (row) {
      if (row.poi_id !== inc.poi_id || row.motion === false || !Store.validLocation(row) || hiddenItem('sighting:'+row.id,inc.id)) return false;
      function sameReport(item, time) {
        return closeTo(item,row) && Math.abs(time-row.time_ms)<=180000;
      }
      return !stills.some(function(item){return sameReport(item,item.image.taken_at_ms);});
    });
  }

  function caseAnnotationVisible(a,inc) {
    return miniOn.markings!==false&&a.incident_id===inc.id&&!hiddenItem('anno:'+a.id,inc.id);
  }

  function visibleCaseAnnotations(inc) {
    if(!inc||!miniLayersDef().markings)return [];
    return Store.all('annotations').filter(function(a){
      return caseAnnotationVisible(a,inc)&&Draw.validGeometry(a.geom)&&
        (Draw.accepts(a,inc.id)||a.tool==='image'&&a.scope==='sit'&&a.geom.type==='Point'&&a.image_src);
    });
  }
  function openMini(inc){
    if(!inc||miniStartFailed)return;
    try { buildMini(inc); }
    catch(error) {
      console.warn('3D Situation map could not start',error);
      if(!mini){
        var surface=U.$('#miniMap');
        surface.replaceChildren();
        surface.classList.remove('maplibregl-map');
      }
      miniStartFailed=true;
      miniProblem(/webgl/i.test(String(error.message||error))?
        'The browser couldn’t start WebGL for this map.':'The 3D map couldn’t load.');
    }
  }

  function cancelMiniDrawing() {
    if (miniDraw) miniDraw.cancel(false);
  }

  function buildMini(inc) {
    if(!window.maplibregl){miniStartFailed=true;miniProblem('The 3D map library couldn’t load.');return;}
    if (!mini) {
      mini = new maplibregl.Map(View3D.mapOptions('miniMap', Store.validLocation(inc)?[inc.lng,inc.lat]:draftMapCenter, Store.validLocation(inc)?15:11.5,true));
      var scan = LocationScan.forMap(U.$('#sitMapWrap'));
      scan.attach(mini, false, cancelMiniDrawing);
      var measure = MapMeasure.forMap(U.$('#sitMapWrap'));
      measure.attach(mini, false, cancelMiniDrawing);
      declutterMini = Pins.watch(mini, function () { return miniMarkers; }, {spread:true});
      mini.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      // Keep fit directly below the compass in the same navigation control.
      var navigation=mini.getContainer().querySelector('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-group');
      if(navigation)navigation.appendChild(U.$('#miniToggles'));
      mini.on('click',function(e){
        if(scan.armed()||measure.armed()||(miniDraw&&miniDraw.active()))return;
        var route=mapItems.get('route:potential');
        if(!route||hiddenItem(route.key)||!mini.getLayer('mini-shape-potential-route'))return;
        var p=e.point, hit=mini.queryRenderedFeatures([[p.x-6,p.y-6],[p.x+6,p.y+6]],{layers:['mini-shape-potential-route']});
        if(hit.length)queueMicrotask(function(){if(!miniDraw||!miniDraw.selected())openItemActions(route,e.lngLat);});
      });
      mini.on('style.load', function () {
        miniNotice('');
        View3D.ensureBuildings(mini); View3D.boostContrast(mini);
        // Restore the operational overlays after the basemap theme changes.
        if (mini._loadFired) mini.once('idle', applyMini);
      });
      mini.on('load', function () {
        View3D.ensureBuildings(mini); View3D.boostContrast(mini);
        mini._loadFired = true;
        sizeMini();
        // The pins are DOM markers, so they only need the style to be ready — no tile loading.
        var current=Store.get('incidents',curId);
        if(current&&view==='detail'){
          miniSetup(current);
          scheduleMiniFit();
        }
      });
      mini.on('zoomend',function(){var current=Store.get('incidents',curId);if(current&&view==='detail'&&mini._loadFired)drawMiniMarkers(current);});
      mini.on('error', function (e) {
        if(e?.error&&!mini._loadFired&&!mini.isStyleLoaded()&&!e.sourceId&&!e.tile){
          miniProblem('Connecting to the 3D street map.');
        }
      });
      mini.on('webglcontextlost',function(){miniProblem('The browser paused the 3D renderer.');});
      mini.on('webglcontextrestored',function(){miniNotice('');});
      U.keepSized(mini);
      U.on('mapresize', function () { sizeMini(); });
    }
    // refresh the data for this case
    // NOTE: the source deliberately has no promoteId — setting one made MapLibre drop every
    // feature, which is why the case map drew no pins at all.
    var src = miniColl();
    if (src) src.setData(miniData(inc));
    sizeMini();
    if (miniCaseId !== inc.id || (Store.isIncidentDraft(inc)&&miniHadLocation)) {
      if (miniDraw) miniDraw.cancel(false);
      miniCaseId=inc.id;
      scheduleMiniFit();
    }
    miniHadLocation=Store.validLocation(inc);
    if (!mini.__idleWired) {
      mini.__idleWired = true;
      mini.on('idle', function () {
        if (mini.__lastLabelZoom != null && Math.abs(mini.__lastLabelZoom - mini.getZoom()) < 0.4) return;
        mini.__lastLabelZoom = mini.getZoom();
        var incNow = Store.get('incidents', curId);
        if (incNow) drawMiniMarkers(incNow);
      });
    }
    miniDraw = miniDraw || miniDrawInit();
    if(mini._loadFired){drawMiniMarkers(inc);refreshMiniShapes(inc);}
  }

  // ---------- case map drawing ----------
  // The pins are DOM markers, positioned by MapLibre itself. This is the same approach the
  // main 3D map uses, and it does not depend on vector-tile loading — which is why it is
  // reliable here. The trail line and area fills use one small GeoJSON source, added once the
  // map has settled.
  var miniMarkers = [], miniShapesReady = false, declutterMini = null;

  function miniSetup(inc) {
    if (!mini) return;
    drawMiniMarkers(inc);
    addMiniShapes(inc, 0);
  }

  function clearMiniMarkers() {
    miniMarkers.forEach(function (m) { try { m.remove(); } catch (e) {} });
    miniMarkers = [];
  }

  function fixedCameras(inc) {
    if(!inc||Store.isIncidentDraft(inc)||!miniLayersDef().camroad) return [];
    return Cams.roadcamsFor(inc.id).filter(function(c){
      return Store.validLocation(c)&&OperationalFilters.camera(c,'sit',false)&&!hiddenItem('camera:'+c.id,inc.id);
    });
  }

  function drawMiniMarkers(inc) {
    if (!mini) return;
    LTATrafficCameras.renderGL(mini, !openingCallOnly(curId)&&miniOn.ltaTrafficCameras&&OperationalFilters.allowSnapshot('sit'));
    ReferencePlaces.renderGL(mini, openingCallOnly(curId)?{}:miniOn);
    mapItems.clear();
    ImageAnnotations.render(mini,inc.id,miniLayersDef().markings,function(a){return !hiddenItem('anno:'+a.id,inc.id);},function(el,a,m){imageHideAction(el,annotationItem(a),m);});
    var lo = miniLayersDef();
    if(lo.potentialroute&&inc.demo_scenario==='armed-robbery'&&inc.potential_route&&inc.potential_route.length>1){
      var route=mapItem('route','potential','Potential route','Routes');mapItems.set(route.key,route);
    }
    OperationalFilters.places.forEach(function(p){if(lo[p[0]]==null)lo[p[0]]=!openingCallOnly(inc.id)&&miniOn[p[0]]===true;});
    clearMiniMarkers();
    var z = mini.getZoom();
    // Labels are shown for the things that matter at any zoom, and only for the
    // quieter layers when there is room. Every label lives inside its own pin
    // element (see js/pins.js), so none of them can float off its marker.
    var named = function (min) { return z >= min; };
    var visibleCameras=lo.camroad?Cams.roadcamsFor(inc.id):[],caseCalls=lo.calls?orderedCalls(inc):[],shownStills=lo.footagestills?FootageStills.rows(inc.id):[];
    var sightingCameras=new Set(shownStills.filter(function(r){return !hiddenItem('still:'+r.image.id,inc.id);}).map(function(r){return r.cameraId;}).filter(Boolean));

    var add = function (o, item) {
      if(item){
        mapItems.set(item.key,item);if(hiddenItem(item.key,inc.id))return null;
        if(!o.click)o.click=function(){openItemActions(item,[o.lng,o.lat]);};
      }
      try {
        var m = Pins.make(mini, o);
        if (m) {miniMarkers.push(m);watchMapItem(m.getElement(),item,m);
          if(item){var el=m.getElement();el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',item.label);
            el.addEventListener('keydown',function(e){if(e.target===el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();o.click(e);}});}}
        return m;
      } catch (e) { return null; }
    };
    var fixed = fixedCameras(inc);
    CameraCoverage.render(mini, fixed);
    if(lo.footagestills) shownStills.forEach(function(r){
      var item=mapItem('still',r.image.id,r.cameraId||r.image.source||'POI image','Images',Number.isFinite(r.image.taken_at_ms)?U.hhmm(r.image.taken_at_ms):'');
      mapItems.set(item.key,item);
      if(!hiddenItem(item.key,inc.id)){var marker=FootageStills.gl(mini,r);
        var source=fixed.find(function(camera){return camera.id===r.cameraId;});
        if(source && r.image.sighting_summary){
          var shortcut=U.el('button','iconbtn sighting-source-camera',U.ic('video',16));
          shortcut.type='button';
          shortcut.title='Open '+source.id+' footage';
          shortcut.setAttribute('aria-label',shortcut.title);
          shortcut.onclick=function(event){
            event.stopPropagation();
            CameraCoverage.select(mini,source,function(){
              showItemPopup('camera:'+source.id,function(){return Cams.previewRoad(inc.id,source.id,mini);});
            },shortcut);
          };
          marker.getElement().appendChild(shortcut);
        }
        miniMarkers.push(marker);imageHideAction(marker.getElement(),item,marker);}
    });
    if(Store.isIncidentDraft(inc)){
      renderMiniReferences(true);
      ReferenceOverlays.renderGL(mini, openingCallOnly(curId) ? {} : miniOn);
      drawCasePointAnnotations(inc,add);
      if(declutterMini)declutterMini();
      return;
    }
    renderMiniReferences();
    ReferenceOverlays.renderGL(mini, openingCallOnly(curId) ? {} : miniOn);
    if(lo.highrisk&&z>=14)REF.highRisk.forEach(function(h){add({kind:'placard',label:h.name,icon:'alert',lat:h.lat,lng:h.lng,side:'right'});});
    if(lo.highrise&&z>=14)REF.highRise.forEach(function(h){add({kind:'placard',label:h.name,sub:h.h+' m',icon:'building',lat:h.lat,lng:h.lng,side:'right'});});
    // the incident
    if (lo.incident&&Store.validLocation(inc)) add({ kind: 'incident', label:lo.incidentNumbers?Store.incidentLabel(inc):null, title:inc.title+' · '+inc.place, sub:lo.incidentTypes?inc.type:null,
      sev: inc.severity, serious: true, lat: inc.lat, lng: inc.lng, side: 'top',click:function(){if(window.IncidentForm)IncidentForm.showOnMap(inc,mini);} },mapItem('incident',inc.id,inc.id,'Incident',inc.title));
    if(lo.policeplaces&&inc.id==='INC-0412'&&window.VehicleMotion)add({kind:'placard',label:VehicleMotion.npc,lat:VehicleMotion.origin[1],lng:VehicleMotion.origin[0],side:'right'},mapItem('place','npc',VehicleMotion.npc,'Places'));
    // The current Sudden Rush assignment decorates its unit marker.
    var rush=SuddenRush.mapUnits(inc);
    if(lo.units)Store.where('units',function(u){return Store.validLocation(u)&&(sitUnitVisible(u,inc)||(rush.has(u.id)&&OperationalFilters.unit(u,'sit')));}).forEach(function(u){
      var stage=rush.get(u.id);
      var unitCams=lo.cambody?Cams.bodycamsFor(inc.id).filter(function(b){return b.unit_id===u.id&&OperationalFilters.camera(b,'sit',true);}):[];
      unitCams.forEach(function(b){var item=mapItem('bodycam',b.id,b.id,'Cameras',b.officer);mapItems.set(item.key,item);});
      unitCams=unitCams.filter(function(b){return !hiddenItem('bodycam:'+b.id,inc.id);});
      var unitCam=unitCams[0];
      var options=sitUnitOptions(u,stage,inc);
      if(stage){
        options.click=function(){showItemPopup('unit:'+u.id,function(){return Pins.showUnit(mini,u,unitMarker?.getOffset(),stage);});};
      }else if(unitCam){
        options.cameraId=unitCam.id;
        options.cameraCount=unitCams.length;
        options.click=function(){showItemPopup('bodycam:'+unitCam.id,function(){return Cams.previewBody(inc.id,unitCam.id,mini);});};
      }
      var unitMarker=add(options,mapItem('unit',u.id,stage?u.callsign+' · '+stage.label:u.callsign,'Resources'));
      if(unitMarker&&u.at_npc)unitMarker.setOffset([u.id==='U-FRCA1'?-17:17,0]);
    });
    // calls
    if (lo.calls) caseCalls.forEach(function (c,i) {
      var summary=Pins.callSummary(c);
      var callMarker=add({ kind: 'call', order:i+1, label:null, sub:null,
        click:function(){showItemPopup('call:'+c.id,function(){return Pins.showCall(mini,c,i+1,callMarker&&callMarker.getOffset());});},
        lat: c.lat, lng: c.lng, side: 'right', title:'Call '+(i+1)+' · '+U.hhmm(c.time_ms) },mapItem('call',c.id,'Call '+(i+1),'Calls',summary));
      // Calls stay independent evidence. Offset only their display when another
      // evidence marker occupies the same screen area, without changing coordinates.
      var nearby=visibleCameras.filter(function(c){return !hiddenItem('camera:'+c.id,inc.id);})
        .concat(shownStills.filter(function(r){return !hiddenItem('still:'+r.image.id,inc.id);}),lo.incident&&Store.validLocation(inc)&&!hiddenItem('incident:'+inc.id,inc.id)?[inc]:[]);
      var point=mini.project([c.lng,c.lat]);
      if(callMarker&&nearby.some(function(other){
        var p=mini.project([other.lng,other.lat]);
        return Math.hypot(p.x-point.x,p.y-point.y)<42;
      }))callMarker.setOffset([-42,8]);
    });
    if (inc.poi_id && inc.poi_id !== 'POI-02') {
      // sightings, with the no-move ones marked
      if (lo.sightings) {
        nearbySightings(inc,shownStills).forEach(function (row) {
          var time = Number.isFinite(row.time_ms) ? ' · '+U.hhmm(row.time_ms) : '';
          add(sightingPinOptions(row),mapItem('sighting',row.id,'Sighted'+time,'Sightings',row.note));
        });
        // the projected position, drawn the same way the main map draws it
        var info = Projection.info(inc.poi_id);
        if (info.pos&&!inc.demo_scenario) add({ kind: 'projected', confirmed: info.confirmed, lat: info.pos[0], lng: info.pos[1],
          sub: info.confirmed ? 'stopped at last report' : 'a guess between two reports', side: 'right' },mapItem('projected',inc.poi_id,'Projected location','Sightings'));
      }
      // the guesses
      if (lo.guesses) {
        Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) {
          if(inc.demo_scenario&&visibleCameras.some(function(c){return closeTo(c,x);}))return;
          add({ kind: 'guess', conf: x.confidence === 'HIGH' ? '#FF4D5E' : x.confidence === 'MEDIUM' ? '#FFB020' : null,
            label: named(13) ? x.label : null, sub: x.confidence,
            lat: x.lat, lng: x.lng, side: 'right',
            title: 'GUESS \u00b7 ' + x.confidence + ' \u2014 ' + x.label + '. ' + x.reason },mapItem('guess',x.id,x.label,'Sightings'));
        });
      }
    }
    // cameras
    Cams.roadcamsFor(inc.id).forEach(function(c){
      if(hiddenItem('camera:'+c.id,inc.id)) {
        var item = mapItem('camera',c.id,c.id,'Cameras',c.name);
        mapItems.set(item.key,item);
      }
    });
    fixed.forEach(function (c) {
      var cameraMarker=add({ kind: 'camera', fixedPosition:true, status:c.status, bearing: CameraCoverage.config(c).heading, label: null, sub:null, off: c.status === 'Offline',
        lat: c.lat, lng: c.lng, side: 'right',
        title: c.id + ' · ' + c.name + ' · ' + CameraCoverage.details(c),
        click: function () { CameraCoverage.select(mini,c,function(){showItemPopup('camera:'+c.id,function(){return Cams.previewRoad(inc.id,c.id,mini);});},cameraMarker?.getElement()); } },mapItem('camera',c.id,c.id,'Cameras',c.name));
    });
    Cams.bodycamsFor(inc.id).forEach(function (b) {
      if (!OperationalFilters.camera(b,'sit',true)||!lo.cambody||sightingCameras.has(b.id)||(lo.units&&Store.where('units',function(u){return u.id===b.unit_id&&sitUnitVisible(u,inc)&&!hiddenItem('unit:'+u.id,inc.id)&&closeTo(u,b);}).length)) return;
      var bodyMarker=add({ kind: 'bodycam', status:b.status, label: b.id, sub:null,
        lat: b.lat, lng: b.lng, side: 'right',
        title: b.id + ' \u00b7 ' + b.officer + ' \u00b7 ' + b.status,
        click: function () { showItemPopup('bodycam:'+b.id,function(){return Cams.previewBody(inc.id,b.id,mini,bodyMarker&&bodyMarker.getOffset());}); } },mapItem('bodycam',b.id,b.id,'Cameras',b.officer));
    });
    drawCasePointAnnotations(inc,add);
    if (declutterMini) declutterMini();
  }

  function drawCasePointAnnotations(inc,add) {
    visibleCaseAnnotations(inc).forEach(function (an) {
      if(an.polygon_caption&&an.geom?.type==='Polygon'&&Draw.validGeometry(an.geom)){miniMarkers.push(Draw.polygonMarker(mini,an));return;}
      if (!Draw.validGeometry(an.geom) || !Draw.accepts(an, inc.id) || an.tool==='route' || an.tool==='cordon' || an.geom.type!=='Point') return;
      var def = (window.Draw && Draw.TOOLS.filter(function (t) { return t.id === an.tool; })[0]) || { name: an.tool, icon: 'pin' };
      var area=formArea(an,inc);
      var col = area?area.properties.color:an.color||'#FFB020';
      var pinOptions=Draw.pointOptions(an);
      var details=an.sighting_details||{};
      var label=isSightingPin(an)?sightingNotes(details).trim()||'Sighting':pinOptions.label;
      var metadata=isSightingPin(an)?[String(details.sighting_type||details.source||'Subject 1').replace('Subject of interest','Subject'),details.time||(Number.isFinite(Date.parse(an.created_at))?U.hhmm(Date.parse(an.created_at)):null)].filter(Boolean).join(' · '):null;
      var tip = isSightingPin(an)?Draw.annotationLabel(an)||'Sighting':(an.form_field ? def.name+(an.location_name?' · '+an.location_name:'') : an.label || def.name) + (an.protected ? ' \u00b7 PROTECTED REFERENCE' : '') + (an.form_field ? '' : ' \u2014 ' + def.name);
      if(area&&an.tool==='rp')tip='Demo reporting point · '+an.geom.coordinates.slice().reverse().map(v=>v.toFixed(5)).join(', ');
      if(area)tip+=' · Approx. '+formAreaStyles[an.tool].radius+' m radius';
      var formPoint=!!an.form_field&&Draw.isDragPoint(an.tool);
      var saved=inc.report_form&&inc.report_form.positions&&inc.report_form.positions[an.form_field];
      // A previously moved badge must not override the officer's saved address.
      var coords=formPoint&&Store.validLocation(saved)?[saved.lng,saved.lat]:an.geom.coordinates;
      var lat = coords[1], lng = coords[0];
      add({ kind: 'anno', tool: an.tool, id:an.id, size:an.size, width:area&&an.tool==='rp'?Math.max(14,Math.min(58,12*Math.pow(1.5,mini.getZoom()-13))):an.width, height:area&&an.tool==='rp'?Math.max(10,Math.min(32,8*Math.pow(1.5,mini.getZoom()-13))):an.height, formPoint:formPoint, compactSighting:pinOptions.compactSighting, sightingPhoto:isSightingPin(an)&&details.image_src, sub:metadata, dblclick:an.form_field||isSightingPin(an)?null:Draw.resizable(an)?function(){Draw.resizePoint(an,mini,'gl');}:null, label: label, color: col,
        protected: !!an.protected, lat: lat, lng: lng, side: 'right', title: tip, click: function () { if(an.tool!=='casualty'&&miniDraw)miniDraw.erase(an);if(an.tool==='casualty'){closeItemActions();CasualtyTemplate.open(inc.id,an.geom.coordinates,an,function(){miniOn.markings=true;applyMini();});} } },annotationItem(an));
    });
  }

  // Kept so any older caller still works. The pin colours now come from Pins.
  function annoColor(tool, own) { return own || (window.Draw && Draw.TOOLS.filter(function (t) { return t.id === tool; })[0] || {}).color || '#FFB020'; }

  function sitUnitOptions(unit,stage,inc){
    var showCallsign=!!stage||unit.incident_id===inc.id||unit.home_incident_id===inc.id;
    return {kind:'unit',id:unit.id,key:unit.kind,label:unit.callsign,showCallsign:showCallsign,
      sub:stage?.label||unit.status,rushStage:stage,femaleCrew:showCallsign&&Pins.vehicleHasFemaleCrew(unit),
      color:unitColor(unit.kind),lat:unit.lat,lng:unit.lng};
  }

  // The unit colours are the same tokens the flat map and the panels use.
  function unitColor(kind) {
    return ({ frc: '#FF4D5E', patrol: '#60A5FA', k9: '#60A5FA', bike: '#34D399', foot: '#A1A1AA' })[kind] || (['amb','ambulance','pl','rt','fb','lfav','hmv'].indexOf(kind)>=0?'#FF9A3D':'#60A5FA');
  }

  // ---------- shapes for the case map ----------
  // The trail line, the area / route outlines AND the cordon circles.
  // A cordon is stored as a centre Point plus a radius in metres. The flat 2D map draws it as a
  // real dashed circle (L.circle), but this map used to draw nothing at all for it — just a bare
  // pin sitting on its own, which is what made the cordon look like it was floating with no
  // shape around it. MapLibre has no metre-radius circle, so the ring is approximated here with
  // the same maths draw.js uses, so both maps show the same cordon.
  var formAreaStyles={
    rp:{radius:45,color:'#60a5fa'},
    vaa:{radius:80,color:'#38bdb5'}
  };
  function formArea(annotation,inc) {
    if(!inc)return null;
    var fromForm=annotation.form_field===annotation.tool;
    var rushArea=!!inc.sudden_rush&&['rp','vaa'].includes(annotation.tool)&&annotation.geom?.type==='Point';
    var style=(fromForm||rushArea)&&formAreaStyles[annotation.tool];
    if(!style)return null;
    var p=fromForm?inc.report_form?.positions?.[annotation.form_field]:
      {lng:annotation.geom.coordinates[0],lat:annotation.geom.coordinates[1]};
    if(!Store.validLocation(p))return null;
    return {type:'Feature',properties:{id:annotation.id,kind:'form-area',color:style.color},
      geometry:{type:'Polygon',coordinates:[cordonRing(p.lng,p.lat,style.radius,annotation.tool==='rp'?5:64)]}};
  }
  function cordonRing(lng, lat, r, n) {
    var pts = [], k = Math.cos(lat * Math.PI / 180), steps = n || 64;
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      pts.push([lng + (r * Math.cos(a)) / (111320 * k), lat + (r * Math.sin(a)) / 111320]);
    }
    pts.push(pts[0].slice());
    return pts;
  }

  // Every annotation that has a SHAPE (not just a point) becomes a feature for this map.
  function annoShapeFeats(inc) {
    var rows=visibleCaseAnnotations(inc).filter(function(a){return Draw.accepts(a,inc.id);});
    var shapes=Draw.renderGeoJSON(rows).features.filter(function(f){return f.geometry.type!=='Point';});
    shapes.forEach(function(f){f.properties.kind='marking';});
    return shapes.concat(rows.map(function(a){return formArea(a,inc);}).filter(Boolean));
  }

  function trailFeats(inc) {
    if (!inc || !inc.poi_id || inc.poi_id === 'POI-02'||(inc.demo_scenario&&miniLayersDef().potentialroute&&inc.potential_route&&inc.potential_route.length>1)) return [];
    var mv = Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; })
      .sort(function (a, b) { return a.time_ms - b.time_ms; });
    if (mv.length < 2) return [];
    return [{ type: 'Feature', properties: { kind: 'trail' },
      geometry: { type: 'LineString', coordinates: mv.map(function (x) { return [x.lng, x.lat]; }) } }];
  }

  // Push the current shape list into the case map. Safe to call any time: it updates the source
  // in place when it exists and creates it when it does not. This is what keeps the shapes from
  // going stale when a shape is added, moved or erased while the case map is open — previously
  // the source was built once and never refreshed, so new shapes never appeared here at all.
  function potentialRouteFeats(inc) {
    if(!inc||hiddenItem('route:potential',inc.id)||inc.demo_scenario!=='armed-robbery'||!miniLayersDef().potentialroute||!inc.potential_route||inc.potential_route.length<2)return [];
    return [{type:'Feature',properties:{kind:'potential-route',color:'#60A5FA',label:'Reported route, illustrative'},geometry:{type:'LineString',coordinates:inc.potential_route||[]}}];
  }

  function refreshMiniShapes(inc) {
    if (!mini || view!=='detail') return;
    inc = inc || Store.get('incidents', curId);
    if(!inc||inc.id!==curId)return;
    var feats = Store.isIncidentDraft(inc)?annoShapeFeats(inc):trailFeats(inc).concat(annoShapeFeats(inc),potentialRouteFeats(inc));
    var fc = { type: 'FeatureCollection', features: feats };
    var src = mini.getSource('case-shapes');
    if (src) { try { src.setData(fc); } catch (e) {} miniShapesReady = true; return; }
    if (!feats.length) { miniShapesReady = true; return; }
    try {
      mini.addSource('case-shapes', { type: 'geojson', data: fc });
      mini.addLayer({ id: 'mini-shape-halo', type: 'line', source: 'case-shapes',
        filter: ['==', ['get', 'kind'], 'trail'], paint: { 'line-color': '#FF4D5E', 'line-width': 8, 'line-opacity': 0.15 } });
      mini.addLayer({ id: 'mini-shape-trail', type: 'line', source: 'case-shapes',
        filter: ['==', ['get', 'kind'], 'trail'], paint: { 'line-color': '#FF4D5E', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
      // colour comes from the shape itself, so a cordon keeps its own red instead of every
      // shape being painted the same amber.
      mini.addLayer({ id: 'mini-shape-area', type: 'fill', source: 'case-shapes',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': ['coalesce', ['get', 'color'], '#FFB020'], 'fill-opacity':['case',['==',['get','arrow_head'],true],1,['==',['get','kind'],'form-area'],0.20,0.14] } });
      mini.addLayer({id:'mini-form-area-outline',type:'line',source:'case-shapes',
        filter:['==',['get','kind'],'form-area'],
        paint:{'line-color':['get','color'],'line-width':2,'line-opacity':0.9,'line-dasharray':[2,1.5]}});
      mini.addLayer({ id: 'mini-shape-line', type: 'line', source: 'case-shapes',
        filter: ['all',['!=',['get','kind'],'form-area'],['!=',['get','arrow_head'],true],['!=',['geometry-type'],'LineString'],['all',['!=', ['get', 'kind'], 'trail'],['!=',['get','kind'],'potential-route'],['!=',['get','tool'],'route']]],
        paint: { 'line-color': ['coalesce', ['get', 'color'], '#FFB020'], 'line-width': 2.5, 'line-dasharray': [3, 2] } });
      mini.addLayer({id:'mini-shape-route',type:'line',source:'case-shapes',filter:['all',['!=',['geometry-type'],'LineString'],['==',['get','tool'],'route']],layout:{'line-cap':'round'},paint:{'line-color':['get','color'],'line-width':4,'line-dasharray':[0.1,2]}});
      mini.addLayer({id:'mini-shape-potential-route',type:'line',source:'case-shapes',filter:['==',['get','kind'],'potential-route'],layout:{'line-cap':'round'},paint:{'line-color':['get','color'],'line-width':4,'line-dasharray':[0.1,2]}});
      Draw.styledLines(mini,'case-shapes','mini-annotation-style',['==',['get','kind'],'marking']);
      miniShapesReady = true;
    } catch (e) {
      setTimeout(function () { if(curId===inc.id)refreshMiniShapes(inc); },1200);
    }
  }

  // kept for the callers that only know about the old name
  function addMiniShapes(inc, depth) {
    if (!mini) return;
    if (depth > 6) return;
    refreshMiniShapes(inc);
    if (!miniShapesReady) setTimeout(function () { addMiniShapes(inc, (depth || 0) + 1); }, 1200);
  }

  // kept for callers that used the old source-based path
  function miniPaint(k) {
    return { 'circle-radius': 6, 'circle-color': '#FFB020', 'circle-stroke-color': '#000', 'circle-stroke-width': 1.5 };
  }
  function ensureMiniData(inc) { addMiniShapes(inc, 0); }

  // kept for compatibility; the pins are DOM markers now
  function miniPaint(k) {
    return { 'circle-radius': 6, 'circle-color': '#FFB020', 'circle-stroke-color': '#000', 'circle-stroke-width': 1.5 };
  }


  function renderMiniReferences(blank){
    if(!mini||!mini.isStyleLoaded())return;var lo=miniLayersDef();View3D.ensureBuildings(mini);
    if(mini.getLayer('sg-3d-buildings'))mini.setLayoutProperty('sg-3d-buildings','visibility',lo.buildings3d?'visible':'none');
    if(!mini.getSource('sit-reference-areas')){
      var features=[];
      REF.highRisk.forEach(function(h){var ring=[],r=h.r||100;for(var i=0;i<=48;i++){var t=i/48*Math.PI*2;ring.push([h.lng+Math.cos(t)*r/(111320*Math.cos(h.lat*Math.PI/180)),h.lat+Math.sin(t)*r/111320]);}features.push({type:'Feature',properties:{kind:'risk',name:h.name},geometry:{type:'Polygon',coordinates:[ring]}});});
      REF.highRise.forEach(function(h){var d=.00022,k=Math.cos(h.lat*Math.PI/180);features.push({type:'Feature',properties:{kind:'height',h:h.h,name:h.name},geometry:{type:'Polygon',coordinates:[[[h.lng-d/k,h.lat-d],[h.lng+d/k,h.lat-d],[h.lng+d/k,h.lat+d],[h.lng-d/k,h.lat+d],[h.lng-d/k,h.lat-d]]]}});});
      mini.addSource('sit-reference-areas',{type:'geojson',data:{type:'FeatureCollection',features:features}});
      mini.addLayer({id:'sit-risk-fill',type:'fill',source:'sit-reference-areas',filter:['==',['get','kind'],'risk'],paint:{'fill-color':'#FF4D5E','fill-opacity':.08}});
      mini.addLayer({id:'sit-risk-line',type:'line',source:'sit-reference-areas',filter:['==',['get','kind'],'risk'],paint:{'line-color':'#FF4D5E','line-width':1.5,'line-dasharray':[3,4]}});
      mini.addLayer({id:'sit-highrise',type:'fill-extrusion',source:'sit-reference-areas',filter:['==',['get','kind'],'height'],paint:{'fill-extrusion-color':'#22D3EE','fill-extrusion-height':['get','h'],'fill-extrusion-opacity':.5}});
    }
    ['sit-risk-fill','sit-risk-line'].forEach(function(id){mini.setLayoutProperty(id,'visibility',!blank&&lo.highrisk?'visible':'none');});mini.setLayoutProperty('sit-highrise','visibility',!blank&&lo.highrise?'visible':'none');
  }
  function applyMini() {
    if (!mini) return;
    renderMiniReferences(Store.isIncidentDraft(Store.get('incidents',curId)));
    var on = miniLayersDef();
    U.$('#miniMap').setAttribute('data-show-tags',String(showTags));
    var tagsButton=U.$('[data-mini-tags]');if(tagsButton){tagsButton.classList.toggle('off',!showTags);tagsButton.setAttribute('aria-pressed',String(showTags));}
    refreshMiniShapes(Store.get('incidents', curId));
    // the shape layers are best-effort; the pins do not depend on them
    if(mini.getLayer('mini-shape-potential-route'))mini.setLayoutProperty('mini-shape-potential-route','visibility',on.potentialroute?'visible':'none');
    ['mini-shape-halo', 'mini-shape-trail'].forEach(function (id) {
      if (mini.getLayer(id)) mini.setLayoutProperty(id, 'visibility', on.sightings ? 'visible' : 'none');
    });
    ['mini-annotation-style-solid','mini-annotation-style-dotted','mini-shape-area','mini-form-area-outline','mini-shape-line','mini-shape-route'].forEach(function (id) {
      if (mini.getLayer(id)) mini.setLayoutProperty(id, 'visibility', on.markings ? 'visible' : 'none');
    });
    U.$$('[data-mini]').forEach(function (b) {
      var k = b.getAttribute('data-mini');
      var onK = k === 'cameras' ? (on.camroad && on.cambody) : !!on[k];
      b.classList.toggle('off', !onK);
      b.setAttribute('aria-pressed', String(!!onK));
    });
    // the pins are DOM markers, so they are redrawn rather than toggled by layer visibility
    var incNow = Store.get('incidents', curId);
    if (incNow) drawMiniMarkers(incNow);
  }

  function sizeMini() { if (mini) { try { mini.resize(); } catch (e) {} } }

  function scheduleMiniFit() {
    clearTimeout(miniFitTimer);
    miniFitTimer=setTimeout(function(){
      if(view==='detail')fitMini(Store.get('incidents',curId));
    },60);
  }

  function fitMini(inc) {
    if (!mini || !inc || inc.id!==curId || view!=='detail') return;
    // Frame the CASE, not the whole island: the reference shapes belong to other stations and
    // are up to 17 km away, so including them shrank the case pins to a cluster.
    if(Store.isIncidentDraft(inc)&&!visibleCaseAnnotations(inc).length&&!FootageStills.rows(inc.id).length){
      mini.jumpTo({center:draftMapCenter,zoom:11.5,pitch:45,bearing:-18});
      return;
    }
    var pts = Store.validLocation(inc)?[[inc.lng, inc.lat]]:[];
    var positions=inc.report_form&&inc.report_form.positions||{};Object.keys(positions).forEach(function(key){var p=positions[key];if(Number.isFinite(p.lat)&&Number.isFinite(p.lng))pts.push([p.lng,p.lat]);});
    visibleCaseAnnotations(inc).forEach(function(a){
      var area=formArea(a,inc), g=area?area.geometry:a.geom;
      if(g.type==='Point')pts.push(g.coordinates);
      if(g.type==='LineString')g.coordinates.forEach(function(p){pts.push(p);});
      if(g.type==='Polygon')g.coordinates[0].forEach(function(p){pts.push(p);});
    });
    var rushUnits=SuddenRush.mapUnits(inc);
    Store.where('units', function (u) { return u.incident_id === inc.id || u.home_incident_id === inc.id || rushUnits.has(u.id); }).forEach(function (u) { pts.push([u.lng, u.lat]); });
    Store.where('calls', function (c) { return c.incident_id === inc.id; }).forEach(function (c) { pts.push([c.lng, c.lat]); });
    if (inc.poi_id) {
      Store.where('sightings', function (x) { return x.poi_id === inc.poi_id && x.motion !== false; }).forEach(function (x) { pts.push([x.lng, x.lat]); });
      Store.where('poi_potential', function (x) { return x.poi_id === inc.poi_id; }).forEach(function (x) { pts.push([x.lng, x.lat]); });
    }
    FootageStills.rows(inc.id).forEach(function(r){pts.push([r.lng,r.lat]);});
    Cams.roadcamsFor(inc.id).forEach(function (c) { pts.push([c.lng, c.lat]); });
    Cams.bodycamsFor(inc.id).forEach(function (b) { pts.push([b.lng, b.lat]); });
    pts=pts.filter(function(p){return Store.validLocation({lng:p[0],lat:p[1]});});
    if(!pts.length)return;
    var b = new maplibregl.LngLatBounds(pts[0], pts[0]);
    pts.forEach(function (p) { b.extend(p); });
    var el = U.$('#miniMap');
    var w = el ? el.clientWidth : 600, h = el ? el.clientHeight : 500;
    var padX = Math.min(70, Math.round(w * 0.12));
    mini.fitBounds(b, { padding: { top: 70, bottom: Math.round(h * 0.18), left: padX, right: padX }, pitch:45, bearing:-18, maxZoom: 16.5, duration: 0 });
  }

  var recoveryTimer=null,recoveryAttempts=0;
  function miniProblem(message){
    if(recoveryAttempts<3 && window.maplibregl){
      miniNotice('<span role="status">'+esc(message)+' Reconnecting…</span>');
      if(!recoveryTimer)recoveryTimer=setTimeout(function(){
        recoveryTimer=null;
        if(view!=='detail'||App.screen()!=='sit'){miniStartFailed=false;return;}
        recoveryAttempts++;miniStartFailed=false;
        if(mini)mini.setStyle(View3D.styleUrl(true),{diff:false});
        openMini(Store.get('incidents',curId));
      },1500*Math.pow(2,recoveryAttempts));
      return;
    }
    miniNotice('<span role="status">'+esc(message)+'</span><button type="button" class="btn sm" data-retry-sit-map>Retry 3D map</button>');
  }

  function miniNotice(html) {
    var n = U.$('#miniNotice'); if (!n) return;
    if (!html) { clearTimeout(recoveryTimer);recoveryTimer=null;recoveryAttempts=0;n.hidden = true; return; }
    n.hidden = false; n.className = 'map-notice'; n.innerHTML = html;
  }

  // keep the case map pointed at its case; the user can unlock to look around freely
  function annotationSaved(row){
    if(row.tool==='text'||row.tool==='note'||row.tool==='pin'||row.tool==='hazard'){showTags=true;U.lsSet('situationMapTags',true);}
    miniOn.markings=true;U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();
    if(isSightingPin(row)){
      requestAnimationFrame(function(){if(curId===row.incident_id&&view==='detail')openSightingPin(row,row.geom.coordinates);});
      return;
    }
    if(row.tool!=='casualty')UI.toast('Annotation saved to '+row.incident_id+'.');
  }
  function miniDrawInit() {
    if (!mini) return null;
    return Draw.attachGL(mini, { toolbar: U.$('#miniDrawBar'), hintEl: U.$('#miniHint'), sourceId: 'case-drawing-preview',
      isVisible:function(a){var inc=Store.get('incidents',curId);return !!inc&&caseAnnotationVisible(a,inc);},
      onManage:function(a,position){openItemActions(annotationItem(a),position);},
      onSelection:function(a,position){
        showSelectedAnnotationActions(a);
        if(!a){closeItemActions();return;}
        if(isSightingPin(a)){openSightingPin(a,a.geom.coordinates);return;}
        var marker=miniMarkers.find(function(m){return m._opts&&m._opts.kind==='anno'&&m._opts.id===a.id;});
        openItemActions(annotationItem(a),a.form_field&&marker?marker.getLngLat():position);
      },
      onSave:annotationSaved, incidentId: function () { return curId; }, isActive: function () { return App.screen() === 'sit' && view === 'detail'; } });
  }
  // ---------- body camera, inside the case ----------
  function openBodyInCase(incId, camId) {
    if (App.screen() !== 'sit') App.setScreen('sit');
    if (curId !== incId || view !== 'detail') { curId = incId; view = 'detail'; U.lsSet('sitCase', incId); U.lsSet('sitView', 'detail'); render(); }
    var ov = U.$('#bodyOverlay');
    if (bodyCleanup) bodyCleanup();
    var vid = U.uid('v');
    var inc = Store.get('incidents', incId);
    ov.hidden = false;
    ov.innerHTML = '<div class="cf-head" style="cursor:default">' + ic('video', 15) + '<span class="title">BODY CAMERAS · ' + esc(inc.id) + ' — inside this case</span>' +
      '<button class="btn sm" data-bclose>' + ic('chevL', 13) + ' Back to case map</button></div>' +
      '<div style="padding:12px;flex:1;min-height:0">' + Cams.bodyViewerHtml(vid, incId) + '</div>';
    bodyCleanup = Cams.wireViewer(ov, vid, incId, camId);
    ov.querySelector('[data-bclose]').onclick = closeBody;
  }
  function closeBody() {
    var ov = U.$('#bodyOverlay'); if (!ov) return;
    if (bodyCleanup) { bodyCleanup(); bodyCleanup = null; }
    ov.hidden = true; ov.innerHTML = '';
  }

  var rushWidget, rushLayout, rushCase, rushMarkup;

  function clearSuddenRush() {
    if(rushWidget)rushWidget.remove();
    rushWidget=rushLayout=rushCase=rushMarkup=null;
  }

  function reportResizeHandle(title) {
    return '<button type="button" data-report-resize class="report-resize-handle" aria-label="Resize '+esc(title)+
      ' with arrow keys" title="Drag to resize. Use arrow keys when focused.">'+
      '<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M4 15 15 4m-6 11 6-6m-1 6 1-1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>';
  }

  function applyReportWidgetSize(widget,layout) {
    widget.style.width=layout.floating&&Number.isFinite(layout.width)?layout.width+'px':'';
    widget.style.height=layout.floating&&Number.isFinite(layout.height)?layout.height+'px':'';
    widget.style.setProperty('--report-widget-max-height',widget.style.height?'100dvh':'');
  }

  function positionReportWidget(widget,left,top) {
    var rect=widget.getBoundingClientRect();
    var width=rect.width||Math.min(480,innerWidth-16);
    widget.style.left=Math.round(Math.max(8,Math.min(innerWidth-width-8,left)))+'px';
    widget.style.top=Math.round(Math.max(8,Math.min(innerHeight-rect.height-8,top)))+'px';
  }

  function placeSuddenRush() {
    var dock=U.$('#mod-sudden-rush');
    var floating=rushLayout.floating;
    var parent=floating?U.$('#sitDetail'):dock;
    if(rushWidget.parentElement!==parent)parent.append(rushWidget);
    dock.hidden=false;
    rushWidget.classList.toggle('sr-floating',floating);
    rushWidget.toggleAttribute('data-floating-window',floating);
    applyReportWidgetSize(rushWidget,rushLayout);
    var toggle=rushWidget.querySelector('[data-sr-toggle]');
    var label=floating?'Dock Sudden Rush':'Pop out Sudden Rush';
    toggle.innerHTML=ic(floating?'dock':'float',16);
    toggle.title=label;
    toggle.setAttribute('aria-label',label);
    if(floating){
      positionReportWidget(rushWidget,rushLayout.left,rushLayout.top);
      UI.bringToFront(rushWidget);
    }else{
      rushWidget.style.left=rushWidget.style.top=rushWidget.style.zIndex='';
    }
  }

  function saveSuddenRush() {
    U.lsSet('sit.suddenRush.layout.'+rushCase,rushLayout);
  }

  function revealReport() {
    if(collapsedPanels.report){
      collapsedPanels.report=false;
      U.lsSet('sit.panels.collapsed',collapsedPanels);
      syncPanelCollapse();
      U.emit('layout');
    }
  }

  function dockSuddenRush() {
    rushLayout.floating=false;
    revealReport();
    saveSuddenRush();
    placeSuddenRush();
    rushWidget.querySelector('[data-sr-grip]').scrollIntoView({block:'nearest'});
    rushWidget.querySelector('[data-sr-toggle]').focus({preventScroll:true});
  }

  function wireSuddenRush() {
    var detail=U.$('#sitDetail');
    detail.addEventListener('click',function(e){
      if(!rushWidget||!e.target.closest('[data-sr-toggle]'))return;
      if(rushLayout.floating){dockSuddenRush();return;}
      rushLayout.floating=true;
      placeSuddenRush();
      saveSuddenRush();
      rushWidget.querySelector('[data-sr-toggle]').focus({preventScroll:true});
    });
  }

  var reportWidgets = new Map();

  function clearReportWidgets() {
    var scroll=new Map();
    reportWidgets.forEach(function(entry,id){
      scroll.set(id,entry.widget.querySelector(':scope > .sec-body').scrollTop);
      entry.widget.remove();
    });
    reportWidgets.clear();
    return scroll;
  }

  function mountReportWidgets(inc,scroll) {
    var saved=U.lsGet('sit.reportWidgets.'+inc.id,{});
    U.$$('#report [data-report-widget-slot]').forEach(function(slot,index){
      var id=slot.dataset.reportWidgetSlot;
      var defaults={floating:false,left:Math.max(8,innerWidth/2-240+index*28),top:112+index*28};
      if(id==='mod-person'){
        var mapRect=U.$('#sitMapWrap').getBoundingClientRect(),oldPos=U.lsGet('stills.pos',{});
        defaults={floating:!openingCallOnly(inc.id),left:mapRect.left+(parseFloat(oldPos?.left)||12),
          top:mapRect.top+(parseFloat(oldPos?.top)||12),width:340};
      }
      var entry={id:id,caseId:inc.id,slot:slot,widget:slot.querySelector('.rsec'),
        layout:Object.assign(defaults,saved[id])};
      reportWidgets.set(id,entry);
      if(entry.layout.floating){
        placeReportSection(entry);
        entry.widget.querySelector(':scope > .sec-body').scrollTop=scroll.get(id)||0;
      }else setReportSectionButton(entry);
    });
  }

  function setReportSectionButton(entry) {
    var button=entry.widget.querySelector(':scope > [data-report-widget-toggle]');
    var label=(entry.layout.floating?'Dock ':'Pop out ')+entry.slot.dataset.widgetTitle;
    button.title=label;
    button.setAttribute('aria-label',label);
    button.innerHTML=ic(entry.layout.floating?'dock':'float',15);
    return button;
  }

  function placeReportSection(entry) {
    var floating=entry.layout.floating,widget=entry.widget;
    var parent=floating?U.$('#sitDetail'):entry.slot;
    if(widget.parentElement!==parent)parent.prepend(widget);
    widget.classList.toggle('report-widget-floating',floating);
    widget.toggleAttribute('data-floating-window',floating);
    applyReportWidgetSize(widget,entry.layout);
    setReportSectionButton(entry);
    if(floating){
      widget.classList.remove('folded');
      widget.querySelector(':scope > .sec-head').setAttribute('aria-expanded','true');
      positionReportWidget(widget,entry.layout.left,entry.layout.top);
      UI.bringToFront(widget);
    }else{
      widget.style.left=widget.style.top=widget.style.zIndex='';
      applyLock();
    }
  }

  function saveReportSection(entry) {
    var key='sit.reportWidgets.'+entry.caseId;
    var saved=U.lsGet(key,{});
    saved[entry.id]=entry.layout;
    U.lsSet(key,saved);
  }

  function dockReportSection(entry) {
    entry.layout.floating=false;
    revealReport();
    placeReportSection(entry);
    saveReportSection(entry);
    entry.widget.querySelector(':scope > .sec-head').scrollIntoView({block:'nearest'});
    entry.widget.querySelector(':scope > [data-report-widget-toggle]').focus({preventScroll:true});
  }

  function reportResizeTarget(handle) {
    var widget=handle.parentElement;
    if(!widget.hasAttribute('data-floating-window'))return null;
    if(widget===rushWidget)return {widget:widget,layout:rushLayout,save:saveSuddenRush};
    var entry=reportWidgets.get(widget.id);
    if(!entry)return null;
    return {widget:widget,layout:entry.layout,save:function(){saveReportSection(entry);}};
  }

  function resizeReportWidget(widget,rect,width,height) {
    var maxWidth=Math.max(1,innerWidth-rect.left-8),maxHeight=Math.max(1,innerHeight-rect.top-8);
    var nextWidth=Math.round(Math.min(maxWidth,Math.max(280,width)));
    var nextHeight=Math.round(Math.min(maxHeight,Math.max(110,height)));
    widget.style.width=nextWidth+'px';
    widget.style.height=nextHeight+'px';
    widget.style.setProperty('--report-widget-max-height','100dvh');
  }

  function commitReportResize(target) {
    var rect=target.widget.getBoundingClientRect();
    target.layout.width=Math.round(rect.width);
    target.layout.height=Math.round(rect.height);
    target.save();
  }

  function wireReportResize(detail) {
    detail.addEventListener('pointerdown',function(e){
      var handle=e.target.closest('[data-report-resize]');
      if(!handle||e.button!==0||!e.isPrimary)return;
      var target=reportResizeTarget(handle);
      if(!target)return;
      var widget=target.widget,rect=widget.getBoundingClientRect();
      e.preventDefault();
      handle.focus({preventScroll:true});
      handle.setPointerCapture(e.pointerId);
      widget.classList.add('report-widget-resizing');

      function move(ev){
        if(ev.pointerId!==e.pointerId)return;
        resizeReportWidget(widget,rect,rect.width+ev.clientX-e.clientX,rect.height+ev.clientY-e.clientY);
      }
      function end(ev){
        if(ev.pointerId!==e.pointerId)return;
        handle.removeEventListener('pointermove',move);
        handle.removeEventListener('pointerup',end);
        handle.removeEventListener('lostpointercapture',end);
        widget.classList.remove('report-widget-resizing');
        if(ev.type==='pointerup'&&widget.isConnected){
          if(ev.clientX!==e.clientX||ev.clientY!==e.clientY){
            move(ev);
            commitReportResize(target);
          }
        }else applyReportWidgetSize(widget,target.layout);
      }
      handle.addEventListener('pointermove',move);
      handle.addEventListener('pointerup',end);
      handle.addEventListener('lostpointercapture',end);
    });

    detail.addEventListener('keydown',function(e){
      var handle=e.target.closest('[data-report-resize]');
      if(!handle)return;
      var target=reportResizeTarget(handle);
      if(!target)return;
      var step=e.shiftKey?40:12;
      var dx={ArrowLeft:-step,ArrowRight:step}[e.key]||0;
      var dy={ArrowUp:-step,ArrowDown:step}[e.key]||0;
      if(!dx&&!dy)return;
      e.preventDefault();
      var rect=target.widget.getBoundingClientRect();
      resizeReportWidget(target.widget,rect,rect.width+dx,rect.height+dy);
      commitReportResize(target);
    });
  }

  function wireReportWidgets() {
    var detail=U.$('#sitDetail');
    wireReportResize(detail);
    detail.addEventListener('input',function(event){
      if(!event.target.matches('[data-cf-unit-query]'))return;
      cfUnitQueries.set(curId,event.target.value);
      filterCaseUnits(event.target.closest('#mod-resources'),event.target.value);
    });
    var report=U.$('#report'),tab=U.$('[data-sit-panel-tab][data-sit-collapse="report"]');
    detail.addEventListener('click',function(e){
      var button=e.target.closest('[data-report-widget-toggle]');
      if(!button)return;
      var id=button.closest('[data-report-widget-slot]')?.dataset.reportWidgetSlot||button.parentElement.id;
      var entry=reportWidgets.get(id);
      if(!entry)return;
      if(entry.layout.floating){dockReportSection(entry);return;}
      entry.layout.floating=true;
      placeReportSection(entry);
      saveReportSection(entry);
      button.focus({preventScroll:true});
    });

    detail.addEventListener('pointerdown',function(e){
      if(e.button!==0||!e.isPrimary||e.target.closest('button, input, select, a'))return;
      var grip=e.target.closest('[data-sr-grip], .rsec > .sec-head');
      if(!grip)return;
      var rush=grip.hasAttribute('data-sr-grip');
      var entry=reportWidgets.get(grip.parentElement.id);
      if(!rush&&!entry)return;
      var widget=rush?rushWidget:entry.widget,layout=rush?rushLayout:entry.layout;
      var place=rush?placeSuddenRush:function(){placeReportSection(entry);};
      var save=rush?saveSuddenRush:function(){saveReportSection(entry);};
      var dock=rush?dockSuddenRush:function(){dockReportSection(entry);};
      var restore={...layout},rect=widget.getBoundingClientRect(),x=e.clientX,y=e.clientY;
      var moving=false,dockTarget=null;
      function reportTarget(ev){
        return [report,tab].find(function(node){
          if(node.hidden||!node.getClientRects().length)return false;
          var b=node.getBoundingClientRect();
          return ev.clientX>=b.left&&ev.clientX<=b.right&&ev.clientY>=b.top&&ev.clientY<=b.bottom;
        });
      }

      function move(ev){
        if(ev.pointerId!==e.pointerId||!widget.isConnected)return;
        if(!moving&&Math.hypot(ev.clientX-x,ev.clientY-y)<5)return;
        if(!moving){
          moving=true;
          detail.setPointerCapture(e.pointerId);
          layout.floating=true;
          place();
          widget.classList.add('sr-dragging');
        }
        positionReportWidget(widget,rect.left+ev.clientX-x,rect.top+ev.clientY-y);
        var next=reportTarget(ev);
        if(next!==dockTarget){
          dockTarget?.classList.remove('sr-drop-target');
          next?.classList.add('sr-drop-target');
          dockTarget=next;
        }
      }
      function end(ev){
        if(ev.pointerId!==e.pointerId)return;
        document.removeEventListener('pointermove',move);
        document.removeEventListener('pointerup',end);
        document.removeEventListener('pointercancel',end);
        detail.removeEventListener('lostpointercapture',end);
        widget.classList.remove('sr-dragging');
        dockTarget?.classList.remove('sr-drop-target');
        if(!moving||!widget.isConnected)return;
        if(ev.type!=='pointerup'){
          Object.assign(layout,restore);
          place();
        }else if(reportTarget(ev)){
          dock();
        }else{
          layout.left=parseFloat(widget.style.left);
          layout.top=parseFloat(widget.style.top);
          save();
        }
      }
      document.addEventListener('pointermove',move);
      document.addEventListener('pointerup',end);
      document.addEventListener('pointercancel',end);
      detail.addEventListener('lostpointercapture',end);
    });

    window.addEventListener('resize',function(){
      if(detail.hidden||App.screen()!=='sit')return;
      if(rushWidget&&rushLayout.floating)positionReportWidget(rushWidget,rushLayout.left,rushLayout.top);
      reportWidgets.forEach(function(entry){
        if(entry.layout.floating)positionReportWidget(entry.widget,entry.layout.left,entry.layout.top);
      });
    });
  }

  function refreshSuddenRush(inc) {
    var dock=U.$('#mod-sudden-rush');
    if(!dock)return;
    var markup=SuddenRush.report(inc);
    if(!markup){dock.hidden=true;clearSuddenRush();return;}
    if(inc.id!==rushCase){
      clearSuddenRush();
      rushCase=inc.id;
      rushLayout=Object.assign({floating:false,left:Math.max(8,innerWidth/2-340),top:112},
        U.lsGet('sit.suddenRush.layout.'+rushCase,{}));
      rushWidget=U.el('section','sr-case-widget');
      rushWidget.setAttribute('aria-label','Sudden Rush activation');
      rushWidget.innerHTML='<header data-sr-grip title="Drag Sudden Rush"><span class="sr-grip-mark" aria-hidden="true"></span>'+
        '<strong>Sudden Rush</strong><button type="button" class="iconbtn" data-sr-toggle></button></header>'+
        '<div class="sr-report" data-sr-case></div>'+reportResizeHandle('Sudden Rush');
    }
    var parent=rushLayout.floating?U.$('#sitDetail'):dock;
    if(rushMarkup===markup){
      if(rushWidget.parentElement!==parent||dock.hidden)placeSuddenRush();
      return;
    }
    rushMarkup=markup;
    var target=rushWidget.querySelector('[data-sr-case]');
    target.innerHTML=markup;
    if(rushWidget.parentElement!==parent||dock.hidden)placeSuddenRush();
  }

  // ---------- light refresh ----------
  function refreshLive() {
    if (App.screen() !== 'sit') return;
    if (view === 'list') { renderList(); return; }
    var inc = Store.get('incidents', curId); if (!inc) return;
    refreshCaseActivity(inc);
    refreshSuddenRush(inc);
    // keep the chip values and heading pills current — they are replaced in place so the
    // user's scroll position and fold state are untouched
    var counts = {
      units: Store.where('units', function (u) { return u.incident_id === inc.id; }).length,
      calls: Store.where('calls', function (x) { return x.incident_id === inc.id; }).length,
      bodycams: Cams.bodycamsFor(inc.id).length,
      roadcams: Cams.roadcamsFor(inc.id).length
    };
    U.$$('#sitDetail [data-cnt]').forEach(function (el) {
      var k = el.getAttribute('data-cnt');
      if (counts[k] == null) return;
      if (k === 'calls' && /calls/.test(el.textContent)) el.textContent = counts[k] + ' calls';
      else el.textContent = counts[k];
    });
    var callList=U.$('.evidence-call-order');if(callList){var temp=document.createElement('div');temp.innerHTML=callsHtml(inc);var next=temp.querySelector('.evidence-call-order');if(next)callList.innerHTML=next.innerHTML;}
    renderCF(inc);
    renderStills(inc);
  }

  // ---------- report column: resize, float, slim ----------
  var RW = { min: 300, max: 900 };
  function reportState() {
    return U.lsGet('rp.state', { w: null, floating: false, slim: false, left: null, top: null, h: null });
  }
  function saveReport(st) { U.lsSet('rp.state', st); }
  function applyReport() {
    var st = reportState(), el = U.$('#report'), body = U.$('#sitDetail');
    if (!el) return;
    el.classList.toggle('floating', !!st.floating);
    el.classList.remove('slim');
    el.style.width = (st.floating && st.w) ? st.w + 'px' : '';
    if (st.floating) {
      if (!el.style.zIndex) UI.bringToFront(el);
      el.style.left = st.left || '40px'; el.style.top = st.top || '80px';
      el.style.height = (st.h || 520) + 'px'; el.style.maxHeight = 'calc(100vh - 120px)';
    } else {
      el.style.left = ''; el.style.top = ''; el.style.height = ''; el.style.maxHeight = ''; el.style.zIndex = '';
    }
    if (body) {
      // single-column grid only when the report is lifted out, so the map fills the space
      body.classList.toggle('report-out', !!st.floating||collapsedPanels.report);
      // docked: drive the column width from the grid so the map takes what is left
      body.style.gridTemplateColumns = '';
      body.style.setProperty('--report-width',st.w ? st.w+'px' : '32%');
    }
    var popButton=el.querySelector('[data-rp="float"]');
    if(popButton){
      var label=st.floating?'Dock report':'Pop out report';
      popButton.title=label;popButton.setAttribute('aria-label',label);
      popButton.setAttribute('aria-pressed',String(!!st.floating));
      popButton.innerHTML=ic(st.floating?'dock':'float',15);
    }
    var grab = el.querySelector('.rp-grab');
    if (grab) grab.setAttribute('aria-valuenow', Math.round(el.getBoundingClientRect().width));
    var wEl = el.querySelector('.rp-bar .rp-w b');
    if (wEl) wEl.textContent = Math.round(el.getBoundingClientRect().width);
  }
  function ensureReportChrome() {
    var el = U.$('#report'); if (!el) return;
    var st = reportState();
    var head=el.querySelector('.report-head');
    if(head&&!head.querySelector('[data-sit-collapse]')){
      var collapse=U.el('button','iconbtn',ic('chevR',15));
      collapse.type='button';collapse.dataset.sitCollapse='report';
      collapse.title='Collapse Situation report';
      collapse.setAttribute('aria-label',collapse.title);
      collapse.setAttribute('aria-controls','report');
      head.appendChild(collapse);
    }
    syncPanelCollapse();
    var existing = el.querySelector('.rp-grab');
    if (existing) {
      // already present for this render — just refresh the width readout
      var w = el.querySelector('.rp-bar .rp-w b'); if (w) w.textContent = Math.round(el.getBoundingClientRect().width);
      var slimBtn = el.querySelector('.rp-bar [data-rp="slim"]');
      if (slimBtn) slimBtn.classList.toggle('on', !!st.slim);
      var floatBtn = el.querySelector('.rp-bar [data-rp="float"]');
      if (floatBtn) { floatBtn.classList.toggle('on', !!st.floating); floatBtn.title = st.floating ? 'Dock back' : 'Float this report'; }
      return;
    }
    // the resize handle on the right edge (drag left/right)
    var grab = U.el('div', 'rp-grab');
    grab.setAttribute('role', 'separator');
    grab.setAttribute('aria-orientation', 'vertical');
    grab.title = 'Drag to resize';
    el.appendChild(grab);
    grab.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var st = reportState();
      if (st.floating) return;                 // floating windows use the corner instead
      var startX = e.clientX, startW = el.getBoundingClientRect().width;
      grab.setPointerCapture && grab.setPointerCapture(e.pointerId);
      el.classList.add('resizing');
      function mv(ev) {
        var w = Math.max(RW.min, Math.min(RW.max, startW - (ev.clientX - startX)));
        st.w = Math.round(w); saveReport(st);
        var b = U.$('#sitDetail'); if (b) b.style.setProperty('--report-width',st.w+'px');
      }
      function up() {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
        el.classList.remove('resizing'); U.emit('layout');
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    });
    // Native corner resizing stays attached to the floating window while its content scrolls.
    if (!el._rpResizeObserver && typeof ResizeObserver !== 'undefined') {
      el._rpResizeObserver=new ResizeObserver(function(){
        var current=reportState();if(!current.floating||el.hidden)return;
        var rect=el.getBoundingClientRect();
        current.w=Math.round(rect.width);current.h=Math.round(rect.height);saveReport(current);
      });
      el._rpResizeObserver.observe(el);
    }
    // persistent listeners, bound once to the element that survives re-renders
    if (!el._rpBound) {
      el._rpBound = true;
      // With the accordion switch on, clicking a heading switches which module is open
      // instead of folding just that one.
      el.addEventListener('click', function (e) {
        if (!locked()) return;
        var h = e.target.closest('.rsec > .sec-head');
        if (!h || e.target.closest('button, input, select')) return;
        e.stopPropagation();
        e.preventDefault();
        applyLock(h, null);
      }, true);
      // one click handler for every report control, including the dock-back button in the header
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-rp]'); if (!b) return;
        var st2 = reportState(), a = b.getAttribute('data-rp');
        if (a === 'slim') { st2.slim = !st2.slim; if (st2.slim) st2.floating = false; }
        if (a === 'float') { st2.floating = !st2.floating; if (st2.floating) { st2.w = st2.w || Math.round(el.getBoundingClientRect().width); st2.h = st2.h || 520; } }
        saveReport(st2); applyReport(); U.emit('mapresize');
      });
      // drag the header to move the report while it is floating
      el.addEventListener('pointerdown', function (e) {
        var st2 = reportState();
        if (!st2.floating) return;
        if (!e.target.closest('.report-head') && !e.target.closest('.rp-bar')) return;
        if (e.target.closest('button, input, select, .rp-grab, .rp-corner')) return;
        e.preventDefault();
        var r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        function mv(ev) {
          st2.left = Math.max(0, Math.min(window.innerWidth-r.width, ev.clientX - ox)) + 'px';
          st2.top = Math.max(50, Math.min(window.innerHeight-60, ev.clientY - oy)) + 'px';
          el.style.left = st2.left; el.style.top = st2.top; saveReport(st2);
        }
        function up() { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); }
        document.addEventListener('pointermove', mv);
        document.addEventListener('pointerup', up);
      });
      U.on('layout', applyReport);
      applyReport();
    }
  }

  function wireIncidentTooltip() {
    var bar=U.$('#caseBar'),tip=document.createElement('div'),active=null;
    tip.id='incidentDescriptionTooltip';tip.className='incident-description-tooltip';
    tip.setAttribute('role','tooltip');tip.hidden=true;document.body.appendChild(tip);
    function hide(){
      if(active)active.removeAttribute('aria-describedby');
      active=null;tip.hidden=true;
    }
    function show(button){
      if(!button)return;
      hide();active=button;
      tip.textContent=button.getAttribute('data-incident-description');
      button.setAttribute('aria-describedby',tip.id);tip.hidden=false;
      var r=button.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
      tip.style.top=Math.max(8,Math.min(r.bottom+8,window.innerHeight-h-8))+'px';
    }
    bar.addEventListener('pointerover',function(e){
      var b=e.target.closest('[data-incident-description]');
      if(b&&b!==active)show(b);
    });
    bar.addEventListener('pointerout',function(e){
      if(active&&!active.contains(e.relatedTarget))hide();
    });
    bar.addEventListener('focusin',function(e){show(e.target.closest('[data-incident-description]'));});
    bar.addEventListener('focusout',hide);
    document.addEventListener('click',hide);
    document.addEventListener('scroll',hide,true);
    document.addEventListener('keydown',function(e){if(e.key==='Escape')hide();});
    window.addEventListener('resize',hide);
  }
  function init() {

    const toolbar=U.$('#sitExport');
      const options=toolbar.querySelector('[data-export-options]');
      toolbar.querySelector('[data-export-sit]').onclick=()=>{options.hidden=!options.hidden;};
      for(const [selector,present] of [['[data-jpg]',false],['[data-present]',true]]){
        toolbar.querySelector(selector).onclick=()=>{options.hidden=true;SituationSummary.exportBrief(Store.get('incidents',curId),present);};
      }

    U.$('#miniDrawBar')?.addEventListener('click', function (e) {
      if(cancelMapPlacement)cancelMapPlacement();
      if(e.target.closest('[data-sit-measure]'))return;
      if(e.target.closest('[data-tool], [data-incident-upload], [data-geo]')){
        LocationScan.forMap(U.$('#sitMapWrap')).pause();
        MapMeasure.forMap(U.$('#sitMapWrap')).pause();
      }
    },true);

    U.$('#sitDetail').addEventListener('toggle',function(e){
      if(e.target.matches('[data-subject-sightings]'))subjectSightingsOpen.set(e.target.dataset.subjectSightings,e.target.open);
    },true);
    U.$('#sitDetail').addEventListener('click',function(e){
      var photo=e.target.closest('[data-subject-photo]');
      if(photo){Person.open(photo.dataset.poi,photo.dataset.subjectPhoto);return;}
      var button=e.target.closest('[data-select-subject]');
      if(!button)return;
      var person=Store.get('pois',button.dataset.selectSubject);
      if(!person||person.incident_id!==curId)return;
      selectedSubjectByCase[curId]=person.id;
      renderDetail();
      U.$$('#mod-person [data-select-subject]').find(function(item){return item.dataset.selectSubject===person.id;})?.focus({preventScroll:true});
    });
    wirePanelCollapse();
    wireSuddenRush();
    wireReportWidgets();
    initSitLayersPanel();
    wireHiddenMenu();
    U.$('#sitMapWrap').addEventListener('click',function(e){
      if(cancelMapPlacement&&e.target.closest('.scan-toggle, .measure-toggle'))cancelMapPlacement();
    });
    U.$('#miniDrawBar').addEventListener('click',function(e){
      if(e.target.closest('[data-incident-upload]')){if(miniDraw)miniDraw.cancel(false);openIncidentImages();}
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!UI.topDialog())closeItemActions();});
    wireIncidentTooltip();
    U.$('#sitListWrap').addEventListener('input',function(e){if(!e.target.matches('[data-sit-incident-search]'))return;incidentQuery=e.target.value;if(incidentQuery.trim()){listFilter='all';severityFilter='all';U.lsSet('sitFilter','all');U.lsSet('sitSeverityFilter','all');}renderList();});
    U.$('#sitListWrap').addEventListener('change',function(e){if(!e.target.matches('[data-sit-severity]'))return;severityFilter=e.target.value;U.lsSet('sitSeverityFilter',severityFilter);renderList();});
    U.$('#sitListWrap').addEventListener('click', function (e) {
      var group=e.target.closest('[data-incident-links]');
      if(group){
        e.stopPropagation();
        var id=group.dataset.incidentLinks,open=!expandedIncidentGroups.has(id);
        if(open)expandedIncidentGroups.add(id);else expandedIncidentGroups.delete(id);
        group.setAttribute('aria-expanded',String(open));
        incidentListMarkup=null;
        U.$$('[data-linked-to]',U.$('#sitList')).forEach(function(row){if(row.dataset.linkedTo===id)row.hidden=!open;});
        return;
      }
      var t = e.target.closest('[data-open-case]');
      if (t) {e.stopPropagation();openCase(t.getAttribute('data-open-case'));return;}
      var f = e.target.closest('[data-sfilter]');
      if (f) { listFilter = f.getAttribute('data-sfilter'); U.lsSet('sitFilter', listFilter); renderList(); }
    });
    function updateLayerSet(layers){Object.assign(miniOn,layers);U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();}
    U.on('ops:cameraLayers',updateLayerSet);U.on('ops:locationLayers',updateLayerSet);
    U.on('ops:place',function(change){miniOn[change.key]=change.value;U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();});
    U.on('ops:reset',function(ctx){if(ctx!=='sit')return;Object.keys(miniOn).forEach(function(key){if(key!=='buildings3d'&&key!=='markings')miniOn[key]=false;});U.lsSet('miniLayers',miniOn);sitResourceFilter={scope:'incident',division:'all',kind:'all',status:'all'};U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();renderSitLayers();});U.on('ops:reveal',function(layers){layers.forEach(function(key){miniOn[key]=true;});U.lsSet('miniLayers',miniOn);applyMini();});
    U.$('#sitLayersPanel').addEventListener('change',function(e){var key=e.target.dataset.sitResource;if(!key)return;sitResourceFilter[key]=e.target.value;U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();renderSitLayers();});
    U.$('#sitLayersPanel').addEventListener('click', function (e) {
      var layer=e.target.closest('[data-sit-layer]');if(layer){var key=layer.dataset.sitLayer;miniOn[key]=miniOn[key]===false;U.lsSet('miniLayers',miniOn);applyMini();renderSitLayers();return;}
      if(e.target.closest('[data-sit-layer-reset]')){OperationalFilters.reset('sit',false);MapView.LAYERS.forEach(function(l){miniOn[l.id]=l.def;});sitResourceFilter={scope:'incident',division:'all',kind:'all',status:'all'};U.lsSet('miniLayers',miniOn);U.lsSet('sitResourceFilter',sitResourceFilter);applyMini();render();return;}
    });
    U.$('#sitDetail').addEventListener('click', function (e) {
      var linked=e.target.closest('[data-open-linked-case]');
      if(linked){openCase(linked.dataset.openLinkedCase);return;}
      if(e.target.closest('[data-summarise-situation]')){SituationSummary.generate(curId);return;}
      var lk = e.target.closest('[data-lock]');
      if (lk) { U.lsSet('rp.lock', !locked()); applyLock(); return; }
      var b = e.target.closest('[data-report-all]');
      if (!b) return;
      var fold = b.getAttribute('data-report-all') === '1';
      U.$$('#report .rsec').forEach(function (sec) {
        sec.classList.toggle('folded', fold);
        UI.setFolded(sec.getAttribute('data-sec'), fold);
        var hd = sec.querySelector('.sec-head'); if (hd) hd.setAttribute('aria-expanded', String(!fold));
      });
      // "Open all" means the user wants to work section by section
      if (!fold && locked()) { U.lsSet('rp.lock', false); applyLock(); }
    });
    ensureReportChrome();
    U.$('#miniToggles').innerHTML='<button type="button" class="map-fit-button" data-mini-fit aria-label="Fit case on map" title="Fit case">'+'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="2"/><path d="M9 6H6v3m9-3h3v3M6 15v3h3m9-3v3h-3"/></svg>'+'</button>';
    U.$('#miniToggles').addEventListener('click', function (e) {
      if(e.target.closest('[data-summarise-situation]')){SituationSummary.generate(curId);return;}
      if(e.target.closest('[data-mini-tags]')){showTags=!showTags;U.lsSet('situationMapTags',showTags);applyMini();return;}
      if (e.target.closest('[data-mini-fit]')) { fitMini(Store.get('incidents', curId)); return; }
      var b = e.target.closest('[data-mini]'); if (!b) return;
      var k = b.getAttribute('data-mini'); miniOn[k] = !miniOn[k]; U.lsSet('miniLayers', miniOn); applyMini();
    });
    U.$('#miniNotice').addEventListener('click',function(e){
      if(!e.target.closest('[data-retry-sit-map]'))return;
      miniStartFailed=false;
      if(!window.maplibregl){window.location.reload();return;}
      miniNotice('');
      if(mini)mini.setStyle(View3D.styleUrl(true),{diff:false});
      openMini(Store.get('incidents',curId));
    });
    document.addEventListener('click', function (e) {
      var f = e.target.closest('[data-fly]');
      if (f && mini && App.screen() === 'sit') {
        var p = f.getAttribute('data-fly').split(',');
        if(f.dataset.cfUnit){
          var inc=Store.get('incidents',curId),unit=Store.get('units',f.dataset.cfUnit);
          if(!Store.validLocation(unit))return;
          var stage=SuddenRush.mapUnits(inc).get(unit.id);
          revealCaseResources();
          updateVisibility(curId,function(state){delete state.hidden['unit:'+unit.id];});
          applyMini();
          renderSitLayers();
          mini.jumpTo({center:[unit.lng,unit.lat],zoom:17});
          Pins.showUnit(mini,unit,null,stage);
          return;
        }
        var callId=f.getAttribute('data-call-id'),call=callId&&Store.get('calls',callId);
        if(call&&!hiddenItem('call:'+call.id)){miniOn.calls=true;U.lsSet('miniLayers',miniOn);applyMini();var rows=Pins.orderedCalls(call.incident_id);showItemPopup('call:'+call.id,function(){return Pins.showCall(mini,call,rows.findIndex(function(c){return c.id===call.id;})+1);});}
        try { mini.flyTo({ center: [+p[1], +p[0]], zoom: 17, duration: U.lessMotion() ? 0 : 500 }); } catch (err) {}
      }
    });
    setInterval(function () {
      U.$$('[data-ago]').forEach(function (el) { el.textContent = U.ago(+el.getAttribute('data-ago')); });
    }, 1000);
    U.on('live', refreshLive);
    setInterval(refreshResourceTimers,1000);
    // Keep the case map's shapes and pins in step with the shared lists. Without this the
    // shapes froze at whatever existed when the case was first opened.
    U.on('store:annotations', function (change) {
      if(change&&change.op==='remove'){
        var id=change.row.incident_id,key='anno:'+change.row.id;
        if(id&&hiddenItem(key,id)){
          delete itemVisibility[id].hidden[key];U.lsSet(itemVisibilityKey,itemVisibility);updateVisibilityButton();
        }
      }
      if (!mini) return;
      refreshMiniShapes(Store.get('incidents', curId));
      var incNow = Store.get('incidents', curId);
      if (incNow) drawMiniMarkers(incNow);
    });
    function refreshSubject(){
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);if(!inc)return;
      var poi=selectedSubject(inc),widget=U.$('#mod-person');
      if(!!poi!==!!widget){render();return;}
      renderStills(inc);
    }
    ['pois','incidents','identifications'].forEach(function(t){U.on('store:'+t,refreshSubject);});
    U.on('poi:uploaded',function(event){
      if(App.screen()!=='sit'||view!=='detail'||curId!==event.incidentId)return;
      miniOn.footagestills=true;
      U.lsSet('miniLayers',miniOn);
      applyMini();
      renderSitLayers();
    });
    U.on('store:incident_images',function(change){
      if(App.screen()!=='sit'||view!=='detail'||change.row.incident_id!==curId)return;
      var inc=Store.get('incidents',curId);
      if(!inc)return;
      if(mini)drawMiniMarkers(inc);
      if(change.op==='remove'&&hiddenItem('still:'+change.row.id,curId)){
        delete itemVisibility[curId].hidden['still:'+change.row.id];
        U.lsSet(itemVisibilityKey,itemVisibility);
      }
    });
    U.on('manhunt:filters',applyMini);
    U.on('layout',function(){if(App.screen()!=='sit'&&cancelMapPlacement)cancelMapPlacement();});
    U.on('sighting:caption',function(change){
      var caption=U.$('[data-subject-still-caption]');
      if(!caption||caption.dataset.subjectStillCaption!==change.id)return;
      caption.textContent=change.value;
      caption.hidden=!change.value.trim();
    });
    U.on('store:poi_images',function(){
      refreshSubject();
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);
      if(inc&&mini)drawMiniMarkers(inc);
    });
    function syncMapStyle(){if(mini)mini.setStyle(View3D.styleUrl(true));}
    U.on('theme',syncMapStyle);
    U.on('basemap:choice',syncMapStyle);
    U.on('layout',function(){requestAnimationFrame(function(){if(App.screen()==='sit'&&view==='detail'){sizeMini();var inc=Store.get('incidents',curId);if(inc)renderStills(inc);}});});
    U.on('store:sightings', function () {
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);
      if(!inc)return;
      renderStills(inc);
      if(mini)refreshMiniShapes(inc);
    });
    U.on('data', function () { if (App.screen() === 'sit') {render();if(mini&&window.POIUpdates)POIUpdates.anchor(mini);} });
    U.on('sighting:time',function(){if(App.screen()==='sit'&&view==='detail')renderStills(Store.get('incidents',curId));});
    U.on('manhunt:motion',function(){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412'||!mini)return;
      miniMarkers.forEach(function(marker){var opts=marker._opts;if(!opts||opts.kind!=='unit'||!opts.id)return;var unit=Store.get('units',opts.id);if(!unit)return;marker.setLngLat([unit.lng,unit.lat]);if(unit.at_npc)marker.setOffset([unit.id==='U-FRCA1'?-17:17,0]);else marker.setOffset([0,0]);var element=marker.getElement();if(element)element.title=unit.callsign+' · '+unit.status+' · '+(unit.destination||'');});
    });
    U.on('manhunt:arrival',function(){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412')return;
      refreshLive();if(mini)applyMini();
    });
    U.on('manhunt:step',function(update){
      if(App.screen()!=='sit'||view!=='detail'||curId!=='INC-0412')return;
      if(openingCallOnly(curId))closeItemPopup();
      if(mini&&(!window.Manhunt||!Manhunt.isPlaying()))fitMini(Store.get('incidents',curId));
      if(update&&update.imageId){
        renderStills(Store.get('incidents',curId));
        var image=Store.get('poi_images',update.imageId);
        if(image&&image.camera_id&&mini){
          miniOn.cameras=true;U.lsSet('miniLayers',miniOn);applyMini();
          if(window.POIUpdates&&POIUpdates.pending()){
            POIUpdates.anchor(mini);
          }
        }
      }
    });
    var rushUnitRefresh;
    U.on('store:units',function(change){
      if(App.screen()!=='sit'||view!=='detail'||rushUnitRefresh)return;
      var inc=Store.get('incidents',curId);
      if(!inc?.sudden_rush||!SuddenRush.mapUnits(inc).has(change.row.id))return;
      rushUnitRefresh=requestAnimationFrame(function(){
        rushUnitRefresh=null;
        if(App.screen()!=='sit'||curId!==inc.id||view!=='detail')return;
        applyMini();
        refreshSuddenRush(inc);
      });
    });
    U.on('store:incidents',function(){
      if(App.screen()!=='sit'||view!=='detail')return;
      var inc=Store.get('incidents',curId);
      if(inc)refreshIncidentLinks(inc);
    });
    ['intel_log','ops_actions','calls','sightings','deployments','incidents'].forEach(function(table){
      U.on('store:'+table,function(change){
        var incidentId=table==='incidents'?change.row.id:change.row.incident_id;
        if(!incidentId||incidentId!==curId||App.screen()!=='sit'||view!=='detail')return;
        if(table==='intel_log'||table==='ops_actions')refreshLive();
        else {
          var inc=Store.get('incidents',curId);
          if(inc){
            refreshCaseActivity(inc);
            if(table==='deployments'||table==='incidents'){
              refreshSuddenRush(inc);
              if(inc.sudden_rush)applyMini();
              renderCF(inc);
            }
          }
        }
      });
    });
  }

  // exposure for the verifier
  window.__mini = { map: function () { return mini; }, fit: function () { return fitMini(Store.get('incidents', curId)); }, apply: function () { return applyMini(); }, defs: function () { return miniLayersDef(); }, on: function () { return miniOn; } };

  window.Situation = {
    selectedSubject:selectedSubject, init: init, render: render, openCase: openCase, backToList: backToList, current: function () { return curId; },
    hideMapCallout:function(image){return hiddenItem('camera:'+image.camera_id)||hiddenItem('still:'+image.id);},
    view: function () { return view; }, openBodyInCase: openBodyInCase, closeBody: closeBody, serious: seriousAll,
    paintThumb: paintThumb, countsOf: countsOf, mini: function () { return mini; }, draw: function () { return miniDraw; },
    showFormLocations:function(inc){if(!inc||curId!==inc.id)return;OperationalFilters.clearIncidentFilters('sit');miniOn.incident=true;miniOn.markings=true;U.lsSet('miniLayers',miniOn);applyMini();if(miniDraw)miniDraw.render();fitMini(inc);},
    focusSuddenRush:function(section){
      if(!rushWidget)return;
      if(section==='map'){
        miniOn.units=true;
        miniOn.markings=true;
        U.lsSet('miniLayers',miniOn);
        applyMini();
        fitMini(Store.get('incidents',curId));
        U.$('#miniMap').focus({preventScroll:true});
        return;
      }
      var report=rushWidget.closest('#report');
      if(report?.hidden)U.$('[data-sit-panel-tab][data-sit-collapse="report"]').click();
      if(report)rushWidget.querySelector('[data-sr-grip]').scrollIntoView({block:'nearest'});
      rushWidget.querySelector('[data-sr-toggle]').focus({preventScroll:true});
    },
    refreshMiniShapes: function () { return refreshMiniShapes(Store.get('incidents', curId)); },
    renderStills: renderStills, rsec: rsec
  };
})();
