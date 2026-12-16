/* Timings for bundled demo deployments. Omit stages the demo unit has yet to reach. */
(function () {
  'use strict';
  const timings = {
    'DP-01':['17:03:20','17:06:00','17:17:00'],
    'DP-02':['17:03:35','17:06:15','17:17:00'],
    'DP-04':['17:11:30','17:14:30','17:17:00'],
    'DP-05':['17:03:45','17:05:00','17:17:00'],
    'DP-06':['T-59m','T-54m'],
    'DP-07':['T-54m','T-49m'],
    'DP-08':['T-7m'],
    'DP-09':['T-24m','T-19m'],
    'DP-10':['T-23m'],
    'DP-11':['T-12m','T-8m'],
    'DP-12':['T-12m','T-7m'],
    'DP-SAMPLE-ERT-D80':['T-30m'],
    'DP-SAMPLE-TL-F80':['T-32m','T-26m'],
    'DP-SAMPLE-ERT-A80':['T-10m','T-6m'],
    'SRD-0434-01':['T-16m','T-12m','T-6m'],
    'SRD-0434-02':['T-7m','T-2.5m'],
    'SRD-0434-03':['T-14m','T-9m'],
    'SRD-0434-04':['T-4m'],
    'SRD-0434-05':[]
  };
  function demoDate(time) {
    return time&&time.includes(':')?'2026-10-09T'+time+'+08:00':time;
  }
  SEED.deployments.forEach(function(row){
    const timing=timings[row.id];
    if(!timing)return;
    const [ack,eng,end]=timing.map(demoDate);
    const patch={acknowledged_at:ack??null};
    if(eng){
      patch.engaged_at=eng;
      if(!row.arrived_at&&!row.at_scene_at)patch.arrived_at=eng;
    }
    if(end)patch.engagement_ended_at=end;
    Object.assign(row,patch);
    if(window.SCENARIO_ROWS?.[row.id])Object.assign(SCENARIO_ROWS[row.id],patch);
  });

  [
    ['U-C22','INC-0408','T-36m','T-37m'],
    ['U-C18','INC-0410','T-36m','T-37m','T-31m'],
    ['U-DEMO-0422','INC-0422','T-6m','T-7m','T-3m'],
    ['U-DEMO-0424','INC-0424','T-12m','T-13m','T-7m'],
    ['U-DEMO-0425','INC-0425','T-15m','T-16m'],
    ['U-DEMO-0426','INC-0426','T-18m','T-19m','T-12m'],
    ['U-DEMO-0427','INC-0427','T-11m','T-12m'],
    ['U-DEMO-0428','INC-0428','T-25m','T-26m','T-19m'],
    ['U-DEMO-0429','INC-0429',null,'T-1m']
  ].forEach(function([unit,incident,ack,dis,eng]){
    addSeed('deployments',[{
      id:'DP-TIMING-'+unit, unit_id:unit, incident_id:incident,
      acknowledged_at:ack, dispatched_at:dis, arrived_at:eng??null, engaged_at:eng??null,
      deployment_status:eng?'Engaged':'Dispatched'
    }]);
  });
})();
