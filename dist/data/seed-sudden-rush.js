/* Fictional multi-agency response for the Sudden Rush monitoring demo. */
(function () {
  'use strict';

  const incidentId = 'INC-0434';
  const planId = 'SR-0434';
  const division = 'DIV-J';
  const slots = [
    {number:1, type:'FRC', division, role:'Scene response'},
    {number:2, type:'PATROL', division, role:'Traffic control'},
    {number:3, type:'AMB', division, role:'Casualty assessment'},
    {number:4, type:'FRC', division, role:'Traffic diversion'},
    {number:5, type:'TL', division, role:'Coordination'}
  ];
  addSeed('incidents', [{
    id:incidentId, title:'Multi-vehicle collision on Boon Lay Way', type:'Traffic accident', severity:'Critical',
    status:'Active', lat:1.3349, lng:103.7206, place:'Boon Lay Way, Jurong East', division,
    reported_at:'T-21m', casualty_count:2, has_ops_plan:true, demo:true,
    summary:'Multiple vehicles involved. Sudden Rush was activated after the initial incident report to coordinate scene response, traffic control and casualty assessment.',
    sudden_rush:{id:planId, type:'Traffic incident response', status:'Active', activated_at:'T-18m', slots}
  }]);

  const deployments = [
    {id:'SRD-0434-01', slot_number:1, callsign:'FRC-J91', kind:'frc', status:'Returned to NPC',
      dispatched_at:'T-17m', acknowledged_at:'T-16m', arrived_at:'T-13m', returned_at:'T-6m',
      return_to:'Co-located NPC · Jurong East', lat:1.3339, lng:103.742},
    {id:'SRD-0434-02', slot_number:1, callsign:'FRC-J92', kind:'frc', status:'Arrived',
      replaces_deployment_id:'SRD-0434-01', dispatched_at:'T-8m', acknowledged_at:'T-7m', arrived_at:'T-3m',
      lat:1.3351, lng:103.7208},
    {id:'SRD-0434-03', slot_number:2, callsign:'PATROL-J93', kind:'patrol', status:'Engaged',
      dispatched_at:'T-15m', acknowledged_at:'T-14m', arrived_at:'T-10m', engaged_at:'T-9m', lat:1.3347, lng:103.7202},
    {id:'SRD-0434-04', slot_number:3, callsign:'AMB-J94', kind:'amb', status:'Acknowledged',
      dispatched_at:'T-5m', acknowledged_at:'T-4m', lat:1.3371, lng:103.7244},
    {id:'SRD-0434-05', slot_number:4, callsign:'FRC-J95', kind:'frc', status:'Dispatched',
      dispatched_at:'T-2m', lat:1.3331, lng:103.7250}
  ];

  addSeed('units', deployments.map(row => ({
    id:'U-'+row.callsign, callsign:row.callsign, kind:row.kind, status:row.status,
    lat:row.lat, lng:row.lng, division, incident_id:row.returned_at ? null : incidentId
  })));
  addSeed('deployments', deployments.map(({callsign,kind,status,lat,lng,...row}) => ({
    ...row, incident_id:incidentId, sudden_rush_id:planId, unit_id:'U-'+callsign,
    division, unit_type:kind, deployment_status:status, role:slots[row.slot_number-1].role
  })));
  addSeed('annotations', [
    {id:'SR-0434-RP', incident_id:incidentId, scope:'sit', tool:'rp', label:'RP · Reporting point', color:'#60a5fa',
      geom:{type:'Point',coordinates:[103.72095,1.33535]}},
    {id:'SR-0434-VAA', incident_id:incidentId, scope:'sit', tool:'vaa', label:'VAA · Vehicle assembly area', color:'#38bdb5',
      geom:{type:'Point',coordinates:[103.71968,1.3344]}}
  ]);
  addSeed('ops_actions', [
    {id:'SRO-0434-01', incident_id:incidentId, time:'T-18m', action:'Sudden Rush activated', by:'Watch commander', status:'Active'},
    {id:'SRO-0434-03', incident_id:incidentId, sudden_rush_id:planId, time:'T-18m',
      action:'Ground commander assigned', by:'Control Room', commander:'Insp. Alex Tan', status:'Recorded'},
    {id:'SRO-0434-02', incident_id:incidentId, time:'T-6m', action:'FRC-J91 returned to its co-located NPC. FRC-J92 assigned as replacement for deployment 1.', by:'Control Room', status:'Recorded'}
  ]);
  // Tampines riot demo shown in the Resources panel.
  const tampines=SEED.incidents.find(row=>row.id==='INC-0425');
  if(tampines){
    const planId='SR-0425';
    const slots=[
      {number:1,type:'FRC',division:tampines.division,role:'Scene response'},
      {number:2,type:'FRC',division:tampines.division,role:'Scene support'}
    ];
    tampines.sudden_rush={id:planId,type:'Riot response',status:'Active',activated_at:'T-16m',slots};
    window.DEMO_RUSH_0425=tampines.sudden_rush;
    const resources=[
      {callsign:'FRC-G75',lat:1.35265,lng:103.94185,status:'At scene',acknowledged_at:'T-14m',arrived_at:'T-11m'},
      {callsign:'FRC-G76',lat:1.35055,lng:103.94365,status:'Acknowledged',acknowledged_at:'T-13m'}
    ];
    resources.forEach(({callsign,lat,lng,status,acknowledged_at,arrived_at},index)=>{
      const unitId='U-'+callsign;
      addSeed('units',[{id:unitId,callsign,kind:'frc',status,lat,lng,division:tampines.division,incident_id:tampines.id}]);
      addSeed('deployments',[{id:'SRD-0425-'+(index+1),incident_id:tampines.id,sudden_rush_id:planId,
        unit_id:unitId,slot_number:index+1,division:tampines.division,unit_type:'frc',deployment_status:status,
        role:slots[index].role,dispatched_at:'T-15m',acknowledged_at,arrived_at}]);
    });
    addSeed('annotations',[{id:'SR-0425-RP',incident_id:tampines.id,scope:'sit',tool:'rp',
      label:'RP · Reporting point',color:'#60a5fa',geom:{type:'Point',coordinates:[103.94255,1.35225]}}]);
  }
  const watchCase = SEED.incidents.find(row => row.id==='INC-0424');
  if (!watchCase) return;
  const watchId=watchCase.id, watchPlan='SR-0424', watchDivision=watchCase.division;
  const watchSlots=[
    {number:1,type:'FRC',division:watchDivision,role:'Response'},
    {number:2,type:'ERT',division:watchDivision,role:'Support'},
    {number:3,type:'FRC',division:watchDivision,role:'Support'},
    {number:4,type:'TL',division:watchDivision,role:'Coordination'}
  ];
  watchCase.sudden_rush={id:watchPlan,type:'Incident response',status:'Active',activated_at:'T-13m',slots:watchSlots};
  const watchAssignment={id:'DP-TIMING-U-DEMO-0424',incident_id:watchId,sudden_rush_id:watchPlan,slot_number:1,
    unit_id:'U-DEMO-0424',division:watchDivision,role:'Response',deployment_status:'Engaged',
    dispatched_at:'T-13m',acknowledged_at:'T-12m',arrived_at:'T-8m',engaged_at:'T-7m'};
  window.DEMO_RUSH_0424={plan:watchCase.sudden_rush,assignment:watchAssignment};
  const support=[
    {callsign:'ERT-A94',kind:'ert',slot:2,status:'Acknowledged',lat:1.3052,lng:103.8586,dispatched_at:'T-6m',acknowledged_at:'T-5m'},
    {callsign:'FRC-A95',kind:'frc',slot:3,status:'Dispatched',lat:1.3015,lng:103.8556,dispatched_at:'T-2m'}
  ];
  addSeed('units',support.map(({callsign,kind,status,lat,lng})=>({
    id:'U-'+callsign,callsign,kind,status,lat,lng,division:watchDivision,incident_id:watchId
  })));
  addSeed('deployments',[watchAssignment,...support.map(row=>({
    id:'SRD-0424-0'+row.slot,incident_id:watchId,sudden_rush_id:watchPlan,slot_number:row.slot,
    unit_id:'U-'+row.callsign,division:watchDivision,role:'Support',deployment_status:row.status,
    dispatched_at:row.dispatched_at,acknowledged_at:row.acknowledged_at
  }))]);
  addSeed('annotations',[
    ['rp','RP · Reporting point','#60a5fa',[103.8567,1.3039]],
    ['vaa','VAA · Vehicle assembly area','#38bdb5',[103.8561,1.3027]],
    ['lup','LUP · Link-up point','#a78bfa',[103.8581,1.3040]]
  ].map(([tool,label,color,coordinates])=>({
    id:'SR-0424-'+tool.toUpperCase(),incident_id:watchId,scope:'sit',tool,label,color,geom:{type:'Point',coordinates}
  })));
  addSeed('ops_actions',[{
    id:'SRO-0424-01',incident_id:watchId,sudden_rush_id:watchPlan,time:'T-13m',
    action:'Sudden Rush activated',by:'Watch commander',status:'Active'
  }]);
})();
