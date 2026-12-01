"use strict";

const ui = Object.fromEntries([
  "arena", "track", "intro", "best", "score", "combo", "speed", "sound", "help",
  "help-footer", "start", "pause", "fullscreen", "paused", "resume", "pause-restart", "result",
  "result-reason", "result-score", "result-combo", "new-record", "retry",
  "cue", "cue-text", "timing", "timing-fill", "instructions", "announcement"
].map((id) => [id, document.getElementById(id)]));

const shapes = {
  jump: { name: "Alçak duvar", past: "alçak bir duvardı", move: "zıplamaktı", color: "#bf8bff", dark: "#2f1748", width: 44 },
  slide: { name: "Sarkan engel", past: "sarkan bir bloktu", move: "kaymaktı", color: "#ff83cd", dark: "#421a37", width: 55 },
  dash: { name: "Geniş boşluk", past: "geniş bir boşluktu", move: "atılmaktı", color: "#70e6eb", dark: "#193644", width: 94 }
};
const commands = {
  Space: "jump", ArrowUp: "jump", KeyW: "jump",
  ArrowDown: "slide", KeyS: "slide",
  ArrowRight: "dash", KeyD: "dash"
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
const firstHint = "İlk engel otomatik geçilir. Hamlesini hatırla.";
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
  ui.cue.hidden = next !== "running";
  ui.paused.hidden = next !== "paused";
  ui.result.hidden = next !== "ended";
  ui.pause.disabled = next === "ready" || next === "ended";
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

function windowDuration() {
  return Math.max(.49, .76 - run.cleared * .014);
}

function remaining(obstacle) {
  return (obstacle.distance - run.distance) / (baseSpeed * pace());
}

function addObstacle() {
  const number = run.generated++;
  let original = "jump";
  if (number === 1) {
    original = Math.random() < .5 ? "slide" : "dash";
  } else if (number > 1) {
    const types = Object.keys(shapes);
    original = types[Math.floor(Math.random() * types.length)];
  }
  run.tail += number === 0 ? 1260 : 745 + Math.random() * 150;
  run.obstacles.push({
    number, original, distance: run.tail,
    chosen: null, transformAt: 0, passed: false, seen: false
  });
}

function start() {
  unlockAudio();
  run = {
    time: 0, distance: 0, tail: 0, generated: 0, obstacles: [], index: 0,
    memory: null, score: 0, combo: 0, cleared: 0, initialBest: best,
    movement: null, flash: null, feedback: null, particles: []
  };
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

function finish(message) {
  soundEffect("fail");
  ui["result-reason"].textContent = message;
  ui["result-score"].textContent = number(run.score);
  ui["result-combo"].textContent = "×" + run.combo;
  ui["new-record"].hidden = run.score <= run.initialBest;
  setState("ended");
  announce("Koşu bitti. " + message);
  ui.retry.focus({ preventScroll: true });
}

function hint(message, active = false, fraction = 0) {
  if (activeHint !== message) {
    activeHint = message;
    ui["cue-text"].textContent = message;
    if (active) announce(message);
  }
  ui.cue.dataset.active = String(active);
  ui.timing.hidden = !active;
  if (active) ui["timing-fill"].style.transform = "scaleX(" + clamp(fraction, 0, 1) + ")";
}

function mark(input) {
  const button = moveButtons[input];
  button.classList.remove("is-pressed");
  clearTimeout(button.pressedTimer);
  button.classList.add("is-pressed");
  button.pressedTimer = setTimeout(() => button.classList.remove("is-pressed"), 160);
}

function animateMove(type, secondsToPass) {
  run.movement = { type, at: run.time, duration: clamp(secondsToPass + .35, .53, 1.04) };
  soundEffect(type);
  burst(runnerX / scale, 25, shapes[type].color, 9);
}

function enterMove(input) {
  mark(input);
  if (state !== "running") return;
  const obstacle = run.obstacles[run.index];
  if (!run.memory || obstacle.chosen) return;
  const seconds = remaining(obstacle);
  if (seconds > windowDuration()) {
    run.feedback = { text: "Biraz erken. “Şimdi!” işaretini bekle.", until: run.time + .6 };
    return;
  }
  if (input !== run.memory) {
    const expected = shapes[run.memory];
    finish("Önceki engel " + expected.past + ". Gerekli hamle " + expected.move + ".");
    return;
  }
  obstacle.chosen = input;
  obstacle.transformAt = run.time;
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
    if (dx > 0) enterMove("dash");
  } else {
    enterMove(dy < 0 ? "jump" : "slide");
  }
}

function clearSwipe(event) {
  if (event.pointerId === swipe?.id) swipe = null;
}

function passObstacle(obstacle) {
  const first = run.memory === null;
  if (!first && !obstacle.chosen) {
    finish("Hamle penceresi kapandı. Gerekli hamle " + shapes[run.memory].move + ".");
    return;
  }
  obstacle.passed = true;
  run.memory = obstacle.original;
  run.index++;
  if (first) {
    run.feedback = { text: "İlk engel hafızada", until: run.time + .92 };
    soundEffect("seed");
  } else {
    run.combo++;
    run.cleared++;
    const multiplier = Math.min(5, 1 + Math.floor((run.combo - 1) / 5));
    run.score += 100 * multiplier;
    if (run.score > best) {
      best = run.score;
      storeSetting(bestKey, best);
    }
    run.feedback = { text: "Doğru hamle!  +" + (100 * multiplier), until: run.time + .7 };
    soundEffect("correct");
    updateScore();
  }
  burst(runnerX / scale + 9, 36, accent, 12);
  addObstacle();
}

function step(delta) {
  run.time += delta;
  run.distance += baseSpeed * pace() * delta;
  let obstacle = run.obstacles[run.index];
  let seconds = remaining(obstacle);
  if (!obstacle.seen && obstacle.distance - run.distance < (width - runnerX - 35 * scale) / scale) {
    obstacle.seen = true;
    announce("Yaklaşan engel: " + shapes[obstacle.original].name);
  }
  if (obstacle.number === 0 && !obstacle.chosen && seconds < .32) {
    obstacle.chosen = obstacle.original;
    obstacle.transformAt = run.time;
    animateMove(obstacle.chosen, .32);
  }
  if (seconds <= 0) {
    passObstacle(obstacle);
    if (state !== "running") return;
    obstacle = run.obstacles[run.index];
    seconds = remaining(obstacle);
  }
  if (run.index > 1 && run.obstacles[0].distance < run.distance - 260) {
    run.obstacles.shift();
    run.index--;
  }
  const window = windowDuration();
  if (!run.memory) {
    hint(firstHint);
  } else if (obstacle.chosen) {
    hint("Engel dönüşüyor");
  } else if (seconds <= window) {
    const shape = shapes[obstacle.original];
    const center = runnerX + (obstacle.distance - run.distance + shape.width / 2) * scale;
    const top = obstacle.original === "slide" ? 153 : 66;
    ui.cue.style.setProperty("--cue-x", clamp(center, 47, width - 47) + "px");
    ui.cue.style.setProperty("--cue-y", Math.max(9, floorY - top * scale - 40) + "px");
    hint("Şimdi!", true, seconds / window);
  } else if (run.feedback?.until > run.time) {
    hint(run.feedback.text);
  } else {
    hint("Önceki hamleyi hatırla");
  }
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

function polygon(points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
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

function drawArrow(x, y, type, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate({ jump: 0, slide: Math.PI, dash: Math.PI / 2 }[type]);
  line(0, 5, 0, -6, color, 1.65);
  line(-4, -2, 0, -6, color, 1.65);
  line(0, -6, 4, -2, color, 1.65);
  ctx.restore();
}

function drawObstacle(type, x, opacity = 1, bright = false) {
  const { color, dark, width: w } = shapes[type];
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, 0);
  if (type === "jump") {
    polygon([[0, 0], [0, -32], [7, -40], [w - 7, -40], [w, -34], [w, 0]], dark);
    line(0, 0, 0, -32, color, 1.5);
    line(0, -32, 7, -40, color, 1.5);
    line(7, -40, w - 7, -40, color, 2.2);
    line(w - 7, -40, w, -34, color, 1.5);
    line(w, -34, w, 0, color, 1.5);
    rectangle(4, -5, w - 8, 4, color + "56");
    drawArrow(w / 2, -22, type, color);
  } else if (type === "slide") {
    const beam = -139;
    polygon([[-14, beam], [w + 15, beam], [w + 15, beam + 5], [-14, beam + 5]], color + "a4");
    rectangle(7, beam + 5, 3, 50, color + "8c");
    rectangle(w - 11, beam + 5, 3, 50, color + "8c");
    polygon([[0, -83], [w, -83], [w, -34], [w - 7, -28], [7, -28], [0, -34]], dark);
    line(0, -83, w, -83, color, 1.5);
    line(0, -83, 0, -34, color, 1.5);
    line(w, -83, w, -34, color, 1.5);
    line(0, -34, 7, -28, color, 1.5);
    line(7, -28, w - 7, -28, color, 2.4);
    line(w - 7, -28, w, -34, color, 1.5);
    rectangle(5, -78, w - 10, 4, color + "48");
    drawArrow(w / 2, -56, type, color);
  } else {
    const well = ctx.createLinearGradient(0, 0, 0, 75);
    well.addColorStop(0, "#1e2639");
    well.addColorStop(1, "#0c0b17");
    rectangle(1, 1, w - 2, (height - floorY) / scale, well);
    line(0, 0, 0, 29, color, 2);
    line(w, 0, w, 29, color, 2);
    line(-9, 0, 0, 0, color, 2.5);
    line(w, 0, w + 9, 0, color, 2.5);
    for (let stripe = 12; stripe < w - 10; stripe += 8) rectangle(stripe, 16, 3, 1, color + "5c");
    drawArrow(w / 2, -14, type, color);
  }
  if (bright) {
    const top = type === "slide" ? -101 : -57;
    line(-5, top, 5, top, accent, 1.5);
    line(-5, top, -5, top + 7, accent, 1.5);
    line(w + 5, top, w - 5, top, accent, 1.5);
    line(w + 5, top, w + 5, top + 7, accent, 1.5);
  }
  ctx.restore();
}

function drawLimb(points, color, thickness) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = "square";
  ctx.lineJoin = "bevel";
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.stroke();
}

function drawRunner(x, time, movement, running, trail = false) {
  const progress = movement ? clamp((time - movement.at) / movement.duration, 0, 1) : 1;
  const active = progress < 1 ? movement.type : null;
  const curve = Math.sin(progress * Math.PI) ** .72;
  const stride = running && !motionPreference.matches ? Math.sin(time * 15.5) : .65;
  const isSlide = active === "slide";
  const isJump = active === "jump";
  const isDash = active === "dash";
  const offset = isDash ? curve * 43 : isSlide ? curve * 11 : isJump ? curve * 8 : 0;
  const lift = isJump ? curve * 68 : isDash ? curve * 8 : running ? -Math.abs(stride) * 2 : 1;
  const hip = isSlide ? -28 + curve * 15 : -28;
  const flex = isSlide ? 8 + curve * 9 : isDash ? 13 : 4;
  const shadow = ctx.createRadialGradient(x + offset, 1, 1, x + offset, 1, 40);
  shadow.addColorStop(0, "#d5ff546c");
  shadow.addColorStop(1, "#d5ff5400");
  rectangle(x + offset - 40, -3, 80, 8, shadow);
  ctx.save();
  ctx.translate(x + offset, -lift);
  if (trail && !motionPreference.matches) {
    for (let i = 1; i <= 5; i++) {
      const y = -7 - i * 5 + (isJump ? 7 : 0);
      rectangle(-10 - i * 12, y, 7 + (5 - i) * 3, 1.4, i < 3 ? "#dcfa64aa" : "#d5ff543b");
    }
  }
  const backFoot = isSlide ? [-28, -2] : isJump ? [-12, -12 - curve * 14] : isDash ? [-18, -8] : [-stride * 18, -4 - Math.max(0, stride) * 11];
  const frontFoot = isSlide ? [19, -3] : isJump ? [8, -7 - curve * 9] : isDash ? [11, -6] : [stride * 18, -4 + Math.min(0, stride) * 13];
  const backKnee = isSlide ? [-10, -8] : [backFoot[0] * .64 + 4, hip + 11];
  const frontKnee = isSlide ? [12, -9] : [frontFoot[0] * .61 + 7, hip + 10];
  drawLimb([[0, hip], backKnee, backFoot], "#879b48", 5);
  drawLimb([[0, hip], frontKnee, frontFoot], "#cfeb69", 5.6);
  rectangle(backFoot[0] - 2, backFoot[1] - 1, 8, 3, "#aaad64");
  rectangle(frontFoot[0] - 2, frontFoot[1] - 1, 9, 3, "#e7ff8b");
  const shoulder = [flex, hip - (isSlide ? 8 : 15)];
  const elbow = [flex - stride * 7 - 7, hip - 3];
  const fist = [flex - stride * 9 + 1, hip - (isSlide ? 0 : 8)];
  drawLimb([shoulder, elbow, fist], "#afc553", 4.2);
  polygon([[-4, hip + 2], [-6, hip - 8], [flex - 2, shoulder[1] - 3], [flex + 5, shoulder[1] + 1], [4, hip + 2]], "#e0fa75");
  drawLimb([[flex + 2, shoulder[1] + 1], [flex + stride * 8 + 5, hip - 4], [flex + stride * 9 + 10, hip - 10]], "#e7ff90", 4.2);
  const headX = flex + 3;
  const headY = shoulder[1] - 10;
  polygon([[headX - 4, headY + 8], [headX - 4, headY - 2], [headX, headY - 5], [headX + 8, headY - 4], [headX + 11, headY + 1], [headX + 8, headY + 8]], "#e4ff84");
  rectangle(headX + 2, headY, 9, 2.7, "#273122");
  rectangle(headX + 1, headY - 4, 6, 1, "#f2ffc0");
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
    { x: worldWidth * .60, original: "jump" },
    { x: worldWidth * .745, original: "slide" },
    { x: worldWidth * (width < 525 ? .82 : .87), original: "dash" }
  ] : run.obstacles
    .map((obstacle) => ({ ...obstacle, x: x + obstacle.distance - run.distance }))
    .filter((obstacle) => obstacle.x > -130 && obstacle.x < worldWidth + 36);
  ctx.save();
  ctx.translate(0, floorY);
  ctx.scale(scale, scale);
  let groundStart = 0;
  for (const obstacle of display) {
    const type = obstacle.chosen ?? obstacle.original;
    if (type !== "dash") continue;
    drawTrack(groundStart, obstacle.x, run?.distance ?? 0);
    groundStart = Math.max(groundStart, obstacle.x + shapes.dash.width);
  }
  drawTrack(groundStart, worldWidth, run?.distance ?? 0);
  for (const obstacle of display) {
    const bright = run && state === "running" && run.memory && !obstacle.chosen &&
      obstacle.number === run.obstacles[run.index].number && remaining(obstacle) <= windowDuration();
    if (obstacle.chosen && !motionPreference.matches) {
      const morph = clamp((run.time - obstacle.transformAt) / .16, 0, 1);
      if (morph < 1) {
        if (obstacle.original !== "dash") drawObstacle(obstacle.original, obstacle.x, 1 - morph);
        line(obstacle.x - 12, -8 - morph * 91, obstacle.x + 91, -8 - morph * 91, "#e3ff8d", 2);
      }
    }
    drawObstacle(obstacle.chosen ?? obstacle.original, obstacle.x, 1, bright);
  }
  if (state !== "ready" && run.memory && !motionPreference.matches) {
    const obstacle = run.obstacles[run.index];
    if (remaining(obstacle) <= windowDuration() && !obstacle.chosen) {
      rectangle(x - 10, 3, 22, 2, accent);
    }
  }
  drawRunner(x, time, run?.movement, state !== "ready", state !== "ready");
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

function frame(timestamp) {
  const delta = lastFrame === undefined ? 0 : Math.min((timestamp - lastFrame) / 1000, .055);
  lastFrame = timestamp;
  if (state === "running") {
    step(delta);
    draw();
  } else if (state === "ready" && !motionPreference.matches) {
    idleTime += delta;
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
new ResizeObserver(fitCanvas).observe(ui.track);
requestAnimationFrame(frame);
