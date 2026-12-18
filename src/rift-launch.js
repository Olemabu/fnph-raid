/* The Rift Road: one continuous 3D journey through every MCQ. Its bundle (three.js and the 20 worlds) ships inside
   this file as a compressed payload and is only unpacked when you open it from the home screen. */
(function(){
'use strict';
const R=$.raid,Q=s=>document.querySelector(s);
let loading=null;
async function bundle(){
 if(window.FNPHRift)return window.FNPHRift;
 if(!loading)loading=(async()=>{
  const el=document.getElementById('fnphRiftPayload');if(!el)throw Error('The Rift Road is not included in this build.');
  if(typeof DecompressionStream!=='function')throw Error('This browser cannot unpack the Rift Road. Open it in a current Chrome, Edge, Firefox or Safari.');
  const bin=atob(el.textContent.trim()),bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
  const src=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const s=document.createElement('script');s.textContent=src;document.body.appendChild(s);
  if(!window.FNPHRift)throw Error('The Rift Road could not start.');
  return window.FNPHRift;
 })();
 try{return await loading;}catch(e){loading=null;throw e;}
}
let open=false;
async function openRift(){
 if(open)return;open=true;
 R.homeMenu?.close();
 const home=Q('#home'),wasShown=!!home&&!home.hidden;
 try{
  const F=await bundle();
  if(home)home.hidden=true;
  window.FNPHRiftSession=F.open({rooms:R.deckRooms(),grade:R.gradeItem,mastered:R.isMastered,seen:it=>!!(R.itemStats()[it.id]?.seen),
   onExit:()=>{open=false;if(home&&wasShown)home.hidden=false;try{R.campaign?.render();}catch(e){}}});
 }catch(e){open=false;if(home&&wasShown)home.hidden=false;if(R.toast)R.toast(e.message||String(e));else alert(e.message||e);}
}
R.openRift=openRift;
const dock=Q('#home .homeDock');
if(dock){const b=document.createElement('button');b.className='btn riftRoadBtn';b.textContent='Rift Road';b.title='One continuous journey through every MCQ, 20 worlds';b.onclick=openRift;dock.prepend(b);}
})();
