"use strict";

const ui = Object.fromEntries([
  "arena", "track", "intro", "best", "score", "combo", "speed", "sound", "help",
  "start", "pause", "fullscreen", "paused", "resume", "pause-restart", "result",
  "how", "guide", "result-reason", "result-score", "result-combo", "new-record", "retry",
  "cue", "cue-text", "presses", "stage", "stage-title", "stage-text", "stage-go", "lives", "instructions", "announcement"
].map((id) => [id, document.getElementById(id)]));

const shapes = {
  jump: { name: "Geniş boşluk", past: "geniş bir boşluktu", move: "zıplamaktı", color: "#70e6eb", dark: "#193644", width: 94 },
  slide: { name: "Sarkan engel", past: "sarkan bir bloktu", move: "kaymaktı", color: "#ff83cd", dark: "#421a37", width: 55 },
  dash: { name: "Çatlak duvar", past: "çatlak bir duvardı", move: "kırıp geçmekti", color: "#bf8bff", dark: "#2f1748", width: 40 },
  back: { name: "Sallanan gülle", past: "sallanan bir gülleydi", move: "geri sıçramaktı", color: "#ffb35c", dark: "#46290f", width: 60 }
};
/* Yukarı üstünden, aşağı altından, sağ içinden geçer; sol geri çekilir. */
const gapType = "jump";      // zemindeki boşluk
const wallType = "dash";     // kırılıp geçilen duvar
const wallHeight = 150;      // zıplanamayacak kadar yüksek
const wallContact = 52;      // robotun omzu duvara bu uzaklıkta değer
const commands = {
  Space: "jump", ArrowUp: "jump", KeyW: "jump",
  ArrowDown: "slide", KeyS: "slide",
  ArrowRight: "dash", KeyD: "dash",
  ArrowLeft: "back", KeyA: "back"
};
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const standalone = navigator.standalone === true ||
  matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
const ctx = ui.track.getContext("2d");
// Ana görünüm donan bilgisayar; ?tema=sehir neon şehri açar.
const theme = document.documentElement.classList.contains("theme-desktop") ? createDesktopTheme(ctx, motionPreference) : null;
const scene = theme ?? createScene(ctx, motionPreference);
if (theme) {
  for (const [type, look] of Object.entries(desktopShapes)) {
    Object.assign(shapes[type], look);
  }
  ui.result.querySelector("h2").textContent = "SİSTEM DURDU";
  ui.intro.querySelector("p").innerHTML = "Bu bilgisayar bir engel geriden geliyor. <strong>Önceki engelin hamlesini yap.</strong>";
  // Oyun verisi monitörde görünen ekranın parçasıdır: sağ üstte durur, ekranla birlikte kapanır.
  ui.lives.before(document.querySelector(".stats"));
  ui.instructions.querySelector(".dialog-example").innerHTML =
    "Bu bilgisayar bir engel geriden geliyor, o yüzden önceki engelin hamlesini ister. Örneğin ilk engel eksik çubuk, ikinci engel sarkan menüyse ikinci engelde <strong>zıpla</strong>. Üçüncü engelde <strong>kay</strong>.";
}
// Hangi engelin hangi yön olduğu ana ekranda ve yardımda yazar.
for (const item of document.querySelectorAll("[data-obstacle]")) item.textContent = shapes[item.dataset.obstacle].name;
const accent = theme ? "#ffffff" : "#dbff55";
const baseSpeed = 328;
/*
  Aşamalar puana bağlıdır: 100 puana kadar tekli, 300 puana kadar ikili, sonrası üçlüdür.
  Her aşama başlangıç hızıyla açılır ve geçilen her hedefle biraz hızlanır.
  Çoklu engelin parçaları arka arkaya gelir; sıradaki engelde hamleler aynı sırayla istenir.
  Deneme için ?asama=2 ikiliden, ?asama=3 üçlüden başlatır.
*/
const stagePoints = [0, 100, 300];
const maxStage = stagePoints.length;
const paceStep = .03;
const paceRise = 1.45;
const stageParam = new URLSearchParams(location.search).get("asama");
const firstStage = /^[123]$/.test(stageParam ?? "") ? Number(stageParam) : 1;
const groupNames = [null, "engel", "ikili", "üçlü"];
const comboGap = 210;
const firstHint = firstStage === 1
  ? "İlk engel otomatik geçilir. Hamlesini hatırla."
  : "İlk " + groupNames[firstStage] + " otomatik geçilir. Hamleleri sırasıyla hatırla.";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value) => String(value).padStart(4, "0");
const bestKey = "mindlag.best.v2"; // puan birimi değişti, eski rekorla kıyaslanmaz
const maxLives = 3;
const soundKey = "mindlag.sound";

function readSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storeSetting(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // The current session still works when storage is unavailable.
  }
}

const requestedRunner = new URLSearchParams(location.search).get("karakter");
if (requestedRunner in RUNNERS) storeSetting("mindlag.character", requestedRunner);
const savedRunner = requestedRunner in RUNNERS ? requestedRunner : readSetting("mindlag.character");
const runner = createRunner(ctx, motionPreference, savedRunner in RUNNERS ? savedRunner : "robot", theme ? desktopSkin : {});

const savedBest = Number(readSetting(bestKey));
let best = Number.isSafeInteger(savedBest) && savedBest > 0 ? savedBest : 0;
let sound = readSetting(soundKey) === "true";
let audio;
let state = "ready";
let run;
let lastFrame;
let idleTime = 0;
let width = 0;
let height = 0;
let scale = 1;
let floorY = 0;
let runnerX = 0;
let activeHint = "";
let swipe;
let viewportFullscreen = false;
let fullscreenPending = false;
let fullscreenTouch;

function soundEffect(effect) {
  if (!sound || !audio || audio.state !== "running") return;
  const notes = {
    jump: [[0, 260, 550, .14]],
    slide: [[0, 220, 105, .14]],
    dash: [[0, 370, 820, .12]],
    smash: [[0, 190, 55, .16], [.02, 420, 90, .1]],
    back: [[0, 520, 300, .1], [.09, 300, 560, .16]],
    seed: [[0, 320, 420, .09], [.075, 490, 535, .12]],
    correct: [[0, 505, 615, .09], [.065, 690, 760, .12]],
    fail: [[0, 170, 80, .25]],
    off: [[0, 900, 60, .4]],
    talk: [[0, 430, 470, .04]],
    start: [[0, 210, 340, .13], [.1, 345, 440, .14]]
  };
  for (const [delay, start, end, duration] of notes[effect]) {
    const at = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(.001, at);
    gain.gain.exponentialRampToValueAtTime(.085, at + .015);
    gain.gain.exponentialRampToValueAtTime(.001, at + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }
}

function unlockAudio() {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});
}

