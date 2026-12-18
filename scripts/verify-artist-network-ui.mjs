import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const files=new Map([
 ['/',{type:'text/html; charset=utf-8',body:'<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/artist-network.css"><div id="mount"></div><script type="module" src="/fixture.js"></script>'}],
 ['/artist-network.js',{type:'text/javascript',body:await readFile(new URL('../artist-network.js',import.meta.url))}],
 ['/artist-network.css',{type:'text/css',body:await readFile(new URL('../artist-network.css',import.meta.url))}],
 ['/fixture.js',{type:'text/javascript',body:`
   import {mountArtistNetwork} from '/artist-network.js';
   const docs=new Map(), listeners=new Set();
   let index=0;
   const update=()=>queueMicrotask(()=>{for(const l of listeners)render(l)});
   const ref=(...path)=>({path:path.join('/'),id:path.at(-1)});
   const snap=r=>({ref:r,id:r.id,exists:()=>docs.has(r.path),data:()=>docs.get(r.path)});
   function render(l){
     const root=l.target.path+'/';
     if(!l.target.query){l.send(snap(l.target));return;}
     const data=[...docs.keys()].filter(k=>k.startsWith(root)&&!k.slice(root.length).includes('/')).map(k=>snap(ref(...k.split('/')))).reverse();
     l.send({docs:data,size:data.length,empty:data.length===0});
   }
   const f={doc:(r,...path)=>path.length?ref(...path):ref(...r.path.split('/'),('i'+ ++index).padEnd(20,'a')),
     collection:(...args)=>ref(...args.slice(1)),query:r=>({...r,query:true}),orderBy:()=>0,limit:()=>0,
     serverTimestamp:()=>({toDate:()=>new Date(2026,1,1)}),
     getDoc:async r=>snap(r),onSnapshot:(target,send)=>{const l={target,send};listeners.add(l);queueMicrotask(()=>{if(listeners.has(l))render(l)});return()=>listeners.delete(l)},
     addDoc:async(r,data)=>{const p=f.doc(r);docs.set(p.path,data);update();},
     deleteDoc:async r=>{docs.delete(r.path);update();},
     updateDoc:async(r,data)=>{docs.set(r.path,{...docs.get(r.path),...data});update();},
     runTransaction:async(_,action)=>{const v=await action({get:f.getDoc,set:(r,d)=>docs.set(r.path,d),delete:r=>docs.delete(r.path)});update();return v;}
   };
   window.studioNetwork=mountArtistNetwork(document.querySelector('#mount'),{db:{},uid:'test-owner',firestore:f,approved:false});
 `}],
]);
test('Opt-in, text rendering, discussion controls and responsive layout',async()=>{
  const server=createServer((req,res)=>{
    const file=files.get(req.url);
    if(!file){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':file.type});res.end(file.body);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
    const page=await browser.newPage({viewport:{width:375,height:720}});
    page.setDefaultTimeout(5000);
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.getByText('Het artiestennetwerk is beschikbaar voor goedgekeurde leden',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Delen met leden'}).count(),0);
    await page.evaluate(()=>window.studioNetwork.setApproved(true));
    await page.getByLabel('Naam in het netwerk').fill('Studio test artiest');
    await page.getByRole('button',{name:'Profiel zichtbaar maken'}).click();
    await page.getByLabel('Wat maak je op dit moment?').fill('<img src=x onerror=alert(1)>');
    await page.getByRole('button',{name:'Delen met leden'}).click();
    await page.getByText('<img src=x onerror=alert(1)>',{exact:true}).waitFor();
    assert.equal(await page.locator('#mount img').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
    await page.getByRole('button',{name:'Vind ik leuk'}).click();
    await page.getByRole('button',{name:'Vind ik leuk',pressed:true}).waitFor();
    await page.getByRole('button',{name:'Reacties bekijken'}).click();
    await page.getByLabel('Schrijf een reactie').fill('Samen een sessie maken?');
    await page.getByRole('button',{name:'Reageren'}).click();
    await page.getByText('Samen een sessie maken?',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Eigen bericht verwijderen'}).click();
    await page.getByRole('button',{name:'Definitief verwijderen'}).click();
    await page.getByText('Er zijn nog geen updates van leden.').waitFor();
    await page.evaluate(()=>window.studioNetwork.setApproved(false));
    await page.getByText('Het artiestennetwerk is beschikbaar voor goedgekeurde leden',{exact:false}).waitFor();
    assert.equal(await page.getByLabel('Wat maak je op dit moment?').count(),0);
  }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
