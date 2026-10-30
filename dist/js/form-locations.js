/* Resolve officer-entered addresses, or select an exact geographic point. */
(function(){
 'use strict';
 function valid(p){return !!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;}
 async function search(query){
  var text=query.trim(),coordinate=text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if(coordinate){var p={lat:Number(coordinate[1]),lng:Number(coordinate[2]),address:text};if(valid(p))return[p];throw Error('Enter valid latitude, longitude coordinates.');}
  var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},12000);
  try{
   var response=await fetch('https://www.onemap.gov.sg/api/common/elastic/search?searchVal='+encodeURIComponent(text)+'&returnGeom=Y&getAddrDetails=Y&pageNum=1',{signal:controller.signal});
   if(!response.ok)throw Error('Address lookup is unavailable. Use Pick on map.');
   var data=await response.json(),seen={};
   var rows=(data.results||[]).map(function(r){return {lat:parseFloat(r.LATITUDE),lng:parseFloat(r.LONGITUDE),address:r.ADDRESS||r.SEARCHVAL};}).filter(function(p){var key=p.lat+','+p.lng;if(!valid(p)||seen[key])return false;seen[key]=true;return true;});
   if(!rows.length)throw Error('No matching address. Enter a postal code or use Pick on map.');
   return rows;
  }catch(e){if(e.name==='AbortError')throw Error('Address lookup timed out. Use Pick on map.');throw e;}
  finally{clearTimeout(timer);}
 }
 function pick(map,done){
  var bar=document.createElement('div');bar.className='incident-location-pick';bar.innerHTML='<span>Click the map to place this location</span><button type="button" class="btn sm">Cancel</button>';document.body.appendChild(bar);
  var canvas=map.getCanvas(),cursor=canvas.style.cursor;canvas.style.cursor='crosshair';
  function finish(p){map.off('click',click);document.removeEventListener('keydown',key);canvas.style.cursor=cursor;bar.remove();done(p);}
  function click(e){finish({lat:e.lngLat.lat,lng:e.lngLat.lng,address:e.lngLat.lat.toFixed(6)+', '+e.lngLat.lng.toFixed(6)});}
  function key(e){if(e.key==='Escape'){e.preventDefault();finish(null);}}
  map.once('click',click);document.addEventListener('keydown',key);bar.querySelector('button').onclick=function(){finish(null);};
  return function(){finish(null);};
 }
 window.FormLocations={search:search,valid:valid,pick:pick};
})();
