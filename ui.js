'use strict';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const M = window.INKLAB_MODEL;
const icons = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  history:'<path d="M3 12a9 9 0 1 0 2.7-6.5L3 8m0-5v5h5m4-1v5l3 2"/>',
  network:'<path d="m9 6 6 4M9 18l6-4M6 9v6m12-6V6m0 9v3"/><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="12" r="3"/><circle cx="18" cy="4" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
  book:'<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6Zm0 0v14"/>',
  moon:'<path d="M20.8 13A9 9 0 1 1 11 3.2a7.5 7.5 0 0 0 9.8 9.8Z"/>',
  sun:'<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  pen:'<path d="m14 5 5 5M3 21l5.2-1.2L20.5 7.5a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4.2 15.8Z"/>',
  draw:'<path d="m15 5 4 4M9 15l4.3-.9 8.2-8.2a1.8 1.8 0 0 0 0-2.5l-.9-.9a1.8 1.8 0 0 0-2.5 0L9.9 10.7ZM5 5C1 7 1 11 5 12M4 17C.5 20 5 23 10 20c4-2.4 6-1.8 10 .3"/>',
  erase:'<path d="m5 11 8 8m-6.5 1-4-4a1.9 1.9 0 0 1 0-2.7L13 2.8a2 2 0 0 1 2.8 0l5.4 5.4a2 2 0 0 1 0 2.8l-9 9Zm0 0H22"/>',
  undo:'<path d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/>',
  redo:'<path d="m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h3"/>',
  trash:'<path d="M3 6h18m-12 0V3h6v3m4 0-1 14a1.2 1.2 0 0 1-1.2 1H7.2A1.2 1.2 0 0 1 6 20L5 6m5 4v7m4-7v7"/>',
  shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1.4 4.4-3m5.1-6.9C15.8 6.6 16.9 6 18 6h3m-3-3 3 3-3 3"/>',
  scan:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M2 12h20m-14-4h8m-8 8h8"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  db:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
  target:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>',
  chart:'<path d="M4 3v17h17M9 15v-4m5 4V5m5 10V8"/>',
  shield:'<path d="M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5ZM8.5 12l2.3 2.4 4.7-5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>'
};
function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" class="ico">'+icons[name]+'</svg>';
}
$$('[data-i]').forEach(el => el.outerHTML = icon(el.dataset.i));
const pad=$('#pad'), ctx=pad.getContext('2d',{willReadFrequently:true});
const dialog=$('#detail');
const penColor = () => getComputedStyle(document.documentElement).getPropertyValue('--stroke').trim();
const storeKey='inklab-recent-v1';
let historyItems=[];
try { historyItems=JSON.parse(localStorage.getItem(storeKey)||'[]').slice(0,24) } catch {}
let drawing=[{sample:3}], previous=[], future=[], held=null, tool='pen', firstPage=true;
let lastScores=null, lastPixels=null, frame, timer, pending=null;
const isSample = () => drawing.length===1 && drawing[0].sample!==undefined;
const percent = p => (p*100).toFixed(1)+'%';
const pretty = p => p>0 && p<.0005 ? '<0.1%' : percent(p);
const fmt = n => n.toLocaleString('en-US');

function show(title,html) {
  $('#detail-title').textContent=title;
  $('#detail-content').innerHTML=html;
  dialog.showModal();
  dialog.scrollTop=0;
}
$('#close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{
  if(e.target===dialog){
    const box=dialog.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
  }
});
$('#help').onclick=()=>show('How it works',
  '<h3>Draw one digit</h3><p>Write a single digit from 0 to 9 with a finger, mouse or stylus. Your first pen stroke replaces the example. Use Clear before writing another number.</p>'+
  '<h3>See the input</h3><p>InkLab crops the drawing and turns it into 64 pixel values. Tap Model input to inspect the 8 × 8 grid.</p>'+
  '<h3>Read the prediction</h3><p>The network scores all ten digits as you draw. If the first two matches are close, try writing a larger, clearer digit. Undo and the eraser can help.</p>'+
  '<h3>Review your sketches</h3><p>History keeps up to 24 results in this browser. Reopen an entry to edit it or use Clear history to remove them.</p>'+
  '<a class="action" href="#model" onclick="this.closest(\'dialog\').close()">Explore the model</a>');
$('#score-info').onclick=()=>show('What confidence means',
  '<p>Confidence is the winning digit’s share of the ten model scores after softmax. It describes this drawing only. It is not a guarantee of correctness.</p><p>The test accuracy below the pad measures how often the network was right on a separate set of labeled examples.</p>');
