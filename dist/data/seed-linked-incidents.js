/* Fictional cases linked to the Sudden Rush demonstration. */
addSeed('incidents', [
  {
    id: 'INC-0435', master_incident_id: 'INC-0434', demo: true,
    title: 'Obstructed lane following collision', type: 'Traffic obstruction',
    severity: 'High', status: 'Active', division: 'DIV-J',
    place: 'Boon Lay Way, Jurong East', lat: 1.33522, lng: 103.72035,
    reported_at: 'T-16m',
    summary: 'A separate report of an obstructed lane was linked to the main collision. Traffic control remains in progress.'
  },
  {
    id: 'INC-0436', master_incident_id: 'INC-0434', demo: true,
    title: 'Stranded passenger assisted', type: 'Public assistance',
    severity: 'Low', status: 'Closed', division: 'DIV-J',
    place: 'Jurong East', lat: 1.33465, lng: 103.72125,
    reported_at: 'T-14m',
    summary: 'A passenger from the collision received assistance away from the scene. The assistance case is closed.'
  }
]);
