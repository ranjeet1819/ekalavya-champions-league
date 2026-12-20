/* ECL upgraded frontend. Existing competition data model and scoring logic retained. */
const defaults={teams:Array.from({length:6},(_,i)=>({id:i+1,name:["Agni","Aakash","Garud","Vajra","Chandra","Singh"][i],captain:"",food:"",members:Array.from({length:5},()=>({name:"",phone:""}))})),events:[{id:1,name:"Food Competition",category:"Food",date:"2026-12-25",max:150,status:"Planned",venue:"Ekalavya Classes",desc:"Food preparation and presentation"},{id:2,name:"Sports Championship",category:"Sports",date:"2027-01-10",max:100,status:"Planned",venue:"School Ground",desc:"Sports and team games"},{id:3,name:"Science Project Exhibition",category:"Science Project",date:"2027-01-24",max:100,status:"Planned",venue:"Ekalavya Classes",desc:"Working models and innovation"},{id:4,name:"Cultural Event",category:"Cultural",date:"2027-01-31",max:100,status:"Planned",venue:"Ekalavya Classes",desc:"Dance, music, drama and performance"},{id:5,name:"Saraswati Puja & Grand Finale",category:"Saraswati Puja",date:"2027-02-11",max:100,status:"Planned",venue:"Ekalavya Classes",desc:"Final celebration and prize distribution"}],schedule:[{date:"2026-12-25",time:"09:00",activity:"Food Competition Opening",eventId:1,person:"",notes:""},{date:"2027-01-10",time:"09:00",activity:"Sports Championship",eventId:2,person:"",notes:""},{date:"2027-01-24",time:"09:00",activity:"Science Exhibition",eventId:3,person:"",notes:""},{date:"2027-01-31",time:"09:00",activity:"Cultural Competition",eventId:4,person:"",notes:""},{date:"2027-02-11",time:"09:00",activity:"Saraswati Puja & Prize Distribution",eventId:5,person:"",notes:""}],marks:[],attendance:{},rules:["सभी प्रतिभागी अनुशासन और आयोजकों के निर्देशों का पालन करेंगे।","हर टीम के सभी सदस्यों का योगदान आवश्यक है।","सुरक्षा, स्वच्छता और निष्पक्षता का पालन अनिवार्य है।","जजों का निर्णय घोषित अंक-पत्र के आधार पर अंतिम होगा।"],criteria:{1:[["Taste",40],["Hygiene & Safety",30],["Presentation",30],["Creativity",25],["Healthy Choice",25]],2:[["Participation",20],["Skill",30],["Teamwork",25],["Fair Play",25]],3:[["Innovation",25],["Scientific Explanation",25],["Working Model",25],["Presentation",25]],4:[["Performance",30],["Creativity",25],["Coordination",25],["Presentation",20]],5:[["Participation",25],["Discipline",25],["Creativity",25],["Contribution",25]]},users:[],notices:[{id:1,title:"Welcome to ECL Season 2026–27",body:"ECL season is underway. Team members, stay connected with your captains and check the event schedule regularly.",date:"2026-12-20",published:true}],gallery:[],certificates:[]};
let db=loadDB(),api=localStorage.eclUrl||"",key=localStorage.eclKey||"",currentUser=null,activeTab="dashboard",editEventId=null;
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function loadDB(){try{let d=JSON.parse(localStorage.eclDB);return d?{...structuredClone(defaults),...d}:structuredClone(defaults)}catch{return structuredClone(defaults)}}function persist(){localStorage.eclDB=JSON.stringify(db);renderPublic();if(currentUser)renderPortal()}function save(){persist()}function ev(id){return db.events.find(e=>e.id===Number(id))}function team(id){return db.teams.find(t=>t.id===Number(id))}
function showPublic(){ $('publicSite').hidden=false;$('portal').hidden=true;window.scrollTo(0,0);renderPublic()}function openLogin(){$('loginModal').hidden=false;$('loginError').textContent="";$('loginId').focus()}function closeLogin(){$('loginModal').hidden=true}
function login(e){e.preventDefault();let id=$('loginId').value.trim(),pass=$('loginPass').value;let u=db.users.find(x=>x.id.toLowerCase()===id.toLowerCase()&&x.password===pass&&x.active!==false);if(!u&&id.toLowerCase()==="admin"&&pass==="ECL@Admin2027"){u={id:"admin",name:"ECL Administrator",role:"admin",active:true}}if(!u){$('loginError').textContent="Invalid ID or password. Please contact ECL Admin.";return}currentUser=u;closeLogin();$('publicSite').hidden=true;$('portal').hidden=false;buildNav();goTab(u.role==="admin"?"dashboard":"myprofile");}
function logout(){currentUser=null;showPublic()}function buildNav(){let admin=[['dashboard','▦ Dashboard'],['events','🏆 Events'],['teams','♟ Teams & Members'],['students','👥 Student Accounts'],['schedule','◷ Schedule & Duties'],['scores','★ Marks & Leaderboard'],['attendance','✓ Attendance'],['rules','☷ Rules & Criteria'],['notices','🔔 Notices'],['galleryAdmin','▧ Gallery'],['certificates','🎓 Certificates'],['settings','⚙ Settings & Backup']];let student=[['myprofile','👤 My Profile'],['myschedule','◷ My Schedule'],['myresults','★ My Results'],['mynotices','🔔 Notices'],['mycertificates','🎓 Certificates']];let items=currentUser.role==="admin"?admin:student;$('portalRole').textContent=currentUser.role==="admin"?"ADMIN CONTROL ROOM":"STUDENT PORTAL";$('portalNav').innerHTML=items.map(([id,label])=>`<button class="nav ${activeTab===id?'active':''}" onclick="goTab('${id}')">${label}</button>`).join("")}
function goTab(id){activeTab=id;buildNav();let titles={dashboard:"Championship Dashboard",events:"Events Manager",teams:"Teams & Members",students:"Student Account Manager",schedule:"Schedule & Duties",scores:"Marks & Leaderboard",attendance:"Attendance Register",rules:"Rules & Criteria",notices:"Notifications & Announcements",galleryAdmin:"Photo & Video Gallery",certificates:"Certificates",settings:"Settings & Backup",myprofile:"My Student Profile",myschedule:"My Event Schedule",myresults:"My Scores & Results",mynotices:"Latest Notices",mycertificates:"My Certificates"};$('portalTitle').textContent=titles[id]||"ECL";let fn=views[id];$('portalContent').innerHTML=fn?fn():"";}
const views={dashboard:()=>{let rank=overallScores();return `<div class="stats"><div class="stat"><span>Events</span><b>${db.events.length}</b></div><div class="stat"><span>Teams</span><b>${db.teams.length}</b></div><div class="stat"><span>Students</span><b>${studentCount()}</b></div><div class="stat"><span>Overall Leader</span><b>${esc(rank[0]?.count?rank[0].team.name:"—")}</b></div></div><div class="grid2"><div class="panel"><h2>Overall Team Ranking</h2>${rank.map((r,i)=>`<p>${['🥇','🥈','🥉'][i]||i+1} <b>${esc(r.team.name)}</b> — ${r.count?r.total.toFixed(1)+' points':'No scores yet'}</p>`).join('')}</div><div class="panel"><h2>Upcoming Events</h2>${db.events.map(e=>`<p><span class="tag">${esc(e.category)}</span> <b>${esc(e.name)}</b><br><span class="mini">${e.date} • ${esc(e.status)}</span></p>`).join('')}</div></div>`},
events:()=>`<div class="panel"><div class="actions-row"><button class="btn" onclick="eventForm()">＋ Add Event</button></div><div class="tablewrap"><table><tr><th>Event</th><th>Category</th><th>Date</th><th>Max</th><th>Status</th><th>Actions</th></tr>${db.events.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.category)}</td><td>${e.date}</td><td>${e.max}</td><td>${esc(e.status)}</td><td><button class="btn pale" onclick="eventForm(${e.id})">Edit</button> <button class="btn danger" onclick="deleteEvent(${e.id})">Delete</button></td></tr>`).join('')}</table></div></div><div id="eventFormHost"></div>`,
teams:()=>`<div class="actions-row"><button class="btn" onclick="saveTeamCards()">Save All Teams</button></div><div class="teamgrid">${db.teams.map(t=>`<div class="teamcard" data-team="${t.id}"><h3>Team ${t.id}: ${esc(t.name)}</h3><label>Team name<input class="tn" value="${esc(t.name)}"></label><label>Captain<input class="tc" value="${esc(t.captain)}"></label><label>Food / Identity<input class="tf" value="${esc(t.food)}"></label>${t.members.map((m,i)=>`<div class="memberrow"><input class="mn" data-i="${i}" placeholder="Student ${i+1}" value="${esc(m.name)}"><input class="mp" placeholder="Phone" value="${esc(m.phone)}"></div>`).join('')}</div>`).join('')}</div>`,
students:()=>`<div class="panel"><h2>Create Student Login</h2><form onsubmit="createStudent(event)"><div class="formgrid"><label>Student ID<input id="newSid" required placeholder="ECL001"></label><label>Full name<input id="newSname" required></label><label>Password<input id="newSpass" required minlength="6"></label><label>Team<select id="newSteam">${db.teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label>Phone (optional)<input id="newSphone"></label><label>Class / Batch<input id="newSclass"></label></div><button class="btn">Create Student ID</button></form></div><div class="panel"><h2>Student Accounts</h2><div class="tablewrap"><table><tr><th>ID</th><th>Name</th><th>Team</th><th>Phone</th><th>Status</th><th>Action</th></tr>${db.users.filter(u=>u.role==='student').map(u=>`<tr><td>${esc(u.id)}</td><td>${esc(u.name)}</td><td>${esc(team(u.teamId)?.name||'—')}</td><td>${esc(u.phone||'')}</td><td>${u.active===false?'Disabled':'Active'}</td><td><button class="btn pale" onclick="toggleStudent('${esc(u.id)}')">${u.active===false?'Enable':'Disable'}</button> <button class="btn danger" onclick="deleteStudent('${esc(u.id)}')">Delete</button></td></tr>`).join('')}</table></div></div>`,
schedule:()=>`<div class="panel"><button class="btn" onclick="addScheduleRow()">＋ Add Schedule Row</button><div class="tablewrap"><table><tr><th>Date</th><th>Time</th><th>Activity</th><th>Event</th><th>In-charge</th><th>Notes</th><th></th></tr>${db.schedule.map((s,i)=>`<tr><td><input type="date" id="sd${i}" value="${s.date}"></td><td><input type="time" id="st${i}" value="${s.time}"></td><td><input id="sa${i}" value="${esc(s.activity)}"></td><td><select id="se${i}">${db.events.map(e=>`<option value="${e.id}" ${e.id===s.eventId?'selected':''}>${esc(e.name)}</option>`).join('')}</select></td><td><input id="sp${i}" value="${esc(s.person)}"></td><td><input id="sn${i}" value="${esc(s.notes)}"></td><td><button class="btn danger" onclick="db.schedule.splice(${i},1);save();goTab('schedule')">×</button></td></tr>`).join('')}</table></div><button class="btn" onclick="saveScheduleRows()">Save Schedule</button></div>`,
scores:()=>`<div class="panel"><div class="formgrid"><label>Event<select id="scoreEvent" onchange="goTab('scores')">${db.events.map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label><label>Judge name<input id="judgeName" placeholder="Judge name"></label></div><p class="muted">Each team's event score is the average of judge entries. Overall points add each event score as a percentage of maximum marks.</p><div class="tablewrap"><table><tr><th>Team</th><th>Marks</th><th>Maximum</th><th>Action</th></tr>${db.teams.map(t=>`<tr><td>${esc(t.name)}</td><td><input id="score${t.id}" type="number" min="0" max="${db.events[0]?.max||100}"></td><td>${db.events[0]?.max||100}</td><td><button class="btn" onclick="addScore(${t.id})">Save score</button></td></tr>`).join('')}</table></div><div id="scoreResult"></div></div><div class="panel"><h2>Overall Leaderboard</h2>${leaderTable()}</div>`,
attendance:()=>`<div class="panel"><label>Event<select id="attEvent">${db.events.map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label><div class="tablewrap"><table><tr><th>Student</th><th>Team</th><th>Status</th><th>Arrival</th><th>Note</th></tr>${db.teams.flatMap(t=>t.members.map((m,i)=>({t,m,i})).filter(x=>x.m.name)).map(({t,m,i})=>{let id=`${t.id}-${i}`;return `<tr><td>${esc(m.name)}</td><td>${esc(t.name)}</td><td><select id="as${id}"><option>Not marked</option><option>Present</option><option>Absent</option></select></td><td><input id="at${id}" placeholder="09:00"></td><td><input id="an${id}"></td></tr>`}).join('')}</table></div><button class="btn" onclick="saveAttendanceRows()">Save Attendance</button></div>`,
rules:()=>`<div class="panel"><h2>General Rules</h2><div id="ruleRows">${db.rules.map((r,i)=>`<label>Rule ${i+1}<input id="rule${i}" value="${esc(r)}"></label>`).join('')}</div><button class="btn pale" onclick="db.rules.push('New rule');save();goTab('rules')">＋ Add Rule</button> <button class="btn" onclick="saveRuleRows()">Save Rules</button></div><div class="panel"><h2>Event Marking Criteria</h2>${db.events.map(e=>`<p><b>${esc(e.name)}</b>: ${(db.criteria[e.id]||[]).map(c=>esc(c[0])+' ('+c[1]+')').join(', ')}</p>`).join('')}</div>`,
notices:()=>`<div class="panel"><h2>Publish Announcement</h2><form onsubmit="addNotice(event)"><label>Title<input id="noticeTitle" required></label><label>Message<textarea id="noticeBody" required></textarea></label><button class="btn">Publish Notice</button></form></div>${db.notices.map(n=>`<div class="notice"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${n.date} • ${n.published?'Published':'Draft'}</small> <button class="btn pale" onclick="toggleNotice(${n.id})">${n.published?'Unpublish':'Publish'}</button> <button class="btn danger" onclick="deleteNotice(${n.id})">Delete</button></div>`).join('')}`,
galleryAdmin:()=>`<div class="panel"><h2>Add image / video</h2><form onsubmit="addGallery(event)"><label>Media URL<input id="mediaUrl" required placeholder="https://... (public image or video URL)"></label><label>Type<select id="mediaType"><option>Image</option><option>Video</option></select></label><label>Caption<input id="mediaCaption"></label><button class="btn">Add to Gallery</button></form><p class="hint">Use publicly accessible HTTPS media URLs. Avoid uploading private student photos without parent/guardian consent.</p></div>${db.gallery.map(g=>`<div class="notice"><b>${esc(g.caption||g.type)}</b><p>${esc(g.url)}</p><button class="btn danger" onclick="deleteGallery(${g.id})">Remove</button></div>`).join('')}`,
certificates:()=>`<div class="panel"><h2>Issue certificate</h2><form onsubmit="issueCertificate(event)"><label>Student<select id="certUser">${db.users.filter(u=>u.role==='student').map(u=>`<option value="${esc(u.id)}">${esc(u.name)} (${esc(u.id)})</option>`).join('')}</select></label><label>Certificate title<input id="certTitle" required placeholder="Certificate of Participation"></label><label>Achievement / event<input id="certAchievement"></label><button class="btn">Issue Certificate</button></form></div>${db.certificates.map(c=>`<div class="notice"><b>${esc(c.title)}</b><p>${esc(c.name)} • ${esc(c.achievement)} • ${c.date}</p><button class="btn pale" onclick="printCertificate(${c.id})">Print</button></div>`).join('')}`,
settings:()=>`<div class="panel"><h2>Google Sheets Connection</h2><label>Apps Script Web App URL<input id="apiUrl" value="${esc(api)}" placeholder="https://script.google.com/macros/s/.../exec"></label><label>Access key<input id="apiKey" type="password" value="${esc(key)}"></label><div class="actions-row"><button class="btn" onclick="connectSheet()">Connect & Upload</button><button class="btn pale" onclick="refreshSheet()">Download from Sheet / Sync</button></div><p class="hint">This legacy Apps Script connector uses a shared key in browser requests. It is not suitable for sensitive personal data or strong authentication. For production student credentials, use Firebase Authentication or a server with secure sessions.</p></div><div class="panel"><h2>Backup & Reset</h2><div class="actions-row"><button class="btn pale" onclick="exportCSV()">Export CSV</button><button class="btn pale" onclick="downloadJSON()">Download Full JSON</button><button class="btn danger" onclick="resetAll()">Reset Local Data</button></div></div>`,
myprofile:()=>{let t=team(currentUser.teamId);return `<div class="panel"><h2>Welcome, ${esc(currentUser.name)}</h2><div class="stats"><div class="stat"><span>Student ID</span><b>${esc(currentUser.id)}</b></div><div class="stat"><span>Team</span><b>${esc(t?.name||'—')}</b></div></div><p><b>Captain:</b> ${esc(t?.captain||'Not assigned')}</p><p><b>Food / Team identity:</b> ${esc(t?.food||'—')}</p><p><b>Phone:</b> ${esc(currentUser.phone||'—')}</p><p><b>Class / Batch:</b> ${esc(currentUser.className||'—')}</p></div>`},
myschedule:()=>`<div class="panel"><h2>My Team Schedule</h2>${db.schedule.map(s=>`<p><b>${s.date} • ${s.time}</b> — ${esc(s.activity)}<br><span class="mini">${esc(ev(s.eventId)?.name||'')} • In-charge: ${esc(s.person||'—')}</span></p>`).join('')}</div>`,
myresults:()=>{let t=team(currentUser.teamId);return `<div class="panel"><h2>${esc(t?.name||'My Team')} Results</h2><table><tr><th>Event</th><th>Average score</th><th>Maximum</th></tr>${db.events.map(e=>{let a=db.marks.filter(m=>m.eventId===e.id&&m.teamId===t?.id);return `<tr><td>${esc(e.name)}</td><td>${a.length?(a.reduce((s,m)=>s+m.score,0)/a.length).toFixed(1):'Pending'}</td><td>${e.max}</td></tr>`}).join('')}</table></div><div class="panel"><h2>Overall leaderboard</h2>${leaderTable()}</div>`},
mynotices:()=>db.notices.filter(n=>n.published).map(n=>`<div class="notice"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${n.date}</small></div>`).join('')||'<div class="empty">No notices yet.</div>',
mycertificates:()=>db.certificates.filter(c=>c.userId===currentUser.id).map(c=>`<div class="notice"><b>${esc(c.title)}</b><p>${esc(c.achievement)} • ${c.date}</p><button class="btn" onclick="printCertificate(${c.id})">Print Certificate</button></div>`).join('')||'<div class="empty">No certificates issued yet.</div>'};
function studentCount(){return db.teams.reduce((s,t)=>s+t.members.filter(m=>m.name.trim()).length,0)}function overallScores(){return db.teams.map(t=>{let total=0,count=0;db.events.forEach(e=>{let a=db.marks.filter(m=>m.eventId===e.id&&m.teamId===t.id);if(a.length){total+=a.reduce((s,m)=>s+m.score,0)/a.length/e.max*100;count++}});return{team:t,total,count}}).sort((a,b)=>b.total-a.total)}function leaderTable(){return `<div class="tablewrap"><table><tr><th>Rank</th><th>Team</th><th>Points</th><th>Events scored</th></tr>${overallScores().map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.team.name)}</td><td>${r.total.toFixed(2)}</td><td>${r.count}/${db.events.length}</td></tr>`).join('')}</table></div>`}
function renderPublic(){$('publicEvents').innerHTML=db.events.map(e=>`<article class="event-card"><span class="tag">${esc(e.category)}</span><h3>${esc(e.name)}</h3><p>${esc(e.desc||'ECL competition')}</p><div class="event-meta"><span>📅 ${e.date}</span><span>${esc(e.status)}</span></div></article>`).join('');$('publicLeaderboard').innerHTML=leaderTable();$('publicNotices').innerHTML=db.notices.filter(n=>n.published).map(n=>`<article class="notice"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${n.date}</small></article>`).join('')||'<div class="empty">No announcements published.</div>';$('publicGallery').innerHTML=db.gallery.length?db.gallery.map(g=>`<article class="gallery-item">${g.type==='Video'?`<video src="${esc(g.url)}" controls></video>`:`<img src="${esc(g.url)}" alt="${esc(g.caption)}" loading="lazy">`}<p>${esc(g.caption)}</p></article>`).join(''):'<div class="empty">Gallery updates will appear here.</div>'}
function eventForm(id){editEventId=id||null;let e=id?ev(id):{name:'',category:'Other',date:'',max:100,status:'Planned',venue:'Ekalavya Classes',desc:''};$('eventFormHost').innerHTML=`<div class="panel"><h2>${id?'Edit':'Add'} Event</h2><div class="formgrid"><label>Name<input id="efName" value="${esc(e.name)}"></label><label>Category<input id="efCat" value="${esc(e.category)}"></label><label>Date<input type="date" id="efDate" value="${e.date}"></label><label>Maximum marks<input type="number" id="efMax" value="${e.max}"></label><label>Status<select id="efStatus">${['Planned','Registration Open','Completed','Cancelled'].map(s=>`<option ${e.status===s?'selected':''}>${s}</option>`).join('')}</select></label><label>Venue<input id="efVenue" value="${esc(e.venue)}"></label><label class="span2">Description<textarea id="efDesc">${esc(e.desc)}</textarea></label></div><button class="btn" onclick="saveEventForm()">Save Event</button> <button class="btn pale" onclick="goTab('events')">Cancel</button></div>`}
function saveEventForm(){let o={id:editEventId||Date.now(),name:$('efName').value.trim(),category:$('efCat').value,date:$('efDate').value,max:+$('efMax').value,status:$('efStatus').value,venue:$('efVenue').value,desc:$('efDesc').value};if(!o.name||!o.date||o.max<1)return alert('Event name, date and valid maximum marks required.');if(editEventId)db.events=db.events.map(x=>x.id===editEventId?o:x);else{db.events.push(o);db.criteria[o.id]=[['Participation',25],['Skill / Quality',25],['Presentation',25],['Creativity',25]]}save();goTab('events')}
function deleteEvent(id){if(confirm('Delete this event and related scores/schedule?')){db.events=db.events.filter(e=>e.id!==id);db.marks=db.marks.filter(m=>m.eventId!==id);db.schedule=db.schedule.filter(s=>s.eventId!==id);delete db.criteria[id];save();goTab('events')}}function saveTeamCards(){document.querySelectorAll('[data-team]').forEach(c=>{let t=team(c.dataset.team);t.name=c.querySelector('.tn').value;t.captain=c.querySelector('.tc').value;t.food=c.querySelector('.tf').value;t.members=[...c.querySelectorAll('.mn')].map((m,i)=>({name:m.value,phone:c.querySelectorAll('.mp')[i].value}))});save();alert('Teams saved')}
function createStudent(e){e.preventDefault();let id=$('newSid').value.trim();if(db.users.some(u=>u.id.toLowerCase()===id.toLowerCase()))return alert('Student ID already exists');let u={id,name:$('newSname').value.trim(),password:$('newSpass').value,role:'student',teamId:+$('newSteam').value,phone:$('newSphone').value,className:$('newSclass').value,active:true};db.users.push(u);let t=team(u.teamId),slot=t.members.find(m=>!m.name);if(slot){slot.name=u.name;slot.phone=u.phone}save();goTab('students');alert('Student account created. Share credentials privately.')}
function toggleStudent(id){let u=db.users.find(x=>x.id===id);u.active=u.active===false?true:false;save();goTab('students')}function deleteStudent(id){if(confirm('Delete this student login?')){db.users=db.users.filter(u=>u.id!==id);save();goTab('students')}}
function addScheduleRow(){db.schedule.push({date:'',time:'09:00',activity:'New activity',eventId:db.events[0]?.id||0,person:'',notes:''});save();goTab('schedule')}function saveScheduleRows(){db.schedule.forEach((s,i)=>{s.date=$('sd'+i).value;s.time=$('st'+i).value;s.activity=$('sa'+i).value;s.eventId=+$('se'+i).value;s.person=$('sp'+i).value;s.notes=$('sn'+i).value});save();alert('Schedule saved')}
function addScore(tid){let eid=+$('scoreEvent').value||db.events[0]?.id,n=Number($('score'+tid).value),judge=$('judgeName').value.trim(),e=ev(eid);if(!judge)return alert('Judge name required');if(!Number.isFinite(n)||n<0||n>e.max)return alert(`Marks must be between 0 and ${e.max}`);db.marks.push({eventId:eid,teamId:tid,judge,score:n,at:new Date().toISOString()});save();goTab('scores')}function saveAttendanceRows(){let eid=+$('attEvent').value;db.teams.forEach(t=>t.members.forEach((m,i)=>{if(!m.name)return;let id=`${t.id}-${i}`;db.attendance[`${eid}-${t.id}-${i}`]={status:$('as'+id).value,time:$('at'+id).value,note:$('an'+id).value}}));save();alert('Attendance saved')}
function saveRuleRows(){db.rules=db.rules.map((r,i)=>$('rule'+i).value);save();alert('Rules saved')}function addNotice(e){e.preventDefault();db.notices.unshift({id:Date.now(),title:$('noticeTitle').value,body:$('noticeBody').value,date:new Date().toISOString().slice(0,10),published:true});save();goTab('notices')}function toggleNotice(id){let n=db.notices.find(x=>x.id===id);n.published=!n.published;save();goTab('notices')}function deleteNotice(id){db.notices=db.notices.filter(n=>n.id!==id);save();goTab('notices')}function addGallery(e){e.preventDefault();db.gallery.unshift({id:Date.now(),url:$('mediaUrl').value,type:$('mediaType').value,caption:$('mediaCaption').value});save();goTab('galleryAdmin')}function deleteGallery(id){db.gallery=db.gallery.filter(g=>g.id!==id);save();goTab('galleryAdmin')}
function issueCertificate(e){e.preventDefault();let u=db.users.find(x=>x.id===$('certUser').value);if(!u)return;db.certificates.push({id:Date.now(),userId:u.id,name:u.name,title:$('certTitle').value,achievement:$('certAchievement').value,date:new Date().toISOString().slice(0,10)});save();goTab('certificates')}function printCertificate(id){let c=db.certificates.find(x=>x.id===id);let w=window.open('','_blank');w.document.write(`<html><head><title>ECL Certificate</title><style>body{font-family:Georgia;text-align:center;padding:70px;border:12px double #c79a31;color:#14284f}h1{font-size:40px}h2{font-size:30px;color:#a47717}p{font-size:18px}</style></head><body><h1>EKALAVYA CHAMPIONS LEAGUE</h1><h2>${esc(c.title)}</h2><p>This certificate is proudly presented to</p><h1>${esc(c.name)}</h1><p>For ${esc(c.achievement)}</p><p>Date: ${c.date}</p><p>____________________<br>Authorized Signatory</p></body></html>`);w.document.close();w.print()}
function exportCSV(){let rows=[['Event','Category','Date','Team','Judge','Score','Max']];db.marks.forEach(m=>{let e=ev(m.eventId);rows.push([e?.name,e?.category,e?.date,team(m.teamId)?.name,m.judge,m.score,e?.max])});download('ECL_Results.csv',rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\n'),'text/csv;charset=utf-8')}function downloadJSON(){download('ECL_Full_Backup.json',JSON.stringify(db,null,2),'application/json')}function download(n,d,t){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+d],{type:t}));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}function resetAll(){if(confirm('Reset all local ECL data? Download a backup first.')){db=structuredClone(defaults);save();goTab('dashboard')}}
function jsonp(url){return new Promise((resolve,reject)=>{let cb='eclcb'+Date.now(),s=document.createElement('script'),timer=setTimeout(()=>{clean();reject(Error('Request timeout'))},15000);function clean(){clearTimeout(timer);delete window[cb];s.remove()}window[cb]=d=>{clean();resolve(d)};s.onerror=()=>{clean();reject(Error('Could not reach Google Sheet'))};s.src=url+(url.includes('?')?'&':'?')+'callback='+cb;document.body.appendChild(s)})}async function connectSheet(){api=$('apiUrl').value.trim();key=$('apiKey').value.trim();if(!api||!key)return alert('Apps Script URL and access key required');localStorage.eclUrl=api;localStorage.eclKey=key;await uploadSheet()}async function uploadSheet(){if(!api)return;try{let payload=encodeURIComponent(JSON.stringify({key,action:'save',state:db}));let r=await jsonp(api+'?payload='+payload);if(!r.ok)throw Error(r.error);$('sync').textContent='Google Sheet connected';alert('Data uploaded to Google Sheet')}catch(e){alert('Sync failed: '+e.message)}}async function refreshSheet(){if(!api)return alert('Connect Google Sheets in Settings first');try{let r=await jsonp(api+'?action=load&key='+encodeURIComponent(key));if(!r.ok)throw Error(r.error);if(r.state){db={...structuredClone(defaults),...r.state};localStorage.eclDB=JSON.stringify(db);renderPublic();goTab(activeTab)}$('sync').textContent='Sheet synced';alert('Sheet data loaded')}catch(e){alert('Sync error: '+e.message)}}
renderPublic();if(api)$('sync').textContent='Sheet configured';


/* ==========================================
   ECL PREMIUM SCROLL REVEAL ANIMATION
   Existing app.js functions remain unchanged
========================================== */

(function () {

    // Reduced motion accessibility
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    // Animation CSS
    const style = document.createElement("style");

    style.textContent = `

        .ecl-reveal {
            opacity: 0;
            transform: translateY(35px);
            transition:
                opacity .8s ease,
                transform .8s cubic-bezier(.2,.8,.2,1);
        }

        .ecl-reveal.ecl-visible {
            opacity: 1;
            transform: translateY(0);
        }

        .ecl-reveal-left {
            opacity: 0;
            transform: translateX(-35px);
            transition: all .8s ease;
        }

        .ecl-reveal-left.ecl-visible {
            opacity: 1;
            transform: translateX(0);
        }

        .ecl-reveal-right {
            opacity: 0;
            transform: translateX(35px);
            transition: all .8s ease;
        }

        .ecl-reveal-right.ecl-visible {
            opacity: 1;
            transform: translateX(0);
        }

        .ecl-reveal-scale {
            opacity: 0;
            transform: scale(.92);
            transition: all .7s ease;
        }

        .ecl-reveal-scale.ecl-visible {
            opacity: 1;
            transform: scale(1);
        }

        .event-card,
        .gallery-item,
        .notice,
        .stat {
            transition:
                transform .35s ease,
                box-shadow .35s ease;
        }

        .event-card:hover,
        .gallery-item:hover,
        .stat:hover {
            transform: translateY(-7px);
        }

    `;

    document.head.appendChild(style);


    // Scroll Observer
    const observer = new IntersectionObserver((entries) => {

        entries.forEach(entry => {

            if (entry.isIntersecting) {

                entry.target.classList.add("ecl-visible");

                observer.unobserve(entry.target);

            }

        });

    }, {
        threshold: 0.12
    });


    // Elements to animate
    function initECLAnimations() {

        const elements = document.querySelectorAll(

            "#publicSite .section, " +
            "#publicSite .event-card, " +
            "#publicSite .notice, " +
            "#publicSite .gallery-item, " +
            "#publicSite .section-head, " +
            "#portalContent .panel, " +
            "#portalContent .stat, " +
            "#portalContent .teamcard"

        );

        elements.forEach((element, index) => {

            if (element.dataset.eclAnimated) return;

            element.dataset.eclAnimated = "true";

            element.classList.add("ecl-reveal");

            element.style.transitionDelay =
                (index % 4) * 100 + "ms";

            observer.observe(element);

        });

    }


    // Observe initial page
    initECLAnimations();


    // Observe dynamically updated content
    const mutationObserver = new MutationObserver(() => {

        initECLAnimations();

    });

    mutationObserver.observe(document.body, {
        childList: true,
        subtree: true
    });


    // Recheck after public rendering
    window.addEventListener("load", initECLAnimations);


    console.log("🏆 ECL Premium Animation Activated!");

})();