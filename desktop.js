"use strict";

/*
  "Donan bilgisayar" teması: 90'lardan kalma hayali bir masaüstü.
  Bilgisayar bir engel geriden gelir, o yüzden önceki engelin hamlesini ister. Kurallar ortaktır; yalnızca görünüş değişir.
  Koordinat: y = 0 görev çubuğunun üst kenarı, yukarı eksi.
*/
const desktopShapes = {
  jump: { name: "Taskbar gap", past: "a gap in the taskbar", color: "#d9f4f2" },
  slide: { name: "Dropdown menu", past: "a dropdown menu", color: "#f4f4f0" },
  dash: { name: "Firewall", past: "a firewall", color: "#e2672f" },
  back: { name: "Hourglass", past: "a swinging hourglass", color: "#ffc933" }
};

const desktopSkin = {
  shell: "#efe6d0", shellDim: "#a99f88", body: "#17181d", bodyFar: "#101114",
  screen: "#0c1710", eye: "#62ff83", tip: "#ff4f5e", cross: "#ff5d6c", glow: "#000000", ghost: "#ffffff", trail: true
};

function createDesktopTheme(ctx, motionPreference) {
  const TASK = 46;
  const FONT = 'Tahoma, Verdana, Geneva, sans-serif';
  const G = { face: "#c4c7cb", light: "#ffffff", mid: "#868b92", dark: "#4a4f57", ink: "#0f1115", blue: "#1b3fb5", blueLight: "#4f7cf0", paper: "#ffffff" };
  // Masaüstü rengi engel boyuna göre değişir: birli camgöbeği, ikili çivit, üçlü mürdüm,
  // dörtlü ısınmış pas, beşli sönmek üzere olan simsiyah ekran.
  const WALLS = [[15, 118, 122], [70, 72, 158], [124, 44, 84], [104, 48, 24], [14, 17, 24]];
  const CODE = "01ABCDEF#$%&<>/";
  const TITLES = ["not responding", "loading 99%", "copying...", "lag.exe", "untitled.txt", "please wait"];
  const TASKS = ["notes.txt", "music", "calc", "paint", "lag.exe", "mail", "calendar"];
  const ICONS = ["Documents", "Trash", "Floppy", "Games", "Music", "Network"];
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const wall = [...WALLS[0]];
  const still = () => motionPreference.matches;

  const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

  function label(value, x, y, size, color, align = "left", weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(value, x, y);
  }

  /* Dönemin kabartmalı gri yüzeyi; dıştaki kalın siyah hat robotla bütünlük sağlar. */
  function bevel(x, y, w, h, { fill = G.face, inset = false, edge = 2, outline = 2 } = {}) {
    if (outline) rect(x - outline, y - outline, w + outline * 2, h + outline * 2, G.ink);
    rect(x, y, w, h, fill);
    const [a, b] = inset ? [G.mid, G.light] : [G.light, G.mid];
    rect(x, y, w, edge, a);
    rect(x, y, edge, h, a);
    rect(x, y + h - edge, w, edge, b);
    rect(x + w - edge, y, edge, h, b);
  }

  function frame(x, y, w, h, title, active, bar = 13) {
    bevel(x, y, w, h);
    const tone = ctx.createLinearGradient(x, 0, x + w, 0);
    tone.addColorStop(0, active ? G.blue : "#6f747c");
    tone.addColorStop(1, active ? G.blueLight : "#9aa0a8");
    rect(x + 3, y + 3, w - 6, bar, tone);
    if (title) label(title, x + 7, y + 3.5 + bar / 2, bar * .68, G.light);
    const s = bar - 4;
    bevel(x + w - s - 5, y + 5, s, s, { edge: 1.2, outline: 0 });
    ctx.strokeStyle = G.ink;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "butt";
    const cx = x + w - s / 2 - 5, cy = y + 5 + s / 2, r = s * .24;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  /* ---------- Arka plan ---------- */
  function icon(x, y, kind) {
    const ink = G.ink;
    if (kind === 1) { // çöp
      bevel(x + 4, y + 6, 20, 22, { edge: 2 });
      rect(x + 1, y + 1, 26, 4, ink);
      for (const k of [9, 14, 19]) rect(x + k, y + 10, 2, 14, G.mid);
    } else if (kind === 2) { // disket
      bevel(x + 2, y + 2, 26, 26, { fill: "#32418c" });
      rect(x + 8, y + 3, 14, 9, G.face);
      rect(x + 7, y + 17, 16, 11, G.paper);
    } else if (kind === 3) { // oyun ekranı
      bevel(x + 1, y + 2, 28, 20, {});
      rect(x + 5, y + 6, 20, 12, "#0c1710");
      rect(x + 10, y + 9, 3, 6, "#62ff83"); rect(x + 17, y + 9, 3, 6, "#62ff83");
      rect(x + 8, y + 25, 14, 3, ink);
    } else if (kind === 4) { // nota
      rect(x + 10, y + 2, 4, 20, ink); rect(x + 10, y + 2, 14, 5, ink); rect(x + 22, y + 2, 4, 16, ink);
      rect(x + 4, y + 20, 10, 7, ink); rect(x + 16, y + 16, 10, 7, ink);
    } else if (kind === 5) { // ağ
      bevel(x + 1, y + 1, 14, 11, { edge: 1.4 }); bevel(x + 16, y + 17, 14, 11, { edge: 1.4 });
      rect(x + 7, y + 13, 2, 10, ink); rect(x + 7, y + 22, 8, 2, ink);
    } else { // klasör
      rect(x, y + 4, 30, 24, ink);
      rect(x + 2, y + 2, 12, 6, "#e9c04a");
      rect(x + 2, y + 8, 26, 18, "#ffd966");
    }
  }

  function backdrop(worldWidth, skyHeight, scroll, level = 1, time = 0) {
    const target = WALLS[Math.min(WALLS.length, Math.max(1, level)) - 1];
    for (let i = 0; i < 3; i++) wall[i] += (target[i] - wall[i]) * .04;
    const [r, g, b] = wall.map(Math.round);
    rect(0, -skyHeight, worldWidth, skyHeight + TASK + 60, `rgb(${r},${g},${b})`); // boşluklarda çubuğun altında da görünür
    const move = still() ? 0 : scroll;

    ctx.fillStyle = "#ffffff0f";
    for (let y = -skyHeight + 8; y < TASK + 40; y += 18) {
      for (let x = -((move * .05) % 18) + ((Math.round((y + skyHeight) / 18) % 2) * 9); x < worldWidth; x += 18) ctx.fillRect(x, y, 2.4, 2.4);
    }

    // Donmuş pencereler: sürüklenirken arkalarında iz bırakmış gibi dururlar.
    const rows = Math.max(1, Math.floor((skyHeight - 150) / 175));
    for (let row = 0; row < rows; row++) {
      const cell = 330, drift = .08 + row * .02, shift = move * drift;
      for (let i = Math.floor(shift / cell) - 1; i * cell - shift < worldWidth + 40; i++) {
        const id = i * 3.1 + row * 41;
        if (hash(id) > .72) continue;
        const w = 112 + hash(id * 2.2) * 46, h = 66 + hash(id * 3.4) * 26;
        const x = i * cell - shift + hash(id * 5.5) * 130;
        const y = -skyHeight + 34 + row * 175 + hash(id * 7.7) * 44;
        const copies = 2 + Math.floor(hash(id * 9.1) * 4);
        for (let k = copies; k >= 0; k--) {
          ctx.globalAlpha = k === 0 ? .5 : .2;
          frame(x + k * 9, y + k * 8, w, h, k === 0 ? TITLES[Math.floor(hash(id * 4.1) * TITLES.length)] : "", false, 14);
        }
        ctx.globalAlpha = 1;
      }
    }

    const iconRows = Math.max(1, Math.floor((skyHeight - 175) / 130));
    for (let row = 0; row < iconRows; row++) {
      const cell = 210, shift = move * (.16 + row * .015);
      for (let i = Math.floor(shift / cell) - 1; i * cell - shift < worldWidth + 40; i++) {
        const id = i * 5.7 + row * 23 + 3;
        if (hash(id) > .62) continue;
        const kind = Math.floor(hash(id * 2.9) * ICONS.length);
        const x = i * cell - shift + hash(id * 3.3) * 110;
        const y = -skyHeight + 60 + row * 130 + hash(id * 6.1) * 40;
        ctx.globalAlpha = .72;
        icon(x, y, kind);
        ctx.globalAlpha = .85;
        label(ICONS[kind], x + 15, y + 40, 10, G.light, "center", 400);
        ctx.globalAlpha = 1;
      }
    }

    const clear = Math.max(40, skyHeight - 170); // engellerin bulunduğu alt bölge temiz kalır
    if (level === 4) overheat(worldWidth, skyHeight, clear, move, time);
    if (level >= 5) meltdown(worldWidth, skyHeight, clear, time);

    // Aşama ilerledikçe görüntü bozulur.
    const beat = still() ? 0 : Math.floor(time * 2.5);
    for (let k = 0; k < Math.min(level - 1, 3) * 5; k++) {
      const id = k * 7.3 + beat * 1.7;
      const y = -skyHeight + hash(id) * Math.max(40, skyHeight - 170);
      const x = hash(id * 2.1) * worldWidth;
      rect(x, y, 30 + hash(id * 3.3) * 130, 3 + hash(id * 4.7) * 6, ["#ff4fa066", "#62ffe066", "#00000066", "#ffffff55"][k % 4]);
      if (level > 2 && k % 3 === 0) {
        for (let c = 0; c < 6; c++) rect(x + (c % 3) * 14, y + 14 + Math.floor(c / 3) * 14, 14, 14, (c + Math.floor(c / 3)) % 2 ? "#ff00dcaa" : "#000000aa");
      }
    }
  }

  /* Dörtlü: bilgisayar ısınıyor. Üstten turuncu sıcaklık vurur, "Low memory" uyarıları yüzer. */
  function overheat(worldWidth, skyHeight, clear, move, time) {
    const pulse = still() ? .5 : .5 + Math.sin(time * 2.2) * .5;
    const heat = ctx.createLinearGradient(0, -skyHeight, 0, -skyHeight + clear);
    heat.addColorStop(0, `rgba(255,120,30,${.16 + pulse * .1})`);
    heat.addColorStop(1, "rgba(255,120,30,0)");
    rect(0, -skyHeight, worldWidth, clear, heat);
    // Isı dalgası: yukarı süzülen ince çizgiler.
    ctx.fillStyle = "#ffb07033";
    for (let k = 0; k < 14; k++) {
      const x = hash(k * 3.7) * worldWidth;
      const rise = still() ? 0 : (time * (18 + hash(k) * 22)) % clear;
      const y = -skyHeight + clear - rise;
      ctx.fillRect(x + Math.sin(time * 3 + k) * 4, y, 2, 16 + hash(k * 1.9) * 26);
    }
    const cell = 400, shift = move * .1;
    for (let i = Math.floor(shift / cell) - 1; i * cell - shift < worldWidth + 40; i++) {
      const id = i * 4.3 + 17;
      if (hash(id) > .8) continue;
      const w = 148, h = 64;
      const x = i * cell - shift + hash(id * 2.3) * 240;
      const y = -skyHeight + 40 + hash(id * 3.1) * Math.max(10, clear - h - 50);
      ctx.globalAlpha = .9;
      frame(x, y, w, h, "warning", true, 14);
      ctx.fillStyle = "#ffd23f";
      ctx.strokeStyle = G.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 22, y + 26); ctx.lineTo(x + 34, y + 50); ctx.lineTo(x + 10, y + 50); ctx.closePath();
      ctx.fill(); ctx.stroke();
      label("!", x + 22, y + 44, 13, G.ink, "center");
      label("Low memory", x + 44, y + 38, 11, G.ink);
      ctx.globalAlpha = 1;
    }
  }

  /* Beşli: ekran sönmek üzere. Üst bölgede yeşil kod yağar, ara ara ekran kararır. */
  function meltdown(worldWidth, skyHeight, clear, time) {
    ctx.font = `700 13px "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const column = 22;
    for (let c = 0; c * column < worldWidth; c++) {
      if (hash(c * 1.3) > .58) continue;
      const speed = 40 + hash(c * 2.7) * 80;
      const length = 5 + Math.floor(hash(c * 4.1) * 8);
      const head = (still() ? hash(c) * clear : (time * speed + hash(c * 5.9) * clear) % (clear + length * 15)) - skyHeight;
      for (let n = 0; n < length; n++) {
        const y = head - n * 15;
        if (y < -skyHeight || y > -skyHeight + clear - 14) continue;
        const glyph = CODE[Math.floor(hash(c * 7.1 + n * 3.3 + Math.floor(time * 6)) * CODE.length)];
        ctx.fillStyle = n === 0 ? "#d9ffe3" : `rgba(98,255,131,${.5 * (1 - n / length)})`;
        ctx.fillText(glyph, c * column + 11, y);
      }
    }
    // Ara ara kısa bir sönme: ekran bir an kararıp geri gelir.
    const flicker = still() ? 0 : Math.max(0, Math.sin(time * 1.3) * Math.sin(time * 7.9) - .82) * 2.4;
    if (flicker > 0) rect(0, -skyHeight, worldWidth, clear, `rgba(0,0,0,${flicker})`);
  }

  /* ---------- Görev çubuğu ve monitör çerçevesi ---------- */
  function track(from, to, depth, scroll) {
    if (to <= from) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, -4, to - from, depth + 8);
    ctx.clip();
    rect(from, TASK, to - from, depth - TASK + 4, "#aeb2b7");
    rect(from, 0, to - from, TASK, G.face);
    rect(from, -2.4, to - from, 2.8, G.ink);
    rect(from, .4, to - from, 2.6, G.light);
    const pitch = 146;
    for (let i = Math.floor((from + scroll) / pitch) - 1; i * pitch - scroll < to; i++) {
      const x = i * pitch - scroll;
      const turn = ((i % 5) + 5) % 5;
      if (turn === 0) {
        bevel(x + 6, 9, 96, 28, {});
        bevel(x + 13, 14, 22, 18, { fill: "#efe6d0", edge: 0, outline: 1.6 });
        rect(x + 16, 17, 16, 12, "#0c1710");
        rect(x + 20, 20, 2.6, 6, "#62ff83"); rect(x + 26, 20, 2.6, 6, "#62ff83");
        label("MENU", x + 43, 23.5, 14, G.ink);
      } else {
        const inset = turn === 2;
        bevel(x + 6, 9, 134, 28, { inset, outline: 0, fill: inset ? "#dfe1e4" : G.face });
        icon2(x + 14, 16, turn);
        label(TASKS[(((i % TASKS.length) + TASKS.length) % TASKS.length)], x + 36, 23.5, 12, G.ink, "left", inset ? 700 : 400);
      }
    }
    rect(from, TASK - 3, to - from, 3, G.mid);
    ctx.restore();
  }

  function icon2(x, y, turn) {
    rect(x, y, 14, 14, G.ink);
    rect(x + 2, y + 2, 10, 10, ["#ffd966", "#ffd966", "#4f7cf0", "#62c08a", "#e0688a"][turn]);
  }

  /* ---------- Çarpma: dalgalanma ve renk ayrışması ---------- */
  const copy = document.createElement("canvas");
  const tint = document.createElement("canvas");

  function shake(canvas, strength, time) {
    const { width, height } = canvas;
    for (const layer of [copy, tint]) {
      if (layer.width !== width || layer.height !== height) { layer.width = width; layer.height = height; }
    }
    const source = copy.getContext("2d");
    source.globalCompositeOperation = "copy";
    source.drawImage(canvas, 0, 0);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const slice = Math.max(3, Math.round(height / 130));
    const reach = width * .016 * strength;
    for (let y = 0; y < height; y += slice) {
      const shift = Math.sin(y * .022 + time * 46) * reach + Math.sin(y * .083 - time * 71) * reach * .4;
      ctx.drawImage(copy, 0, y, width, slice, shift, y, width, slice);
    }
    // Kırmızı bir yana, camgöbeği öbür yana kayar; toplamları asıl görüntüyü verir.
    source.drawImage(canvas, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    const paint = tint.getContext("2d");
    for (const [color, side] of [["#ff0000", -1], ["#00ffff", 1]]) {
      paint.globalCompositeOperation = "copy";
      paint.drawImage(copy, 0, 0);
      paint.globalCompositeOperation = "multiply";
      paint.fillStyle = color;
      paint.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(tint, side * width * .007 * strength, 0);
    }
    ctx.restore();
  }

  /* ---------- Engeller ---------- */
  const BRICKS = ["#e2672f", "#cf5524", "#f08a4b"];

  function brick(x, y, w, h, tone) {
    rect(x, y, w, h, tone);
    rect(x, y, w, 1.8, "#ffc08f");
    rect(x, y + h - 1.8, w, 1.8, "#9c3a14");
  }

  /* Güvenlik duvarı: menü ve pencerelerden rengiyle ayrılır, çatlağı kırılabileceğini söyler. */
  function firewall(w, height, out, grow) {
    const rows = 12, step = height / rows;
    const each = (paint) => {
      for (let row = 0; row < rows; row++) {
        const cut = row % 2 ? [0, w * .3, w * .72, w] : [0, w * .5, w];
        for (let k = 0; k < cut.length - 1; k++) {
          paint(cut[k] + 1, -height + row * step + 1, cut[k + 1] - cut[k] - 2, step - 2, BRICKS[(row + k) % 3], row);
        }
      }
    };
    if (out) {
      // Tuğlalar birbirinden ayrılıp küçülür.
      const size = 1 - out * .7;
      each((x, y, bw, bh, tone) => {
        const cx = x + bw / 2, cy = y + bh / 2;
        brick(cx + (cx - w / 2) * out * 1.3 - bw * size / 2, cy + (cy + height / 2) * out * .18 - bh * size / 2, bw * size, bh * size, tone);
      });
      return;
    }
    // Tuğlalar alttan üste dizilir; biten duvar bir an uzayıp yerine oturur.
    const laid = Math.min(1, grow) * rows;
    const top = Math.ceil(laid) * step;
    ctx.scale(1, Math.max(1, grow));
    rect(5, -top + 5, w + 2, top - 5, "#00000055");
    rect(-2.4, -top - 2.4, w + 4.8, top + 3, G.ink);
    rect(0, -top, w, top, "#5b2410");
    each((x, y, bw, bh, tone, row) => {
      const lift = Math.min(1, laid - (rows - 1 - row));
      if (lift > 0) brick(x, y - (1 - lift) * 16, bw, bh, tone);
    });
    if (grow < 1) {
      ctx.beginPath();
      ctx.rect(-4, -laid * step, w + 8, laid * step);
      ctx.clip();
    }
    // Omuz hizasında derin çatlak
    const crack = (points, size) => {
      ctx.strokeStyle = G.ink;
      ctx.lineWidth = size;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    crack([[w * .56, -92], [w * .36, -70], [w * .66, -54], [w * .4, -34], [w * .56, -14]], 4);
    crack([[w * .66, -54], [w - 4, -62]], 3);
    crack([[w * .36, -70], [4, -80]], 3);
    crack([[w * .4, -34], [4, -27]], 3);
    crack([[w * .4, -34], [w - 5, -38]], 2.4);
  }

  function rubble() {
    for (const [x, y, w, tone] of [[-6, -8, 15, 0], [12, -13, 17, 1], [16, -6, 14, 2], [36, -8, 14, 0]]) {
      rect(x - 2, y - 2, w + 4, 12, G.ink);
      brick(x, y, w, 8, BRICKS[tone]);
    }
  }

  /* Asılı engelin üstteki çubuğu ortadan iki yana açılır, kapanırken en son o gider. */
  function hanger(middle, out, grow, paint) {
    const size = out ? Math.min(1, (1 - out) * 2) : Math.min(1, grow * 2.5);
    ctx.save();
    ctx.translate(middle, 0);
    ctx.scale(size, 1);
    ctx.translate(-middle, 0);
    paint();
    ctx.restore();
  }

  function menu(w, out, grow) {
    hanger(w / 2, out, grow, () => {
      bevel(-14, -146, w + 28, 17, {});
      label("File", -8, -137, 10, G.ink, "left", 400);
      rect(24, -144, 32, 13, G.blue);
      label("Edit", 27, -137, 10, G.light, "left", 400);
    });
    // Liste panjur gibi yukarı toplanır, yukarıdan aşağı açılır.
    const h = 100 * (out ? 1 - out : grow);
    if (h < 6) return;
    rect(5, -124, w + 2, h, "#00000055");
    bevel(0, -128, w, h, {});
    ctx.beginPath();
    ctx.rect(0, -128, w, h - 2);
    ctx.clip();
    const items = ["Cut", "Copy", "Paste", "Wait..."];
    items.forEach((item, i) => {
      const y = -115 + i * 24;
      if (i === 3) rect(4, y - 10, w - 8, 20, G.blue);
      label(item, 9, y, 10.5, i === 3 ? G.light : G.ink, "left", 400);
    });
    rect(5, -55, w - 10, 1.6, G.mid);
  }

  /* Eksik çubuk: içine bir şey çizilmez, masaüstü görünür. Yalnızca iki kesik uç belirginleşir. */
  function hole(w) {
    const h = TASK + 30;
    rect(-4, 1, 2, h, G.mid);
    rect(-2.4, -2.4, 2.8, h + 4, G.ink);
    rect(w - .4, -2.4, 2.8, h + 4, G.ink);
    rect(w + 2.4, 1, 2, h, G.light);
    // Soldaki ucun masaüstüne düşen gölgesi derinlik verir.
    rect(.4, 3, 6, h, "#0000003d");
  }

  function hourglass(w, angle, pivot, length, out, grow) {
    const marks = 8 * (out ? 1 - out : Math.min(1, grow));
    for (let k = 0; k < 4; k++) rect(w / 2 - 24 + k * 15 - marks / 2, 3, marks, 4, G.ink);
    ctx.save();
    ctx.translate(w / 2, -pivot);
    ctx.rotate(-angle);
    // İpi kopunca dönerek küçülür; oluşurken ipiyle yukarıdan düşüp yaylanır.
    length *= grow;
    const rope = out ? (length - 24) * .7 * (1 - out) : length - 24;
    if (rope > 0) rect(-2.6, 0, 5.2, rope, G.ink);
    for (let y = 4; y < rope - 4; y += 10) rect(-1.1, y, 2.2, 6, G.light);
    ctx.translate(0, length + out * 22);
    ctx.rotate(out * 2.6);
    ctx.scale((1 - out) * Math.min(1, .4 + grow), (1 - out) * Math.min(1, .4 + grow));
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-15, -19); ctx.lineTo(15, -19); ctx.lineTo(3.5, 0); ctx.lineTo(15, 19); ctx.lineTo(-15, 19); ctx.lineTo(-3.5, 0);
    ctx.closePath();
    ctx.strokeStyle = G.ink;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = G.light;
    ctx.fill();
    ctx.fillStyle = "#ffb300";
    ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(9, -11); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, 18); ctx.lineTo(12, 18); ctx.lineTo(0, 7); ctx.closePath(); ctx.fill();
    rect(-1, -2, 2, 12, "#ffb300");
    for (const y of [-25, 18]) {
      rect(-20, y - 1, 40, 9, G.ink);
      rect(-17.6, y + 1.4, 35.2, 4.4, "#ffc933");
    }
    ctx.restore();
    hanger(w / 2, out, grow, () => {
      bevel(w / 2 - 34, -pivot - 13, 68, 14, {});
      label("please wait", w / 2, -pivot - 5.5, 10, G.ink, "center", 400);
    });
  }

  function obstacle(type, w, { angle, pivot, length, broken, wallHeight, out = 0, grow = 1 }) {
    if (type === "jump") hole(w);
    else if (type === "slide") menu(w, out, grow);
    else if (type === "dash") { if (broken) rubble(); else firewall(w, wallHeight, out, grow); }
    else hourglass(w, angle, pivot, length, out, grow);
  }

  /* Yok olan engelden kalan piksellerin renkleri */
  const pixels = {
    jump: [G.face, G.light, G.mid], slide: [G.face, G.light, G.blue], dash: BRICKS, back: ["#ffc933", G.light, G.ink]
  };

  return { backdrop, track, obstacle, shake, bricks: BRICKS, pixels, floorDepth: TASK + 10 };
}
