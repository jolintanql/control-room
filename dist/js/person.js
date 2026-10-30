/* person.js — Person profile (WHO / WHAT TO LOOK FOR / WHERE HE MAY BE / WHICH PICTURE),
   floating person window (z 9000), and the "Who is this person?" identity screen.
   Rules:
   - The clearest photo wins, not the newest. Old photos are kept.
   - Generated stills say "GENERATED STILL · NOT A REAL PERSON".
   - Match score can never be 100%; capped by probe clarity (High .88, Medium .80, Low .62).
   - The site never decides. Only a human pressing CONFIRM with a written reason saves an identification.
   - Every candidate row shows custody status. Never hidden. */
(function () {
  'use strict';
  var esc = U.esc, ic = U.ic;

  // ---------- generated stills (canvas, abstract silhouette — not a person) ----------
  var TONES = [['#5b4a3f', '#c49a7c'], ['#3d4650', '#a08a78'], ['#4a3a2f', '#b98d6a'], ['#2f2a28', '#8e7563'], ['#545a4f', '#d2b49a'], ['#4d4036', '#c9a78d'], ['#3c3a38', '#9c8676'], ['#46392f', '#bb9474']];
  function paintStill(canvas, img) {
    var w = canvas.width = 180, h = canvas.height = 240, c = canvas.getContext('2d');
    var t = TONES[(img.tone || 0) % TONES.length];
    var blur = { High: 0, Medium: 2.2, Low: 5 }[img.clarity] || 0;
    var g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6d6259'); g.addColorStop(1, '#2a2421');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.save();
    if (blur && 'filter' in c) c.filter = 'blur(' + blur + 'px)';
    c.fillStyle = t[0];
    c.beginPath(); c.ellipse(w / 2, h * 0.98, w * 0.46, h * 0.3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = t[1];
    c.beginPath(); c.ellipse(w / 2, h * 0.42, w * 0.2, h * 0.17, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(20,16,14,0.85)';
    c.beginPath(); c.ellipse(w / 2, h * 0.31, w * 0.21, h * 0.08, 0, Math.PI, 0); c.fill();
    c.restore();
    // grain
    var seed = (img.tone || 1) * 9301;
    for (var i = 0; i < 900; i++) {
      seed = (seed * 9301 + 49297) % 233280;
      var x = seed / 233280 * w; seed = (seed * 9301 + 49297) % 233280; var y = seed / 233280 * h;
      c.fillStyle = 'rgba(255,255,255,' + (img.clarity === 'Low' ? 0.08 : 0.04) + ')'; c.fillRect(x, y, 1, 1);
    }
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '9px monospace'; c.fillText(img.id + ' · ' + img.source.slice(0, 22), 6, 12);
  }
  function photoHtml(img, extra) {
    if (!img) return '<div class="photo"><div class="empty" style="border:0;padding-top:40%">No photo</div></div>';
    var wide = img.angle === 'wide';
    // Key pictures load straight away; supporting angles can wait until they are scrolled to.
    var load = img.key ? 'eager' : 'lazy';
    var inner = img.src
      ? '<img src="' + esc(img.src) + '" alt="' + esc(img.caption || img.id) + '" loading="' + load + '" decoding="async">'
      : '<canvas data-still="' + esc(img.id) + '"></canvas>';
    return '<div class="photo' + (wide ? ' wide' : '') + '" ' + (extra || '') + '>' + inner +
      '<span class="badge clar ' + (img.clarity === 'High' ? 'ok' : img.clarity === 'Medium' ? 'warn' : 'bad') + '" style="background:rgba(0,0,0,.78)">' + esc(img.clarity) + '</span>' +
      '</div>';
  }
  function capbar(img, angleLabel) {
    return '<div class="pcap"><b>' + esc(angleLabel || img.caption) + '</b>' +
      '<span class="badge ' + (img.clarity === 'High' ? 'ok' : img.clarity === 'Medium' ? 'warn' : 'bad') + '">' + esc(img.clarity) + '</span>' +
      '<span class="mono muted">' + esc(img.id) + ' · ' + U.hhmm(img.taken_at_ms) + (img.source ? ' · ' + esc(img.source) : '') + '</span></div>';
  }
  var ANGLE_LABEL = { full: 'Full face', profile: 'Left profile', rear: 'Rear / clothing', wide: 'Wide / context' };
  function wirePhotos(root){
    U.$$('img[data-poi-image]',root).forEach(function(el){
      if(el._poiWired)return;el._poiWired=true;
      el.addEventListener('error',function(){
        var row=(window.SEED.poi_images||[]).filter(function(i){return i.id===el.getAttribute('data-poi-image');})[0];
        if(!el._poiRetried&&row&&row.src){el._poiRetried=true;el.src=row.src;return;}
        el.alt='Photo unavailable';
      });
      if(el.complete&&el.naturalWidth===0)el.dispatchEvent(new Event('error'));
    });
  }
  function paintAll(root) {
    wirePhotos(root);
    U.$$('canvas[data-still]', root).forEach(function (cv) {
      if (cv._painted) return;
      var img = Store.get('poi_images', cv.getAttribute('data-still'));
      if (img) { paintStill(cv, img); cv._painted = true; }
    });
  }

  // ---------- profile (order = order people ask questions) ----------
  function profileHtml(poiId, opts) {
    opts = opts || {};
    if (window.SubjectReview) return SubjectReview.compact(poiId);
    var p = Store.get('pois', poiId);
    if (!p) return '<div class="empty">No person linked to this case.</div>';
    var imgs = Store.where('poi_images', function (i) { return i.poi_id === poiId; });
    var keys = Rules.keyImages(imgs), rest = Rules.supportingImages(imgs);
    var best = Rules.bestImage(imgs);
    var newest = imgs.slice().sort(function (a, b) { return b.taken_at_ms - a.taken_at_ms; })[0];
    var pps = Store.where('poi_potential', function (x) { return x.poi_id === poiId; })
      .sort(function (a, b) { return ['HIGH', 'MEDIUM', 'LOW'].indexOf(a.confidence) - ['HIGH', 'MEDIUM', 'LOW'].indexOf(b.confidence); });
    var h = '';
    // ---- pictures ----
    h += '<div class="sub-h">' + ic('image', 13) + ' Pictures ' + imgs.length + ' obtained — ' + keys.length + ' key' + '</div>';
    h += keys.map(function (i) { return '<div class="pbig" data-focus="' + esc(i.id) + '">' + photoHtml(i) + capbar(i, ANGLE_LABEL[i.angle] || i.caption) + '</div>'; }).join('');
    if (rest.length) {
      h += '<div class="sub-h">' + ic('layers', 13) + ' Supporting angles</div><div class="thumbs">' + rest.map(function (i) {
        return '<div class="thumb" data-focus="' + esc(i.id) + '">' + photoHtml(i) + capbar(i, ANGLE_LABEL[i.angle] || i.caption) + '</div>';
      }).join('') + '</div>';
    }
    if (best && newest && best.id !== newest.id) {
      h += '<div class="muted" style="margin-top:8px;font-size:.88em">Clearest picture (' + esc(best.id) + ', ' + esc(best.clarity) + ') is shown first. The newest picture (' + esc(newest.id) + ', ' + esc(newest.clarity) + ') did not replace it. Older pictures are kept.</div>';
    }
    // ---- WHO ----
    h += '<div class="sub-h">' + ic('user', 13) + ' Who</div><div class="who">' +
      '<div>' + photoHtml(best) + '<div class="photo-cap">' + esc(best ? best.caption + ' — ' + best.source + ', ' + U.hhmm(best.taken_at_ms) : '') + '</div></div>' +
      '<div><div class="h-inc" style="margin-top:0">' + esc(p.name) + '</div>' +
      '<div class="pop-row" style="margin-top:0"><span class="badge ' + (p.role === 'Suspect' ? 'bad' : 'warn') + '">' + esc(p.role) + '</span>' +
      (p.custody ? '<span class="badge outline">' + ic('lock', 11) + ' ' + esc(p.custody) + '</span>' : '') + '</div>' +
      '<dl class="kv" style="margin-top:8px"><dt>Age</dt><dd>' + esc(p.age) + '</dd><dt>Height</dt><dd>' + esc(p.height) + '</dd><dt>Build</dt><dd>' + esc(p.build) + '</dd>' +
      (p.pic_no ? '<dt>PIC no.</dt><dd class="mono">' + esc(p.pic_no) + '</dd>' : '') +
      (p.added_by ? '<dt>Added by</dt><dd>' + esc(p.rank ? p.rank + ' ' : '') + esc(p.added_by) + '</dd>' : '') +
      (p.pv_capture ? '<dt>PV capture</dt><dd>' + U.hhmm(U.parseT(p.pv_capture)) + '</dd>' : '') +
      (p.ic_capture ? '<dt>IC capture</dt><dd>' + U.hhmm(U.parseT(p.ic_capture)) + '</dd>' : '') + '</dl>' +
      (p.caution ? '<div class="caution">' + ic('alert', 16) + esc(p.caution) + '</div>' : '') +
      '</div></div>';
    // ---- WHAT TO LOOK FOR ----
    h += '<div class="sub-h">' + ic('eye', 13) + ' What to look for — features first</div>' +
      '<ul class="feat-list">' + p.features.map(function (f) { return '<li>' + ic('target', 14) + esc(f) + '</li>'; }).join('') + '</ul>' +
      '<div class="sub-h" style="font-weight:600">Clothes — may have changed</div>' +
      '<ul class="feat-list second">' + p.clothing.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>';
    // ---- WHERE HE MAY BE ----
    h += '<div class="sub-h">' + ic('pin', 13) + ' Where he may be <span class="guess-tag">GUESSES</span></div>' +
      (pps.length ? pps.map(function (x) {
        return '<div class="pp"><b>' + esc(x.label) + '</b><span class="badge ' + Rules.CONF_CLASS[x.confidence] + '">' + esc(x.confidence) + ' confidence</span>' +
          '<div class="why">Guess — ' + esc(x.reason) + '</div></div>';
      }).join('') : '<div class="empty">No guesses recorded.</div>');
    // ---- REMARKS ----
    if (p.remarks && p.remarks.length) {
      h += '<div class="sub-h">' + ic('note', 13) + ' Remarks</div><ul class="feat-list second">' +
        p.remarks.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>';
    }
    h += '<div class="pop-row" style="margin-top:12px">' +
      '<button class="btn" data-identify="' + esc(poiId) + '">' + ic('search', 14) + ' Who is this person?</button>' +
      '<button class="btn" data-better="' + esc(poiId) + '">' + ic('image', 14) + ' Add a better picture</button></div>';
    return h;
  }

  // ---------- floating person window (z 9000) ----------
  var wins = {};
  function open(poiId, focusId) {
    if(window.FootageStills){
      var image=focusId?Store.get('poi_images',focusId):Rules.bestImage(Store.where('poi_images',function(img){return img.poi_id===poiId;}));
      if(image)return FootageStills.openImage(image.id);
    }
    if (wins[poiId]) {
      wins[poiId].style.zIndex = 9001;
      if (focusId) wins[poiId].querySelector('[data-still]') && focusThumb(wins[poiId], focusId);
      return;
    }
    var p = Store.get('pois', poiId); if (!p) return;
    var w = U.el('div', 'pwin');
    var n = Object.keys(wins).length;
    w.style.left = (80 + n * 30) + 'px'; w.style.top = (90 + n * 30) + 'px';
    w.innerHTML = '<div class="cf-head">' + ic('user', 15) + '<span class="title">PERSON · ' + esc(p.id) + '</span>' +
      '<button class="iconbtn" data-min title="Make small">' + ic('minus', 14) + '</button>' +
      '<button class="iconbtn" data-x title="Close">' + ic('x', 14) + '</button></div>' +
      '<div class="cf-body">' + profileHtml(poiId) + '</div>';
    document.body.appendChild(w);
    wins[poiId] = w;
    paintAll(w);
    U.makeDraggable(w, w.querySelector('.cf-head'));
    w.querySelector('[data-x]').onclick = function () { w.parentNode.removeChild(w); delete wins[poiId]; };
    w.querySelector('[data-min]').onclick = function () { var b = w.querySelector('.cf-body'); b.hidden = !b.hidden; };
    if (focusId) focusThumb(w, focusId);
  }
  function focusThumb(root, imgId) {
    var img = Store.get('poi_images', imgId); if (!img) return;
    var el = root.querySelector('[data-focus="' + imgId + '"]');
    if (!el) return;
    el.scrollIntoView && el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    el.classList.add('focused');
    setTimeout(function () { el.classList.remove('focused'); }, 2200);
  }

  // ---------- "Who is this person?" ----------
  function identify(poiId) {
    if (window.SubjectReview) return SubjectReview.open(poiId, null, 'candidates');
    var p = Store.get('pois', poiId);
    var probes = Store.where('identity_probes', function (x) { return x.poi_id === poiId; });
    var probeId = probes[0] ? probes[0].id : null, selCand = null, scanned = false;
    var d = UI.dialog({
      title: 'Who is this person?', icon: 'search', size: 'wide',
      headExtra: '<span class="badge outline">The site never decides — a person confirms</span>',
      body: '<div data-idbody></div>'
    });
    var body = d.el.querySelector('[data-idbody]');

    function cands() {
      var pr = Store.get('identity_probes', probeId);
      return Store.where('identity_candidates', function (c) { return c.probe_id === probeId; }).map(function (c) {
        return { c: c, score: Rules.cappedScore(c.raw_score, pr.clarity) };
      }).sort(function (a, b) { return b.score - a.score; });
    }
    function decisionFor(cid) {
      return Store.where('identifications', function (x) { return x.candidate_id === cid && x.probe_id === probeId; })
        .sort(function (a, b) { return (b.decided_at_ms || 0) - (a.decided_at_ms || 0); })[0];
    }
    function draw() {
      var pr = Store.get('identity_probes', probeId);
      var img = pr && Store.get('poi_images', pr.image_id);
      var cap = pr ? Rules.CLARITY_CAP[pr.clarity] : 0;
      var h = '<div class="id-grid" style="height:100%">';
      h += '<div style="overflow:auto;min-height:0">';
      h += '<div class="sub-h">1 · Scan — choose the photo to search with</div><div class="filter-row">' +
        probes.map(function (x) { var i = Store.get('poi_images', x.image_id); return '<button class="btn sm' + (x.id === probeId ? ' on' : '') + '" data-probe="' + x.id + '">' + esc(x.id) + ' · ' + esc(i ? i.caption.slice(0, 26) : '') + ' (' + esc(x.clarity) + ')</button>'; }).join('') + '</div>';
      h += '<div class="who" style="grid-template-columns:120px 1fr">' + photoHtml(img) +
        '<div><div class="note-box">Photo clarity: <b>' + esc(pr ? pr.clarity : '—') + '</b>. Highest possible score for this photo: <b>' + Math.round(cap * 100) + '%</b>. ' +
        'A score can never be 100%. A blurry photo cannot give a strong match.</div>' +
        '<button class="btn primary" style="margin-top:10px" data-scan>' + ic('search', 14) + (scanned ? ' Scan again' : ' Scan') + '</button>' +
        '<div class="scanbar"><i data-scanbar style="width:' + (scanned ? 100 : 0) + '%"></i></div></div></div>';
      h += '<div class="sub-h">2 · Possible matches</div>';
      if (!scanned) h += '<div class="empty">Press Scan to search records.</div>';
      else h += cands().map(function (x) {
        var dec = decisionFor(x.c.id);
        return '<div class="cand' + (selCand === x.c.id ? ' sel' : '') + '" data-cand="' + x.c.id + '">' +
          '<div><b>' + esc(x.c.name) + '</b><div class="muted">' + esc(x.c.ref) + ' · last known ' + esc(x.c.last_known) + '</div></div>' +
          '<div style="text-align:right"><div class="score">' + Math.round(x.score * 100) + '%</div>' + (x.c.raw_score > x.score ? '<div class="muted" style="font-size:.8em">capped</div>' : '') + '</div>' +
          '<div class="custody"><span class="badge ' + (x.c.in_custody ? 'bad' : 'outline') + '">' + ic('lock', 11) + ' ' + esc(x.c.custody_note) + '</span>' +
          (dec ? ' <span class="badge ' + (dec.decision === 'CONFIRMED' ? 'live' : 'outline') + '" style="' + (dec.decision === 'CONFIRMED' ? 'background:var(--jade-700)' : '') + '">' + esc(dec.decision) + '</span>' : '') + '</div></div>';
      }).join('');
      h += '</div><div style="overflow:auto;min-height:0">';
      h += '<div class="sub-h">3 · Look at details</div>';
      var sel = selCand && Store.get('identity_candidates', selCand);
      if (!sel) h += '<div class="empty">Pick a possible match on the left.</div>';
      else {
        var score = Rules.cappedScore(sel.raw_score, pr.clarity), dec = decisionFor(sel.id);
        h += '<div class="h-inc">' + esc(sel.name) + '</div>' +
          '<div class="pop-row" style="margin-top:0"><span class="badge ' + (sel.in_custody ? 'bad' : 'outline') + '">' + ic('lock', 11) + ' ' + esc(sel.custody_note) + '</span><span class="badge outline">Score ' + Math.round(score * 100) + '% (cap ' + Math.round(cap * 100) + '%)</span></div>' +
          (sel.in_custody ? '<div class="caution" style="margin-top:10px">' + ic('alert', 16) + 'This person is in custody. A match is very unlikely to be correct.</div>' : '') +
          '<div class="sub-h">Features that look similar</div><ul class="feat-list">' + sel.features_match.map(function (f) { return '<li>' + ic('check', 14) + esc(f) + '</li>'; }).join('') + '</ul>' +
          '<div class="sub-h">Features we are looking for</div><ul class="feat-list second">' + (p ? p.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') : '') + '</ul>' +
          '<div class="sub-h">4 · Decide</div>' +
          (dec ? '<div class="note-box" style="margin-bottom:8px">Last decision: <b>' + esc(dec.decision) + '</b> at ' + U.hhmm(dec.decided_at_ms) + ' — "' + esc(dec.reason) + '"</div>' : '') +
          '<div class="note-box" style="margin-bottom:10px">Nothing is saved until a person presses CONFIRM and writes a reason. The score alone never identifies anyone.</div>' +
          '<div class="pop-row"><button class="btn primary" data-confirm>' + ic('check', 14) + ' CONFIRM…</button><button class="btn" data-ruleout>' + ic('ban', 14) + ' RULE OUT</button></div>';
      }
      h += '</div></div>';
      body.innerHTML = h;
      paintAll(body);
    }
    body.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-probe]'))) { probeId = t.getAttribute('data-probe'); scanned = false; selCand = null; draw(); return; }
      if ((t = e.target.closest('[data-cand]'))) { selCand = t.getAttribute('data-cand'); draw(); return; }
      if (e.target.closest('[data-scan]')) {
        scanned = false; selCand = null; draw();
        var bar = body.querySelector('[data-scanbar]'), k = 0;
        var iv = setInterval(function () {
          k += 20; if (bar) bar.style.width = k + '%';
          if (k >= 100) { clearInterval(iv); scanned = true; draw(); }
        }, U.lessMotion() ? 10 : 220);
        return;
      }
      if (e.target.closest('[data-confirm]')) {
        var c = Store.get('identity_candidates', selCand);
        UI.prompt('Confirm identification', 'Why are you sure? (required)', '', {
          multiline: true, minLen: 10, ok: 'Confirm', icon: 'check',
          help: 'You are confirming <b>' + esc(c.name) + '</b>. ' + (c.in_custody ? '<b>Warning: this person is in custody.</b> ' : '') + 'Your reason is saved with your decision.'
        }).then(function (reason) {
          if (reason == null) { UI.toast('Cancelled — nothing saved'); return; }
          Store.insert('identifications', { probe_id: probeId, candidate_id: c.id, poi_id: poiId, decision: 'CONFIRMED', reason: reason,
            score_shown: Rules.cappedScore(c.raw_score, Store.get('identity_probes', probeId).clarity), decided_at: new Date().toISOString(), decided_by: 'Operator' });
          UI.toast('Identification saved by a person'); draw();
        });
      }
      if (e.target.closest('[data-ruleout]')) {
        var c2 = Store.get('identity_candidates', selCand);
        Store.insert('identifications', { probe_id: probeId, candidate_id: c2.id, poi_id: poiId, decision: 'RULED OUT', reason: 'Ruled out by operator',
          decided_at: new Date().toISOString(), decided_by: 'Operator' });
        UI.toast('Ruled out'); draw();
      }
    });
    draw();
  }

  // ---------- add a better picture (and let the clearest one take over) ----------
  // These are the frames held by the control room that have not been attached to a person yet.
  var POOL = [
    { src: 'assets/poi/PI-01-left-profile.jpg', poi_id: 'POI-01', angle: 'profile', clarity: 'High', source: 'Podium camera, block 65', caption: 'Left profile, full body, daylight' },
    { src: 'assets/poi/PI-01-full-face.jpg', poi_id: 'POI-01', angle: 'full', clarity: 'High', source: 'Second lift camera', caption: 'Full face, straight on' },
    { src: 'assets/poi/PI-01-wide-context.jpg', poi_id: 'POI-01', angle: 'wide', clarity: 'Medium', source: 'Canal walkway camera 2', caption: 'Wide context, walking with bag' },
    { src: 'assets/poi/PI-02-rear-clothing.jpg', poi_id: 'POI-02', angle: 'rear', clarity: 'High', source: 'Void deck camera 3', caption: 'Rear, clothing clear' },
    { src: 'assets/poi/PI-02-full-face.jpg', poi_id: 'POI-02', angle: 'full', clarity: 'High', source: 'Second family photo', caption: 'Full face, smiling' }
  ];
  function addBetter(poiId) {
    var pool = POOL.filter(function (x) { return x.poi_id === poiId; });
    if (!pool.length) { UI.toast('No new frames for this person.'); return; }
    var d = UI.dialog({
      title: 'Add a picture', icon: 'image', size: 'mid',
      body: '<div class="note-box" style="margin-bottom:12px">The clearest picture is shown first. A blurry new picture will <b>not</b> replace a clear one, and nothing is ever deleted — older pictures stay so officers can still recognise the person.</div>' +
        '<div class="sub-h">1 · Pick the frame</div><div class="pool" data-pool>' +
        pool.map(function (x, i) { return '<label class="pool-cell"><input type="radio" name="pool" value="' + i + '"' + (i === 0 ? ' checked' : '') + '>' +
          '<span class="pool-img"><img src="' + esc(x.src) + '" alt=""></span>' +
          '<span class="pool-tx"><b>' + esc(x.caption) + '</b><br><span class="mono muted">' + esc(x.source) + '</span></span></label>'; }).join('') + '</div>' +
        '<div class="sub-h">2 · How clear is it?</div><div class="field"><select data-clarity>' +
        ['High', 'Medium', 'Low'].map(function (c, i) { return '<option' + (i === 0 ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Angle</label><select data-angle>' +
        Object.keys(ANGLE_LABEL).map(function (k) { return '<option value="' + k + '"' + (k === pool[0].angle ? ' selected' : '') + '>' + ANGLE_LABEL[k] + '</option>'; }).join('') + '</select></div>',
      foot: '<button class="btn" data-cancel2>Cancel</button><button class="btn primary" data-save2>Add picture</button>'
    });
    d.el.querySelector('[data-cancel2]').onclick = function () { d.close(); };
    d.el.querySelector('[data-save2]').onclick = function () {
      var i = +(d.el.querySelector('input[name=pool]:checked') || {}).value || 0;
      var x = pool[i];
      Store.insert('poi_images', { poi_id: poiId, source: x.source, taken_at: new Date().toISOString(),
        clarity: d.el.querySelector('[data-clarity]').value, angle: d.el.querySelector('[data-angle]').value,
        key: false, src: x.src, caption: x.caption });
      var res = Rules.promoteBetterImage(poiId);
      UI.toast(res ? 'Better picture used: ' + res.in.id + ' (' + res.in.clarity + ')' + (res.out ? ' — the clearer shot replaced ' + res.out.id + '; the older picture is kept.' : '.') : 'Added, but it is not clearer than the pictures already in use.');
      d.close();
      U.emit('data'); U.emit('live');
    };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-identify]');
    if (b) identify(b.getAttribute('data-identify'));
    var o = e.target.closest('[data-open-person]');
    if (o) open(o.getAttribute('data-open-person'));
    var bet = e.target.closest('[data-better]');
    if (bet) addBetter(bet.getAttribute('data-better'));
  });

  window.Person = { profileHtml: profileHtml, paintAll: paintAll, wirePhotos:wirePhotos, photoHtml: photoHtml, open: open, identify: identify, capbar: capbar, addBetter: addBetter, ANGLE_LABEL: ANGLE_LABEL, focusThumb: focusThumb };
})();
