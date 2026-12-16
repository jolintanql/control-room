/* pins.js — ONE map pin, used by the 3D vector map and the case map.
   ---------------------------------------------------------------------------
   WHY THIS FILE EXISTS
   The old pins were a coloured blob with the name in a SEPARATE absolutely
   positioned node that overlapped it. Two separate things in two separate places
   can drift apart, and that is exactly what happened: as you zoomed out the blob
   stayed put, the name kept its fixed screen offset, and the name floated away
   from the thing it named.

   Here a pin is a single element. The icon, the little leader line and the name
   are all CHILDREN of that one element, and the whole element is anchored to one
   lngLat. A pin and its name therefore cannot separate at any zoom — it is not a
   matter of keeping two positions in sync, there is only one position.

   HOW TO USE
     Pins.make({ kind:'unit', label:'FRC-A1', sub:'Fast Response Car',
                 lat:1.3, lng:103.85, color:'#FF4D5E', icon:'bolt',
                 side:'right', click:fn })
       -> returns a MapLibre Marker, already added to the map.

   Kinds drive the shape of the pin:
     unit      coloured disc + line icon, always named with its callsign
     incident  bigger disc, severity coloured, alert icon
     sighting  small dot on the sighting trail
     projected hollow ring — a guess, not a report
     call      small disc, phone icon
     camera    coloured disc, CCTV line icon
     anno      annotation: pin / hazard / evidence / pin text chip
     guess     diamond (rotated square)
     placard   label only, no icon (reference places, high-rise heights)
   --------------------------------------------------------------------------- */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  // The line icons that exist in util.js, per marker kind. These are the SAME
  // icons the flat 2D map uses, so a unit looks the same on both maps.
  var ICON = {
    unit: { frc: 'car', patrol: 'car', k9: 'dog', bike: 'bike', foot: 'policeman' },
    incident: 'alert', call: 'phone', camera: 'cctv', bodycam: 'video',
    anno: { cordon: 'cordon', area: 'poly', polygon: 'poly', arrow: 'arrow', route: 'route',
            freehand: 'pen', pin: 'pin', text: 'text', hazard: 'incidentLocation',
            casualty: 'ambulance', evidence: 'evidence', note: 'note' },
    guess: 'pin', place: 'map', sighting: 'eye'
  };

  Object.assign(ICON.unit, UI.UNIT_ICON);

  // Each pin kind has its own size. The dot is drawn at this size and, on the flat map, the
  // Leaflet icon box is set to the same value, so the dot lands exactly on its coordinate.
  var SIZE = { incident: 42, unit: 38, call: 18, camera: 26, bodycam: 18,
               sighting: 14, projected: 22, guess: 18, anno: 26, placard: 26 };

  function sizeFor(o) { if(o.kind==='call'&&o.order)return 30; if(o.kind==='anno'&&typeof o.size==='number'&&isFinite(o.size))return Math.max(window.Draw&&Draw.symbol(o.tool)?40:24,Math.min(144,o.size)); if(o.kind==='anno'&&window.Draw&&Draw.symbol(o.tool))return 52; return o.kind === 'anno' && (o.tool === 'text' || o.tool === 'note') ? 8 : (SIZE[o.kind] || 26); }
  function setLabelScale(container, zoom) {
    if (!container || !Number.isFinite(zoom)) return 1;
    var stops = [[5,.62],[7,.69],[9,.77],[11,.86],[13,.94],[15,1]];
    var scale = stops[0][1];
    for (var i=1;i<stops.length;i++) {
      var a=stops[i-1],b=stops[i];
      if (zoom <= b[0]) { var t=Math.max(0,(zoom-a[0])/(b[0]-a[0])); scale=a[1]+(b[1]-a[1])*t; break; }
      scale=b[1];
    }
    const iconScale = Math.max(.28, Math.min(1, .28 + (zoom - 8) * .09));
    container.style.setProperty('--map-icon-scale', iconScale.toFixed(3));
    container.style.setProperty('--map-label-scale', scale.toFixed(3));
    return scale;
  }

  function dimensions(o){
    if(o.formPoint)return {width:22,height:22};
    var size=sizeFor(o),sym=o.kind==='anno'&&window.Draw&&Draw.symbol(o.tool),oval=sym&&sym.symbol==='oval';
    var minW=sym?40:24,minH=oval?24:minW;
    return {width:typeof o.width==='number'&&isFinite(o.width)?Math.max(minW,Math.min(320,o.width)):size,
      height:typeof o.height==='number'&&isFinite(o.height)?Math.max(minH,Math.min(320,o.height)):oval?Math.round(size*.6154):size};
  }

  // ---------- the one place that decides what a pin looks like ----------
  function unitCode(o) {
    var match=String(o.label||'').toUpperCase().match(/^(FRC|ERT|IRT|GRF|TL|K9|SOC|GC|APD|PCG|TRS|TP|CNU|HTUAV|UAV|CPC|PIB|CMD|AMB|PL|RT|FB|LFAV|HMV)(?:[- \d]|$)/);
    return match?match[1]:({frc:'FRC',patrol:'PAT',k9:'K9',bike:'BIKE',foot:'FOOT',ambulance:'AMB'}[o.key]||String(o.key||'UNIT').toUpperCase());
  }
  function htmlFor(o) {
    var kind = o.kind || 'anno';
    var cls = ['pin', 'pin-' + kind];
    var body = '';
    var name = o.label;
    var symbol = kind==='anno'&&window.Draw?Draw.symbol(o.tool):null;
    // --ps is the pin's own size, used by .pin-dot so the dot and the Leaflet icon box agree.
    // --pc is the pin's accent. It is set HERE, as a declaration, only when the caller names a
    // colour — otherwise it is left alone so .pin-sev-* can supply it. Setting it unconditionally
    // (or as an inline style that outranks the classes) is what flattened every incident to red.
    var dim=dimensions(o);var decls = ['--ps:' + sizeFor(o) + 'px','--pw:'+dim.width+'px','--ph:'+dim.height+'px'];
    var pc = function (fallback) { if (o.color) decls.push('--pc:' + o.color); else if (fallback) decls.push('--pc:' + fallback); };

    if (kind === 'unit') {
      cls.push('pin-round');
      if(o.rushStage)cls.push('pin-rush-unit','sr-stage-'+o.rushStage.key);
      pc('#FF4D5E');
      body = ic(ICON.unit[o.key] || 'car', 18)+'<b class="unit-type-code">'+esc(unitCode(o))+'</b>';
      name = o.showCallsign ? o.label : null;
      o = Object.assign({}, o, {sub:null});
    } else if (kind === 'incident') {
      // severity comes from the .pin-sev-* class, so only push --pc if a colour was given
      cls.push('pin-round', 'pin-lg', 'pin-sev-' + (o.sev || 'Low').toLowerCase());
      pc(null);
      body = ic('alert', 22);
      if (o.serious) cls.push('pin-serious');
    } else if (kind === 'sighting') {
      cls.push('pin-round', 'pin-sm');
      if (o.nomove) cls.push('pin-nomove');
      pc('#C8313A');
      cls.push('pin-sighting-label');
    } else if (kind === 'projected') {
      cls.push('pin-round', 'pin-proj');
      if (o.confirmed) cls.push('pin-confirmed');
      pc('#C8313A');
      name = o.confirmed ? 'LAST CONFIRMED' : 'PROJECTED';
    } else if (kind === 'call') {
      cls.push('pin-round', 'pin-sm');
      pc('#A78BFA');
      body = ic('phone', o.order ? 16 : 12) + (o.order ? '<b class="call-sequence-number">'+esc(o.order)+'</b>' : '');
      if(o.order)cls.push('pin-call-sequence');
      if(o.order===1)cls.push('pin-call-first');
    } else if (kind === 'camera' || kind === 'bodycam') {
      cls.push(kind === 'camera' ? 'pin-round' : 'pin-square', 'pin-sm');
      pc(kind === 'camera' ? '#9FBFD8' : '#22D3EE');
      body = kind === 'camera' ? '<svg class="camera-glyph" viewBox="0 0 32 32" aria-hidden="true"><g fill="currentColor" stroke="none"><rect x="2" y="8" width="20" height="16" rx="3"/><path d="M23 13l7-4v14l-7-4z"/></g></svg>' : ic(ICON[kind], 14);
      if (kind === 'camera' && Number.isFinite(o.bearing)) decls.push('--camera-angle:' + (o.bearing + 90) + 'deg');
      o=Object.assign({},o,{sub:null});
      if (o.off) cls.push('pin-off');
    } else if (kind === 'guess') {
      cls.push('pin-diamond', 'pin-sm');
      pc(o.conf || '#FFB020');
    } else if (kind === 'worship') {
      cls.push('pin-square', 'pin-sm');
      pc('#F2D16B');body=ic('building',13);
    } else if (kind === 'placard') {
      cls.push('pin-placard');
      pc('var(--tx-2)');
      body = o.icon ? ic(o.icon, 11) : '';
    } else if (kind === 'anno') {
      if(symbol){
        cls.push('pin-annotation-symbol','pin-symbol-'+symbol.symbol);
        if(o.tool==='ambulance')cls.push('pin-ambulance');
        pc(symbol.color);
        if(o.formPoint){
          cls.push('pin-form-point');
          body='<span class="form-point-ring" aria-hidden="true"></span><b class="form-point-code">'+esc(symbol.code)+'</b>';
        }else body=Draw.symbolHtml(symbol);
        name=null;
      }
      else if (o.tool === 'text' || o.tool === 'note') {
        // text and notes ARE the label — no icon, no disc
        cls.push('pin-note');
        pc('#60A5FA');
      } else {
        cls.push('pin-round');
        pc('#FFB020');
        body = ic(ICON.anno[o.tool] || 'pin', 13);
      }
    }

    if (o.compactSighting) cls.push('pin-sighting-label');
    if (o.protected) cls.push('pin-protected');
    if (o.sub) cls.push('pin-has-sub');

    var timedSighting = kind === 'sighting' && Number.isFinite(o.sightingTime);
    var labelHtml = '';
    if (o.compactSighting && kind==='anno') {
      const [subject,...time]=String(o.sub||'Sighting').split(' · ');
      const rows=String(name||'').split('\n').filter(Boolean).map(line=>{
        const match=/^(Appearance|Clothing|Weapon|Tattoo|Other details): (.*)$/.exec(line);
        return match ? '<span class="sighting-card-row"><strong>'+esc(match[1])+'</strong><span>'+esc(match[2])+'</span></span>' :
          '<span class="sighting-card-observation">'+esc(line)+'</span>';
      }).join('');
      labelHtml='<span class="pin-tag sighting-map-card"><span class="sighting-card-head"><strong>'+esc(subject)+'</strong>'+
        (time.length?'<span>'+esc(time.join(' · '))+'</span>':'')+'</span>'+
        (o.sightingPhoto?'<img class="sighting-card-photo" src="'+esc(o.sightingPhoto)+'" alt="Sighting photo" draggable="false">':'')+
        '<span class="sighting-card-details">'+rows+'</span></span>';
    } else if (name || o.sub || timedSighting) {
      labelHtml =
        '<span class="pin-tag">' +
          (name ? '<span class="pin-name">' + esc(name) + '</span>' : '') +
          (kind==='unit'&&o.femaleCrew ? femaleCrewBadge() : '') +
          (o.sub ? '<span class="pin-sub">' + esc(o.sub) + '</span>' : '') +
          (timedSighting ? '<span class="pin-age" data-ago="' + o.sightingTime + '">' + esc(U.ago(o.sightingTime)) + '</span>' : '') +
          (kind === 'sighting' && o.verified === false ? '<span class="pin-unverified" aria-label="Unverified" title="Unverified">?</span>' : '') +
        '</span>';
    }
    var side = kind==='unit'||(kind==='anno'&&o.tool==='hazard')?'top':kind==='camera'||kind==='bodycam'?'bottom':o.side || 'right';
    if(kind==='camera'||kind==='bodycam'){
      var status=feedStatus(o.status);
      body+='<i class="feed-state feed-'+status.toLowerCase()+'" title="Feed status: '+status+'" aria-label="Feed status: '+status+'"></i>';
    }
    return '<span class="' + cls.join(' ') + (labelHtml ? ' pin-side-' + side : '') + '"'+(kind==='anno'&&o.id?' data-annotation-id="'+esc(o.id)+'"':'')+' style="' + decls.join(';') + '">' +
      '<span class="pin-dot">' + body + '</span>' +
      labelHtml +
      (kind==='call'&&o.description?'<span class="pin-call-description'+(o.hideDescription?' pin-call-description-actionable':'')+'">'+esc(o.description)+
        (o.hideDescription?'<button type="button" class="pin-call-description-hide" title="Hide call label" aria-label="Hide label for call '+esc(o.order)+'">'+ic('chevD',13)+'</button>':'')+'</span>':'')+
      (o.cameraId?'<span class="pin-camera-shortcut">'+ic('camera',11)+esc(o.cameraId)+(o.cameraCount>1?' +'+(o.cameraCount-1):'')+'</span>':'')+
      (o.callOrder?'<button type="button" class="pin-map-call" title="View call '+esc(o.callOrder)+'" aria-label="View call '+esc(o.callOrder)+'">'+ic('phone',11)+'<b>'+esc(o.callOrder)+'</b></button>':'')+
    '</span>';
  }

  // Returns an element ready to hand to a map engine. `make` adds it for you.
  function feedStatus(raw){
    var status=String(raw||'').toLowerCase();
    return ['online','live'].includes(status)?'Online':status==='offline'?'Offline':'Unknown';
  }
  function el(o) {
    var wrap = document.createElement('div');
    wrap.className = 'pin-wrap';
    wrap.innerHTML = htmlFor(o);
    var inner = wrap.firstChild;
    if (o && o.title !== false) wrap.title = o.title || [o.label, o.sub].filter(Boolean).join(' · ');
    if(o.kind==='camera'||o.kind==='bodycam')wrap.title+=' · Feed '+feedStatus(o.status);
    if (o.hideDescription && o.description) {
      var hideButton = inner.querySelector('.pin-call-description-hide');
      ['pointerdown','mousedown','touchstart','dblclick'].forEach(function(type){
        hideButton.addEventListener(type,function(e){e.stopPropagation();});
      });
      hideButton.addEventListener('click',function(e){
        e.stopPropagation();
        if(e.detail===0)wrap.focus({preventScroll:true});
        hideButton.parentNode.remove();
        o.hideDescription();
      });
    }
    if (o && (o.click||o.callClick)) {
      wrap.style.cursor = 'pointer';
      var clickTimer;
      wrap.addEventListener('click',function(e){e.stopPropagation();if(e.target.closest('.pin-map-call')&&o.callClick){o.callClick(e);return;}if(!o.click)return;if(o.dblclick){clearTimeout(clickTimer);clickTimer=setTimeout(function(){o.click(e);},500);}else o.click(e);});
      if(o.dblclick)wrap.addEventListener('dblclick',function(e){e.preventDefault();e.stopPropagation();clearTimeout(clickTimer);o.dblclick(e);});
    }
    if(o.dblclick)wrap.title=(wrap.title?wrap.title+' · ':'')+(o.doubleClickHint || 'Double-click to move or resize');
    wrap._pin = inner;
    return wrap;
  }

  // Create and place. `map` is a maplibregl.Map.
  function make(map, o) {
    if (!map || !window.maplibregl) return null;
    var e = el(o);
    // The engine alone owns the wrapper transform. Its box is the geographic anchor,
    // independent of label width, text length, pitch and label visibility.
    var dim=dimensions(o);
    e.style.width=dim.width+'px';e.style.height=dim.height+'px';
    var m = new maplibregl.Marker({ element: e, anchor: 'center', pitchAlignment: 'viewport', rotationAlignment: 'viewport' })
      .setLngLat([o.lng, o.lat]).addTo(map);
    m._opts = o;
    return m;
  }

  // ---------- Leaflet ----------
  // The flat 2D map gets the SAME pin as the two 3D maps, so all three look and behave
  // identically. An earlier version gave the 2D map its own bespoke label marker instead, and
  // that version is what still let labels sit at inconsistent distances from their pins.
  // The dot is centred on the anchor, so the label that hangs off it is anchored too.
  function leafletIcon(o) {
    // A placard has no dot — the name IS the pin — so anchor it at its own left edge.
    if (o.kind === 'placard') {
      return L.divIcon({
        className: 'pin-leaf pin-leaf-placard', html: htmlFor(o),
        iconSize: [0, 0], iconAnchor: [0, 0]
      });
    }
    // The box must be exactly the dot's size (SIZE, which also drives --ps and .pin-dot), with the
    // anchor at its centre, so Leaflet's negative-margin offset lands the dot on the coordinate.
    var dim=dimensions(o);
    // The class must NOT be `.pin-wrap`: that sets position: relative for MapLibre, and Leaflet's
    // marker depends on position: absolute. Same specificity and app.css loads after leaflet.css,
    // so `.pin-wrap` would win and every flat-map marker would lose its position.
    return L.divIcon({
      className: 'pin-leaf', html: htmlFor(o),
      iconSize: [dim.width, dim.height], iconAnchor: [dim.width/2, dim.height/2]
    });
  }

  // ---------- label de-cluttering ----------
  // Measured problem: with every label always on, the island-wide view stacked hundreds of
  // overlapping labels on top of each other and burying the map. This keeps the most important
  // labels and drops the ones that would collide, so a name is either readable or absent —
  // never a smudge. The dots themselves are never dropped.
  function declutter(list, pad) {
    pad = pad == null ? 3 : pad;
    var entries = (list || []).filter(function (x) { return x && x.pin; });
    entries.forEach(function (x) { x.pin.classList.remove('pin-mute'); });
    var boxes = [];   // every dot, reserved first: a label must not cover another pin
    var placed = [];  // dot + label rects accepted so far
    entries.forEach(function (x) {
      var dot = x.pin.querySelector('.pin-dot');
      var b = (dot && dot.offsetParent !== null) ? dot.getBoundingClientRect() : x.pin.getBoundingClientRect();
      if (b.width || b.height) boxes.push(expand(b, 0));
    });
    // highest rank first: the room's own cases and units beat stray calls
    var ordered = entries.slice().sort(function (a, b) { return (b.rank || 0) - (a.rank || 0); });
    var shown = 0;
    ordered.forEach(function (x) {
      var tag = x.pin.querySelector('.pin-tag');
      if (!tag) return;
      var r = tag.getBoundingClientRect();
      if (!r.width && !r.height) return;
      var box = expand(r, pad);
      var hit = false;
      for (var i = 0; i < boxes.length && !hit; i++) if (overlap(box, boxes[i])) hit = true;
      for (var j = 0; j < placed.length && !hit; j++) if (overlap(box, placed[j])) hit = true;
      if (hit) { x.pin.classList.add('pin-mute'); }
      else { x.pin.classList.remove('pin-mute'); placed.push(box); shown++; }
    });
    return { shown: shown, total: ordered.length };
  }
  function expand(r, p) { return { l: r.left - p, t: r.top - p, r: r.right + p, b: r.bottom + p }; }
  function overlap(a, b) { return !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t); }

  // Convenience: wipe a list of markers and drop them all.
  function clear(list) {
    (list || []).forEach(function (m) { try { m.remove(); } catch (e) {} });
    return [];
  }

  // Separate nearby display symbols while retaining their geographic anchors.
  function spread(map,markers) {
    if (map.getZoom() < 13) {
      markers.forEach(marker => { if (marker._opts?.kind) marker.setOffset([0, 0]); });
      return;
    }
    var canvas=map.getCanvas(),width=canvas.clientWidth,height=canvas.clientHeight,placed=[];
    var ranked=markers.slice().sort(function(a,b){
      function rank(m){var k=(m._opts||{}).kind;return k==='incident'?5:k==='anno'?4:!k?3:k==='unit'?2:1;}
      return rank(b)-rank(a);
    });
    ranked.forEach(function(m){
      var o=m._opts||{},kind=o.kind,e=m.getElement();

      var p=map.project(m.getLngLat()),photo=!kind&&e.classList.contains('footage-still-marker');
      var w=photo?160:kind==='camera'||kind==='bodycam'?76:kind==='incident'?130:kind==='unit'?48:32;
      var h=photo?184:kind==='camera'||kind==='bodycam'?58:kind==='incident'?50:kind==='unit'?48:32;
      if(kind==='anno'){
        var size=dimensions(o);
        w=o.formPoint?Math.max(size.width,44):size.width;
        h=o.formPoint?size.height+32:size.height;
      }
      function box(dx,dy){return {l:p.x+dx-w/2-7,r:p.x+dx+w/2+7,t:p.y+dy-(photo?h:kind==='incident'?95:o.formPoint?h-11:h/2)-7,b:p.y+dy+(photo?0:o.formPoint?11:h/2)+7};}
      var candidates=[[0,0]];
      if(kind!=='incident' && kind!=='anno' && kind!=='sighting' && !o.fixedPosition && !photo)for(var radius=44;radius<=308;radius+=44)for(var a=0;a<12;a++){var angle=a*Math.PI/6;candidates.push([Math.round(Math.cos(angle)*radius),Math.round(Math.sin(angle)*radius)]);}
      var chosen=candidates[0],best=Infinity;
      candidates.some(function(c){
        var b=box(c[0],c[1]),hits=placed.filter(function(x){return overlap(b,x);}).length;
        if(b.l<5||b.r>width-5||b.t<5||b.b>height-5)hits+=20;
        if(hits<best){best=hits;chosen=c;}
        return hits===0;
      });
      if(kind==='anno'||kind==='camera'){placed.push(box(0,0));return;}
      placed.push(box(chosen[0],chosen[1]));m.setOffset(chosen);
      var line=e.querySelector('.pin-anchor-line');if(line)line.remove();
    });
  }

  function watch(map, getMarkers, opts) {
    var frame = null;
    function schedule() {
      if (frame != null) return;
      frame = requestAnimationFrame(function () {
        frame = null;
        setLabelScale(map.getContainer(), map.getZoom());
        if(opts&&opts.spread)spread(map,getMarkers());
        declutter(getMarkers().map(function (m) {
          var o = m._opts || {};
          return { pin: m.getElement(), rank: o.kind === 'anno' ? 5 : o.kind === 'incident' ? 4 : o.kind === 'unit' ? 3 : 1 };
        }), 3);
      });
    }
    map.on('moveend', schedule); map.on('zoomend', schedule); map.on('resize', schedule);
    function updateBearing() {
      map.getContainer().style.setProperty('--camera-map-bearing', map.getBearing() + 'deg');
    }
    map.on('zoom', () => setLabelScale(map.getContainer(), map.getZoom()));
    map.on('rotate', updateBearing);
    updateBearing();
    setLabelScale(map.getContainer(), map.getZoom());
    return schedule;
  }

  function orderedCalls(incidentId) {
    return Store.where('calls',function(c){return c.incident_id===incidentId;}).slice().sort(function(a,b){return a.time_ms-b.time_ms||String(a.id).localeCompare(String(b.id));});
  }
  var callPopup=null;
  function callSummary(call){
    if(call.summary)return String(call.summary);
    var text=String(call.text||'').trim().replace(/^['"“]|['"”]$/g,'');
    var first=text.split(/[.!?](?:\s|$)/)[0],words=first.split(/\s+/);
    return words.length>9?words.slice(0,9).join(' ')+'…':first;
  }
  function callDetails(call, order) {
    var heading = order ? 'Call '+order : call.id;
    var time = U.hhmmss(call.time_ms);
    var caller = Store.get('caller_profiles', call.caller_profile_id) || {};
    var metadata = [caller.label, caller.language, order?'Unverified report':''].filter(Boolean).map(esc).join(' · ');
    return '<div class="call-order-detail"><header class="call-popup-heading"><b>'+esc(heading)+'</b><span>'+esc(time)+'</span></header>'+
      '<p>'+esc(call.text||call.summary)+'</p>'+(metadata?'<small>'+metadata+'</small>':'')+'</div>';
  }
  function showCall(map,c,order,markerOffset) {
    if(!map||!window.maplibregl)return;
    if(callPopup)callPopup.remove();
    callPopup=new maplibregl.Popup({maxWidth:'300px',offset:markerOffset?[markerOffset.x,markerOffset.y-20]:20,className:'call-order-popup'})
      .setLngLat([c.lng,c.lat]).setHTML(callDetails(c,order)).addTo(map);
    UI.mapPopup(callPopup,map);
    var opened=callPopup;opened.on('close',function(){if(callPopup===opened)callPopup=null;});
    return opened;
  }
  function unitCrew(unit) {
    var members=unit.crew_members;
    if(typeof members==='string'){
      try{members=JSON.parse(members);}catch(error){members=null;}
    }
    var roster=Array.isArray(members)?members.filter(function(member){
      return typeof member?.name==='string'&&member.name.trim();
    }):[];
    var demo=window.DEMO_UNIT_CREWS?.[unit.id];
    var legacyCrew=typeof unit.crew==='string'?unit.crew.trim():'';
    var hasNamedCrew=legacyCrew&&!/^sample crew$/i.test(legacyCrew);
    if(!roster.length&&demo&&(!hasNamedCrew||demo.originalCrew===unit.crew))roster=demo.members;
    if(!roster.length&&hasNamedCrew){
      roster=legacyCrew.split(/\s*\/\s*/).filter(function(name){return name.trim();})
        .map(function(name){return {name:name.trim(),role:'Crew member'};});
    }
    var lead=typeof unit.team_leader==='string'?unit.team_leader.trim():'';
    if(lead){
      var isNamedLeader=function(member){return member.name.trim().toLowerCase()===lead.toLowerCase();};
      roster=[{...roster.find(isNamedLeader),name:lead,role:'Team leader'},...roster.filter(function(member){return !isNamedLeader(member);})];
    }
    function isLeader(member){return /^(team leader|team lead|crew lead|tl)$/i.test(String(member.role||'').trim());}
    return roster.slice().sort(function(a,b){return Number(isLeader(b))-Number(isLeader(a));});
  }

  var crewVehicleKinds=new Set(['frc','patrol','amb','ambulance','pl','rt','lfav','hmv']);
  function vehicleHasFemaleCrew(unit,roster) {
    return crewVehicleKinds.has(String(unit.kind).toLowerCase())&&(roster||unitCrew(unit)).some(function(member){
      return /^(f|female)$/i.test(String(member.gender||'').trim());
    });
  }

  function femaleCrewBadge() {
    return '<span class="unit-female-crew" role="img" aria-label="Female crew member onboard" title="Female crew member onboard">F</span>';
  }

  function unitDetails(unit,rushStage) {
    var incident=unit.incident_id&&Store.get('incidents',unit.incident_id);
    var meta=[rushStage?.label||unit.status,unit.division,unit.incident_id&&(incident?Store.incidentLabel(incident):unit.incident_id)]
      .filter(Boolean).map(esc).join(' · ');
    var crew=unitCrew(unit);
    return '<section class="unit-map-details" aria-label="Resource details"><header><strong>'+esc(unit.callsign||unit.id)+'</strong>'+
      (vehicleHasFemaleCrew(unit,crew)?femaleCrewBadge():'')+'</header>'+
      (crew.length?'<ul class="unit-map-crew">'+crew.map(function(member){
        return '<li><strong>'+esc(member.name)+'</strong><span>'+esc(member.role||'Crew member')+'</span></li>';
      }).join('')+'</ul>':'<p class="unit-map-empty">Crew not recorded</p>')+
      (meta?'<footer class="unit-map-meta">'+meta+'</footer>':'')+'</section>';
  }

  var unitPopup=null;
  function showUnit(map,unit,markerOffset,rushStage) {
    if(!map||!window.maplibregl)return;
    unitPopup?.remove();
    var popup=new maplibregl.Popup({maxWidth:'300px',offset:markerOffset?[markerOffset.x,markerOffset.y-16]:16,
      className:'unit-map-popup'}).setLngLat([unit.lng,unit.lat]).setHTML(unitDetails(unit,rushStage)).addTo(map);
    unitPopup=popup;
    popup.on('close',function(){if(unitPopup===popup)unitPopup=null;});
    return UI.mapPopup(popup,map);
  }

  window.Pins = { vehicleHasFemaleCrew:vehicleHasFemaleCrew, unitDetails:unitDetails, showUnit:showUnit, feedStatus:feedStatus, callSummary:callSummary, callDetails:callDetails, orderedCalls:orderedCalls, showCall:showCall, dimensions:dimensions, sizeFor:sizeFor, make: make, el: el, html: htmlFor, clear: clear, ICON: ICON,
    spread:spread, leafletIcon: leafletIcon, declutter: declutter, watch: watch, setLabelScale:setLabelScale };
})();
