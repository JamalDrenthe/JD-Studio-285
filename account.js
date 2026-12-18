import {isVerifiedStudioOwner} from './assets/studio-owner-admin.mjs';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,browserSessionPersistence,setPersistence,onAuthStateChanged,GoogleAuthProvider,signInWithEmailAndPassword,signInWithPopup,signOut} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import * as firestore from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {studioFirebaseConfig} from './studio-firebase-config.js';

const app=initializeApp(studioFirebaseConfig),auth=getAuth(app),db=firestore.getFirestore(app);
const {collection,doc,onSnapshot,query,orderBy,limit,updateDoc,serverTimestamp}=firestore;
const $=id=>document.getElementById(id);
const signIn=$('signed-out'),dashboard=$('account-app'),status=$('account-status'),login=$('account-login');
const nav=[...document.querySelectorAll('#account-nav [data-tab]')];
const panels=[...document.querySelectorAll('[data-panel]')];
const safeTabs=new Set(nav.map(a=>a.dataset.tab));
const labels={starter:'Starter',pro:'Pro',studio:'Studio'};
const storage={starter:'1 GB',pro:'4 GB',studio:'8 GB'};
const price={starter:'€30 per maand',pro:'€100 per maand',studio:'€200 per maand'};
let hooks=[],network=null,driveDispose=null,currentId=null,profile=null,access=null,currentUser=null;
let drivePending=false,networkPending=false,setupGeneration=0,writeBusy=false;
let verifiedOwner=false,adminDispose=null,adminPending=false;
const own=(uid,...path)=>doc(db,'studioUsers',uid,...path);
const say=(value='',bad=false)=>{status.textContent=value;status.toggleAttribute('data-error',bad);};
const dateFormat=new Intl.DateTimeFormat('nl-NL',{dateStyle:'medium',timeZone:'Europe/Amsterdam'});
const date=value=>value?.toDate?.() instanceof Date?dateFormat.format(value.toDate()):'';
const active=()=>access?.decision==='approved'&&access.subscription==='active'&&access.expiresAt?.toMillis?.()>Date.now();
const owner=()=>verifiedOwner&&currentUser?.uid===auth.currentUser?.uid;

