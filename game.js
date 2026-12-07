"use strict";

const ui = Object.fromEntries([
  "arena", "track", "intro", "duo", "modes", "mode-back", "unlocked", "score", "combo", "speed", "sound", "pause-help",
  "start", "pause", "paused", "resume", "pause-restart", "pause-menu", "result-menu", "result",
  "how", "guide", "result-reason", "result-score", "result-combo", "new-record", "retry",
  "cue", "cue-text", "presses", "stage", "stage-title", "stage-text", "stage-go", "lives", "instructions", "announcement"
].map((id) => [id, document.getElementById(id)]));

const shapes = {
  jump: { name: "Wide gap", past: "a wide gap", move: "jump", color: "#70e6eb", dark: "#193644", width: 94 },
  slide: { name: "Hanging block", past: "a hanging block", move: "slide", color: "#ff83cd", dark: "#421a37", width: 55 },
  dash: { name: "Cracked wall", past: "a cracked wall", move: "break through", color: "#bf8bff", dark: "#2f1748", width: 40 },
  back: { name: "Swinging ball", past: "a swinging ball", move: "hop back", color: "#ffb35c", dark: "#46290f", width: 60 }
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
const ctx = ui.track.getContext("2d");
// Ana görünüm donan bilgisayar; ?tema=sehir neon şehri açar.
const theme = document.documentElement.classList.contains("theme-desktop") ? createDesktopTheme(ctx, motionPreference) : null;
let scene = theme ?? createScene(ctx, motionPreference);
if (theme) {
  for (const [type, look] of Object.entries(desktopShapes)) {
    Object.assign(shapes[type], look);
  }
  ui.result.querySelector("h2").textContent = "SYSTEM HALTED";
  ui.intro.querySelector("p").innerHTML = "This computer lags one obstacle behind. <strong>Do the previous obstacle’s move.</strong>";
  // Oyun verisi monitörde görünen ekranın parçasıdır: sağ üstte durur, ekranla birlikte kapanır.
  ui.lives.before(document.querySelector(".stats"));
  ui.instructions.querySelector(".dialog-example").innerHTML =
    "This computer lags one obstacle behind, so it wants the previous obstacle’s move. For example, if the first obstacle is a taskbar gap and the second is a dropdown menu, <strong>jump</strong> at the second one. At the third one, <strong>slide</strong>.";
}
const resultTitle = ui.result.querySelector("h2").textContent;
const resultLabels = [...ui.result.querySelectorAll(".results span")];
// Hangi engelin hangi yön olduğu ana ekranda ve yardımda yazar.
for (const item of document.querySelectorAll("[data-obstacle]")) item.textContent = shapes[item.dataset.obstacle].name;
const accent = theme ? "#ffffff" : "#dbff55";
const baseSpeed = 328;
/*
  Tek kişilik koşu bir moddur: birli, ikili, üçlü, dörtlü ya da beşli engeller.
  Bir modda belli skoru geçen oyuncu bir sonraki modu açar; her modun rekoru ayrıdır.
  Hız her geçilen engelle biraz artar. Çoklu engelin parçaları arka arkaya gelir;
  sıradaki engelde hamleler aynı sırayla istenir.
  Deneme için ?ac=5 bütün modları açar. İki kişilikte ?asama=2 ikiliden başlatır.
*/
const modeNames = [null, "Singles", "Pairs", "Triples", "Quads", "Quints"];
const unlockAt = [null, 450, 550, 650, 750]; // bu modda bu skoru geçen sonraki modu açar; hatasız seride her modda 100 grup
const maxStage = modeNames.length - 1;
const paceStep = .01;
const paceRise = 4; // en yüksek hız 5×
const groupNames = [null, "obstacle", "pair", "triple", "quad", "quint"];
const comboGap = 210;
const duoKeys = {
  ArrowUp: [1, "jump"], ArrowDown: [1, "slide"], ArrowRight: [1, "dash"], ArrowLeft: [1, "back"],
  KeyW: [2, "jump"], KeyS: [2, "slide"], KeyD: [2, "dash"], KeyA: [2, "back"]
};
function firstHint(size) {
  return size === 1
    ? "The first obstacle is cleared automatically. Remember its move."
    : "The first " + groupNames[size] + " is cleared automatically. Remember its moves in order.";
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value) => String(value).padStart(4, "0");
const bestKey = (size) => "mindlag.best.mode" + size;
const unlockKey = "mindlag.unlocked";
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
const runnerKind = savedRunner in RUNNERS ? savedRunner : "robot";
let runner = createRunner(ctx, motionPreference, runnerKind, theme ? desktopSkin : {});

function savedNumber(key) {
  const value = Number(readSetting(key));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}
const bests = modeNames.map((name, size) => (size ? savedNumber(bestKey(size)) : 0));
// Eski karışık koşuda 50 puanı geçen biri birli modu zaten geçmiştir.
let unlocked = clamp(Math.max(1, savedNumber(unlockKey), savedNumber("mindlag.best.v2") >= unlockAt[1] ? 2 : 1), 1, maxStage);
const unlockParam = Number(new URLSearchParams(location.search).get("ac"));
if (unlockParam >= 1 && unlockParam <= maxStage) unlocked = Math.max(unlocked, unlockParam);
let mode = 1; // tek kişilik koşunun engel boyu
let sound = readSetting(soundKey) === "true";
let audio;
let state = "ready";
let run;
let lastFrame;
let idleTime = 0;
let width = 0;
let height = 0;     // bir oyuncunun şeridi; iki kişilikte ekranın yarısı
let fullHeight = 0;
let scale = 1;
let floorY = 0;
let runnerX = 0;
let activeHint = "";
const swipes = new Map();
let duo = false;
let pickingDuo = false; // mod listesi iki kişilik oyun için mi açık
let players = [];
let current;
let playerOne;
let playerTwo;

/*
  Oyun tek oyuncu için yazıldı; iki kişilikte her oyuncunun koşusu, robotu, arka planı ve
  şerit öğeleri sırayla ortak değişkenlere yerleştirilir, iş bitince geri alınır.
*/
function enterPlayer(player) {
  run = player.run;
  runner = player.runner;
  scene = player.scene;
  activeHint = player.hint;
  pressOwner = player.pressOwner;
  pressTimer = player.pressTimer;
  pressLift = player.pressLift;
  Object.assign(ui, player.el);
}

function leavePlayer(player) {
  Object.assign(player, { run, hint: activeHint, pressOwner, pressTimer, pressLift });
}

function withPlayer(player, task) {
  if (player === current) return task();
  const before = current;
  leavePlayer(before);
  enterPlayer(player);
  current = player;
  try {
    return task();
  } finally {
    leavePlayer(player);
    enterPlayer(before);
    current = before;
  }
}

function eachPlayer(task) {
  for (const player of players) withPlayer(player, task);
}

function runOf(player) {
  return player === current ? run : player.run;
}

/* Tek ve iki kişilik arasında geçiş: şeritler, skor kutuları ve tuval ölçüsü değişir. */
function setMode(next) {
  if (players.length && duo === next) return;
  duo = next;
  players = duo ? [playerTwo, playerOne] : [playerOne];
  ui.arena.classList.toggle("is-duo", duo);
  Object.assign(playerOne.el, duo ? playerOne.duoStats : playerOne.soloStats);
  Object.assign(ui, playerOne.el);
  fitCanvas();
}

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
  showBest();
}

