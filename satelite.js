/* SATÉLITE B06074 / V2
   Scroll narrativo, vídeo de entrada, montaje y navegación.
   JavaScript nativo, sin dependencias ni modificaciones del index de MK-NK. */
"use strict";
document.documentElement.classList.add("js");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (n,min=0,max=1) => Math.min(max,Math.max(min,n));
const range = (n,a,b) => clamp((n-a)/(b-a));
const smooth = n => n*n*(3-2*n);
const hero = document.querySelector(".hero");
const archive = document.querySelector("#archive-sequence");
const data = document.querySelector(".data-chapter");
const machine = document.querySelector(".machine");
const chapters = [...document.querySelectorAll(".chapter")];
const films = [...document.querySelectorAll(".ambient-video")];
const frames = [...document.querySelectorAll(".archive-frame")];
const thumbs = [...document.querySelectorAll("[data-archive]")];
const archiveCaption = document.querySelector("#archive-caption");
const archiveNumber = document.querySelector("#archive-number");
const indexPanel = document.querySelector("#index-panel");
const indexLinks = [...indexPanel.querySelectorAll("a")];
const lightbox = document.querySelector("#lightbox");
const sound = document.querySelector("#sound");
let activeFrame = 0;
let activeChapter = -1;
let activeFilm = null;
let soundOn = false;
let ticking = false;
const userPaused = new WeakSet();

function progressOf(section) {
  const pinned = section.querySelector(".hero-pin,.archive-pin,.data-pin,.machine-pin");
  const distance = Math.max(1,section.offsetHeight - (pinned?.offsetHeight || innerHeight));
  return clamp(-section.getBoundingClientRect().top / distance);
}
function setVars(element, values) {
  Object.entries(values).forEach(([key,value])=>element.style.setProperty(key,value));
}

/* Cada parámetro se deriva de la posición del scroll:
   se puede avanzar, retroceder o saltar a cualquier capítulo. */
