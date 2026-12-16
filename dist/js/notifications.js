/* Shared notification history for the header and dashboard. */
(function () {
  'use strict';

  var historyKey='notificationHistory.v1';
  var history=new Map(U.lsGet(historyKey,[]).map(function(row){return [row.id,row];}));
  var read=U.lsGet('notifications.read.v201',{});
  var previousPutv=U.lsGet('dashboardPutvSimulation',null);

  function persistHistory() {
    U.lsSet(historyKey,Array.from(history.values()));
  }

  function save(row, quiet) {
    history.set(row.id,row);
    persistHistory();
    if(!quiet)U.emit('notifications');
  }

  function fromPutv(row) {
    return {id:'putv:'+row.t,kind:'putv',caller:row.no,time_ms:U.parseT(row.t),time:row.t,acknowledgedAt:row.acknowledgedAt||null};
  }

  if(previousPutv){
    var previousAlert=fromPutv(previousPutv);
    if(!history.has(previousAlert.id))save(previousAlert,true);
  }

  function fromCall(call) {
    return {id:'call:'+call.id,kind:'call',callId:call.id,incidentId:call.incident_id,time_ms:call.time_ms,text:call.text};
  }

  function entries() {
    var rows=new Map(history);
    Store.all('calls').forEach(function(call){var row=fromCall(call);rows.set(row.id,row);});
    return Array.from(rows.values()).sort(function(a,b){return (b.time_ms||0)-(a.time_ms||0);});
  }

  function openIncident(incident) {
    return incident&&!/^(closed|resolved)$/i.test(String(incident.status||'').trim());
  }

  function triage(row) {
    if(row.kind==='putv')return row.acknowledgedAt?'history':'immediate';
    if(row.endedAt||(row.kind!=='shortfall'&&row.reviewedAt)||read[row.callId])return 'history';
    var incident=row.incidentId&&Store.get('incidents',row.incidentId);
    return openIncident(incident)&&Rules.incidentUrgency(incident)==='Most Urgent'?'immediate':'review';
  }

  function details(row) {
    if(row.kind==='putv')return 'Caller '+row.caller;
    if(row.kind==='shortfall'){
      var units=row.shortfall+(row.shortfall===1?' unit':' units');
      return (row.endedAt?'Last recorded: ':'')+units+' still to dispatch · '+row.dispatched+' of '+row.required+' dispatched';
    }
    return row.text||'Call received';
  }

  function markRead(rows) {
    rows.forEach(function(row){if(row.kind==='call')read[row.callId]=true;});
    U.lsSet('notifications.read.v201',read);
    U.emit('notifications');
  }

  function review(row) {
    if(row.kind==='call'){markRead([row]);return;}
    var current=history.get(row.id);
    if(current?.kind==='shortfall'&&!current.reviewedAt&&!current.endedAt){
      save({...current,reviewedAt:new Date().toISOString()});
    }
  }

  function refreshShortfalls() {
    var previous=new Map();
    history.forEach(function(row){
      if(row.kind==='shortfall'&&!row.endedAt)previous.set(row.activationKey,row);
    });
    var now=Date.now(),changed=false,filled=new Set();
    Store.all('incidents').forEach(function(incident){
      if(!openIncident(incident)||!incident.sudden_rush)return;
      var item=SuddenRush.model(incident);
      if(!item||item.closed)return;
      var {required,dispatched}=item.counts;
      var shortfall=required-dispatched;
      var key=JSON.stringify([incident.id,item.plan.id]);
      if(shortfall<=0){filled.add(key);return;}
      var existing=previous.get(key);
      previous.delete(key);
      if(existing&&existing.required===required&&existing.dispatched===dispatched)return;
      var row=existing||{id:U.uid('shortfall'),kind:'shortfall',activationKey:key,incidentId:incident.id,time_ms:now};
      var increased=existing&&shortfall>existing.shortfall;
      history.set(row.id,{...row,required,dispatched,shortfall,
        time_ms:increased?now:row.time_ms,reviewedAt:increased?null:row.reviewedAt});
      changed=true;
    });
    previous.forEach(function(row){
      history.set(row.id,{...row,endedAt:new Date(now).toISOString(),targetMet:filled.has(row.activationKey)});
      changed=true;
    });
    if(changed)persistHistory();
    U.emit('notifications');
  }

  var shortfallRefreshQueued=false;
  function queueShortfallRefresh() {
    if(shortfallRefreshQueued)return;
    shortfallRefreshQueued=true;
    queueMicrotask(function(){
      shortfallRefreshQueued=false;
      refreshShortfalls();
    });
  }

  function acknowledge(id) {
    var row=history.get(id);
    if(!row||row.kind!=='putv'||row.acknowledgedAt)return;
    var stamp=new Date().toISOString();
    save(Object.assign({},row,{acknowledgedAt:stamp}));
    return stamp;
  }

  U.on('store:calls',function(event){
    if(event.op==='insert'||event.op==='update')save(fromCall(event.row));
    if(event.op==='remove'&&history.delete('call:'+event.row.id)){
      persistHistory();
      U.emit('notifications');
    }
  });

  Store.ready.then(refreshShortfalls);
  U.on('store:incidents',queueShortfallRefresh);
  U.on('store:deployments',function(event){
    if(event.row?.sudden_rush_id)queueShortfallRefresh();
  });

  var lifecycle=U.lsGet('alertLifecycle.v1',{});
  function alertState(row){
    var state=lifecycle[row.id]||{};
    return {...state,read:!!(state.read||read[row.callId]),acknowledged:!!(state.acknowledged||row.acknowledgedAt||row.reviewedAt),
      snoozed:state.snoozedUntil>Date.now(),recovered:!!row.targetMet};
  }
  function alertAction(row,action,actor,note){
    var current=alertState(row),now=Date.now(),changes={};
    if(action==='read'){changes.read=true;if(row.kind==='call'){read[row.callId]=true;U.lsSet('notifications.read.v201',read);}}
    else if(action==='acknowledge')Object.assign(changes,{acknowledged:true,acknowledgedAt:now,acknowledgedBy:actor});
    else if(action==='snooze')changes.snoozedUntil=now+5*60*1000;
    else if(action==='dismiss')changes.dismissed=true;
    else if(action==='resolve')changes.resolved=true;
    else if(action==='close'&&current.resolved)changes.closed=true;
    else if(action==='escalate')changes.escalated=true;
    else if(action!=='follow-up')return;
    lifecycle[row.id]={...lifecycle[row.id],...changes,audit:[...(current.audit||[]),{action,actor,note,time:now}]};
    U.lsSet('alertLifecycle.v1',lifecycle);
    if(action==='snooze')setTimeout(()=>U.emit('notifications'),5*60*1000);
    U.emit('notifications');
  }
  window.Notifications={
    entries:entries, alertState:alertState, alertAction:alertAction, triage:triage, details:details, markRead:markRead, review:review,
    addPutv:function(row){save(fromPutv(row));}, acknowledge:acknowledge
  };
})();