$('#input-view').onclick=()=>{
  if(!lastPixels)return;
  show('What the model sees','<div class="pixels"></div><p>The drawing is cropped and centered on an 8 × 8 grid. Darker cells contain more ink. The network reads all 64 values, one row at a time.</p>');
  drawGrid($('#detail-content .pixels'),lastPixels);
};
function updateTheme() {
  const dark=document.documentElement.dataset.theme==='dark', btn=$('#theme');
  btn.innerHTML=icon(dark?'sun':'moon');
  btn.title='Switch to '+(dark?'light':'dark')+' mode';
  btn.setAttribute('aria-label',btn.title);
}
$('#theme').onclick=()=>{
  let theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  document.documentElement.dataset.theme=theme;
  try{localStorage.setItem('inklab-theme',theme)}catch{}
  updateTheme(); render();
  if(!$('#history').hidden)renderHistory();
};
updateTheme();

// Store coordinates relative to a centered 300-unit-tall pad. Resizing changes
// the display scale but never stretches handwriting along just one axis.
function paint(c, strokes, thumb=false) {
  const {width:w,height:h}=c.canvas;
  c.clearRect(0,0,w,h);
  const scale=h/300;
  let fit=1;
  for(const s of strokes) if(s.points && !s.erase){
    for(const [x] of s.points) fit=Math.min(fit,(w/scale/2)/(Math.abs(x)+14));
  }
  c.save();
  c.translate(w/2,h/2); c.scale(scale*fit,scale*fit);
  c.lineCap='round'; c.lineJoin='round';
  const color=c.createLinearGradient(-92,-115,82,117);
  color.addColorStop(0,document.documentElement.dataset.theme==='dark'?'#c2abff':'#8455fb');
  color.addColorStop(1,document.documentElement.dataset.theme==='dark'?'#9771ff':'#5b36e5');
  c.strokeStyle=thumb?penColor():color;
  for(const s of strokes) {
    c.globalCompositeOperation=s.erase?'destination-out':'source-over';
    c.lineWidth=s.erase?43:22;
    if(s.sample!==undefined){
      c.save(); c.translate(-99,-120);
      c.stroke(new Path2D(EXAMPLES[s.sample])); c.restore();
    } else if(s.points?.length) {
      const pt=s.points;
      c.beginPath(); c.moveTo(...pt[0]);
      for(let i=1;i<pt.length-1;i++){
        const [x,y]=pt[i], [nx,ny]=pt[i+1];
        c.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
      }
      if(pt.length===1)c.lineTo(pt[0][0]+.01,pt[0][1]);
      else c.lineTo(...pt[pt.length-1]);
      c.stroke();
    }
  }
  c.restore();
}
function drawGrid(holder,px){
  if(!holder.children.length)holder.innerHTML='<span></span>'.repeat(64);
  Array.from(holder.children).forEach((cell,i)=>{
    const amount = Math.round((px?.[i]||0)*100);
    cell.style.backgroundColor='color-mix(in srgb, var(--accent) '+amount+'%, var(--empty))';
  });
}
function rows(el, scores, total){
  if(!el.children.length)el.innerHTML=('<div class="row"><span class="label"></span><div class="track"><div class="fill"></div></div><span class="value"></span></div>').repeat(total);
  Array.from(el.children).forEach((row,i)=>{
    const entry=scores?.[i];
    row.classList.toggle('leading',i===0&&!!entry);
    row.querySelector('.label').textContent=entry?entry.digit:'–';
    row.querySelector('.value').textContent=entry?pretty(entry.score):'–';
    const fill=row.querySelector('.fill');
    fill.style.width=(entry?entry.score*100:0)+'%';
    fill.style.minWidth=entry?.score>=.0005?'3px':'0';
  });
}
function render() {
  paint(ctx,drawing);
  lastPixels=drawing.length?Ink.pixels(ctx.getImageData(0,0,pad.width,pad.height).data,pad.width,pad.height):null;
  lastScores=lastPixels?Ink.predict(M,lastPixels):null;
  const best=lastScores?.[0];
  $('#digit').textContent=best?best.digit:'–';
  $('#confidence').textContent=best?percent(best.score):'–';
  $('#status').textContent=best?'Live':'Ready';
  $('#status').classList.toggle('idle',!best);
  $('#announcement').textContent=best?'Prediction '+best.digit+', confidence '+percent(best.score):'Waiting for a digit';
  $('.guide').hidden=!!lastPixels||held!==null;
  $('.guide span').textContent=drawing.length?'Draw a larger digit':'Draw a digit here';
  $('#all').disabled=!best; $('#input-view').disabled=!best;
  $('#undo').disabled=!previous.length; $('#redo').disabled=!future.length;
  $('#clear').disabled=!drawing.length;
  $$('.sample').forEach(b=>b.setAttribute('aria-pressed',isSample()&&Number(b.dataset.number)===drawing[0].sample));
  drawGrid($('#pixels'),lastPixels);
  rows($('#top3'),lastScores,3);
}
function resize(){
  if(!pad.clientWidth)return;
  // A fixed raster height and an even width keep examples pixel aligned
  // across phone and desktop screens regardless of device pixel ratio.
  pad.height=528;
  pad.width=2*Math.round(264*pad.clientWidth/pad.clientHeight);
  render();
}
new ResizeObserver(resize).observe(pad);
$('#all').onclick=()=>{
  if(lastScores){show('All predictions','<div id="every"></div><p>Scores are rounded to one decimal place.</p>');rows($('#every'),lastScores,10)}
};

