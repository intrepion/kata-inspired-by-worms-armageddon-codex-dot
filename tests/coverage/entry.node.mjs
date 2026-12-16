import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/engine.ts';
test('the actual firing controls cancel on focus loss and restore a saved range match',async()=>{
 const nodes=new Map(), win=new Map(), doc=new Map(), weapons=[], storage=new Map();
 const grad={addColorStop(){}};let blast=0,terrainWrites=0;const stroked=[];
 const ctx=new Proxy({createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},createLinearGradient(){return grad;},createRadialGradient(){return grad;},putImageData(){terrainWrites++;},fill(){if(typeof this.fillStyle==='string'&&this.fillStyle.startsWith('rgba(255,215,120,'))blast++;},stroke(){stroked.push(this.strokeStyle);}},{get(o,k){return o[k]??(()=>{});}});
 class Item {
  constructor(tag='DIV',id=''){this.tagName=tag.toUpperCase();this.id=id;this.dataset={};this.attrs={};this.style={};this.classList={toggle(){}};this.small={};}
  set innerHTML(s){this.html=s;for(const [,tag,id] of s.matchAll(/<(\w+)[^>]*\bid="([^"]+)"/g))nodes.set(id,new Item(tag,id));}
  getContext(){return ctx;}
  querySelector(){return this.small;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,v){this['on'+k]=v;}
  matches(s){return (this.tagName==='INPUT'&&s.includes('input'))||(this.tagName==='SELECT'&&s.includes('select'))||(this.tagName==='BUTTON'&&s.includes('button')&&!(s.includes(':not(#fire)')&&this.id==='fire'));}
  click(){if(!this.disabled)this.onclick?.({detail:0,preventDefault(){}});}
  getBoundingClientRect(){return {left:0,top:0,width:960,height:540};}
  focus(){}
  setPointerCapture(id){this.pointer=id;}
  hasPointerCapture(id){return this.pointer===id;}
  releasePointerCapture(id){assert.equal(this.pointer,id);this.pointer=undefined;}
 }
 nodes.set('app',new Item());
 const $=id=>{assert.ok(nodes.has(id),id);return nodes.get(id);};
 globalThis.document={getElementById:id=>nodes.get(id),createElement:tag=>new Item(tag),querySelectorAll(){if(!weapons.length)for(const [,v] of $('app').html.matchAll(/data-weapon="([^"]+)"/g)){const b=new Item('button');b.dataset.weapon=v;weapons.push(b);}return weapons;},addEventListener:(k,v)=>doc.set(k,v),hidden:false};
 globalThis.addEventListener=(k,v)=>win.set(k,v);
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 let frame;globalThis.requestAnimationFrame=cb=>{frame=cb;};
 await import('../../src/main.ts');
 $('load').click();assert.match($('notice').textContent,/No valid save/);
 $('mode').value='range';$('map').value='1';$('new').click();
 assert.equal($('maptag').textContent,'THE SALAD BOWL');
 assert.match(weapons.find(x=>x.dataset.weapon==='bomb').small.textContent,/∞/);
 const send=(kind,key,target=$('game'),repeat=false)=>win.get(kind)({key,target,repeat,preventDefault(){}});
 send('keydown',' ');assert.equal($('fire').attrs['aria-pressed'],'true');
 let now=performance.now();for(let i=0;i<12;i++)frame(now+=50);
 assert.ok(Number.parseInt($('powervalue').textContent)>10);
 document.hidden=true;doc.get('visibilitychange')();assert.equal($('fire').attrs['aria-pressed'],'false');
 assert.equal($('pause').textContent,'Resume');send('keyup',' ');
 document.hidden=false;$('pause').click();assert.equal($('pause').textContent,'Pause');
 send('keydown',' ');for(let i=0;i<8;i++)frame(now+=50);send('keyup',' ');
 assert.equal($('fire').disabled,true);
 $('save').click();assert.match($('notice').textContent,/Garden bottled/);
 const saved=storage.get('burrow-brigade-v1');assert.ok(saved.length>100);
 $('map').value='2';$('new').click();assert.equal($('maptag').textContent,'MOONLIT MULCH');
 $('load').click();assert.match($('notice').textContent,/Saved garden restored/);
 assert.equal($('mode').value,'range');assert.equal($('maptag').textContent,'THE SALAD BOWL');
 assert.equal($('fire').disabled,true);

 // A new range match exercises pointer cancellation before a distinct
 // pointer release, then the actual bomb blast and terrain redraw.
 $('map').value='1';$('new').click();
 const fire=$('fire'), pointer=(pointerId,button=0)=>({pointerId,button,preventDefault(){}});
 fire.onpointerdown(pointer(1,2));assert.equal(fire.attrs['aria-pressed'],'false');
 fire.onpointerdown(pointer(2));assert.ok(fire.hasPointerCapture(2));
 fire.onpointerdown(pointer(3));assert.equal(fire.hasPointerCapture(3),false);
 win.get('pointercancel')(pointer(3));assert.equal(fire.attrs['aria-pressed'],'true');
 win.get('pointercancel')(pointer(2));assert.equal(fire.attrs['aria-pressed'],'false');
 assert.equal(fire.hasPointerCapture(2),false);
 weapons.find(x=>x.dataset.weapon==='bomb').click();
 fire.onpointerdown(pointer(4));assert.ok(fire.hasPointerCapture(4));
 win.get('pointerup')(pointer(1));assert.equal(fire.attrs['aria-pressed'],'true');
 win.get('pointerup')(pointer(4));assert.equal(fire.hasPointerCapture(4),false);
 assert.equal(fire.disabled,true);
 const previousWrites=terrainWrites;
 for(let i=0;i<60;i++)frame(now+=50);
 assert.ok(blast>0,'bomb detonation painted a blast');
 assert.ok(terrainWrites>previousWrites,'terrain buffer refreshed for the crater');

 $('new').click();weapons.find(x=>x.dataset.weapon==='glove').click();
 assert.match(fire.html,/Fire glove/);
 frame(now+=50);assert.ok(stroked.includes('#fff1b2'),'glove range is outlined');
 const tele=weapons.find(x=>x.dataset.weapon==='teleport');tele.click();
 assert.equal($('blink-controls').hidden,false);assert.match(fire.html,/Blink to column/);
 $('blink-x').value='480';$('blink-x').oninput();frame(now+=50);
 assert.equal($('blink-x').value,'480');
 assert.ok(stroked.some(c=>c==='#b7f3c2'||c==='#f18989'),'blink destination has a visual validity marker');

 // UI hotseat: blink spends one charge through the actual battlefield click.
 $('mode').value='hotseat';$('map').value='0';$('new').click();
 const reference=new Game(42,0,'hotseat');
 const destination=Array.from({length:91},(_,i)=>20+i*10).find(x=>Math.abs(x-reference.captain.x)>80&&reference.teleportLanding(x));
 assert.ok(destination);
 tele.click();$('game').onclick({clientX:destination});
 assert.equal(fire.disabled,true);
 $('save').click();
 const blinked=Game.load(storage.get('burrow-brigade-v1'));
 assert.equal(blinked.captain.x,destination);
 assert.equal(blinked.teleports[0],0);
 assert.equal(blinked.phase,'settle');
 const persisted=storage.get('burrow-brigade-v1');
 const store=localStorage.setItem;
 localStorage.setItem=()=>{throw new Error('quota unavailable');};
 $('save').click();
 assert.match($('notice').textContent,/Storage unavailable.*match continues/);
 assert.equal(storage.get('burrow-brigade-v1'),persisted);
 localStorage.setItem=store;

 $('mode').value='range';$('new').click();
 $('angle').value='35';$('angle').oninput();assert.equal($('angle').value,'35');
 send('keydown',']');frame(now+=200);assert.equal($('angle').value,'37');
 send('keydown','[');frame(now+=200);assert.equal($('angle').value,'35');
 send('keydown',' ', $('angle'));assert.equal(fire.attrs['aria-pressed'],'false');
 send('keydown','Escape',$('angle'));
 assert.equal($('overlay').hidden,false);assert.match($('overlay').html,/Garden intermission/);
 $('resume').onclick();assert.equal($('overlay').hidden,true);
 fire.onpointerdown(pointer(9));
 fire.onlostpointercapture(pointer(9));
 assert.equal(fire.attrs['aria-pressed'],'false');
 send('keydown','Enter',fire);assert.equal(fire.attrs['aria-pressed'],'true');
 send('keydown','Enter',fire);assert.equal(fire.attrs['aria-pressed'],'false');


 // Sound, native button activation, motion holds and restart all use the actual UI handlers.
 const sounds=[];
 globalThis.AudioContext=class{
  currentTime=0;destination={};
  resume(){return Promise.resolve();}
  createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){sounds.push('start');},stop(){}};}
  createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
 };
 $('sound').click();assert.equal($('sound').textContent,'Sound on');
 assert.equal($('sound').attrs['aria-pressed'],'true');assert.equal(sounds.length,1);
 $('new').click();
 fire.onclick({detail:1});assert.equal(fire.attrs['aria-pressed'],'false');
 fire.click();assert.equal(fire.attrs['aria-pressed'],'true');
 fire.onlostpointercapture(pointer(17));assert.equal(fire.attrs['aria-pressed'],'true');
 fire.click();assert.equal(fire.attrs['aria-pressed'],'false');
 assert.equal(sounds.length,2,'assistive activation fires exactly once');
 $('sound').click();assert.equal($('sound').textContent,'Sound off');
 assert.equal($('sound').attrs['aria-pressed'],'false');assert.equal(sounds.length,2);

 const readGame=()=>{$('save').click();return Game.load(storage.get('burrow-brigade-v1'));};
 const initial=new Game(42,0,'range');
 $('map').value='0';$('new').click();
 for(let i=0;i<4;i++)frame(now+=50);
 const x=readGame().captain.x;
 send('keydown','ArrowRight');for(let i=0;i<4;i++)frame(now+=50);send('keyup','ArrowRight');
 assert.ok(readGame().captain.x>x);
 const right=readGame().captain.x;
 send('keydown','ArrowLeft');for(let i=0;i<5;i++)frame(now+=50);send('keyup','ArrowLeft');
 assert.ok(readGame().captain.x<right);
 $('left').click();assert.equal(readGame().direction,-1);
 $('right').click();assert.equal(readGame().direction,1);
 $('jump').click();assert.ok(readGame().captain.vy<0);
 send('keydown','ArrowUp');send('keydown','ArrowUp',$('game'),true);
 send('keydown','3');frame(now+=170);assert.match(fire.html,/Fire glove/);
 send('keydown','2');frame(now+=170);assert.equal(readGame().weapon,'bomb');
 send('keydown','1');frame(now+=170);assert.equal(readGame().weapon,'pod');
 $('game').onclick({clientX:200});assert.equal(readGame().phase,'aim');
 send('keydown',' ',$('game'),true);assert.equal(fire.attrs['aria-pressed'],'false');
 document.hidden=false;doc.get('visibilitychange')();assert.equal($('pause').textContent,'Pause');

 for(const winner of [0,1,null]){
  const game=new Game(42,0,'hotseat');
  for(const unit of game.units)if(unit.team!==winner)unit.hp=0;
  assert.equal(game.result(),true);
  game.wind=-9;
  storage.set('burrow-brigade-v1',game.save());$('load').click();
  assert.match($('turn').html,/GARDEN CLOSED.*Wind ← 9/);
  const title=winner===0?/Marmalade takes the patch/:winner===1?/Nightshade takes the patch/:/Mutually composted/;
  assert.match($('overlay').html,title);
  frame(now+=170);
  $('rematch').click();assert.equal($('overlay').hidden,true);
 }
 const cpu=new Game(42,0,'ai');cpu.next();assert.equal(cpu.human,false);
 storage.set('burrow-brigade-v1',cpu.save());$('load').click();
 assert.equal(fire.disabled,true);
 send('keydown','3');assert.equal(readGame().weapon,'pod');

 const blinker=new Game(42,0,'range');
 blinker.terrain.cells.fill(0);blinker.weapon='teleport';blinker.destinationX=480;
 storage.set('burrow-brigade-v1',blinker.save());$('load').click();frame(now+=170);
 assert.ok(stroked.includes('#f18989'),'invalid blink destination is marked');
 const destination2=Array.from({length:91},(_,i)=>20+i*10).find(x=>Math.abs(x-initial.captain.x)>80&&initial.teleportLanding(x));
 assert.ok(destination2);
 initial.weapon='teleport';initial.destinationX=destination2;
 storage.set('burrow-brigade-v1',initial.save());$('load').click();
 $('sound').click();const prior=sounds.length;
 fire.onpointerdown(pointer(33));
 assert.ok(sounds.length>prior,'instant activation makes one local sound');
 assert.equal(fire.hasPointerCapture(33),false,'instant activation never enters a pointer hold');
 assert.equal(readGame().captain.x,destination2);


 $('map').value='0';$('new').click();
 fire.onpointerdown(pointer(34));
 assert.equal(fire.attrs['aria-pressed'],'true');
 send('keydown','3');
 fire.releasePointerCapture(34); // capture can end before the global pointer-up callback
 win.get('pointerup')(pointer(34));
 assert.equal(fire.attrs['aria-pressed'],'false');
 assert.equal(readGame().phase,'aim','a weapon swap cancels the original charge');
 const lowArc=new Game(42,0,'range');
 lowArc.angle=5;lowArc.power=10;lowArc.wind=10;
 lowArc.terrain.cells.fill(0);
 for(let y=0;y<540;y+=2)for(let x=lowArc.captain.x+18;x<lowArc.captain.x+42;x+=2)
  lowArc.terrain.cells[Math.floor(y/2)*480+Math.floor(x/2)]=1;
 storage.set('burrow-brigade-v1',lowArc.save());$('load').click();
 frame(now+=1);
 assert.match($('turn').html,/Wind → 10/);
});
