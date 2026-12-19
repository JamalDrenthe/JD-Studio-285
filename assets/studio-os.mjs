const studio='https://studio.jamaldrenthe.com/';
const modules={
  production:['Production','Werk met stems, beats en arrangementen.',studio+'?production','launch','amber'],
  vocal:['Vocal Studio','Open de opnamecabine, je takes en plug-ins.',studio,'mic','rose'],
  voicenote:['VoiceNote','Leg een melodie of idee meteen vast.','#voicenote','wave','blue'],
  notities:['Notities','Schrijf lyrics en sessieaantekeningen.','#notities','notes','mint'],
  netwerk:['Feed','Open het bestaande artiestennetwerk.','#netwerk','network','violet'],
  overzicht:['Dashboard','Bekijk je projecten, presets en abonnement.','#overzicht','grid','amber'],
  muziekdrive:['Muziekdrive','Orden je tracks, mappen en informatie.','#muziekdrive','folder','mint'],
};
const profiles={
  handheld:['Handheld Console','Snel iets opnemen, opschrijven of bekijken.',['voicenote','notities','netwerk']],
  booth:['Booth Console','Je opnamecabine, notities en sessies bij de hand.',['vocal','notities','overzicht']],
  rig:['Studio Rig','Direct naar Production, Vocal Studio en je dashboard.',['production','vocal','overzicht']],
};
const drawings={
  launch:'M4 20V4m8 16V4m8 16V4M2 9h4m4 6h4m4-8h4',
  mic:'M9 10V5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Zm-3 0a6 6 0 0 0 12 0m-6 6v5m-4 0h8',
  wave:'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  notes:'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h8m-8 4h8m-8 4h5',
  network:'M4 12a8 8 0 0 1 16 0M3 17h18m-15-5h12m-7 8h2',
  grid:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  folder:'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
};
const ns='http://www.w3.org/2000/svg';
function icon(kind){
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  Object.entries({d:drawings[kind],fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round'}).forEach(([k,v])=>path.setAttribute(k,v));
  svg.append(path);return svg;
}
function el(tag,cls='',value=''){
  const node=document.createElement(tag);node.className=cls;node.textContent=value;return node;
}
export function detectConsole(width){return width<768?'handheld':width<1180?'booth':'rig';}
function buildCard(id){
  const [name,copy,href,kind,tint]=modules[id];
  const a=el('a','os-module');a.href=href;a.dataset.module=id;a.dataset.tint=tint;
  const label=el('span','os-module-label');label.append(el('strong','',name),el('span','os-module-copy',copy));
  const symbol=el('span','os-module-symbol');symbol.append(icon(kind));
  const arrow=el('span','os-module-arrow',href.startsWith('#')?'→':'↗');arrow.setAttribute('aria-hidden','true');
  a.append(symbol,label,arrow);return a;
}
function writeLocal(key,value){localStorage.setItem(key,JSON.stringify(value));}
function readLocal(key,fallback){
  try{const x=localStorage.getItem(key);return x===null?fallback:JSON.parse(x);}catch{return fallback;}
}
function mountNotes(root,uid){
  const key='studio285:notes:v1:'+uid;
  const source=readLocal(key,[]);let rows=Array.isArray(source)?source.filter(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.body==='string').slice(0,40):[];
  let active=null,dirty=false;
  const form=el('form','os-notes-form'),title=el('input'),body=el('textarea');
  title.name='noteTitle';title.maxLength=100;title.required=true;
  body.name='noteText';body.maxLength=12000;body.rows=8;
  const titleLabel=el('label','','Titel');titleLabel.append(title);
  const bodyLabel=el('label','','Tekst');bodyLabel.append(body);
  const actions=el('div','os-actions'),save=el('button','primary','Notitie opslaan'),fresh=el('button','action','Nieuwe notitie');
  save.type='submit';fresh.type='button';
  actions.append(save,fresh);form.append(titleLabel,bodyLabel,actions);
  const status=el('p','os-inline-status');status.setAttribute('role','status');
  const list=el('ul','os-notes-list');
  const setStatus=text=>{status.textContent=text;};
  const open=(row=null)=>{
    active=row?.id??null;title.value=row?.title??'';body.value=row?.body??'';dirty=false;
    setStatus('');title.focus();
  };
  function render(){
    list.replaceChildren();
    if(!rows.length){list.append(el('li','os-muted','Nog geen notities op dit apparaat.'));return;}
    rows.forEach(row=>{
      const li=el('li'),choose=el('button','action',row.title),remove=el('button','action','Verwijderen');
      choose.type=remove.type='button';remove.setAttribute('aria-label','Verwijder '+row.title);
      choose.onclick=()=>{if(dirty){setStatus('Sla je huidige notitie eerst op.');return;}open(row);};
      let armed=false;
      remove.onclick=()=>{
        if(!armed){armed=true;remove.textContent='Bevestig verwijderen';return;}
        if(active===row.id&&dirty){setStatus('Sla je huidige notitie eerst op.');return;}
        try{
          const next=rows.filter(x=>x.id!==row.id);writeLocal(key,next);rows=next;
          if(active===row.id)open();
          render();setStatus('Notitie verwijderd.');
        }catch{setStatus('Verwijderen is niet gelukt.');}
      };
      li.append(choose,remove);list.append(li);
    });
  }
  form.oninput=()=>{dirty=true;};
  form.onsubmit=e=>{
    e.preventDefault();const name=title.value.trim();if(!name){setStatus('Geef je notitie een titel.');return;}
    if(!active&&rows.length>=40){setStatus('Je hebt 40 notities. Verwijder er één om verder te gaan.');return;}
    const id=active??globalThis.crypto.randomUUID();const row={id,title:name,body:body.value};
    const next=[row,...rows.filter(x=>x.id!==id)];
    try{writeLocal(key,next);rows=next;active=id;dirty=false;render();setStatus('Notitie opgeslagen op dit apparaat.');}
    catch{setStatus('Opslaan is niet gelukt. De tekst staat nog in het veld.');}
  };
  fresh.onclick=()=>{if(dirty){setStatus('Sla je huidige notitie eerst op.');return;}open();};
  root.replaceChildren(form,status,list);render();
  return ()=>root.replaceChildren();
}
export function mountStudioOS(root,{uid}){
  const by=id=>root.querySelector('#'+id);
  const primary=by('os-primary'),secondary=by('os-secondary'),status=by('os-scan-status');
  const scan=by('os-scan'),mic=by('os-mic-check'),audio=by('os-audio'),vn=by('os-vn-root');
  const modeKey='studio285:console:v1:'+uid;
  const modes=[...root.querySelectorAll('[data-os-mode]')],dock=[...root.querySelectorAll('[data-os-dock]')];
  const recordNotice=by('os-recording-notice');
  let mode=readLocal(modeKey,'auto'),profileId='',active=true,vnDispose=null,vnLoading=false,selected='',recording=false;
  const updateNotice=()=>{recordNotice.hidden=!recording||selected==='voicenote';};
  let scanStream=null;const notesDispose=mountNotes(by('os-notes-root'),uid);
  if(!['auto',...Object.keys(profiles)].includes(mode))mode='auto';
  const audioSupported=!!navigator.mediaDevices?.getUserMedia;
  audio.textContent=audioSupported?'Nog niet getest':'Niet beschikbaar';
  function measure(){
    const w=innerWidth,h=innerHeight,coarse=matchMedia('(pointer: coarse)').matches;
    const id=mode==='auto'?detectConsole(w):mode;
    const [label,copy,featured]=profiles[id];
    by('os-viewport').textContent=w+' × '+h+' px';
    by('os-orientation').textContent=(h>=w?'Staand':'Liggend')+' · '+Number((devicePixelRatio||1).toFixed(1))+'×';
    by('os-input').textContent=coarse?'Touch':'Muis en toetsenbord';
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.osMode===mode)));
    if(id===profileId)return;
    const focused=document.activeElement?.dataset?.module;
    by('os-console-id').textContent=label;by('os-console-advice').textContent=copy;
    by('os-recommended-for').textContent='· '+label;
    primary.replaceChildren(...featured.map(buildCard));
    secondary.replaceChildren(...Object.keys(modules).filter(x=>!featured.includes(x)).map(buildCard));
    if(focused)root.querySelector('[data-module="'+focused+'"]')?.focus({preventScroll:true});
    profileId=id;
  }
  const choose=e=>{mode=e.currentTarget.dataset.osMode;try{writeLocal(modeKey,mode);}catch{}measure();};
  const rescan=()=>{measure();status.textContent='Console opnieuw gemeten.';};
  const checkMic=async()=>{
    if(!audioSupported){status.textContent='Deze browser biedt geen microfoontoegang.';return;}
    mic.disabled=true;status.textContent='Wachten op microfoontoestemming…';
    try{
      scanStream=await navigator.mediaDevices.getUserMedia({audio:true});
      const rate=scanStream.getAudioTracks()[0]?.getSettings?.().sampleRate;
      if(active){audio.textContent=Number.isFinite(rate)?(rate/1000).toLocaleString('nl-NL')+' kHz':'Ingang beschikbaar';status.textContent='Microfooningang beschikbaar. De test bewaart geen audio.';}
    }catch{if(active){audio.textContent='Niet beschikbaar';status.textContent='Geen toegang tot de microfoon. Controleer je browserinstellingen.';}}
    finally{scanStream?.getTracks().forEach(t=>t.stop());scanStream=null;if(active)mic.disabled=false;}
  };
  modes.forEach(b=>b.addEventListener('click',choose));
  scan.addEventListener('click',rescan);mic.addEventListener('click',checkMic);addEventListener('resize',measure);
  measure();
  return {
    select(tab){
      selected=tab;updateNotice();
      dock.forEach(a=>a.dataset.osDock===tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
      if(tab!=='voicenote')return;
      if(vnDispose||vnLoading)return;
      vnLoading=true;
      import('./studio-voicenotes.mjs').then(({mountVoiceNotes})=>{
        if(active&&selected==='voicenote')vnDispose=mountVoiceNotes(vn,{uid,onRecordingChange:value=>{recording=value;updateNotice();}});
      }).catch(()=>{if(active&&selected==='voicenote')vn.textContent='VoiceNote kon niet laden. Vernieuw de pagina.';})
      .finally(()=>{vnLoading=false;});
    },
    dispose(){
      active=false;vnDispose?.();recordNotice.hidden=true;notesDispose();vn.replaceChildren();scanStream?.getTracks().forEach(t=>t.stop());
      removeEventListener('resize',measure);modes.forEach(b=>b.removeEventListener('click',choose));
      scan.removeEventListener('click',rescan);mic.removeEventListener('click',checkMic);mic.disabled=false;status.textContent='';
    }
  };
}