function updateSoundButton() {
  ui.sound.setAttribute("aria-pressed", String(sound));
  ui.sound.querySelector("use").setAttribute("href", sound ? "#i-sound" : "#i-mute");
}

function updateScore() {
  const multiplier = pace();
  ui.score.textContent = number(run.score);
  ui.combo.textContent = "×" + run.combo;
  ui.speed.textContent = multiplier.toFixed(1) + "×";
  ui.best.textContent = number(best);
}

function updateLives() {
  ui.lives.setAttribute("aria-label", run.lives + " hak kaldı");
  [...ui.lives.children].forEach((icon, index) => icon.classList.toggle("is-lost", index >= run.lives));
}

/* Tüplü ekranın açılma ("on"), kapanma ("off") ve mavi ekran ("blue") hareketi */
function screenEffect(name) {
  if (!theme) return;
  ui.arena.classList.remove("fx-on", "fx-off", "fx-blue");
  if (!name || motionPreference.matches) return;
  void ui.arena.offsetWidth; // aynı hareket art arda da baştan başlasın
  ui.arena.classList.add("fx-" + name);
}

function setState(next) {
  state = next;
  swipe = null;
  ui.arena.dataset.state = next;
  ui.intro.hidden = next !== "ready";
  ui.cue.hidden = next !== "running" || !activeHint;
  ui.lives.hidden = next === "ready" || next === "guide";
  ui.guide.hidden = next !== "guide";
  if (next === "ready") arrangeIntro();
  placeRunner();
  ui.paused.hidden = next !== "paused";
  ui.stage.hidden = next !== "stage";
  ui.result.hidden = next !== "ended";
  ui.pause.disabled = next !== "running" && next !== "paused";
  ui.pause.setAttribute("aria-label", next === "paused" ? "Devam et" : "Duraklat");
  ui.pause.title = next === "paused" ? "Devam et (Esc)" : "Duraklat (Esc)";
  ui.pause.querySelector("use").setAttribute("href", next === "paused" ? "#i-play" : "#i-pause");
}

function placeRunner() {
  runnerX = width * (state === "guide" ? guide.share() : width < 560 ? .21 : .185);
}

/* İlk kez gelene önce anlatım, oynayana önce koşu önerilir. */
function arrangeIntro() {
  const [first, second] = guide.seen() ? [ui.start, ui.how] : [ui.how, ui.start];
  first.className = "primary-button";
  second.className = "text-button";
  first.parentNode.prepend(first);
}

/* Anlatım yalnızca donan bilgisayar hikâyesine aittir; şehirde yazılı kurallar açılır. */
function showHow() {
  if (theme) guide.begin();
  else openInstructions();
}

function announce(message) {
  ui.announcement.textContent = message;
}

function pace() {
  return run.pace;
}

/* Hız yalnızca hamle aralarında değişir; hamle ortasında değişse robot engele denk gelmezdi. */
function stepPace(delta) {
  if (run.movement && run.time < run.movement.end) return;
  const target = 1 + Math.min(run.stageCleared * paceStep, paceRise);
  const before = run.pace.toFixed(1);
  run.pace = clamp(target, run.pace - delta * 1.6, run.pace + delta * .3);
  if (run.pace.toFixed(1) !== before) updateScore();
}

function worldSpeed() {
  return baseSpeed * pace();
}

function remaining(part) {
  return (part.distance - run.distance) / worldSpeed();
}

/*
  Dünya hep aynı hızda akar; hamle animasyonu hıza ayak uydurur.
  1 normal süre, .5 yarı süre demektir. Çoklu engelin hamleleri her hızda arka arkaya sığar.
*/
function moveTempo(type) {
  return Math.min(1, comboGap / worldSpeed() / (type === "back" ? .6 : .5));
}

function moveLead(type) {
  return { jump: .46, slide: .34, dash: .38, back: .42 }[type] * moveTempo(type);
}

function part(original, distance) {
  return { original, distance, number: run.generated, chosen: null, gone: false, transformAt: 0 };
}

let openingType = null; // son koşunun ilk engeli

function randomType(except) {
  const types = Object.keys(shapes).filter((type) => type !== except);
  return types[Math.floor(Math.random() * types.length)];
}

function stageNow() {
  return Math.max(firstStage, stagePoints.filter((points) => run.score >= points).length);
}

/* Ekranda olmayan engeller güncel aşamaya göre yeniden üretilir; görünenler olduğu gibi kalır. */
function renewAhead() {
  const visible = (width - runnerX) / scale + 120;
  while (run.obstacles.length - run.index > 1 && run.obstacles.at(-1).distance - run.distance > visible) {
    run.obstacles.pop();
    run.generated--;
  }
  run.tail = run.obstacles.at(-1).distance;
  while (run.obstacles.length - run.index < 4) addObstacle();
}

function addObstacle() {
  const number = run.generated++;
  // Koşu her seferinde başka engelle açılır; ilk soru da açılışın aynısı olmaz.
  const types = [randomType(number < 2 ? openingType : null)];
  if (number === 0) openingType = types[0];
  const size = stageNow();
  while (types.length < size) types.push(randomType(types.at(-1)));
  // Önceki engelin görünen veya istenen parçaları kadar yer açılır.
  const longest = Math.max(1, ...run.obstacles.slice(-2).map((obstacle) => obstacle.types.length));
  run.tail += number === 0 ? 1260 : 745 + Math.random() * 150 + (longest - 1) * comboGap;
  // Yeni aşamanın ilk engeli, koşunun başındaki gibi otomatik geçilir.
  const auto = number > 0 && size > (run.obstacles.at(-1)?.types.length ?? size);
  run.obstacles.push({
    number, types, distance: run.tail, auto,
    parts: types.map((type, index) => part(type, run.tail + index * comboGap)),
    commands: [], done: 0, seen: false
  });
}

