(function(){
'use strict';
var requireLogin=!(window.SITE_CONFIG&&SITE_CONFIG.requireLogin===false);
var session=null;try{session=JSON.parse(sessionStorage.getItem('mission.session')||'null');}catch(e){}
if(requireLogin&&session?.guest){
  session=null;
  sessionStorage.removeItem('mission.session');
}
var dashboardProfiles = [
  { id: 'ECG', label: 'Call operations' },
  { id: 'IWG', label: 'Incident coordination' },
  { id: 'SMO', label: 'Resource oversight' }
];
var profileOptions = dashboardProfiles.map(function (profile) {
  return '<option value="'+profile.id+'">'+profile.id+' · '+profile.label+'</option>';
}).join('');
var login=document.createElement('section');login.id='missionLogin';login.setAttribute('aria-label','Mission Dashboard login');
login.innerHTML='<div class="login-intro"><span class="login-eyebrow">MISSION DASHBOARD</span><h1>Your operational<br>picture, connected.</h1><p>Calls, resources and incident coordination in one workspace.</p><div class="login-lines" aria-hidden="true"></div></div><div class="login-card"><span class="login-eyebrow">WORKSPACE ACCESS</span><h2>Welcome back</h2><p>Choose your profile to open your dashboard.</p><form id="missionLoginForm"><label>Name<input name="name" required maxlength="80" autocomplete="off" placeholder="Your name"></label><label>User ID<input name="userId" required maxlength="40" autocomplete="off" placeholder="Officer ID"></label><div class="login-field-row"><label>Rank<select name="rank"><option>Not specified</option><option>SC</option><option>CPL</option><option>SGT</option><option>SSGT</option><option>SSS</option><option>SI</option><option>INSP</option><option>ASP</option><option>DSP</option><option>SUPT</option></select></label><label>Shift<select name="shift"><option>Day · 08:00–20:00</option><option>Night · 20:00–08:00</option><option>Office · 09:00–18:00</option></select></label></div><label>Dashboard profile<select name="profile">'+profileOptions+'</select></label><button class="btn primary" type="submit">Open dashboard '+U.ic('chevR',14)+'</button></form><small class="login-disclosure">Local profile preview. Credentials are not verified and access permissions are not enforced. Use sample details.</small></div>';
login.hidden=!requireLogin;document.body.appendChild(login);
var userMenu = document.getElementById('dashboardUserMenu');
var accountMenu = userMenu.querySelector('.dashboard-user-options');
var profileButtons = dashboardProfiles.map(function (profile) {
  return '<button type="button" data-dashboard-user="'+profile.id+'" aria-pressed="false">'+
    '<span class="user-avatar">'+profile.id+'</span><b>'+profile.label+'</b>'+
    '<span class="user-check" aria-hidden="true">✓</span></button>';
}).join('');
accountMenu.innerHTML='<div class="account-panel"><small>ACCOUNT DETAILS</small><h3 data-account-name></h3><span class="account-id" data-account-id></span><dl><div><dt>Rank</dt><dd data-account-rank></dd></div><div><dt>Shift</dt><dd data-account-shift></dd></div><div><dt>Session started</dt><dd data-account-start></dd></div><div><dt>Session duration</dt><dd data-account-duration></dd></div></dl><div class="account-profile-switch" role="group" aria-label="Dashboard profile">'+
  '<small>DASHBOARD PROFILE</small>'+profileButtons+'</div><div class="account-system-settings"><small>SYSTEM SETTINGS</small><button class="btn" type="button" data-display-settings>Display settings</button><button class="btn" type="button" id="themeBtn" aria-label="Switch dark or light theme">Theme</button></div><button class="btn" type="button" data-account-logout>End local session</button></div>';
function syncProfileButtons() {
  var active = session?.profile || Dash.profile();
  accountMenu.querySelectorAll('[data-dashboard-user]').forEach(function (button) {
    var selected = button.dataset.dashboardUser === active;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}
accountMenu.querySelectorAll('[data-dashboard-user]').forEach(function (button) {
  button.addEventListener('click', function () {
    if (!session) return;
    var next = button.dataset.dashboardUser;
    Dash.changeProfile(next);
    if (Dash.profile() !== next) return;
    session.profile = next;
    store();
    App.setScreen('dash');
    paint();
    userMenu.open = false;
    userMenu.querySelector('summary').focus();
  });
});
function store(){sessionStorage.setItem('mission.session',JSON.stringify(session));}
function duration(){if(!session)return;var seconds=Math.max(0,Math.floor((Date.now()-session.started)/1000));document.querySelector('[data-account-duration]').textContent=String(Math.floor(seconds/3600)).padStart(2,'0')+':'+String(Math.floor(seconds/60)%60).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
function paint(){if(window.DisplayPreferences)DisplayPreferences.read();if(!requireLogin&&!session){session={name:'Profile',userId:'—',rank:'—',shift:'—',profile:U.lsGet('dashboardRole.v199','ECG'),started:Date.now(),guest:true};store();}document.querySelector('[data-account-logout]').hidden=!requireLogin;document.body.classList.toggle('login-required',!session);login.hidden=!!session;document.getElementById('topbar').inert=!session;document.getElementById('app').inert=!session;if(!session)return;syncProfileButtons();[['name',session.name],['id',session.userId],['rank',session.rank],['shift',session.shift],['start',new Date(session.started).toLocaleTimeString('en-SG',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Singapore'})+' SGT']].forEach(function(pair){document.querySelector('[data-account-'+pair[0]+']').textContent=pair[1];});document.getElementById('dashboardUserLabel').textContent=session.guest?session.profile:session.name;document.getElementById('dashboardUserMenu').querySelector('summary').setAttribute('aria-label','Account details');document.getElementById('dashboardUserMenu').querySelector('summary').title='Account details';duration();}
login.querySelector('form').addEventListener('submit',function(e){e.preventDefault();var data=new FormData(e.target);session={name:String(data.get('name')).trim(),userId:String(data.get('userId')).trim(),rank:data.get('rank'),shift:data.get('shift'),profile:data.get('profile'),started:Date.now()};if(!session.name||!session.userId)return;store();Dash.changeProfile(session.profile);App.setScreen('dash');paint();document.getElementById('dashboardUserMenu').querySelector('summary').focus();});
document.querySelector('[data-account-logout]').addEventListener('click',function(){session=null;sessionStorage.removeItem('mission.session');document.getElementById('dashboardUserMenu').open=false;paint();login.querySelector('input').focus();});
document.querySelector('[data-account-home]').addEventListener('click',function(){App.setScreen('dash');});
// Boot completes asynchronously after stored data is ready.
Store.ready.then(function(){setTimeout(function(){if(session){Dash.changeProfile(session.profile);App.setScreen('dash');}paint();},0);});
paint();setInterval(duration,1000);window.MissionAccount={refresh:paint};
})();
