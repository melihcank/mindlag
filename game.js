"use strict";

const ui = Object.fromEntries([
  "arena", "track", "intro", "best", "score", "combo", "speed", "sound", "help",
  "help-footer", "start", "pause", "fullscreen", "paused", "resume", "pause-restart", "result",
  "result-reason", "result-score", "result-combo", "new-record", "retry",
  "cue", "cue-text", "instructions", "announcement"
].map((id) => [id, document.getElementById(id)]));

const shapes = {
  jump: { name: "Alçak duvar", past: "alçak bir duvardı", move: "zıplamaktı", color: "#bf8bff", dark: "#2f1748", width: 44 },
  slide: { name: "Sarkan engel", past: "sarkan bir bloktu", move: "kaymaktı", color: "#ff83cd", dark: "#421a37", width: 55 },
  dash: { name: "Geniş boşluk", past: "geniş bir boşluktu", move: "atılmaktı", color: "#70e6eb", dark: "#193644", width: 94 },
  back: { name: "Sallanan gülle", past: "sallanan bir gülleydi", move: "geri sıçramaktı", color: "#ffb35c", dark: "#46290f", width: 60 }
};
const commands = {
  Space: "jump", ArrowUp: "jump", KeyW: "jump",
  ArrowDown: "slide", KeyS: "slide",
  ArrowRight: "dash", KeyD: "dash",
  ArrowLeft: "back", KeyA: "back"
};
const moveButtons = Object.fromEntries(
  [...document.querySelectorAll("[data-move]")].map((button) => [button.dataset.move, button])
);
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const standalone = navigator.standalone === true ||
  matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
const ctx = ui.track.getContext("2d");
const accent = "#dbff55";
const baseSpeed = 328;
/*
  Aşamalar: ilk 10 engel tekli, sonraki 10 ikili, sonrası üçlüdür.
  Çoklu engelin parçaları arka arkaya gelir; sıradaki engelde hamleler aynı sırayla istenir.
  Deneme için ?asama=2 ikiliden, ?asama=3 üçlüden başlatır.
*/
const stageLength = 10;
const maxStage = 3;
const stageParam = new URLSearchParams(location.search).get("asama");
const firstStage = /^[123]$/.test(stageParam ?? "") ? Number(stageParam) : 1;
const groupNames = [null, "engel", "ikili", "üçlü"];
const comboGap = 210;
const firstHint = firstStage === 1
  ? "İlk engel otomatik geçilir. Hamlesini hatırla."
  : "İlk " + groupNames[firstStage] + " otomatik geçilir. Hamleleri sırasıyla hatırla.";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value) => String(value).padStart(4, "0");
const bestKey = "mindlag.best";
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
const runner = createRunner(ctx, motionPreference, savedRunner in RUNNERS ? savedRunner : "robot");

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
    back: [[0, 520, 300, .1], [.09, 300, 560, .16]],
    seed: [[0, 320, 420, .09], [.075, 490, 535, .12]],
    correct: [[0, 505, 615, .09], [.065, 690, 760, .12]],
    fail: [[0, 170, 80, .25]],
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

function setState(next) {
  state = next;
  swipe = null;
  ui.arena.dataset.state = next;
  ui.intro.hidden = next !== "ready";
  ui.cue.hidden = next !== "running" || !activeHint;
  ui.paused.hidden = next !== "paused";
  ui.result.hidden = next !== "ended";
  ui.pause.disabled = next !== "running" && next !== "paused";
  ui.pause.setAttribute("aria-label", next === "paused" ? "Devam et" : "Duraklat");
  ui.pause.title = next === "paused" ? "Devam et (Esc)" : "Duraklat (Esc)";
  ui.pause.querySelector("use").setAttribute("href", next === "paused" ? "#i-play" : "#i-pause");
}

function announce(message) {
  ui.announcement.textContent = message;
}

function pace() {
  return 1 + Math.min(run.cleared * .067, 1.45);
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
  return { jump: .46, slide: .34, dash: .3, back: .42 }[type] * moveTempo(type);
}

function part(original, distance) {
  return { original, distance, number: run.generated, chosen: null, gone: false, transformAt: 0 };
}

function randomType(except) {
  const types = Object.keys(shapes).filter((type) => type !== except);
  return types[Math.floor(Math.random() * types.length)];
}

/* Otomatik geçilen 0. engel hedef sayılmaz. */
function stageOf(number) {
  return Math.min(maxStage, firstStage + Math.floor(Math.max(0, number - 1) / stageLength));
}

function addObstacle() {
  const number = run.generated++;
  const types = [number === 0 ? "jump" : randomType(number === 1 ? "jump" : null)];
  while (types.length < stageOf(number)) types.push(randomType(types.at(-1)));
  // Önceki engelin görünen veya istenen parçaları kadar yer açılır.
  const longest = Math.max(1, ...run.obstacles.slice(-2).map((obstacle) => obstacle.types.length));
  run.tail += number === 0 ? 1260 : 745 + Math.random() * 150 + (longest - 1) * comboGap;
  run.obstacles.push({
    number, types, distance: run.tail,
    parts: types.map((type, index) => part(type, run.tail + index * comboGap)),
    commands: [], done: 0, seen: false
  });
}