function start() {
  unlockAudio();
  if (state === "guide") guide.markDone();
  run = {
    time: 0, distance: 0, tail: 0, generated: 0, obstacles: [], index: 0,
    memory: null, score: 0, combo: 0, cleared: 0, stageCleared: 0, pace: 1, initialBest: best,
    movement: null, flash: null, feedback: null, particles: [], fall: null, cheerAt: -9,
    bestCombo: 0, lives: maxLives, seedHint: firstHint, blinkUntil: -1
  };
  clearPresses();
  runner.reset();
  for (let count = 0; count < 4; count++) addObstacle();
  activeHint = "";
  lastFrame = undefined;
  updateScore();
  updateLives();
  setState("running");
  screenEffect("on");
  hint(firstHint);
  announce("Koşu başladı. " + firstHint);
  ui.arena.focus({ preventScroll: true });
  soundEffect("start");
}

function togglePause() {
  if (state === "running") {
    setState("paused");
    ui.resume.focus({ preventScroll: true });
  } else if (state === "paused") {
    lastFrame = undefined;
    setState("running");
    ui.arena.focus({ preventScroll: true });
  }
}

function updateFullscreen() {
  const active = viewportFullscreen || document.fullscreenElement === document.documentElement;
  document.documentElement.classList.toggle("immersive", active || standalone);
  ui.fullscreen.hidden = standalone;
  ui.fullscreen.setAttribute("aria-pressed", String(active));
  ui.fullscreen.title = active ? "Tam ekrandan çık" : "Tam ekran";
  ui.fullscreen.querySelector("use").setAttribute("href", active ? "#i-exit-fullscreen" : "#i-fullscreen");
}

async function toggleFullscreen() {
  if (fullscreenPending) return;
  if (viewportFullscreen) {
    viewportFullscreen = false;
    updateFullscreen();
    return;
  }
  fullscreenPending = true;
  try {
    if (document.fullscreenElement === document.documentElement) {
      await document.exitFullscreen();
    } else if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    } else {
      viewportFullscreen = true;
    }
  } catch {
    viewportFullscreen = !document.fullscreenElement;
  } finally {
    fullscreenPending = false;
    updateFullscreen();
  }
}

/* Önce düşüş oynar, sonuç ekranı ardından gelir. */
function beginFall(message) {
  const obstacle = run.obstacles[run.index];
  const target = obstacle.parts[obstacle.done];
  target.original ??= run.memory[obstacle.done];
  const type = target.original;
  const gap = target.distance - run.distance;
  run.movement = null;
  run.fall = {
    message, target, kind: type === gapType ? "drop" : "knock",
    hitAt: null, speed: Math.max(worldSpeed(), gap / .24),
    reach: { jump: -4, slide: 12, dash: 16, back: 26 }[type] + (type === gapType ? 0 : runner.nose)
  };
  setState("falling");
}

function stepFall(delta) {
  const fall = run.fall;
  run.time += delta;
  run.particles = run.particles.filter((particle) => run.time - particle.at < particle.duration);
  if (fall.hitAt === null) {
    run.distance += fall.speed * delta;
    if (fall.target.distance - run.distance > fall.reach) return;
    fall.hitAt = run.time;
    run.lives--;
    run.combo = 0;
    updateLives();
    updateScore();
    navigator.vibrate?.(70);
    soundEffect("fail");
    burst(runnerX / scale + 12, fall.kind === "drop" ? 4 : 44, shapes[fall.target.original].color, 20);
  } else if (run.time - fall.hitAt > .85) {
    if (run.lives > 0) respawn();
    else if (!theme || motionPreference.matches) finish(fall.message);
    else if (!fall.offAt) {
      fall.offAt = run.time;
      screenEffect("off");
      soundEffect("off");
    } else if (run.time - fall.offAt > .68) {
      finish(fall.message);
      screenEffect("blue");
    }
  }
}

/*
  Hak kaldıysa koşu sürer. Çarpılan engel dağılır, hafıza sıfırlanır ve
  sıradaki engel oyunun başındaki gibi otomatik geçilir.
*/
function respawn() {
  const failed = run.obstacles[run.index];
  for (const item of failed.parts.slice(failed.done)) {
    item.gone = true;
    item.transformAt = run.time;
    scatter(item);
  }
  clearPresses();
  run.fall = null;
  run.movement = null;
  run.memory = null;
  run.index++;

  renewAhead();

  // Sıradaki engel kendi parçalarıyla oynanır.
  const next = run.obstacles[run.index];
  next.parts = next.parts.filter((item) => item.original);
  next.commands = [];
  run.seedHint = run.lives + " hak kaldı. Sıradaki engel otomatik, hamlesini hatırla.";
  run.feedback = null;
  run.blinkUntil = run.time + 1.1;
  runner.reset();
  burst(runnerX / scale, 34, accent, 18);
  setState("running");
  hint(run.seedHint);
  announce(run.seedHint);
  soundEffect("start");
  ui.arena.focus({ preventScroll: true });
}

function finish(message) {
  ui["result-reason"].textContent = message;
  ui["result-score"].textContent = number(run.score);
  ui["result-combo"].textContent = "×" + run.bestCombo;
  ui["new-record"].hidden = run.score <= run.initialBest;
  setState("ended");
  announce("Koşu bitti. " + message);
  ui.retry.focus({ preventScroll: true });
}

function hint(message) {
  if (activeHint === message) return;
  activeHint = message;
  ui["cue-text"].textContent = message;
  ui.cue.hidden = !message;
}

/* Hamle, engele varış anına göre zamanlanır. */
function animateMove(type, secondsToPass) {
  const tempo = moveTempo(type);
  const arrive = run.time + secondsToPass;
  const start = Math.max(run.time, arrive - moveLead(type));
  const leave = arrive + shapes[type].width / worldSpeed();
  const tail = { jump: .22, slide: .2, dash: .16, back: .34 }[type] * tempo;
  const end = Math.max(leave + tail, start + (type === "back" ? .84 : .4) * tempo);
  run.movement = { type, at: run.time, start, arrive, leave, end, tempo };
  soundEffect(type);
  burst(runnerX / scale, 25, shapes[type].color, 9);
}

