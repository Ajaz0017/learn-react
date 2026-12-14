// Face lenses + colour filters drawn on a 2D canvas using MediaPipe face landmarks (478 points).

export const FILTERS = [
  { id: 'none', name: 'Normal', icon: '✨' },
  { id: 'beauty', name: 'Beauty', icon: '💄', face: true },
  { id: 'fresh', name: 'Fresh glow', icon: '🌷', face: true, tone: 'soft' },
  { id: 'puppy', name: 'Puppy', icon: '🐶', face: true },
  { id: 'hearts', name: 'In love', icon: '😍', face: true },
  { id: 'crown', name: 'Royal', icon: '👑', face: true },
  { id: 'shades', name: 'Cool', icon: '😎', face: true },
  { id: 'blush', name: 'Blush', icon: '🌸', face: true, tone: 'glow' },
  { id: 'bunny', name: 'Bunny', icon: '🐰', face: true },
  { id: 'cat', name: 'Kitty', icon: '🐱', face: true },
  { id: 'spider', name: 'Web mask', icon: '🕸️', face: true },
  { id: 'vintage', name: 'Vintage', icon: '🎞️', tone: 'vintage' },
  { id: 'bw', name: 'Noir', icon: '🖤', tone: 'bw' },
  { id: 'warm', name: 'Golden', icon: '🌅', tone: 'warm' },
  { id: 'cool', name: 'Ice', icon: '🧊', tone: 'cool' },
  { id: 'glow', name: 'Dreamy', icon: '💖', tone: 'glow' },
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function geometry(lm, W, H) {
  const P = (i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const left = P(234), right = P(454), top = P(10), chin = P(152);
  const faceW = dist(left, right);
  const faceH = dist(top, chin);
  const angle = Math.atan2(right.y - left.y, right.x - left.x);
  const up = { x: (top.x - chin.x) / faceH, y: (top.y - chin.y) / faceH };
  const headTop = { x: top.x + up.x * faceH * 0.1, y: top.y + up.y * faceH * 0.1 };
  return {
    P, faceW, faceH, angle, headTop,
    center: mid(top, chin),
    eyeL: mid(P(33), P(133)),
    eyeR: mid(P(362), P(263)),
    nose: P(4),
    mouthTop: P(13),
    mouthBottom: P(14),
    cheekL: P(50),
    cheekR: P(280),
    mouthOpen: dist(P(13), P(14)) / faceH,
  };
}

/** Run fn with the origin at p, rotated with the head. */
function at(ctx, p, angle, fn) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  fn();
  ctx.restore();
}

function ellipse(ctx, x, y, rx, ry, rot, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function heartPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.5, -s * 1.05, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.5, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
  ctx.closePath();
}

function drawHeart(ctx, s, color = '#ff2d6f') {
  const g = ctx.createRadialGradient(-s * 0.25, -s * 0.4, s * 0.05, 0, 0, s);
  g.addColorStop(0, '#ff9ec0');
  g.addColorStop(1, color);
  heartPath(ctx, s);
  ctx.fillStyle = g;
  ctx.fill();
}

function star(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#ffd1f0';
  ctx.shadowBlur = r * 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 ? r * 0.25 : r;
    const a = (i * Math.PI) / 4;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------- particles (floating hearts) ----------
const particles = [];
function updateParticles(ctx, g, t) {
  if (particles.length < 14 && Math.random() < 0.18) {
    const side = Math.random() < 0.5 ? -1 : 1;
    particles.push({
      x: g.center.x + side * g.faceW * (0.55 + Math.random() * 0.35),
      y: g.center.y + g.faceH * (Math.random() * 0.4),
      s: g.faceW * (0.05 + Math.random() * 0.06),
      v: g.faceH * (0.006 + Math.random() * 0.006),
      life: 1,
      wob: Math.random() * 6,
    });
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.y -= p.v;
    p.life -= 0.012;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 1.5);
    ctx.translate(p.x + Math.sin(t / 300 + p.wob) * p.s * 0.6, p.y);
    drawHeart(ctx, p.s, '#ff3d7f');
    ctx.restore();
  }
}

// ---------- lenses ----------
const LENSES = {
  puppy(ctx, g, t) {
    const { faceW: w, faceH: h } = g;
    at(ctx, g.center, g.angle, () => {
      for (const s of [-1, 1]) {
        const x = s * w * 0.46, y = -h * 0.42, rot = s * 0.35;
        ellipse(ctx, x, y, w * 0.17, w * 0.3, rot, '#7a4a26');
        ellipse(ctx, x + s * w * 0.01, y + w * 0.03, w * 0.1, w * 0.2, rot, '#e79bb0');
      }
    });
    if (g.mouthOpen > 0.07) {
      at(ctx, g.mouthBottom, g.angle, () => {
        const len = w * (0.14 + Math.min(0.25, g.mouthOpen) * 0.9) * (1 + Math.sin(t / 120) * 0.05);
        ctx.beginPath();
        ctx.moveTo(-w * 0.09, -w * 0.02);
        ctx.quadraticCurveTo(-w * 0.11, len, 0, len * 1.05);
        ctx.quadraticCurveTo(w * 0.11, len, w * 0.09, -w * 0.02);
        ctx.fillStyle = '#ff6f91';
        ctx.fill();
        ctx.strokeStyle = '#d94d70';
        ctx.lineWidth = w * 0.01;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, len * 0.7);
        ctx.stroke();
      });
    }
    at(ctx, g.nose, g.angle, () => {
      ellipse(ctx, 0, -w * 0.01, w * 0.09, w * 0.065, 0, '#1b1212');
      ellipse(ctx, -w * 0.03, -w * 0.035, w * 0.025, w * 0.015, -0.3, 'rgba(255,255,255,0.7)');
    });
  },

  hearts(ctx, g, t) {
    const pulse = 1 + Math.sin(t / 160) * 0.12;
    for (const eye of [g.eyeL, g.eyeR]) {
      at(ctx, eye, g.angle, () => {
        ctx.scale(pulse, pulse);
        drawHeart(ctx, g.faceW * 0.15);
      });
    }
    updateParticles(ctx, g, t);
  },

  crown(ctx, g, t) {
    const w = g.faceW * 0.78, hgt = g.faceW * 0.36;
    at(ctx, g.headTop, g.angle, () => {
      ctx.translate(0, -hgt * 0.15);
      const grad = ctx.createLinearGradient(0, -hgt, 0, 0);
      grad.addColorStop(0, '#fff3a8');
      grad.addColorStop(0.5, '#ffcc33');
      grad.addColorStop(1, '#d99100');
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(-w / 2, -hgt * 0.55);
      ctx.lineTo(-w * 0.28, -hgt * 0.25);
      ctx.lineTo(-w * 0.14, -hgt);
      ctx.lineTo(0, -hgt * 0.35);
      ctx.lineTo(w * 0.14, -hgt);
      ctx.lineTo(w * 0.28, -hgt * 0.25);
      ctx.lineTo(w / 2, -hgt * 0.55);
      ctx.lineTo(w / 2, 0);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(255,200,0,0.6)';
      ctx.shadowBlur = w * 0.08;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#c47f00';
      ctx.fillRect(-w / 2, -hgt * 0.12, w, hgt * 0.12);
      const gems = [['#ff3d7f', -w * 0.28], ['#38bdf8', 0], ['#a855f7', w * 0.28]];
      for (const [c, x] of gems) ellipse(ctx, x, -hgt * 0.06, w * 0.045, w * 0.045, 0, c);
      for (const [x, y] of [[-w / 2, -hgt * 0.55], [-w * 0.14, -hgt], [w * 0.14, -hgt], [w / 2, -hgt * 0.55]]) {
        ellipse(ctx, x, y, w * 0.035, w * 0.035, 0, '#fff7cc');
      }
      star(ctx, w * 0.3, -hgt * 0.7, w * 0.07, 0.5 + 0.5 * Math.sin(t / 200));
      star(ctx, -w * 0.38, -hgt * 0.9, w * 0.05, 0.5 + 0.5 * Math.cos(t / 260));
    });
  },

  shades(ctx, g) {
    const eyeDist = Math.hypot(g.eyeR.x - g.eyeL.x, g.eyeR.y - g.eyeL.y);
    const lw = g.faceW * 0.36, lh = g.faceW * 0.21;
    at(ctx, mid(g.eyeL, g.eyeR), g.angle, () => {
      ctx.lineWidth = g.faceW * 0.025;
      ctx.strokeStyle = '#111';
      ctx.beginPath();
      ctx.moveTo(-eyeDist / 2 + lw * 0.42, -lh * 0.2);
      ctx.quadraticCurveTo(0, -lh * 0.45, eyeDist / 2 - lw * 0.42, -lh * 0.2);
      ctx.stroke();
      for (const s of [-1, 1]) {
        const cx = (s * eyeDist) / 2;
        const grad = ctx.createLinearGradient(cx, -lh / 2, cx, lh / 2);
        grad.addColorStop(0, '#2b2b45');
        grad.addColorStop(1, '#0b0b12');
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2, -lh / 2, lw, lh, [lh * 0.25, lh * 0.25, lh * 0.5, lh * 0.5]);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(cx - lw * 0.3, -lh / 2);
        ctx.lineTo(cx - lw * 0.1, -lh / 2);
        ctx.lineTo(cx - lw * 0.4, lh / 2);
        ctx.lineTo(cx - lw * 0.6, lh / 2);
        ctx.fill();
        ctx.restore();
      }
    });
  },

  blush(ctx, g, t) {
    for (const c of [g.cheekL, g.cheekR]) {
      const r = g.faceW * 0.16;
      const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      grad.addColorStop(0, 'rgba(255,105,150,0.45)');
      grad.addColorStop(1, 'rgba(255,105,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const spots = [[-0.6, -0.55], [0.62, -0.4], [-0.5, 0.1], [0.55, 0.25], [0, -0.85]];
    spots.forEach(([dx, dy], i) => {
      at(ctx, g.center, g.angle, () => star(ctx, dx * g.faceW, dy * g.faceH, g.faceW * 0.05, 0.4 + 0.6 * Math.abs(Math.sin(t / 300 + i))));
    });
  },

  bunny(ctx, g) {
    const w = g.faceW;
    at(ctx, g.headTop, g.angle, () => {
      for (const s of [-1, 1]) {
        const x = s * w * 0.2, y = -w * 0.38, rot = s * 0.18;
        ellipse(ctx, x, y, w * 0.11, w * 0.4, rot, '#fafafa');
        ellipse(ctx, x, y + w * 0.03, w * 0.06, w * 0.3, rot, '#ffb3c6');
      }
    });
    at(ctx, g.nose, g.angle, () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.05, -w * 0.03);
      ctx.lineTo(w * 0.05, -w * 0.03);
      ctx.lineTo(0, w * 0.03);
      ctx.closePath();
      ctx.fillStyle = '#ff8fab';
      ctx.fill();
    });
    if (g.mouthOpen > 0.04) {
      at(ctx, g.mouthTop, g.angle, () => {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = w * 0.005;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.roundRect(s > 0 ? 0 : -w * 0.06, -w * 0.01, w * 0.06, w * 0.08, w * 0.012);
          ctx.fill();
          ctx.stroke();
        }
      });
    }
  },

  cat(ctx, g) {
    const w = g.faceW;
    at(ctx, g.headTop, g.angle, () => {
      for (const s of [-1, 1]) {
        const bx = s * w * 0.3;
        ctx.beginPath();
        ctx.moveTo(bx - w * 0.16, w * 0.05);
        ctx.lineTo(bx + s * w * 0.06, -w * 0.32);
        ctx.lineTo(bx + w * 0.16, w * 0.05);
        ctx.closePath();
        ctx.fillStyle = '#2d2433';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(bx - w * 0.09, w * 0.02);
        ctx.lineTo(bx + s * w * 0.045, -w * 0.2);
        ctx.lineTo(bx + w * 0.09, w * 0.02);
        ctx.closePath();
        ctx.fillStyle = '#ff9fbf';
        ctx.fill();
      }
    });
    at(ctx, g.nose, g.angle, () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.04, -w * 0.02);
      ctx.lineTo(w * 0.04, -w * 0.02);
      ctx.lineTo(0, w * 0.025);
      ctx.closePath();
      ctx.fillStyle = '#ff6f9c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,30,0.85)';
      ctx.lineWidth = w * 0.008;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        for (const dy of [-0.04, 0.01, 0.06]) {
          ctx.beginPath();
          ctx.moveTo(s * w * 0.1, w * 0.03);
          ctx.lineTo(s * w * 0.38, w * (0.03 + dy * 1.6));
          ctx.stroke();
        }
      }
    });
  },
};

