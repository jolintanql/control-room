/* Identifies active Sudden Rush plans and shows their current deployment positions. */
(function () {
  'use strict';

  const esc = U.esc;
  const dateTime = new Intl.DateTimeFormat('en-SG',{
    timeZone:'Asia/Singapore', day:'2-digit', month:'short', year:'numeric',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });

  function elapsed(start, end = Date.now()) {
    const minutes = Math.max(0,Math.floor((end-start)/60000));
    const hours = Math.floor(minutes/60);
    return hours ? hours+'h '+(minutes%60)+'m' : minutes+'m';
  }

  function milestone(row) {
    if (!row) return 0;
    const status = String(row.deployment_status || row.status || '').trim();
    if (Number.isFinite(row.arrived_at_ms ?? row.at_scene_at_ms ?? row.engaged_at_ms) ||
      /^(arrived|at scene|on scene|engaged)$/i.test(status)) return 3;
    if (Number.isFinite(row.acknowledged_at_ms ?? row.ack_at_ms) || /^acknowledged$/i.test(status)) return 2;
    if (Number.isFinite(row.dispatched_at_ms ?? row.assigned_at_ms) || /^(dispatched|en route)$/i.test(status)) return 1;
    return 0;
  }

  function model(inc) {
    const plan = inc.sudden_rush;
    if (!plan?.id || !Array.isArray(plan.slots)) return null;

    const activation = U.parseT(plan.activated_at);
    const closed = /^(closed|resolved|completed|cancelled|deactivated)$/i.test(String(plan.status||'').trim());
    const end = closed ? U.parseT(plan.ended_at) : null;
    const deployments = Store.where('deployments', row => row.incident_id === inc.id && row.sudden_rush_id === plan.id);
    const slots = plan.slots.map(slot => {
      const history = deployments.filter(row => String(row.slot_number) === String(slot.number))
        .sort((a,b) => (a.dispatched_at_ms ?? a.assigned_at_ms ?? 0) - (b.dispatched_at_ms ?? b.assigned_at_ms ?? 0));
      const superseded = new Set(history.map(row => row.replaces_deployment_id).filter(Boolean));
      const current = history.slice().reverse().find(row => !superseded.has(row.id) &&
        !Number.isFinite(row.returned_at_ms) && !/^returned(?: to npc)?$/i.test(String(row.deployment_status||row.status||'').trim()));
      return {...slot, current, history, stage:milestone(current),
        handover:history.some(row => row.replaces_deployment_id || Number.isFinite(row.returned_at_ms))};
    });
    const counts = {
      required:slots.length,
      dispatched:slots.filter(slot => slot.stage>=1).length,
      acknowledged:slots.filter(slot => slot.stage>=2).length,
      arrived:slots.filter(slot => slot.stage>=3).length
    };
    const log = Store.where('ops_actions', row => row.incident_id===inc.id &&
      (row.sudden_rush_id ? row.sudden_rush_id===plan.id :
        (!Number.isFinite(activation)||row.time_ms>=activation)&&(!Number.isFinite(end)||row.time_ms<=end)))
      .sort((a,b) => (b.time_ms||0)-(a.time_ms||0));
    const commander = log.find(row => row.commander)?.commander || plan.commander || inc.report_form?.commander || 'Not recorded';
    return {plan, activation, end, closed, slots, counts, commander};
  }

  function stageFor(slot) {
    const row=slot.current;
    if(!row)return {key:'pending',label:slot.history.length?'Awaiting replacement':'Awaiting dispatch'};
    const status=String(row.deployment_status||row.status||'').trim();
    if(/^engaged$/i.test(status))return {key:'engaged',label:'Engaged'};
    if(slot.stage===3)return {key:'arrived',label:'At scene'};
    if(slot.stage===2)return {key:'acknowledged',label:'Acknowledged'};
    if(slot.stage===1)return {key:'dispatched',label:'Dispatched'};
    return {key:'pending',label:'Awaiting dispatch'};
  }

  function mapUnits(inc) {
    const item=model(inc);
    return new Map((item?.slots||[]).filter(slot=>slot.current?.unit_id).map(slot=>[slot.current.unit_id,stageFor(slot)]));
  }

  function timing(item) {
    if (!Number.isFinite(item.activation)) return ['Not recorded','Not recorded'];
    const date = new Date(item.activation);
    const activation = '<time datetime="'+date.toISOString()+'">'+esc(dateTime.format(date))+'</time>';
    if (item.closed && !Number.isFinite(item.end)) return [activation,'Not recorded'];
    const duration = item.closed ? elapsed(item.activation,item.end) :
      '<span data-sr-elapsed="'+item.activation+'">'+elapsed(item.activation)+'</span>';
    return [activation,duration];
  }

  function stats(counts) {
    return '<dl class="sr-stats">'+[
      ['required','Required',counts.required], ['dispatched','Dispatched',counts.dispatched],
      ['acknowledged','Acknowledged',counts.acknowledged], ['arrived','Arrived',counts.arrived],
      ['shortfall','Still to dispatch',Math.max(0,counts.required-counts.dispatched)]
    ].map(([key,label,n]) => '<div><dt>'+label+'</dt><dd data-sr-count="'+key+'">'+n+'</dd></div>').join('')+'</dl>';
  }

  function overview(inc, item, link) {
    const [activated,duration] = timing(item);
    const {plan,counts} = item;
    let progress='Dispatch in progress';
    if (counts.arrived===counts.required&&counts.required) progress='All required units arrived';
    else if (counts.dispatched===counts.required&&counts.required) progress='Awaiting arrivals';
    return '<div class="sr-overview"><div class="sr-overview-title"><strong>'+esc(plan.type||'Type not recorded')+
      '</strong><span class="sr-status">'+esc(plan.status||'Status not recorded')+'</span></div>'+
      '<dl class="sr-details"><div><dt>Incident</dt><dd>'+esc(Store.incidentLabel(inc))+' · '+esc(inc.type||'Type not recorded')+'</dd></div>'+
      '<div><dt>Activated</dt><dd>'+activated+'</dd></div><div><dt>Elapsed</dt><dd>'+duration+'</dd></div>'+
      '<div><dt>Progress</dt><dd>'+esc(item.closed ? plan.status : progress)+'</dd></div></dl>'+
      stats(counts)+'<div class="sr-overview-actions">'+
      '<span class="sr-command"><span>Ground commander</span><strong class="sr-command-name">'+esc(item.commander)+'</strong></span>'+
      (link?'<button type="button" class="btn sm" data-dash-sr-incident="'+esc(inc.id)+'" data-sr-section="map">Open map</button>':'')+'</div></div>';
  }

  function report(inc) {
    const item = model(inc);
    if (!item) return '';
    return overview(inc,item,false);
  }

  function tick(now) {
    document.querySelectorAll('[data-sr-elapsed]').forEach(node => {
      const value=elapsed(Number(node.dataset.srElapsed),now);
      if(node.textContent!==value)node.textContent=value;
    });
  }

  window.SuddenRush={model,stageFor,mapUnits,overview,report,tick};
})();
