"use strict";
const $ = (s, base=document) => base.querySelector(s);
const $$ = (s, base=document) => [...base.querySelectorAll(s)];
const root = $("#root");
const modal = $("#modal");
const toast = $("#toast");
let config = {demo:false,crops:[]}, data=null, page="overview", authMode="login";
let latestMatch=null, toastTimer=null;
const icons = {
  leaf:'<path d="M20 4C12 4 5 7 5 15c0 3 2 5 5 5 8 0 10-9 10-16Z"/><path d="M4 21c3-6 7-10 13-13"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  box:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 5v5m8-5v5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  truck:'<path d="M3 5h12v12H3zM15 9h3l3 4v4h-6"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  cart:'<path d="M3 4h2l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
  chart:'<path d="M3 3v18h18M7 16v-5m5 5V7m5 9V4"/>',
  activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  logout:'<path d="M10 3H4v18h6M10 12h11m-4-4 4 4-4 4"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  chevron:'<path d="m9 18 6-6-6-6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  warning:'<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3h.01"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/>',
  spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  rupee:'<path d="M6 4h12M6 8h12M7 4c8 0 8 8 0 8l9 8"/>',
  receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm4 5h6m-6 4h6m-6 4h4"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  switch:'<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>',
  shield:'<path d="m12 3 8 3v6c0 4-5 8-8 9-3-1-8-5-8-9V6l8-3Zm-4 9 3 3 5-6"/>',
};
function icon(name,size=19){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.leaf)+'</svg>';}
const emoji={Tomatoes:"🍅",Potatoes:"🥔",Onions:"🧅",Carrots:"🥕",Cauliflower:"🥦",Mangoes:"🥭",Bananas:"🍌",Guavas:"🍐",Spinach:"🥬"};
const esc = x => String(x??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const num = x => Number(x||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const money = x => "₹"+num(x);
const kg = x => num(x)+" kg";
const id = (x,prefix="HR-") => prefix+String(x).padStart(4,"0");
const when = x => new Date(x).toLocaleString("en-IN",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const left = h => h<=0?"Expired":h<1?Math.max(1,Math.round(h*60))+" min":num(Math.round(h*10)/10)+" h";
const stateName = status => String(status).replaceAll("_"," ");
const badge = status => '<span class="badge '+esc(status)+'">'+esc(stateName(status))+'</span>';
const crop = name => '<div class="produce"><span class="produce-icon">'+(emoji[name]||"🌿")+'</span><strong>'+esc(name)+'</strong></div>';
const initials = name => name.trim().split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join("");
const logo = () => '<div class="brand"><span class="logo">'+icon("leaf",26)+'</span><span class="brandtext">HarvestRelay <em>AI</em><small>ADAPTICS 2026</small></span></div>';
function button(text,action,opts={}){
  return '<button type="'+(opts.type||"button")+'" class="btn '+(opts.cls||"primary")+(opts.compact?" compact":"")+'" data-action="'+esc(action)+'" '+(opts.id!==undefined?'data-id="'+esc(opts.id)+'"':"")+(opts.disabled?" disabled":"")+'>'+ (opts.icon?icon(opts.icon,17):"")+esc(text)+'</button>';
}
function field(label,name,value="",type="text",attrs=""){
  return '<div class="field"><label for="'+esc(name)+'">'+esc(label)+'</label><input id="'+esc(name)+'" name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+attrs+' required></div>';
}
function cropField(value="Tomatoes"){return '<div class="field"><label for="crop">Produce type</label><select id="crop" name="crop">'+config.crops.map(x=>'<option value="'+esc(x)+'" '+(x===value?"selected":"")+'>'+esc(x)+'</option>').join("")+'</select></div>';}
function selectField(label,name,items){return '<div class="field"><label for="'+name+'">'+label+'</label><select id="'+name+'" name="'+name+'">'+items.map(x=>'<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>').join("")+'</select></div>';}
function note(text,warn=false){return '<div class="notice '+(warn?"warn":"")+'">'+esc(text)+'</div>';}
function empty(text){return '<div class="empty">'+icon("box",30)+esc(text)+'</div>';}
function notify(text,error=false){toast.textContent=text;toast.className="toast show"+(error?" error":"");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.className="toast",4800);}
async function api(path,method="GET",body){
  const opts={method,credentials:"same-origin",headers:{"Content-Type":"application/json"}};
  if(body!==undefined)opts.body=JSON.stringify(body);
  const res=await fetch("/api"+path,opts);
  let payload;try{payload=await res.json();}catch{payload={detail:"Server returned an unexpected response."};}
  if(!res.ok){
    const detail=Array.isArray(payload.detail)?payload.detail.map(x=>x.loc?.slice(-1)[0]+": "+x.msg).join("; "):payload.detail;
    if(res.status===401&&data){data=null;closeModal();renderAuth();}
    throw new Error(detail||"Request failed.");
  }
  return payload;
}
async function refresh(render=true){data=await api("/state");if(render)renderApp();}
async function signin(email,password){await api("/login","POST",{email,password});page="overview";await refresh();notify("Welcome to HarvestRelay.");}
function renderAuth(){
  const signup=authMode==="register";
  root.innerHTML='<div class="auth"><div class="auth-art">'+logo()+'<div><div class="eyebrow">Agriculture · Rural livelihoods</div><h1>Every harvest deserves a buyer.</h1><p>Match time-sensitive produce to nearby demand, pool collection and verify what reaches buyers.</p></div><small>HarvestRelay AI · Adaptics Open Innovation</small></div><div class="auth-content"><div class="auth-card"><div class="auth-logo-mobile">'+logo()+'</div><div class="eyebrow">'+(signup?"Join the network":"Welcome back")+'</div><h1>'+(signup?"Create your account":"Sign in to HarvestRelay")+'</h1><p class="intro">'+(signup?"Register as a farmer or buyer. FPO accounts are provisioned by an administrator.":"Your farm-to-market workflow, all in one place.")+'</p><form id="auth-form">'+(signup?field("Full name / organisation","name","","text",'maxlength="90"')+selectField("Account role","role",[["farmer","Farmer"],["buyer","Buyer"]])+field("Location / collection point","location","","text",'maxlength="90"'):"")+field("Email","email","","email",'autocomplete="username"')+field("Password","password","","password",'minlength="'+(signup?8:1)+'" autocomplete="'+(signup?"new-password":"current-password")+'"')+button(signup?"Create account":"Sign in","", {type:"submit",icon:"arrow",cls:"primary full"})+'</form><p class="auth-switch">'+(signup?'Already registered? <button class="text-link" data-action="auth-login">Sign in</button>':'New to HarvestRelay? <button class="text-link" data-action="auth-register">Create an account</button>')+'</p>'+(config.demo&&!signup?'<div class="divider">Explore sample accounts</div><div class="demo-roles">'+[["Farmer portal","farmer","leaf"],["Retail buyer","buyer","cart"],["Food processor","processor","box"],["FPO operator","fpo","truck"],["Market buyer","sunrise","cart"]].map(x=>button(x[0],"demo-login",{id:x[1],icon:x[2],cls:"secondary"})).join("")+'</div><p class="footertext">Demo password: Harvest2026! · Sample data only</p>':"")+'</div></div></div>';
}
const navByRole = {farmer:[["overview","Overview","grid"],["lots","My harvest lots","box"],["intake","New harvest","plus"],["orders","Allocations","cart"],["impact","Impact ledger","chart"],["activity","Activity","activity"]],buyer:[["overview","Overview","grid"],["demands","My demand","cart"],["new-demand","Register demand","plus"],["orders","Incoming offers","box"],["impact","Delivery ledger","chart"],["activity","Activity","activity"]],fpo:[["overview","Overview","grid"],["lots","Harvest network","box"],["demands","Buyer demand","cart"],["orders","Collection queue","truck"],["runs","Collection runs","pin"],["impact","Impact ledger","chart"],["activity","Activity","activity"]]};
const roleTitle={farmer:"Farmer workspace",buyer:"Buyer workspace",fpo:"FPO operations"};
function renderApp(){
  const user=data.user;
  if(!navByRole[user.role].some(x=>x[0]===page))page="overview";
  root.innerHTML='<div class="app"><aside class="sidebar" id="sidebar">'+logo()+'<div><div class="side-caption">'+roleTitle[user.role]+'</div><nav class="nav">'+navByRole[user.role].map(x=>'<button data-action="nav" data-id="'+x[0]+'" class="'+(page===x[0]?"active":"")+'">'+icon(x[2])+esc(x[1])+'</button>').join("")+'</nav></div><div class="side-bottom">'+(data.demo?'<div class="side-help"><strong>Hackathon dataset</strong>Sample records and estimated logistics. Switch accounts to demonstrate the complete workflow.</div>'+button("Switch demo role","switch",{icon:"switch",cls:"signout"}):"")+button("Sign out","logout",{icon:"logout",cls:"signout"})+'</div></aside><main class="main"><header class="topbar"><div class="top-left"><button class="iconbtn mobile-menu" data-action="toggle-menu" aria-label="Toggle menu">'+icon("menu")+'</button><span>'+roleTitle[user.role]+'</span>'+icon("chevron",14)+'<strong>'+esc(navByRole[user.role].find(x=>x[0]===page)[1])+'</strong></div><div class="tools">'+(data.demo?'<span class="demo-pill">Sample workspace</span>':"")+'<button class="iconbtn" data-action="refresh" aria-label="Refresh dashboard">'+icon("refresh",18)+'</button><div class="namebox"><div class="avatar">'+esc(initials(user.name))+'</div><div><strong>'+esc(user.name)+'</strong><small>'+esc(user.role)+'</small></div></div></div></header><div class="content" id="content">'+pageHtml()+'<p class="footertext">HarvestRelay AI · Verified delivery records, estimated financial values. '+(data.demo?"Sample prototype workspace.":"")+'</p></div></main></div>';
}
function go(next){page=next;renderApp();window.scrollTo({top:0,behavior:"instant"});}
function heading(title,sub,action=""){return '<div class="heading"><div><div class="eyebrow">'+roleTitle[data.user.role]+'</div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>'+action+'</div>';}
function panel(title,body,action="",sub=""){return '<section class="panel"><div class="panel-head"><div><h2>'+esc(title)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':"")+'</div>'+action+'</div>'+body+'</section>';}
function metric(label,value,sub,ic){return '<div class="metric"><div class="metric-header">'+esc(label)+'<span class="metric-icon">'+icon(ic,20)+'</span></div><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></div>';}
function metrics(){
  const m=data.metrics,r=data.user.role;
  if(r==="buyer")return '<div class="metrics">'+metric("Available demand",kg(m.available_demand),"Unreserved active capacity","cart")+metric("Open offers",num(m.active_orders),"Pending or in transit","box")+metric("Delivered produce",kg(m.delivered_kg),"Confirmed received weight","check")+metric("Gross purchase value",money(m.gross),"Confirmed delivered orders","rupee")+'</div>';
  return '<div class="metrics">'+metric("Listed harvest",kg(m.listed_kg),"Non-cancelled listed produce","box")+metric("Delivered produce",kg(m.delivered_kg),"Confirmed delivery weight","check")+metric("Net farmer value",money(m.net),"Gross less estimated fee","rupee")+metric("Active allocations",num(m.active_orders),"Offers through pickup","truck")+'</div>';
}
function activity(limit=30){const a=data.activity.slice(0,limit);return a.length?'<div class="activity-list">'+a.map(x=>'<div class="activity"><span class="dot '+esc(x.kind)+'">'+icon(x.kind==="warning"?"warning":x.kind==="success"?"check":"activity",17)+'</span><div><strong>'+esc(x.message)+'</strong><small>'+when(x.created_at)+'</small></div></div>').join("")+'</div>':empty("No activity yet.");}
function lotTable(list=data.lots){return list.length?'<div class="tablewrap"><table><thead><tr><th>Crop / lot</th><th>Quantity</th><th>Pickup</th><th>Status</th><th>Action</th></tr></thead><tbody>'+list.map(l=>'<tr><td>'+crop(l.crop)+'<small>'+id(l.id)+' · '+esc(l.location)+'</small></td><td><strong>'+kg(l.quantity)+'</strong><small>'+kg(l.remaining)+' available</small></td><td class="'+(l.hours_left<=6&&l.hours_left>0?"urgent":"")+'">'+left(l.hours_left)+'</td><td>'+badge(l.status)+'</td><td>'+button("Details","lot-detail",{id:l.id,cls:"secondary",compact:true})+'</td></tr>').join("")+'</tbody></table></div>':empty("No lots to display.");}
function overview(){
  const r=data.user.role, first=data.user.name.split(" ")[0], act=r==="farmer"?"intake":r==="buyer"?"new-demand":"orders";
  const label=r==="farmer"?"List surplus produce":r==="buyer"?"Register demand":"Review collection queue";
  const h=r==="farmer"?"Find a buyer while your harvest is fresh.":r==="buyer"?"Source fresh local produce with confidence.":"Keep every collection moving on time.";
  const p=r==="farmer"?"Use voice or text intake to list harvest, compare feasible buyers and confirm an allocation.":r==="buyer"?"Register available buying capacity, review matched lots and keep track of verified deliveries.":"Pool buyer-approved allocations, record manual inspection and track confirmed delivery receipts.";
  return heading("Good to see you, "+first,"Here's what's happening across your HarvestRelay workspace.",button(label,"nav",{id:act,icon:"plus"}))+'<section class="hero"><div class="hero-content"><div class="eyebrow">Smart harvest recovery</div><h2>'+h+'</h2><p>'+p+'</p>'+button(label,"nav",{id:act,icon:"arrow",cls:"light"})+'</div></section>'+metrics()+'<div class="grid2">'+panel(r==="buyer"?"Incoming allocations":"Recent harvest lots",r==="buyer"?orderTable(data.orders.slice(0,4)):lotTable(data.lots.slice(0,4)),button("View all","nav",{id:r==="buyer"?"orders":"lots",cls:"secondary",compact:true,icon:"chevron"}))+panel("Recent activity",activity(5),button("View all","nav",{id:"activity",cls:"secondary",compact:true}))+'</div>';
}
function lotCards(list=data.lots){
  return list.length?'<div class="lot-grid">'+list.map(l=>'<article class="lot-card"><div class="top">'+crop(l.crop)+badge(l.status)+'</div><div class="sub">'+id(l.id)+' · '+esc(l.farmer)+'</div><div class="quantity">'+kg(l.quantity)+'</div><div class="card-row"><span>Allocated / delivered</span><strong>'+kg(l.committed)+'</strong></div><div class="progress-track"><span style="width:'+Math.min(100,100*l.committed/l.quantity)+'%"></span></div><div class="card-row"><span>'+icon("pin",15)+' '+esc(l.location)+'</span><span class="'+(l.hours_left<=6&&l.hours_left>0?"urgent":"")+'">'+icon("clock",15)+' '+left(l.hours_left)+'</span></div><div class="actions">'+button("Details","lot-detail",{id:l.id,cls:"secondary",compact:true})+((l.remaining>0&&l.hours_left>0&&!l.cancelled)?button(data.user.role==="farmer"?"Find matches":"Preview matches","match",{id:l.id,icon:"spark",compact:true}):"")+'</div></article>').join("")+'</div>':empty("No matching harvest lots.");
}
function lots(){return heading(data.user.role==="farmer"?"My harvest lots":"Harvest network","Review inventory, remaining capacity and farmer-reported pickup deadlines.",data.user.role==="farmer"?button("New harvest","nav",{id:"intake",icon:"plus"}):"")+'<div class="toolbar"><div class="search">'+icon("search",17)+'<input id="lot-search" placeholder="Search crops, growers or lot ID" aria-label="Search lots"></div><select id="lot-filter" aria-label="Lot status" style="width:auto"><option value="">All statuses</option>'+["open","allocated","delivered","partial","expired","cancelled"].map(s=>'<option value="'+s+'">'+stateName(s)+'</option>').join("")+'</select></div><div id="lot-list">'+lotCards()+'</div>';}
function intake(){
  return heading("List a new harvest","Tell us what is available. Review the extracted details before publishing.")+'<div class="grid2 equal">'+panel("Voice & text assistant",'<div class="voice-box"><div class="flex"><span class="metric-icon">'+icon("spark",21)+'</span><div><h3>Harvest intake</h3><p>Hindi or English transcript</p></div></div><textarea id="transcript" maxlength="1000" placeholder="I have 120 kg tomatoes, pickup within 6 hours."></textarea><div class="flex"><select id="speech-lang" aria-label="Speech language"><option value="en-IN">English (India)</option><option value="hi-IN">Hindi</option></select>'+button("Speak","speech",{icon:"mic",cls:"light"})+button("Extract details","parse",{icon:"spark",cls:"secondary"})+button("Read back","readback",{icon:"activity",cls:"secondary"})+'</div><p class="voice-hint" id="voice-status">Voice requires a compatible browser and microphone permission; typing always works.</p></div><div style="margin-top:15px">'+note("Local field extraction recognises crop, numerical weight and pickup time. Confirm every field; AI does not judge food safety.")+'</div>')+panel("Batch details",'<form id="lot-form">'+cropField()+'<div class="form-grid">'+field("Weight (kg)","quantity","","number",'min=".01" max="100000" step=".01"')+field("Pickup within (hours)","hours","","number",'min=".01" max="168" step=".01"')+'</div>'+field("Collection point","location",data.user.location,"text",'maxlength="90"')+'<div class="field"><label for="notes">Notes / grade description</label><textarea id="notes" name="notes" maxlength="500" placeholder="Describe condition, packing and any buyer requirements."></textarea></div>'+note("Pickup deadline is farmer-reported. Saleability must be checked by the buyer and FPO before collection.")+'<div style="margin-top:14px">'+button("Publish harvest lot","",{type:"submit",icon:"plus",cls:"primary full"})+'</div></form>')+'</div>';
}
function demands(){
  let r=data.user.role;
  const ds=data.demands;
  return heading(r==="buyer"?"My buying demand":"Buyer demand network","Review crop requirements, available capacity, offer price and estimated pickup.",r==="buyer"?button("New demand","nav",{id:"new-demand",icon:"plus"}):"")+
  panel("Registered demand",ds.length?'<div class="tablewrap"><table><thead><tr><th>Crop</th><th>Buyer</th><th>Available / total</th><th>Offer</th><th>ETA</th><th>Quality</th><th>Status</th>'+(r==="buyer"?"<th>Action</th>":"")+'</tr></thead><tbody>'+ds.map(d=>'<tr><td>'+crop(d.crop)+'</td><td><strong>'+esc(d.buyer)+'</strong><small>'+esc(d.destination)+'</small></td><td>'+kg(d.remaining)+' / '+kg(d.capacity)+'</td><td>'+money(d.price)+'/kg</td><td>'+num(d.eta)+' h<small>'+num(d.distance)+' km est.</small></td><td>'+esc(d.quality)+'</td><td>'+badge(d.active?"active":"paused")+'</td>'+(r==="buyer"?'<td>'+button(d.active?"Pause":"Resume","toggle-demand",{id:d.id,cls:"secondary",compact:true})+'</td>':"")+'</tr>').join("")+'</tbody></table></div>':empty("Register buyer demand to start receiving offers."));
}
function newDemand(){
  return heading("Register buying demand","Publish the capacity and price you can accept.")+'<div class="grid2 equal">'+panel("Demand details",'<form id="demand-form">'+cropField()+'<div class="form-grid">'+field("Capacity (kg)","capacity","","number",'min=".01" max="100000" step=".01"')+field("Offer price (₹/kg)","price","","number",'min=".01" max="100000" step=".01"')+field("Estimated distance (km)","distance","","number",'min="0" max="2000" step=".1"')+field("Estimated pickup time (h)","eta","","number",'min=".01" max="168" step=".01"')+'</div>'+field("Delivery destination","destination",data.user.location,"text",'maxlength="90"')+selectField("Quality requirements","quality",[["Retail grade","Retail grade"],["Processing grade","Processing grade"],["Buyer inspection required","Buyer inspection required"]])+button("Publish demand","",{type:"submit",icon:"plus",cls:"primary full"})+'</form>')+panel("How matching works",'<div class="activity-list">'+[["Deadline","Only buyers with estimated pickup before the reported cutoff are ranked."],["Capacity","Reserved orders reduce available capacity immediately."],["Payout","Farmer sees price, estimated shared fee and net before acceptance."],["Verification","Confirm each offer and manually inspect the batch before pickup."]].map(x=>'<div class="activity"><span class="dot">'+icon("check",16)+'</span><div><strong>'+x[0]+'</strong><small>'+x[1]+'</small></div></div>').join("")+'</div>'+note("Distances and pickup times are entered estimates. Live road routing and payment integration are outside the MVP."))+'</div>';
}
function orderActions(o){
  const r=data.user.role;let a=button("Details","order-detail",{id:o.id,cls:"secondary",compact:true});
  if(o.status==="pending"&&r==="buyer")a+=button("Accept","decision",{id:o.id,compact:true,icon:"check"})+button("Reject","reject",{id:o.id,compact:true,cls:"danger"});
  if(o.status==="pending"&&r==="farmer")a+=button("Cancel","cancel-order",{id:o.id,compact:true,cls:"danger"});
  if(["accepted","scheduled"].includes(o.status)&&r==="fpo")a+=button("Release","release-order",{id:o.id,compact:true,cls:"danger"});
  if(o.status==="scheduled"&&r==="fpo")a+=button("Inspect & collect","inspect",{id:o.id,compact:true,icon:"shield"});
  if(o.status==="picked_up"&&r==="fpo")a+=button("Confirm delivery","deliver",{id:o.id,compact:true,icon:"check"});
  return '<div class="actions">'+a+'</div>';
}
function orderTable(os=data.orders,selectable=false){
  return os.length?'<div class="tablewrap"><table><thead><tr>'+(selectable?"<th>Select</th>":"")+'<th>Order</th><th>Counterparty</th><th>Allocated</th><th>Status</th><th>Action</th></tr></thead><tbody>'+os.map(o=>'<tr>'+(selectable?'<td>'+(o.status==="accepted"?'<input type="checkbox" class="run-select" value="'+o.id+'" aria-label="Select '+id(o.id,"HR-O")+'">':"—")+'</td>':"")+'<td>'+crop(o.crop)+'<small>'+id(o.id,"HR-O")+'</small></td><td><strong>'+esc(data.user.role==="buyer"?o.farmer:o.buyer)+'</strong><small>'+esc(o.location)+'</small></td><td><strong>'+kg(o.kg)+'</strong><small>'+money(o.price)+'/kg</small></td><td>'+badge(o.status)+'</td><td>'+orderActions(o)+'</td></tr>').join("")+'</tbody></table></div>':empty("No allocations yet. Matches appear here once the farmer reserves buyer demand.");
}
function orders(){
  const r=data.user.role;
  return heading(r==="farmer"?"My allocations":r==="buyer"?"Incoming offers":"Collection queue",r==="fpo"?"Select buyer-accepted orders from the same collection point to create a pooled run.":"Track offers from reservation to delivery receipt.",r==="fpo"?button("Create pooled run","create-run",{icon:"truck"}):"")+'<div class="toolbar"><select id="order-filter" style="width:auto" aria-label="Order status"><option value="">All orders</option>'+["pending","accepted","scheduled","picked_up","delivered","rejected","cancelled"].map(s=>'<option value="'+s+'">'+stateName(s)+'</option>').join("")+'</select>'+(r==="fpo"?'<span class="demo-pill">Manual inspection required</span>':"")+'</div>'+panel("Order register",'<div id="order-list">'+orderTable(data.orders,r==="fpo")+'</div>');
}
function runs(){
  const cards=data.runs.map(run=>{
    const orders=data.orders.filter(o=>o.run_id===run.id).sort((a,b)=>a.distance-b.distance);
    const stops=[...new Set(orders.map(o=>o.destination))];
    return '<div class="run-card"><div class="panel-head"><div><h3>'+id(run.id,"HR-R")+' · '+esc(run.location)+'</h3><p>'+orders.length+' allocation(s) · '+kg(orders.reduce((a,o)=>a+o.kg,0))+' · Created '+when(run.created_at)+'</p></div>'+badge(run.status)+'</div><div class="route"><span class="stop">'+icon("pin",15)+' '+esc(run.location)+'</span>'+stops.map(s=>'<span class="route-arrow">'+icon("arrow",17)+'</span><span class="stop">'+esc(s)+'</span>').join("")+'</div><p>Suggested stop order by entered distance; no live map or verified travel route.</p>'+orderTable(orders)+'</div>';
  }).join("");
  return heading("Pooled collection runs","Group accepted lots, verify collection and log delivery against every order.",button("Collection queue","nav",{id:"orders",icon:"truck"}))+panel("Collection plan",cards||empty("Create a run from buyer-accepted orders."));
}
function impact(){
  const m=data.metrics,delivered=data.orders.filter(o=>o.status==="delivered");
  const cropTotals={};delivered.forEach(o=>cropTotals[o.crop]=(cropTotals[o.crop]||0)+o.actual_kg);
  const max=Math.max(1,...Object.values(cropTotals));const pct=Math.min(100,m.recovery);
  const receiptTable=delivered.length?'<div class="tablewrap"><table><thead><tr><th>Receipt</th><th>Buyer</th><th>Produce</th><th>Accepted</th><th>Net estimate</th><th>Delivered</th></tr></thead><tbody>'+delivered.map(o=>'<tr><td><strong>'+esc(o.receipt)+'</strong></td><td>'+esc(o.buyer)+'</td><td>'+crop(o.crop)+'</td><td>'+kg(o.actual_kg)+'</td><td>'+money(o.actual_kg*o.price-o.fee)+'</td><td>'+when(o.delivered_at)+'</td></tr>').join("")+'</tbody></table></div>':empty("No verified deliveries yet.");
  return heading("Impact & delivery ledger","Only confirmed accepted weight counts toward delivered produce.",'<a class="btn primary" href="/api/receipts.csv">'+icon("download",17)+' Export receipts CSV</a>')+metrics()+'<div class="grid2 equal">'+panel("Delivery completion",'<div class="big-stat"><div class="donut" style="--pct:'+pct+'%"><div class="donut-inner"><strong>'+num(pct)+'%</strong><small>Delivered</small></div></div><div class="legend"><div><span><i></i> Confirmed weight</span><b>'+kg(m.delivered_kg)+'</b></div><div><span><i class="grey"></i> Allocated / listed weight</span><b>'+kg(m.listed_kg)+'</b></div></div></div>')+panel("Delivered by crop",Object.keys(cropTotals).length?'<div class="crop-chart">'+Object.entries(cropTotals).map(([k,v])=>'<div class="barrow"><span>'+esc(k)+'</span><div class="progress-track"><span style="width:'+100*v/max+'%"></span></div><strong>'+kg(v)+'</strong></div>').join("")+'</div>':empty("Awaiting delivered produce."))+'</div><div style="margin-top:18px">'+note("Delivery rate = accepted delivered kg divided by non-cancelled listed kg (farmer/FPO) or non-cancelled allocated kg (buyer). This is a workflow metric, not proven food waste avoided. Financial values use estimated fees; no actual payments are processed.")+'</div><div style="margin-top:18px">'+panel("Verified receipts",receiptTable)+'</div>';
}
function pageHtml(){return ({overview,lots,intake,demands,"new-demand":newDemand,orders,runs,impact,activity:()=>heading("Activity log","Recent events recorded by the backend.")+panel("Transaction history",activity())}[page]||overview)();}
function showModal(title,body,sub=""){modal.hidden=false;modal.innerHTML='<div class="modal-box"><div class="modal-head"><div><h2>'+esc(title)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':"")+'</div><button class="iconbtn" data-action="close" aria-label="Close dialog">'+icon("close")+'</button></div>'+body+'</div>';document.body.style.overflow="hidden";$(".modal-box",modal).focus();}
function closeModal(){modal.hidden=true;modal.innerHTML="";document.body.style.overflow="";}
function lotDetail(l){
  showModal(l.crop+" · "+id(l.id),'<div class="flex">'+crop(l.crop)+badge(l.status)+'</div><div class="match-summary"><div><small>Listed</small><strong>'+kg(l.quantity)+'</strong></div><div><small>Available</small><strong>'+kg(l.remaining)+'</strong></div><div><small>Deadline</small><strong>'+left(l.hours_left)+'</strong></div></div><p><strong>Farmer:</strong> '+esc(l.farmer)+'<br><strong>Collection:</strong> '+esc(l.location)+'<br><strong>Pickup by:</strong> '+when(l.deadline)+'<br><strong>Notes:</strong> '+esc(l.notes||"None")+'</p><div style="margin-top:16px">'+note("Farmer-reported quality and deadline. Human acceptance and inspection required.")+'</div><div class="modal-actions">'+(l.remaining>0&&l.hours_left>0&&!l.cancelled?button("Find feasible buyers","match",{id:l.id,icon:"spark"}):"")+(data.user.role==="farmer"&&l.committed===0&&!l.cancelled?button("Cancel lot","cancel-lot",{id:l.id,cls:"danger"}):"")+'</div>');
}
async function openMatch(lid){
  const m=await api("/lots/"+lid+"/matches");latestMatch=m;
  const offers=m.offers;
  const content='<div class="flex">'+crop(m.lot.crop)+'<span class="demo-pill">'+left(m.hours_left)+' remaining</span></div><div class="match-summary"><div><small>Matched weight</small><strong>'+kg(m.allocated)+'</strong></div><div><small>Estimated pickup</small><strong>'+money(m.fee)+'</strong></div><div><small>Estimated farmer net</small><strong>'+money(m.net)+'</strong></div></div>'+(offers.length?offers.map(o=>'<div class="offer"><div class="offer-head"><div><h3>'+esc(o.buyer)+'</h3><p>'+kg(o.kg)+' at '+money(o.price)+'/kg · '+num(o.eta)+' h · '+num(o.distance)+' km est.</p><p>'+esc(o.quality)+' · Estimated net '+money(o.net)+'</p></div><span class="score">'+Math.round(o.score*100)+' match score</span></div><div class="scorebars">'+[["Urgency",o.components.urgency],["Payout",o.components.payout],["Distance",o.components.distance]].map(x=>'<div class="barrow"><span>'+x[0]+'</span><div class="progress-track"><span style="width:'+Math.round(x[1]*100)+'%"></span></div><strong>'+Math.round(x[1]*100)+'%</strong></div>').join("")+'</div></div>').join(""):empty("No feasible buyer capacity within the reported deadline."))+(m.excluded.length?'<div class="notice warn"><strong>Excluded offers</strong><br>'+m.excluded.map(o=>esc(o.buyer)+": "+esc(o.reason)).join("<br>")+'</div>':"")+'<p class="footertext">'+kg(m.unmatched)+' unmatched. Ranking weights: urgency 45%, payout 30%, distance efficiency 25%. Estimated fee ₹1.67/kg. Human inspection still required.</p><div class="modal-actions">'+button("Close","close",{cls:"secondary"})+(offers.length&&data.user.role==="farmer"?button("Reserve allocation","allocate",{id:lid,icon:"check"}):"")+'</div>';
  showModal("Matching engine",content,"Feasible demand ranked transparently using the lot's current deadline.");
}
function orderDetail(o){showModal(id(o.id,"HR-O")+" · "+o.crop,'<div class="flex">'+badge(o.status)+'<span>'+esc(o.farmer)+' → '+esc(o.buyer)+'</span></div><div class="match-summary"><div><small>Allocated</small><strong>'+kg(o.kg)+'</strong></div><div><small>Price/kg</small><strong>'+money(o.price)+'</strong></div><div><small>Estimated net</small><strong>'+money((o.actual_kg??o.kg)*o.price-o.fee)+'</strong></div></div><p><strong>Collection point:</strong> '+esc(o.location)+'<br><strong>Destination:</strong> '+esc(o.destination)+'<br><strong>Deadline:</strong> '+when(o.deadline)+'<br><strong>Quality requirement:</strong> '+esc(o.quality)+'<br><strong>Run:</strong> '+(o.run_id?id(o.run_id,"HR-R"):"Not scheduled")+'<br><strong>Inspection:</strong> '+esc(o.inspection||"Not recorded")+'<br><strong>Receipt:</strong> '+esc(o.receipt||"Pending verified delivery")+'</p><div class="modal-actions">'+orderActions(o).replace(/<button[^>]*data-action="order-detail"[^>]*>.*?<\/button>/,"")+'</div>');}
function inspectModal(o){showModal("Manual inspection & pickup",'<p class="intro">Order '+id(o.id,"HR-O")+' · '+kg(o.kg)+' '+esc(o.crop)+' · '+esc(o.quality)+'</p><form id="inspect-form" data-id="'+o.id+'" style="margin-top:16px">'+selectField("Inspection result","passed",[["yes","Accepted by human inspector; collect"],["no","Rejected; return reserved capacity"]])+'<div class="field"><label for="inspection-notes">Inspection notes</label><textarea id="inspection-notes" name="notes" required minlength="3" maxlength="250" placeholder="Record manual check, packing or rejection reason."></textarea></div>'+note("Only choose accepted after checking the lot against the buyer’s quality requirements. This is not a food-safety certification.")+'<div class="modal-actions">'+button("Record inspection","",{type:"submit",icon:"shield"})+'</div></form>');}
function deliverModal(o){showModal("Confirm accepted delivery",'<p>Order '+id(o.id,"HR-O")+' · '+esc(o.buyer)+' · '+kg(o.kg)+' allocated</p><form id="deliver-form" data-id="'+o.id+'" style="margin-top:16px">'+field("Buyer-confirmed accepted weight (kg)","actual_kg",o.kg,"number",'min=".01" max="'+o.kg+'" step=".01"')+'<div class="field"><label for="notes">Delivery notes (optional)</label><textarea id="notes" name="notes" maxlength="250" placeholder="Recipient and verification notes"></textarea></div>'+note("A verified receipt is created after confirmation. Accepted weight and estimated payout update the impact ledger.")+'<div class="modal-actions">'+button("Confirm delivery","",{type:"submit",icon:"check"})+'</div></form>');}
function switchModal(){showModal("Switch demo account",'<p style="color:var(--muted);font-size:13px">All accounts share the seeded SQLite workspace. Existing lots and allocations remain available.</p><div class="demo-roles">'+[["Farmer","farmer","leaf"],["Retail buyer","buyer","cart"],["Food processor","processor","box"],["FPO operator","fpo","truck"],["Market buyer","sunrise","cart"]].map(x=>button(x[0],"demo-login",{id:x[1],icon:x[2],cls:"secondary"})).join("")+'</div>');}
function formValues(form){return Object.fromEntries(new FormData(form));}
function numberFields(obj,names){names.forEach(k=>obj[k]=Number(obj[k]));return obj;}
async function perform(path,body,message){await api(path,"POST",body);closeModal();await refresh();notify(message);}
async function speech(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech){notify("Speech recognition is unavailable in this browser. Use typed input.",true);return;}
  const rec=new Speech();rec.lang=$("#speech-lang").value;rec.interimResults=false;
  rec.onstart=()=>{$("#voice-status").textContent="Listening… say crop, weight and pickup deadline.";};
  rec.onresult=e=>{$("#transcript").value=e.results[0][0].transcript;$("#voice-status").textContent="Transcript captured. Select Extract details to review.";};
  rec.onerror=e=>{if($("#voice-status"))$("#voice-status").textContent="Speech unavailable: "+e.error+". Type your harvest details instead.";};
  rec.onend=()=>{if($("#voice-status")&&$("#voice-status").textContent.startsWith("Listening"))$("#voice-status").textContent="Listening ended. Type or try again.";};
  try{rec.start();}catch(e){notify(e.message,true);}
}
document.addEventListener("click",async ev=>{
  const b=ev.target.closest("[data-action]");if(!b||b.disabled)return;
  const action=b.dataset.action, value=b.dataset.id;
  if(!action)return;
  try{
    if(action==="auth-login"||action==="auth-register"){authMode=action==="auth-login"?"login":"register";renderAuth();return;}
    if(action==="demo-login"){b.disabled=true;closeModal();await signin(value+"@harvestrelay.in","Harvest2026!");return;}
    if(action==="close"){closeModal();return;}
    if(action==="nav"){go(value);return;}
    if(action==="toggle-menu"){$("#sidebar").classList.toggle("open");return;}
    if(action==="switch"){switchModal();return;}
    if(action==="logout"){await api("/logout","POST");data=null;closeModal();renderAuth();return;}
    if(action==="refresh"){await refresh();notify("Workspace refreshed.");return;}
    if(action==="speech"){await speech();return;}
    if(action==="readback"){
      if(!window.speechSynthesis)throw Error("Voice playback is not supported by this browser.");
      const form=$("#lot-form");
      const crop=form.elements.crop.value, qty=form.elements.quantity.value, hours=form.elements.hours.value;
      if(!qty||!hours)throw Error("Extract or enter batch details first.");
      const hindi=$("#speech-lang").value==="hi-IN";
      const phrase=hindi?"कृपया जाँच करें। फसल: "+crop+", वजन "+qty+" किलो, पिकअप "+hours+" घंटे में।":"Please review your harvest. "+qty+" kilograms of "+crop+". Pickup within "+hours+" hours.";
      const utterance=new SpeechSynthesisUtterance(phrase);utterance.lang=hindi?"hi-IN":"en-IN";
      window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);return;
    }
    if(action==="parse"){
      const transcript=$("#transcript").value.trim();if(!transcript)throw Error("Enter or speak a harvest description first.");
      const fields=await api("/intake/parse","POST",{text:transcript});
      ["crop","quantity","hours","location"].forEach(k=>{if(fields[k]!==null&&fields[k]!==undefined)$("#lot-form [name="+k+"]").value=fields[k];});
      $("#voice-status").textContent="Fields extracted. Review and correct the batch details before publishing.";
      notify("Harvest details extracted. Please review the form.");return;
    }
    const lot=data?.lots.find(l=>l.id===Number(value)),o=data?.orders.find(x=>x.id===Number(value));
    if(action==="lot-detail"){lotDetail(lot);return;}
    if(action==="match"){b.disabled=true;await openMatch(Number(value));return;}
    if(action==="allocate"){b.disabled=true;await perform("/lots/"+value+"/allocate",{demand_ids:latestMatch.offers.map(x=>x.id)},"Allocation reserved. Buyers can now respond.");go("orders");return;}
    if(action==="cancel-lot"){if(confirm("Cancel this unallocated harvest lot?"))await perform("/lots/"+value+"/cancel",{},"Harvest lot cancelled.");return;}
    if(action==="toggle-demand"){await perform("/demands/"+value+"/toggle",{},"Demand availability updated.");return;}
    if(action==="order-detail"){orderDetail(o);return;}
    if(["decision","reject","cancel-order"].includes(action)){
      const choice=action==="decision"?"accept":action==="reject"?"reject":"cancel";
      if(choice!=="accept"&&!confirm("Do you want to "+choice+" this pending allocation?"))return;
      b.disabled=true;await perform("/orders/"+value+"/decision",{action:choice},"Allocation "+(choice==="accept"?"accepted":choice==="reject"?"rejected":"cancelled")+".");return;
    }
    if(action==="create-run"){
      const selected=$$(".run-select:checked").map(x=>Number(x.value));
      if(!selected.length)throw Error("Select at least one buyer-accepted order in the queue.");
      b.disabled=true;await perform("/runs",{order_ids:selected},"Pooled collection run created.");go("runs");return;
    }
    if(action==="release-order"){if(confirm("Release this uncollected order and restore demand capacity?"))await perform("/orders/"+value+"/release",{},"Order released.");return;}
    if(action==="inspect"){inspectModal(o);return;}
    if(action==="deliver"){deliverModal(o);return;}
  }catch(e){notify(e.message,true);}finally{b.disabled=false;}
});
document.addEventListener("submit",async ev=>{
  const f=ev.target;if(!f.id.endsWith("-form"))return;ev.preventDefault();
  const b=f.querySelector("[type=submit]");b.disabled=true;
  try{
    let v=formValues(f);
    if(f.id==="auth-form"){
      if(authMode==="register"){await api("/register","POST",v);page="overview";await refresh();notify("Account created.");}
      else await signin(v.email,v.password);
    }else if(f.id==="lot-form"){
      const l=await api("/lots","POST",numberFields(v,["quantity","hours"]));await refresh(false);go("lots");notify("Harvest listed. Finding eligible buyers…");await openMatch(l.id);
    }else if(f.id==="demand-form"){
      await api("/demands","POST",numberFields(v,["capacity","price","distance","eta"]));await refresh(false);go("demands");notify("Buyer demand published.");
    }else if(f.id==="inspect-form"){
      await perform("/orders/"+f.dataset.id+"/inspect",{passed:v.passed==="yes",notes:v.notes},v.passed==="yes"?"Manual inspection recorded; pickup confirmed.":"Inspection rejected; capacity released.");
    }else if(f.id==="deliver-form"){
      await perform("/orders/"+f.dataset.id+"/deliver",numberFields(v,["actual_kg"]),"Delivery confirmed. Receipt added to ledger.");
    }
  }catch(e){notify(e.message,true);}finally{b.disabled=false;}
});
function filterLots(){const text=($("#lot-search")?.value||"").toLowerCase(),status=$("#lot-filter")?.value;$("#lot-list").innerHTML=lotCards(data.lots.filter(l=>(!status||l.status===status)&&[l.crop,l.farmer,l.location,id(l.id)].join(" ").toLowerCase().includes(text)));}
document.addEventListener("input",ev=>{if(ev.target.id==="lot-search")filterLots();});
document.addEventListener("change",ev=>{
  if(ev.target.id==="lot-filter")filterLots();
  if(ev.target.id==="order-filter")$("#order-list").innerHTML=orderTable(data.orders.filter(o=>!ev.target.value||o.status===ev.target.value),data.user.role==="fpo");
});
modal.addEventListener("click",ev=>{if(ev.target===modal)closeModal();});
document.addEventListener("keydown",ev=>{if(ev.key==="Escape")closeModal();});
(async function boot(){
  try{config=await api("/config");try{await refresh();}catch(e){renderAuth();}}
  catch(e){root.innerHTML='<div class="loading"><h2>Unable to connect</h2><p>Start the FastAPI server with python run.py, then reload.</p><button class="btn primary" onclick="location.reload()">Retry</button></div>';}
})();
