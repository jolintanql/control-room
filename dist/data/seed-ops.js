/* seed-ops.js — second seed file. ADDS to the lists from seed-base.js via addSeed(). Never replaces. */
(function () {
  'use strict';

  // ---------- Persons of interest ----------
  addSeed('pois', [
    { id: 'POI-01', incident_id: 'INC-0412', name: 'Unknown male ("Bugis suspect")', role: 'Suspect',
      pic_no: 'PI/2026/0412/01', added_by: 'SSgt Lim W.', rank: 'SSgt', unit_id: 'U-FRCA1',
      pv_capture: 'T-46m', ic_capture: null, custody: 'Not in custody — suspect at large',
      remarks: ['Identified from shop CCTV, seconds after the offence.', 'Clothing changed at Kallang Bahru; face, scar and limp remain the reliable features.', 'Associate known at block 65 Kallang Bahru — address being checked.', 'Do not approach alone. Knife not recovered.'],
      age: 'About 25–35', height: 'About 1.75 m', build: 'Slim',
      features: ['Short black hair, side part', 'Thin moustache', 'Small scar above left eyebrow', 'Tattoo on right forearm — dark band', 'Walks with slight limp, right leg'],
      clothing: ['Grey hoodie (seen first)', 'Changed to black T-shirt (CALL-5107)', 'Dark jeans', 'White sneakers', 'Carrying blue tote bag'],
      caution: 'Armed with knife at time of offence. Do not approach alone.' },
    { id: 'POI-02', incident_id: 'INC-0415', name: 'Tan Ah Kow (missing)', role: 'Missing person',
      pic_no: 'PI/2026/0415/01', added_by: 'Sgt Wong', rank: 'Sgt', unit_id: 'U-C31',
      pv_capture: null, ic_capture: 'T-1h50m', custody: 'Not applicable — missing person',
      remarks: ['Reported missing by his daughter; has dementia, no phone.', 'Family photo from 2025 supplied by the daughter at the counter.', 'Speaks Hokkien and Mandarin. Hearing aid in the left ear.', 'Search grid covers Lor 1 to Lor 8.'],
      age: '78', height: 'About 1.62 m', build: 'Thin, stooped',
      features: ['White hair, thin on top', 'Large mole on right cheek', 'Hearing aid, left ear', 'Walks slowly with shuffling steps'],
      clothing: ['Blue singlet', 'Grey shorts', 'Brown slippers'],
      caution: 'Has dementia. May be frightened. Speak slowly, Hokkien preferred.' }
  ]);

  // Sightings. motion:false = a report that is not a sighting of movement (e.g. a photo being enlarged).
  addSeed('sightings', [
    { id: 'S-01', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.30005, lng: 103.85565, time: 'T-43m', source: 'CALL-5101 (victim)', motion: true, note: 'Left shop on foot' },
    { id: 'S-02', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.30210, lng: 103.85720, time: 'T-41m', source: 'CALL-5102 (passer-by)', motion: true, note: 'Running past Rochor Rd' },
    { id: 'S-03', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.30120, lng: 103.85480, time: 'T-39m', source: 'TC-1701 still enlarged', motion: false, note: 'Photo from camera enlarged — not a new sighting' },
    { id: 'S-04', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.30880, lng: 103.85950, time: 'T-31m', source: 'CALL-5104 (bus captain)', motion: true, note: 'Crossed at Jalan Besar' },
    { id: 'S-05', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.31150, lng: 103.86070, time: 'T-27m', source: 'TC-1709 camera', motion: true, note: 'Seen on camera walking north' },
    { id: 'S-06', poi_id: 'POI-01', incident_id: 'INC-0412', lat: 1.31640, lng: 103.86440, time: 'T-15m', source: 'CALL-5107 (resident)', motion: true, note: 'Changed clothes behind block 7' },
    { id: 'S-11', poi_id: 'POI-02', incident_id: 'INC-0415', lat: 1.33480, lng: 103.84905, time: 'T-2h', source: 'Family', motion: true, note: 'Left home' },
    { id: 'S-12', poi_id: 'POI-02', incident_id: 'INC-0415', lat: 1.33240, lng: 103.84720, time: 'T-48m', source: 'CALL-5106 (hawker)', motion: true, note: 'Sat at stall' },
    { id: 'S-13', poi_id: 'POI-02', incident_id: 'INC-0415', lat: 1.33240, lng: 103.84720, time: 'T-40m', source: 'Stall CCTV still enlarged', motion: false, note: 'Still enlarged — not a new sighting' },
    { id: 'S-14', poi_id: 'POI-02', incident_id: 'INC-0415', lat: 1.33050, lng: 103.84560, time: 'T-22m', source: 'BWC-1550 (Sgt Wong)', motion: true, note: 'Possible — man in blue singlet, far away' }
  ]);

  addSeed('poi_potential', [
    { id: 'PP-01', poi_id: 'POI-01', label: 'Kallang Bahru flats, blocks 60–70', lat: 1.31900, lng: 103.86650, confidence: 'HIGH', reason: 'Last sighting heading this way; known address of associate.' },
    { id: 'PP-02', poi_id: 'POI-01', label: 'Boon Keng MRT', lat: 1.31960, lng: 103.86170, confidence: 'MEDIUM', reason: 'Closest train station to last sighting.' },
    { id: 'PP-03', poi_id: 'POI-01', label: 'Pawn shops, Geylang Lor 9–15', lat: 1.31220, lng: 103.87580, confidence: 'LOW', reason: 'Could try to sell jewellery; no direct link.' },
    { id: 'PP-11', poi_id: 'POI-02', label: 'Toa Payoh Hub / bus interchange', lat: 1.33270, lng: 103.84720, confidence: 'HIGH', reason: 'Family says he used to take buses here daily.' },
    { id: 'PP-12', poi_id: 'POI-02', label: 'Old workplace, Kim Keat Ave', lat: 1.32930, lng: 103.85480, confidence: 'MEDIUM', reason: 'Worked there for 30 years.' },
    { id: 'PP-13', poi_id: 'POI-02', label: 'Temple, Lor 7', lat: 1.33620, lng: 103.85390, confidence: 'LOW', reason: 'Visited on festivals.' }
  ]);

  // Photos. clarity: High / Medium / Low. The CLEAREST wins, not the newest. Old ones are kept.
  // angle: full | profile | rear | wide. key: true = a key picture used for circulation.
  addSeed('poi_images', [
    { id: 'IMG-2491-A2', map_lat: 1.30005, map_lng: 103.85565, map_location_demo: true, poi_id: 'POI-01', source: 'Lift lobby CCTV, block 41', taken_at: 'T-49m', clarity: 'High', angle: 'full', key: true, src: 'assets/poi/PI-01-full-face.jpg', caption: 'Full face — clearest picture' },
    { id: 'IMG-2491-A3', map_lat: 1.3012, map_lng: 103.8548, map_location_demo: true, poi_id: 'POI-01', source: 'TC-1701 (mono)', taken_at: 'T-47m', clarity: 'Medium', angle: 'profile', key: true, src: 'assets/poi/PI-01-left-profile.jpg', caption: 'Left profile, walking — shows the limp' },
    { id: 'IMG-2491-A5', map_lat: 1.3171, map_lng: 103.8649, map_location_demo: true, poi_id: 'POI-01', source: 'Canal walkway CCTV', taken_at: 'T-12m', clarity: 'Low', angle: 'wide', key: false, src: 'assets/poi/PI-01-wide-context.jpg', caption: 'Wide context, newest — far away, blue tote bag' },
    { id: 'IMG-2501-A4', poi_id: 'POI-02', source: 'Family photo, 2025', taken_at: 'T-400d', clarity: 'High', angle: 'full', key: true, src: 'assets/poi/PI-02-full-face.jpg', caption: 'Full face — clearest picture (from the family)' },
    { id: 'IMG-2501-A7', map_lat: 1.3348, map_lng: 103.84905, map_location_demo: true, poi_id: 'POI-02', source: 'Void deck CCTV', taken_at: 'T-55m', clarity: 'Medium', angle: 'rear', key: true, src: 'assets/poi/PI-02-rear-clothing.jpg', caption: 'Rear and clothing — newest, what he is wearing today' }
  ]);

  addSeed('poi_reports', [
    { id: 'PR-01', poi_id: 'POI-01', time: 'T-40m', author: 'Ops Room', text: 'Suspect description broadcast to all Central units.' },
    { id: 'PR-02', poi_id: 'POI-01', time: 'T-29m', author: 'K9-2', text: 'Dog picked up scent at Rochor Canal, heading north.' },
    { id: 'PR-03', poi_id: 'POI-01', time: 'T-14m', author: 'Intel', text: 'Clothing change reported. Black T-shirt now. Face and scar still the best features.' },
    { id: 'PR-11', poi_id: 'POI-02', time: 'T-1h', author: 'Ops Room', text: 'Photo shared with bus interchange staff.' }
  ]);

  // ---------- Identity matching ----------
  addSeed('identity_probes', [
    { id: 'PRB-01', poi_id: 'POI-01', image_id: 'IMG-2491-A2', clarity: 'High', created_at: 'T-35m' },
    { id: 'PRB-02', poi_id: 'POI-01', image_id: 'IMG-2491-A5', clarity: 'Low', created_at: 'T-12m' }
  ]);
  // raw_score is the matcher's raw output; the shown score is capped by probe clarity.
  addSeed('identity_candidates', [
    { id: 'IC-01', probe_id: 'PRB-01', name: 'Candidate A — Lee K. H.', ref: 'Record 77120', raw_score: 0.97, in_custody: false, custody_note: 'Not in custody', last_known: 'Kallang Bahru', features_match: ['Scar above left eyebrow', 'Forearm tattoo', 'Moustache'] },
    { id: 'IC-02', probe_id: 'PRB-01', name: 'Candidate B — Muhd R.', ref: 'Record 60411', raw_score: 0.81, in_custody: true, custody_note: 'IN CUSTODY — Changi Prison since 2025', last_known: 'Changi Prison', features_match: ['Hair', 'Moustache'] },
    { id: 'IC-03', probe_id: 'PRB-01', name: 'Candidate C — Goh J.', ref: 'Record 81900', raw_score: 0.64, in_custody: false, custody_note: 'Not in custody', last_known: 'Bedok North', features_match: ['Hair', 'Build'] },
    { id: 'IC-04', probe_id: 'PRB-01', name: 'Candidate D — Ramesh P.', ref: 'Record 52333', raw_score: 0.52, in_custody: false, custody_note: 'Not in custody — on bail', last_known: 'Jurong West', features_match: ['Build'] },
    { id: 'IC-11', probe_id: 'PRB-02', name: 'Candidate A — Lee K. H.', ref: 'Record 77120', raw_score: 0.71, in_custody: false, custody_note: 'Not in custody', last_known: 'Kallang Bahru', features_match: ['Build'] },
    { id: 'IC-12', probe_id: 'PRB-02', name: 'Candidate E — Wong S. M.', ref: 'Record 40018', raw_score: 0.69, in_custody: true, custody_note: 'IN CUSTODY — remand, Changi', last_known: 'Remand', features_match: ['Build', 'Clothing'] }
  ]);
  addSeed('identity_features', [
    { id: 'IF-01', poi_id: 'POI-01', feature: 'Scar above left eyebrow', weight: 'Strong', source: 'IMG-01' },
    { id: 'IF-02', poi_id: 'POI-01', feature: 'Dark band tattoo, right forearm', weight: 'Strong', source: 'IMG-01' },
    { id: 'IF-03', poi_id: 'POI-01', feature: 'Thin moustache', weight: 'Medium', source: 'IMG-01' },
    { id: 'IF-04', poi_id: 'POI-01', feature: 'Limp, right leg', weight: 'Medium', source: 'CALL-5104' }
  ]);
  addSeed('identifications', []);

  // ---------- Ops ----------
  addSeed('intel_log', [
    { id: 'IL-01', incident_id: 'INC-0412', time: 'T-40m', kind: 'Broadcast', text: 'Suspect description sent to Central units.' },
    { id: 'IL-02', incident_id: 'INC-0412', time: 'T-30m', kind: 'Unit', text: 'K9-2 deployed at Rochor Canal.' },
    { id: 'IL-03', incident_id: 'INC-0419', time: 'T-24m', kind: 'Camera', text: 'VOI watch set on 3 road cameras along Boon Lay Way.' },
    { id: 'IL-04', incident_id: 'INC-0421', time: 'T-12m', kind: 'Cordon', text: '50 m cordon set at Exit H.' },
    { id: 'IL-05', incident_id: 'INC-0415', time: 'T-50m', kind: 'Public', text: 'Hawker reported confused elderly man.' }
  ]);
  addSeed('ops_actions', [
    { id: 'OA-01', incident_id: 'INC-0412', time: 'T-39m', action: 'Cordon set at shopfront', by: 'F-A3', status: 'Done' },
    { id: 'OA-02', incident_id: 'INC-0412', time: 'T-30m', action: 'Request MRT staff check Boon Keng', by: 'Ops Room', status: 'Pending' },
    { id: 'OA-03', incident_id: 'INC-0419', time: 'T-23m', action: 'Hospital informed (NTFGH)', by: 'C-51', status: 'Done' },
    { id: 'OA-04', incident_id: 'INC-0421', time: 'T-10m', action: 'Specialist team requested', by: 'FRC-A2', status: 'En route' },
    { id: 'OA-05', incident_id: 'INC-0415', time: 'T-45m', action: 'Search grid assigned (Lor 1–8)', by: 'Ops Room', status: 'Done' }
  ]);
  addSeed('deployments', [
    { id: 'DP-01', incident_id: 'INC-0412', unit_id: 'U-FRCA1', assigned_at: 'T-42m', eta: 'T-38m', role: 'First response' },
    { id: 'DP-02', incident_id: 'INC-0412', unit_id: 'U-C12', assigned_at: 'T-41m', eta: 'T-36m', role: 'Scene' },
    { id: 'DP-03', incident_id: 'INC-0412', unit_id: 'U-K92', assigned_at: 'T-32m', eta: 'T-24m', role: 'Track' },
    { id: 'DP-04', incident_id: 'INC-0412', unit_id: 'U-MB07', assigned_at: 'T-28m', eta: 'T-20m', role: 'Search north' },
    { id: 'DP-05', incident_id: 'INC-0412', unit_id: 'U-FA3', assigned_at: 'T-40m', eta: 'T-37m', role: 'Cordon' },
    { id: 'DP-06', incident_id: 'INC-0415', unit_id: 'U-C31', assigned_at: 'T-1h', eta: 'T-55m', role: 'Search' },
    { id: 'DP-07', incident_id: 'INC-0415', unit_id: 'U-FE2', assigned_at: 'T-55m', eta: 'T-50m', role: 'Search' },
    { id: 'DP-08', incident_id: 'INC-0415', unit_id: 'U-K94', assigned_at: 'T-8m', eta: 'T+4m', role: 'Track' },
    { id: 'DP-09', incident_id: 'INC-0419', unit_id: 'U-C51', assigned_at: 'T-25m', eta: 'T-20m', role: 'Scene' },
    { id: 'DP-10', incident_id: 'INC-0419', unit_id: 'U-FRCJ1', assigned_at: 'T-24m', eta: 'T-18m', role: 'Intercept east' },
    { id: 'DP-11', incident_id: 'INC-0421', unit_id: 'U-FRCA2', assigned_at: 'T-13m', eta: 'T-9m', role: 'Scene' },
    { id: 'DP-12', incident_id: 'INC-0421', unit_id: 'U-C14', assigned_at: 'T-13m', eta: 'T-8m', role: 'Cordon' }
  ]);

  // ---------- Map reference places (static, not in tables) ----------
  window.REF = {
    keyPlaces: [
      { name: 'Police Cantonment Complex', kind: 'shield', lat: 1.2791, lng: 103.8395 },
      { name: 'Singapore General Hospital', kind: 'hospital', lat: 1.2796, lng: 103.8353 },
      { name: 'Tan Tock Seng Hospital', kind: 'hospital', lat: 1.3214, lng: 103.8462 },
      { name: 'Ng Teng Fong General Hospital', kind: 'hospital', lat: 1.3337, lng: 103.7452 },
      { name: 'Changi General Hospital', kind: 'hospital', lat: 1.3404, lng: 103.9496 },
      { name: 'Woodlands Checkpoint', kind: 'gate', lat: 1.4456, lng: 103.7690 },
      { name: 'Bugis MRT', kind: 'train', lat: 1.3005, lng: 103.8558 },
      { name: 'Raffles Place MRT', kind: 'train', lat: 1.2840, lng: 103.8515 },
      { name: 'Toa Payoh MRT', kind: 'train', lat: 1.3327, lng: 103.8474 },
      { name: 'Boon Lay MRT', kind: 'train', lat: 1.3387, lng: 103.7059 }
    ],
    // Curated worship landmarks. Coordinates checked against OpenStreetMap via Mapcarta, 6 Oct 2026.
    worshipPlaces: [
      { name: 'Sultan Mosque', category: 'Mosque', lat: 1.30222, lng: 103.85899, source: 'https://mapcarta.com/W155990076' },
      { name: 'Masjid Jamae (Chulia)', category: 'Mosque', lat: 1.28317, lng: 103.84543, source: 'https://mapcarta.com/W508994096' },
      { name: 'Buddha Tooth Relic Temple', category: 'Buddhist temple', lat: 1.28150, lng: 103.84423, source: 'https://mapcarta.com/W47298635' },
      { name: 'Sri Mariamman Temple', category: 'Hindu temple', lat: 1.28269, lng: 103.84520, source: 'https://mapcarta.com/W300380459' },
      { name: 'Thian Hock Keng', category: 'Temple', lat: 1.28101, lng: 103.84754, source: 'https://mapcarta.com/W172272611' },
      { name: "St Andrew's Cathedral", category: 'Church', lat: 1.29231, lng: 103.85227, source: 'https://mapcarta.com/16111426' }
    ],
    highRisk: [
      { name: 'Marina Bay Sands', lat: 1.2834, lng: 103.8607, r: 380 },
      { name: 'Parliament House', lat: 1.2893, lng: 103.8505, r: 180 },
      { name: 'Changi Airport T3', lat: 1.3555, lng: 103.9867, r: 600 },
      { name: 'Jurong Island causeway', lat: 1.2900, lng: 103.7050, r: 500 },
      { name: 'Istana', lat: 1.3069, lng: 103.8430, r: 300 }
    ],
    highRise: [
      { name: 'Guoco Tower', lat: 1.2766, lng: 103.8456, h: 290 },
      { name: 'One Raffles Place', lat: 1.2843, lng: 103.8513, h: 280 },
      { name: 'UOB Plaza', lat: 1.2855, lng: 103.8500, h: 280 },
      { name: 'Republic Plaza', lat: 1.2830, lng: 103.8508, h: 280 },
      { name: 'Marina Bay Financial Centre', lat: 1.2793, lng: 103.8545, h: 245 },
      { name: 'Pinnacle@Duxton', lat: 1.2768, lng: 103.8413, h: 156 },
      { name: 'DUO Tower', lat: 1.2995, lng: 103.8590, h: 186 },
      { name: 'Ocean Financial Centre', lat: 1.2817, lng: 103.8521, h: 245 },
      { name: 'Raffles City', lat: 1.2937, lng: 103.8530, h: 226 }
    ]
  };

  // Protected reference shapes. Imports can never overwrite these.
  addSeed('annotations', [
    { id: 'REF-CORDON-0421', protected: true, tool: 'cordon', label: 'Exit H cordon — 50 m', color: '#FF4D5E',
      geom: { type: 'Point', coordinates: [103.85150, 1.28390] }, radius: 50, created_at: 'T-12m', author: 'Ops Room' },
    { id: 'REF-AREA-0412', protected: true, tool: 'area', label: 'Search area north of canal', color: '#FFB020',
      geom: { type: 'Polygon', coordinates: [[[103.8580, 1.3060], [103.8700, 1.3060], [103.8700, 1.3220], [103.8580, 1.3220], [103.8580, 1.3060]]] }, created_at: 'T-28m', author: 'Ops Room' },
    { id: 'REF-ROUTE-0419', protected: true, tool: 'route', label: 'Intercept route FRC-J1', color: '#34D399',
      geom: { type: 'LineString', coordinates: [[103.7090, 1.3404], [103.7140, 1.3415], [103.7250, 1.3380], [103.7380, 1.3300]] }, created_at: 'T-23m', author: 'Ops Room' }
  ]);
})();
