"use strict";

/*
  MINDLAG koşucuları.
  Ortak bölüm hamlelerin zamanını, yükselmeyi, kaymayı ve dönüşü verir.
  Her karakter buna göre bir duruş (yalnızca sayılardan oluşan nesne) üretir ve çizer.
*/
const RUNNERS = { robot: "Robot", cat: "Kedi", shade: "Gölge" };

function createRunner(ctx, motionPreference, kind = "robot", skin = {}) {
  const RAD = Math.PI / 180;
  const TURN = Math.PI * 2;
  const NEON = skin.shell ?? "#dbff55", NEON_DIM = skin.shellDim ?? "#8da83e", BODY = skin.body ?? "#1c122b", BODY_FAR = skin.bodyFar ?? "#150d21";
  const EYE = skin.eye ?? NEON, SCREEN = skin.screen ?? "#170d25", TIP = skin.tip ?? "#ff83cd", GLOW = skin.glow ?? "#d5ff54";
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
  const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 2.4;
  const frac = (value) => value - Math.floor(value);
  const calm = () => motionPreference.matches;
  const blend = (a, b, t) => {
    const out = {};
    for (const key in a) out[key] = mix(a[key], b[key] ?? a[key], t);
    return out;
  };
  const track = (keys, t) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    return blend(keys[i][1], keys[i + 1][1], ease((t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])));
  };

  /* ---------- Hamle zamanı ---------- */
  function timeline(move, fall, time) {
    const still = { type: "run", u: 0, w: 0, lift: 0, offset: 0, spin: 0 };
    if (fall) {
      if (fall.hitAt === null) return still;
      const t = time - fall.hitAt;
      if (fall.kind === "drop") {
        return { type: "drop", u: t, w: ease(t / .1), lift: 8 * Math.sin(Math.min(t * 9, Math.PI)) - 620 * t * t, offset: 46 * easeOut(t / .5), spin: t * .5 };
      }
      const bounce = t < .42 ? Math.sin(t / .42 * Math.PI) * 32 : t < .62 ? Math.sin((t - .42) / .2 * Math.PI) * 6 : 0;
      return { type: "knock", u: t, w: ease(t / .06), lift: bounce, offset: -66 * easeOut(t / .55), spin: 0 };
    }
    if (!move || time >= move.end) return still;
    const { type, at, start, arrive, end, tempo = 1 } = move;
    if (time < start) return { ...still, type: "crouch", w: ease((time - at) / .1) * .7 };
    const u = clamp((time - start) / (end - start), 0, 1);
    const arc = 4 * u * (1 - u);
    if (type === "jump") return { type, u, w: 1, lift: 74 * arc ** .7, offset: 8 * arc, spin: 0 };
    if (type === "slide") {
      const w = Math.min(ease((time - start) / (.11 * tempo)), ease((end - time) / (.16 * tempo)));
      return { type, u, w, lift: 0, offset: 14 * w, spin: 0 };
    }
    if (type === "dash") return { type, u, w: ease((end - time) / (.1 * tempo)), lift: 22 * arc ** .55, offset: 46 * arc ** .8, spin: 0 };
    const landAt = Math.max(arrive + .06 * tempo, start + .4 * tempo);
    const f = clamp((time - start) / (landAt - start), 0, 1);
    const home = ease((time - landAt - .05 * tempo) / (end - landAt - .05 * tempo));
    return {
      type, u: f, w: f < 1 ? 1 : 1 - ease((time - landAt) / (.18 * tempo)),
      lift: 44 * Math.sin(Math.PI * f) ** .85, offset: -92 * easeOut(f) * (1 - home),
      spin: calm() || f >= 1 ? 0 : -TURN * mix(f, ease(f), .7)
    };
  }

  /* ---------- Çizim parçaları ---------- */
  const cap = (a, b, ra, rb = ra) => ({ a, b, ra, rb });
  const hose = (a, c, b, r) => ({ a, c, b, r });
  const shape = (points, r = 0) => ({ points, r });

  function paint(part, color, grow = 0) {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    if (part.points) {
      part.points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = (part.r + grow) * 2;
      if (ctx.lineWidth > 0 && part.r + grow > 0) ctx.stroke();
    } else if (part.c) {
      ctx.moveTo(part.a[0], part.a[1]);
      ctx.quadraticCurveTo(part.c[0], part.c[1], part.b[0], part.b[1]);
      ctx.lineWidth = (part.r + grow) * 2;
      ctx.stroke();
    } else {
      const r1 = part.ra + grow, r2 = part.rb + grow;
      const angle = Math.atan2(part.b[1] - part.a[1], part.b[0] - part.a[0]);
      ctx.arc(part.a[0], part.a[1], r1, angle + Math.PI / 2, angle - Math.PI / 2);
      ctx.arc(part.b[0], part.b[1], r2, angle - Math.PI / 2, angle + Math.PI / 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  /* Aynı gruptaki parçalar tek siluet gibi, ortak bir konturla birleşir. */
  function group(parts, fill, contour, width = 1.9) {
    for (const part of parts) paint(part, contour, width);
    for (const part of parts) paint(part, fill);
  }

  /* İki parçalı uzuv: dirsek veya diz için eğri kontrol noktası */
  function bend(a, b, length, side) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    const out = Math.sqrt(Math.max(0, length * length - d * d)) * .95 * side;
    return [(a[0] + b[0]) / 2 + dy / d * out, (a[1] + b[1]) / 2 - dx / d * out];
  }

  /* Kuyruk, anten ve atkı: geriden gelen zincir */
  function chain(count, gap) {
    let points = [];
    return {
      reset() { points = []; },
      points: () => points,
      step(anchor, dt, { wind = 0, gravity = 300, flutter = 0, time = 0, rest = [-1, 0], stiff = 0, floor = true }) {
        if (!points.length) points = Array.from({ length: count }, (_, i) => {
          const x = anchor[0] + rest[0] * gap * i, y = anchor[1] + rest[1] * gap * i;
          return { x, y, px: x, py: y };
        });
        const steps = Math.min(5, Math.ceil(dt / .01));
        const h = steps ? dt / steps : 0;
        const sx = points[0].x, sy = points[0].y;
        for (let n = 1; n <= steps; n++) {
          points[0].x = points[0].px = mix(sx, anchor[0], n / steps);
          points[0].y = points[0].py = mix(sy, anchor[1], n / steps);
          for (let i = 1; i < points.length; i++) {
            const q = points[i];
            const vx = (q.x - q.px) * .92, vy = (q.y - q.py) * .92;
            q.px = q.x; q.py = q.y;
            const tx = points[i - 1].x + rest[0] * gap, ty = points[i - 1].y + rest[1] * gap;
            q.x += vx + (wind + (tx - q.x) * stiff) * h * h;
            q.y += vy + (gravity + (ty - q.y) * stiff + Math.sin(time * 12 - i * .9) * flutter) * h * h;
          }
          for (let pass = 0; pass < 4; pass++) {
            for (let i = 1; i < points.length; i++) {
              const a = points[i - 1], b = points[i];
              const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = (d - gap) / d;
              if (i === 1) { b.x -= dx * k; b.y -= dy * k; }
              else { a.x += dx * k / 2; a.y += dy * k / 2; b.x -= dx * k / 2; b.y -= dy * k / 2; }
              if (floor && b.y > -3) b.y = -3;
            }
          }
        }
      }
    };
  }

  function chainParts(points, x, from, to) {
    return points.slice(1).map((q, i) => {
      const p = points[i], n = points.length - 1;
      return cap([x + p.x, p.y], [x + q.x, q.y], mix(from, to, i / n), mix(from, to, (i + 1) / n));
    });
  }

  /* Vücut noktasını pist koordinatına taşır */
  function placer(p, center) {
    const c = Math.cos(p.spin), s = Math.sin(p.spin);
    const sy = p.sq ?? 1, sx = 1 / Math.sqrt(sy);
    return ([x, y]) => {
      const dx = (x - center[0]) * sx, dy = y * sy - center[1];
      return [center[0] + dx * c - dy * s + p.offset, center[1] + dx * s + dy * c - p.lift];
    };
  }

  /* ================= ROBOT: ekran kafalı, lastik kollu ================= */
  function robot() {
    const antenna = chain(4, 3.4);
    const P = (h, lean, head, fnx, fny, fna, ffx, ffy, ffa, gnx, gny, gfx, gfy, sq = 1) =>
      ({ h, lean, head, fnx, fny, fna, ffx, ffy, ffa, gnx, gny, gfx, gfy, sq });
    const POSES = {
      crouch: P(11, 24, 10, 9, 11, 0, -8, 11, 0, -15, 4, -10, 7, .84),
      launch: P(20, 4, -10, 8, 13, -20, -9, 22, -55, 13, -14, -12, -10, 1.2),
      air: P(18, 12, 2, 15, 8, 18, -7, 12, -42, 15, -11, -16, -5, 1.04),
      reach: P(18, 6, 6, 10, 17, 14, -4, 13, -10, 12, -13, -14, -11, 1.06),
      land: P(11, 18, 12, 10, 11, 0, -9, 11, 0, 14, 4, -14, 0, .78),
      slide: P(9, 89, 0, -19, 1, -80, -16, 4, -80, 22, 0, 19, 3, 1),
      dash: P(18, 66, 6, -20, 6, -70, -13, 11, -70, 23, -3, -16, 5, .9),
      dashUp: P(18, 46, 0, 12, 8, 10, -14, 15, -50, 20, -8, -15, 4, 1.1),
      flip: P(16, -22, -26, 8, 17, 0, -6, 17, 0, 4, -20, -4, -19, 1.16),
      tuck: P(13, 26, 26, 10, 7, 20, 7, 9, 20, 10, 8, 9, 9, .96),
      hit: P(16, -42, -36, 15, 8, 40, 8, 13, 30, 14, -9, 10, -13, 1.08),
      down: P(8, -82, -84, 18, 1, 70, 15, -5, 60, -8, 8, 6, 6, 1),
      drop: P(17, 6, -12, 9, 14, -40, -8, 17, -50, 12, -18, -13, -18, 1.14)
    };

    const step = (q) => {
      if (q < .42) { const s = q / .42; return [mix(17, -17, s), 0, s > .75 ? -(s - .75) * 120 : 0]; }
      const s = (q - .42) / .58;
      return [mix(-17, 17, ease(s)) - Math.sin(Math.PI * s) * 4, 15 * Math.sin(Math.PI * s ** .82), mix(-62, 18, ease(s * 1.1))];
    };

    function run(p) {
      const n = step(frac(p)), f = step(frac(p + .5));
      const bob = Math.cos((p - .46) * TURN * 2);
      const h = 17.5 + bob * 2.5;
      const swing = Math.cos(p * TURN);
      const hand = (x) => [x * 18, 8 - Math.max(0, x) * 9 - Math.max(0, -x) * 2];
      const gn = hand(-swing), gf = hand(swing);
      return P(h, 15 - bob, 4 + bob * 2, n[0], h - n[1], n[2], f[0], h - f[1], f[2], gn[0], gn[1], gf[0], gf[1], 1 + bob * .035);
    }

    function idle(time) {
      const b = calm() ? 0 : Math.sin(time * 2.6);
      return P(18.6 + b * .5, 0, b * 2, 6.4, 18.6 + b * .5, 0, -6.4, 18.6 + b * .5, 0, 13, 9 + b, -13, 9 + b, 1 + b * .018);
    }

    /* Anlatım hareketleri: el sallama, düşünme, işaret etme, konuşma, sersemleme, sevinme */
    function mood(type, time) {
      const wave = (speed) => (calm() ? 0 : Math.sin(time * speed));
      const stand = (lean, head, gnx, gny, gfx, gfy, h = 18.6, sq = 1) => P(h, lean, head, 6.4, h, 0, -6.4, h, 0, gnx, gny, gfx, gfy, sq);
      if (type === "wave") return stand(-2, -5 + wave(3) * 3, 25 + wave(11) * 4.5, -15 - Math.abs(wave(5.5)) * 2, -13, 9);
      if (type === "think") return stand(-3, -10 + wave(2) * 3, 18 + wave(17) * 2, -24 + wave(17) * 2, -13, 7);
      if (type === "point") return stand(-3, -6 + wave(2.6) * 2, 13, 9, -27 - Math.max(0, wave(6)) * 4, -5);
      if (type === "show") return stand(3, 5 + wave(2.6) * 2, 27 + Math.max(0, wave(6)) * 3, -5, -13, 9);
      if (type === "dizzy") return stand(wave(5) * 8, wave(5.6) * 14, 14 + wave(4) * 3, 10, -14 + wave(4) * 3, 10, 17, .96);
      if (type === "cheer") return stand(0, wave(7) * 5, 21 + wave(14) * 2, -17, -21 - wave(14) * 2, -17, 18.6, 1 + Math.abs(wave(7)) * .05);
      if (type === "peek") return stand(0, wave(2.4) * 6, 13, 9, -13, 9);
      return stand(wave(2.2) * 2, wave(3.1) * 4, 17 + wave(4.2) * 2, 2 - Math.max(0, wave(4.2)) * 7, -16 - wave(3.4) * 2, 4 - Math.max(0, -wave(3.4)) * 4);
    }

    function pose(t, base) {
      const goal = {
        run: () => base, crouch: () => POSES.crouch, slide: () => POSES.slide,
        jump: () => track([[0, POSES.launch], [.14, POSES.launch], [.4, POSES.air], [.66, POSES.air], [.86, POSES.reach], [1, POSES.land]], t.u),
        dash: () => track([[0, POSES.dashUp], [.18, POSES.dash], [.76, POSES.dash], [1, POSES.reach]], t.u),
        back: () => track([[0, POSES.flip], [.14, POSES.flip], [.36, POSES.tuck], [.74, POSES.tuck], [1, POSES.land]], t.u),
        knock: () => track([[0, POSES.hit], [.18, POSES.hit], [.42, POSES.down], [1, POSES.down]], t.u),
        drop: () => { const k = calm() ? 0 : Math.sin(t.u * 26) * 6; return { ...POSES.drop, gnx: 12 + k, gfx: -13 + k, fnx: 9 - k, ffx: -8 - k }; }
      }[t.type]();
      return blend(base, goal, t.w);
    }

    /* front: 0 yandan, 1 önden. Bacaklar ve kollar iki yana açılır, ayaklar dışa bakar. */
    function joints(p, put, front = 0) {
      const up = (o, length, a) => [o[0] + Math.sin(a * RAD) * length, o[1] - Math.cos(a * RAD) * length];
      const hip = [0, -p.h];
      const chest = up(hip, 13, p.lean);
      const head = up(chest, 18, mix(p.lean, p.head, .12));
      const foot = (x, y, a, side) => {
        const at = [hip[0] + x, hip[1] + y - 3.4];
        const root = [hip[0] + side * mix(2.6, 4.2, front), hip[1] + 1];
        const dir = [Math.cos(a * RAD) * mix(1, side * .55, front), -Math.sin(a * RAD)];
        return {
          leg: hose(put(root), put(bend(root, at, mix(23, 14.9, front), mix(1, side, front))), put(at), 2.2),
          shoe: cap(put([at[0] - dir[0] * 2.4, at[1] - dir[1] * 2.4]), put([at[0] + dir[0] * 6, at[1] + dir[1] * 6 + .6]), 3.9, 3.2)
        };
      };
      const arm = (x, y, side) => {
        const root = up(chest, -2.5, p.lean);
        root[0] += side * mix(2, 7, front);
        const at = [chest[0] + x, chest[1] + y];
        const out = side * clamp((at[1] - root[1]) / 8, -1, 1); // önden dirsek hep dışa kırılır
        return { arm: hose(put(root), put(bend(root, at, mix(21, 19, front), mix(-1, out, front))), put(at), 1.9), hand: cap(put(at), put(at), 4) };
      };
      return { hip, chest, head, fn: foot(p.fnx, p.fny, p.fna, 1), ff: foot(p.ffx, p.ffy, p.ffa, -1), an: arm(p.gnx, p.gny, 1), af: arm(p.gfx, p.gfy, -1) };
    }

    const local = (head, angle, put) => (x, y) => {
      const c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
      return put([head[0] + x * c - y * s, head[1] + x * s + y * c]);
    };

    function face(at, t, p, time, cheer, mood, look = 0, front = 0) {
      const eye = (x, draw) => draw(x);
      ctx.strokeStyle = ctx.fillStyle = EYE;
      ctx.lineWidth = 2.5;
      ctx.lineCap = ctx.lineJoin = "round";
      const stroke = (...points) => {
        ctx.beginPath();
        points.forEach((q, i) => { const s = at(...q); if (i) ctx.lineTo(...s); else ctx.moveTo(...s); });
        ctx.stroke();
      };
      const oval = (x, y, rx, ry) => paint(cap(at(x, y - ry + rx), at(x, y + ry - rx), rx), EYE);
      const blink = !calm() && frac(time / 2.7) < .05;
      for (const x of [mix(-2.5, -4.75, front) + look * mix(4.6, 2.6, front), mix(7, 4.75, front) + look * mix(4.6, 2.6, front)]) {
        eye(x, () => {
          if (t.type === "knock" || t.type === "drop" || mood === "dizzy") {
            ctx.strokeStyle = skin.cross ?? "#ff83cd";
            stroke([x - 2.6, -3], [x + 2.6, 3]); stroke([x + 2.6, -3], [x - 2.6, 3]);
          } else if (t.type === "back" && t.u < 1) oval(x, 0, 3.1, 3.1);
          else if (cheer) stroke([x - 3, 1.4], [x, -2.2], [x + 3, 1.4]);
          else if (t.type === "dash") stroke([x - 2, -3.4], [x + 2.2, 0], [x - 2, 3.4]);
          else if (t.type === "slide" || blink) stroke([x - 2.8, .4], [x + 2.8, .4]);
          else if (t.type === "jump") oval(x, -.4, 2.3, 4.4);
          else oval(x, 0, 2.1, 3.7);
        });
      }
    }

    return {
      center: [0, -24], antenna,
      run, idle, mood, pose,
      reset: () => antenna.reset(),
      secondary(p, put, dt, time, moving, front = 0) {
        const j = joints(p, put, front);
        const top = local(j.head, p.head, put);
        const side = mix(-6, 0, front);
        const anchor = top(side, -13);
        const tip = top(side, -23);
        const d = Math.hypot(tip[0] - anchor[0], tip[1] - anchor[1]) || 1;
        const flat = p.lean > 72; // kayarken anten bloğa değmesin diye geriye yatar
        antenna.step(anchor, dt, { wind: moving ? -500 : 0, gravity: 0, stiff: flat ? 3200 : 900, rest: flat ? [-1, .25] : [(tip[0] - anchor[0]) / d, (tip[1] - anchor[1]) / d], floor: false });
      },
      draw(p, put, x, { t, time, cheer, ghost, mood, look, front = 0 }) {
        const at2 = (q) => { const s = put(q); return [s[0] + x, s[1]]; };
        const j = joints(p, at2, front);
        const at = local(j.head, p.head, at2);
        const box = (w, h, cx = 0) => shape([at(cx - w, -h), at(cx + w, -h), at(cx + w, h), at(cx - w, h)], 3.5);
        const torso = cap(at2(j.hip), at2(j.chest), 6, 6.8);
        if (ghost) {
          for (const part of [torso, box(11.5, 8.5), j.fn.shoe, j.ff.shoe, j.fn.leg, j.ff.leg]) paint(part, ghost);
          return;
        }
        const facing = front > .5;
        if (!facing) group([j.af.arm, j.af.hand], NEON_DIM, BODY_FAR, 1);
        group([j.ff.leg, j.ff.shoe], facing ? NEON : NEON_DIM, facing ? BODY : BODY_FAR, 1);
        const wire = antenna.points();
        if (wire.length) {
          group(chainParts(wire, x, 1, .9), NEON, BODY, .9);
          const tip = wire[wire.length - 1];
          group([cap([x + tip.x, tip.y], [x + tip.x, tip.y], 3)], cheer ? "#ffffff" : TIP, BODY, 1);
        }
        group([torso], BODY, NEON, 1.9);
        const light = at2([mix(j.hip[0], j.chest[0], .62) + mix(2, 0, front), mix(j.hip[1], j.chest[1], .62)]);
        paint(cap(light, light, 2.1), EYE);
        group([j.fn.leg, j.fn.shoe], NEON, BODY, 1.1);
        group([box(12.5, 9.5)], NEON, BODY, 1.3);
        paint(box(9.6, 6.6, mix(.8, 0, front)), SCREEN);
        face(at, t, p, time, cheer, mood, look, front);
        if (facing) group([j.af.arm, j.af.hand], NEON, BODY, 1.2);
        group([j.an.arm, j.an.hand], NEON, BODY, 1.2);
      }
    };
  }

  /* ================= KEDİ: dört ayak, neon kontur ================= */
  function cat() {
    const tail = chain(8, 5.2);
    /* s: omuz, r: kalça, h: baş, paw1-2 ön, paw3-4 arka; y yukarı eksi */
    const P = (sx, sy, rx, ry, arch, hx, hy, ha, ear, ax, ay, bx, by, cx, cy, dx, dy, pitch = 0, sq = 1) =>
      ({ sx, sy, rx, ry, arch, hx, hy, ha, ear, ax, ay, bx, by, cx, cy, dx, dy, pitch, sq });
    const POSES = {
      crouch: P(12, -17, -14, -18, 4, 15, -7, 4, .3, 20, 0, 13, 0, -10, 0, -17, 0, 4, .92),
      launch: P(16, -27, -16, -22, -3, 14, -9, -8, 0, 30, -22, 24, -17, -31, -4, -36, -1, -30, 1.06),
      air: P(16, -26, -15, -26, 3, 14, -8, 0, 0, 33, -20, 27, -14, -16, -10, -23, -8, -6),
      reach: P(15, -26, -15, -26, 3, 14, -8, 8, 0, 27, -4, 21, -2, -22, -13, -28, -14, 20),
      land: P(13, -18, -13, -23, 6, 15, -6, 8, .2, 23, 0, 16, 0, -8, -4, -15, -5, 8, .9),
      slide: P(17, -10, -17, -10, 1, 15, -3, -4, 1, 37, -1, 30, -1, -37, -1, -31, -1, 0, 1),
      dash: P(19, -25, -19, -25, -3, 15, -5, 0, .8, 43, -23, 38, -18, -44, -24, -39, -18, 0, .94),
      flip: P(9, -32, -10, -20, 4, 8, -12, -30, .2, 17, -36, 13, -33, -6, 0, -14, 0, -38, 1.05),
      tuck: P(11, -24, -11, -24, 11, 11, 1, 28, .4, 13, -10, 9, -9, -5, -9, -9, -10, 0),
      hit: P(13, -27, -13, -25, 8, 10, -12, -32, 1, 27, -22, 23, -30, -2, -8, 6, -12, -46),
      down: P(15, -26, -15, -26, 2, 15, -2, 30, .6, 21, -8, 13, -6, -12, -8, -20, -6, -180),
      drop: P(14, -26, -14, -26, 5, 13, -11, -22, 1, 33, -18, 25, -11, -32, -15, -25, -10, 18)
    };

    /* Ayak izi: basışta geriye süpürür, sonra kalkıp öne uzanır */
    const paw = (q, front, back, hold, rise) => {
      if (q < hold) return [mix(front, back, q / hold), 0];
      const s = (q - hold) / (1 - hold);
      return [mix(back, front, ease(s)), -Math.sin(Math.PI * s) * rise];
    };

    function run(p) {
      const ext = Math.cos(p * TURN);         // 1 gerilmiş, -1 toplanmış
      const rock = Math.sin(p * TURN);
      const a = paw(frac(p - .1), 33, -2, .36, 12), b = paw(frac(p - .17), 31, -4, .36, 12);
      const c = paw(frac(p - .55), 3, -34, .38, 11), d = paw(frac(p - .62), 1, -36, .38, 11);
      return P(13 + ext * 4, -25.5 + rock * 3.2, -13 - ext * 4, -25.5 - rock * 3, 3.5 - ext * 5.5,
        14, -9 + rock * -1.5, 2 + rock * 4, .25, a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1], 0, 1);
    }

    function idle(time) {
      const b = calm() ? 0 : Math.sin(time * 2.2);
      return P(13, -25 + b * .5, -13, -25 + b * .3, 1.5, 12, -11 + b * .5, b * 2, 0, 16, 0, 10, 0, -11, 0, -18, 0, 0, 1);
    }

    function pose(t, base) {
      const goal = {
        run: () => base, crouch: () => POSES.crouch, slide: () => POSES.slide,
        jump: () => track([[0, POSES.launch], [.16, POSES.launch], [.44, POSES.air], [.62, POSES.air], [.86, POSES.reach], [1, POSES.land]], t.u),
        dash: () => track([[0, POSES.launch], [.16, POSES.dash], [.78, POSES.dash], [1, POSES.reach]], t.u),
        back: () => track([[0, POSES.flip], [.14, POSES.flip], [.38, POSES.tuck], [.72, POSES.tuck], [1, POSES.land]], t.u),
        knock: () => track([[0, POSES.hit], [.16, POSES.hit], [.42, POSES.down], [1, POSES.down]], t.u),
        drop: () => { const k = calm() ? 0 : Math.sin(t.u * 26) * 7; return { ...POSES.drop, ay: -18 + k, by: -11 - k, cy: -15 - k, dy: -10 + k }; }
      }[t.type]();
      return blend(base, goal, t.w);
    }

    /* Eğim, gövdenin ortasından döndürür */
    const tilt = (p, put) => {
      const c = Math.cos(p.pitch * RAD), s = Math.sin(p.pitch * RAD);
      const oy = -20;
      return ([x, y]) => put([x * c - (y - oy) * s, oy + x * s + (y - oy) * c]);
    };

    function joints(p, put) {
      const at = tilt(p, put);
      const shoulder = [p.sx, p.sy], hip = [p.rx, p.ry];
      const head = [p.sx + p.hx, p.sy + p.hy];
      const mid = [(p.sx + p.rx) / 2, (p.sy + p.ry) / 2 - p.arch];
      const leg = (root, x, y, side, size) => {
        const end = [x, y - 2.6];
        const knee = bend(root, end, 25, side);
        knee[1] = Math.min(knee[1], Math.max(end[1], root[1]) - 1);
        return [hose(at(root), at(knee), at(end), size), cap(at([x - 1, y - 2.6]), at([x + 3.2, y - 2.4]), 2.9, 2.4)];
      };
      return {
        at, head, mid, shoulder, hip,
        a: leg([p.sx + 1, p.sy + 5], p.ax, p.ay, -1, 3.1), b: leg([p.sx - 2, p.sy + 5], p.bx, p.by, -1, 2.8),
        c: leg([p.rx, p.ry + 4], p.cx, p.cy, 1, 3.6), d: leg([p.rx - 2, p.ry + 4], p.dx, p.dy, 1, 3.2)
      };
    }

    return {
      center: [0, -22], nose: 18, // gövde öne uzun
      run, idle, pose,
      reset: () => tail.reset(),
      secondary(p, put, dt, time, moving) {
        const at = tilt(p, put);
        const anchor = at([p.rx - 5, p.ry - 3]);
        const tip = at([p.rx - 26, p.ry - 14]);
        const d = Math.hypot(tip[0] - anchor[0], tip[1] - anchor[1]) || 1;
        tail.step(anchor, dt, {
          wind: moving ? -260 : 0, gravity: moving ? -20 : -60, flutter: calm() ? 0 : moving ? 520 : 170, time: moving ? time : time * .3,
          rest: [(tip[0] - anchor[0]) / d, (tip[1] - anchor[1]) / d], stiff: 190
        });
      },
      draw(p, put, x, { t, time, cheer, ghost }) {
        const at2 = (q) => { const s = put(q); return [s[0] + x, s[1]]; };
        const j = joints(p, at2);
        const body = [
          cap(j.at(j.hip), j.at(j.mid), 8.6, 7.6), cap(j.at(j.mid), j.at(j.shoulder), 7.6, 8.2),
          cap(j.at(j.shoulder), j.at(j.head), 6.2, 6.4)
        ];
        const turn = p.ha * RAD;
        const onHead = (hx, hy) => j.at([j.head[0] + hx * Math.cos(turn) - hy * Math.sin(turn), j.head[1] + hx * Math.sin(turn) + hy * Math.cos(turn)]);
        const ear = (ox) => shape([onHead(ox - 3.4, -5.5), onHead(mix(ox - .5, ox - 9, p.ear), mix(-16, -10.5, p.ear)), onHead(ox + 3.4, -5.8)], .6);
        const skull = [cap(onHead(-.5, 0), onHead(1.5, .4), 8.4, 8), cap(onHead(4, 2.4), onHead(7.2, 3), 4.8, 3.6)];
        const tailParts = chainParts(tail.points(), x, 3.6, 2.3);
        if (ghost) {
          for (const part of [...body, ...skull, ...j.a, ...j.c]) paint(part, ghost);
          return;
        }
        group([...j.b, ...j.d], NEON_DIM, BODY_FAR, 1.2);
        group([...tailParts, ...body, ...j.c], NEON, BODY, 1.5);
        group(j.a, NEON, BODY, 1.1);
        paint(body[1], NEON, -1);
        group([ear(-3.2), ear(3.6), ...skull], NEON, BODY, 1.4);
        // Kuyruk ucu, sırt çizgileri ve tasma
        for (const part of tailParts.slice(-2)) paint(part, "#ff83cd");
        const along = (k, side) => {
          const [from, to, f] = k < .5 ? [j.hip, j.mid, k * 2] : [j.mid, j.shoulder, k * 2 - 1];
          const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy) || 1;
          return j.at([from[0] + dx * f - dy / l * side, from[1] + dy * f + dx / l * side]);
        };
        for (const k of [.12, .4, .68]) paint(cap(along(k, -7.4), along(k - .05, -2), 1.5, .7), BODY);
        const neck = (k, side) => {
          const dx = j.head[0] - j.shoulder[0], dy = j.head[1] - j.shoulder[1], l = Math.hypot(dx, dy) || 1;
          return j.at([j.shoulder[0] + dx * k - dy / l * side, j.shoulder[1] + dy * k + dx / l * side]);
        };
        paint(hose(neck(.42, -6.6), neck(.52, 0), neck(.42, 6.6), 1.4), "#ff83cd");
        const tag = neck(.42, 8);
        paint(cap(tag, tag, 2.2), "#ff83cd");
        const blink = !calm() && frac(time / 3.1) < .045;
        ctx.strokeStyle = BODY;
        ctx.lineWidth = 1.9;
        ctx.lineCap = "round";
        for (const ex of [.4, 6]) {
          if (t.type === "knock" || t.type === "drop") {
            ctx.strokeStyle = "#c01f6e";
            for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(...onHead(ex - 1.8, -1 - 1.8 * s)); ctx.lineTo(...onHead(ex + 1.8, -1 + 1.8 * s)); ctx.stroke(); }
          } else if (cheer || blink || t.type === "slide") {
            ctx.beginPath(); ctx.moveTo(...onHead(ex - 1.9, -.4)); ctx.quadraticCurveTo(...onHead(ex, cheer ? -3.2 : .4), ...onHead(ex + 1.9, -.4)); ctx.stroke();
          } else {
            paint(cap(onHead(ex, -2), onHead(ex, .4), 1.9), BODY);
            const glint = onHead(ex + .6, -2.2);
            paint(cap(glint, glint, .7), "#ffffff");
          }
        }
        const nose = onHead(10, 2.2);
        paint(cap(nose, nose, 1.2), "#ff83cd");
      }
    };
  }

  /* ================= GÖLGE: gerçekçi oranlı, yüzsüz koşucu ================= */
  function shade() {
    const ribbon = chain(9, 4.8);
    const BONE = { thigh: 19, shin: 19, foot: 8.5, heel: 2.6, torso: 22, upper: 12.5, fore: 12 };
    const P = (tn, kn, an, tf, kf, af, lean, head, un, en, uf, ef) => ({ tn, kn, an, tf, kf, af, lean, head, un, en, uf, ef });
    const STRIDE = [
      [0, 31, 16, 10], [.1, 17, 33, 0], [.24, -6, 26, 0], [.38, -31, 13, -34], [.48, -33, 46, -66],
      [.6, -6, 104, -76], [.73, 38, 112, -42], [.85, 60, 74, -4], [.94, 48, 30, 12]
    ];
    const POSES = {
      crouch: P(48, 78, 0, 6, 62, -12, 34, 10, -48, 40, -34, 40),
      launch: P(66, 88, -10, -36, 8, -58, 10, -6, 118, 50, -50, 40),
      hurdle: P(84, 22, 14, -2, 108, -50, 24, 4, 62, 34, -62, 46),
      land: P(40, 16, 12, -12, 62, -50, 14, 4, -30, 50, 40, 60),
      slide: P(87, 2, 62, 86, 152, -40, -83, -62, 74, 14, -96, 10),
      lunge: P(78, 104, -20, -72, 8, -84, 58, 24, 98, 6, -84, 22),
      flipStart: P(34, 60, 0, 20, 62, 0, -10, -18, 150, 12, 138, 16),
      tuck: P(112, 128, -30, 104, 124, -30, 34, 34, 74, 66, 66, 70),
      flipLand: P(52, 74, 2, 14, 70, -8, 40, 8, -20, 34, 46, 40),
      hit: P(62, 36, 30, 24, 60, 10, -34, -38, 118, 30, 92, 40),
      down: P(88, 40, 40, 90, 8, 70, -88, -80, -152, 24, -60, 20),
      drop: P(58, 72, -30, -24, 84, -60, 8, -22, 152, 30, 120, 60)
    };
    const at = (phase) => {
      const p = frac(phase), count = STRIDE.length;
      let i = count - 1;
      while (STRIDE[i][0] > p) i--;
      const key = (n) => STRIDE[(n + count) % count];
      const t = (p - STRIDE[i][0]) / ((i + 1 < count ? STRIDE[i + 1][0] : 1) - STRIDE[i][0]);
      return [1, 2, 3].map((k) => {
        const [a, b, c, d] = [key(i - 1)[k], key(i)[k], key(i + 1)[k], key(i + 2)[k]];
        return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      });
    };
    const withGround = (p, hop = 0) => ({ ...p, hop, sq: 1 });

    function run(p) {
      const n = at(p), f = at(p + .5), s = Math.cos(p * TURN);
      return withGround(P(n[0], n[1], n[2], f[0], f[1], f[2], 15 + Math.sin(p * TURN * 2) * 1.8, 5,
        -6 - s * 52, 88 - s * 20, -6 + s * 52, 88 + s * 20), Math.max(0, Math.sin((p - .36) * TURN * 2)) * 3.2);
    }
    function idle(time) {
      const b = calm() ? 0 : Math.sin(time * 2.3);
      return withGround(P(16 + b, 22 + b * 2, 0, -10 + b, 14 + b * 2, 0, 9 + b * 1.4, -2, -16 + b * 3, 52, 22 - b * 3, 62));
    }
    function pose(t, base) {
      const goal = {
        run: () => base, crouch: () => POSES.crouch, slide: () => POSES.slide,
        jump: () => track([[0, POSES.launch], [.16, POSES.launch], [.42, POSES.hurdle], [.7, POSES.hurdle], [1, POSES.land]], t.u),
        dash: () => track([[0, POSES.launch], [.2, POSES.lunge], [.74, POSES.lunge], [1, POSES.land]], t.u),
        back: () => track([[0, POSES.flipStart], [.14, POSES.flipStart], [.38, POSES.tuck], [.7, POSES.tuck], [1, POSES.flipLand]], t.u),
        knock: () => track([[0, POSES.hit], [.16, POSES.hit], [.42, POSES.down], [1, POSES.down]], t.u),
        drop: () => { const k = calm() ? 0 : Math.sin(t.u * 24) * 22; return { ...POSES.drop, un: 152 + k, uf: 120 - k, tn: 58 - k, tf: -24 + k }; }
      }[t.type]();
      return blend(base, withGround(goal), t.w);
    }
    function solve(p) {
      const down = (o, l, a) => [o[0] + Math.sin(a * RAD) * l, o[1] + Math.cos(a * RAD) * l];
      const up = (o, l, a) => down(o, -l, -a);
      const leg = (x, thigh, knee, foot) => {
        const h = [x, 0], k = down(h, BONE.thigh, thigh), a = down(k, BONE.shin, thigh - knee);
        const d = [Math.cos(foot * RAD), -Math.sin(foot * RAD)];
        return { h, k, a, toe: [a[0] + d[0] * BONE.foot, a[1] + d[1] * BONE.foot + 2], heel: [a[0] - d[0] * BONE.heel, a[1] - d[1] * BONE.heel + 2] };
      };
      const chest = up([0, 0], BONE.torso, p.lean), neck = up(chest, 3, mix(p.lean, p.head, .5)), head = up(neck, 8, p.head);
      const arm = (x, a, e) => { const s0 = up([0, 0], BONE.torso - 2.5, p.lean), s = [s0[0] + x, s0[1]], k = down(s, BONE.upper, a); return { s, k, h: down(k, BONE.fore, a + e) }; };
      const j = { chest, neck, head, n: leg(.6, p.tn, p.kn, p.an), f: leg(-.6, p.tf, p.kf, p.af), un: arm(-1, p.un, p.en), uf: arm(1.6, p.uf, p.ef) };
      let low = Math.max(6, chest[1] + 8, head[1] + 7);
      for (const l of [j.n, j.f]) low = Math.max(low, l.k[1] + 4, l.a[1] + 3, l.toe[1] + 2, l.heel[1] + 2);
      const set = ([x, y]) => [x, y - low - p.hop];
      return { j, set };
    }
    return {
      center: [0, -36],
      run, idle, pose,
      reset: () => ribbon.reset(),
      secondary(p, put, dt, time, moving) {
        const { j, set } = solve(p);
        ribbon.step(put(set([j.head[0] - 5, j.head[1] + 1])), dt, { wind: moving ? -1300 : -60, gravity: 320, flutter: calm() ? 0 : moving ? 700 : 70, time, rest: [-.9, .4] });
      },
      draw(p, put, x, { ghost }) {
        const { j, set } = solve(p);
        const q = (point) => { const s = put(set(point)); return [s[0] + x, s[1]]; };
        const leg = (l) => [cap(q(l.h), q(l.k), 5.2, 3.8), cap(q(l.k), q(l.a), 3.7, 2.2), cap(q(l.heel), q(l.toe), 2.3, 1.7)];
        const arm = (a) => [cap(q(a.s), q(a.k), 3.5, 2.8), cap(q(a.k), q(a.h), 2.8, 2)];
        const trunk = [cap(q([0, 0]), q(j.chest), 5.4, 6.6), cap(q(j.chest), q(j.neck), 4.4, 3.2), cap(q(j.head), q(j.head), 6.8)];
        if (ghost) {
          for (const part of [...leg(j.f), ...leg(j.n), ...trunk]) paint(part, ghost);
          return;
        }
        group([...arm(j.uf)], NEON_DIM, BODY, 1.2);
        group([...leg(j.f)], NEON_DIM, BODY, 1.2);
        group(chainParts(ribbon.points(), x, 2.4, .8), "#ff83cd", BODY, 1.1);
        group([...leg(j.n), ...trunk], NEON, BODY, 1.4);
        group([...arm(j.un)], NEON, BODY, 1.2);
        // Alın bandı
        const a = p.head * RAD;
        const band = (fx, fy) => q([j.head[0] + Math.cos(a) * fx + Math.sin(a) * fy, j.head[1] + Math.sin(a) * fx - Math.cos(a) * fy]);
        paint(hose(band(-6.6, 1.2), band(0, 2.8), band(6.6, 2), 1.5), "#ff83cd");
      }
    };
  }

  /* ---------- Ortak akış ---------- */
  const figure = ({ robot, cat, shade }[kind] ?? robot)();
  let phase = 0, shown = null, from = null, fadeAt = -9, lastAction = null, now = null, look = 0, front = null;

  function update(dt, { time, movement, fall, moving, pace, cheerAt = -9, mood = null }) {
    if (moving && !calm() && !(fall && fall.hitAt !== null)) phase += dt * (2.05 + pace * .42);
    const acting = !moving && mood && figure.mood;
    const base = { ...(moving ? figure.run(calm() ? .1 : phase) : acting ? figure.mood(mood, time) : figure.idle(time)), lift: 0, offset: 0, spin: 0 };
    const action = fall ?? (movement && time < movement.end ? movement : moving ? null : mood ?? "idle");
    if (action !== lastAction) { from = shown; fadeAt = time; lastAction = action; }
    const t = timeline(movement, fall, time);
    let target = { ...figure.pose(t, base), lift: t.lift, offset: t.offset, spin: t.spin };
    if (acting && mood === "cheer" && !calm()) target.lift += Math.abs(Math.sin(time * 7)) * 9;
    const fade = clamp((time - fadeAt) / (typeof action === "string" ? .18 : .1 * (movement?.tempo ?? 1)), 0, 1);
    if (from && fade < 1) {
      // Takla bitmeden gelen yeni hamlede tam tur geriye sarılmasın.
      const spin = Math.abs(from.spin) > Math.PI ? from.spin - Math.sign(from.spin) * TURN : from.spin;
      target = blend({ ...from, spin }, target, ease(fade));
    }
    shown = target;
    const gaze = !acting ? 0 : mood === "point" ? -1 : mood === "show" ? 1 : mood === "peek" ? Math.sin(time * 2.4) : 0;
    look = mix(look, gaze, Math.min(1, dt * 11));
    const turn = moving || action === movement && movement ? 0 : 1;
    front = front === null ? turn : mix(front, turn, Math.min(1, dt * 12));
    now = { t, time, look, front, mood: acting ? mood : null, cheer: acting && mood === "cheer" || time - cheerAt >= 0 && time - cheerAt < .45 && !fall };
    figure.secondary(shown, placer(shown, figure.center), dt, time, moving && !fall, front);
  }

  function draw(x, movement, time) {
    if (!shown) return;
    const put = placer(shown, figure.center);
    const lift = Math.max(0, shown.lift);
    const reach = 38 / (1 + lift / 60);
    if (shown.lift > -30) {
      const shadow = ctx.createRadialGradient(x + shown.offset, 1, 1, x + shown.offset, 1, reach);
      shadow.addColorStop(0, GLOW + "66");
      shadow.addColorStop(1, GLOW + "00");
      ctx.fillStyle = shadow;
      ctx.fillRect(x + shown.offset - reach, -3, reach * 2, 8);
    }
    const dashing = (skin.trail || movement?.type === "dash") && movement && time > movement.start && time < movement.end;
    if (dashing && !calm()) {
      for (let i = 3; i > 0; i--) {
        ctx.globalAlpha = .2 - i * .04;
        figure.draw(shown, put, x - i * 16, { ...now, ghost: skin.ghost ?? "#70ebeb" });
      }
      ctx.globalAlpha = 1;
    }
    figure.draw(shown, put, x, now);
  }

  /* O anki duruşun soluk bir resmi; "donan bilgisayar" izlerinde kullanılır. */
  function bake(ratio, { w, h, x, y }) {
    if (!shown) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * ratio);
    canvas.height = Math.ceil(h * ratio);
    const main = ctx;
    ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.translate(x, y);
    figure.draw(shown, placer(shown, figure.center), 0, now);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#9fb4c499";
    ctx.fillRect(-x, -y, w, h);
    ctx = main;
    return canvas;
  }

  function reset() {
    phase = look = 0;
    front = null;
    shown = from = lastAction = now = null;
    fadeAt = -9;
    figure.reset();
  }

  // Robotun gösterilen yüksekliği ve ileri-geri kayması (tuşlar robotu izler)
  const place = () => (shown ? { lift: shown.lift, offset: shown.offset } : { lift: 0, offset: 0 });

  return { update, draw, bake, reset, place, nose: figure.nose ?? 0 };
}
