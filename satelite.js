/* SATÉLITE B06074 — navegación y operaciones interactivas.
   No depende del script.js de MK-NK ni de bibliotecas externas. */
"use strict";

const scenes = [...document.querySelectorAll(".scene")];
const stage = document.querySelector("#stage");
const strip = document.querySelector("#filmstrip");
const sceneIndex = document.querySelector("#scene-index");
const indexList = document.querySelector("#index-list");
const lightbox = document.querySelector("#lightbox");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const counter = document.querySelector("#scene-count");
const currentTitle = document.querySelector("#current-title");
const progress = document.querySelector("#progress");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const indexToggle = document.querySelector("#index-toggle");
const fullscreen = document.querySelector("#fullscreen");
const IMG = "satelite/img/";
let active = -1;
let lastNavigate = -Infinity;
let wheelSum = 0;
let wheelTimer = 0;
let wheelLockedUntil = 0;
let touchStart = null;
let lightboxTrigger = null;
let indexTrigger = null;
const pad = number => String(number).padStart(2, "0");

/* Generar el índice y la línea de fotogramas a partir del HTML. */
scenes.forEach((scene, i) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "frame-button";
  button.dataset.go = i;
  button.title = scene.dataset.title;
  button.setAttribute("aria-label", pad(i + 1) + ": " + scene.dataset.title);
  const preview = scene.dataset.preview;
  if (preview.endsWith(".webp")) {
    const img = document.createElement("img");
    img.src = IMG + preview;
    img.alt = "";
    button.append(img);
  } else {
    button.classList.add("graphic-" + preview);
  }
  const number = document.createElement("span");
  number.textContent = pad(i + 1);
  button.append(number);
  strip.append(button);

  const link = document.createElement("button");
  link.type = "button";
  link.className = "index-link";
  link.dataset.go = i;
  const n = document.createElement("span");
  n.textContent = pad(i + 1);
  const title = document.createElement("span");
  title.textContent = scene.dataset.title;
  const arrow = document.createElement("span");
  arrow.textContent = "↗";
  link.append(n, title, arrow);
  indexList.append(link);
});