function persist(){
  try{localStorage.setItem(storeKey,JSON.stringify(historyItems))}catch{}
}
function savePending(){
  clearTimeout(timer);
  if(!pending)return;
  historyItems.unshift(pending);
  historyItems=historyItems.slice(0,24);
  pending=null;
  persist();
}
function scheduleSave(){
  if(!lastScores)return;
  const {digit,score}=lastScores[0];
  pending={drawing:structuredClone(drawing),digit,score,time:Date.now()};
  clearTimeout(timer);
  timer=setTimeout(savePending,950);
}
window.addEventListener('pagehide',savePending);
function remember(){
  previous.push(drawing);
  if(previous.length>40)previous.shift();
  future=[];
}
function selectTool(name) {
  tool=name;
  pad.classList.toggle('erasing',tool==='erase');
  for(const t of ['pen','erase']) $('#'+t).setAttribute('aria-pressed',tool===t);
}
$('#pen').onclick=()=>selectTool('pen');
$('#erase').onclick=()=>selectTool('erase');
$('#undo').onclick=()=>{
  if(!previous.length||held!==null)return;
  clearTimeout(timer);pending=null;future.push(drawing);drawing=previous.pop();render();
};
$('#redo').onclick=()=>{
  if(!future.length||held!==null)return;
  previous.push(drawing);drawing=future.pop();render();scheduleSave();
};
$('#clear').onclick=()=>{
  if(held!==null)return;
  savePending();remember();drawing=[];selectTool('pen');render();
};
function choice(n,save=true) {
  if(held!==null)return;
  savePending();remember();drawing=[{sample:n}];selectTool('pen');render();
  if(save)scheduleSave();
}
function examples() {
  const set=firstPage?[2,3,5,7,8]:[0,1,4,6,9];
  const holder=$('#samples');
  holder.innerHTML='';
  for(const n of set) {
    const button=document.createElement('button');
    button.className='sample';
    button.dataset.number=n;
    button.setAttribute('aria-label','Try digit '+n);
    button.title='Try '+n;
    button.innerHTML='<svg viewBox="0 0 200 240" aria-hidden="true"><path d="'+EXAMPLES[n]+'" fill="none" stroke="currentColor" stroke-width="17" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    button.onclick=()=>choice(n);
    holder.appendChild(button);
  }
  render();
}
$('#shuffle').onclick=()=>{firstPage=!firstPage;examples()};
function point(e) {
  const r=pad.getBoundingClientRect(), scale=300/r.height;
  const limit=(n,max)=>Math.round(10*Math.max(-max,Math.min(n,max)))/10;
  return [limit((e.clientX-r.x-r.width/2)*scale,r.width*scale/2-14),
          limit((e.clientY-r.y-r.height/2)*scale,138)];
}
pad.addEventListener('pointerdown',e=>{
  if(e.button!==0||held!==null||(!drawing.length&&tool==='erase'))return;
  e.preventDefault();held=e.pointerId;pad.setPointerCapture(held);
  clearTimeout(timer);pending=null;remember();
  drawing=[...(isSample()&&tool==='pen'?[]:drawing),{points:[point(e)],erase:tool==='erase'}];
  render();
});
pad.addEventListener('pointermove',e=>{
  if(held!==e.pointerId)return;
  const points=drawing[drawing.length-1].points;
  const p=point(e), q=points[points.length-1];
  if(Math.hypot(p[0]-q[0],p[1]-q[1])<.85)return;
  points.push(p);
  if(!frame)frame=requestAnimationFrame(()=>{frame=null;render()});
});
function endStroke(e) {
  if(held!==e.pointerId)return;
  if(e.type==='pointerup')drawing[drawing.length-1].points.push(point(e));
  held=null;
  if(frame){cancelAnimationFrame(frame);frame=null}
  render();scheduleSave();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,endStroke);