/* Mod listesi: açık modlar rekoruyla, kilitliler açılma şartıyla görünür. */
function showBest() {
  for (const button of ui.modes.querySelectorAll("[data-mode]")) {
    const size = Number(button.dataset.mode);
    const open = size <= unlocked;
    button.disabled = !open;
    button.classList.toggle("is-locked", !open);
    button.querySelector("span").textContent = open
      ? (pickingDuo ? "2 PLAYERS" : bests[size] ? "BEST " + number(bests[size]) : "NEW")
      : "Score " + unlockAt[size - 1] + " in " + modeNames[size - 1];
  }
}

function openModes(forDuo = false) {
  pickingDuo = forDuo === true;
  ui.modes.querySelector(".mode-title").textContent = pickingDuo ? "2 Players: choose a mode" : "Choose a mode";
  showBest();
  ui.intro.classList.add("is-picking");
  ui.modes.hidden = false;
  ui.modes.querySelector(`[data-mode="${unlocked}"]`).focus({ preventScroll: true });
}

function closeModes() {
  const back = pickingDuo ? ui.duo : ui.start;
  ui.intro.classList.remove("is-picking");
  ui.modes.hidden = true;
  pickingDuo = false;
  return back;
}

function updateLives() {
  ui.lives.setAttribute("aria-label", livesLeft(run.lives));
  [...ui.lives.children].forEach((icon, index) => icon.classList.toggle("is-lost", index >= run.lives));
}

