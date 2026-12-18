const plans={starter:'Starter',pro:'Pro',studio:'Studio'};
const decisions={pending:'In afwachting',approved:'Goedgekeurd',rejected:'Afgewezen'};
const subscriptions={none:'Geen abonnement',active:'Actief',suspended:'Gepauzeerd'};
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
const dateTime=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'medium',timeStyle:'short'});
const ms=x=>x?.toMillis?.()??null;
export function studioExpiry(day){
  if(typeof day!=='string'||!/^20\d\d-\d\d-\d\d$/.test(day))throw Error('Kies een geldige einddatum.');
  const start=Date.parse(day+'T00:00:00Z');
  if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day)throw Error('Kies een geldige einddatum.');
  const boundary=start+86400000;
  for(const hours of [1,2]){
    const end=boundary-hours*3600000;
    if(localDate.format(end)!==day&&localDate.format(end-1)===day)return end;
  }
  throw Error('Einddatum kon niet worden berekend.');
}
export function membershipFromForm(decision,subscription,plan,day,now=Date.now()){
  if(!Object.hasOwn(decisions,decision)||!Object.hasOwn(subscriptions,subscription))throw Error('Kies een geldige status.');
  if(subscription==='none')return {decision,subscription,plan:null,expiresAt:null};
  if(decision!=='approved'||!Object.hasOwn(plans,plan))throw Error('Kies een pakket voor een goedgekeurd account.');
  const expiresAt=studioExpiry(day);
  if(subscription==='active'&&expiresAt<=now)throw Error('Kies een einddatum die nog niet verstreken is.');
  return {decision,subscription,plan,expiresAt};
}
export function isVerifiedStudioOwner(token){
  return token?.signInProvider==='google.com'&&token.claims?.email==='info@jamaldrenthe.com'&&token.claims?.email_verified===true;
}
const el=(tag,text,className)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(className)x.className=className;return x;};
const button=(text,handler)=>{const x=el('button',text,'action');x.type='button';x.addEventListener('click',handler);return x;};
const select=(name,options,value)=>{
  const x=el('select');x.name=name;
  for(const [k,v] of Object.entries(options)){const option=el('option',v);option.value=k;x.append(option);}
  x.value=value;return x;
};
function labelled(text,field){const label=el('label',text);field.setAttribute('aria-label',text);label.append(field);return label;}
function statusLabel(m){
  if(m?.decision!=='approved')return decisions[m?.decision]??decisions.pending;
  if(m.subscription==='active'&&(ms(m.expiresAt)??0)<=Date.now())return 'Verlopen';
  return subscriptions[m.subscription]??subscriptions.none;
}
const endLabel=x=>ms(x)===null?'Geen einddatum':localDate.format(ms(x)-1);
export function mountWorkspaceAdmin(root,{db,auth,firestore:f,uid}){
  let active=true,cursor=null,searchText='',statusFilter='all',loaded=[],selected=null,loading=false;
  root.replaceChildren();
  const status=el('p','Aanmeldingen laden…');status.setAttribute('role','status');
  const list=el('ul',undefined,'data-list'),details=el('div'),formHost=el('div');
  const search=el('input');search.type='search';search.placeholder='Zoek onder geladen accounts';search.setAttribute('aria-label','Zoek onder geladen accounts');
  const filter=select('statusFilter',{
    all:'Alle statussen',
    pending:'In afwachting',
    approved:'Goedgekeurd',
    rejected:'Afgewezen',
    active:'Actief abonnement',
    suspended:'Gepauzeerd',
    expired:'Verlopen',
  },'all');
  filter.setAttribute('aria-label','Filter op status');
  const more=button('Meer accounts',()=>void load(false));more.hidden=true;
  const refresh=button('Vernieuwen',()=>void load(true));
  const controls=el('div',undefined,'hero-actions');controls.append(search,filter,refresh,more);
  root.append(el('p','Alleen geverifieerde Studio beheerder','eyebrow'),el('h2','Beheer'),el('p','Beoordeel aanvragen, wijs pakketten toe en bekijk de geschiedenis. Wijzigingen gelden ook in Vocal Studio en Production.'),controls,status,list,details,formHost);
  const mk=(uid,...p)=>f.doc(db,'studioUsers',uid,...p);
  const guard=async()=>{
    const user=auth.currentUser;
    if(!active||!user||user.uid!==uid||!isVerifiedStudioOwner(await user.getIdTokenResult())||auth.currentUser?.uid!==uid)throw Error('Beheer vereist de geverifieerde eigenaar.');
  };
  function matchesFilter(entry){
    const m=entry.membership||{};
    const isExpired=m.decision==='approved'&&m.subscription==='active'&&(ms(m.expiresAt)??0)<=Date.now();
    if(statusFilter==='pending')return (m.decision??'pending')==='pending';
    if(statusFilter==='approved')return m.decision==='approved';
    if(statusFilter==='rejected')return m.decision==='rejected';
    if(statusFilter==='active')return m.decision==='approved'&&m.subscription==='active'&&!isExpired;
    if(statusFilter==='suspended')return m.decision==='approved'&&m.subscription==='suspended';
    if(statusFilter==='expired')return isExpired;
    return true;
  }
  function render(){
    list.replaceChildren();
    const filtered=loaded.filter(x=>matchesFilter(x)&&[x.name,x.artist,x.username].some(v=>v.toLowerCase().includes(searchText)));
    if(!filtered.length){list.append(el('li',loaded.length?'Geen overeenkomsten in de geladen accounts.':'Geen aanmeldingen gevonden.'));return;}
    for(const entry of filtered){
      const row=el('li'),choose=button(entry.name||entry.username||'Studio account',()=>void edit(entry));
      row.append(choose,el('small',statusLabel(entry.membership)+(entry.membership?.plan?' · '+plans[entry.membership.plan]:'')));list.append(row);
    }
  }
  async function load(reset){
    if(loading||(!reset&&!cursor))return;
    loading=true;refresh.disabled=true;more.disabled=true;status.textContent='Aanmeldingen laden…';
    try{
      await guard();
      const page=await f.getDocs(f.query(f.collectionGroup(db,'profile'),f.orderBy(f.documentId()),...(!reset&&cursor?[f.startAfter(cursor)]:[]),f.limit(20)));
      const records=await Promise.all(page.docs.flatMap(row=>{
        const parts=row.ref.path.split('/');
        if(parts.length!==4||parts[0]!=='studioUsers'||parts[2]!=='profile'||parts[3]!=='account')return [];
        const user=parts[1],data=row.data(),str=v=>typeof v==='string'?v:'';
        return [(async()=>({uid:user,name:[data.firstName,data.lastName].map(str).filter(Boolean).join(' '),artist:str(data.artistName),username:str(data.username),requested:str(data.plan),membership:(await f.getDoc(mk(user,'access','membership'))).data()??{}}))()];
      }));
      await guard();if(!active)return;
      loaded=reset?records:[...loaded,...records];cursor=page.docs.length===20?page.docs.at(-1):null;
      more.hidden=!cursor;status.textContent=loaded.length+' accounts geladen';render();
    }catch(e){if(active)status.textContent=e instanceof Error?e.message:'Aanmeldingen konden niet laden.';}
    finally{if(active){loading=false;refresh.disabled=false;more.disabled=false;}}
  }
  function renderDetailsHeader(entry){
    details.replaceChildren(
      el('h3',entry.name||entry.username),
      el('p','Aangevraagd: '+(plans[entry.requested]||'niet bekend')+' · '+statusLabel(entry.membership)+' · '+endLabel(entry.membership?.expiresAt))
    );
  }
  async function edit(entry){
    selected=entry.uid;formHost.replaceChildren();renderDetailsHeader(entry);
    const m=entry.membership||{};
    const form=el('form'),fields=el('div',undefined,'form-grid'),localStatus=el('p','');localStatus.setAttribute('role','status');
    const decision=select('decision',decisions,m.decision??'pending'),subscription=select('subscription',subscriptions,m.subscription??'none');
    const plan=select('plan',{'':'Kies een pakket',...plans},m.plan??'');
    const expiry=el('input');expiry.name='expires';expiry.type='date';expiry.value=ms(m.expiresAt)===null?'':localDate.format(ms(m.expiresAt)-1);
    const updateFields=()=>{plan.disabled=expiry.disabled=subscription.value==='none';plan.required=expiry.required=!expiry.disabled;};
    subscription.addEventListener('change',updateFields);updateFields();
    fields.append(labelled('Aanvraag',decision),labelled('Abonnement',subscription),labelled('Pakket',plan),labelled('Geldig tot en met',expiry));
    const submit=el('button','Wijzigingen opslaan','primary');submit.type='submit';form.append(fields,submit,localStatus);
    const audit=el('ul',undefined,'data-list');
    formHost.append(form,el('h3','Laatste beheerwijzigingen'),audit);
    async function history(){
      try{
        await guard();
        const q=await f.getDocs(f.query(f.collection(db,'studioUsers',entry.uid,'membershipHistory'),f.orderBy('updatedAt','desc'),f.limit(15)));
        await guard();if(selected!==entry.uid)return;
        audit.replaceChildren(...q.docs.map(s=>{
          const x=s.data();return el('li',statusLabel(x)+' · '+(ms(x.updatedAt)===null?'':dateTime.format(ms(x.updatedAt))));
        }));
        if(q.empty)audit.append(el('li','Nog geen beheerwijzigingen.'));
      }catch{if(active&&selected===entry.uid)audit.replaceChildren(el('li','Geschiedenis is niet beschikbaar.'));}
    }
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(!active||selected!==entry.uid||submit.disabled)return;
      let next;
      try{next=membershipFromForm(decision.value,subscription.value,plan.value,expiry.value);}
      catch(error){localStatus.textContent=error.message;return;}
      submit.disabled=true;
      try{
        await guard();
        const historyRef=f.doc(f.collection(db,'studioUsers',entry.uid,'membershipHistory'));
        const update={...next,expiresAt:next.expiresAt===null?null:f.Timestamp.fromMillis(next.expiresAt),updatedAt:f.serverTimestamp(),updatedBy:uid,auditId:historyRef.id};
        const batch=f.writeBatch(db);batch.set(mk(entry.uid,'access','membership'),update);batch.set(historyRef,update);await batch.commit();
        if(!active||selected!==entry.uid)return;
        entry.membership={...update};renderDetailsHeader(entry);render();localStatus.textContent='Toegang en geschiedenis zijn opgeslagen.';
        void history();
      }catch{if(active&&selected===entry.uid)localStatus.textContent='Niet opgeslagen. Controleer je beheertoegang en verbinding.';}
      finally{if(active)submit.disabled=false;}
    });
    void history();
  }
  search.addEventListener('input',()=>{searchText=search.value.trim().toLowerCase();render();});
  filter.addEventListener('change',()=>{statusFilter=filter.value;render();});
  void load(true);
  return ()=>{active=false;root.replaceChildren();};
}
