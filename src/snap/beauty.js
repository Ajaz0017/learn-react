// GPU beauty pass (WebGL): edge-preserving skin smoothing + skin whitening + photo polish.
// Skin is found per pixel by colour (YCbCr), so there is no face cut-out or visible edge;
// hair, eyes, brows, beard and background keep their detail and colour.

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() {
  uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec2 uv;
uniform sampler2D img;
uniform vec2 px;        // 1 / texture size
uniform float smoothAmt; // 0..1
uniform float whiten;    // 0..1
uniform float polish;    // 0..1  global "smart photo" look
uniform float radius;    // blur radius in pixels

float skinMask(vec3 c) {
  float y  = dot(c, vec3(0.299, 0.587, 0.114));
  float cb = 0.5 + dot(c, vec3(-0.168736, -0.331264, 0.5));
  float cr = 0.5 + dot(c, vec3(0.5, -0.418688, -0.081312));
  float m = smoothstep(0.30, 0.34, cb) * (1.0 - smoothstep(0.50, 0.54, cb))
          * smoothstep(0.51, 0.545, cr) * (1.0 - smoothstep(0.68, 0.72, cr));
  // very dark pixels have unreliable colour (camera noise), so they never count as skin
  return m * smoothstep(0.22, 0.38, y) * (1.0 - smoothstep(0.92, 0.99, y));
}

void main() {
  vec3 c = texture2D(img, uv).rgb;

  // Edge-preserving (bilateral-style) blur: neighbours that differ in colour count less,
  // so pores and blemishes melt away but eyes, brows, beard edges stay sharp.
  vec3 sum = c;
  float wsum = 1.0;
  for (int ring = 1; ring <= 3; ring++) {
    float r = radius * float(ring) / 3.0;
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.785398 + float(ring) * 0.39;
      vec3 s = texture2D(img, uv + vec2(cos(a), sin(a)) * r * px).rgb;
      vec3 d = s - c;
      float w = exp(-dot(d, d) * 90.0);
      sum += s * w;
      wsum += w;
    }
  }
  vec3 smoothC = sum / wsum;
  // detect skin on the denoised colour so the mask itself is smooth, not speckled
  float skin = skinMask(smoothC);
  vec3 col = mix(c, smoothC, smoothAmt * skin);

  // Whitening: log curve lifts mid-tones (dark skin brightens a lot, highlights barely move).
  float b = 1.0 + whiten * 4.0;
  vec3 light = log(col * (b - 1.0) + 1.0) / log(b);
  // calm the yellow/tan cast a little and add a soft rosy warmth
  float luma = dot(light, vec3(0.299, 0.587, 0.114));
  light = mix(light, vec3(luma), 0.12 * whiten);
  light *= vec3(1.0, 0.985, 0.99) + vec3(0.02, 0.0, 0.01) * whiten;
  col = mix(col, light, skin * min(1.0, whiten * 1.2));

  // Global polish: gentle exposure lift, a touch of contrast and vibrance.
  vec3 lifted = log(col * 0.6 + 1.0) / log(1.6);
  col = mix(col, lifted, 0.25 * polish);
  col = (col - 0.5) * (1.0 + 0.08 * polish) + 0.5;
  float l2 = dot(col, vec3(0.299, 0.587, 0.114));
  float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  // vibrance only on mid/bright, non-skin areas (boosting dark areas just amplifies noise)
  col = mix(vec3(l2), col, 1.0 + 0.15 * polish * (1.0 - sat) * (1.0 - skin) * smoothstep(0.25, 0.5, l2));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

let state = null; // { canvas, gl, prog, tex, loc } | false when WebGL is unavailable

function init() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
  if (!gl) return false;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pLoc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(pLoc);
  gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const loc = Object.fromEntries(['img', 'px', 'smoothAmt', 'whiten', 'polish', 'radius'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(loc.img, 0);
  return { canvas, gl, loc };
}

/**
 * Run the beauty pass over the whole 2D canvas in place.
 * opts: { smooth, whiten, polish } each 0..1
 */
export function applyBeauty(ctx, opts) {
  if (state === null) {
    try { state = init(); } catch (err) { console.warn('beauty shader unavailable', err); state = false; }
  }
  if (!state) return;
  const { canvas, gl, loc } = state;
  const src = ctx.canvas;
  const W = src.width, H = src.height;
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
    gl.viewport(0, 0, W, H);
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
  gl.uniform2f(loc.px, 1 / W, 1 / H);
  gl.uniform1f(loc.smoothAmt, opts.smooth ?? 0);
  gl.uniform1f(loc.whiten, opts.whiten ?? 0);
  gl.uniform1f(loc.polish, opts.polish ?? 0);
  gl.uniform1f(loc.radius, Math.max(3, Math.min(W, H) / 90)); // scales with resolution
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}