function renderFacts(root,rows){
  const children=rows.flatMap(([label,value])=>{
    const term=document.createElement('dt'),data=document.createElement('dd');
    term.textContent=label;data.textContent=value;return [term,data];
  });
  root.replaceChildren(...children);
}
function displayProfile(){
  const requestedLabel=labels[profile?.plan];
  const currentLabel=active()&&labels[access?.plan];
  const displayName=profile?.artistName||profile?.firstName||currentUser?.displayName;
  $('account-greeting').textContent=displayName?'Welkom, '+displayName:'Jouw werkruimte';
  $('account-plan').textContent=owner()?'Beheerder':currentLabel||'Geen actief plan';
  const review=access?.decision==='rejected'?'Niet goedgekeurd':access?.decision==='approved'?'Goedgekeurd':'Wacht op goedkeuring';
  renderFacts($('account-billing'),[
    ['Account',owner()?'Beheerder':review],['Abonnement',currentLabel||'Niet actief'],
    ['Aangevraagd',requestedLabel||'Geen aanvraag geregistreerd'],['Geldig t/m',date(access?.expiresAt)||'Niet ingesteld'],
    ...(currentLabel?[['Tarief',price[access.plan]],['Sampleopslag inbegrepen',storage[access.plan]]]:[]),
  ]);
  const form=$('account-profile');
  form.hidden=!profile;
  if(profile)for(const name of ['firstName','lastName','artistName','phone']){
    const field=form.elements.namedItem(name);
    if(document.activeElement!==field&&!field.dataset.edited)field.value=profile[name]||'';
  }
  $('account-profile-note').textContent=profile
    ? 'Profielgegevens zijn privé. Je artiestenprofiel voor de feed beheer je onder Artiestennetwerk.'
    : 'Dit Google account heeft geen apart Studio profiel. Je naam komt uit Google. Voor het netwerk kies je zelf een artiestennaam.';
  renderFacts($('account-security'),[
    ['Aanmelding',currentUser?.providerData.some(x=>x.providerId==='google.com')?'Google':'Gebruikersnaam en wachtwoord'],
    ['E-mail',profile?.email||(!currentUser?.email?.endsWith('@users.studio285.app')?currentUser?.email:'')||'Niet ingevuld'],
  ]);
  network?.setApproved(owner()||active());
}
function list(root,items,empty){
  if(!items.length){const li=document.createElement('li');li.textContent=empty;root.replaceChildren(li);return;}
  root.replaceChildren(...items.map(d=>{
    const li=document.createElement('li'),title=document.createElement('strong'),meta=document.createElement('small');
    title.textContent=d.name||'Naamloos';meta.textContent=[d.type,date(d.createdAt)].filter(Boolean).join(' · ');
    li.append(title,meta);return li;
  }));
}
function safeLabel(key){return safeTabs.has(key)&&(key!=='beheer'||owner())?key:'overzicht';}
async function tab(){
  const selected=safeLabel(location.hash.slice(1));
  for(const a of nav)a.getAttribute('data-tab')===selected?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  for(const panel of panels)panel.hidden=panel.dataset.panel!==selected;
  if(!currentId)return;
  const generation=setupGeneration,uid=currentId;
  if(selected!=='beheer'&&adminDispose){adminDispose();adminDispose=null;}
  if(selected==='beheer'&&owner()&&!adminDispose&&!adminPending){
    adminPending=true;
    try{
      const {mountWorkspaceAdmin}=await import('./assets/studio-owner-admin.mjs');
      if(generation!==setupGeneration||safeLabel(location.hash.slice(1))!=='beheer')return;
      adminDispose=mountWorkspaceAdmin($('account-admin-root'),{db,auth,firestore,uid});
    }catch{if(generation===setupGeneration)$('account-admin-root').textContent='Beheer kon niet laden.';}
    finally{if(generation===setupGeneration)adminPending=false;}
  }
  if(selected==='muziekdrive'&&!driveDispose&&!drivePending){
    drivePending=true;
    try{
      const {mountMusicDrive}=await import('./assets/music-drive.mjs');
      if(generation!==setupGeneration)return;
      const result=mountMusicDrive($('music-drive-root'),{db,uid,firestore});
      driveDispose=typeof result==='function'?result:()=>result?.dispose?.();
    }catch{if(generation===setupGeneration)$('music-drive-root').textContent='Muziekdrive kon niet laden. Probeer de pagina te vernieuwen.';}
    finally{if(generation===setupGeneration)drivePending=false;}
  }
  if(selected==='netwerk'&&!network&&!networkPending){
    networkPending=true;
    try{
      const {mountArtistNetwork}=await import('./artist-network.js');
      if(generation!==setupGeneration)return;
      network=mountArtistNetwork($('artist-network-root'),{db,uid,firestore,approved:owner()||active()});
    }catch{if(generation===setupGeneration)$('artist-network-root').textContent='Netwerk kon niet laden. Probeer de pagina te vernieuwen.';}
    finally{if(generation===setupGeneration)networkPending=false;}
  }
}
function resetAccount(){
  setupGeneration++;
  hooks.forEach(unsubscribe=>unsubscribe());hooks=[];
  network?.dispose();network=null;networkPending=false;
  adminDispose?.();adminDispose=null;adminPending=false;verifiedOwner=false;$('account-admin-nav').hidden=true;$('account-admin-root').replaceChildren();
  driveDispose?.();driveDispose=null;drivePending=false;
  $('music-drive-root').textContent='Muziekdrive laden…';$('artist-network-root').textContent='Netwerk laden…';
  $('account-project-list').replaceChildren();$('account-preset-list').replaceChildren();
  $('account-project-count').textContent='Laden…';$('account-preset-count').textContent='Laden…';
  $('account-profile').reset();
  for(const e of $('account-profile').querySelectorAll('input'))delete e.dataset.edited;
  currentUser=null;currentId=null;profile=null;access=null;writeBusy=false;
}
onAuthStateChanged(auth,user=>{
  resetAccount();
  signIn.hidden=!!user;dashboard.hidden=!user;say('');
  if(!user)return;
  currentUser=user;currentId=user.uid;
  const uid=user.uid,generation=setupGeneration;
  const same=()=>generation===setupGeneration&&auth.currentUser?.uid===uid;
  if(user.email==='info@jamaldrenthe.com'&&user.emailVerified){
    void user.getIdTokenResult().then(token=>{
      if(!same()||!isVerifiedStudioOwner(token))return;
      verifiedOwner=true;$('account-admin-nav').hidden=false;displayProfile();void tab();
    }).catch(()=>{});
  }
  let vocal=[],mix=[],vocalLoaded=false,mixLoaded=false;
  const syncLists=()=>{
    if(!same())return;
    const sessions=vocal.filter(p=>p.kind==='session');
    const presets=[...vocal.filter(p=>p.kind==='preset'),...mix].sort((a,b)=>(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0));
    if(vocalLoaded){
      $('account-project-count').textContent=String(sessions.length);
      list($('account-project-list'),sessions,'Nog geen Vocal projecten opgeslagen in de cloud.');
    }
    if(vocalLoaded&&mixLoaded){
      $('account-preset-count').textContent=String(presets.length);
      list($('account-preset-list'),presets,'Nog geen presets opgeslagen in de cloud.');
    }
  };
  const error=()=>{if(same())say('Niet alles kon worden geladen. Controleer je verbinding en toegang.',true);};
  hooks.push(onSnapshot(own(uid,'profile','account'),snap=>{if(same()){profile=snap.data()??null;displayProfile();}},error));
  hooks.push(onSnapshot(own(uid,'access','membership'),snap=>{if(same()){access=snap.data()??null;displayProfile();}},error));
  hooks.push(onSnapshot(query(collection(db,'studioUsers',uid,'vocalV2'),orderBy('createdAt','desc'),limit(25)),snap=>{
    if(!same())return;vocal=snap.docs.map(d=>{const x=d.data();return {name:x.name,kind:x.kind,createdAt:x.createdAt,type:x.kind==='session'?'Vocal project':'Vocal preset'};});vocalLoaded=true;syncLists();
  },error));
  hooks.push(onSnapshot(query(collection(db,'studioUsers',uid,'mixPresets'),orderBy('createdAt','desc'),limit(25)),snap=>{
    if(!same())return;mix=snap.docs.map(d=>{const x=d.data();return {name:x.name,createdAt:x.createdAt,type:'Mix preset'};});mixLoaded=true;syncLists();
  },error));
  displayProfile();void tab();
},()=>{resetAccount();signIn.hidden=false;dashboard.hidden=true;say('De Studio sessie kon niet worden geladen.',true);});
window.addEventListener('hashchange',()=>void tab());

