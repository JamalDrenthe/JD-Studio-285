import { decodeSample, patternPlan, schedulePattern, renderPattern, wav16 } from './daw-core.mjs';
const $ = id => document.getElementById(id);
const status = document.querySelector('[role=status]');
const steps = [...Array(16)].map((_, i) => {
  const label = document.createElement('label'), step = document.createElement('input');
  step.type = 'checkbox'; step.checked = i % 4 === 0;
  label.append(step, String(i + 1)); $('steps').append(label); return step;
});
let ctx, sample, playback, download, importRevision = 0, exportRevision = 0, playRevision = 0;
const stop = () => { playRevision++; playback?.stop(); playback = null; $('stop').disabled = true; };
const plan = () => patternPlan({ bpm: $('bpm').valueAsNumber, tracks: [{
  buffer: sample, steps: steps.map(s => s.checked),
  gain: $('gain').valueAsNumber, pan: $('pan').valueAsNumber, filter: $('filter').valueAsNumber
}] });
function clearDownload() {
  $('download').hidden = true; $('download').removeAttribute('href');
  if (download) URL.revokeObjectURL(download);
  download = undefined;
}
$('file').onchange = async () => {
  const file = $('file').files[0], revision = ++importRevision;
  exportRevision++; stop(); clearDownload();
  sample = undefined; $('play').disabled = $('export').disabled = true;
  if (!file) return;
  status.textContent = 'Audio laden…';
  try {
    ctx ||= new AudioContext();
    const decoded = await decodeSample(ctx, file);
    if (revision !== importRevision) return;
    sample = decoded; $('play').disabled = $('export').disabled = false;
    status.textContent = `${file.name} geladen · ${decoded.duration.toFixed(2)} s`;
  } catch {
    if (revision === importRevision) status.textContent = 'Ongeldig of niet-ondersteund bestand. Probeer mono/stereo WAV tot 30 s en 20 MiB.';
  }
};
$('play').onclick = async () => {
  stop();
  const revision = playRevision;
  try {
    await ctx.resume();
    if (revision !== playRevision) return;
    const pattern = plan();
    if (!pattern.events.length) throw Error('Activeer minstens één stap.');
    const run = schedulePattern(ctx, pattern, ctx.currentTime + 0.08);
    playback = run;
    $('stop').disabled = false; status.textContent = 'Patroon speelt.';
    void run.finished.then(() => {
      if (playback !== run) return;
      playback = null; $('stop').disabled = true;
      if (status.textContent === 'Patroon speelt.') status.textContent = 'Patroon afgelopen.';
    });
  } catch (e) { status.textContent = e.message; }
};
$('stop').onclick = () => { stop(); status.textContent = 'Gestopt.'; };
$('export').onclick = async () => {
  const revision = ++exportRevision;
  clearDownload();
  try {
    const pattern = plan();
    if (!pattern.events.length) throw Error('Activeer minstens één stap.');
    status.textContent = 'WAV renderen…';
    const result = await renderPattern(pattern);
    if (revision !== exportRevision) return;
    download = URL.createObjectURL(new Blob([wav16(result)], { type:'audio/wav' }));
    $('download').href = download; $('download').hidden = false; status.textContent = 'WAV klaar.';
  } catch (e) { if (revision === exportRevision) status.textContent = e.message; }
};