function enterMove(input) {
  if (state === "guide") guide.input(input);
  if (state !== "running" || !run.memory) return;
  const obstacle = run.obstacles[run.index];
  if (obstacle.commands.length >= run.memory.length) {
    // Robot hamleye başlayana kadar fikir değişebilir: sıra doluyken yeni basış,
    // henüz yapılmamış hamleleri baştan yazar. Yapılmış hamleler kilitlidir.
    let locked = obstacle.done;
    while (locked < obstacle.commands.length && obstacle.parts[locked]?.chosen) locked++;
    if (locked >= run.memory.length) return;
    obstacle.commands.length = locked;
    trimPresses(locked);
  }
  obstacle.commands.push(input);
  addPress(obstacle, input);
  // Komutun alındığı robotun anteninde küçük bir kıvılcımla görülür.
  burst(runnerX / scale - 4, 66, "#ffffff", 5);
  performCommand(obstacle);
}

/*
  Basılan tuşlar robotun başının üstünde görünür; robot hamleyi yapınca tuş içeri basılır.
  Doğru ya da yanlış ayrıca gösterilmez: robot engeli geçer ya da geçemez.
  Satır engele aittir; sıradaki engelde ilk basışta yenisi başlar.
*/
const pressIcons = { jump: "i-up", slide: "i-down", dash: "i-right", back: "i-left" };
let pressOwner = null;
let pressTimer = 0;

function clearPresses() {
  clearTimeout(pressTimer);
  pressOwner = null;
  ui.presses.className = "presses";
  ui.presses.replaceChildren();
}

function addPress(obstacle, type) {
  if (pressOwner !== obstacle) clearPresses();
  pressOwner = obstacle;
  const key = document.createElement("span");
  key.className = "press";
  key.dataset.move = type;
  key.style.setProperty("--i", ui.presses.children.length);
  key.innerHTML = '<svg viewBox="0 0 24 24"><use href="#' + pressIcons[type] + '"/></svg>';
  ui.presses.append(key);
}

/* Tuşlar robotu izler; zıplarken yumuşakça yükselir, böylece robot tuşlara çarpmaz. */
let pressLift = 0;
function placePresses(x) {
  if (!ui.presses.childElementCount) return;
  const { lift, offset } = runner.place();
  pressLift += (Math.max(0, lift) - pressLift) * .35;
  const size = Math.round(clamp(30 * scale + 4, 28, 40));
  ui.presses.style.setProperty("--size", size + "px");
  const left = clamp((x + offset) * scale, size * 1.8, width - size * 1.8);
  ui.presses.style.translate = left + "px " + (floorY - (86 + pressLift) * scale) + "px";
}

function trimPresses(count) {
  while (ui.presses.children.length > count) ui.presses.lastChild.remove();
}

function markPress(index, mark) {
  ui.presses.children[index]?.classList.add(mark);
}

function finishPresses() {
  ui.presses.classList.add("is-finished");
  const owner = pressOwner;
  pressTimer = setTimeout(() => owner === pressOwner && clearPresses(), 700);
}

function needText(step) {
  if (run.memory.length === 1) {
    const expected = shapes[run.memory[0]];
    return "Önceki engel " + expected.past + ". Gerekli hamle " + expected.move + ".";
  }
  const names = run.memory.map((type) => shapes[type].name.toLocaleLowerCase("tr")).join(", sonra ");
  return "Önceki " + groupNames[run.memory.length] + ": " + names + ". " + (step + 1) + ". hamle " + shapes[run.memory[step]].move + ".";
}

/* Komut bekler; robot hamleyi engelin önünde yapar ve doğruluğu o an belli olur. */
function performCommand(obstacle) {
  const step = obstacle.done;
  const input = obstacle.commands[step];
  const target = obstacle.parts[step];
  if (!input || target.chosen) return;
  const seconds = remaining(target);
  if (seconds > moveLead(input)) return;
  // Boşluğun üstündeyken yere inen hamleye başlanmaz; zıplamadan zıplamaya geçilebilir.
  const before = obstacle.parts[step - 1];
  if (before?.chosen === gapType && input !== gapType && run.distance < before.distance + shapes[gapType].width) return;
  if (input !== run.memory[step]) {
    beginFall(needText(step));
    return;
  }
  target.chosen = input;
  target.transformAt = run.time;
  scatter(target);
  markPress(step, "is-pressed");
  // Fazla parça hemen silinmez: oyuncu ezberleyebilsin diye robot varmadan az önce kaybolur.
  if (step === run.memory.length - 1) {
    for (const extra of obstacle.parts.slice(step + 1)) extra.spare = true;
  }
  run.flash = { at: run.time, color: shapes[input].color };
  animateMove(input, seconds);
}

function beginSwipe(event) {
  if (state !== "running" && state !== "guide" || event.pointerType !== "touch" || !event.isPrimary) return;
  if (event.target.closest("button")) return;
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  ui.arena.setPointerCapture(event.pointerId);
}

