(function(){
  'use strict';
  var stops=[75,100,125,150,175,200], choices={}, storageKey,applyTimer,saveTimer;
  var labels={text:'Interface size',labels:'Map symbol and label size'};
  function writeScale(style,key,value){
    var scale=String(value/100);
    if(style.getPropertyValue(key)!==scale)style.setProperty(key,scale);
  }
  function applyScales(){
    clearTimeout(applyTimer);
    applyTimer=null;
    var style=document.documentElement.style;
    writeScale(style,'--user-text',choices.text);
    writeScale(style,'--interface-zoom',choices.text);
    writeScale(style,'--user-labels',choices.labels);
  }
  function save(){
    clearTimeout(saveTimer);
    saveTimer=null;
    U.lsSet(storageKey,choices);
  }
  function read(){
    if(saveTimer)save();
    var session=JSON.parse(sessionStorage.getItem('mission.session')||'{}')||{};
    storageKey='display.scale.'+(session.guest?session.profile:session.userId||'guest');
    choices=U.lsGet(storageKey,{})||{};
    Object.keys(labels).forEach(function(id){
      if(!stops.includes(choices[id]))choices[id]=100;
      sync(id);
    });
    applyScales();
  }
  function control(id){
    var label=labels[id],value=choices[id]||100;
    return '<div class="display-step" data-scale-group="'+id+'" role="group" aria-label="'+label+'"><span>'+label+'</span><div>'+
      '<button type="button" data-nudge="-1" aria-label="Decrease '+label+'"'+(value===stops[0]?' disabled':'')+'>−</button>'+
      '<button type="button" data-scale-reset title="Reset to 100%" aria-label="Reset '+label+' to 100 percent"><output>'+value+'%</output></button>'+
      '<button type="button" data-nudge="1" aria-label="Increase '+label+'"'+(value===stops[stops.length-1]?' disabled':'')+'>+</button></div></div>';
  }
  function controls(){return control('text')+control('labels');}
  function sync(id){
    var index=stops.indexOf(choices[id]);
    document.querySelectorAll('[data-scale-group="'+id+'"]').forEach(function(group){

      group.querySelector('output').textContent=choices[id]+'%';
      group.querySelector('[data-nudge="-1"]').disabled=index===0;
      group.querySelector('[data-nudge="1"]').disabled=index===stops.length-1;
    });
  }
  function set(id,index){
    var value=stops[Math.max(0,Math.min(index,stops.length-1))];
    if(choices[id]===value)return;
    choices[id]=value;
    sync(id);
    clearTimeout(applyTimer);
    applyTimer=setTimeout(applyScales,120);
    clearTimeout(saveTimer);
    saveTimer=setTimeout(save,220);
  }
  document.addEventListener('click',function(e){
    var button=e.target.closest('[data-nudge],[data-scale-reset]');if(!button)return;
    var id=button.closest('[data-scale-group]').dataset.scaleGroup;
    set(id,button.hasAttribute('data-scale-reset')?stops.indexOf(100):stops.indexOf(choices[id])+Number(button.dataset.nudge));
  });
  document.querySelector('[data-display-settings]').onclick=function(){
    var menu=document.getElementById('dashboardUserMenu');menu.open=false;
    var d=UI.dialog({title:'Display settings',body:controls(),foot:'<button class="btn primary" data-done>Done</button>',
      onClose:function(){
        if(applyTimer)applyScales();
        if(saveTimer)save();
        menu.querySelector('summary').focus();
      }});
    d.el.classList.add('display-preferences-dialog');
    d.el.setAttribute('aria-label','Display settings');
    d.el.style.setProperty('--display-dialog-zoom',choices.text/100);
    d.el.querySelector('[data-done]').onclick=function(){d.close();};
    d.el.querySelector('[data-scale-reset]').focus();
  };
  window.addEventListener('pagehide',function(){if(saveTimer)save();});
  window.DisplayPreferences={read:read,controls:controls};read();
})();