function updateHero() {
  const p = reduce.matches ? 0 : progressOf(hero);
  const disappear = smooth(range(p,.05,.64));
  setVars(hero,{
    "--hero-title":1-disappear,
    "--hero-shift":(-76*disappear)+"px",
    "--hero-scale":1+.09*smooth(p),
    "--hero-inset":3.3*smooth(range(p,.46,1)),
    "--exit-opacity":smooth(range(p,.47,.93))
  });
}
function updateArchive() {
  if (reduce.matches) {
    frames.forEach(frame=>{frame.style.clipPath="none";frame.querySelector("img").style.transform="none";});
    return;
  }
  const p = progressOf(archive);
  // Pausas visuales entre cada transición: primero 1935, luego Chapinero, Teusaquillo.
  const wipes = [1,smooth(range(p,.22,.47)),smooth(range(p,.61,.87))];
  frames.forEach((frame,i)=>{
    const wipe=wipes[i];
    frame.style.clipPath="inset(0 "+((1-wipe)*100).toFixed(3)+"% 0 0)";
    frame.querySelector("img").style.transform="scale("+(1.06-.06*wipe).toFixed(3)+")";
    frame.setAttribute("aria-hidden",String(i>0&&wipe===0));
  });
  const index = wipes[2]>=.5 ? 2 : wipes[1]>=.5 ? 1 : 0;
  if(index!==activeFrame){
    activeFrame=index;
    archiveCaption.textContent=frames[index].dataset.caption;
    archiveNumber.textContent=String(index+1).padStart(2,"0")+" / 03";
    thumbs.forEach((button,i)=>button.setAttribute("aria-current",String(i===index)));
  }
}
function updateMosaic(){
  const p=reduce.matches?0:progressOf(data);
  const reveal=smooth(range(p,.1,.9));
  setVars(data,{
    "--data-clip":3*(1-reveal),
    "--data-scale":1.14-.14*reveal,
    "--data-opacity":1-smooth(range(p,.30,.78)),
    "--data-shade":.92-.82*smooth(range(p,.32,.86))
  });
}
function updateMachine(){
  const p=reduce.matches?0:progressOf(machine);
  const reveal=smooth(range(p,.3,.9));
  setVars(machine,{
    "--machine-opacity":1-reveal,
    "--machine-scale":1+.06*reveal,
    "--machine-inset":2*reveal,
    "--machine-shade":.94-.52*reveal
  });
}
function updateChapter(){
  // Selecciona según el centro de la ventana, también durante el desplazamiento inverso.
  let index=0;
  chapters.forEach((chapter,i)=>{if(chapter.getBoundingClientRect().top<=innerHeight*.48)index=i});
  if(index!==activeChapter){
    activeChapter=index;
    document.querySelector("#current-number").textContent=String(index+1).padStart(2,"0");
    document.querySelector("#current-name").textContent=chapters[index].dataset.chapter;
    indexLinks.forEach(a=>a.setAttribute("aria-current",String(a.getAttribute("href")==="#"+chapters[index].id)));
  }
  const total=Math.max(1,document.documentElement.scrollHeight-innerHeight);
  document.querySelector(".page-progress i").style.transform="scaleX("+clamp(scrollY/total)+")";
}
function playFilm(video) {
  if(!video||reduce.matches||document.hidden||userPaused.has(video))return;
  video.muted=!soundOn;
  const promise=video.play();
  if(promise)promise.catch(()=>{if(video!==activeFilm||userPaused.has(video)||document.hidden||reduce.matches)return;video.muted=true;video.play().catch(()=>{});});
}
function updateFilms(){
  // Solo reproduce la película visible, para evitar dos audios o decodificaciones simultáneas.
  let best=null,area=0;
  films.forEach(video=>{
    const rect=video.closest(".hero-pin,.machine-pin").getBoundingClientRect();
    const visible=Math.max(0,Math.min(rect.bottom,innerHeight)-Math.max(rect.top,0));
    if(visible>area&&visible>innerHeight*.22){best=video;area=visible;}
  });
  if(best!==activeFilm){
    activeFilm=best;
    films.forEach(video=>{if(video!==best){video.pause();video.muted=true}});
    playFilm(best);
  }
  if(reduce.matches)films.forEach(video=>video.pause());
}
function draw(){
  ticking=false;
  updateHero();updateArchive();updateMosaic();updateMachine();updateChapter();updateFilms();
}
function schedule(){
  if(ticking)return;
  ticking=true;
  requestAnimationFrame(draw);
}
window.addEventListener("scroll",schedule,{passive:true});
window.addEventListener("resize",schedule,{passive:true});
window.addEventListener("load",schedule);
reduce.addEventListener?.("change",()=>{activeFilm=null;schedule()});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)films.forEach(video=>video.pause());
  else {activeFilm=null;schedule();}
});

/* Sonido global. Los navegadores permiten autoplay solo con mute inicial. */
function syncSound(){
  sound.setAttribute("aria-pressed",String(soundOn));
  sound.setAttribute("aria-label",soundOn?"Silenciar videos":"Activar sonido");
  document.querySelector("#sound-label").textContent=soundOn?"Sonido on":"Sonido off";
}
sound.addEventListener("click",()=>{
  soundOn=!soundOn;
  films.forEach(video=>video.muted=!(soundOn&&video===activeFilm));
  if(activeFilm&&!userPaused.has(activeFilm)&&!reduce.matches)playFilm(activeFilm);
  syncSound();
});
document.querySelectorAll("[data-film-toggle]").forEach(button=>{
  const video=button.closest(".machine-pin,.hero-pin").querySelector("video");
  const label=()=>{button.innerHTML=video.paused?"Reproducir <span>▷</span>":"Pausa <span>Ⅱ</span>";button.setAttribute("aria-label",video.paused?"Reproducir video":"Pausar video")};
  video.addEventListener("play",label);video.addEventListener("pause",label);
  button.addEventListener("click",()=>{
    if(video.paused){userPaused.delete(video);video.muted=!soundOn;video.play().catch(()=>{});}
    else{userPaused.add(video);video.pause()}
    label();
  });
  label();
});