function readSwipe(event) {
  if (event.pointerId !== swipe?.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (Math.max(horizontal, vertical) < 30 || Math.min(horizontal, vertical) > Math.max(horizontal, vertical) * .78) return;

  swipe = null;
  if (horizontal > vertical) {
    enterMove(dx > 0 ? "dash" : "back");
  } else {
    enterMove(dy < 0 ? "jump" : "slide");
  }
}

function clearSwipe(event) {
  if (event.pointerId === swipe?.id) swipe = null;
}

function passPart(obstacle) {
  const first = run.memory === null;
  if (!first && !obstacle.parts[obstacle.done].chosen) {
    beginFall("Komut vermeden engele vardın. " + needText(obstacle.done));
    return;
  }
  obstacle.done++;
  burst(runnerX / scale + 9, 36, accent, 12);
  const needed = run.memory?.length ?? obstacle.types.length;
  if (obstacle.done < needed) return;
  run.memory = obstacle.types;
  run.index++;
  // İstenen hamle sayısı engelin parçasından fazlaysa eksik parçalar hamleyle birlikte belirir.
  const next = run.obstacles[run.index];
  if (next.auto) {
    run.memory = null;
    run.seedHint = "İlk " + groupNames[next.types.length] + " otomatik geçilir. Hamleleri sırasıyla hatırla.";
  }
  while (next.parts.length < (run.memory?.length ?? 0)) {
    next.parts.push({ ...part(null, next.distance + next.parts.length * comboGap), number: next.number });
  }
  if (first) {
    run.feedback = { text: (obstacle.number === 0 || obstacle.auto ? "İlk " + groupNames[needed] : "Engel") + " hafızada", until: run.time + .9 };
    soundEffect("seed");
  } else {
    run.combo++;
    finishPresses();
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    run.cheerAt = run.time;
    run.cleared++;
    run.stageCleared++;
    const stage = stageNow();
    // Her hamle 1 puan; 5 hedeflik her kesintisiz seri +1 ekler (en çok +4).
    const points = needed + Math.min(4, Math.floor((run.combo - 1) / 5));
    run.score += points;
    if (run.score > best) {
      best = run.score;
      storeSetting(bestKey, best);
    }
    run.feedback = { text: [null, "Doğru hamle!  +", "İkili tamam!  +", "Üçlü tamam!  +"][needed] + points, until: run.time + .7 };
    soundEffect("correct");
    if (stageNow() > stage) {
      run.stageCleared = 0;
      renewAhead();
      run.feedback = { text: stagePoints[stage] + " puan! Sırada " + [null, null, "ikililer", "üçlüler"][stage + 1] + " var, hız başa döndü.", until: run.time + 2.4 };
      announce(run.feedback.text);
      soundEffect("seed");
    }
    updateScore();
  }
  addObstacle();
}

/* Yeni aşamanın ilk engeli görününce oyun durur ve otomatik geçileceği anlatılır. */
function briefStage(obstacle) {
  obstacle.briefed = true;
  const size = obstacle.types.length;
  const [name, seen, next] = size === 2 ? ["İkililer", "ikiliyi", "ikilide"] : ["Üçlüler", "üçlüyü", "üçlüde"];
  ui["stage-title"].textContent = name + " başlıyor";
  ui["stage-text"].textContent = "Şimdi gelen ilk " + seen + " robot kendisi geçecek. Parçalarını sırayla aklında tut: sonraki " + next + " " +
    (size === 2 ? "iki" : "üç") + " hamleyi aynı sırayla yapacaksın.";
  announce(ui["stage-title"].textContent + ". " + ui["stage-text"].textContent);
  setState("stage");
  ui["stage-go"].focus({ preventScroll: true });
}

function closeBrief() {
  if (state !== "stage") return;
  lastFrame = undefined;
  setState("running");
  ui.arena.focus({ preventScroll: true });
}

function breakWalls() {
  for (const item of run.obstacles.flatMap((entry) => entry.parts)) {
    if (item.chosen !== wallType || item.brokenAt || item.distance - run.distance > wallContact) continue;
    item.brokenAt = run.time;
    smashWall(item);
  }
}

function step(delta) {
  run.time += delta;
  run.distance += worldSpeed() * delta;
  let obstacle = run.obstacles[run.index];
  if (!obstacle.seen && obstacle.distance - run.distance < (width - runnerX - 35 * scale) / scale) {
    obstacle.seen = true;
    announce("Yaklaşan engel: " + obstacle.types.map((type) => shapes[type].name).join(", sonra "));
  }
  const opening = obstacle.parts[obstacle.done];
  if (!run.memory && !opening.chosen && remaining(opening) < moveLead(opening.original)) {
    opening.chosen = opening.original;
    opening.transformAt = run.time;
    animateMove(opening.chosen, remaining(opening));
  }
  stepPace(delta);
  breakWalls();
  if (remaining(obstacle.parts[obstacle.done]) <= 0) {
    passPart(obstacle);
    if (state !== "running") return;
    obstacle = run.obstacles[run.index];
  }
  if (run.memory) performCommand(obstacle);
  // Yeni aşamanın ilk engeli bütün parçalarıyla ekrana girince bilgi verilir.
  // Dar ekranda hepsi sığmazsa robot hamleye başlamadan önce yine durur.
  const lastEnd = obstacle.parts.at(-1).distance + shapes[obstacle.types.at(-1)].width - run.distance;
  if (!run.memory && obstacle.auto && !obstacle.briefed &&
      (lastEnd < (width - runnerX) / scale - 24 || obstacle.distance - run.distance < 300)) {
    briefStage(obstacle);
    return;
  }
  for (const item of run.obstacles.flatMap((entry) => entry.parts)) {
    if (!item.spare || item.gone || remaining(item) > .2) continue;
    item.gone = true;
    item.transformAt = run.time;
    scatter(item);
  }
  if (state !== "running") return;
  if (run.index > 1 && run.obstacles[0].distance + (maxStage - 1) * comboGap < run.distance - 260) {
    run.obstacles.shift();
    run.index--;
  }
  hint(!run.memory ? run.seedHint : run.feedback?.until > run.time ? run.feedback.text : "");
  run.particles = run.particles.filter((particle) => run.time - particle.at < particle.duration);
}

function fitCanvas() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  // Açılma ve kapanma hareketi ekranı küçültür; ölçü bundan etkilenmesin.
  width = ui.track.clientWidth;
  height = ui.track.clientHeight;
  scale = clamp(Math.min(width / 850, height / 390), .51, 1.14);
  floorY = theme ? height - theme.floorDepth * scale : height * (height < 335 ? .82 : .81);
  placeRunner();
  ui.track.width = Math.round(width * ratio);
  ui.track.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}

function line(x1, y1, x2, y2, color, thickness = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rectangle(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/* Robotla ortak çizgi dili: kalın parlak kontur, koyu iç, yuvarlak köşe, ince koyu dış hat. */
const ink = { line: 3.2, tube: 4.4, edge: 1.3, shade: "#120b1c" };

function inkStroke(path, color, thickness) {
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ink.shade;
  ctx.lineWidth = thickness + ink.edge * 2;
  ctx.stroke(path);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke(path);
}

function inkLine(points, color, thickness = ink.line) {
  const path = new Path2D();
  points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y)));
  inkStroke(path, color, thickness);
}

/* Kontur içeri çizilir; engelin dış ölçüsü değişmez. */
function inkPanel(x, y, w, h, radius, color, dark) {
  const inset = ink.line / 2;
  const path = new Path2D();
  path.roundRect(x + inset, y + inset, w - ink.line, h - ink.line, radius);
  inkStroke(path, color, ink.line);
  ctx.fillStyle = dark;
  ctx.fill(path);
  ctx.stroke(path);
}

