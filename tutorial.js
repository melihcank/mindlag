"use strict";

/*
  "Nasıl oynanır?": robot kuralı masaüstünde konuşarak ve oynayarak anlatır.
  Sahneler bir üreteç (generator) içinde sırayla akar; her karede geçen süreyi alır.
  game.js'teki ortak işlevleri (run, part, animateMove...) kullanır, o yüzden ondan önce yüklenir
  ama ancak oyun başladıktan sonra çağrılır.
*/
const guide = (() => {
  const el = (id) => document.getElementById(id);
  const box = el("guide-balloon"), text = el("guide-text"), tail = el("guide-tail");
  const keys = el("guide-keys"), skip = el("guide-skip");
  const doneKey = "mindlag.guide";
  const WALK = 150, RUN = 328;
  const SPOT = 164; // balonun zeminden yüksekliği; engellerin üstünde kalır
  const COPY = { w: 150, h: 200, x: 75, y: 160 };
  const coarse = matchMedia("(pointer: coarse)");

  const view = { moving: false, pace: 1, mood: null, sink: 0, frozen: false, shakeAt: -9 };
  let story, copies = [], line = "", typed = 0, tapped = false, waiting = false, command = null;
  let demo = null, hurry = false; // gösterilen hamleyi oyuncu da yaparsa robot beklemeden uygular

  /* ---------- Balon ---------- */
  function show(words) {
    line = words;
    typed = motionPreference.matches ? words.length : 0;
    text.textContent = words;       // ölçü hep tam metne göre
    box.hidden = false;
    paintText();
    place();
    announce(words);
  }

  function paintText() {
    const cut = Math.floor(typed);
    if (cut >= line.length) text.textContent = line;
    else {
      const rest = document.createElement("span");
      rest.className = "untyped";
      rest.textContent = line.slice(cut);
      text.replaceChildren(line.slice(0, cut), rest);
    }
    box.classList.toggle("is-complete", cut >= line.length && !waiting);
  }

  function hide() {
    box.hidden = true;
    line = "";
  }

  function place() {
    if (box.hidden) return;
    const w = box.offsetWidth;
    const left = clamp(runnerX - w * .38, 14, Math.max(14, width - w - 14));
    box.style.left = left + "px";
    box.style.bottom = height - floorY + SPOT * scale + "px";
    tail.style.left = clamp(runnerX - left - 11, 8, w - 34) + "px";
    tail.style.height = (SPOT - 92) * scale + 2 + "px";
  }

  /* ---------- Küçük sahne araçları ---------- */
  function* wait(seconds) {
    while (seconds > 0) seconds -= yield;
  }

  function* say(words, mood = "talk") {
    show(words);
    view.mood = mood;
    tapped = hurry = false;
    while (typed < line.length && !tapped && !hurry) yield;
    typed = line.length;
    paintText();
    tapped = false;
    let left = 1.3 + words.length * .032;
    while (left > 0 && !tapped && !hurry) left -= yield;
    hide();
    view.mood = null;
    yield* wait(.3);
  }

  function advance(delta, speed = RUN) {
    run.distance += speed * delta;
  }

  function* travel(to, speed = RUN) {
    view.moving = true;
    view.pace = speed === WALK ? -1.4 : 1;
    while (run.distance < to) {
      advance(yield, speed);
      if (run.distance > to) run.distance = to;
    }
    view.moving = false;
  }

  /* Robot engele varırken hamleyi yapar; engel oyundaki gibi o hamlenin engeline dönüşür. */
  function* perform(item, type, along) {
    view.moving = true;
    view.pace = 1;
    while (remaining(item) > moveLead(type)) advance(yield);
    item.chosen = type;
    item.transformAt = run.time;
    scatter(item);
    run.flash = { at: run.time, color: shapes[type].color };
    animateMove(type, remaining(item));
    while (run.time < run.movement.end || run.distance < item.distance + shapes[type].width + 20) {
      advance(yield);
      along?.();
    }
    view.moving = false;
  }

  /* Donmuş kopya: robotun o anki hali masaüstünde kalır. */
  function leaveCopy() {
    const image = runner.bake(scale * Math.min(2, window.devicePixelRatio || 1), COPY);
    if (image) copies.push({ image, distance: run.distance, fadeAt: null });
  }

  function fadeCopies() {
    for (const copy of copies) copy.fadeAt ??= run.time;
  }

  function expect(on) {
    waiting = on;
    command = null;
    keys.hidden = !on;
    paintText();
  }

  function wrong() {
    view.shakeAt = run.time;
    navigator.vibrate?.(50);
    soundEffect("fail");
  }

  const key = (onKeyboard, onTouch) => (coarse.matches ? onTouch : onKeyboard);

  /* Engellerin cümle içindeki halleri */
  const WORDS = {
    jump: { passed: "the gap", at: "the gap", deed: "jump", show: "If there’s a gap, I jump over it", key: ["up arrow", "swipe up"] },
    slide: { passed: "the menu", at: "the menu", deed: "slide", show: "I slide under a dropdown menu", key: ["down arrow", "swipe down"] },
    dash: { passed: "the wall", at: "the wall", deed: "break through", show: "I break through a firewall", key: ["right arrow", "swipe right"] },
    back: { passed: "the hourglass", at: "the hourglass", deed: "hop back", show: "I hop back from an hourglass", key: ["left arrow", "swipe left"] }
  };
  const keyOf = (type) => key(...WORDS[type].key);

  /* Engel ekranın sağ dışından gelir; en az "ahead" kadar ileride durur. */
  function add(type, ahead = 0) {
    run.obstacles = run.obstacles.filter((obstacle) => obstacle.distance > run.distance - 1200);
    const at = Math.max(run.distance + ahead, run.distance + (width - runnerX) / scale + 60);
    const item = part(type, at);
    run.obstacles.push({ number: 1, types: [type], distance: at, parts: [item], commands: [], done: 0, seen: true });
    return item;
  }

  /* ---------- Sahneler ---------- */
  function* scenes() {
    // 1. Tanışma: MENÜ düğmesinin arkasından bakar, saklanır, sonra çıkar
    view.sink = 78;
    view.mood = "peek";
    yield* wait(1);
    yield* sink(78, 38, .6);
    yield* wait(1.5);
    yield* sink(38, 78, .25);
    yield* wait(.6);
    yield* sink(78, 34, .5);
    yield* wait(.9);
    soundEffect("jump");
    view.mood = "cheer";
    yield* sink(34, 0, .55, 46);
    yield* wait(.3);
    yield* say("Hi! I live inside this computer.", "wave");
    yield* say("But something’s been off lately...", "think");

    // 2. Sorun: ekran takıla takıla yürür, arkasında kopyaları kalır
    yield* travel(run.distance + 90, WALK);
    for (let hitch = 0; hitch < 4; hitch++) {
      yield* travel(run.distance + 56, WALK);
      view.moving = true;
      leaveCopy();
      view.frozen = true;
      yield* wait(.35 + hitch * .12);
      view.frozen = false;
      view.shakeAt = run.time;
      run.distance += 22;
    }
    yield* travel(run.distance + 40, WALK);
    yield* act("think", 1);
    yield* say("Look, my copies are trailing behind me.", "point");
    yield* say("Here’s the problem: this computer lags.", "think");
    yield* say("It’s always one obstacle behind.");
    fadeCopies();
    yield* wait(.5);

    // 3. Hamleler: her engelin kendi hareketi
    yield* say("First, let me show you my moves.");
    for (const type of ["jump", "slide", "back", "dash"]) {
      const item = add(type);
      yield* travel(item.distance - 215);
      demo = type;
      yield* say(WORDS[type].show + ": " + keyOf(type) + ".", "show");
      demo = null;
      yield* perform(item, type);
      yield* travel(run.distance + 30);
    }
    cheer();
    yield* say("But when the computer lags, things change.", "think");

    /*
      4. Kural: robot menünün önünde, kopyası (bilgisayar) boşluğun önünde.
      Kopya hamleden önce, robotun duracağı yerin tam bir engel gerisinde bırakılır:
      havada kalsa yarım engel geride görünürdü.
    */
    // Robot ile kopyası arası tam bir engel aralığıdır; ikisi de ekrana sığsın diye aralık kısa tutulur.
    const STAND = 100;   // robotun engelin önünde durduğu mesafe
    const SPACING = 300; // zıplayış en çok ~190 birim taşır; robot duracağı yeri geçmez
    const gap = add("jump");
    const menu = add("slide", gap.distance + SPACING - run.distance);
    // Üçü birlikte eklenir; sonradan eklenen engel ekran dışına itilir ve aralık bozulurdu.
    const wall = add("dash", menu.distance + SPACING - run.distance);
    yield* travel(gap.distance - STAND);
    yield* wait(.35);
    leaveCopy();
    yield* perform(gap, "jump");
    yield* travel(menu.distance - STAND);
    yield* wait(.4);
    yield* say("I’m here, right in front of the menu.", "show");
    yield* say("But the computer is still one obstacle behind, at the gap!", "point");
    yield* say("So it wants the gap’s move from me.");
    yield* say("So here I don’t slide. I jump!");
    fadeCopies();
    leaveCopy();
    yield* perform(menu, "jump");
    yield* travel(run.distance + 20);
    cheer();
    yield* say("See? At the menu I did the gap’s move: I jumped!", "cheer");

    // 5. İkinci örnek
    yield* travel(Math.max(run.distance, wall.distance - STAND));
    yield* say("Now I’m at the wall, and the computer is at the menu.", "point");
    yield* say("What was the menu’s move? Slide!", "think");
    fadeCopies();
    yield* perform(wall, "slide");
    yield* travel(run.distance + 20);
    cheer();
    yield* say("The rule never changes: not the one in front, the one before.");

    // 6. Sıra sende: dünya durur ve bekler
    yield* say("Your turn. No rush, I’ll wait for you.");
    const glass = add("back");
    yield* travel(glass.distance - 215);
    yield* ask(glass, "dash", "We just passed the wall. Which move now?");
    yield* perform(glass, "dash");
    yield* travel(run.distance + 30);
    cheer();
    yield* say("Great! You did the wall’s move.", "cheer");
    const second = add("jump");
    yield* travel(second.distance - 215);
    yield* ask(second, "back", "There’s a gap ahead. But what was the obstacle before?");
    yield* perform(second, "back");
    yield* travel(run.distance + 30);
    cheer();
    yield* say("That’s it! The one before was the hourglass.", "cheer");

    // 7. Dünya durmaz
    yield* say("Now we keep going. You can give a command as soon as you clear an obstacle.");
    const third = add("slide", 1000);
    yield* runThrough(third, "jump", "We cleared the gap, the menu is next.");
    cheer();
    const fourth = add("dash", 1000);
    yield* runThrough(fourth, "slide", "Nice! We cleared the menu. One more.");
    cheer();

    // 8. Bitiş
    yield* travel(run.distance + 60);
    yield* say("In a real run you have three lives, and we’ll keep speeding up.");
    yield* say("You’ve got it. Let’s run!", "cheer");
    start();
  }

  function* act(mood, seconds) {
    view.mood = mood;
    yield* wait(seconds);
  }

  function* sink(from, to, seconds, hop = 0) {
    for (let t = 0; t < 1;) {
      t = Math.min(1, t + (yield) / seconds);
      view.sink = from + (to - from) * t * t * (3 - 2 * t) - Math.sin(t * Math.PI) * hop;
    }
    view.sink = to;
  }

  function cheer() {
    run.cheerAt = run.time;
    soundEffect("correct");
    burst(runnerX / scale + 9, 36, accent, 14);
  }

  /* İlk yanlışta sebep, ikincisinde tuş söylenir. "expected" aynı zamanda önceki engelin türüdür. */
  function correction(item, expected, given, misses) {
    const { passed, at, deed } = WORDS[expected];
    if (misses > 1) return "For " + at + ", " + deed + ": " + keyOf(expected) + ".";
    if (given === item.original) return "That’s the move for the one in front. The computer is still at the obstacle before!";
    return "Not that one. We just passed " + passed + ", do its move.";
  }

  function* ask(item, expected, question) {
    let misses = 0;
    view.mood = "talk";
    show(question);
    expect(true);
    for (;;) {
      while (!command) yield;
      const given = command;
      command = null;
      if (given === expected) break;
      wrong();
      show(correction(item, expected, given, ++misses));
      view.mood = "dizzy";
      yield* wait(1.2);
      command = null;
      view.mood = "point";
    }
    expect(false);
    hide();
    view.mood = null;
  }

  function* runThrough(item, expected, words) {
    const home = run.distance;
    let misses = 0;
    show(words);
    expect(true);
    for (;;) {
      view.moving = true;
      view.pace = 1;
      let given = null;
      while (!given && item.distance - run.distance > 110) {
        advance(yield);
        given = command;
      }
      if (given === expected) break;
      expect(false);
      view.moving = false;
      wrong();
      misses++;
      yield* say(given ? correction(item, expected, given, misses) : "Too late! Give the command before you reach the obstacle.", "dizzy");
      // Sahne başa sarılır.
      const from = run.distance;
      view.moving = true;
      for (let t = 0; t < 1;) {
        t = Math.min(1, t + (yield) / .9);
        run.distance = from + (home - from) * t * t * (3 - 2 * t);
      }
      view.moving = false;
      yield* wait(.4);
      show(misses > 1 ? correction(item, expected, null, misses) : "Let’s try again. We just passed " + WORDS[expected].passed + ".");
      expect(true);
    }
    expect(false);
    hide();
    yield* perform(item, expected);
  }

  /* ---------- Oyuna bağlanan uçlar ---------- */
  function begin() {
    unlockAudio();
    const share = guide.share();
    run = {
      time: 0, distance: 54 - width * share / scale, tail: 0, generated: 1, obstacles: [], index: 0,
      memory: null, score: 0, combo: 0, cleared: 0, stageCleared: 0, pace: 1, initialBest: bests[1],
      movement: null, flash: null, feedback: null, particles: [], fall: null, cheerAt: -9,
      bestCombo: 0, lives: maxLives, seedHint: "", blinkUntil: -1
    };
    Object.assign(view, { moving: false, pace: 1, mood: "peek", sink: 78, frozen: false, shakeAt: -9 });
    copies = [];
    command = demo = null;
    waiting = false;
    keys.hidden = true;
    hide();
    runner.reset();
    activeHint = "";
    lastFrame = undefined;
    setState("guide");
    screenEffect("on");
    ui.arena.focus({ preventScroll: true });
    story = scenes();
    story.next();
  }

  function step(delta) {
    if (!view.frozen) run.time += delta;
    run.particles = run.particles.filter((particle) => run.time - particle.at < particle.duration);
    copies = copies.filter((copy) => copy.fadeAt === null || run.time - copy.fadeAt < .5);
    breakWalls();
    if (line && typed < line.length) {
      const before = Math.floor(typed);
      // Cümle sonlarında kısa bir nefes verir.
      const breath = /[.!?:,]/.test(line[before - 1] ?? "");
      typed = Math.min(line.length, typed + delta * (breath ? 4 : 27));
      if (Math.floor(typed / 3) !== Math.floor(before / 3)) soundEffect("talk");
      paintText();
    }
    story.next(delta);
    if (state === "guide") place();
  }

  function drawCopies(x) {
    for (const copy of copies) {
      const fade = copy.fadeAt === null ? 1 : 1 - (run.time - copy.fadeAt) / .5;
      ctx.globalAlpha = .62 * clamp(fade, 0, 1);
      ctx.drawImage(copy.image, x + copy.distance - run.distance - COPY.x, -COPY.y, COPY.w, COPY.h);
    }
    ctx.globalAlpha = 1;
  }

  /* Yalnızca sıra oyuncudayken hamle sayılır. */
  function input(type) {
    if (demo === type) hurry = true;
    if (!waiting || command) return;
    command = type;
    burst(runnerX / scale - 4, 66, "#ffffff", 5);
  }

  function tap() {
    if (waiting) {
      typed = line.length;
      paintText();
    } else tapped = true;
  }

  function markDone() {
    storeSetting(doneKey, "1");
  }

  function leave() {
    markDone();
    run = undefined;
    runner.reset();
    setState("ready");
    animateRunner(0);
    draw();
  }

  return {
    view, begin, step, drawCopies, input, tap, leave, markDone, skip,
    // Robot ekranın biraz solunda durur; arkasında bir engel geride kalan kopyasına da yer kalır.
    share: () => (width < 560 ? .46 : .44),
    seen: () => readSetting(doneKey) !== null || bests.some((score) => score > 0),
    waiting: () => waiting
  };
})();
