/* Demo response times for non-urgent incidents, measured from the incident report. */
(function () {
  'use strict';

  const incidents = new Map(SEED.incidents.map(incident => [incident.id,incident]));
  const demoDispatchTimes = window.DEMO_DISPATCH_TIMES = Object.create(null);
  const revision = 'non-urgent-dispatch-v1';
  const reportClock = U.parseT('T+0s');

  function afterReport(incident,seconds) {
    const timestamp = U.parseT(incident.reported_at) + seconds*1000;
    if(/^T[+-]/.test(incident.reported_at)){
      const offset = (timestamp-reportClock)/1000;
      return 'T'+(offset>=0?'+':'-')+Math.abs(offset)+'s';
    }
    return new Date(timestamp).toISOString();
  }

  const delays = {'INC-0410':78,'INC-0418':103,'INC-0420':121,'INC-0430':143};
  // Retain a few late dispatches as examples in the demo.
  SEED.deployments.forEach((row,index) => {
    const incident = incidents.get(row.incident_id);
    if (!incident || !row.dispatched_at || index % 6 === 5 || delays[incident.id]) return;
    const seconds = 65 + (index * 17) % 100;
    const dispatch = afterReport(incident,seconds);
    if (!(U.parseT(row.dispatched_at) > U.parseT(dispatch))) return;
    const patch = {dispatched_at:dispatch,dispatch_timing_seed_revision:'demo-dispatch-v2'};
    demoDispatchTimes[row.id] = {incidentId:incident.id,patch};
    Object.assign(row,patch);
  });
  Object.entries(delays).forEach(([id,seconds]) => {
    const incident = incidents.get(id);
    SEED.deployments.filter(row => row.incident_id===id).forEach((row,index) => {
      const dispatch = afterReport(incident,seconds+index*8);
      const existing = U.parseT(row.dispatched_at??row.assigned_at);
      if(Number.isFinite(existing)&&existing<=U.parseT(dispatch))return;
      const patch = {dispatched_at:dispatch,dispatch_timing_seed_revision:revision};
      demoDispatchTimes[row.id]={incidentId:id,patch};
      Object.assign(row,patch);
    });
  });

  [
    ['INC-0414','PATROL-G281','patrol',65],
    ['INC-0416','FRC-E281','frc',92],
    ['INC-0431','FOOT-L281','foot',115],
    ['INC-0432','PATROL-G282','patrol',153]
  ].forEach(([id,callsign,kind,seconds]) => {
    const incident = incidents.get(id), unitId = 'U-NON-URGENT-DEMO-'+callsign;
    addSeed('units',[{
      id:unitId, callsign, kind, crew:'Sample crew', status:'At scene',
      division:incident.division, incident_id:id, lat:incident.lat, lng:incident.lng
    }]);
    addSeed('deployments',[{
      id:'DP-NON-URGENT-DEMO-'+callsign, unit_id:unitId, incident_id:id,
      division:incident.division, deployment_status:'At scene',
      dispatched_at:afterReport(incident,seconds), acknowledged_at:afterReport(incident,seconds+22),
      arrived_at:afterReport(incident,seconds+170)
    }]);
  });
})();