/* Aparición al entrar en el campo visible. Si no hay IntersectionObserver,
   se muestra todo el contenido sin ocultarlo. */
const reveals=[...document.querySelectorAll(".reveal,.image-reveal")];
if("IntersectionObserver" in window&&!reduce.matches){
  const observer=new IntersectionObserver(items=>{
    items.forEach(item=>{
      if(item.isIntersecting){item.target.classList.add("is-visible");observer.unobserve(item.target);}
    });
  },{rootMargin:"0px 0px -5% 0px",threshold:.08});
  reveals.forEach(el=>observer.observe(el));
}else reveals.forEach(el=>el.classList.add("is-visible"));

/* Selección manual del fotograma: desplaza a la posición real de esa imagen
   en el montaje, en vez de desincronizar la imagen del scroll. */
thumbs.forEach((button,i)=>button.addEventListener("click",()=>{
  if(reduce.matches){frames[i].scrollIntoView({behavior:"auto"});return;}
  const start=archive.getBoundingClientRect().top+scrollY;
  const distance=Math.max(1,archive.offsetHeight-archive.querySelector(".archive-pin").offsetHeight);
  const positions=[.08,.52,.94];
  window.scrollTo({top:start+distance*positions[i],behavior:"smooth"});
}));
function openImage(src,caption,alt){
  document.querySelector("#zoom-caption").textContent=caption;
  const img=document.querySelector("#zoom-image");img.src=src;img.alt=alt;
  lightbox.showModal();
}
document.querySelector("#archive-expand").addEventListener("click",()=>{
  const img=frames[activeFrame].querySelector("img");
  openImage(img.src,frames[activeFrame].dataset.caption,img.alt);
});
document.querySelectorAll("[data-zoom]").forEach(button=>button.addEventListener("click",()=>{
  openImage(button.dataset.zoom,button.dataset.zoomCaption,button.dataset.zoomCaption);
}));
document.querySelector("#close-lightbox").addEventListener("click",()=>lightbox.close());

/* Diagrama interactivo. */
const devices={
  "satélites":"Satélites — observan extensiones del territorio desde órbitas y perspectivas que exceden la escala del cuerpo.",
  "radares":"Radares — registran información del entorno a partir de señales y sus retornos.",
  "gps":"GPS — vincula las huellas del movimiento con posiciones espaciales.",
  "estaciones":"Estaciones — reciben y procesan señales y registros del entorno.",
  "archivos":"Archivos — conservan y reorganizan registros para construir relaciones entre distintos tiempos.",
  "cámaras":"Cámaras — seleccionan un campo de visión; cada captura deja también algo fuera de él."
};
const nodes=[...document.querySelectorAll(".network-node")];
nodes.forEach(node=>node.addEventListener("click",()=>{
  nodes.forEach(button=>button.setAttribute("aria-pressed",String(button===node)));
  document.querySelector("#network-description").textContent=devices[node.dataset.device];
}));

/* Índice: enlaces reales para que los capítulos tengan sus propias URL. */
const openIndex=document.querySelector("#open-index");
openIndex.addEventListener("click",()=>{indexPanel.showModal();openIndex.setAttribute("aria-expanded","true")});
document.querySelector("#close-index").addEventListener("click",()=>indexPanel.close());
indexPanel.addEventListener("close",()=>openIndex.setAttribute("aria-expanded","false"));
indexLinks.forEach(link=>link.addEventListener("click",()=>indexPanel.close()));
[indexPanel,lightbox].forEach(dialog=>dialog.addEventListener("click",event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
}));
if(reduce.matches)films.forEach(video=>{video.autoplay=false;video.pause()});
draw();