/* Los vídeos sólo se reproducen en su escena. Silencio inicial por diseño. */
function updateSound(video) {
  const button = video.closest("figure").querySelector(".sound-toggle");
  button.setAttribute("aria-pressed", String(!video.muted));
  button.innerHTML = video.muted ? "Activar sonido <span>↗</span>" : "Silenciar <span>×</span>";
}
function stopMedia(scene) {
  scene?.querySelectorAll("video").forEach(video => {
    video.pause();
    video.muted = true;
    updateSound(video);
  });
}
function startMedia(scene) {
  if (document.hidden || reduceMotion.matches) return;
  scene.querySelectorAll("video").forEach(video => {
    video.muted = true;
    updateSound(video);
    video.play().catch(() => {}); // Los controles nativos permiten iniciar manualmente.
  });
}
function syncNav() {
  const current = scenes[active];
  counter.textContent = pad(active + 1) + " / " + pad(scenes.length);
  currentTitle.textContent = current.dataset.title;
  progress.style.width = ((active + 1) / scenes.length * 100) + "%";
  previous.disabled = active === 0;
  next.disabled = active === scenes.length - 1;

  [...strip.children, ...indexList.children].forEach(b => {
    if (Number(b.dataset.go) === active) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  const frame = strip.children[active];
  const frameLeft = frame.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
  strip.scrollTo({
    left: Math.max(0, frameLeft - (strip.clientWidth - frame.clientWidth) / 2),
    behavior: reduceMotion.matches ? "auto" : "smooth"
  });
}
function goTo(index, {updateHash = true, focusHeading = false} = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length || index === active) return;
  const old = scenes[active];
  const current = scenes[index];

  // Sacar el foco de una escena antes de volverla inerte.
  if (old?.contains(document.activeElement)) document.activeElement.blur();
  stopMedia(old);
  scenes.forEach(scene => {
    scene.classList.remove("is-leaving");
    scene.classList.remove("is-active");
    scene.inert = true;
    scene.setAttribute("aria-hidden", "true");
  });
  if (old) old.classList.add("is-leaving");
  current.inert = false;
  current.removeAttribute("aria-hidden");
  current.classList.add("is-active");
  current.scrollTop = 0;
  active = index;
  lastNavigate = performance.now();
  syncNav();
  if (updateHash) {
    try { history.replaceState(null, "", "#" + current.id); }
    catch { /* Algunos navegadores limitan history en file://. */ }
  }
  if (focusHeading) {
    const heading = current.querySelector("h1,h2");
    heading.setAttribute("tabindex", "-1");
    heading.focus({preventScroll:true});
  }
  startMedia(current);
  if (old) {
    setTimeout(() => {
      if (old !== scenes[active]) old.classList.remove("is-leaving");
    }, reduceMotion.matches ? 0 : 800);
  }
}
function indexFromHash() {
  return Math.max(0, scenes.findIndex(scene => "#" + scene.id === location.hash));
}
goTo(indexFromHash(), {updateHash:false});
window.addEventListener("hashchange", () => goTo(indexFromHash(), {updateHash:false}));

/* Botones, índice, teclado. */
document.addEventListener("click", event => {
  const button = event.target.closest("[data-go]");
  if (!button) return;
  const fromIndex = sceneIndex.contains(button);
  if (sceneIndex.open) sceneIndex.close();
  goTo(Number(button.dataset.go), {focusHeading:fromIndex});
});
previous.addEventListener("click", () => goTo(active - 1));
next.addEventListener("click", () => goTo(active + 1));

function isControl(element) {
  return Boolean(element?.closest("video,input,textarea,select,[contenteditable='true']"));
}
function dialogOpen() {return sceneIndex.open || lightbox.open;}
window.addEventListener("keydown", event => {
  if (dialogOpen() || isControl(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
  let target;
  switch(event.key) {
    case "ArrowRight": case "PageDown": target = active + 1; break;
    case "ArrowLeft": case "PageUp": target = active - 1; break;
    case "ArrowDown": case "ArrowUp":
      // En pantallas pequeñas el texto de una escena puede necesitar scroll.
      if (canScroll(scenes[active], event.key === "ArrowDown" ? 1 : -1)) return;
      target = active + (event.key === "ArrowDown" ? 1 : -1); break;
    case "Home": target = 0; break;
    case "End": target = scenes.length - 1; break;
    case " ":
      if (event.target.closest("button,a")) return;
      target = active + (event.shiftKey ? -1 : 1); break;
    default: return;
  }
  event.preventDefault();
  goTo(target, {focusHeading:true});
});

/* Rueda: un gesto corresponde a una escena.
   Se permite scroll de contenido si no cabe en el alto de pantalla. */
function canScroll(scene, dy) {
  if (!scene || scene.scrollHeight <= scene.clientHeight + 2) return false;
  if (dy > 0) return scene.scrollTop < scene.scrollHeight - scene.clientHeight - 2;
  if (dy < 0) return scene.scrollTop > 2;
  return false;
}
stage.addEventListener("wheel", event => {
  if (event.ctrlKey || dialogOpen() || isControl(event.target)) return;
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
  let delta = horizontal ? event.deltaX : event.deltaY;
  if (event.deltaMode === 1) delta *= 16;
  if (event.deltaMode === 2) delta *= stage.clientHeight;
  if (!horizontal && canScroll(scenes[active], delta)) return;
  event.preventDefault();
  const now = performance.now();
  if (now < wheelLockedUntil || now - lastNavigate < 650) {
    wheelSum = 0;
    wheelLockedUntil = Math.max(wheelLockedUntil, now + 160);
    return;
  }
  clearTimeout(wheelTimer);
  wheelSum += delta;
  if (Math.abs(wheelSum) >= 44) {
    goTo(active + Math.sign(wheelSum));
    wheelSum = 0;
    wheelLockedUntil = now + 650;
  } else wheelTimer = setTimeout(() => {wheelSum = 0;}, 180);
}, {passive:false});

/* En celular: deslizar horizontalmente, o verticalmente si no hay scroll interno. */
stage.addEventListener("touchstart", event => {
  if (event.touches.length !== 1 || event.target.closest("button,video,a")) {
    touchStart = null;
    return;
  }
  const touch = event.touches[0];
  touchStart = {
    x:touch.clientX, y:touch.clientY,
    scrollTop:scenes[active].scrollTop,
    scrollable:scenes[active].scrollHeight > scenes[active].clientHeight + 2
  };
}, {passive:true});
stage.addEventListener("touchend", event => {
  if (!touchStart || dialogOpen()) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) goTo(active + (dx < 0 ? 1 : -1));
  else if (!touchStart.scrollable && Math.abs(dy) > 65 && Math.abs(dy) > Math.abs(dx)) goTo(active + (dy < 0 ? 1 : -1));
  touchStart = null;
}, {passive:true});
stage.addEventListener("touchcancel", () => {touchStart = null;});

/* Diagrama de la cámara distribuida. */
const devices = {
  "satélites":"Satélites — observan extensiones del territorio desde órbitas y perspectivas que exceden la escala del cuerpo.",
  "radares":"Radares — registran información del entorno a partir de señales y sus retornos.",
  "gps":"GPS — vincula las huellas del movimiento con posiciones espaciales.",
  "estaciones":"Estaciones — reciben y procesan señales y registros del entorno.",
  "archivos":"Archivos — conservan y reorganizan registros para construir relaciones entre distintos tiempos.",
  "cámaras":"Cámaras — seleccionan un campo de visión; cada captura deja también algo fuera de él."
};
const networkNodes = [...document.querySelectorAll(".network-node")];
networkNodes.forEach(node => node.addEventListener("click", () => {
  networkNodes.forEach(button => button.setAttribute("aria-pressed", String(button === node)));
  document.querySelector("#network-description").textContent = devices[node.dataset.device];
}));

/* Archivo territorial: cambiar fotografía y ampliar sin abandonar la presentación. */
const photo = document.querySelector("#archive-photo");
const caption = document.querySelector("#archive-caption");
const photoButtons = [...document.querySelectorAll(".archive-thumbs button")];
photoButtons.forEach(button => button.addEventListener("click", () => {
  photo.src = IMG + button.dataset.photo;
  photo.alt = button.querySelector("img").alt;
  caption.textContent = button.dataset.caption;
  photoButtons.forEach(item => {
    item.classList.toggle("is-selected", item === button);
    item.setAttribute("aria-pressed", String(item === button));
  });
}));
function openImage(src, title, alt, trigger) {
  const img = document.querySelector("#lightbox-image");
  img.src = src;
  img.alt = alt;
  document.querySelector("#lightbox-title").textContent = title;
  lightboxTrigger = trigger;
  lightbox.showModal();
}
document.querySelector("#archive-zoom").addEventListener("click", event => {
  openImage(photo.src, caption.textContent, photo.alt, event.currentTarget);
});
document.querySelectorAll("[data-zoom]").forEach(button => button.addEventListener("click", () => {
  openImage(IMG + button.dataset.zoom, button.dataset.zoomTitle, button.querySelector("img").alt, button);
}));
document.querySelector("#lightbox-close").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("close", () => lightboxTrigger?.focus());

/* Índice modal y pantalla completa. */
indexToggle.addEventListener("click", () => {
  indexTrigger = document.activeElement;
  sceneIndex.showModal();
  indexToggle.setAttribute("aria-expanded","true");
  indexList.children[active].focus();
});
document.querySelector("#index-close").addEventListener("click", () => sceneIndex.close());
sceneIndex.addEventListener("close", () => {
  indexToggle.setAttribute("aria-expanded","false");
  if (!scenes[active].contains(document.activeElement)) indexTrigger?.focus();
});
[sceneIndex, lightbox].forEach(dialog => dialog.addEventListener("click", event => {
  // Seleccionar fuera del rectángulo del modal lo cierra.
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
}));
if (!document.fullscreenEnabled) fullscreen.hidden = true;
fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { fullscreen.title = "El navegador no permite pantalla completa"; }
});
document.addEventListener("fullscreenchange", () => {
  fullscreen.setAttribute("aria-label", document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa");
});

/* Controles de sonido y pausa automática si se abandona la pestaña. */
let resumeVideo = null;
document.querySelectorAll(".sound-toggle").forEach(button => {
  const video = button.closest("figure").querySelector("video");
  button.addEventListener("click", () => {
    video.muted = !video.muted;
    if (!video.muted) video.play().catch(() => {});
    updateSound(video);
  });
  video.addEventListener("volumechange", () => updateSound(video));
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resumeVideo = scenes[active].querySelector("video");
    if (resumeVideo?.paused) resumeVideo = null;
    stopMedia(scenes[active]);
  } else if (resumeVideo && scenes[active].contains(resumeVideo) && !reduceMotion.matches) {
    resumeVideo.play().catch(() => {});
    resumeVideo = null;
  }
});