login.addEventListener('submit',async e=>{
  e.preventDefault();const data=new FormData(login),identity=String(data.get('identity')||'').trim().toLowerCase();
  const pw=String(data.get('password')||'');login.elements.namedItem('password').value='';
  if(!identity||!pw)return;
  e.submitter.disabled=true;say('Inloggen…');
  try{await setPersistence(auth,browserSessionPersistence);await signInWithEmailAndPassword(auth,identity.includes('@')?identity:identity+'@users.studio285.app',pw);}
  catch{say('Inloggen is niet gelukt. Controleer je gegevens of probeer opnieuw.',true);}
  finally{e.submitter.disabled=false;}
});
$('account-google').addEventListener('click',async e=>{
  const button=e.currentTarget;button.disabled=true;say('Google openen…');
  try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);}
  catch{say('Google aanmelden is niet gelukt. Controleer of pop-ups toegestaan zijn en probeer opnieuw.',true);}
  finally{button.disabled=false;}
});
$('account-signout').addEventListener('click',async()=>{try{await signOut(auth);}catch{say('Uitloggen is niet gelukt. Probeer opnieuw.',true);}});
$('account-profile').addEventListener('input',e=>{if(e.target instanceof HTMLInputElement)e.target.dataset.edited='true';});
$('account-profile').addEventListener('submit',async e=>{
  e.preventDefault();if(!currentId||!profile||writeBusy)return;
  const gen=setupGeneration,form=e.currentTarget,data=new FormData(form);
  const fields=Object.fromEntries(['firstName','lastName','artistName','phone'].map(k=>[k,String(data.get(k)||'').trim()]));
  if(!fields.firstName||!fields.lastName){say('Vul je voornaam en achternaam in.',true);return;}
  writeBusy=true;e.submitter.disabled=true;
  try{
    await updateDoc(own(currentId,'profile','account'),{...fields,updatedAt:serverTimestamp()});
    if(gen===setupGeneration){for(const i of form.querySelectorAll('input'))delete i.dataset.edited;say('Je profiel is opgeslagen.');}
  }catch{if(gen===setupGeneration)say('Je profiel is niet opgeslagen. Probeer opnieuw.',true);}
  finally{if(gen===setupGeneration){writeBusy=false;e.submitter.disabled=false;}}
});
