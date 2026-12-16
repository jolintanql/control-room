/* Entirely fictional candidate database for training. Scores are scripted examples. */
(function(){
  var names=['Daniel Koh','Amir Rahman','Vincent Goh','Arun Nair','Wei Ming Tan','Hafiz Osman','Suresh Kumar','Boon Seng Lim'];
  var places=['Kallang Bahru','Tampines','Bedok North','Jurong West','Toa Payoh','Woodlands','Queenstown','Ang Mo Kio'];
  var probes=[['PRB-DEMO-PROFILE','POI-01','IMG-2491-A3','Medium'],['PRB-DEMO-FAMILY','POI-02','IMG-2501-A4','High'],['PRB-DEMO-REAR','POI-02','IMG-2501-A7','Medium']];
  addSeed('identity_probes',probes.map(function(p){return {id:p[0],poi_id:p[1],image_id:p[2],clarity:p[3],created_at:'T-2m'};}));
  var all=['PRB-01','PRB-02'].concat(probes.map(function(p){return p[0];}));
  var records=[];all.forEach(function(probe,p){names.forEach(function(name,i){records.push({id:'DEMO-CAND-'+p+'-'+i,probe_id:probe,name:name,ref:'REF-'+(9000+i),raw_score:Math.max(.25,.91-i*.075-p*.015),in_custody:i===1,custody_note:i===1?'Recorded in custody':'Not in custody',last_known:places[i],features_match:i%2===0?['Short hair','Similar build']:['General appearance'],portrait_index:i,age:28+i*5,demo:true,record_history:[{date:'2025-06-'+String(10+i),title:i%2===0?'Theft report':'Public-order incident',status:i===1?'Case pending':'Case closed'},{date:'2023-09-'+String(10+i),title:'Prior investigation',status:'No further action'}]});});});
  var subjectRecord=records.find(function(record){return record.id==='DEMO-CAND-2-0';});
  subjectRecord.training_ic='S9131342C';
  subjectRecord.distinguishing_mark='Dark band tattoo on right forearm';
  addSeed('identity_candidates',records);
  var exitSubjects=[
    {number:1,clothing:'Navy collared shirt',features:['Rectangular glasses','Short, greying hair']},
    {number:2,clothing:'White crew-neck shirt',features:['Wavy black hair']}
  ];
  exitSubjects.forEach(function(subject){
    var id='POI-0421-'+subject.number,label='Suspect '+subject.number;
    addSeed('pois',[{id:id,incident_id:'INC-0421',name:label,role:'Suspect',identity_state:'unverified',features:subject.features,clothing:[subject.clothing]}]);
    addSeed('poi_images',[{id:'IMG-0421-'+subject.number,poi_id:id,source:'Reference photo',src:'assets/poi/subject-0421-'+subject.number+'.jpg',angle:'full',key:true,clarity:'High',caption:label,description:[subject.clothing].concat(subject.features).join(' · ')}]);
  });
})();