document.addEventListener('keydown',e=>{
  if(dialog.open||$('#playground').hidden||held!==null||e.altKey)return;
  let key=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey) {
    if(key==='z'||key==='y'){e.preventDefault();$(key==='y'||e.shiftKey?'#redo':'#undo').click()}
    return;
  }
  if(key==='c')$('#clear').click();
  if(key==='e')selectTool('erase');
  if(key==='p')selectTool('pen');
  if(/^[0-9]$/.test(key))choice(Number(key));
});

function renderHistory() {
  const list=$('#history-list');
  list.replaceChildren();
  $('#wipe').disabled=!historyItems.length;
  if(!historyItems.length){
    list.innerHTML='<div class="empty">'+icon('history')+'<h3>No predictions yet</h3><p>Draw a digit or try an example to save your first result.</p><a class="action" href="#playground">Open playground</a></div>';
  }
  for(const item of historyItems){
    const b=document.createElement('button');
    b.className='history-item';
    b.innerHTML='<span class="history-thumb"><canvas width="220" height="220"></canvas></span><span><b></b><small class="time"></small><small class="kind"></small></span>';
    b.querySelector('b').textContent=item.digit+' · '+percent(item.score);
    b.querySelector('.time').textContent=new Date(item.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    b.querySelector('.kind').textContent=item.drawing.length===1&&item.drawing[0].sample!==undefined?'Example':'Drawing';
    paint(b.querySelector('canvas').getContext('2d'),item.drawing,true);
    b.onclick=()=>{
      remember();drawing=structuredClone(item.drawing);selectTool('pen');
      if(isSample())firstPage=[2,3,5,7,8].includes(drawing[0].sample);
      location.hash='playground';examples();
    };
    list.appendChild(b);
  }
}
$('#wipe').onclick=()=>{
  show('Clear history?','<p>This will remove all saved predictions on this device. Your current drawing will stay on the pad.</p><button class="action" id="confirm">Clear history</button>');
  $('#confirm').onclick=()=>{historyItems=[];persist();renderHistory();dialog.close()};
};
function modelInfo(){
  const total=M.train+M.test;
  const acc=(M.accuracy*100).toFixed(2)+'%';
  $('#count').textContent=fmt(total)+' samples';
  $('#accuracy').textContent=acc;
  $('#dataset').textContent='Of the '+fmt(total)+' labeled images, '+fmt(M.train)+' were used for training. Four extra variants of each training image brought the training set to '+fmt(M.augmented)+' examples. The remaining '+M.test+' images were kept separate for testing.';
  $('#metrics').innerHTML='<div><b>'+acc+'</b>Accuracy</div><div><b>'+M.correct+' / '+M.test+'</b>Correct</div><div><b>'+M.macroF1.toFixed(3)+'</b>Macro F1</div>';
  let html='<table aria-label="Confusion matrix, true digit by predicted digit"><thead><tr><th></th>';
  for(let i=0;i<10;i++)html+='<th scope="col">'+i+'</th>';
  html+='</tr></thead><tbody>';
  M.confusion.forEach((row,i)=>{
    html+='<tr><th scope="row">'+i+'</th>';
    row.forEach((n,j)=>html+='<td class="'+(n?(i===j?'hit':'miss'):'')+'" title="Actual '+i+', predicted '+j+': '+n+'">'+n+'</td>');
    html+='</tr>';
  });
  $('#matrix').innerHTML=html+'</tbody></table>';
  $('#matrix-summary').textContent='Purple cells show correct predictions. Orange cells mark the '+(M.test-M.correct)+' mistakes. Test results describe this dataset. Accuracy on freehand drawings may differ.';
  const points=[5,8,6,4].map((n,i)=>Array.from({length:n},(_,j)=>[48+i*98,77+(j-(n-1)/2)*18]));
  let svg='';
  points.slice(0,-1).forEach((layer,i)=>layer.forEach(([x,y])=>points[i+1].forEach(([a,b])=>svg+='<path stroke="currentColor" stroke-width="1.1" opacity=".22" d="M'+x+' '+y+'L'+a+' '+b+'"/>')));
  points.flat().forEach(([x,y])=>svg+='<circle cx="'+x+'" cy="'+y+'" r="5.4" fill="currentColor" />');
  $('#diagram').innerHTML=svg;
}
function route() {
  const key=['history','model'].includes(location.hash.slice(1))?location.hash.slice(1):'playground';
  if(dialog.open)dialog.close();
  savePending();
  $$('.page').forEach(el=>el.hidden=el.id!==key);
  $$('nav a').forEach(a=>a.hash==='#'+key?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(key==='history')renderHistory();
  if(key==='playground')resize();
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
$$('nav a,.brand').forEach(a=>a.addEventListener('click',e=>{if(a.hash===location.hash){e.preventDefault();route()}}));
modelInfo();
examples();
route();
