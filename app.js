const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
// Sun follows a mouse only; static on touch and reduced motion.
if(!calm&&matchMedia('(pointer:fine)').matches)addEventListener('pointermove',e=>{const r=$('#sun').getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
 $('#orbit').style.transform=`rotate(${Math.atan2(x,-y)}rad)`;const d=Math.hypot(x,y)||1;$('#g').setAttribute('cx',.5+x/d*.22);$('#g').setAttribute('cy',.5+y/d*.22)});
// Granule parts
const ring=(id,n,rad,size)=>{for(let i=0;i<n;i++){const a=i/n*Math.PI*2,c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',Math.cos(a)*rad);c.setAttribute('cy',Math.sin(a)*rad);c.setAttribute('r',size);$(id).append(c)}};
ring('#p0',56,140,7);ring('#p2',14,82,6);ring('#p3',26,112,4);
const S=[["The granule","One dry product, meant to feed the leaf right away and keep making nitrate in daylight.",1,0,0,null],
["Coating: titanium dioxide","Designed to stay on the leaf and turn nitrogen oxides in air into nitrate.",2.6,0,140,'p0'],
["Dispersant layer","Meant to help the granule break apart and stay suspended in the tank.",2.3,0,112,'p3'],
["Mn, Mo and Zn","Micronutrients. Molybdenum is needed by the enzyme plants use to process nitrate.",2.5,0,82,'p2'],
["Core: ammonium sulfate","Spray-grade nitrogen and sulfur that dissolves and can enter the leaf.",2.8,0,0,'p1']];
let cur=-1;function zoom(){const s=$('#inside'),p=Math.max(0,Math.min(.999,-s.getBoundingClientRect().top/(s.offsetHeight-innerHeight))),i=p*S.length|0;if(i===cur)return;cur=i;const[t,d,k,x,y,f]=S[i];
 $('#step').textContent=`${i+1} of ${S.length}`;$('#ct').textContent=t;$('#cp').textContent=d;$('#cam').style.transform=calm?'none':`scale(${k}) translate(${-x}px,${y}px)`;
 ['p0','p1','p2','p3'].forEach(id=>$('#'+id).style.opacity=!f||f===id?1:.2)}
addEventListener('scroll',zoom,{passive:true});addEventListener('resize',zoom);zoom();
// Scale selector
const pick=(list,b)=>list.forEach(x=>x.setAttribute('aria-pressed',x===b));
$$('[data-ha]').forEach(b=>b.onclick=()=>{pick($$('[data-ha]'),b);const h=+b.dataset.ha,f=v=>v.toLocaleString('en-US');
 $('#n').textContent=h===1?'40 kg':f(h*.04)+' t';$('#d').textContent=h===1e6?'$67M':'$'+f(h*67);$('#c').textContent=f(h*.4)+' t'});
$('[data-ha]').click();
// Team story and photos. Anything left empty in config.js stays off the page.
if(STORY){$('#story').textContent=STORY;$('#story').hidden=false}
MEDIA.filter(m=>m.src).forEach(m=>{const f=document.createElement('figure'),i=new Image();f.style.aspectRatio=m.ratio;i.alt=m.alt;i.loading='lazy';i.onerror=()=>f.remove();i.src=m.src;f.append(i);$('#media').append(f)});
// Inquiry tabs
const H={contact:"Questions about the team or idea.",specs:"Request technical specs or our deck.",pilot:"Tell us your crop, area and location. The product is not yet for sale."};let tab='contact';
const NOEMAIL='Our inquiry email is not set up yet, so this form cannot send. Please check back soon.';
function show(t){tab=t;pick($$('[data-t]'),$(`[data-t=${t}]`));$('#hint').textContent=H[t];$('#status').textContent=CONTACT_EMAIL?'':NOEMAIL}
$$('[data-t]').forEach(b=>b.onclick=()=>show(b.dataset.t));$$('[data-tab]').forEach(a=>a.onclick=()=>show(a.dataset.tab));show(tab);
$('#f').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);if(!CONTACT_EMAIL){$('#status').textContent=NOEMAIL;return}
 $('#status').textContent='Your email app should open with a draft. Press send there to finish.';
 location.href=`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Leaf Nitrogen: '+tab)}&body=${encodeURIComponent(d.get('msg')+'\n\n'+d.get('name')+', '+d.get('email'))}`};
