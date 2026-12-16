/* Deployment milestone timers shared by Situation Picture and the Incident Resource Log. */
(function () {
  'use strict';
  const stages = [['Dispatch', 180], ['Ack', 240], ['At scene', 720]];

  function clock(id) {
    return id==='INC-0412'&&window.Manhunt?Manhunt.clock():Date.now();
  }

  function milestones(row) {
    return [row?.dispatched_at_ms??row?.assigned_at_ms, row?.acknowledged_at_ms??row?.ack_at_ms,
      row?.arrived_at_ms??row?.at_scene_at_ms];
  }

  function format(start, end, cutoff, clockTime, target, readyAt) {
    const until = Math.min(clockTime,end,cutoff);
    if(!Number.isFinite(start)||!Number.isFinite(clockTime)||until<start||clockTime<readyAt) return ['—','pending'];
    // An arrival or release with no acknowledgement leaves the acknowledgement time unknown.
    if(cutoff<end&&clockTime>=cutoff) return ['—','pending'];
    const live=clockTime<end;
    const seconds=Math.floor((until-start)/1000);
    const minutes=Math.floor(seconds/60);
    const duration=minutes<60?U.pad(minutes)+':'+U.pad(seconds%60):
      Math.floor(minutes/60)+':'+U.pad(minutes%60)+':'+U.pad(seconds%60);
    return [(live?'+':'')+duration,seconds>=target?'overdue':live?'live':'recorded'];
  }

  function markup(incident, times, terminal, now, layout) {
    const closed=/^(closed|resolved)$/i.test(String(incident.status||'').trim());
    const caseEnd=closed?U.parseT(incident.resolved_at??incident.closed_at):null;
    const limit=Math.min(...[...terminal,caseEnd].filter(Number.isFinite));
    const start=incident.reported_at_ms;
    const table=layout==='table';
    const replay=incident.id==='INC-0412'?' data-response-replay':'';
    let readyAt=-Infinity;
    const cells=stages.map(function([label,target],i){
      const end=Number.isFinite(times[i])?times[i]:Infinity;
      const cutoff=end===Infinity?Math.min(limit,...times.slice(i+1).filter(Number.isFinite)):limit;
      const finish=Math.min(end,cutoff);
      const [value,tone]=closed&&end===Infinity?['—','pending']:format(start,end,cutoff,now,target,readyAt);
      const tooltip=label+' target '+target/60+' min from report'+
        (Number.isFinite(end)&&end<=now&&tone!=='pending'?' · Recorded '+U.hhmmss(end):'');
      const shouldRefresh=Number.isFinite(start)&&!closed&&readyAt!==Infinity&&now<Math.max(readyAt,finish);
      const chip='<span class="response-timing" data-response-tone="'+tone+'" title="'+tooltip+'">'+
        (table?'':'<small>'+label+'</small>')+'<strong'+(shouldRefresh?
          ' data-response-clock="'+[start,end,cutoff,target,readyAt].join(',')+'"':'')+'>'+value+'</strong></span>';
      // Later stages wait until earlier clocks stop, even when the earlier clock is overdue.
      readyAt=Math.max(readyAt,finish);
      return table?'<td'+replay+'>'+chip+'</td>':chip;
    }).join('');
    return table?cells:'<span class="res-timings response-timings'+
      (layout==='summary'?' response-timings-summary':'')+'"'+replay+'>'+cells+'</span>';
  }

  function unit(incident, row, now, layout) {
    return markup(incident,milestones(row),[row?.engagement_ended_at_ms,row?.released_at_ms,row?.returned_at_ms],now,layout);
  }

  function refresh(root) {
    if(!root)return;
    const now=Date.now();
    root.querySelectorAll('[data-response-clock]').forEach(function(node){
      const [start,end,cutoff,target,readyAt]=node.dataset.responseClock.split(',').map(Number);
      const [value,tone]=format(start,end,cutoff,node.closest('[data-response-replay]')?clock('INC-0412'):now,target,readyAt);
      if(node.textContent!==value)node.textContent=value;
      node.parentElement.dataset.responseTone=tone;
    });
  }

  window.ResponseTiming={clock,milestones,unit,summary: (incident,times,now)=>markup(incident,times,[],now,'summary'),refresh};
})();
