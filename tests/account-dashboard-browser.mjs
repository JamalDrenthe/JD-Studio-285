import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const root=process.cwd();
const appMock='export const initializeApp = cfg => {if(cfg.projectId!=="jd-studio-285")throw Error("wrong project");return cfg};';
const authMock=`
function user(){
 const admin=sessionStorage.getItem('test-owner')==='yes';
 const uid=sessionStorage.getItem('test-uid')||'fixture-user';
 const email=admin?'info@jamaldrenthe.com':'fixture@example.test';
 return {uid,displayName:'Fixture',email,emailVerified:true,providerData:[{providerId:'google.com'}],
   getIdTokenResult:async()=>({signInProvider:'google.com',claims:{email,email_verified:true}})};
}
const obj={currentUser:sessionStorage.getItem('signed-in')?user():null};
let cb;export const getAuth=()=>obj;
export const browserSessionPersistence={};
export const setPersistence=async()=>{};
export const onAuthStateChanged=(a,fn)=>{cb=fn; window.__triggerAuthSignOut=()=>{sessionStorage.removeItem('signed-in');obj.currentUser=null;cb?.(null);}; fn(a.currentUser);return ()=>{}};
export class GoogleAuthProvider {setCustomParameters(){}}
export const signInWithPopup=async()=>{sessionStorage.setItem('signed-in','yes');obj.currentUser=user();cb?.(obj.currentUser);return {user:obj.currentUser}};
export const signInWithEmailAndPassword=signInWithPopup;
export const sendPasswordResetEmail=async()=>{};
export const signOut=async()=>{sessionStorage.removeItem('signed-in');obj.currentUser=null;cb?.(null)};
`;
const firestoreMock=`
export const getFirestore=()=>({});
export const doc=(_db,...path)=>typeof _db==='string'&&!path.length?{id:'00000111112222233333',path:_db+'/00000111112222233333'}:path.join('/');
export const collection=doc;
export const orderBy=()=>{};export const limit=()=>{};
export const query=(ref)=>ref;
export const serverTimestamp=()=>Date.now();
const t={toDate:()=>new Date('2031-02-12'),toMillis:()=>Date.parse('2031-02-12')};
export const getDoc=async()=>({data:()=>undefined,exists:()=>false});
export const collectionGroup=(_db,collection)=>'group:'+collection;
export const documentId=()=>null;export const startAfter=()=>null;
export const Timestamp={fromMillis(value){return {toMillis:()=>value};}};
export const getDocs=async ref=>ref==='group:profile'
 ? (window.adminReads=(window.adminReads||0)+1,{docs:[{ref:{path:'studioUsers/another-user/profile/account'},data:()=>({firstName:'New',lastName:'Artist',plan:'starter'})}]})
 : {docs:[],empty:true};
export const writeBatch=()=>{
 const writes=[];
 return {set(ref,value){writes.push([typeof ref==='string'?ref:ref.path,value]);},async commit(){window.adminBatch=writes;}};
};
export const onSnapshot=(ref,cb,listener)=>{if(typeof cb!=='function')cb=listener;
  const uid=sessionStorage.getItem('test-uid')||'fixture-user';
  if(ref.startsWith('studioUsers/')&&!ref.startsWith('studioUsers/'+uid+'/'))throw Error('wrong UID');
  if(ref.endsWith('/profile/account'))cb({data:()=>({firstName:'Luna',lastName:'Solis',artistName:'Luna',plan:'studio',email:'contact@example.test'})});
  else if(ref.endsWith('/access/membership'))cb({data:()=>({decision:'approved',plan:'pro',subscription:'active',expiresAt:t})});
  else if(ref.endsWith('/vocalV2'))cb({docs:[{data:()=>({name:'<b>Vocal titel</b>',kind:'session',createdAt:t})}]});
  else if(ref.endsWith('/mixPresets'))cb({docs:[{data:()=>({name:'Mijn Vocal EQ',createdAt:t})}]});
  else cb({docs:[],data:()=>undefined,exists:()=>false,metadata:{fromCache:false}});
  return ()=>{};
};
export const runTransaction=async()=>{};
export const updateDoc=async(ref,data)=>{if(!ref.endsWith('/profile/account')||data.plan)throw Error('not allowed')};
`;
const content={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css'};
test('mobile account dashboard signs in on the same Firebase project, lists private cloud data and signs out',{timeout:30000},async()=>{
 const server=createServer(async(req,res)=>{
   const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
   if(!p.startsWith(root+'/')){res.writeHead(404).end();return;}
   try{const data=await readFile(p);res.writeHead(200,{'Content-Type':content[path.extname(p)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--mute-audio']});
  const page=await browser.newPage({viewport:{width:375,height:844}});
  page.setDefaultTimeout(6000); page.on('pageerror',error=>console.error('page error:',error.message));
  await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:r.request().url().includes('firebase-auth')?authMock:r.request().url().includes('firebase-app')?appMock:firestoreMock}));
  const origin='http://127.0.0.1:'+server.address().port;
  const btn=name=>page.getByRole('button',{name,exact:true});
  await page.goto(origin+'/inloggen.html');
  await page.route('https://studio.jamaldrenthe.com/hub/',r=>r.fulfill({contentType:'text/html',body:'<h1>Local test of Hub destination</h1>'}));
  await btn('Verder met Google via Member Hub').click();
  await page.waitForURL('https://studio.jamaldrenthe.com/hub/');
  await page.getByRole('heading',{name:'Local test of Hub destination'}).waitFor();
  // Retain regression coverage for legacy components reused by the Hub.
  // This fixture only mounts the local legacy page; production redirects.
  await page.goto(origin+'/inloggen.html');
  await page.evaluate(()=>sessionStorage.setItem('signed-in','yes'));
  await page.goto(origin+'/account.html');
  await page.getByText('Welkom, Luna',{exact:true}).waitFor();
  assert.equal(await page.locator('#account-plan').innerText(),'Pro');
  assert.ok(await page.locator('#account-admin-nav').isHidden());
  assert.equal(await page.evaluate(()=>window.adminReads??0),0);
  await page.getByRole('heading',{name:'Wat wil je doen?'}).waitFor();
  const featured=()=>page.locator('#os-primary a').evaluateAll(elements=>elements.map(e=>e.dataset.module));
  assert.deepEqual(await featured(),['voicenote','notities','netwerk']);
  assert.ok(await page.locator('.os-dock').isVisible());
  assert.equal(await page.locator('a[data-module="production"]').getAttribute('href'),'https://studio.jamaldrenthe.com/?production');
  assert.equal(await page.locator('a[data-module="vocal"]').getAttribute('href'),'https://studio.jamaldrenthe.com/');
  await btn('Booth').click();
  assert.deepEqual(await featured(),['vocal','notities','overzicht']);
  await btn('Auto').click();
  await page.setViewportSize({width:1024,height:768});
  await page.waitForFunction(()=>document.querySelector('#os-primary a')?.dataset.module==='vocal');
  await page.setViewportSize({width:1440,height:900});
  await page.waitForFunction(()=>document.querySelector('#os-primary a')?.dataset.module==='production');
  assert.ok(await page.locator('.os-dock').isHidden());
  await page.setViewportSize({width:320,height:780});
  await page.waitForFunction(()=>document.querySelector('#os-primary a')?.dataset.module==='voicenote');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('link',{name:'Notities',exact:true}).first().click();
  await page.getByLabel('Titel',{exact:true}).fill('Refrein');
  await page.getByLabel('Tekst',{exact:true}).fill('Eerste tekstregel');
  await btn('Notitie opslaan').click();
  await page.getByText('Notitie opgeslagen op dit apparaat.',{exact:true}).waitFor();
  await page.reload();
  await btn('Refrein').click();
  assert.equal(await page.getByLabel('Tekst',{exact:true}).inputValue(),'Eerste tekstregel');
  await page.getByRole('link',{name:'VoiceNote',exact:true}).first().click();
  await page.locator('#os-vn-root .studio-vn-panel').waitFor();
  assert.equal(await page.locator('#os-vn-root audio').count(),0);
  await page.goto(origin+'/account.html#overzicht');
  await page.locator('[data-panel="overzicht"]').waitFor();
  await page.getByRole('link',{name:'Projecten',exact:true}).click();
  assert.equal(await page.locator('#account-project-list strong').innerText(),'<b>Vocal titel</b>');
  assert.equal(await page.locator('#account-project-list b').count(),0);
  await page.getByRole('link',{name:'Presets',exact:true}).click();
  await page.getByText('Mijn Vocal EQ',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Muziekdrive',exact:true}).click();
  await page.getByRole('heading',{name:'Music Drive'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('link',{name:'Instellingen',exact:true}).click();
  await page.getByLabel('Voornaam').fill('Luna gewijzigd');
  await btn('Instellingen opslaan').click();
  await page.getByText('Je profiel is opgeslagen.',{exact:true}).waitFor();
  await btn('Uitloggen').click();
  await page.getByRole('heading',{name:'Je werkruimte openen'}).waitFor();
  assert.equal(await page.locator('#account-project-list').innerText(),'');
  await page.evaluate(()=>sessionStorage.setItem('test-owner','yes'));
  await btn('Verder met Google').click();
  await page.getByRole('link',{name:'Beheer',exact:true}).waitFor();
  assert.equal(await page.locator('#account-plan').innerText(),'Beheerder');
  assert.equal(await page.evaluate(()=>window.adminReads??0),0);
  await page.getByRole('link',{name:'Beheer',exact:true}).click();
  await btn('New Artist').click();
  await page.getByLabel('Aanvraag',{exact:true}).selectOption('approved');
  await page.getByLabel('Abonnement',{exact:true}).selectOption('active');
  await page.getByLabel('Pakket',{exact:true}).selectOption('starter');
  await page.getByLabel('Geldig tot en met',{exact:true}).fill('2031-02-11');
  await btn('Wijzigingen opslaan').click();
  await page.getByText('Toegang en geschiedenis zijn opgeslagen.',{exact:true}).waitFor();
  const writes=await page.evaluate(()=>window.adminBatch.map(([path,value])=>[path,value.decision,value.updatedBy,value.auditId]));
  assert.deepEqual(writes,[
    ['studioUsers/another-user/access/membership','approved','fixture-user','00000111112222233333'],
    ['studioUsers/another-user/membershipHistory/00000111112222233333','approved','fixture-user','00000111112222233333'],
  ]);
  await page.getByRole('link',{name:'Muziekdrive',exact:true}).click();
  await page.getByRole('heading',{name:'Music Drive'}).waitFor();
  assert.equal(await page.locator('#account-admin-root').innerText(),'');

 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

test('Studio OS scan never touches mic, supports cross-tab recording stop, unexpected sign-out cleanup, and strict UID isolation',{timeout:30000},async()=>{
 const server=createServer(async(req,res)=>{
   const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);
   if(!p.startsWith(root+'/')){res.writeHead(404).end();return;}
   try{const data=await readFile(p);res.writeHead(200,{'Content-Type':content[path.extname(p)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH,
    args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--mute-audio'],
  });
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.__micCalls=0;
    window.__lastTracks=[];
    if(navigator.mediaDevices?.getUserMedia){
      const orig=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async(constraints)=>{
        window.__micCalls+=1;
        const stream=await orig(constraints);
        window.__lastTracks=stream.getAudioTracks();
        return stream;
      };
    }
  });
  await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:r.request().url().includes('firebase-auth')?authMock:r.request().url().includes('firebase-app')?appMock:firestoreMock}));
  const origin='http://127.0.0.1:'+server.address().port;
  const btn=name=>page.getByRole('button',{name,exact:true});

  // Sign in as User A
  await page.goto(origin+'/account.html');
  await page.evaluate(()=>{sessionStorage.setItem('test-uid','user-alpha');});
  await btn('Verder met Google').click();
  await page.getByText('Welkom, Luna',{exact:true}).waitFor();

  // Dock uses accessible SVG icons with >=44px touch targets
  const dockStats=await page.locator('.os-dock a').evaluateAll(links=>links.map(a=>({
    hasSvg:Boolean(a.querySelector('svg[aria-hidden="true"]')),
    height:a.getBoundingClientRect().height,
  })));
  assert.equal(dockStats.length,5);
  assert.ok(dockStats.every(s=>s.hasSvg&&s.height>=44));

  // Utility shortcuts expose existing account tabs (and hide Beheer for non-owner)
  assert.equal(await page.locator('#os-account-links [data-utility="projecten"]').count(),1);
  assert.equal(await page.locator('#os-account-links [data-utility="beheer"]').count(),0);

  // Scan console updates real status WITHOUT requesting microphone permission
  assert.equal(await page.evaluate(()=>window.__micCalls),0);
  await btn('Scan console').click();
  await page.waitForFunction(()=>document.querySelector('#os-scan-status')?.textContent.includes('Console opnieuw gemeten'));
  assert.equal(await page.evaluate(()=>window.__micCalls),0);

  // Explicit mic check requests mic only on click and immediately releases tracks
  await btn('Test microfoon').click();
  await page.waitForFunction(()=>document.querySelector('#os-audio-cell')?.dataset.state==='ok');
  assert.equal(await page.evaluate(()=>window.__micCalls),1);
  assert.equal(await page.evaluate(()=>window.__lastTracks.every(t=>t.readyState==='ended')),true);

  // Save a local note for User A and verify cancel-delete + discard-edits
  await page.getByRole('link',{name:'Notities',exact:true}).first().click();
  await page.getByLabel('Titel',{exact:true}).fill('Alpha Hook');
  await page.getByLabel('Tekst',{exact:true}).fill('Privé tekst van Alpha');
  await btn('Notitie opslaan').click();
  await page.getByText('Notitie opgeslagen op dit apparaat.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Verwijder Alpha Hook'}).click();
  await btn('Annuleren').click();
  await page.getByRole('button',{name:'Alpha Hook',exact:true}).waitFor();

  // Record a VoiceNote, switch tabs while recording, and stop+save from the cross-tab banner
  await page.getByRole('link',{name:'VoiceNote',exact:true}).first().click();
  await page.getByText('Klaar om op te nemen.',{exact:true}).waitFor();
  await page.getByLabel('Titel (optioneel)').fill('Cross-tab take');
  await btn('Start opname').click();
  await btn('Stop opname').waitFor();
  await page.waitForFunction(()=>document.querySelector('.studio-vn-timer')?.textContent==='00:01');
  await page.getByRole('link',{name:'Notities',exact:true}).first().click();
  await page.locator('#os-recording-notice').waitFor({state:'visible'});
  assert.equal(await page.locator('[data-os-dock="voicenote"]').getAttribute('data-recording'),'true');
  await page.locator('#os-recording-stop').click();
  await page.locator('#os-recording-notice').waitFor({state:'hidden'});
  await page.getByRole('link',{name:'VoiceNote',exact:true}).first().click();
  await page.getByText('Cross-tab take',{exact:true}).waitFor();

  // Start another recording and trigger an unexpected auth sign-out mid-recording
  await btn('Start opname').click();
  await btn('Stop opname').waitFor();
  await page.evaluate(()=>window.__triggerAuthSignOut());
  await page.getByRole('heading',{name:'Je werkruimte openen'}).waitFor();
  await page.getByText('Je bent uitgelogd. De actieve VoiceNote-opname is veilig gestopt en de microfoon is vrijgegeven.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__lastTracks.every(t=>t.readyState==='ended')),true);
  assert.equal(await page.locator('#os-vn-root').innerText(),'');

  // Sign in as User B and verify complete isolation of Notes and VoiceNotes
  await page.evaluate(()=>{sessionStorage.setItem('test-uid','user-beta');});
  await btn('Verder met Google').click();
  await page.getByText('Welkom, Luna',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Notities',exact:true}).first().click();
  await page.getByText('Nog geen notities op dit apparaat.',{exact:true}).waitFor();
  await page.getByRole('link',{name:'VoiceNote',exact:true}).first().click();
  await page.getByText('Nog geen opnames.',{exact:true}).waitFor();
  assert.equal(await page.locator('.studio-vn-item').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
