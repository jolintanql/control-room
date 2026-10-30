/* Timed review of provisional camera matches. Confidence values are scenario inputs. */
(function(){
 'use strict';
 var KEY='poi.sighting.review.v181', state=U.lsGet(KEY,{accepted:[],pending:null}),timer=null,ticker=null,node=null,popup=null,popupMap=null;
 if(!state||!Array.isArray(state.accepted))state={accepted:[],pending:null};
 function save(){U.lsSet(KEY,state);}
 function clearNotice(){clearTimeout(timer);clearInterval(ticker);timer=ticker=null;if(popup){popup.remove();popup=null;popupMap=null;}if(node){node.remove();node=null;}}
 function anchor(map){
  if(!state.pending||!node||!map||typeof map.project!=='function'||!window.maplibregl)return;
  var image=Store.get('poi_images',state.pending.id),camera=image&&Store.get('traffic_cameras',image.camera_id);
  if(!camera||!Number.isFinite(camera.lat)||!Number.isFinite(camera.lng))return;
  if(popup&&popupMap===map)return;
  if(popup)popup.remove();
  node.classList.add('anchored');
  popup=new maplibregl.Popup({maxWidth:'360px',offset:24,closeButton:false,closeOnClick:false,closeOnMove:false,className:'poi-sighting-callout'})
   .setLngLat([camera.lng,camera.lat]).setDOMContent(node).addTo(map);
  popupMap=map;UI.mapPopup(popup,map);
  var point=map.project([camera.lng,camera.lat]),container=map.getContainer();
  if(point.x<0||point.y<0||point.x>container.clientWidth||point.y>container.clientHeight)map.panTo([camera.lng,camera.lat],{duration:250});
 }
 function eligible(image){return !state.pending||image.id!==state.pending.id||Date.now()>=state.pending.deadline;}
 function apply(mode){
  if(!state.pending)return;var id=state.pending.id;
  if(state.accepted.indexOf(id)<0)state.accepted.push(id);
  state.pending=null;save();clearNotice();U.emit('data');U.emit('poi:updated',{imageId:id,mode:mode});
 }
 function show(){
  if(!state.pending||node)return;
  var image=Store.get('poi_images',state.pending.id);if(!image)return;
  if(Date.now()>=state.pending.deadline){apply('automatic');return;}
  node=document.createElement('aside');node.className='poi-match-toast';node.setAttribute('role','status');node.setAttribute('aria-live','polite');
  var known=Store.get('pois','POI-01');
  var identified=known&&known.identity_state==='confirmed';
  var confirming=!!image.identity_confirmation&&!identified;
  node.innerHTML='<img src="'+U.esc(image.src)+'" alt="New camera sighting"><div class="poi-match-content"><strong>'+(confirming?'Clearer image · ESP match':'Possible POI sighting')+' · '+U.esc(image.camera_id)+'</strong><p>'+U.esc(image.observed_outfit||'Similar physique spotted')+'</p><span class="poi-match-confidence">'+U.esc(image.match_confidence)+'% match confidence · '+(identified?'identity confirmed':'provisional')+'</span><div class="poi-match-actions"><button class="btn primary" data-poi-apply>'+(confirming?'Confirm suspect':'Update info')+'</button><small>'+(confirming?'Auto-confirm':'Auto-update')+' in <b data-poi-seconds>10</b>s</small></div></div>';
  document.body.appendChild(node);
  if(window.Situation&&window.App&&App.screen()==='sit'&&Situation.view()==='detail')anchor(Situation.mini());
  node.querySelector('[data-poi-apply]').addEventListener('click',function(){apply('reviewed');});
  function tick(){if(!node||!state.pending)return;node.querySelector('[data-poi-seconds]').textContent=Math.max(0,Math.ceil((state.pending.deadline-Date.now())/1000));}
  tick();ticker=setInterval(tick,250);timer=setTimeout(function(){apply('automatic');},Math.max(0,state.pending.deadline-Date.now()));
 }
 function offer(image){
  if(!image||!image.match_confidence)return;
  if(state.pending)apply('automatic');
  clearNotice();state.pending={id:image.id,deadline:Date.now()+10000};save();show();
 }
 function reset(){clearNotice();state={accepted:[],pending:null};save();}
 U.on('data',show);
 window.POIUpdates={offer:offer,reset:reset,eligible:eligible,anchor:anchor,pending:function(){return state.pending;}};
})();
