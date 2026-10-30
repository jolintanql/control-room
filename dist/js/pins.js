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
     camera    rounded square, cctv/video icon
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
  var SIZE = { incident: 42, unit: 38, call: 18, camera: 18, bodycam: 18,
               sighting: 14, projected: 22, guess: 18, anno: 26, placard: 26 };

  function sizeFor(o) { if(o.kind==='call'&&o.order)return 30; if(o.kind==='anno'&&typeof o.size==='number'&&isFinite(o.size))return Math.max(window.Draw&&Draw.symbol(o.tool)?40:24,Math.min(144,o.size)); if(o.kind==='anno'&&window.Draw&&Draw.symbol(o.tool))return 52; return o.kind === 'anno' && (o.tool === 'text' || o.tool === 'note') ? 8 : (SIZE[o.kind] || 26); }

  function dimensions(o){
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
      pc('#FF4D5E');
      body = ic(ICON.unit[o.key] || 'car', 18)+'<b class="unit-type-code">'+esc(unitCode(o))+'</b>';
      name = null;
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
      name = null;   // the trail dots are not named; the report names them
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
      cls.push('pin-square', 'pin-sm');
      pc('#22D3EE');
      body = ic(ICON[kind], 14);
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
      if(symbol){cls.push('pin-annotation-symbol','pin-symbol-'+symbol.symbol);if(o.tool==='ambulance')cls.push('pin-ambulance');pc(symbol.color);body=Draw.symbolHtml(symbol);name=null;}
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

    if (o.protected) cls.push('pin-protected');
    if (o.sub) cls.push('pin-has-sub');

    var labelHtml = '';
    if (kind!=='unit' && (name || o.sub)) {
      labelHtml =
        '<span class="pin-tag">' +
          (name ? '<span class="pin-name">' + esc(name) + '</span>' : '') +
          (o.sub ? '<span class="pin-sub">' + esc(o.sub) + '</span>' : '') +
        '</span>';
    }
    var side = kind==='camera'||kind==='bodycam'?'bottom':o.side || 'right';
    return '<span class="' + cls.join(' ') + (labelHtml ? ' pin-side-' + side : '') + '"'+(kind==='anno'&&o.id?' data-annotation-id="'+esc(o.id)+'"':'')+' style="' + decls.join(';') + '">' +
      (name ? '<span class="pin-lead"></span>' : '') +
      '<span class="pin-dot">' + body + '</span>' +
      labelHtml +
      (kind==='call'&&o.description?'<span class="pin-call-description">'+esc(o.description)+'</span>':'')+
      (o.cameraId?'<span class="pin-camera-shortcut">'+ic('camera',11)+esc(o.cameraId)+(o.cameraCount>1?' +'+(o.cameraCount-1):'')+'</span>':'')+
      (o.callOrder?'<button type="button" class="pin-map-call" title="View call '+esc(o.callOrder)+'" aria-label="View call '+esc(o.callOrder)+'">'+ic('phone',11)+'<b>'+esc(o.callOrder)+'</b></button>':'')+
    '</span>';
  }

  // Returns an element ready to hand to a map engine. `make` adds it for you.
  function el(o) {
    var wrap = document.createElement('div');
    wrap.className = 'pin-wrap';
    wrap.innerHTML = htmlFor(o);
    var inner = wrap.firstChild;
    if (o && o.title !== false) wrap.title = o.title || [o.label, o.sub].filter(Boolean).join(' · ');
    if (o && (o.click||o.callClick)) {
      wrap.style.cursor = 'pointer';
      var clickTimer;
      wrap.addEventListener('click',function(e){e.stopPropagation();if(e.target.closest('.pin-map-call')&&o.callClick){o.callClick(e);return;}if(!o.click)return;if(o.dblclick){clearTimeout(clickTimer);clickTimer=setTimeout(function(){o.click(e);},500);}else o.click(e);});
      if(o.dblclick)wrap.addEventListener('dblclick',function(e){e.preventDefault();e.stopPropagation();clearTimeout(clickTimer);o.dblclick(e);});
    }
    if(o.dblclick)wrap.title=(wrap.title?wrap.title+' · ':'')+'Double-click to move or resize';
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
      function box(dx,dy){return {l:p.x+dx-w/2-7,r:p.x+dx+w/2+7,t:p.y+dy-(photo?h:kind==='incident'?95:h/2)-7,b:p.y+dy+(photo?0:h/2)+7};}
      var candidates=[[0,0]];
      if(kind!=='incident')for(var radius=44;radius<=308;radius+=44)for(var a=0;a<12;a++){var angle=a*Math.PI/6;candidates.push([Math.round(Math.cos(angle)*radius),Math.round(Math.sin(angle)*radius)]);}
      var chosen=candidates[0],best=Infinity;
      candidates.some(function(c){
        var b=box(c[0],c[1]),hits=placed.filter(function(x){return overlap(b,x);}).length;
        if(b.l<5||b.r>width-5||b.t<5||b.b>height-5)hits+=20;
        if(hits<best){best=hits;chosen=c;}
        return hits===0;
      });
      if(kind==='anno'){placed.push(box(0,0));return;}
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
        if(opts&&opts.spread)spread(map,getMarkers());
        declutter(getMarkers().map(function (m) {
          var o = m._opts || {};
          return { pin: m.getElement(), rank: o.kind === 'anno' ? 5 : o.kind === 'incident' ? 4 : o.kind === 'unit' ? 3 : 1 };
        }), 3);
      });
    }
    map.on('moveend', schedule); map.on('zoomend', schedule); map.on('resize', schedule);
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
  function showCall(map,c,order,markerOffset) {
    if(!map||!window.maplibregl)return;
    if(callPopup)callPopup.remove();
    var cp=Store.get('caller_profiles',c.caller_profile_id)||{};
    callPopup=new maplibregl.Popup({maxWidth:'300px',offset:markerOffset?[markerOffset.x,markerOffset.y-20]:20,className:'call-order-popup'})
      .setLngLat([c.lng,c.lat]).setHTML('<div class="call-order-detail"><b>Call '+order+(order===1?' · First received':'')+'</b><small>'+esc(c.incident_id)+' · '+esc(c.id)+'</small><strong>Received '+U.hhmmss(c.time_ms)+'</strong><small>'+esc(cp.label||'Caller')+'</small><p>'+esc(c.text)+'</p></div>').addTo(map);
    UI.mapPopup(callPopup,map);
  }
  window.Pins = { callSummary:callSummary, orderedCalls:orderedCalls, showCall:showCall, dimensions:dimensions, sizeFor:sizeFor, make: make, el: el, html: htmlFor, clear: clear, ICON: ICON,
    spread:spread, leafletIcon: leafletIcon, declutter: declutter, watch: watch };
})();
