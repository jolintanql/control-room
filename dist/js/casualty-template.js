(function(){
'use strict';
var active=null;
function notepad(options){
 if(active)active.close();
 var el=document.createElement('aside');el.className='casualty-notepad';el.setAttribute('aria-label','Casualty notepad');
 el.innerHTML='<div class="casualty-notepad-head"><span>'+U.ic('note',16)+'<b>Casualty notes</b></span><button class="iconbtn" type="button" data-notepad-close aria-label="Close casualty notes">'+U.ic('x',16)+'</button></div><div class="casualty-notepad-body">'+options.body+'</div>';
 document.body.appendChild(el);
 function position(){var report=document.getElementById('report'),r=report&&report.getBoundingClientRect(),w=r&&r.width>100?Math.min(r.width,420):340;el.style.width=Math.min(w,innerWidth-16)+'px';el.style.right=(r&&r.width>100?Math.max(8,innerWidth-r.right):8)+'px';el.style.top=(r&&r.height>100?Math.max(60,r.top):90)+'px';el.style.maxHeight=(innerHeight-parseFloat(el.style.top)-12)+'px';}
 position();window.addEventListener('resize',position);
 var api={el:el,close:function(){window.removeEventListener('resize',position);el.remove();if(active===api)active=null;}};active=api;el.querySelector('[data-notepad-close]').onclick=api.close;
 return api;
}
function open(id,point,existing,onSave){
 var data={};try{data=JSON.parse(existing&&existing.casualty_data||'{}');}catch(e){}
 var fields=[['p0','P0'],['p1','P1'],['p2','P2'],['p3','P3']];
 var d=notepad({title:'Casualty information',icon:'ambulance',size:'mid',body:'<form data-casualty-form><div class="incident-form-pane">'+fields.map(function(f){return '<label class="incident-form-field">'+f[1]+'<input type="number" min="0" max="9999" step="1" name="'+f[0]+'" value="'+U.esc(data[f[0]]==null?'':data[f[0]])+'"></label>';}).join('')+'<label class="incident-form-field full">Injuries / condition<textarea name="injuries" rows="2">'+U.esc(data.injuries||'')+'</textarea></label><label class="incident-form-field full">Medical assistance / evacuation<textarea name="assistance" rows="2">'+U.esc(data.assistance||'')+'</textarea></label></div><p data-casualty-error role="status"></p><div class="incident-form-footer"><button class="btn" type="button" data-casualty-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>'});
 d.el.querySelector('[data-casualty-cancel]').textContent='Discard';
 d.el.querySelector('[data-casualty-cancel]').onclick=function(){d.close();};
 d.el.querySelector('form').onsubmit=function(e){e.preventDefault();var values={},has=false;new FormData(e.target).forEach(function(v,k){values[k]=String(v).trim();if(values[k]!=='')has=true;});if(!has){d.el.querySelector('[data-casualty-error]').textContent='Enter casualty counts or details.';return;}var label='Casualties · '+fields.filter(function(f){return values[f[0]]!=='';}).map(function(f){return f[1]+': '+values[f[0]];}).join(' · ');if(values.injuries)label+='\n'+values.injuries;if(values.assistance)label+='\nMedical: '+values.assistance;var row={tool:'casualty',label:label,casualty_data:JSON.stringify(values),incident_id:id,scope:'sit',color:'#FF9A3D',geom:{type:'Point',coordinates:point}};if(existing)Store.update('annotations',existing.id,row);else{row.id=U.uid('ANN');row.created_at=new Date().toISOString();Store.insert('annotations',row);}if(onSave)onSave(row);U.emit('data');d.close();UI.toast('Casualty information saved on the map.');};
}
window.CasualtyTemplate={open:open};
})();
