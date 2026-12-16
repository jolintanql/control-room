/* Initial incident assignments for the demonstration roster. */
(function () {
  const assignments = window.DEMO_RESOURCE_ASSIGNMENTS = Object.create(null);
  const incidents = SEED.incidents.filter(incident => incident.id !== 'INC-0423' &&
    incident.reported_at && !/closed|resolved/i.test(incident.status || ''));
  const counts = new Map(incidents.map(incident => [incident.id, 0]));
  SEED.units.forEach(unit => {
    if (counts.has(unit.incident_id)) counts.set(unit.incident_id, counts.get(unit.incident_id) + 1);
  });
  SEED.units.forEach(unit => {
    if (unit.incident_id || !incidents.length || /^(available|official ease)$/i.test(unit.status)) return;
    const ranked = incidents.slice().sort((a,b) =>
      Number(counts.get(a.id) > 0) - Number(counts.get(b.id) > 0) ||
      Number(b.division === unit.division) - Number(a.division === unit.division) ||
      counts.get(a.id) - counts.get(b.id));
    const incident = ranked[0];
    assignments[unit.id] = unit.incident_id = incident.id;
    counts.set(incident.id, counts.get(incident.id) + 1);
  });
})();