/* Kazanılan hak robottan doğar, kavis çizerek üstteki boş hak yuvasına uçar; yuva yerine oturunca parlar. */
function gainLife() {
  run.lives++;
  updateLives();
  announce("Five in a row. " + livesLeft(run.lives) + ".");
  soundEffect("seed");
  burst(runnerX / scale, 50, "#7dff8a", 30);
  const slot = ui.lives.children[run.lives - 1];
  const lane = ui.lives.parentElement;
  if (!slot) return;
  if (motionPreference.matches) {
    popLife(slot);
    return;
  }
  slot.classList.add("is-arriving");
  const box = lane.getBoundingClientRect();
  const target = slot.getBoundingClientRect();
  const fromX = runnerX, fromY = floorY - 112 * scale;
  const toX = target.left + target.width / 2 - box.left, toY = target.top + target.height / 2 - box.top;
  const midX = fromX + (toX - fromX) * .35, midY = Math.min(fromY, toY) - 40;
  const at = (x, y, size, turn = 0) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${size}) rotate(${turn}deg)`;
  const orb = document.createElement("div");
  orb.className = "life-orb";
  orb.innerHTML = '<i></i><svg viewBox="0 0 30 25"><use href="#i-life"/></svg><b>+1 LIFE</b>';
  lane.append(orb);
  orb.animate([
    { transform: at(fromX, fromY + 30, .2), opacity: 0 },
    { transform: at(fromX, fromY, 1.45, -6), opacity: 1, offset: .16 },
    { transform: at(fromX, fromY - 10, 1.3, 6), offset: .44 },
    { transform: at(midX, midY, 1, -10), offset: .72 },
    { transform: at(toX, toY, .7, 0), opacity: 1 }
  ], { duration: 1350, easing: "cubic-bezier(.45, 0, .3, 1)" }).finished.then(() => {
    orb.remove();
    slot.classList.remove("is-arriving");
    if (slot.isConnected) popLife(slot);
  }, () => orb.remove());
}

function popLife(slot) {
  slot.classList.remove("is-gained");
  void slot.getBoundingClientRect();
  slot.classList.add("is-gained");
  slot.addEventListener("animationend", () => slot.classList.remove("is-gained"), { once: true });
}

/* Koşu yeniden başlarken yarım kalan hak animasyonları temizlenir. */
function clearLifeEffects() {
  for (const orb of document.querySelectorAll(".life-orb")) orb.remove();
  for (const icon of document.querySelectorAll(".lives .is-arriving, .lives .is-gained")) icon.classList.remove("is-arriving", "is-gained");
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
  swipes.clear();
  ui.arena.dataset.state = next;
  ui.intro.hidden = next !== "ready";
  eachPlayer(() => {
    ui.cue.hidden = next !== "running" || !activeHint;
    ui.lives.hidden = next === "ready" || next === "guide";
  });
  ui.guide.hidden = next !== "guide";
  placeRunner();
  ui.paused.hidden = next !== "paused";
  ui.stage.hidden = next !== "stage";
  ui.result.hidden = next !== "ended";
  ui.pause.disabled = next !== "running" && next !== "paused";
  ui.pause.setAttribute("aria-label", next === "paused" ? "Resume" : "Pause");
  ui.pause.title = next === "paused" ? "Resume (Esc)" : "Pause (Esc)";
  ui.pause.querySelector("use").setAttribute("href", next === "paused" ? "#i-play" : "#i-pause");
}

function placeRunner() {
  runnerX = width * (state === "guide" ? guide.share() : width < 560 ? .21 : .185);
}

/* Anlatım yalnızca donan bilgisayar hikâyesine aittir; şehirde yazılı kurallar açılır. */
function showHow() {
  mode = 1; // anlatım birli koşuyla biter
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

/* Engeller koşunun tohumundan üretilir; iki kişilikte iki parkur birebir aynıdır. */
function chance(number, salt) {
  let mix = (run.seed ^ Math.imul(number + 1, 374761393) ^ Math.imul(salt + 1, 668265263)) >>> 0;
  mix = Math.imul(mix ^ (mix >>> 13), 1274126177);
  return ((mix ^ (mix >>> 16)) >>> 0) / 4294967296;
}

function randomType(except, roll) {
  const types = Object.keys(shapes).filter((type) => type !== except);
  return types[Math.floor(roll * types.length)];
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
  const types = [randomType(number < 2 ? run.opening : null, chance(number, 0))];
  if (number === 0) run.opening = types[0];
  const size = mode;
  while (types.length < size) types.push(randomType(types.at(-1), chance(number, types.length)));
  // Önceki engelin görünen veya istenen parçaları kadar yer açılır.
  const longest = Math.max(1, ...run.obstacles.slice(-2).map((obstacle) => obstacle.types.length));
  run.tail += number === 0 ? 1260 : 745 + chance(number, 9) * 150 + (longest - 1) * comboGap;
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
  clearLifeEffects();
  if (state === "guide") guide.markDone();
  closeModes();
  const hintText = firstHint(mode);
  const seed = Math.floor(Math.random() * 4294967296);
  eachPlayer(() => {
    run = {
      seed, opening: openingType, out: false,
      time: 0, distance: 0, tail: 0, generated: 0, obstacles: [], index: 0,
      memory: null, score: 0, combo: 0, cleared: 0, stageCleared: 0, pace: 1, initialBest: bests[mode], unlockedNow: 0,
      movement: null, flash: null, feedback: null, particles: [], fall: null, cheerAt: -9,
      bestCombo: 0, lives: maxLives, seedHint: hintText, blinkUntil: -1
    };
    clearPresses();
    runner.reset();
    for (let count = 0; count < 4; count++) addObstacle();
    activeHint = "";
    ui.over.hidden = true;
    updateScore();
    updateLives();
  });
  openingType = run.opening;
  lastFrame = undefined;
  setState("running");
  screenEffect("on");
  eachPlayer(() => hint(hintText));
  announce((duo ? "Two-player " : "") + modeNames[mode] + " run started. " + hintText);
  ui.arena.focus({ preventScroll: true });
  soundEffect("start");
}

/* Koşu bırakılır; rekor zaten anında kaydedildiği için kaybolmaz. */
function goMenu() {
  clearLifeEffects();
  eachPlayer(() => {
    run = undefined;
    clearPresses();
    activeHint = "";
    runner.reset();
    ui.over.hidden = true;
  });
  ui.score.textContent = number(0);
  ui.combo.textContent = "×0";
  ui.speed.textContent = "1.0×";
  setState("ready");
  setMode(false);
  closeModes();
  animateRunner(0);
  draw();
  announce("Main menu");
  ui.intro.querySelector(".primary-button").focus({ preventScroll: true });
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
  if (!duo) setState("falling");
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
    else if (!theme || motionPreference.matches || duo) finish(fall.message);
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
  run.seedHint = livesLeft(run.lives) + ". The next obstacle is automatic: remember its move.";
  run.feedback = null;
  run.blinkUntil = run.time + 1.1;
  runner.reset();
  burst(runnerX / scale, 34, accent, 18);
  if (!duo) setState("running");
  hint(run.seedHint);
  announce(run.seedHint);
  soundEffect("start");
  ui.arena.focus({ preventScroll: true });
}

function finish(message) {
  if (duo) {
    // Hakları biten oyuncunun yarısı kapanır; diğeri koşmaya devam eder.
    run.out = true;
    clearPresses();
    ui.over.querySelector("strong").textContent = number(run.score);
    ui.over.hidden = false;
    hint("");
    soundEffect("off");
    if (players.every((player) => runOf(player).out)) finishDuo();
    return;
  }
  ui.result.querySelector("h2").textContent = resultTitle;
  resultLabels[0].textContent = "SCORE";
  resultLabels[1].textContent = "BEST COMBO";
  ui["result-reason"].textContent = message;
  ui["result-score"].textContent = number(run.score);
  ui["result-combo"].textContent = "×" + run.bestCombo;
  ui["new-record"].hidden = run.score <= run.initialBest;
  ui.unlocked.hidden = !run.unlockedNow;
  if (run.unlockedNow) ui.unlocked.textContent = "New mode unlocked: " + modeNames[run.unlockedNow] + "!";
  setState("ended");
  announce("Run over. " + message);
  ui.retry.focus({ preventScroll: true });
}

function finishDuo() {
  const one = runOf(playerOne).score;
  const two = runOf(playerTwo).score;
  const title = one === two ? "IT’S A TIE" : "PLAYER " + (one > two ? 1 : 2) + " WINS";
  ui.result.querySelector("h2").textContent = title;
  resultLabels[0].textContent = "PLAYER 1";
  resultLabels[1].textContent = "PLAYER 2";
  ui["result-reason"].textContent = one === two ? "You both scored the same." : "Won by " + Math.abs(one - two) + " points.";
  ui["result-score"].textContent = number(one);
  ui["result-combo"].textContent = number(two);
  ui["new-record"].hidden = true;
  const opened = Math.max(...players.map((player) => runOf(player).unlockedNow));
  ui.unlocked.hidden = !opened;
  if (opened) ui.unlocked.textContent = "New mode unlocked: " + modeNames[opened] + "!";
  setState("ended");
  screenEffect("blue");
  announce("Run over. " + title + ". " + ui["result-reason"].textContent);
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
  if (state !== "running" || !run.memory || run.fall || run.out) return;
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
  // Satır robotun üstünde ortalanır; beşli gibi uzun satırlar ekranın kenarından taşmaz.
  const half = ui.presses.childElementCount * size * .62 + size * .6;
  const left = clamp((x + offset) * scale, half, width - half);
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
  const player = current;
  pressTimer = setTimeout(() => withPlayer(player, () => owner === pressOwner && clearPresses()), 700);
}

function livesLeft(count) {
  return count + (count === 1 ? " life left" : " lives left");
}

function needText(step) {
  if (run.memory.length === 1) {
    const expected = shapes[run.memory[0]];
    return "The previous obstacle was " + expected.past + ". The move was: " + expected.move + ".";
  }
  const names = run.memory.map((type) => shapes[type].name.toLowerCase()).join(", then ");
  return "Previous " + groupNames[run.memory.length] + ": " + names + ". Move " + (step + 1) + " was: " + shapes[run.memory[step]].move + ".";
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

/* İki kişilikte her oyuncu kendi yarısında kaydırır; iki parmak aynı anda çalışır. */
function beginSwipe(event) {
  if (state !== "running" && state !== "guide" || event.pointerType !== "touch") return;
  if (!duo && !event.isPrimary || event.target.closest("button")) return;
  const box = ui.arena.getBoundingClientRect();
  const player = duo ? (event.clientY - box.top < box.height / 2 ? playerTwo : playerOne) : playerOne;
  swipes.set(event.pointerId, { x: event.clientX, y: event.clientY, player });
  ui.arena.setPointerCapture(event.pointerId);
}

function readSwipe(event) {
  const swipe = swipes.get(event.pointerId);
  if (!swipe) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (Math.max(horizontal, vertical) < 30 || Math.min(horizontal, vertical) > Math.max(horizontal, vertical) * .78) return;

  swipes.delete(event.pointerId);
  const move = horizontal > vertical ? (dx > 0 ? "dash" : "back") : (dy < 0 ? "jump" : "slide");
  withPlayer(swipe.player, () => enterMove(move));
}

function clearSwipe(event) {
  swipes.delete(event.pointerId);
}

function passPart(obstacle) {
  const first = run.memory === null;
  if (!first && !obstacle.parts[obstacle.done].chosen) {
    beginFall("You reached the obstacle without a command. " + needText(obstacle.done));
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
    run.seedHint = "The first " + groupNames[next.types.length] + " is cleared automatically. Remember its moves in order.";
  }
  while (next.parts.length < (run.memory?.length ?? 0)) {
    next.parts.push({ ...part(null, next.distance + next.parts.length * comboGap), number: next.number });
  }
  if (first) {
    run.feedback = { text: (obstacle.number === 0 || obstacle.auto ? "First " + groupNames[needed] : "Obstacle") + " memorized", until: run.time + .9 };
    soundEffect("seed");
  } else {
    run.combo++;
    finishPresses();
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    run.cheerAt = run.time;
    run.cleared++;
    run.stageCleared++;
    // Her hamle 1 puan; 5 hedeflik her kesintisiz seri +1 ekler (en çok +4).
    const points = needed + Math.min(4, Math.floor((run.combo - 1) / 5));
    run.score += points;
    if (!duo && run.score > bests[mode]) {
      bests[mode] = run.score;
      storeSetting(bestKey(mode), run.score);
    }
    run.feedback = null;
    soundEffect("correct");
    // Art arda 5 başarılı grup bir hak geri verir; en çok başlangıçtaki kadar hak olur.
    if (run.combo % 5 === 0 && run.lives < maxLives) gainLife();
    // Modun eşiği geçilince sonraki mod açılır; koşu sürer. İki kişilikte de aynı kilit açılır.
    if (mode === unlocked && mode < maxStage && run.score >= unlockAt[mode]) {
      unlocked = mode + 1;
      storeSetting(unlockKey, unlocked);
      run.unlockedNow = unlocked;
      run.feedback = { text: modeNames[unlocked] + " unlocked!", until: run.time + 2.4 };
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
  // İki kişilikte ikisine de aynı engel gelir; bilgi bir kez verilir.
  for (const player of players) {
    for (const entry of runOf(player)?.obstacles ?? []) if (entry.number === obstacle.number) entry.briefed = true;
  }
  const size = obstacle.types.length;
  const group = groupNames[size];
  ui["stage-title"].textContent = (size === 2 ? "Pairs" : "Triples") + " incoming";
  ui["stage-text"].textContent = "The robot will clear this first " + group + " on its own. Memorize its parts in order: on the next " + group + " you will do the same " +
    (size === 2 ? "two" : "three") + " moves in the same order.";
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
    if (!duo) announce("Incoming: " + obstacle.types.map((type) => shapes[type].name).join(", then "));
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
    if (state !== "running" || run.fall) return;
    obstacle = run.obstacles[run.index];
  }
  if (run.memory) performCommand(obstacle);
  if (run.fall) return;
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
  fullHeight = ui.track.clientHeight;
  height = duo ? Math.floor(fullHeight / 2) : fullHeight;
  playerOne.top = fullHeight - height;
  scale = clamp(Math.min(width / 850, height / 390), .51, 1.14);
  floorY = theme ? height - theme.floorDepth * scale : height * (height < 335 ? .82 : .81);
  placeRunner();
  ui.track.width = Math.round(width * ratio);
  ui.track.height = Math.round(fullHeight * ratio);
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
  ctx.clearRect(0, 0, width, fullHeight);
  if (!duo) {
    drawLane();
    return;
  }
  for (const player of players) {
    withPlayer(player, () => {
      ctx.save();
      ctx.translate(0, player.top);
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      drawLane();
      ctx.restore();
    });
  }
  // Üst oyuncunun görev çubuğu ile alt oyuncunun masaüstü arasında ince bir hat
  rectangle(0, playerOne.top - 1, width, 2, theme ? "#0f1115" : "#3a2b4e");
}

function drawLane() {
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
  ] : !run ? [] : run.obstacles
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
  if (theme && !duo && sinceHit < .32 && !motionPreference.matches) theme.shake(ui.track, 1 - sinceHit / .32, run.time);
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
  if (state === "running" && duo) {
    for (const player of players) {
      withPlayer(player, () => {
        if (state !== "running" || run.out) return;
        if (run.fall) stepFall(delta);
        else step(delta);
        animateRunner(delta);
      });
    }
    draw();
  } else if (state === "running") {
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

function startMode(size) {
  if (size > unlocked) return;
  mode = size;
  setMode(pickingDuo);
  start();
}

ui.start.addEventListener("click", () => openModes(false));
ui["mode-back"].addEventListener("click", () => closeModes().focus({ preventScroll: true }));
for (const button of ui.modes.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => startMode(Number(button.dataset.mode)));
}
ui.duo.addEventListener("click", () => openModes(true));
ui.how.addEventListener("click", showHow);
guide.skip.addEventListener("click", () => startMode(1));
ui.arena.addEventListener("click", (event) => {
  if (state === "guide" && !event.target.closest("button")) guide.tap();
});
ui.retry.addEventListener("click", start);
ui["pause-restart"].addEventListener("click", start);
ui["pause-menu"].addEventListener("click", goMenu);
ui["result-menu"].addEventListener("click", goMenu);
ui.resume.addEventListener("click", togglePause);
ui["stage-go"].addEventListener("click", closeBrief);
ui.pause.addEventListener("click", togglePause);
ui["pause-help"].addEventListener("click", openInstructions);
function toggleSound() {
  sound = !sound;
  storeSetting(soundKey, sound);
  updateSoundButton();
  unlockAudio();
}
ui.sound.addEventListener("click", toggleSound);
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
    else if (state === "ready" && ui.modes.hidden) openModes(false);
    else start();
  } else if (state === "ready" && !ui.modes.hidden && /^(Digit|Numpad)[1-5]$/.test(code)) {
    event.preventDefault();
    if (!event.repeat) startMode(Number(code.at(-1)));
  } else if (state === "ready" && !ui.modes.hidden && code === "Escape") {
    event.preventDefault();
    closeModes().focus({ preventScroll: true });
  } else if ((code === "Digit2" || code === "Numpad2") && state === "ready") {
    event.preventDefault();
    if (!event.repeat) openModes(true);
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
  } else if (code === "KeyM") {
    event.preventDefault();
    if (!event.repeat) toggleSound();
  } else if (code === "Escape" && state === "ended") {
    event.preventDefault();
    if (!event.repeat) goMenu();
  } else if (code === "Escape" && (state === "running" || state === "paused")) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (duo && duoKeys[code] && state === "running") {
    event.preventDefault();
    const [seat, move] = duoKeys[code];
    if (!event.repeat) withPlayer(seat === 1 ? playerOne : playerTwo, () => enterMove(move));
  } else if (commands[code] && !duo && (state === "running" || state === "guide")) {
    event.preventDefault();
    if (!event.repeat) enterMove(commands[code]);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "running") togglePause();
});
motionPreference.addEventListener("change", draw);
ui.arena.tabIndex = -1;

/* Şeritler: birinci oyuncununki sayfada hazır, ikincininki ondan kopyalanır. */
const laneOne = ui.arena.querySelector(".lane-one");
const laneStats = (lane) => {
  const [score, combo, speed] = lane.querySelectorAll(".stats dd");
  return { score, combo, speed };
};
const laneParts = (lane) => ({
  lives: lane.querySelector(".lives"), presses: lane.querySelector(".presses"), cue: lane.querySelector(".run-cue"),
  "cue-text": lane.querySelector(".run-cue span"), over: lane.querySelector(".lane-over")
});
laneOne.querySelector(".lane-over b").textContent = resultTitle;
if (!theme) {
  // Şehirde skor üst çubuktadır; iki kişilikte her şeridin kendi skoru olur.
  const stats = document.querySelector(".stats").cloneNode(true);
  stats.classList.add("lane-stats");
  laneOne.prepend(stats);
}
const laneTwo = laneOne.cloneNode(true);
laneTwo.className = "lane lane-two";
for (const item of [...laneTwo.querySelectorAll("[id]"), ...laneOne.querySelectorAll(".lane-stats [id]")]) item.removeAttribute("id");
laneOne.before(laneTwo);
laneOne.querySelector(".lane-tag").innerHTML = "PLAYER 1<span> · ← ↑ ↓ →</span>";
laneTwo.querySelector(".lane-tag").innerHTML = "PLAYER 2<span> · W A S D</span>";
const soloStats = { score: ui.score, combo: ui.combo, speed: ui.speed };
playerOne = {
  runner, scene, top: 0, run: undefined, hint: "", pressOwner: null, pressTimer: 0, pressLift: 0,
  el: { ...laneParts(laneOne), ...soloStats }, soloStats, duoStats: laneStats(laneOne)
};
playerTwo = {
  runner: createRunner(ctx, motionPreference, runnerKind, theme ? desktopSkin : {}),
  scene: theme ? createDesktopTheme(ctx, motionPreference) : createScene(ctx, motionPreference),
  top: 0, run: undefined, hint: "", pressOwner: null, pressTimer: 0, pressLift: 0,
  el: { ...laneParts(laneTwo), ...laneStats(laneTwo) }
};
current = playerOne;
players = [playerOne];
Object.assign(ui, playerOne.el);
showBest();
updateSoundButton();
animateRunner(0);
new ResizeObserver(fitCanvas).observe(ui.track);
screenEffect("on");
requestAnimationFrame(frame);
