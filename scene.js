"use strict";

/*
  MINDLAG sahnesi: gökyüzü, şehir ve zemin.
  Zemin robot ve engellerle aynı kalın konturu kullanır.
  Şehir bilerek farklıdır: konturu yoktur, köşeli ve düz siluetlerden oluşur,
  derinliği renk tonu verir. Böylece engellerle karışmaz.
  Koordinat: y = 0 zemin, yukarı eksi.
*/
function createScene(ctx, motionPreference) {
  const LINE = 3.2;
  // Uzaktaki katman ufkun ışığına karışır, yakındaki koyulaşır.
  const LAYERS = [
    { fill: "#2b1945", rim: "#36205a", light: "#402868", cell: 74, width: [34, 82], height: [120, 285], drift: .05, seed: 11 },
    { fill: "#20133a", rim: "#2c1b4b", light: "#46307a", cell: 112, width: [48, 118], height: [70, 205], drift: .12, seed: 47 },
    { fill: "#160d28", rim: "#23153d", light: "#4d3484", cell: 190, width: [70, 172], height: [26, 112], drift: .24, seed: 83 }
  ];
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  function box(x, y, w, h, radius, fill, contour, thickness = LINE) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (contour) { ctx.strokeStyle = contour; ctx.lineWidth = thickness; ctx.stroke(); }
  }

  function bar(x1, y1, x2, y2, color, thickness = LINE) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function dot(x, y, r, fill, contour) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (contour) { ctx.strokeStyle = contour; ctx.lineWidth = LINE; ctx.stroke(); }
  }

  function block(x, y, w, h) {
    ctx.fillRect(x, y, w, h);
  }

  function poly(...points) {
    ctx.beginPath();
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  /* Her çatı tipi ayrı bir siluet verir; dönen değer pencerelerin başladığı yüksekliktir. */
  const roofs = [
    // Düz çatı, korkuluk ve havalandırma kutuları
    (x, w, h) => { block(x, -h, w, h + 6); block(x - 2, -h, w + 4, 4); block(x + w * .14, -h - 9, w * .2, 9); block(x + w * .62, -h - 6, w * .16, 6); return h; },
    // Tek yöne eğimli çatı
    (x, w, h) => { poly([x, 6], [x, -h], [x + w, -h - w * .42], [x + w, 6]); return h; },
    // Kademeli kule ve sivri uç
    (x, w, h) => {
      block(x, -h * .62, w, h * .62 + 6);
      block(x + w * .14, -h * .82, w * .72, h * .4);
      block(x + w * .3, -h, w * .4, h * .4);
      poly([x + w * .42, -h], [x + w * .5, -h - 44], [x + w * .58, -h]);
      return h * .62;
    },
    // Ayaklı, konik kapaklı su deposu
    (x, w, h) => {
      block(x, -h, w, h + 6);
      const t = Math.min(34, w * .5), cx = x + w * .58;
      for (const leg of [-.42, 0, .36]) block(cx + t * leg, -h - 15, 2.4, 16);
      block(cx - t / 2, -h - 37, t, 23);
      poly([cx - t / 2 - 3, -h - 37], [cx, -h - 51], [cx + t / 2 + 3, -h - 37]);
      return h;
    },
    // Testere dişli fabrika ve bacalar
    (x, w, h) => {
      const low = h * .52, teeth = Math.max(2, Math.round(w / 34)), step = w / teeth;
      block(x, -low, w, low + 6);
      for (let k = 0; k < teeth; k++) poly([x + k * step, -low], [x + k * step, -low - 18], [x + (k + 1) * step, -low]);
      block(x + w * .16, -h - 12, 9, h * .6); block(x + w * .16 - 2, -h - 12, 13, 5);
      block(x + w * .36, -h + 6, 7, h * .5);
      return low;
    },
    // Köprüyle bağlı ikiz kuleler
    (x, w, h) => { block(x, -h, w * .36, h + 6); block(x + w * .6, -h * .84, w * .4, h * .84 + 6); block(x + w * .3, -h * .58, w * .36, 9); return h * .84; },
    // Kafes direkli bina
    (x, w, h) => {
      block(x, -h, w, h + 6);
      const cx = x + w * .36, top = -h - 58;
      ctx.lineWidth = 1.8;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(cx - 9, -h); ctx.lineTo(cx, top); ctx.lineTo(cx + 9, -h);
      for (let k = 1; k < 4; k++) {
        const y = -h - k * 14, r = 9 * (1 - k * 14 / 58);
        ctx.moveTo(cx - r, y); ctx.lineTo(cx + r, y);
      }
      ctx.stroke();
      return h;
    },
    // İnşaat ve kule vinç
    (x, w, h) => {
      const low = h * .56, cx = x + w * .24, top = -h - 16;
      block(x, -low, w, low + 6);
      for (let k = 0; k < 4; k++) block(x + w * (.1 + k * .26), -low - 12, 3, 13);
      block(cx, top, 5, h + 16);
      block(cx - 26, top + 10, w * .9 + 26, 4);
      block(cx - 26, top + 12, 12, 10);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 22, top + 10); ctx.lineTo(cx + 2.5, top - 8); ctx.lineTo(cx + w * .72, top + 10);
      ctx.moveTo(cx + w * .6, top + 12); ctx.lineTo(cx + w * .6, top + 36);
      ctx.stroke();
      return low;
    },
    // Pahlı köşeli gökdelen
    (x, w, h) => { poly([x, 6], [x, -h + w * .3], [x + w * .3, -h], [x + w, -h], [x + w, 6]); block(x + w * .78, -h - 26, 3, 27); return h - w * .3; }
  ];

  /* Işıklar dört ayrı düzende: seyrek, dikey şerit, yatay bant veya hiç */
  function lights(x, w, h, layer, id) {
    const pattern = Math.floor(hash(id * 4.3) * 4);
    ctx.fillStyle = layer.light;
    if (pattern === 0) {
      for (let y = -h + 16; y < -14; y += 15) {
        for (let wx = x + 8; wx < x + w - 9; wx += 11) if (hash(wx - x + y * 3.7 + id) > .78) block(wx, y, 4, 5);
      }
    } else if (pattern === 1) {
      for (let wx = x + 9; wx < x + w - 8; wx += 14) {
        if (hash(wx - x + id * 2) > .5) block(wx, -h + 14, 2.4, Math.max(0, (h - 30) * (.35 + hash(wx - x + id) * .5)));
      }
    } else if (pattern === 2) {
      for (let y = -h + 18; y < -18; y += 24) {
        if (hash(y + id * 3) > .42) block(x + 7, y, (w - 14) * (.3 + hash(y * 2 + id) * .6), 2.6);
      }
    }
  }

  function skyline(layer, worldWidth, skyHeight, scroll) {
    const shift = scroll * layer.drift;
    const stretch = Math.max(.72, Math.min(1.5, skyHeight / 400));
    const roofOf = (id) => Math.floor(hash(id * 5.9) * roofs.length);
    for (let i = Math.floor(shift / layer.cell) - 2; i * layer.cell - shift < worldWidth + 60; i++) {
      const id = i + layer.seed * 100;
      const w = layer.width[0] + hash(id) * (layer.width[1] - layer.width[0]);
      const h = (layer.height[0] + hash(id * 3.1) ** 1.6 * (layer.height[1] - layer.height[0])) * stretch;
      const x = i * layer.cell - shift + (hash(id * 7.7) - .5) * layer.cell * .5;
      // Yan yana aynı çatı gelmesin.
      let kind = roofOf(id);
      if (kind === roofOf(id - 1)) kind = (kind + 4) % roofs.length;
      ctx.fillStyle = ctx.strokeStyle = layer.fill;
      const lit = roofs[kind](x, w, h);
      // Ay sağda: sağ kenar hafif ışık alır.
      if (kind !== 5) {
        ctx.fillStyle = layer.rim;
        block(x + w - 3, -lit + 4, 3, lit);
      }
      if (kind !== 5 && kind !== 4) lights(x, w - 4, lit, layer, id);
    }
  }

  function moon(worldWidth, skyHeight) {
    const r = Math.max(34, Math.min(60, skyHeight * .11));
    const x = worldWidth * .86, y = -skyHeight * .79;
    const glow = ctx.createRadialGradient(x, y, r * .8, x, y, r * 2.6);
    glow.addColorStop(0, "#6a3f9a3d");
    glow.addColorStop(1, "#6a3f9a00");
    ctx.fillStyle = glow;
    block(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
    dot(x, y, r, "#3d2563");
    dot(x - r * .3, y - r * .25, r * .22, "#341f56");
    dot(x + r * .32, y + r * .28, r * .3, "#341f56");
    dot(x + r * .22, y - r * .5, r * .1, "#341f56");
  }

  function stars(worldWidth, skyHeight) {
    for (let i = 0; i < 30; i++) {
      const x = hash(i * 3.3 + 2) * worldWidth;
      const y = -skyHeight * (.4 + hash(i * 8.1 + 5) * .58);
      ctx.fillStyle = i % 5 === 0 ? "#6d4fa0" : "#453068";
      const size = i % 5 === 0 ? 2.4 : 1.6;
      block(x, y, size, size);
    }
  }

  /* Hız çizgileri: zemine yakın, parkurdan biraz yavaş akar */
  function streaks(worldWidth, scroll) {
    if (motionPreference.matches) return;
    const span = worldWidth + 120;
    for (let i = 0; i < 7; i++) {
      const x = ((hash(i * 4.7) * span - scroll * (.45 + hash(i * 9.1) * .25)) % span + span) % span - 60;
      const y = -26 - hash(i * 6.3 + 1) * 96;
      bar(x, y, x + 16 + hash(i) * 22, y, "#5b3c8a42");
    }
  }

  function backdrop(worldWidth, skyHeight, scroll) {
    const travel = motionPreference.matches ? 0 : scroll;
    stars(worldWidth, skyHeight);
    moon(worldWidth, skyHeight);
    for (const layer of LAYERS) skyline(layer, worldWidth, skyHeight, travel);
    streaks(worldWidth, travel);
  }

  function track(from, to, depth, scroll) {
    if (to <= from) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, -4, to - from, depth + 4);
    ctx.clip();
    ctx.fillStyle = "#130b1f";
    ctx.fillRect(from, 0, to - from, depth);

    const pitch = 132;
    for (let i = Math.floor((from + scroll) / pitch) - 1; i * pitch - scroll < to; i++) {
      const x = i * pitch - scroll;
      box(x + 5, 22, pitch - 10, 38, 8, "#1e1331", "#3f2865");
      const y = 41;
      if (((i % 3) + 3) % 3 === 0) {
        for (const slot of [36, 52, 68, 84]) bar(x + slot + 6, y - 7, x + slot, y + 7, "#51347f");
      } else if (((i % 3) + 3) % 3 === 1) {
        bar(x + 24, y, x + 70, y, "#51347f");
        dot(x + 92, y, 2.6, "#51347f");
        dot(x + 106, y, 2.6, "#51347f");
      } else {
        dot(x + 24, y, 2.6, "#51347f");
        bar(x + 46, y, x + 106, y, "#51347f");
      }
      // Alt sıra yarım kaydırılır, tuğla gibi oturur.
      for (let row = 0; 72 + row * 48 < depth + 10; row++) {
        box(x + 5 + (row % 2 ? 0 : pitch / 2), 72 + row * 48, pitch - 10, 38, 8, "#170e26", "#2a1a44");
      }
    }
    const fade = ctx.createLinearGradient(0, 20, 0, Math.max(90, depth));
    fade.addColorStop(0, "#10091b00");
    fade.addColorStop(1, "#10091be0");
    ctx.fillStyle = fade;
    ctx.fillRect(from, 20, to - from, depth);

    // Üst döşeme: robotun konturu kalınlığında ray
    ctx.fillStyle = "#2b1b47";
    ctx.fillRect(from, 0, to - from, 12);
    ctx.fillStyle = "#120b1c";
    ctx.fillRect(from, 12, to - from, 2.6);
    ctx.fillRect(from, -1.7, to - from, 6);
    ctx.fillStyle = "#8d63d6";
    ctx.fillRect(from, -.4, to - from, LINE);
    ctx.restore();
  }

  return { backdrop, track };
}
