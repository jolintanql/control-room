/* Explicit crew roles for the fictional resources used in the map demo. */
(function () {
  'use strict';

  const roles = {
    'U-FRCA1':['Team leader','Driver'],
    'U-C12':['Team leader','Driver'],
    'U-FA3':['Team leader','Officer'],
    'U-C31':['Team leader','Driver'],
    'U-C51':['Team leader','Driver'],
    'U-FRCJ1':['Team leader','Driver'],
    'U-FRCA2':['Team leader','Driver'],
    'U-C14':['Team leader','Driver']
  };
  // Gender is fixture data. Names never determine the badge.
  const femaleCrewIndexes = { 'U-FRCA1':[1], 'U-FA3':[0], 'U-C31':[1], 'U-C14':[1] };
  const sampleCrews = {
    'U-FRC-J92':[['Team leader','Sgt Amir Rahman','M'],['Driver','Cpl Joel Lim','M']],
    'U-PATROL-J93':[['Team leader','Sgt Kavitha Nair','F'],['Officer','Cpl Hana Yeo','F']],
    'U-AMB-J94':[['Crew lead','Alicia Wong','F'],['Medic','Farhan Idris','M']],
    'U-SAMPLE-FRC-A71':[['Team leader','Sgt Nadia Koh','F'],['Driver','Cpl Isaac Tay','M']]
  };
  const officers = [
    ['Alicia','F'], ['Marcus','M'], ['Adeline','F'], ['Zara','F'],
    ['Benjamin','M'], ['Arun','M'], ['Rachel','F'], ['Ivan','M'],
    ['Maya','F'], ['Ethan','M'], ['Jia Min','F'], ['Nathan','M'],
    ['Siti','F'], ['Alvin','M'], ['Chloe','F'], ['Darren','M']
  ];
  const surnames = ['Tan','Lim','Lee','Ng','Ong','Goh','Chua','Teo','Wong','Koh','Low','Yeo','Ho','Ang','Tay','Lau'];
  const soloRoles = { bike:'Rider', tp:'Rider', k9:'Handler', tl:'Team leader' };
  const crews = window.DEMO_UNIT_CREWS = Object.create(null);
  let nextOfficer = 0;

  function demoOfficer(role, rank) {
    const index = nextOfficer++;
    const [givenName,gender] = officers[index % officers.length];
    const surname = surnames[Math.floor(index / officers.length) % surnames.length];
    return [role,rank+' '+givenName+' '+surname,gender];
  }

  SEED.units.forEach(unit => {
    const originalCrew = unit.crew;
    const names = typeof originalCrew === 'string' && originalCrew.trim() &&
      !/^sample crew$/i.test(originalCrew.trim()) ? originalCrew.split(/\s*\/\s*/) : [];
    const namedRoles = roles[unit.id] || [soloRoles[unit.kind] || 'Team leader'];
    const femaleIndexes = femaleCrewIndexes[unit.id] || [];
    const roster = sampleCrews[unit.id] || (names.length
      ? names.map((name,index) => [namedRoles[index] || 'Officer',name,femaleIndexes.includes(index) ? 'F' : undefined])
      : soloRoles[unit.kind] ? [demoOfficer(soloRoles[unit.kind],'Sgt')]
      : [demoOfficer('Team leader','Sgt'),demoOfficer(['frc','patrol'].includes(unit.kind) ? 'Driver' : 'Officer','Cpl')]);
    crews[unit.id] = {originalCrew,members:roster.map(([role,name,gender]) => ({role,name,gender}))};
  });
})();
