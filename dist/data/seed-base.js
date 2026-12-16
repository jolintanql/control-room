/* seed-base.js — first seed file.
   All times are stored as offsets: "T-42m" = 42 minutes ago, "T+3m" = in 3 minutes.
   They are turned into real clock times when the page loads, so the demo always looks current.
   IMPORTANT: later seed files must ADD to these lists with addSeed(), never replace them. */
(function () {
  'use strict';
  var SEED = window.SEED = window.SEED || {};

  // Append rows to a table; skip any id already present. Never replaces a list.
  window.addSeed = function (table, rows) {
    var list = SEED[table] = SEED[table] || [];
    var have = {};
    list.forEach(function (r) { have[r.id] = true; });
    rows.forEach(function (r) { if (!have[r.id]) { list.push(r); have[r.id] = true; } });
  };

  addSeed('divisions', [
    { id: 'DIV-A', code: 'A', name: 'Central', lat: 1.2797, lng: 103.8414 },
    { id: 'DIV-D', code: 'D', name: 'Clementi', expected_resource_types: ['FRC'], lat: 1.3146, lng: 103.7650 },
    { id: 'DIV-E', code: 'E', name: 'Tanglin', lat: 1.3163, lng: 103.8466 },
    { id: 'DIV-F', code: 'F', name: 'Ang Mo Kio', lat: 1.3755, lng: 103.8466 },
    { id: 'DIV-G', code: 'G', name: 'Bedok', lat: 1.3337, lng: 103.9361 },
    { id: 'DIV-J', code: 'J', name: 'Jurong', lat: 1.3496, lng: 103.7155 },
    { id: 'DIV-L', code: 'L', name: 'Woodlands', lat: 1.4374, lng: 103.7880 }
  ]);

  addSeed('incidents', [
    { id: 'INC-0412', title: 'Armed robbery — jewellery shop', type: 'Robbery', severity: 'Critical', status: 'Active',
      lat: 1.30005, lng: 103.85565, place: 'Victoria St, Bugis', division: 'DIV-A', reported_at: 'T-43m',
      summary: 'Lone male entered a jewellery shop with a knife, took display trays and fled on foot towards Rochor Canal. One staff member with a minor cut, treated on scene.',
      poi_id: 'POI-01', weapon: 'Knife (about 20 cm)', injuries: '1 minor (staff), treated on scene' },
    { id: 'INC-0415', title: 'Missing vulnerable person — elderly man', type: 'Missing person', severity: 'High', status: 'Active',
      lat: 1.33480, lng: 103.84905, place: 'Lor 4 Toa Payoh', division: 'DIV-E', reported_at: 'T-2h',
      summary: '78-year-old man with dementia left home on foot early this morning. No phone. Family last saw him near the void deck.',
      poi_id: 'POI-02', weapon: 'None', injuries: 'None known' },
    { id: 'INC-0419', hashtags: ['PERSONINJURED'], title: 'Hit-and-run — pedestrian struck', type: 'Traffic', severity: 'Critical', status: 'Active',
      lat: 1.34040, lng: 103.70900, place: 'Jurong West Ave 1', division: 'DIV-J', reported_at: 'T-26m',
      sudden_rush_requirements: { 'DIV-J': 3 },
      summary: 'Pedestrian struck at crossing. Vehicle did not stop, last seen heading east on Jurong West Ave 1. Victim conveyed to NTFGH.',
      voi: { plate: 'SLK 4821 D', desc: 'White MPV, dented front left bumper' }, weapon: 'Vehicle', injuries: '1 serious (conveyed)' },
    { id: 'INC-0421', title: 'Unattended bag near MRT exit', type: 'Suspicious item', severity: 'High', status: 'Active',
      lat: 1.28390, lng: 103.85150, place: 'Raffles Place MRT, Exit H', division: 'DIV-A', reported_at: 'T-14m',
      summary: 'Black duffel bag left at exit H for over 20 minutes. Area being cleared while specialist team attends.',
      weapon: 'Unknown', injuries: 'None' },
    { id: 'INC-0417', title: 'Fight outside bar', type: 'Affray', severity: 'High', status: 'Closed',
      lat: 1.28900, lng: 103.84650, place: 'Clarke Quay', division: 'DIV-A', reported_at: 'T-3h',
      summary: 'Three men fighting. Parties separated, two arrested. Case closed at scene.', weapon: 'None', injuries: '2 minor' },
    { id: 'INC-0408', title: 'Dispute between neighbours', type: 'Dispute', severity: 'Medium', status: 'Active',
      lat: 1.31480, lng: 103.88340, place: 'Lor 23 Geylang', division: 'DIV-G', reported_at: 'T-55m',
      summary: 'Shouting and banging on doors reported.' },
    { id: 'INC-0410', title: 'Shop theft — detained by guard', type: 'Theft', severity: 'Medium', status: 'Active',
      lat: 1.30400, lng: 103.83190, place: 'Orchard Rd', division: 'DIV-E', reported_at: 'T-38m',
      summary: 'Security has detained a woman for shop theft. Waiting for officers.' },
    { id: 'INC-0414', title: 'Noise complaint', type: 'Nuisance', severity: 'Low', status: 'Pending',
      lat: 1.34950, lng: 103.94570, place: 'Tampines St 81', division: 'DIV-G', reported_at: 'T-20m',
      summary: 'Loud renovation outside permitted hours.' },
    { id: 'INC-0416', hashtags: ['LANECLOSURE'], title: 'Minor collision, no injuries', type: 'Traffic', severity: 'Medium', status: 'Active',
      lat: 1.33190, lng: 103.86010, place: 'PIE near Toa Payoh exit', division: 'DIV-E', reported_at: 'T-17m',
      summary: 'Two cars, left lane blocked.' },
    { id: 'INC-0418', title: 'Scam victim walk-in', type: 'Scam', severity: 'Medium', status: 'Pending',
      lat: 1.36950, lng: 103.84950, place: 'Ang Mo Kio Ave 3', division: 'DIV-F', reported_at: 'T-1h',
      summary: 'Victim reports losing savings in a job scam. Needs statement taken.' },
    { id: 'INC-0420', title: 'Lost property', type: 'Lost property', severity: 'Low', status: 'Pending',
      lat: 1.43650, lng: 103.78620, place: 'Woodlands Ave 2', division: 'DIV-L', reported_at: 'T-40m',
      summary: 'Wallet handed in at shopping mall counter.' }
  ]);

  addSeed('units', [
    { id: 'U-FRCA1', callsign: 'FRC-A1', kind: 'frc', status: 'On scene', lat: 1.30030, lng: 103.85540, incident_id: 'INC-0412', division: 'DIV-A', crew: 'SSgt Lim W. / Sgt Nurul H.' },
    { id: 'U-C12', callsign: 'C-12', kind: 'patrol', status: 'On scene', lat: 1.29985, lng: 103.85610, incident_id: 'INC-0412', division: 'DIV-A', crew: 'Sgt Rajesh K. / Cpl Ong' },
    { id: 'U-K92', callsign: 'K9-2', kind: 'k9', status: 'Searching', lat: 1.31020, lng: 103.86120, incident_id: 'INC-0412', division: 'DIV-A', crew: 'Sgt Farid + dog "Rex"' },
    { id: 'U-MB07', callsign: 'MB-07', kind: 'bike', status: 'Searching', lat: 1.31240, lng: 103.86290, incident_id: 'INC-0412', division: 'DIV-A', crew: 'Cpl Teo' },
    { id: 'U-FA3', callsign: 'F-A3', kind: 'foot', status: 'Cordon', lat: 1.30060, lng: 103.85500, incident_id: 'INC-0412', division: 'DIV-A', crew: 'Cpl Siti / PC Daniel' },
    { id: 'U-C31', callsign: 'C-31', kind: 'patrol', status: 'Searching', lat: 1.33620, lng: 103.84770, incident_id: 'INC-0415', division: 'DIV-E', crew: 'Sgt Wong / Cpl Mei' },
    { id: 'U-FE2', callsign: 'F-E2', kind: 'foot', status: 'Searching', lat: 1.33270, lng: 103.84720, incident_id: 'INC-0415', division: 'DIV-E', crew: 'PC Arif' },
    { id: 'U-K94', callsign: 'K9-4', kind: 'k9', status: 'En route', lat: 1.32550, lng: 103.84300, incident_id: 'INC-0415', division: 'DIV-E', crew: 'Sgt Kumar + dog "Bella"' },
    { id: 'U-C51', callsign: 'C-51', kind: 'patrol', status: 'On scene', lat: 1.34020, lng: 103.70930, incident_id: 'INC-0419', division: 'DIV-J', crew: 'SSgt Chua / Cpl Yusof' },
    { id: 'U-FRCJ1', callsign: 'FRC-J1', kind: 'frc', status: 'Pursuit check', lat: 1.33720, lng: 103.72100, incident_id: 'INC-0419', division: 'DIV-J', crew: 'Sgt Tan B. / Cpl Lee' },
    { id: 'U-FRCA2', callsign: 'FRC-A2', kind: 'frc', status: 'On scene', lat: 1.28410, lng: 103.85120, incident_id: 'INC-0421', division: 'DIV-A', crew: 'SSgt Goh / Sgt Ali' },
    { id: 'U-C14', callsign: 'C-14', kind: 'patrol', status: 'Cordon', lat: 1.28350, lng: 103.85190, incident_id: 'INC-0421', division: 'DIV-A', crew: 'Sgt Chen / Cpl Priya' },
    { id: 'U-C22', callsign: 'C-22', kind: 'patrol', status: 'En route', lat: 1.31250, lng: 103.87800, incident_id: 'INC-0408', division: 'DIV-G', crew: 'Sgt Ho' },
    { id: 'U-C18', callsign: 'C-18', kind: 'patrol', status: 'On scene', lat: 1.30420, lng: 103.83210, incident_id: 'INC-0410', division: 'DIV-E', crew: 'Cpl Ng' },
    { id: 'U-C41', callsign: 'C-41', kind: 'patrol', status: 'Available', lat: 1.35310, lng: 103.94040, incident_id: null, division: 'DIV-G', crew: 'Sgt Lau' },
    { id: 'U-C61', callsign: 'C-61', kind: 'patrol', status: 'Available', lat: 1.43120, lng: 103.77990, incident_id: null, division: 'DIV-L', crew: 'Sgt Pillai' },
    { id: 'U-FRCG1', callsign: 'FRC-G1', kind: 'frc', status: 'Available', lat: 1.32400, lng: 103.92950, incident_id: null, division: 'DIV-G', crew: 'SSgt Koh' },
    { id: 'U-K91', callsign: 'K9-1', kind: 'k9', status: 'Available', lat: 1.37200, lng: 103.84800, incident_id: null, division: 'DIV-F', crew: 'Sgt Halim + dog "Max"' },
    { id: 'U-MB11', callsign: 'MB-11', kind: 'bike', status: 'Available', lat: 1.33300, lng: 103.74300, incident_id: null, division: 'DIV-J', crew: 'Cpl Ravi' }
  ]);

  // Body cameras. INC-0421 deliberately has NONE — its list must stay empty.
  // 'clip' is real generated footage; if it fails to load the poster still is shown instead.
  addSeed('bodycams', [
    { id: 'BWC-2041', unit_id: 'U-FRCA1', incident_id: 'INC-0412', officer: 'SSgt Lim W.', status: 'Live', started_at: 'T-38m', duration_s: 2280, lat: 1.30030, lng: 103.85540, scene: 'shopfront', clip: 'assets/cams/bwc-shop.mp4', still: 'assets/cams/bwc-shop.jpg' },
    { id: 'BWC-2042', unit_id: 'U-FRCA1', incident_id: 'INC-0412', officer: 'Sgt Nurul H.', status: 'Live', started_at: 'T-38m', duration_s: 2280, lat: 1.30020, lng: 103.85530, scene: 'interior', clip: 'assets/cams/bwc-shop.mp4', still: 'assets/cams/bwc-shop.jpg' },
    { id: 'BWC-1187', unit_id: 'U-C12', incident_id: 'INC-0412', officer: 'Sgt Rajesh K.', status: 'Recorded', started_at: 'T-36m', duration_s: 1140, lat: 1.29985, lng: 103.85610, scene: 'street', clip: 'assets/cams/bwc-street.mp4', still: 'assets/cams/bwc-street.jpg' },
    { id: 'BWC-3305', unit_id: 'U-K92', incident_id: 'INC-0412', officer: 'Sgt Farid', status: 'Live', started_at: 'T-24m', duration_s: 1440, lat: 1.31020, lng: 103.86120, scene: 'canal', clip: 'assets/cams/bwc-street.mp4', still: 'assets/cams/bwc-street.jpg' },
    { id: 'BWC-0912', unit_id: 'U-FA3', incident_id: 'INC-0412', officer: 'Cpl Siti', status: 'Offline', started_at: 'T-35m', duration_s: 600, lat: 1.30060, lng: 103.85500, scene: 'street', clip: null, still: 'assets/cams/bwc-street.jpg' },
    { id: 'BWC-1550', unit_id: 'U-C31', incident_id: 'INC-0415', officer: 'Sgt Wong', status: 'Live', started_at: 'T-1h', duration_s: 3600, lat: 1.33620, lng: 103.84770, scene: 'voiddeck', clip: 'assets/cams/bwc-voiddeck.mp4', still: 'assets/cams/bwc-voiddeck.jpg' },
    { id: 'BWC-1551', unit_id: 'U-C31', incident_id: 'INC-0415', officer: 'Cpl Mei', status: 'Recorded', started_at: 'T-58m', duration_s: 1500, lat: 1.33610, lng: 103.84760, scene: 'street', clip: 'assets/cams/bwc-voiddeck.mp4', still: 'assets/cams/bwc-voiddeck.jpg' },
    { id: 'BWC-1720', unit_id: 'U-C51', incident_id: 'INC-0419', officer: 'SSgt Chua', status: 'Live', started_at: 'T-20m', duration_s: 1200, lat: 1.34020, lng: 103.70930, scene: 'road', clip: 'assets/cams/bwc-road.mp4', still: 'assets/cams/bwc-road.jpg' },
    { id: 'BWC-1302', unit_id: 'U-C18', incident_id: 'INC-0410', officer: 'Cpl Ng', status: 'Live', started_at: 'T-30m', duration_s: 1800, lat: 1.30420, lng: 103.83210, scene: 'interior', clip: 'assets/cams/bwc-shop.mp4', still: 'assets/cams/bwc-shop.jpg' }
  ]);

  addSeed('caller_profiles', [
    { id: 'CP-01', label: 'Shop staff (victim)', language: 'English / Mandarin', callback: 'Yes', reliability: 'High' },
    { id: 'CP-02', label: 'Passer-by', language: 'English', callback: 'Yes', reliability: 'Medium' },
    { id: 'CP-03', label: 'Bus captain', language: 'Malay / English', callback: 'Via operator', reliability: 'High' },
    { id: 'CP-04', label: 'Resident, Kallang Bahru', language: 'Mandarin', callback: 'Yes', reliability: 'Medium' },
    { id: 'CP-05', label: 'Daughter of missing man', language: 'English / Hokkien', callback: 'Yes', reliability: 'High' },
    { id: 'CP-06', label: 'Hawker stall owner', language: 'Mandarin', callback: 'No', reliability: 'Medium' },
    { id: 'CP-07', label: 'Driver behind vehicle', language: 'English', callback: 'Yes', reliability: 'High' },
    { id: 'CP-08', label: 'Station staff', language: 'English', callback: 'Yes', reliability: 'High' },
    { id: 'CP-09', label: 'Anonymous', language: 'English', callback: 'No', reliability: 'Low' }
  ]);

  addSeed('calls', [
    { id: 'CALL-5101', incident_id: 'INC-0412', caller_profile_id: 'CP-01', lat: 1.30008, lng: 103.85570, time: 'T-43m', duration_s: 212, text: 'Man with knife took jewellery, ran out towards the canal.' },
    { id: 'CALL-5102', incident_id: 'INC-0412', caller_profile_id: 'CP-02', lat: 1.30210, lng: 103.85720, time: 'T-41m', duration_s: 95, text: 'Saw a man in grey hoodie running past Rochor Rd holding a bag.' },
    { id: 'CALL-5104', incident_id: 'INC-0412', caller_profile_id: 'CP-03', lat: 1.30880, lng: 103.85950, time: 'T-31m', duration_s: 70, text: 'Man matching description crossed in front of my bus at Jalan Besar.' },
    { id: 'CALL-5107', incident_id: 'INC-0412', caller_profile_id: 'CP-04', lat: 1.31640, lng: 103.86440, time: 'T-15m', duration_s: 140, text: 'Man changed into black T-shirt behind block 7, walking north.' },
    { id: 'CALL-5103', incident_id: 'INC-0415', caller_profile_id: 'CP-05', lat: 1.33480, lng: 103.84905, time: 'T-2h', duration_s: 300, text: 'My father has dementia and left home, wearing blue singlet and slippers.' },
    { id: 'CALL-5106', incident_id: 'INC-0415', caller_profile_id: 'CP-06', lat: 1.33240, lng: 103.84720, time: 'T-48m', duration_s: 60, text: 'Old man sat at my stall about an hour ago, looked confused.' },
    { id: 'CALL-5108', incident_id: 'INC-0419', caller_profile_id: 'CP-07', lat: 1.34060, lng: 103.70860, time: 'T-26m', duration_s: 180, text: 'White MPV hit a man at the crossing and drove off east.' },
    { id: 'CALL-5109', incident_id: 'INC-0419', caller_profile_id: 'CP-09', lat: 1.33900, lng: 103.71500, time: 'T-22m', duration_s: 40, text: 'White van speeding, front bumper damaged.' },
    { id: 'CALL-5110', incident_id: 'INC-0421', caller_profile_id: 'CP-08', lat: 1.28380, lng: 103.85160, time: 'T-14m', duration_s: 120, text: 'Black bag left at exit H, nobody claimed it.' },
    { id: 'CALL-5111', incident_id: 'INC-0408', caller_profile_id: 'CP-09', lat: 1.31490, lng: 103.88330, time: 'T-55m', duration_s: 90, text: 'Neighbours shouting, sounds like fighting.' },
    { id: 'CALL-5112', incident_id: 'INC-0416', caller_profile_id: 'CP-02', lat: 1.33180, lng: 103.86000, time: 'T-17m', duration_s: 50, text: 'Two cars collided, no one hurt.' },
    { id: 'CALL-5113', incident_id: 'INC-0414', caller_profile_id: 'CP-09', lat: 1.34950, lng: 103.94570, time: 'T-20m', duration_s: 35, text: 'Drilling noise at night.' }
  ]);

  addSeed('traffic_cameras', [
    { id: 'TC-1701', name: 'Rochor Rd / Victoria St', lat: 1.30120, lng: 103.85480, road: 'Rochor Rd', dir: 'NE', status: 'Online', incident_ids: ['INC-0412'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-1709', name: 'Jalan Besar / Lavender St', lat: 1.31150, lng: 103.86070, road: 'Jalan Besar', dir: 'N', status: 'Online', incident_ids: ['INC-0412'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-1712', name: 'Bendemeer Rd / Kallang Bahru', lat: 1.31700, lng: 103.86300, road: 'Bendemeer Rd', dir: 'N', status: 'Online', incident_ids: ['INC-0412'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-5302', name: 'Jurong West Ave 1 / Boon Lay Way', lat: 1.34150, lng: 103.71400, road: 'Jurong West Ave 1', dir: 'E', status: 'Online', incident_ids: ['INC-0419'], watch: true, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-5308', name: 'Boon Lay Way / Jurong East St 13', lat: 1.33800, lng: 103.72500, road: 'Boon Lay Way', dir: 'E', status: 'Online', incident_ids: ['INC-0419'], watch: true, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-5311', name: 'AYE entry, Jurong Town Hall', lat: 1.33000, lng: 103.73800, road: 'AYE', dir: 'E', status: 'Degraded', incident_ids: ['INC-0419'], watch: true, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-4702', name: 'PIE / Kim Keat Link', lat: 1.33250, lng: 103.85800, road: 'PIE', dir: 'E', status: 'Online', incident_ids: ['INC-0416'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-4001', name: 'Lor 4 Toa Payoh / Braddell Rd', lat: 1.33860, lng: 103.84850, road: 'Braddell Rd', dir: 'W', status: 'Online', incident_ids: ['INC-0415'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-1102', name: 'Raffles Quay / Cecil St', lat: 1.28320, lng: 103.85000, road: 'Raffles Quay', dir: 'S', status: 'Online', incident_ids: ['INC-0421'], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-2201', name: 'ECP / Fort Rd', lat: 1.29800, lng: 103.89000, road: 'ECP', dir: 'E', status: 'Online', incident_ids: [], watch: false, clip: 'assets/cams/road-day.mp4', still: 'assets/cams/road-day.jpg' },
    { id: 'TC-6601', name: 'BKE / Woodlands Ave 3', lat: 1.42400, lng: 103.77300, road: 'BKE', dir: 'N', status: 'Offline', incident_ids: [], watch: false, clip: null, still: null }
  ]);
})();
