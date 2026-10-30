/* One subject-stills workspace: observed details, demo record search and operator decisions.
   Candidate rows and scores are supplied demo records, not a live biometric search. */
(function () {
  'use strict';
  var esc=U.esc,ic=U.ic, current=null;
  function images(id){return Store.where('poi_images',function(i){return i.poi_id===id&&(!window.POIUpdates||POIUpdates.eligible(i));}).sort(function(a,b){return (b.key?1:0)-(a.key?1:0)||(Rules.CLARITY_CAP[b.clarity]||0)-(Rules.CLARITY_CAP[a.clarity]||0);});}
  function confirmed(id){return Store.where('identifications',function(d){return d.poi_id===id&&d.decision==='CONFIRMED';}).sort(function(a,b){return (b.decided_at_ms||0)-(a.decided_at_ms||0);})[0];}
  function portrait(c,large){var i=Number.isInteger(c.portrait_index)?c.portrait_index:({"IC-01":0,"IC-02":1,"IC-03":2,"IC-04":3,"IC-11":0,"IC-12":4}[c.id]||0);return '<span role="img" aria-label="Candidate portrait" class="candidate-portrait '+(large?'subject-record-portrait':'')+'" style="background-position:'+(i%4*100/3)+'% '+(Math.floor(i/4)*100)+'%"></span>'; }
  function chips(list){return '<div class="subject-chips">'+Store.listValue(list).map(function(x){return '<span>'+esc(x)+'</span>';}).join('')+'</div>';}
  function identityHtml(p,best){
    var phase=p.identity_state;
    if(!phase)return '';
    if(phase==='confirmed')return '<span class="badge ok identity-phase">Confirmed suspect</span>';
    if(phase!=='candidates')return '<span class="badge warn identity-phase">Unverified POI</span>';
    var top=best&&best.match_confidence||78;
    var names=['Daniel Koh','Vincent Goh','Wei Ming Tan'];
    var candidates=names.map(function(name,index){var record=Store.where('identity_candidates',function(c){return c.name===name;})[0];return {name:record?record.name:name,score:top-[0,14,22][index]};});
    return '<details class="esp-candidates" open><summary>Suspected candidates <span>(from ESP)</span></summary><ol>'+candidates.map(function(c){return '<li><strong>'+esc(c.name)+'</strong><span>'+c.score+'%</span></li>';}).join('')+'</ol></details>';
  }
  function scenarioCompact(p){
    var best=Rules.bestImage(images(p.id)),confirmed=p.identity_state==='confirmed';
    return '<div class="subject-summary"><div class="subject-summary-top">'+(best?'<button class="subject-mini-photo" data-open-person="'+esc(p.id)+'"><img data-poi-image="'+esc(best.id)+'" src="'+esc(best.src)+'" alt="'+esc(p.name)+'"></button>':'')+'<div><h4>'+esc(confirmed?p.name:'Unverified POI')+'</h4>'+(p.identity_state==='candidates'?'<span class="badge warn">ESP matches found</span>':confirmed?identityHtml(p,best):'')+'</div></div>'+(!confirmed&&best&&best.match_confidence?'<div class="stills-match">'+esc(best.match_confidence)+'% match confidence · provisional</div>':'')+(p.identity_state==='candidates'?identityHtml(p,best):'')+'<p class="subject-description">'+Store.listValue(p.clothing).map(esc).join(' · ')+'</p></div>';
  }
  function compact(id){
    var p=Store.get('pois',id);if(!p)return '<div class="empty">No subject linked.</div>';
    if(p.identity_state)return scenarioCompact(p);
    var list=images(id),best=list[0],dec=confirmed(id),candidate=dec&&Store.get('identity_candidates',dec.candidate_id);
    return '<div class="subject-summary"><div class="subject-summary-top">'+(best?'<button class="subject-mini-photo" data-open-person="'+esc(id)+'"><img data-poi-image="'+esc(best.id)+'" src="'+esc(best.src)+'" alt="'+esc(best.caption)+'"></button>':'')+'<div><h4>'+esc(candidate?candidate.name:p.name)+'</h4><div class="pop-row"><span class="badge '+(dec?'ok':'warn')+'">'+(dec?'Identity confirmed':'Identity unverified')+'</span><span class="badge outline">'+esc(p.role)+'</span></div><p>'+esc(p.age)+' · '+esc(p.height)+' · '+esc(p.build)+'</p><p class="muted">'+esc(p.pic_no||p.id)+'</p></div></div>'+(best&&best.match_confidence?'<div class="stills-match">'+esc(best.match_confidence)+'% match confidence · provisional</div>':'')+'<div class="subject-mini-heading">Description & observations</div>'+'<p class="subject-description">'+Store.listValue(p.features).concat(Store.listValue(p.clothing)).filter(function(value,index,list){return list.indexOf(value)===index;}).map(esc).join(' · ')+'</p>'+'</div>';
  }
  function similarity(c){
    var probe=Store.get('identity_probes',c.probe_id),raw=Number(c.raw_score);
    if(!Number.isFinite(raw))return null;
    return Math.round(Math.max(0,Math.min(1,Rules.cappedScore(raw,probe&&probe.clarity)))*100);
  }
  function candidateRow(c){
    var score=similarity(c);
    return '<details class="potential-candidate-card"><summary>'+portrait(c,false)+'<span class="potential-identity"><b>'+esc(c.name.replace(' (fictional)',''))+'</b><small>'+esc(c.ref)+'</small></span><span class="potential-similarity"><b>'+(score===null?'—':score+'%')+'</b><small>Similarity</small></span>'+ic('chevD',13)+'</summary><div class="potential-candidate-details"><p>'+esc(c.last_known||'Location not recorded')+'</p>'+chips(c.features_match)+(c.in_custody?'<span class="badge warn">Recorded in custody</span>':'')+'</div></details>';
  }
  function potentials(poiId){
    var probes=Store.where('identity_probes',function(p){return p.poi_id===poiId;}).map(function(p){return p.id;});
    var rows=Store.where('identity_candidates',function(c){return probes.indexOf(c.probe_id)!==-1;});
    var demos=rows.filter(function(c){return c.demo;});if(demos.length)rows=demos;
    rows.sort(function(a,b){return (similarity(b)==null?-1:similarity(b))-(similarity(a)==null?-1:similarity(a))||a.name.localeCompare(b.name);});
    var seen={};return rows.filter(function(c){var key=c.ref||c.id;if(seen[key])return false;seen[key]=true;return true;});
  }
  function recordHistory(c){
    var seed=(window.SEED&&SEED.identity_candidates||[]).filter(function(x){return x.id===c.id;})[0];
    var rows=c.record_history==null&&c.demo&&seed?seed.record_history:c.record_history;
    if(typeof rows==='string'){try{rows=JSON.parse(rows);}catch(e){rows=[];}}
    if(!Array.isArray(rows))rows=[];
    rows=rows.slice().sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''));});
    return '<section class="candidate-record-history"><h4>Person history'+'</h4>'+(rows.length?rows.map(function(r){return '<div class="candidate-record-row"><span>'+esc(r.date||'Date not recorded')+'</span><div><b>'+esc(r.title||'Record')+'</b><small>'+esc(r.status||'')+'</small></div></div>';}).join(''):'<p>No history records available.</p>')+'</section>';
  }
  function open(poiId,focusId){
    if(!Store.get('pois',poiId))return;
    if(current&&current.state.poiId===poiId){if(focusId)current.state.imageId=focusId;current.draw();return;}
    if(current)current.dialog.close();
    var state={poiId:poiId,imageId:focusId,candidatesOpen:true},trigger=document.activeElement;
    var el=U.el('section','candidate-widget');
    el.setAttribute('aria-label','Potential candidates');
    el.innerHTML='<header class="candidate-widget-head">'+ic('users',16)+'<b>Candidates</b><span class="spacer"></span><button class="iconbtn" data-candidates-close aria-label="Close candidates">'+ic('x',16)+'</button></header><div class="candidate-widget-body"></div>';
    document.body.appendChild(el);
    var body=el.querySelector('.candidate-widget-body');
    function close(){document.removeEventListener('keydown',key);el.remove();if(current&&current.state===state)current=null;if(trigger&&trigger.isConnected)trigger.focus();}
    function key(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}}
    el.querySelector('[data-candidates-close]').onclick=close;
    document.addEventListener('keydown',key);
    U.makeDraggable(el,el.querySelector('.candidate-widget-head'),function(){
      el.style.left=Math.max(8,Math.min(parseFloat(el.style.left)||0,window.innerWidth-el.offsetWidth-8))+'px';
      el.style.top=Math.max(8,Math.min(parseFloat(el.style.top)||0,window.innerHeight-el.offsetHeight-8))+'px';
      el.style.right='auto';
    });
    function draw(){
      var fold=body.querySelector('[data-potential-fold]');if(fold)state.candidatesOpen=fold.open;
      var p=Store.get('pois',state.poiId);if(!p){close();return;}
      var dec=confirmed(state.poiId),c=dec&&Store.get('identity_candidates',dec.candidate_id),list=images(state.poiId),img=list.filter(function(i){return i.id===state.imageId;})[0]||list[0];
      var others=potentials(state.poiId).filter(function(x){return !c||x.id!==c.id&&(!c.ref||x.ref!==c.ref);});
      var top=c?'<div class="candidate-widget-confirmed">'+portrait(c,false)+'<span><small>CONFIRMED</small><b>'+esc(c.name.replace(' (fictional)',''))+'</b><span>'+esc(c.ref)+'</span></span>'+ic('check',16)+'</div>':'<div class="candidate-widget-unverified"><b>'+esc(p.name)+'</b><small>No confirmed candidate yet</small></div>';
      body.innerHTML=top+(c?recordHistory(c):'')+(list.length?'<details class="candidate-widget-stills"><summary>Subject stills · '+list.length+'</summary><div class="subject-filmstrip">'+list.map(function(i){return '<button data-review-image="'+esc(i.id)+'" class="'+(img&&i.id===img.id?'on':'')+'"><img data-poi-image="'+esc(i.id)+'" src="'+esc(i.src)+'" alt="'+esc(i.caption||'Subject still')+'"></button>';}).join('')+'</div>'+(img?'<img data-poi-image="'+esc(img.id)+'" class="candidate-widget-image" src="'+esc(img.src)+'" alt="'+esc(img.caption||'Subject still')+'">':'')+'</details>':'')+'<details class="candidate-potential-fold" data-potential-fold '+(state.candidatesOpen?'open':'')+'><summary><span>Potential candidates <b>'+others.length+'</b></span><small>Similarity, not identity proof</small>'+ic('chevD',13)+'</summary><div class="potential-candidate-grid">'+others.map(candidateRow).join('')+(others.length?'':'<div class="empty">No potential candidates.</div>')+'</div></details>';
      Person.wirePhotos(body);
    }
    body.addEventListener('click',function(e){var t=e.target.closest('[data-review-image]');if(t){state.imageId=t.getAttribute('data-review-image');draw();var stills=body.querySelector('.candidate-widget-stills');if(stills)stills.open=true;}});
    current={state:state,dialog:{close:close},draw:draw};draw();
  }
  U.on('store:poi_images',function(){if(current)current.draw();});
  U.on('store:pois',function(){if(current)current.draw();});
  U.on('store:identifications',function(){if(current)current.draw();});
  U.on('store:identity_candidates',function(){if(current)current.draw();});
  window.SubjectReview={open:open,compact:compact,potentials:potentials,similarity:similarity,identityHtml:identityHtml};
})();