function drawArrow(x, y, type, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate({ jump: 0, slide: Math.PI, dash: Math.PI / 2, back: -Math.PI / 2 }[type]);
  const path = new Path2D("M0 6.5V-6.5M-5.5 -1 0 -6.5 5.5 -1");
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke(path);
  ctx.restore();
}

const pendulum = { height: 190, length: 146, radius: 21 };

/* Gülle önce koşucuya savrulur, o geri sıçrarken önünden geçip yukarıda asılı kalır. */
function swingAngle(sinceArrival, tempo) {
  const keys = [[-.42, 0], [-.1, -.4 * tempo], [.2, 1.45], [.95, 1.45], [1.6, 0]];
  let i = 0;
  while (i < keys.length - 2 && sinceArrival > keys[i + 1][0]) i++;
  const t = clamp((sinceArrival - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), 0, 1);
  return keys[i][1] + (keys[i + 1][1] - keys[i][1]) * t * t * (3 - 2 * t);
}

function obstacleAngle(obstacle, time) {
  const idle = motionPreference.matches ? 0 : Math.sin(time * 2.6 + (obstacle.number ?? 0)) * .17;
  if (obstacle.chosen !== "back") return idle;
  const caught = clamp((run.time - obstacle.transformAt) / (.12 * moveTempo("back")), 0, 1);
  return idle * (1 - caught) + swingAngle(-remaining(obstacle) / moveTempo("back"), moveTempo("back")) * caught;
}

/*
  Doğru hamlede eski engel tamamen yok olur, yerine öncekinin engeli oluşur.
  "out" eskinin yok oluşu (0-1), "grow" yeninin oluşudur; 1'i biraz geçip yerine oturur.
*/
function changeOf(item) {
  if (!item.gone && (!item.chosen || item.chosen === item.original) || motionPreference.matches) return null;
  const age = (run.time - item.transformAt) / (.16 * moveTempo("jump"));
  if (age >= 1.5) return null;
  const from = item.original ? 1 / 3 : 0;
  const left = 1 - clamp((age - from) / (1 - from), 0, 1);
  return {
    out: item.original ? clamp(age * 3, 0, 1) : 1,
    grow: age < 1 ? 1.08 * (1 - left ** 3) : 1 + .08 * ((1.5 - age) / .5) ** 2
  };
}

/* Zemindeki boşluğun açıklığı: 0 kapalı, 1 açık */
function gapOpening(item, change) {
  if (change && change.out < 1) return item.original === gapType ? 1 - change.out : 0;
  if (item.gone || (item.chosen ?? item.original) !== gapType) return 0;
  return change ? change.grow : 1;
}

/* Yok olan engelden geriye havada kısa süre asılı kalan pikseller */
function scatter(item) {
  if (!item.original || item.chosen === item.original || motionPreference.matches) return;
  const type = item.original;
  const [left, top, w, h, count] = {
    jump: [0, -4, shapes.jump.width, 12, 10],
    slide: [0, -128, shapes.slide.width, 100, 16],
    dash: [0, -wallHeight, shapes.dash.width, wallHeight, 18],
    back: [12, -82, 36, 60, 14]
  }[type];
  const colors = theme ? theme.pixels[type] : [shapes[type].color];
  const x = runnerX / scale + item.distance - run.distance;
  for (let index = 0; index < count; index++) {
    const px = Math.random(), py = (index + Math.random()) / count;
    run.particles.push({
      x: x + left + px * w, y: top + py * h, color: colors[index % colors.length], at: run.time, from: run.distance,
      duration: .3 + Math.random() * .25, vx: (px - .5) * 130, vy: -20 - Math.random() * 60, fall: 60,
      size: theme ? 4 + index % 3 * 2 : 3 + index % 3
    });
  }
}

function drawObstacle(type, x, angle = 0, { broken = false, out = 0, grow = 1 } = {}) {
  const { color, dark, width } = shapes[type];
  let w = width;
  ctx.save();
  ctx.translate(x, 0);
  if (type === gapType) {
    w *= out ? 1 - out : grow;
    ctx.translate((width - w) / 2, 0);
  } else if (!theme) {
    // Asılı engel yukarıdan, duvar yerden büyür.
    const anchor = type === "dash" ? 0 : type === "slide" ? -137 : -pendulum.height;
    ctx.globalAlpha = 1 - out;
    ctx.translate(width / 2, anchor);
    ctx.scale(Math.min(1, grow) * (1 - out * .3), grow * (1 - out * .3));
    ctx.translate(-width / 2, -anchor);
  }
  if (theme) {
    const pivot = state === "ready" ? 112 : pendulum.height;
    theme.obstacle(type, w, { angle, pivot, length: pivot - (pendulum.height - pendulum.length), broken, wallHeight, out, grow });
  } else if (type === wallType && broken) {
    // Kırılan duvardan geriye yerdeki moloz kalır.
    for (const [rx, ry, rw] of [[-4, -8, 15], [14, -11, 18], [36, -7, 12]]) inkPanel(rx, ry, rw, 9, 3, color, dark);
  } else if (type === wallType) {
    inkPanel(0, -wallHeight, w, wallHeight + 1, [8, 8, 2, 2], color, dark);
    // Omuz hizasındaki çatlak "buradan kırılır" der.
    inkLine([[w / 2 + 3, -86], [w / 2 - 5, -66], [w / 2 + 6, -52], [w / 2 - 4, -32], [w / 2 + 3, -14]], color, 2.4);
    inkLine([[w / 2 + 6, -52], [w - 7, -60]], color, 2.4);
    inkLine([[w / 2 - 5, -66], [8, -74]], color, 2.4);
    inkLine([[w / 2 - 4, -32], [8, -26]], color, 2.4);
    drawArrow(w / 2, -118, type, color);
  } else if (type === "slide") {
    const beam = -137;
    for (const hanger of [10, w - 10]) inkLine([[hanger, beam], [hanger, -82]], color, ink.tube);
    inkLine([[-12, beam], [w + 12, beam]], color, 6);
    inkPanel(0, -83, w, 55, [4, 4, 9, 9], color, dark);
    drawArrow(w / 2, -56, type, color);
  } else if (type === "back") {
    const { radius } = pendulum;
    const pivot = state === "ready" ? 112 : pendulum.height; // menüde yazıların altında kalsın
    const length = pivot - (pendulum.height - pendulum.length);
    for (const stripe of [2, 19, 36, 53]) inkLine([[stripe + 4, 4], [stripe - 2, 10]], color, 4);
    ctx.save();
    ctx.translate(w / 2, -pivot);
    ctx.rotate(-angle);
    for (let link = 6; link < length - radius - 2; link += 13) inkLine([[0, link], [0, link + 6]], color, ink.tube);
    const ball = new Path2D();
    for (let spike = 0; spike < 18; spike++) {
      const r = spike % 2 ? radius - 2 : radius + 4.5;
      const a = (spike / 18) * Math.PI * 2;
      ball.lineTo(Math.cos(a) * r, length + Math.sin(a) * r);
    }
    ball.closePath();
    inkStroke(ball, color, ink.line);
    ctx.fillStyle = dark;
    ctx.fill(ball);
    ctx.stroke(ball);
    ctx.translate(0, length);
    ctx.rotate(angle);
    drawArrow(0, 0, type, color);
    ctx.restore();
    inkLine([[w / 2 - 29, -pivot - 3], [w / 2 + 29, -pivot - 3]], color, 6);
  } else {
    const well = ctx.createLinearGradient(0, 0, 0, 75);
    well.addColorStop(0, "#1e2639");
    well.addColorStop(1, "#0c0b17");
    rectangle(1, 1, w - 2, (height - floorY) / scale, well);
    for (let stripe = 18; stripe < w - 14; stripe += 15) inkLine([[stripe, 20], [stripe + 5, 20]], color + "80", 2.6);
    inkLine([[-11, 1.2], [0, 1.2], [0, 30]], color);
    inkLine([[w + 11, 1.2], [w, 1.2], [w, 30]], color);
    drawArrow(w / 2, -15, type, color);
  }
  ctx.restore();
}

