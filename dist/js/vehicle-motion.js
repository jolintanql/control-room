/* Timed, continuous scenario positions along stored road geometry. */
(function(){
 'use strict';
 var source=window.UNIT_ROUTES;
 function at(time){return Date.parse('2026-10-09T'+time+'+08:00');}
 function length(a,b){var y=(b[1]-a[1])*111320,x=(b[0]-a[0])*111320*Math.cos((a[1]+b[1])*Math.PI/360);return Math.hypot(x,y);}
 var paths=source.legs.map(function(points,index){var route=points.slice();if(index===0)route.unshift(source.origin);var distance=[0];for(var i=1;i<route.length;i++)distance.push(distance[i-1]+length(route[i-1],route[i]));return {points:route,distance:distance,total:distance[distance.length-1]};});
 function along(path,fraction){var target=path.total*Math.max(0,Math.min(1,fraction));for(var i=1;i<path.points.length;i++){if(path.distance[i]>=target){var span=path.distance[i]-path.distance[i-1],f=span?(target-path.distance[i-1])/span:0,a=path.points[i-1],b=path.points[i];return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];}}return path.points[path.points.length-1];}
 function position(id,time){
  if(id!=='U-FRCA1'&&id!=='U-C12')return null;
  var frc=id==='U-FRCA1',departure=at(frc?'17:03:00':'17:03:15');
  var stages=[{path:0,start:departure,end:at(frc?'17:06:00':'17:06:15'),destination:'Bugis jewellery shop'}];
  if(!frc)stages=stages.concat([{path:1,start:at('17:06:30'),end:at('17:09:30'),destination:'Jalan Besar MRT'},{path:2,start:at('17:10:00'),end:at('17:12:00'),destination:'Veerasamy Road'},{path:3,start:at('17:12:30'),end:at('17:14:00'),destination:'Kitchener Road'}]);
  var point=source.origin,status=time<at('17:03:00')?'At NPC':'Dispatching',destination=source.npc;
  for(var i=0;i<stages.length;i++){var stage=stages[i];if(time<stage.start)break;destination=stage.destination;if(time<stage.end){point=along(paths[stage.path],(time-stage.start)/(stage.end-stage.start));status='En route';break;}point=along(paths[stage.path],1);status=frc?'On scene':i===0?'On scene':i===stages.length-1?'Visual contact':'Checking report';}
  if(!frc&&time>=at('17:17:00'))status='Arrest completed';
  return {lng:point[0],lat:point[1],status:status,origin:source.npc,destination:destination,at_npc:time<departure};
 }
 window.VehicleMotion={position:position,origin:source.origin,npc:source.npc};
})();
