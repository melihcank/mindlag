"use strict";

/*
  "Donan bilgisayar" teması: 90'lardan kalma hayali bir masaüstü.
  Sistem kasıyor, komutları bir adım geç işliyor. Kurallar ortaktır; yalnızca görünüş değişir.
  Koordinat: y = 0 görev çubuğunun üst kenarı, yukarı eksi.
*/
const desktopShapes = {
  jump: { name: "Hata penceresi", past: "bir hata penceresiydi", color: "#3f6df0" },
  slide: { name: "Sarkan menü", past: "sarkan bir menüydü", color: "#f4f4f0" },
  dash: { name: "Kopuk çubuk", past: "görev çubuğundaki kopukluktu", color: "#ff4fa0" },
  back: { name: "Kum saati", past: "sallanan bir kum saatiydi", color: "#ffc933" }
};

const desktopSkin = {
  shell: "#efe6d0", shellDim: "#a99f88", body: "#17181d", bodyFar: "#101114",
  screen: "#0c1710", eye: "#62ff83", tip: "#ff4f5e", cross: "#ff5d6c", glow: "#000000", ghost: "#ffffff", trail: true
};

function createDesktopTheme(ctx, motionPreference) {
  const TASK = 46;
  const FONT = 'Tahoma, Verdana, Geneva, sans-serif';
  const G = { face: "#c4c7cb", light: "#ffffff", mid: "#868b92", dark: "#4a4f57", ink: "#0f1115", blue: "#1b3fb5", blueLight: "#4f7cf0", paper: "#ffffff" };
  const WALLS = [[15, 118, 122], [70, 72, 158], [124, 44, 84]];
  const TITLES = ["yanıt vermiyor", "yükleniyor %99", "kopyalanıyor...", "gecikme.exe", "adsız.txt", "bekleyin"];
  const TASKS = ["not.txt", "müzik", "hesap", "resim", "gecikme.exe", "posta", "takvim"];
  const ICONS = ["Belgeler", "Çöp", "Disket", "Oyunlar", "Müzik", "Ağ"];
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
    rect(0, -skyHeight, worldWidth, skyHeight + 4, `rgb(${r},${g},${b})`);
    const move = still() ? 0 : scroll;

    ctx.fillStyle = "#ffffff0f";
    for (let y = -skyHeight + 8; y < 0; y += 18) {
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

    // Aşama ilerledikçe görüntü bozulur; engellerin bulunduğu alt bölge temiz kalır.
    const beat = still() ? 0 : Math.floor(time * 2.5);
    for (let k = 0; k < (level - 1) * 5; k++) {
      const id = k * 7.3 + beat * 1.7;
      const y = -skyHeight + hash(id) * Math.max(40, skyHeight - 170);
      const x = hash(id * 2.1) * worldWidth;
      rect(x, y, 30 + hash(id * 3.3) * 130, 3 + hash(id * 4.7) * 6, ["#ff4fa066", "#62ffe066", "#00000066", "#ffffff55"][k % 4]);
      if (level > 2 && k % 3 === 0) {
        for (let c = 0; c < 6; c++) rect(x + (c % 3) * 14, y + 14 + Math.floor(c / 3) * 14, 14, 14, (c + Math.floor(c / 3)) % 2 ? "#ff00dcaa" : "#000000aa");
      }
    }
  }

  /* ---------- Görev çubuğu ve monitör çerçevesi ---------- */
  function track(from, to, depth, scroll) {
    if (to <= from) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, -4, to - from, TASK + 4);
    ctx.clip();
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
        label("MENÜ", x + 43, 23.5, 14, G.ink);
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

  /* Ekranın kavisli alt kenarına taşan pay. Kasa artık ekranın dışında, CSS ile çizilir. */
  function front(worldWidth, depth) {
    if (depth <= TASK) return;
    rect(0, TASK, worldWidth, depth - TASK, "#aeb2b7");
    rect(0, TASK, worldWidth, 2, G.mid);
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
  function dialog(w) {
    rect(5, -36, w + 2, 37, "#00000055");
    frame(1, -40, w - 2, 40, "", true, 10);
    ctx.fillStyle = "#d8262f";
    ctx.beginPath();
    ctx.arc(13, -17, 7.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = G.light;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(10, -20); ctx.lineTo(16, -14); ctx.moveTo(16, -20); ctx.lineTo(10, -14);
    ctx.stroke();
    rect(24, -22, 14, 2.6, G.dark);
    rect(24, -17, 10, 2.6, G.dark);
    bevel(23, -11, 16, 7, { edge: 1.2, outline: 1 });
  }

  function menu(w) {
    rect(5, -124, w + 2, 100, "#00000055");
    bevel(-14, -146, w + 28, 17, {});
    label("Dosya", -8, -137, 10, G.ink, "left", 400);
    rect(24, -144, 32, 13, G.blue);
    label("Düzen", 27, -137, 10, G.light, "left", 400);
    bevel(0, -128, w, 100, {});
    const items = ["Kes", "Kopyala", "Yapıştır", "Bekle..."];
    items.forEach((item, i) => {
      const y = -115 + i * 24;
      if (i === 3) rect(4, y - 10, w - 8, 20, G.blue);
      label(item, 9, y, 10.5, i === 3 ? G.light : G.ink, "left", 400);
    });
    rect(5, -55, w - 10, 1.6, G.mid);
  }

  function hole(w) {
    rect(0, -2.4, w, TASK + 2.4, "#050608");
    for (let k = 0; k < 26; k++) {
      const size = 4 + hash(k * 3.1) * 6;
      rect(6 + hash(k * 1.7) * (w - 18), 4 + hash(k * 2.3) * (TASK - 12), size, 3, ["#ff4fa0", "#62ffe0", "#ffffff", "#2a2d33"][k % 4] + "b0");
    }
    // Pikel pikel kopmuş kenarlar
    for (let k = 0; k < 6; k++) {
      const y = k * 8, left = hash(k * 4.4) * 12, right = hash(k * 6.6) * 12;
      rect(0, y, left, 8, G.face); rect(left - 2, y, 2, 8, G.ink);
      rect(w - right, y, right, 8, G.face); rect(w - right, y, 2, 8, G.ink);
    }
    rect(-9, -2.4, 9, 4, "#ff4fa0");
    rect(w, -2.4, 9, 4, "#ff4fa0");
  }

  function hourglass(w, angle, pivot, length) {
    for (let k = 0; k < 4; k++) rect(w / 2 - 28 + k * 15, 3, 8, 4, G.ink);
    ctx.save();
    ctx.translate(w / 2, -pivot);
    ctx.rotate(-angle);
    rect(-2.6, 0, 5.2, length - 24, G.ink);
    for (let y = 4; y < length - 28; y += 10) rect(-1.1, y, 2.2, 6, G.light);
    ctx.translate(0, length);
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
    bevel(w / 2 - 34, -pivot - 13, 68, 14, {});
    label("bekleyin", w / 2, -pivot - 5.5, 10, G.ink, "center", 400);
  }

  function obstacle(type, w, { angle, pivot, length }) {
    if (type === "jump") dialog(w);
    else if (type === "slide") menu(w);
    else if (type === "dash") hole(w);
    else hourglass(w, angle, pivot, length);
  }

  return { backdrop, track, front, obstacle, shake, floorDepth: TASK + 10 };
}