/* Duvar robotun çarptığı yerden parçalanır, tuğlalar ileri savrulur. */
function smashWall(item) {
  soundEffect("smash");
  if (motionPreference.matches) return;
  const left = runnerX / scale + item.distance - run.distance;
  const colors = theme?.bricks ?? ["#bf8bff", "#8d63d6", "#4a2a70"];
  for (let row = 0; row < 12; row++) {
    for (let column = 0; column < 3; column++) {
      const y = -6 - row * (wallHeight / 12);
      const near = Math.max(0, 1 - Math.abs(y + 36) / 120); // omuz hizası daha sert savrulur
      run.particles.push({
        x: left + 2 + column * 13, y, color: colors[(row + column) % colors.length], at: run.time,
        duration: .4 + Math.random() * .4, vx: 40 + near * 330 + Math.random() * 120,
        vy: -30 - Math.random() * 150 + (1 - near) * 60, size: 8 + Math.random() * 4, tall: 5 + Math.random() * 3
      });
    }
  }
}

function burst(x, y, color, count) {
  if (motionPreference.matches) return;
  for (let index = 0; index < count; index++) {
    run.particles.push({
      x, y: -y, color, at: run.time, duration: .22 + Math.random() * .33,
      vx: (Math.random() - .67) * 175, vy: -25 - Math.random() * 125,
      size: 1.5 + Math.random() * 2.5
    });
  }
}

function drawParticles() {
  if (motionPreference.matches) return;
  for (const particle of run.particles) {
    const age = run.time - particle.at;
    ctx.globalAlpha = clamp(1 - age / particle.duration, 0, 1);
    const drift = particle.from === undefined ? 0 : run.distance - particle.from; // dünyayla birlikte kayar
    rectangle(particle.x - drift + particle.vx * age, particle.y + particle.vy * age + age ** 2 * (particle.fall ?? 185), particle.size, particle.tall ?? particle.size, particle.color);
  }
  ctx.globalAlpha = 1;
}

