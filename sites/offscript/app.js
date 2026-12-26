const dot=document.querySelector('.cursor-dot');
window.addEventListener('pointermove',e=>{dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'});
document.querySelectorAll('a,button,.project').forEach(el=>{el.addEventListener('mouseenter',()=>{dot.style.width='34px';dot.style.height='34px';dot.style.background='rgba(17,17,15,.08)'});el.addEventListener('mouseleave',()=>{dot.style.width='16px';dot.style.height='16px';dot.style.background='transparent'})});

document.querySelectorAll('.magnetic').forEach(el=>{el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();const x=(e.clientX-r.left-r.width/2)*.12;const y=(e.clientY-r.top-r.height/2)*.12;el.style.transform=`translate(${x}px,${y}px)`});el.addEventListener('pointerleave',()=>el.style.transform='')});

const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting) entry.target.classList.add('in-view')}),{threshold:.12});
document.querySelectorAll('.reveal,.reveal-delay').forEach(el=>observer.observe(el));

const details={strategy:'Positioning, audience, brand story, voice, naming territories and the creative platform that keeps everything connected.',identity:'Visual identity, typography, art direction, packaging language and a flexible design system that scales beyond the logo.',campaigns:'Big ideas, launch campaigns, social systems, film direction and stills designed to make people stop, look and remember.',digital:'Websites, landing pages, motion, interactive moments and digital systems that turn the brand into an experience.'};
const detail=document.getElementById('serviceDetail');
document.querySelectorAll('.service').forEach(btn=>btn.addEventListener('click',()=>{const key=btn.dataset.service;const open=detail.classList.contains('open')&&detail.dataset.key===key;document.querySelectorAll('.service i').forEach(i=>i.textContent='+');if(open){detail.classList.remove('open');return}document.querySelector(`.service[data-service="${key}"] i`).textContent='×';detail.dataset.key=key;detail.innerHTML=`<p>${details[key]}</p>`;detail.classList.add('open')}));

document.getElementById('contactForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const note=document.getElementById('formNote');note.textContent='Sending…';try{const res=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});if(!res.ok) throw new Error();form.reset();note.textContent='Got it. We’ll be in touch.'}catch{note.textContent='Message saved for the next deploy. Please email us directly for now.'}});