// ---------- beauty + mask helpers ----------
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const EYE_L = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_R = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BROW_L = [70, 63, 105, 66, 107];
const BROW_R = [300, 293, 334, 296, 336];

function addPoly(ctx, g, idx, grow = 1) {
  const c = idx.reduce((a, i) => { const p = g.P(i); return { x: a.x + p.x / idx.length, y: a.y + p.y / idx.length }; }, { x: 0, y: 0 });
  idx.forEach((i, k) => {
    const p = g.P(i);
    const x = c.x + (p.x - c.x) * grow, y = c.y + (p.y - c.y) * grow;
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
}

let softCanvas = null;
/** Skin smoothing: a soft (downscaled) copy of the frame, clipped to the face minus eyes/brows/lips. */
function smoothSkin(ctx, g, strength = 0.5) {
  const canvas = ctx.canvas;
  const sw = Math.max(1, Math.round(canvas.width / 7)), sh = Math.max(1, Math.round(canvas.height / 7));
  softCanvas ||= document.createElement('canvas');
  if (softCanvas.width !== sw || softCanvas.height !== sh) { softCanvas.width = sw; softCanvas.height = sh; }
  const sctx = softCanvas.getContext('2d');
  sctx.drawImage(canvas, 0, 0, sw, sh);

  ctx.save();
  ctx.beginPath();
  addPoly(ctx, g, FACE_OVAL, 0.96);
  addPoly(ctx, g, EYE_L, 1.5);
  addPoly(ctx, g, EYE_R, 1.5);
  addPoly(ctx, g, BROW_L, 1.25);
  addPoly(ctx, g, BROW_R, 1.25);
  addPoly(ctx, g, LIPS_OUTER, 1.1);
  ctx.clip('evenodd'); // clip is fixed in device space, so we can reset the transform below
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = strength;
  ctx.drawImage(softCanvas, 0, 0, canvas.width, canvas.height);
  // gentle brighten
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffe4ec';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function tintLips(ctx, g, color, alpha) {
  ctx.save();
  ctx.beginPath();
  addPoly(ctx, g, LIPS_OUTER);
  addPoly(ctx, g, LIPS_INNER);
  ctx.clip('evenodd');
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(g.center.x - g.faceW, g.center.y - g.faceH, g.faceW * 2, g.faceH * 2);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = alpha * 0.35;
  ctx.fill();
  ctx.restore();
}

function cheekGlow(ctx, g, color, alpha) {
  for (const c of [g.cheekL, g.cheekR]) {
    const r = g.faceW * 0.17;
    const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    grad.addColorStop(0, color.replace('A', alpha));
    grad.addColorStop(1, color.replace('A', 0));
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function eyeSparkle(ctx, g, t) {
  [g.eyeL, g.eyeR].forEach((e, i) => {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const r = g.faceW * 0.035;
    const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r * 2.5);
    grad.addColorStop(0, `rgba(255,255,255,${0.25 + 0.1 * Math.sin(t / 400 + i)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

Object.assign(LENSES, {
  // Glam: smooth skin, rosy lips, soft blush
  beauty(ctx, g) {
    smoothSkin(ctx, g, 0.55);
    tintLips(ctx, g, '#e0115f', 0.75);
    cheekGlow(ctx, g, 'rgba(255,90,140,A)', 0.55);
  },

  // Natural: lighter smoothing, peachy cheeks, bright eyes, sparkles
  fresh(ctx, g, t) {
    smoothSkin(ctx, g, 0.4);
    tintLips(ctx, g, '#ff7a8a', 0.45);
    cheekGlow(ctx, g, 'rgba(255,160,120,A)', 0.45);
    eyeSparkle(ctx, g, t);
    at(ctx, g.center, g.angle, () => {
      [[-0.62, -0.5], [0.6, -0.62], [0.68, 0.15]].forEach(([dx, dy], i) =>
        star(ctx, dx * g.faceW, dy * g.faceH, g.faceW * 0.035, 0.3 + 0.7 * Math.abs(Math.sin(t / 350 + i * 2))),
      );
    });
  },

  // Red web mask with big white eyes
  spider(ctx, g) {
    const oval = FACE_OVAL.map((i) => g.P(i));
    const hub = g.nose;
    ctx.save();
    ctx.beginPath();
    addPoly(ctx, g, FACE_OVAL, 1.04);
    const grad = ctx.createRadialGradient(hub.x, hub.y - g.faceH * 0.1, g.faceW * 0.1, hub.x, hub.y, g.faceW * 0.8);
    grad.addColorStop(0, '#e0242f');
    grad.addColorStop(1, '#8e0d16');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.94;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.clip();

    // web: spokes from the nose to the face edge + rings between them
    ctx.strokeStyle = 'rgba(10,0,0,0.85)';
    ctx.lineWidth = Math.max(1.2, g.faceW * 0.008);
    ctx.lineJoin = 'round';
    const spokes = oval.filter((_, i) => i % 2 === 0);
    ctx.beginPath();
    for (const p of spokes) { ctx.moveTo(hub.x, hub.y); ctx.lineTo(hub.x + (p.x - hub.x) * 1.15, hub.y + (p.y - hub.y) * 1.15); }
    ctx.stroke();
    for (const f of [0.18, 0.34, 0.5, 0.66, 0.82, 0.98]) {
      ctx.beginPath();
      spokes.forEach((p, i) => {
        const q = spokes[(i + 1) % spokes.length];
        const a = { x: hub.x + (p.x - hub.x) * f, y: hub.y + (p.y - hub.y) * f };
        const b = { x: hub.x + (q.x - hub.x) * f, y: hub.y + (q.y - hub.y) * f };
        const m = mid(a, b);
        const sag = { x: m.x + (hub.x - m.x) * 0.12, y: m.y + (hub.y - m.y) * 0.12 }; // web sags toward the centre
        if (i === 0) ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(sag.x, sag.y, b.x, b.y);
      });
      ctx.stroke();
    }

    // eyes
    for (const [eye, s] of [[g.eyeL, -1], [g.eyeR, 1]]) {
      at(ctx, eye, g.angle, () => {
        const w = g.faceW * 0.2, h = g.faceW * 0.13;
        ctx.beginPath();
        ctx.moveTo(-s * w * 0.75, h * 0.35);
        ctx.quadraticCurveTo(-s * w * 0.9, -h * 0.9, s * w * 0.55, -h * 0.75);
        ctx.quadraticCurveTo(s * w * 1.05, -h * 0.2, s * w * 0.35, h * 0.65);
        ctx.quadraticCurveTo(-s * w * 0.2, h * 0.95, -s * w * 0.75, h * 0.35);
        ctx.closePath();
        ctx.fillStyle = '#f8f8ff';
        ctx.fill();
        ctx.lineWidth = g.faceW * 0.03;
        ctx.strokeStyle = '#0a0a0a';
        ctx.stroke();
      });
    }
    ctx.restore();
  },
});

export function drawLens(ctx, filterId, faces, W, H, t) {
  const lens = LENSES[filterId];
  if (!lens) return;
  if (!faces?.length) {
    if (filterId === 'hearts') particles.length = 0;
    return;
  }
  for (const lm of faces) lens(ctx, geometry(lm, W, H), t);
}

// ---------- colour tones (composite ops: fast and supported everywhere) ----------
function wash(ctx, W, H, op, color, alpha) {
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
}

function vignette(ctx, W, H, color, strength) {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, color);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = strength;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function applyTone(ctx, tone, W, H) {
  if (!tone) return;
  ctx.save();
  switch (tone) {
    case 'bw':
      wash(ctx, W, H, 'saturation', '#000', 1);
      wash(ctx, W, H, 'soft-light', '#fff', 0.15);
      vignette(ctx, W, H, '#000', 0.5);
      break;
    case 'vintage':
      wash(ctx, W, H, 'saturation', '#808080', 0.45);
      wash(ctx, W, H, 'soft-light', '#d9964f', 0.55);
      wash(ctx, W, H, 'screen', '#3b2412', 0.35);
      vignette(ctx, W, H, '#1a0d00', 0.55);
      break;
    case 'warm':
      wash(ctx, W, H, 'soft-light', '#ff9a3c', 0.5);
      wash(ctx, W, H, 'screen', '#ffcf7a', 0.08);
      break;
    case 'cool':
      wash(ctx, W, H, 'soft-light', '#3c8dff', 0.5);
      wash(ctx, W, H, 'screen', '#9fd8ff', 0.08);
      break;
    case 'soft':
      wash(ctx, W, H, 'soft-light', '#ffd6c2', 0.35);
      wash(ctx, W, H, 'screen', '#fff0f5', 0.06);
      break;
    case 'glow':
      wash(ctx, W, H, 'screen', '#ff7ac8', 0.12);
      wash(ctx, W, H, 'soft-light', '#ffffff', 0.3);
      vignette(ctx, W, H, 'rgba(236,72,153,0.9)', 0.35);
      break;
  }
  ctx.restore();
}