function draw() {
  if (!width || !height) return;
  ctx.clearRect(0, 0, width, height);
  const time = run?.time ?? idleTime;
  const worldWidth = width / scale;
  const x = runnerX / scale;
  const display = state === "ready" && theme && width > 700 && height < 335 ? [
    // Yatay telefonda pencerenin yanında yalnız ikisine yer var
    { x: worldWidth * .035, original: "back" },
    { x: worldWidth * .88, original: "dash" }
  ] : state === "ready" && theme && width > 700 ? [
    // Ortadaki açılış penceresinin iki yanı
    { x: worldWidth * .035, original: "back" },
    { x: worldWidth * .715, original: "dash" },
    { x: worldWidth * .785, original: "slide" },
    { x: worldWidth * .868, original: "jump" }
  ] : state === "ready" ? [
    { x: worldWidth * .435, original: "jump" },
    { x: worldWidth * .64, original: "back" },
    { x: worldWidth * .78, original: "slide" },
    { x: worldWidth * .915, original: "dash" }
  ] : run.obstacles
    .flatMap((obstacle) => obstacle.parts)
    .filter((item) => item.original || item.chosen)
    .map((item) => ({ ...item, x: x + item.distance - run.distance }))
    .filter((obstacle) => obstacle.x > -130 && obstacle.x < worldWidth + 36);
  ctx.save();
  ctx.translate(0, floorY);
  ctx.scale(scale, scale);
  // Bekleme ekranında yalnızca şehir ağır ağır akar.
  const scroll = run?.distance ?? idleTime * 26;
  const depth = (height - floorY) / scale;
  scene.backdrop(worldWidth, floorY / scale, scroll, run?.obstacles[run.index]?.types.length ?? 1, time);
  let groundStart = 0;
  for (const obstacle of display) {
    const open = gapOpening(obstacle, changeOf(obstacle));
    if (open <= 0) continue;
    const middle = obstacle.x + shapes[gapType].width / 2;
    const half = shapes[gapType].width * open / 2;
    scene.track(groundStart, middle - half, depth, state === "ready" ? 0 : scroll);
    groundStart = Math.max(groundStart, middle + half);
  }
  scene.track(groundStart, worldWidth, depth, state === "ready" ? 0 : scroll);
  for (const obstacle of display) {
    const change = changeOf(obstacle);
    const angle = obstacleAngle(obstacle, time);
    if (change && change.out < 1) drawObstacle(obstacle.original, obstacle.x, angle, { out: change.out });
    else if (!obstacle.gone && (change?.grow ?? 1) > 0) {
      drawObstacle(obstacle.chosen ?? obstacle.original, obstacle.x, angle, { broken: Boolean(obstacle.brokenAt), grow: change?.grow });
    }
  }
  const blinking = run && state === "running" && run.time < run.blinkUntil && !motionPreference.matches;
  if (state === "guide") guide.drawCopies(x);
  const sink = state === "guide" ? guide.view.sink : 0;
  ctx.save();
  if (sink) {
    // Robot görev çubuğunun arkasından yükselir.
    ctx.beginPath();
    ctx.rect(0, -floorY / scale, worldWidth, floorY / scale - 2);
    ctx.clip();
    ctx.translate(0, sink);
  }
  if (!blinking || Math.sin(run.time * 36) > -.25) runner.draw(x, run?.movement, time);
  ctx.restore();
  if (run) drawParticles();
  ctx.restore();
  if (run && state !== "guide") placePresses(x);
  const sinceHit = state === "guide" ? Math.max(0, run.time - guide.view.shakeAt) : run?.fall?.hitAt != null ? run.time - run.fall.hitAt : 1;
  if (theme && sinceHit < .32 && !motionPreference.matches) theme.shake(ui.track, 1 - sinceHit / .32, run.time);
  if (run?.flash && !motionPreference.matches) {
    const opacity = clamp(1 - (run.time - run.flash.at) / .16, 0, 1);
    if (opacity > 0) {
      ctx.globalAlpha = opacity * .16;
      ctx.strokeStyle = run.flash.color;
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }
}

function animateRunner(delta) {
  if (state === "guide") {
    const { view } = guide;
    if (view.frozen) return;
    runner.update(delta, { time: run.time, movement: run.movement, fall: null, moving: view.moving, pace: view.pace, cheerAt: run.cheerAt, mood: view.mood });
    return;
  }
  const moving = state !== "ready";
  runner.update(delta, {
    time: run?.time ?? idleTime, movement: run?.movement, fall: run?.fall,
    moving, pace: moving ? pace() : 1, cheerAt: run?.cheerAt
  });
}

function frame(timestamp) {
  const delta = lastFrame === undefined ? 0 : Math.min((timestamp - lastFrame) / 1000, .055);
  lastFrame = timestamp;
  if (state === "running") {
    step(delta);
    animateRunner(delta);
    draw();
  } else if (state === "falling") {
    stepFall(delta);
    animateRunner(delta);
    draw();
  } else if (state === "guide" && !ui.instructions.open) {
    guide.step(delta);
    animateRunner(delta);
    draw();
  } else if (state === "ready" && !motionPreference.matches) {
    idleTime += delta;
    animateRunner(delta);
    draw();
  }
  requestAnimationFrame(frame);
}

function openInstructions() {
  if (state === "running") togglePause();
  ui.instructions.showModal();
}

ui.start.addEventListener("click", start);
ui.how.addEventListener("click", showHow);
guide.skip.addEventListener("click", start);
ui.arena.addEventListener("click", (event) => {
  if (state === "guide" && !event.target.closest("button")) guide.tap();
});
ui.retry.addEventListener("click", start);
ui["pause-restart"].addEventListener("click", start);
ui.resume.addEventListener("click", togglePause);
ui["stage-go"].addEventListener("click", closeBrief);
ui.pause.addEventListener("click", togglePause);
ui.fullscreen.addEventListener("click", toggleFullscreen);
ui.fullscreen.addEventListener("touchstart", (event) => {
  fullscreenTouch = event.touches.length === 1 ? event.changedTouches[0] : null;
}, { passive: true });
ui.fullscreen.addEventListener("touchend", (event) => {
  const start = fullscreenTouch;
  fullscreenTouch = null;
  if (!start || event.changedTouches.length !== 1) return;
  const end = event.changedTouches[0];
  if (end.identifier !== start.identifier || Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 14) return;
  event.preventDefault();
  toggleFullscreen();
}, { passive: false });
ui.fullscreen.addEventListener("touchcancel", () => {
  fullscreenTouch = null;
});
document.addEventListener("fullscreenchange", updateFullscreen);
ui.help.addEventListener("click", openInstructions);
ui.sound.addEventListener("click", () => {
  sound = !sound;
  storeSetting(soundKey, sound);
  updateSoundButton();
  unlockAudio();
});
ui.arena.addEventListener("pointerdown", beginSwipe);
ui.arena.addEventListener("pointermove", readSwipe);
ui.arena.addEventListener("pointerup", (event) => {
  readSwipe(event);
  clearSwipe(event);
});
ui.arena.addEventListener("pointercancel", clearSwipe);
ui.arena.addEventListener("lostpointercapture", clearSwipe);

document.addEventListener("keydown", (event) => {
  if (ui.instructions.open || event.ctrlKey || event.metaKey || event.altKey) return;
  const code = event.code;
  const targetedButton = event.target instanceof Element && event.target.closest("button");
  if (targetedButton && (code === "Enter" || code === "Space")) return;
  if (code === "Enter" && (state === "ready" || state === "ended")) {
    event.preventDefault();
    if (event.repeat) return;
    if (state === "ready" && !guide.seen()) showHow();
    else start();
  } else if (state === "guide" && code === "Escape") {
    event.preventDefault();
    if (!event.repeat) guide.leave();
  } else if (state === "guide" && !guide.waiting() && (code === "Enter" || code === "Space")) {
    event.preventDefault();
    if (!event.repeat) guide.tap();
  } else if (state === "stage" && (code === "Enter" || code === "Space" || code === "Escape")) {
    event.preventDefault();
    if (!event.repeat) closeBrief();
  } else if (code === "KeyR" && state !== "ready" && state !== "guide") {
    event.preventDefault();
    if (!event.repeat) start();
  } else if (code === "Escape" && (state === "running" || state === "paused")) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (commands[code] && (state === "running" || state === "guide")) {
    event.preventDefault();
    if (!event.repeat) enterMove(commands[code]);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "running") togglePause();
});
motionPreference.addEventListener("change", draw);
ui.arena.tabIndex = -1;
ui.best.textContent = number(best);
updateSoundButton();
updateFullscreen();
arrangeIntro();
animateRunner(0);
new ResizeObserver(fitCanvas).observe(ui.track);
screenEffect("on");
requestAnimationFrame(frame);
