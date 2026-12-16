/* Fictional unit status examples across the seven divisions. */
(function () {
  'use strict';

  const stageTypes = ['frc','tl','ert','irt','patrol','foot','bike'];
  const statuses = ['Dispatched','Acknowledged','At scene','Official Ease'];
  const units = [], deployments = [];
  const now = U.parseT('T+0s');

  SEED.divisions.forEach((division,index) => {
    const incident = SEED.incidents.find(row =>
      row.division === division.id && row.id !== 'INC-0423' && !row.demo_scenario &&
      !row.sudden_rush && !/^(closed|resolved)$/i.test(row.status) &&
      Number.isFinite(U.parseT(row.reported_at)) && U.parseT(row.reported_at) < now);
    const elapsed = incident ? now - U.parseT(incident.reported_at) : 0;

    statuses.forEach((status,stage) => {
      const kind = stageTypes[(index+stage)%stageTypes.length];
      const callsign = kind.toUpperCase()+'-'+division.code+(251+stage);
      const activeIncident = stage < 3 ? incident : null;
      const point = activeIncident || division;
      const id = 'U-STATUS-DEMO-'+callsign;
      units.push({
        id, callsign, kind, status, division:division.id,
        incident_id:activeIncident?.id||null,
        lat:point.lat+(stage+1)*0.0004, lng:point.lng-(stage+1)*0.0004,
        crew:'Sample crew'
      });

      if(!activeIncident)return;
      const at = fraction => new Date(now-elapsed*fraction).toISOString();
      deployments.push({
        id:'DP-STATUS-DEMO-'+callsign, unit_id:id, incident_id:activeIncident.id, division:division.id,
        deployment_status:status, dispatched_at:at(0.8),
        acknowledged_at:stage>=1?at(0.7):null,
        arrived_at:stage===2?at(0.55):null
      });
    });
  });

  addSeed('units',units);
  addSeed('deployments',deployments);
})();
