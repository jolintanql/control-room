/* Incident records explicitly cleared from this control room. */
(function(){
 'use strict';
 window.CLEARED_INCIDENTS=['INC-0423'];
 var removed=window.SCENARIO_REMOVED||(window.SCENARIO_REMOVED={});
 Object.keys(window.SEED||{}).forEach(function(table){
  SEED[table]=SEED[table].filter(function(row){
   if(table==='incidents'&&CLEARED_INCIDENTS.indexOf(row.id)>=0){
    Object.assign(row,{scenario_revision:'cleared-details-v202',title:'',type:'',place:'',division:'',severity:'',lat:null,lng:null,reported_at:null,summary:'',description:'',casualty_count:0,has_ops_plan:false,ops_plan:null,ops_plan_id:null,poi_id:null,weapon:null,injuries:null,voi:null,potential_route:[],route_waypoints:[]});
    window.SCENARIO_ROWS=window.SCENARIO_ROWS||{};SCENARIO_ROWS[row.id]=JSON.parse(JSON.stringify(row));
   }
   var clear=CLEARED_INCIDENTS.indexOf(row.incident_id)>=0;
   if(clear){removed[table]=removed[table]||[];if(removed[table].indexOf(row.id)<0)removed[table].push(row.id);}
   return !clear;
  });
 });
})();
