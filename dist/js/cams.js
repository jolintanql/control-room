/* cams.js — Body cameras and road (traffic) cameras.
   The footage is REAL generated video (assets/cams/*.mp4), muted and looped. Everything on top
   of it — the REC dot, the live clock, the camera details, the possible-VOI box for the road cams —
   is drawn by the page from live data. Nothing is a real police feed.
   Fallback: if a clip is missing or fails to load, the poster still is shown with a slow drift.
   - A case with no body camera shows an EMPTY list. It is never filled with other cameras.
   - The camera list is rebuilt from the case id each time a case opens.
   - Body cam viewer: wall of feeds, one big feed with details, draggable timeline, speed 0.5x–4x. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  function bodycamsFor(incId) { return incId ? Store.where('bodycams', function (b) { return b.incident_id === incId; }) : []; }
  function roadcamsFor(incId) { return incId ? Store.where('traffic_cameras', function (c) { return (c.incident_ids || []).indexOf(incId) !== -1; }) : []; }

  // ---------- live clock / REC overlays ----------
  function stamp() { return U.hhmmss(Date.now()); }
  var ovTimer = setInterval(function () {
    U.$$('[data-ov-clock]').forEach(function (el) {
      var kind = el.getAttribute('data-ov-kind'), id = el.getAttribute('data-ov-id');
      var rec = kind === 'body' ? Store.get('bodycams', id) : Store.get('traffic_cameras', id);
      el.textContent = (rec&&rec.simulation?U.hhmmss(rec.time_ms||rec.started_at_ms):stamp()) + ' SGT';
      var dot = el.parentNode.querySelector('.ov-rec');
      if (dot && rec) dot.hidden = rec.status !== 'Live';
      var liveTxt = el.parentNode.querySelector('.ov-live');
      if (liveTxt && rec) liveTxt.hidden = rec.status !== 'Live';
    });
  }, 1000);

  // ---------- one feed: real video, with the still as the fallback ----------
  function feedHtml(kind, rec, opts) {
    opts = opts || {};
    var hasClip = !!rec.clip;
    var off = rec.status === 'Offline';
    var label = kind === 'body' ? rec.officer : rec.name;
    var cls = 'feed' + (opts.small ? ' small' : '') + (off ? ' offline' : '');
    var h = '<div class="' + cls + '" data-feedbox="' + esc(rec.id) + '">';
    if(rec.still) h += '<img class="feed-still' + (hasClip && !off ? ' hide' : ' drift') + '" src="' + esc(rec.still || '') + '" alt="" loading="lazy" decoding="async">';
    if (hasClip && !off) {
      h += '<video class="feed-video" data-vid="' + esc(rec.id) + '" data-kind="' + kind + '" muted loop playsinline preload="' + (opts.small ? 'metadata' : 'auto') + '"' +
        (opts.small ? '' : ' autoplay') + ' poster="' + esc(rec.still || '') + '">' +
        '<source src="' + esc(rec.clip) + '" type="video/mp4"></video>';
    }
    // overlays drawn by the page
    h += '<div class="ov">';
    h += '<div class="ov-top"><span class="ov-rec" hidden></span><span class="ov-id">' + esc(rec.id) + '</span>' +
      '<span class="ov-tag">' + (kind === 'body' ? 'BODY CAM' : 'ROAD CAM') + '</span>' +
      '<span class="sp"></span><span class="ov-live" hidden>LIVE</span></div>';
    h += '<div class="ov-bot"><span class="ov-clock" data-ov-clock data-ov-kind="' + kind + '" data-ov-id="' + esc(rec.id) + '">--:--:-- SGT</span>' +
      '<span class="sp"></span><span class="ov-sub">' + esc(String(label).toUpperCase()) + '</span></div>';
    if (kind === 'road') {
      h += '<div class="ov-row"><span>' + esc(rec.road) + ' &middot; ' + esc(rec.dir) + '</span>' +
        (rec.watch ? '<span class="ov-watch">VOI WATCH ON</span>' : '<span class="ov-dim">VOI WATCH OFF</span>') + '</div>';
      h += '<div class="ov-voi" hidden></div>';
    }

    h += '</div>';
    if(!hasClip&&!rec.still&&!off)h+='<div class="feed-nosig">'+ic('camera',20)+'<b>FOOTAGE NOT ATTACHED</b><span>'+esc(rec.description||'Camera sighting record only')+'</span></div>';
    if (off) h += '<div class="feed-nosig">' + ic('ban', 20) + '<b>CAMERA OFFLINE</b><span>Last frame retained</span></div>';
    h += '</div>';
    return h;
  }

  // Play every feed that is on screen, and fall back to the still if a clip will not load.
  function startFeeds(root) {
    U.$$('video[data-vid]', root).forEach(function (v) {
      if (v._wired) return;
      v._wired = true;
      var box = v.closest('.feed');
      var still = box ? box.querySelector('.feed-still') : null;
      function fallback() {
        if (still) { still.classList.remove('hide'); still.classList.add('drift'); }
        v.style.display = 'none';
      }
      v.addEventListener('error', fallback);
      var src = v.querySelector('source');
      if (src) src.addEventListener('error', fallback);
      var p = v.play();
      if (p && p.catch) p.catch(function () { /* autoplay blocked — the poster still shows */ });
    });
  }

  // The road cam's possible-VOI box, driven by the traffic watcher.
  function showVoi(cam) {
    var box = document.querySelector('[data-feedbox="' + cam.id + '"] .ov-voi');
    if (!box) return;
    var st = trafficState(cam);
    var hit = st.hits[0];
    var inc = (cam.incident_ids || []).map(function (i) { return Store.get('incidents', i); })
      .filter(function (i) { return i && i.voi; })[0];
    if (!inc) { box.hidden = true; return; }
    var recent = hit && (Date.now() - hit.time) < 12000;
    box.hidden = !recent;
    if (!recent) return;
    box.innerHTML = '<span class="voi-t">POSSIBLE VOI</span><b>' + esc(inc.voi.plate) + '</b>' +
      '<span class="voi-c ' + (hit.conf === 'LOW' ? 'low' : '') + '">READ ' + esc(hit.conf) + '</span>' +
      '<span class="voi-n">check by a person · logged ' + U.hhmmss(hit.time) + '</span>';
  }

  // ---------- tiles for the CASE FILE ----------
  function bodyTiles(incId) {
    var list = bodycamsFor(incId);
    if (!list.length) return '<div class="empty">' + ic('video', 18) + '<br>No body cameras on this case.<br><span class="muted">Other cases\' cameras are not shown here.</span></div>';
    return '<button class="btn sm" style="margin-bottom:8px" data-bwc-wall="' + esc(incId) + '">' + ic('video', 13) + ' Open camera wall (' + list.length + ')</button>' +
      list.map(function (b) {
        var u = Store.get('units', b.unit_id) || {};
        var still = b.still ? '<span class="tile-thumb"><img src="' + esc(b.still) + '" alt="" loading="lazy"></span>' : '';
        return '<div class="tile" data-camera-preview data-bwc="' + esc(b.id) + '" data-inc="' + esc(incId) + '"><div class="tic k-cam">' + ic('video', 15) + '</div>' +
          '<div class="tmain"><div class="tt">' + esc(b.id) + ' · ' + esc(b.officer) + '</div><div class="ts">' + esc(u.callsign || '') + ' · started ' + U.hhmm(b.started_at_ms) + '</div></div>' +
          '<div class="tr">' + UI.statusBadge(b.status) + '</div>' + still + '</div>';
      }).join('');
  }
  function roadTiles(incId) {
    var list = roadcamsFor(incId);
    if (!list.length) return '<div class="empty">' + ic('cctv', 18) + '<br>No road cameras linked to this case.</div>';
    var inc = Store.get('incidents', incId);
    return (inc && inc.voi ? '<div class="note-box" style="margin-bottom:8px">' + ic('car', 14) + ' Watching for <b>' + esc(inc.voi.plate) + '</b> — ' + esc(inc.voi.desc) + '</div>' : '') +
      list.map(function (c) {
        var st = traffic[c.id], n = st ? st.hits.length : 0;
        return '<div class="tile" data-camera-preview data-rcam="' + esc(c.id) + '" data-inc="' + esc(incId) + '"><div class="tic k-cam">' + ic('cctv', 15) + '</div>' +
          '<div class="tmain"><div class="tt">' + esc(c.id) + ' · ' + esc(c.name) + '</div><div class="ts">' + esc(c.road) + ' · ' + esc(c.dir) + (c.watch ? ' · VOI watch' : '') + (n ? ' · ' + n + ' possible hit(s)' : '') + '</div></div>' +
          '<div class="tr">' + UI.statusBadge(c.status) + (c.watch ? '<span class="badge warn">WATCH</span>' : '') + '</div></div>';
      }).join('');
  }

  // ---------- body cam viewer ----------
  function bodyViewerHtml(vid, incId) {
    var list = bodycamsFor(incId);
    if (!list.length) return '<div class="empty">No body cameras on this case.</div>';
    var first = list[0];
    return '<div class="viewer" data-viewer="' + vid + '">' +
      '<div class="viewer-main" data-bigbox>' + feedHtml('body', first) + '</div>' +
      '<div class="viewer-side"><div class="sub-h">Camera wall</div><div class="wall" style="grid-template-columns:1fr 1fr">' +
      list.map(function (b) { return '<div class="wall-cell" data-pick="' + esc(b.id) + '">' + feedHtml('body', b, { small: true }) + '</div>'; }).join('') +
      '</div><div data-details></div></div>' +
      '<div class="viewer-ctrl">' +
      '<button class="iconbtn" data-play title="Play / pause (space)">' + ic('pause', 16) + '</button>' +
      '<span class="mono" data-tcur>00:00</span><input type="range" class="scrub" min="0" max="100" step="0.1" value="0" data-scrub aria-label="Timeline">' +
      '<span class="mono" data-tdur>00:00</span>' +
      '<span class="muted">Speed</span><div class="filter-row" style="margin:0">' +
      [0.5, 1, 2, 4].map(function (s) { return '<button class="btn sm' + (s === 1 ? ' on' : '') + '" data-speed="' + s + '">' + s + 'x</button>'; }).join('') +
      '</div><button class="btn sm" data-golive>Go live</button>' +
      '</div></div>';
  }
  function fmt(s) { s = Math.max(0, s | 0); return U.pad(Math.floor(s / 60)) + ':' + U.pad(s % 60); }

  function wireViewer(root, vid, incId, camId) {
    var list = bodycamsFor(incId);
    if (!list.length) return function () {};
    startFeeds(root);
    var vs = playing[vid] = { camId: camId || list[0].id, pos: 0, speed: 1, play: true, last: performance.now() };
    var bigBox = root.querySelector('[data-bigbox]');
    if (camId && camId !== list[0].id) pick(camId);

    function videoFor(id) { var v = bigBox.querySelector('video[data-vid="' + id + '"]'); return v; }

    function pick(id) {
      vs.camId = id;
      var cam = Store.get('bodycams', id);
      vs.pos = cam.status === 'Live' ? cam.duration_s - 2 : 0;
      // rebuild the big feed so its overlays and footage match the chosen camera
      bigBox.innerHTML = feedHtml('body', cam);
      startFeeds(bigBox);
      U.$$('[data-pick]', root).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-pick') === id); });
      var u = Store.get('units', cam.unit_id) || {};
      root.querySelector('[data-details]').innerHTML = '<div class="sub-h">Details</div><dl class="kv">' +
        '<dt>Camera</dt><dd>' + esc(cam.id) + ' ' + UI.statusBadge(cam.status) + '</dd><dt>Officer</dt><dd>' + esc(cam.officer) + '</dd>' +
        '<dt>Unit</dt><dd>' + esc(u.callsign || '—') + '</dd><dt>Case</dt><dd>' + esc(cam.incident_id) + '</dd>' +
        '<dt>Started</dt><dd>' + U.hhmm(cam.started_at_ms) + '</dd><dt>Length</dt><dd>' + fmt(cam.duration_s) + '</dd></dl>' +
        (cam.clip ? '' : '<div class="note-box" style="margin-top:8px">No footage for this camera — the last still is shown.</div>');
      root.querySelector('[data-tdur]').textContent = fmt(cam.duration_s);
      var v = videoFor(id);
      if (v) { v.playbackRate = vs.speed; if (!vs.play) v.pause(); }
    }

    root.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-pick]'))) pick(t.getAttribute('data-pick'));
      if ((t = e.target.closest('[data-speed]'))) {
        vs.speed = +t.getAttribute('data-speed');
        U.$$('[data-speed]', root).forEach(function (b) { b.classList.toggle('on', b === t); });
        var v = videoFor(vs.camId); if (v) v.playbackRate = vs.speed;
      }
      if (e.target.closest('[data-play]')) {
        vs.play = !vs.play;
        root.querySelector('[data-play]').innerHTML = ic(vs.play ? 'pause' : 'play', 16);
        var v2 = videoFor(vs.camId);
        if (v2) { if (vs.play) v2.play(); else v2.pause(); }
      }
      if (e.target.closest('[data-golive]')) { var c = Store.get('bodycams', vs.camId); vs.pos = c.duration_s - 1; vs.play = true; pick(vs.camId); }
    });

    var scrub = root.querySelector('[data-scrub]'), dragging = false;
    scrub.addEventListener('input', function () { dragging = true; var c = Store.get('bodycams', vs.camId); vs.pos = scrub.value / 100 * c.duration_s; });
    scrub.addEventListener('change', function () { dragging = false; });
    pick(vs.camId);

    var iv = setInterval(function () {
      if (!root.isConnected) { clearInterval(iv); delete playing[vid]; return; }
      var now = performance.now(), dt = (now - vs.last) / 1000; vs.last = now;
      var c = Store.get('bodycams', vs.camId);
      var max = c.status === 'Live' ? (Date.now() - c.started_at_ms) / 1000 : c.duration_s;
      if (vs.play && !dragging) vs.pos = Math.min(max, vs.pos + dt * vs.speed);
      if (!dragging) scrub.value = (vs.pos / Math.max(1, c.duration_s) * 100).toFixed(1);
      root.querySelector('[data-tcur]').textContent = fmt(vs.pos) + (c.status === 'Live' && max - vs.pos < 3 ? ' LIVE' : '');
    }, 100);
    return function () { clearInterval(iv); delete playing[vid]; };
  }

  // Opens inside the case (SITUATION screen) if the case is serious; otherwise in a dialog.
  function openBodyFull(incId, camId) {
    var inc = Store.get('incidents', incId);
    var vid = U.uid('v');
    var d = UI.dialog({ title: 'Body cameras · ' + (inc ? inc.id + ' ' + inc.title : 'no case'), icon: 'video', size: 'wide', movable: true, body: bodyViewerHtml(vid, incId) });
    wireViewer(d.body, vid, incId, camId);
  }

  function openRoadFull(incId, camId) {
    var cam = Store.get('traffic_cameras', camId); if (!cam) return;
    var inc = incId && Store.get('incidents', incId);
    var d = UI.dialog({
      movable: true,
      title: 'Road camera · ' + cam.id, icon: 'cctv', size: 'wide',
      body: '<div style="aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden">' + feedHtml('road', cam) + '</div>' +
        '<div class="pop-row">' + UI.statusBadge(cam.status) + '<span class="badge outline">' + esc(cam.road) + ' · ' + esc(cam.dir) + '</span>' +
        (inc && inc.voi ? '<span class="badge warn">Watching for ' + esc(inc.voi.plate) + '</span>' : '') +
        (voiFor(cam) ? '<button class="btn sm" data-watch>' + (cam.watch ? 'Stop VOI watch' : 'Start VOI watch') + '</button>' : '') + '</div>' +
        '<div class="sub-h">Recorded possible sightings</div><div data-hits></div>' +
        '<div class="sim-note" style="margin-top:8px">Plate reads require manual verification.</div>'
    });
    startFeeds(d.body);U.$$('video',d.body).forEach(function(v){v.controls=true;});d.body.insertAdjacentHTML('beforeend',cameraDetails(cam));
    function hits() {
      var st = trafficState(cam);
      showVoi(cam);
      d.body.querySelector('[data-hits]').innerHTML = st.hits.length ? st.hits.map(function (h) {
        return '<div class="hit-row">' + ic('car', 14) + '<span><b>' + esc(h.plate) + '</b> at ' + U.hhmmss(h.time) + '</span><span class="badge ' + (h.conf === 'LOW' ? 'conf-low' : 'conf-med') + '">' + h.conf + '</span></div>';
      }).join('') : '<div class="empty">Nothing spotted yet' + (cam.watch ? ' — watching.' : '. VOI watch is off.') + '</div>';
    }
    hits();
    var iv = setInterval(function () { if (!d.el.isConnected) return clearInterval(iv); hits(); }, 1000);
    var wb = d.body.querySelector('[data-watch]');
    if (wb) wb.onclick = function () { Store.update('traffic_cameras', cam.id, { watch: !cam.watch }); wb.textContent = cam.watch ? 'Stop VOI watch' : 'Start VOI watch'; hits(); };
  }

  var mapBodyPopup=null;
  function openBodyOnMap(map,engine,camId){
    var cam=Store.get('bodycams',camId);if(!map||!cam)return;
    if(mapBodyPopup){if(mapBodyPopup.remove)mapBodyPopup.remove();else mapBodyPopup.closePopup();}
    var content=U.el('div','map-bodycam-video');content.innerHTML='<div class="map-bodycam-heading"><b>'+esc(cam.id)+'</b><span>'+esc(cam.officer)+'</span></div>'+feedHtml('body',cam)+'<div class="map-bodycam-footer">'+UI.statusBadge(cam.status)+'<span>'+esc(cam.incident_id)+'</span></div>';
    var popup;
    if(engine==='gl'){popup=new maplibregl.Popup({maxWidth:'340px',offset:14,className:'bodycam-map-popup'}).setLngLat([cam.lng,cam.lat]).setDOMContent(content).addTo(map);}
    else{L.DomEvent.disableClickPropagation(content);L.DomEvent.disableScrollPropagation(content);popup=L.popup({maxWidth:340,minWidth:280,className:'bodycam-map-popup',autoPan:true}).setLatLng([cam.lat,cam.lng]).setContent(content).openOn(map);}
    if(engine==='gl')UI.mapPopup(popup,map);
    mapBodyPopup=popup;startFeeds(content);U.$$('video',content).forEach(function(v){v.controls=true;});
    popup.on(engine==='gl'?'close':'remove',function(){U.$$('video',content).forEach(function(v){v.pause();});if(mapBodyPopup===popup)mapBodyPopup=null;});
    return popup;
  }

  function cameraDetails(rec){return '<details class="camera-context-details"><summary>Camera details</summary><dl class="kv"><dt>Camera</dt><dd>'+esc(rec.id)+'</dd><dt>Status</dt><dd>'+esc(rec.status||'Not reported')+'</dd><dt>Location</dt><dd>'+esc(rec.name||rec.road||rec.officer||'')+(Number.isFinite(rec.lat)&&Number.isFinite(rec.lng)?' · '+rec.lat.toFixed(5)+', '+rec.lng.toFixed(5):'')+'</dd></dl></details>';}
  var preview=null;
  function openPreview(kind,incId,camId,map,markerOffset){
    var rec=Store.get(kind==='body'?'bodycams':'traffic_cameras',camId);if(!rec)return;
    if(preview)preview.close();
    if(!map&&window.Situation&&window.App&&App.screen()==='sit'&&Situation.view()==='detail'&&Situation.current()===incId)map=Situation.mini();
    var anchored=!!(map&&typeof map.project==='function'&&Number.isFinite(rec.lat)&&Number.isFinite(rec.lng));
    var image=kind==='road'?Store.where('poi_images',function(img){return img.camera_id===rec.id;}).sort(function(a,b){return b.taken_at_ms-a.taken_at_ms;})[0]:null;
    var details=image?'<div class="camera-sighting-details"><b>'+esc(U.hhmm(image.taken_at_ms))+' SGT · '+esc(image.clarity)+' clarity</b><p>'+esc(image.description||image.caption)+'</p></div>':'';
    var origin=document.activeElement,box=U.el('section','camera-preview');box.setAttribute('role','region');box.setAttribute('aria-label','Camera footage preview');
    box.innerHTML='<header class="camera-preview-head"><b>'+esc(rec.id)+' · '+esc(kind==='body'?rec.officer:String(rec.name||'').indexOf(rec.id+' · ')===0?rec.name.slice(rec.id.length+3):rec.name)+'</b><button class="iconbtn" data-preview-close aria-label="Close footage preview">'+ic('x',15)+'</button></header><div class="camera-preview-footage" title="Double-click footage to expand">'+feedHtml(kind,rec)+'</div>'+details+cameraDetails(rec)+'<footer>'+(rec.stream_url||rec.live_url?'<a class="btn sm" target="_blank" rel="noopener" href="'+esc(rec.stream_url||rec.live_url)+'">Livestream</a>':'')+(rec.clip?'<button class="btn sm" data-preview-playback>Playback</button>':'')+(rec.still||image&&image.src?'<a class="btn sm" download href="'+esc(rec.still||image.src)+'">Extract</a>':'')+'<span class="spacer"></span><button class="btn sm primary" data-preview-expand>'+ic('expand',14)+' Expand footage & details</button></footer>';
    var popup=null,observer=null,closed=false;
    var api={anchored:anchored,close:function(){
      if(closed)return;closed=true;
      if(observer)observer.disconnect();
      U.$$('video',box).forEach(function(v){v.pause();});
      if(popup)popup.remove();box.remove();if(preview===api)preview=null;
    }};preview=api;
    if(anchored){
      box.classList.add('anchored');
      var coords=[rec.lng,rec.lat],point=map.project(coords),container=map.getContainer();
      if(point.x<0||point.y<0||point.x>container.clientWidth||point.y>container.clientHeight)map.panTo(coords,{duration:250});
      popup=new maplibregl.Popup({maxWidth:'420px',offset:markerOffset?[markerOffset.x,markerOffset.y-22]:22,closeButton:false,closeOnClick:false,className:'camera-pin-popup'})
        .setLngLat(coords).setDOMContent(box).addTo(map);
      UI.mapPopup(popup,map);
      popup.on('close',function(){api.close();});
      if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(function(){if(!closed)popup.setLngLat(coords);});observer.observe(box);}
    }else {document.body.appendChild(box);UI.bringToFront(box);}
    startFeeds(box);U.$$('video',box).forEach(function(v){v.controls=true;});
    var playback=box.querySelector('[data-preview-playback]');if(playback)playback.onclick=function(){var v=box.querySelector('video');if(v){v.currentTime=0;v.controls=true;v.play().catch(function(){});}};
    function expand(){api.close();if(kind==='body')openBodyFull(incId,camId);else openRoadFull(incId,camId);}
    box.querySelector('[data-preview-close]').onclick=function(){api.close();if(origin&&origin.isConnected)origin.focus();};box.querySelector('[data-preview-expand]').onclick=expand;box.querySelector('.camera-preview-footage').ondblclick=expand;
    box.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();api.close();}});
    var head=box.querySelector('header');if(!anchored)head.addEventListener('pointerdown',function(e){if(e.target.closest('button'))return;e.preventDefault();var r=box.getBoundingClientRect(),x=e.clientX,y=e.clientY;head.setPointerCapture(e.pointerId);function move(ev){box.style.bottom='auto';box.style.right='auto';box.style.left=Math.max(0,Math.min(innerWidth-box.offsetWidth,r.left+ev.clientX-x))+'px';box.style.top=Math.max(0,Math.min(innerHeight-box.offsetHeight,r.top+ev.clientY-y))+'px';}function end(){head.removeEventListener('pointermove',move);head.removeEventListener('pointerup',end);head.removeEventListener('pointercancel',end);}head.addEventListener('pointermove',move);head.addEventListener('pointerup',end);head.addEventListener('pointercancel',end);});
    box.querySelector('[data-preview-expand]').focus();
    return api;
  }
  function previewBody(incId,camId,map,markerOffset){var list=bodycamsFor(incId);if(!camId&&!list.length){openBodyFull(incId);return;}return openPreview('body',incId,camId||(list[0]&&list[0].id),map,markerOffset);}
  function openBody(incId,camId){var inc=Store.get('incidents',incId);if(inc&&Rules.isSerious(inc)&&window.Situation){Situation.openBodyInCase(incId,camId);return;}openBodyFull(incId,camId);}
  function previewRoad(incId,camId,map,markerOffset){return openPreview('road',incId,camId,map,markerOffset);}
  function openRoad(incId,camId){openRoadFull(incId,camId);}

  U.on('layout',function(){if(preview&&preview.anchored&&window.App&&App.screen()!=='sit')preview.close();});

  // keep any open road-cam dialog's VOI box current
  setInterval(function () {
    var boxes = U.$$('[data-feedbox]');
    for (var i = 0; i < boxes.length; i++) {
      var id = boxes[i].getAttribute('data-feedbox');
      var cam = Store.get('traffic_cameras', id);
      if (cam) showVoi(cam);
    }
  }, 2000);

  document.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-bwc]'))) (t.hasAttribute('data-camera-preview')?previewBody:openBody)(t.getAttribute('data-inc'), t.getAttribute('data-bwc'));
    else if ((t = e.target.closest('[data-bwc-wall]'))) openBodyFull(t.getAttribute('data-bwc-wall'));
    else if ((t = e.target.closest('[data-rcam]'))) (t.hasAttribute('data-camera-preview')?previewRoad:openRoad)(t.getAttribute('data-inc'), t.getAttribute('data-rcam'));
  });

  // ---------- traffic watcher (records possible sightings; the video supplies the picture) ----------
  var traffic = {};       // camId -> { hits: [], nextVoi }
  var playing = {};       // viewer state by viewer id
  function voiFor(cam) {
    for (var i = 0; i < (cam.incident_ids || []).length; i++) {
      var inc = Store.get('incidents', cam.incident_ids[i]);
      if (inc && inc.voi) return { inc: inc, voi: inc.voi };
    }
    return null;
  }
  var PLATES = 'SBA SGX SKP SJD SLA SMB SFT SHX SNY GBC'.split(' ');
  function randPlate() { return PLATES[Math.random() * PLATES.length | 0] + ' ' + (1000 + Math.random() * 8999 | 0) + ' ' + 'ABCDEGHJKLMPRSTXYZ'.charAt(Math.random() * 18 | 0); }
  function trafficState(cam) {
    var st = traffic[cam.id];
    if (!st) st = traffic[cam.id] = { hits: [], nextVoi: Date.now() + 5000 + Math.random() * 10000 };
    return st;
  }
  function recordHit(cam, plate, conf) {
    trafficState(cam).hits.unshift({ time: Date.now(), plate: plate, conf: conf });
    if (traffic[cam.id].hits.length > 12) traffic[cam.id].hits.pop();
    Store.update('traffic_cameras', cam.id, { last_hit: new Date().toISOString(), hits: (cam.hits || 0) + 1 }, true);
    var v = voiFor(cam);
    Store.insert('intel_log', { incident_id: v ? v.inc.id : null, time: new Date().toISOString(), kind: 'Camera',
      text: 'Possible VOI ' + plate + ' seen on ' + cam.id + ' (' + cam.name + '), heading ' + cam.dir + '. Plate read confidence ' + conf + ' — needs a person to check.' });
    voiCount++;
    UI.toast('Possible VOI on ' + cam.id + ' — recorded' + (voiCount > 1 ? ' (' + voiCount + ' this session, see intel log)' : ''), 'voi');
  }
  var voiCount = 0;
  setInterval(function () {
    Store.all('traffic_cameras').forEach(function (cam) {
      if (!cam.watch || cam.status === 'Offline') return;
      var st = trafficState(cam);
      if (Date.now() < st.nextVoi) return;
      var v = voiFor(cam);
      var conf = cam.status === 'Degraded' ? 'LOW' : 'MEDIUM';
      recordHit(cam, v && v.voi && Math.random() < 0.7 ? v.voi.plate : randPlate(), conf);
      st.nextVoi = Date.now() + 25000 + Math.random() * 30000;
    });
  }, 1500);

  window.Cams = {
    bodycamsFor: bodycamsFor, roadcamsFor: roadcamsFor, bodyTiles: bodyTiles, roadTiles: roadTiles,
    bodyViewerHtml: bodyViewerHtml, wireViewer: wireViewer, openBody: openBody, openRoad: openRoad, previewBody:previewBody, previewRoad:previewRoad, closePreview:function(){if(preview)preview.close();}, openBodyOnMap:openBodyOnMap,
    traffic: traffic, feedHtml: feedHtml, startFeeds: startFeeds
  };
})();