function start() {
  unlockAudio();
  run = {
    time: 0, distance: 0, tail: 0, generated: 0, obstacles: [], index: 0,
    memory: null, score: 0, combo: 0, cleared: 0, initialBest: best,
    movement: null, flash: null, feedback: null, particles: [], fall: null, cheerAt: -9
  };
  runner.reset();
  for (let count = 0; count < 4; count++) addObstacle();
  activeHint = "";
  lastFrame = undefined;
  updateScore();
  setState("running");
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
    message, target, kind: type === "dash" ? "drop" : "knock",
    hitAt: null, speed: Math.max(worldSpeed(), gap / .24),
    reach: { jump: 14, slide: 12, dash: -4, back: 26 }[type] + (type === "dash" ? 0 : runner.nose)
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
    soundEffect("fail");
    burst(runnerX / scale + 12, fall.kind === "drop" ? 4 : 44, shapes[fall.target.original].color, 20);
  } else if (run.time - fall.hitAt > .85) {
    finish(fall.message);
  }
}

function finish(message) {
  ui["result-reason"].textContent = message;
  ui["result-score"].textContent = number(run.score);
  ui["result-combo"].textContent = "×" + run.combo;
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

function mark(input) {
  const button = moveButtons[input];
  button.classList.remove("is-pressed");
  clearTimeout(button.pressedTimer);
  button.classList.add("is-pressed");
  button.pressedTimer = setTimeout(() => button.classList.remove("is-pressed"), 160);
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
  mark(input);
  if (state !== "running" || !run.memory) return;
  const obstacle = run.obstacles[run.index];
  if (obstacle.commands.length >= run.memory.length) return;
  obstacle.commands.push(input);
  performCommand(obstacle);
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
  if (input !== run.memory[step]) {
    beginFall(needText(step));
    return;
  }
  target.chosen = input;
  target.transformAt = run.time;
  // Fazla parça hemen silinmez: oyuncu ezberleyebilsin diye robot varmadan az önce kaybolur.
  if (step === run.memory.length - 1) {
    for (const extra of obstacle.parts.slice(step + 1)) extra.spare = true;
  }
  run.flash = { at: run.time, color: shapes[input].color };
  animateMove(input, seconds);
}

function beginSwipe(event) {
  if (state !== "running" || event.pointerType !== "touch" || !event.isPrimary) return;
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
  while (next.parts.length < run.memory.length) {
    next.parts.push({ ...part(null, next.distance + next.parts.length * comboGap), number: next.number });
  }
  if (first) {
    run.feedback = { text: "İlk " + groupNames[needed] + " hafızada", until: run.time + .9 };
    soundEffect("seed");
  } else {
    run.combo++;
    run.cheerAt = run.time;
    run.cleared++;
    const points = 100 * needed * Math.min(5, 1 + Math.floor((run.combo - 1) / 5));
    run.score += points;
    if (run.score > best) {
      best = run.score;
      storeSetting(bestKey, best);
    }
    run.feedback = { text: [null, "Doğru hamle!  +", "İkili tamam!  +", "Üçlü tamam!  +"][needed] + points, until: run.time + .7 };
    soundEffect("correct");
    updateScore();
  }
  addObstacle();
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
  if (obstacle.number === 0 && !opening.chosen && remaining(opening) < moveLead(opening.original)) {
    opening.chosen = opening.original;
    opening.transformAt = run.time;
    animateMove(opening.chosen, remaining(opening));
  }
  if (remaining(obstacle.parts[obstacle.done]) <= 0) {
    passPart(obstacle);
    if (state !== "running") return;
    obstacle = run.obstacles[run.index];
  }
  if (run.memory) performCommand(obstacle);
  for (const item of run.obstacles.flatMap((entry) => entry.parts)) {
    if (!item.spare || item.gone || remaining(item) > .2) continue;
    item.gone = true;
    item.transformAt = run.time;
  }
  if (state !== "running") return;
  if (run.index > 1 && run.obstacles[0].distance + (maxStage - 1) * comboGap < run.distance - 260) {
    run.obstacles.shift();
    run.index--;
  }
  hint(!run.memory ? firstHint : run.feedback?.until > run.time ? run.feedback.text : "");
  run.particles = run.particles.filter((particle) => run.time - particle.at < particle.duration);
}

function fitCanvas() {
  const rect = ui.track.getBoundingClientRect();
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  width = rect.width;
  height = rect.height;
  scale = clamp(Math.min(width / 850, height / 390), .51, 1.14);
  floorY = height * (height < 335 ? .82 : .81);
  runnerX = width * (width < 560 ? .21 : .185);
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

function drawTrack(from, to, scroll) {
  if (to <= from) return;
  const h = (height - floorY) / scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(from, 0, to - from, h);
  ctx.clip();
  const face = ctx.createLinearGradient(0, 0, 0, h);
  face.addColorStop(0, "#2c1946");
  face.addColorStop(.24, "#1d112e");
  face.addColorStop(1, "#100b19");
  rectangle(from, 0, to - from, h, face);
  rectangle(from, 0, to - from, 1.5, "#a976ea");
  rectangle(from, 2, to - from, 3, "#5b3b84");
  rectangle(from, 14, to - from, 1, "#68458d66");
  rectangle(from, 22, to - from, 5, "#110b1e");
  rectangle(from, 45, to - from, 1, "#50336855");
  const pitch = 118;
  for (let x = Math.floor((from + scroll) / pitch) * pitch - scroll; x < to; x += pitch) {
    rectangle(x, 5, 2, 15, "#140c22");
    rectangle(x + 10, 10, 26, 2, "#965ac778");
    rectangle(x + 39, 10, 5, 2, "#8153b67a");
    rectangle(x + 66, 36, 31, 3, "#54347377");
    line(x + 103, 27, x + 94, 47, "#70499b50");
  }
  ctx.restore();
}

function drawAtmosphere(time) {
  for (let index = 0; index < 32; index++) {
    const seed = (index * 349 + 67) % 991;
    const shift = motionPreference.matches ? 0 : time * (9 + index % 5);
    const x = ((seed / 991 * width - shift) % width + width) % width;
    const y = 16 + ((index * 97) % 269) / 269 * (floorY - 24);
    const color = index % 4 === 0 ? "#c898ff61" : "#a575e846";
    rectangle(x, y, index % 7 === 0 ? 4 : 1.5, 1, color);
  }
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

function drawObstacle(type, x, opacity = 1, angle = 0) {
  const { color, dark, width: w } = shapes[type];
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, 0);
  if (type === "jump") {
    inkPanel(0, -40, w, 41, [8, 8, 2, 2], color, dark);
    drawArrow(w / 2, -20, type, color);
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
    rectangle(particle.x + particle.vx * age, particle.y + particle.vy * age + age ** 2 * 185, particle.size, particle.size, particle.color);
  }
  ctx.globalAlpha = 1;
}

function draw() {
  if (!width || !height) return;
  ctx.clearRect(0, 0, width, height);
  const time = run?.time ?? idleTime;
  drawAtmosphere(time);
  const worldWidth = width / scale;
  const x = runnerX / scale;
  const display = state === "ready" ? [
    { x: worldWidth * .54, original: "jump" },
    { x: worldWidth * .665, original: "back" },
    { x: worldWidth * .775, original: "slide" },
    { x: worldWidth * .875, original: "dash" }
  ] : run.obstacles
    .flatMap((obstacle) => obstacle.parts)
    .filter((item) => item.original || item.chosen)
    .map((item) => ({ ...item, x: x + item.distance - run.distance }))
    .filter((obstacle) => obstacle.x > -130 && obstacle.x < worldWidth + 36);
  ctx.save();
  ctx.translate(0, floorY);
  ctx.scale(scale, scale);
  let groundStart = 0;
  for (const obstacle of display) {
    const type = obstacle.gone ? null : obstacle.chosen ?? obstacle.original;
    if (type !== "dash") continue;
    drawTrack(groundStart, obstacle.x, run?.distance ?? 0);
    groundStart = Math.max(groundStart, obstacle.x + shapes.dash.width);
  }
  drawTrack(groundStart, worldWidth, run?.distance ?? 0);
  for (const obstacle of display) {
    if ((obstacle.chosen || obstacle.gone) && !motionPreference.matches) {
      const morph = clamp((run.time - obstacle.transformAt) / (.16 * moveTempo("jump")), 0, 1);
      if (morph < 1) {
        if (obstacle.original && obstacle.original !== "dash") drawObstacle(obstacle.original, obstacle.x, 1 - morph, obstacleAngle(obstacle, time));
        line(obstacle.x - 12, -8 - morph * 91, obstacle.x + 91, -8 - morph * 91, "#e3ff8d", ink.line);
      }
    }
    if (!obstacle.gone) drawObstacle(obstacle.chosen ?? obstacle.original, obstacle.x, 1, obstacleAngle(obstacle, time));
  }
  runner.draw(x, run?.movement, time);
  if (run) drawParticles();
  ctx.restore();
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
ui.retry.addEventListener("click", start);
ui["pause-restart"].addEventListener("click", start);
ui.resume.addEventListener("click", togglePause);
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
ui["help-footer"].addEventListener("click", openInstructions);
ui.sound.addEventListener("click", () => {
  sound = !sound;
  storeSetting(soundKey, sound);
  updateSoundButton();
  unlockAudio();
});
for (const [move, button] of Object.entries(moveButtons)) {
  button.addEventListener("click", () => enterMove(move));
}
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
    if (!event.repeat) start();
  } else if (code === "KeyR" && state !== "ready") {
    event.preventDefault();
    if (!event.repeat) start();
  } else if (code === "Escape" && (state === "running" || state === "paused")) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (commands[code] && state === "running") {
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
animateRunner(0);
new ResizeObserver(fitCanvas).observe(ui.track);
requestAnimationFrame(frame);
