import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { wav16 } from './daw-core.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server = createServer(async (req,res) => {
  const name = new URL(req.url,'http://127.0.0.1').pathname;
  const types = { '/': ['index.html','text/html'], '/demo.mjs': ['demo.mjs','text/javascript'],
    '/daw-core.mjs': ['daw-core.mjs','text/javascript'] };
  const entry = types[name];
  if (!entry) { res.writeHead(404).end(); return; }
  res.writeHead(200, {'Content-Type':entry[1]}).end(await readFile(new URL(entry[0],import.meta.url)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser = await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),
    args:['--no-sandbox','--autoplay-policy=user-gesture-required']});
  const page = await browser.newPage({ viewport:{ width:390, height:844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + server.address().port);
  const wave = Float32Array.from({length:4410}, (_,i) => 0.6 * Math.sin(2*Math.PI*3200*i/44100));
  const wav = Buffer.from(wav16({length:wave.length,sampleRate:44100,numberOfChannels:1,getChannelData:()=>wave}));
  await page.locator('#file').setInputFiles({name:'synthetic-3200hz.wav',mimeType:'audio/wav', buffer:wav});
  await page.getByText('synthetic-3200hz.wav geladen', {exact:false}).waitFor();
  await page.getByRole('button',{name:'Speel één maat'}).click();
  await page.getByText('Patroon speelt.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Stop',exact:true}).click();
  await page.getByText('Gestopt.',{exact:true}).waitFor();
  await page.locator('#pan').fill('-1');
  await page.getByRole('button',{name:'Maak WAV'}).click();
  const link = page.getByRole('link',{name:'WAV downloaden'});
  await link.waitFor();
  const b64=await link.evaluate(async link=>{
    const rendered=new Uint8Array(await (await fetch(link.href)).arrayBuffer());
    let binary=''; for(let i=0;i<rendered.length;i+=8192) binary+=String.fromCharCode(...rendered.slice(i,i+8192));
    return btoa(binary);
  });
  const raw=Buffer.from(b64,'base64');
  assert.equal(raw.toString('ascii',0,4),'RIFF');
  assert.equal(raw.readInt16LE(22),2);
  assert.equal(raw.readInt32LE(24),44100);
  assert.equal(raw.readInt32LE(40),44100*2*2*2);
  let left=0,right=0, gap=0, beat=0;
  for(let i=0;i<44100;i++){
    const l=raw.readInt16LE(44+4*i),r=raw.readInt16LE(46+4*i);
    left+=l*l;right+=r*r;
    if(i>10000&&i<20000)gap+=l*l;
    if(i>22050&&i<26000)beat+=l*l;
  }
  assert(left>1e9 && right<left/1e6 && gap<beat/1e6 && beat>1e9);
  const audio = await page.evaluate(async samples=>{
    const m=await import('./daw-core.mjs');
    const ctx=new OfflineAudioContext(2,44100,44100);
    const ab=Uint8Array.from(samples).buffer;
    const buffer=await m.decodeSample(ctx,new File([ab],'fixture.wav',{type:'audio/wav'}));
    const steps=Array.from({length:16},(_,i)=>i===0);
    const render=async(filter,gain)=>{
      const x=await m.renderPattern(m.patternPlan({bpm:120,tracks:[{buffer,steps,filter,gain,pan:-1}]}));
      return Math.sqrt(x.getChannelData(0).slice(500,4000).reduce((a,b)=>a+b*b,0)/3500);
    };
    return {duration:buffer.duration,full:await render(20000,1),
      half:await render(20000,.5),filtered:await render(300,1)};
  }, [...wav]);
  assert(Math.abs(audio.duration-.1)<1e-6);
  assert(audio.full>.3 && Math.abs(audio.half/audio.full-.5)<1e-4);
  assert(audio.filtered/audio.full<.03);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({actualBrowser:await browser.version(),actualWavBytes:raw.length,
    decodeSeconds:audio.duration,activeBeatEnergy:Math.round(beat),gapEnergy:Math.round(gap),
    leftPanEnergy:Math.round(left),rightPanEnergy:Math.round(right),
    halfGainRatio:audio.half/audio.full,lowPassEnergyRatio:audio.filtered/audio.full,ui:'PASS 390px import/play/stop/export'},null,2));
} finally {
  await browser?.close();
  await new Promise(r=>server.close(r));
}
