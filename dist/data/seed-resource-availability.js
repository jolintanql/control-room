/* Fictional roster for the IWG and SMO resource availability demo. */
(function () {
  'use strict';

  var availableByDivision = {
    A: { frc: 3, tl: 1, ert: 1, irt: 2, bike: 1, foot: 1, k9: 1, patrol: 2 },
    D: { frc: 2, tl: 1, irt: 1, foot: 1, patrol: 1 },
    E: { frc: 2, tl: 1, ert: 1, irt: 1, bike: 1, patrol: 2 },
    F: { frc: 2, ert: 1, irt: 2, foot: 1, patrol: 2 },
    G: { frc: 1, tl: 1, ert: 1, irt: 1, bike: 1, foot: 1, k9: 1 },
    J: { frc: 2, tl: 1, ert: 1, foot: 1, patrol: 2 },
    L: { frc: 2, tl: 1, ert: 1, irt: 1, bike: 1, foot: 1, k9: 1 }
  };
  var divisions = new Map(SEED.divisions.map(function (division) { return [division.code, division]; }));
  var incidents = new Map(SEED.incidents.map(function (incident) { return [incident.id, incident]; }));
  var units = [];
  var deployments = [];

  function unit(code, kind, number, status, point, incidentId) {
    var callsign = kind.toUpperCase() + '-' + code + number;
    return {
      id: 'U-SAMPLE-' + callsign,
      callsign: callsign,
      kind: kind,
      status: status,
      division: divisions.get(code).id,
      incident_id: incidentId,
      lat: point.lat,
      lng: point.lng,
      crew: 'Sample crew'
    };
  }

  Object.entries(availableByDivision).forEach(function ([code, counts]) {
    var division = divisions.get(code);
    var index = 0;
    Object.entries(counts).forEach(function ([kind, count]) {
      for (var number = 1; number <= count; number++, index++) {
        var point = {
          lat: division.lat + (Math.floor(index / 4) - 1) * 0.0018,
          lng: division.lng + ((index % 4) - 1.5) * 0.0022
        };
        // Use a distinct number range so callsigns are easy to tell apart from existing units.
        units.push(unit(code, kind, 70 + number, 'Available', point, null));
      }
    });
  });

  [
    { code: 'D', kind: 'ert', incident: 'INC-0410', status: 'En route', dispatch: 'T-31m', ack: 'T-30m' },
    { code: 'F', kind: 'tl', incident: 'INC-0415', status: 'On scene', dispatch: 'T-33m', ack: 'T-32m', arrival: 'T-27m', engaged: 'T-26m' },
    { code: 'A', kind: 'ert', incident: 'INC-0421', status: 'On scene', dispatch: 'T-11m', ack: 'T-10m', arrival: 'T-7m', engaged: 'T-6m' }
  ].forEach(function (assignment) {
    var incident = incidents.get(assignment.incident);
    if (!incident) return;
    var point = { lat: incident.lat + 0.0006, lng: incident.lng - 0.0008 };
    var respondingUnit = unit(assignment.code, assignment.kind, 80, assignment.status, point, incident.id);
    units.push(respondingUnit);
    deployments.push({
      id: 'DP-SAMPLE-' + respondingUnit.callsign,
      incident_id: incident.id,
      unit_id: respondingUnit.id,
      division: respondingUnit.division,
      dispatched_at: assignment.dispatch,
      acknowledged_at: assignment.ack,
      arrived_at: assignment.arrival ?? null,
      engaged_at: assignment.engaged ?? null,
      deployment_status: assignment.engaged ? 'Engaged' : 'En route'
    });
  });

  units.push(unit('J', 'irt', 80, 'Non-incident duties', divisions.get('J'), null));

  addSeed('units', units);
  addSeed('deployments', deployments);
})();
