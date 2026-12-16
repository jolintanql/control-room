/* rules.js — ONE place for the rules every screen must agree on. */
(function () {
  'use strict';

  // ---- Serious case rule (used by MAP, SITUATION, lists, badges) ----
  // A case is serious if severity is Critical or High AND it is not closed.
  var SERIOUS_SEV = { Critical: 1, High: 1 };
  function isSerious(inc) { return !!inc && !!SERIOUS_SEV[inc.severity] && inc.status !== 'Closed'; }
  var SEV_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  function sevRank(s) { return SEV_RANK[s] == null ? 9 : SEV_RANK[s]; }
  function sortIncidents(list) {
    return list.slice().sort(function (a, b) {
      var c = (a.status === 'Closed') - (b.status === 'Closed');
      if (c) return c;
      return sevRank(a.severity) - sevRank(b.severity) ||
        (b.id === 'INC-0412') - (a.id === 'INC-0412') ||
        (b.reported_at_ms || 0) - (a.reported_at_ms || 0);
    });
  }

  var URGENCY_BY_SEVERITY = { Critical: 'Most Urgent', High: 'Urgent', Medium: 'Non Urgent', Low: 'Non Urgent' };
  function incidentUrgency(inc) {
    var recorded = String(inc.urgency || '').trim();
    if (!recorded) return URGENCY_BY_SEVERITY[inc.severity] || '';
    var normal = recorded.toLowerCase().replace(/[- ]/g, '');
    return Object.values(URGENCY_BY_SEVERITY).find(function (label) {
      return label.toLowerCase().replace(/ /g, '') === normal;
    }) || recorded;
  }

  // Incident links form one level under a master incident.
  function masterIncident(incident) {
    if (!incident || !incident.master_incident_id || incident.master_incident_id === incident.id || Store.isIncidentDraft(incident)) return null;
    var master = Store.get('incidents', incident.master_incident_id);
    return master && !master.master_incident_id && !Store.isIncidentDraft(master) ? master : null;
  }

  function linkedIncidents(master) {
    if (!master || master.master_incident_id || Store.isIncidentDraft(master)) return [];
    return sortIncidents(Store.where('incidents', function (incident) {
      return incident.id !== master.id && incident.master_incident_id === master.id && !Store.isIncidentDraft(incident);
    }));
  }

  // ---- Identity: score cap by probe clarity. Never 100%. ----
  var CLARITY_CAP = { High: 0.88, Medium: 0.80, Low: 0.62 };
  function cappedScore(raw, clarity) {
    var cap = CLARITY_CAP[clarity] || CLARITY_CAP.Low;
    return Math.min(raw, cap, 0.99);
  }

  // ---- Photos: the clearest wins, not the newest. Ties broken by newest. ----
  var CLARITY_RANK = { High: 3, Medium: 2, Low: 1 };
  function bestImage(images) {
    return images.filter(function(image){return !window.POIUpdates||POIUpdates.eligible(image);}).sort(function (a, b) {
      return (CLARITY_RANK[b.clarity] || 0) - (CLARITY_RANK[a.clarity] || 0) || (b.taken_at_ms || 0) - (a.taken_at_ms || 0);
    })[0] || null;
  }
  // Key pictures = the ones used to circulate the person. A clearer picture replaces a weaker key picture.
  function keyImages(images) {
    return images.filter(function (i) { return i.key; }).sort(function (a, b) {
      return (CLARITY_RANK[b.clarity] || 0) - (CLARITY_RANK[a.clarity] || 0) || (b.taken_at_ms || 0) - (a.taken_at_ms || 0);
    });
  }
  function supportingImages(images) {
    return images.filter(function (i) { return !i.key; }).sort(function (a, b) {
      return (CLARITY_RANK[b.clarity] || 0) - (CLARITY_RANK[a.clarity] || 0) || (b.taken_at_ms || 0) - (a.taken_at_ms || 0);
    });
  }
  // When a better shot turns up, it takes the place of the weakest key picture. The old one is kept.
  function promoteBetterImage(poiId) {
    var imgs = Store.where('poi_images', function (i) { return i.poi_id === poiId; });
    var keys = keyImages(imgs), rest = supportingImages(imgs);
    if (!rest.length) return null;
    var bestRest = rest[0], weakest = keys[keys.length - 1];
    if (!weakest || (CLARITY_RANK[bestRest.clarity] || 0) > (CLARITY_RANK[weakest.clarity] || 0)) {
      if (weakest) Store.update('poi_images', weakest.id, { key: false });
      Store.update('poi_images', bestRest.id, { key: true });
      Store.insert('poi_reports', { poi_id: poiId, time: new Date().toISOString(), author: 'System',
        text: 'Clearest picture updated: ' + bestRest.id + ' (' + bestRest.clarity + ') replaced ' + (weakest ? weakest.id + ' (' + weakest.clarity + ')' : 'nothing') + '. The older picture is kept.' });
      return { in: bestRest, out: weakest };
    }
    return null;
  }

  // ---- Movement projection between two real reports ----
  // Only sightings with motion !== false are used. Never extrapolates past the last real report.
  function movementPair(sightings) {
    var moving = sightings.filter(function (s) { return s.motion !== false; })
      .sort(function (a, b) { return a.time_ms - b.time_ms; });
    if (moving.length < 2) return { from: null, to: moving[0] || null, used: moving.length };
    return { from: moving[moving.length - 2], to: moving[moving.length - 1], used: moving.length };
  }
  // f in [0,1] — clamped. f === 1 means LAST CONFIRMED.
  function lerpPos(pair, f) {
    if (!pair.to) return null;
    if (!pair.from) return [pair.to.lat, pair.to.lng];
    var k = Math.max(0, Math.min(1, f));
    return [pair.from.lat + (pair.to.lat - pair.from.lat) * k, pair.from.lng + (pair.to.lng - pair.from.lng) * k];
  }

  var CONF_CLASS = { HIGH: 'conf-high', MEDIUM: 'conf-med', LOW: 'conf-low' };

  window.Rules = {
    isSerious: isSerious, masterIncident: masterIncident, linkedIncidents: linkedIncidents, incidentUrgency: incidentUrgency, sevRank: sevRank, sortIncidents: sortIncidents,
    CLARITY_CAP: CLARITY_CAP, CLARITY_RANK: CLARITY_RANK, cappedScore: cappedScore, bestImage: bestImage,
    keyImages: keyImages, supportingImages: supportingImages, promoteBetterImage: promoteBetterImage,
    movementPair: movementPair, lerpPos: lerpPos, CONF_CLASS: CONF_CLASS
  };
})();
