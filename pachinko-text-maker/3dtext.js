/* =========================================================
   3dtext.js — 本物の立体文字（Three.js / WebGL）
   - 文字をキャンバスにラスタライズして輪郭を取り出し、
     押し出し＋ベベル＋金属マテリアルの「閉じた立体」を作る
   - どの書体・言語（アラビア語RTL・韓国語・中国語）でも
     文字化けせず、同じシルエットで立体になる
   - 2D側のエフェクトに重ねられるよう、透過キャンバスへ描いて返す
   ========================================================= */
(function () {
"use strict";

if (!window.THREE) {
  window.T3D = {
    supported: function () { return false; },
    build: function () { return null; },
    render: function () { return null; },
    release: function () {},
    clearCache: function () {},
    info: function () { return { ok: false }; }
  };
  return;
}

const THREE = window.THREE;

/* ---------------- constants ---------------- */
const EM = 96;                  /* 輪郭抽出のための1emのピクセル数 */
const THR = 0.5;                /* アルファのしきい値 */
const BEVEL = 0.024;            /* ベベル量（em） */
const MAX_GEO = 240;

/* ---------------- state ---------------- */
let renderer = null, scene = null, camera = null, glcv = null;
let keyLight = null, fillLight = null, rimLight = null, hemi = null;
let inited = false, failed = false, supportState = 0;  /* 0=未判定 1=可 -1=不可 */
let currentRoot = null;
let geoCache = new Map();       /* key -> {face, rim, inkTop, inkBottom, depthEm, rimDepthEm} */
const S3REG = new Set();
let fontEpoch = 0;
let stat = { buildMs: 0, renderMs: 0, glyphs: 0, geoms: 0 };

/* ---------------- small helpers ---------------- */
function cv2d(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function supported() {
  if (failed) return false;
  if (!window.THREE) return false;
  if (inited) return true;
  if (supportState !== 0) return supportState > 0;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
    if (!gl || !gl.getParameter) { failed = true; supportState = -1; return false; }
    /* 判定用に作ったコンテキストは即座に捨てる（コンテキスト数上限対策） */
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  } catch (e) { failed = true; supportState = -1; return false; }
  supportState = 1;
  return true;
}

/* ---------------- environment map ---------------- */
/* スタジオの帯光を等間隔に並べた簡易HDRI（金属の映り込み用） */
function makeEnvTexture() {
  const W = 1024, H = 512;
  const c = cv2d(W, H), g = c.getContext("2d");

  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0.00, "#ffffff");
  gr.addColorStop(0.12, "#eef4ff");
  gr.addColorStop(0.30, "#b9c8dd");
  gr.addColorStop(0.46, "#7d8798");
  gr.addColorStop(0.58, "#3a3f4a");
  gr.addColorStop(0.74, "#241a12");
  gr.addColorStop(0.90, "#120a06");
  gr.addColorStop(1.00, "#000000");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);

  /* 横帯（上＝白銀、中＝暖色、下＝暗い照り返し） */
  function band(y, h, alpha, tint) {
    const bg = g.createLinearGradient(0, y - h, 0, y + h);
    bg.addColorStop(0, "rgba(" + tint + ",0)");
    bg.addColorStop(0.42, "rgba(" + tint + "," + (alpha * 0.85) + ")");
    bg.addColorStop(0.5, "rgba(" + tint + "," + alpha + ")");
    bg.addColorStop(0.58, "rgba(" + tint + "," + (alpha * 0.85) + ")");
    bg.addColorStop(1, "rgba(" + tint + ",0)");
    g.fillStyle = bg;
    g.fillRect(0, y - h, W, h * 2);
  }
  band(H * 0.13, H * 0.040, 1.00, "255,255,255");
  band(H * 0.32, H * 0.070, 0.85, "255,248,232");
  band(H * 0.48, H * 0.035, 0.55, "255,226,170");
  band(H * 0.66, H * 0.045, 0.40, "255,170,80");
  band(H * 0.84, H * 0.060, 0.26, "170,90,30");

  /* 左右の色スポット（暖色と寒色で金属に色が乗る） */
  function spot(x, y, r, tint, a) {
    const sg = g.createRadialGradient(x, y, 0, x, y, r);
    sg.addColorStop(0, "rgba(" + tint + "," + a + ")");
    sg.addColorStop(0.35, "rgba(" + tint + "," + (a * 0.55) + ")");
    sg.addColorStop(1, "rgba(" + tint + ",0)");
    g.fillStyle = sg;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  spot(W * 0.22, H * 0.20, H * 0.30, "255,255,250", 1.00);
  spot(W * 0.78, H * 0.30, H * 0.24, "255,215,150", 0.85);
  spot(W * 0.05, H * 0.42, H * 0.22, "190,230,255", 0.70);
  spot(W * 0.55, H * 0.06, H * 0.20, "255,255,255", 0.95);
  spot(W * 0.92, H * 0.62, H * 0.18, "255,150,60", 0.45);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------------- init ---------------- */
function ensureInit() {
  if (inited) return;
  glcv = document.createElement("canvas");
  glcv.width = 8; glcv.height = 8;
  renderer = new THREE.WebGLRenderer({
    canvas: glcv,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(1);
  renderer.setSize(8, 8, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = true;

  scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const tex = makeEnvTexture();
  const rt = pmrem.fromEquirectangular(tex);
  scene.environment = rt.texture;
  tex.dispose();
  pmrem.dispose();

  hemi = new THREE.HemisphereLight(0xffffff, 0x30231a, 0.30);
  scene.add(hemi);

  keyLight = new THREE.DirectionalLight(0xffffff, 5.2);
  keyLight.position.set(400, -300, 700);
  scene.add(keyLight);

  fillLight = new THREE.DirectionalLight(0x9fd0ff, 1.35);
  fillLight.position.set(-500, 400, 400);
  scene.add(fillLight);

  rimLight = new THREE.DirectionalLight(0xffb060, 1.15);
  rimLight.position.set(-200, -500, -500);
  scene.add(rimLight);

  camera = new THREE.PerspectiveCamera(18, 1, 1, 60000);
  camera.up.set(0, -1, 0);

  inited = true;
  supportState = 1;
  /* コンテキストロスト時は次回の描画で作り直す */
  try {
    glcv.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      inited = false;
      if (currentRoot && scene) { try { scene.remove(currentRoot); } catch (err) {} }
      currentRoot = null;
      S3REG.forEach(function (S3) { S3.root = null; S3.meshList = []; S3.entries.forEach(function (en) { en.node = null; en.mats = null; }); });
    }, false);
  } catch (e) {}
}

/* =========================================================
   contour extraction (marching squares → smooth polygon)
========================================================= */
function maskOf(text, family, weight, boldEm, outlineEm, dir) {
  const em = EM;
  const m = cv2d(8, 8).getContext("2d");
  m.font = weight + " " + em + "px " + family;
  let tw = 1;
  try { tw = Math.max(1, m.measureText(text).width); } catch (e) { tw = em * text.length * 0.6; }
  const pad = Math.ceil(em * 0.45 + outlineEm * em * 2 + 6);
  const cw = Math.ceil(tw + pad * 2);
  const chh = Math.ceil(em * 1.9);
  const cx = cw / 2;
  const baseY = Math.round(em * 1.30);

  function draw(bold, outline) {
    const c = cv2d(cw, chh);
    const g = c.getContext("2d");
    g.font = weight + " " + em + "px " + family;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    g.lineCap = "round";
    try { g.direction = dir || "inherit"; } catch (e) {}
    g.fillStyle = "#fff";
    g.fillText(text, cx, baseY);
    const lw = (bold + outline) * em * 2;
    if (lw > 0.4) {
      g.strokeStyle = "#fff";
      g.lineWidth = lw;
      g.strokeText(text, cx, baseY);
    }
    return g.getImageData(0, 0, cw, chh);
  }

  const fillData = draw(boldEm, 0);
  const rimData = outlineEm > 0 ? draw(boldEm, outlineEm) : fillData;
  const innerEm = outlineEm > 0 ? Math.max(0.011, outlineEm - 0.062) : 0;
  const innerData = innerEm > 0 ? draw(boldEm, innerEm) : fillData;
  return { fillData, rimData, innerData, cw, chh, cx, baseY };
}

/* marching squares */
function contoursOf(img, w, h) {
  const d = img.data;
  const A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[(y * w + x) * 4 + 3] / 255;

  const pts = new Map();          /* edgeKey -> [x,y] */
  const segs = [];                /* {a:key, b:key} */
  const idx = (a, b, c, e) => (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (e ? 8 : 0);

  function edgePoint(key, x0, y0, v0, x1, y1, v1) {
    let p = pts.get(key);
    if (p) return key;
    let t = (THR - v0) / (v1 - v0);
    if (!isFinite(t)) t = 0.5;
    t = clamp(t, 0.001, 0.999);
    pts.set(key, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    return key;
  }

  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const tl = A(x, y), tr = A(x + 1, y), br = A(x + 1, y + 1), bl = A(x, y + 1);
      const a = tl >= THR, b = tr >= THR, c = br >= THR, e = bl >= THR;
      if (a === b && b === c && c === e) continue;
      const kT = "h" + x + "," + y, kB = "h" + x + "," + (y + 1);
      const kL = "v" + x + "," + y, kR = "v" + (x + 1) + "," + y;
      const P = (k, x0, y0, v0, x1, y1, v1) => edgePoint(k, x0, y0, v0, x1, y1, v1);
      const eT = () => P(kT, x, y, tl, x + 1, y, tr);
      const eB = () => P(kB, x, y + 1, bl, x + 1, y + 1, br);
      const eL = () => P(kL, x, y, tl, x, y + 1, bl);
      const eR = () => P(kR, x + 1, y, tr, x + 1, y + 1, br);
      const code = idx(a, b, c, e);
      const add = (k1, k2) => segs.push({ a: k1, b: k2 });
      switch (code) {
        case 1: case 14: add(eT(), eL()); break;
        case 2: case 13: add(eT(), eR()); break;
        case 3: case 12: add(eL(), eR()); break;
        case 4: case 11: add(eR(), eB()); break;
        case 6: case 9:  add(eT(), eB()); break;
        case 7: case 8:  add(eL(), eB()); break;
        case 5: {
          const avg = (tl + tr + br + bl) / 4;
          if (avg >= THR) { add(eT(), eR()); add(eB(), eL()); }
          else { add(eT(), eL()); add(eR(), eB()); }
          break;
        }
        case 10: {
          const avg = (tl + tr + br + bl) / 4;
          if (avg >= THR) { add(eT(), eL()); add(eR(), eB()); }
          else { add(eT(), eR()); add(eB(), eL()); }
          break;
        }
        default: break;
      }
    }
  }

  /* chain segments into loops */
  const link = new Map();
  segs.forEach((s, i) => {
    if (!link.has(s.a)) link.set(s.a, []);
    if (!link.has(s.b)) link.set(s.b, []);
    link.get(s.a).push(i);
    link.get(s.b).push(i);
  });
  const used = new Uint8Array(segs.length);
  const loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    const startKey = segs[i].a;
    let cur = i, key = segs[i].b;
    const out = [pts.get(segs[i].a)];
    let guard = 0;
    while (guard++ < 200000) {
      used[cur] = 1;
      out.push(pts.get(key));
      if (key === startKey) break;
      const list = link.get(key) || [];
      let nxt = -1;
      for (let k = 0; k < list.length; k++) { if (!used[list[k]]) { nxt = list[k]; break; } }
      if (nxt < 0) break;
      cur = nxt;
      key = (segs[cur].a === key) ? segs[cur].b : segs[cur].a;
    }
    if (out.length > 3) loops.push(out);
  }
  return loops;
}

/* Ramer-Douglas-Peucker */
function rdp(points, eps) {
  const n = points.length;
  if (n < 4) return points;
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  const e2 = eps * eps;
  while (stack.length) {
    const seg = stack.pop();
    const i0 = seg[0], i1 = seg[1];
    let maxD = -1, best = -1;
    const x0 = points[i0][0], y0 = points[i0][1];
    const dx = points[i1][0] - x0, dy = points[i1][1] - y0;
    const L2 = dx * dx + dy * dy;
    for (let i = i0 + 1; i < i1; i++) {
      const px = points[i][0], py = points[i][1];
      let t = L2 ? ((px - x0) * dx + (py - y0) * dy) / L2 : 0;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      const ex = x0 + dx * t - px, ey = y0 + dy * t - py;
      const dd = ex * ex + ey * ey;
      if (dd > maxD) { maxD = dd; best = i; }
    }
    if (maxD > e2 && best > 0) {
      keep[best] = 1;
      stack.push([i0, best], [best, i1]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i]);
  return out;
}

/* Chaikin（閉曲線の角を丸める） */
function chaikin(points, iters) {
  let p = points;
  for (let k = 0; k < iters; k++) {
    const out = [];
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      out.push([a[0] * 0.8 + b[0] * 0.2, a[1] * 0.8 + b[1] * 0.2]);
      out.push([a[0] * 0.2 + b[0] * 0.8, a[1] * 0.2 + b[1] * 0.8]);
    }
    p = out;
  }
  return p;
}

function areaOf(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

/* loops -> THREE.Shape[]（穴の割り当て込み） */
function shapesFromLoops(loops, cx, baseY, em) {
  const list = [];
  for (let i = 0; i < loops.length; i++) {
    let p = loops[i];
    if (p.length < 4) continue;
    p = rdp(p.concat([p[0]]), 0.55);
    if (p.length > 2) p.pop();
    if (p.length < 4) continue;
    p = chaikin(p, 1);
    p = rdp(p.concat([p[0]]), 0.20);
    if (p.length > 2) p.pop();
    if (p.length < 4) continue;
    if (Math.abs(areaOf(p)) < 0.35) continue; /* 0.35 px^2 未満は捨てる */
    list.push(p.map(q => [(q[0] - cx) / em, -(q[1] - baseY) / em]));
  }
  /* 入れ子の深さで外周／穴を判定 */
  const outers = [], holes = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    let depth = 0;
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      if (Math.abs(areaOf(list[j])) > Math.abs(areaOf(p)) && pointInPoly(p[0][0], p[0][1], list[j])) depth++;
    }
    if (depth % 2 === 0) outers.push({ poly: p, area: Math.abs(areaOf(p)), holes: [] });
    else holes.push({ poly: p, area: Math.abs(areaOf(p)) });
  }
  for (const h of holes) {
    let best = null;
    for (const o of outers) {
      if (!pointInPoly(h.poly[0][0], h.poly[0][1], o.poly)) continue;
      if (!best || o.area < best.area) best = o;
    }
    if (best) best.holes.push(h.poly);
  }
  return outers.map(o => {
    const sh = new THREE.Shape(o.poly.map(q => new THREE.Vector2(q[0], q[1])));
    for (const h of o.holes) {
      sh.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(q[0], q[1]))));
    }
    return sh;
  });
}

/* =========================================================
   geometry
========================================================= */
function extrudeGeom(shapes, depthEm) {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: depthEm,
    bevelEnabled: true,
    bevelThickness: BEVEL * 0.85,
    bevelSize: BEVEL,
    bevelOffset: 0,
    bevelSegments: 3,
    steps: 1,
    curveSegments: 1
  });
  g.computeVertexNormals();
  return g;
}

/* パレット(stops)を THREE.Color 列に */
function stopColors(pal) {
  const out = [];
  for (const s of pal.stops) {
    try { out.push({ t: s[0], c: new THREE.Color(s[1]) }); }
    catch (e) { out.push({ t: s[0], c: new THREE.Color(0xffffff) }); }
  }
  return out;
}

/* 頂点カラーで縦グラデ（金属の帯）を塗る */
function paintGradient(geo, cols, yTop, yBottom) {
  const pos = geo.attributes.position;
  const n = pos.count;
  const arr = new Float32Array(n * 3);
  const span = Math.max(0.001, yTop - yBottom);
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i);
    let t = (yTop - y) / span;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    let k = 0;
    while (k < cols.length - 2 && t > cols[k + 1].t) k++;
    const a = cols[k], b = cols[Math.min(cols.length - 1, k + 1)];
    const f = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    arr[i * 3] = a.c.r + (b.c.r - a.c.r) * f;
    arr[i * 3 + 1] = a.c.g + (b.c.g - a.c.g) * f;
    arr[i * 3 + 2] = a.c.b + (b.c.b - a.c.b) * f;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
}

/* 文字のインクの天地に合わせたUV（縦だけ使う） */
function paintUV(geo, yTop, yBottom) {
  const pos = geo.attributes.position;
  const n = pos.count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const wSpan = Math.max(0.001, bb.max.x - bb.min.x);
  const span = Math.max(0.001, yTop - yBottom);
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = clamp((pos.getX(i) - bb.min.x) / wSpan, 0, 1);
    uv[i * 2 + 1] = clamp((pos.getY(i) - yBottom) / span, 0, 1);
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/* 金属の帯＋キャンディ調ハイライトを焼き込んだ縦グラデテクスチャ */
function paletteTexture(cs, pal) {
  if (cs.tex) return cs.tex;
  const w = 16, h = 512;
  const c = cv2d(w, h), g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, h);
  for (let i = 0; i < pal.stops.length; i++) {
    const st = pal.stops[i];
    try { grd.addColorStop(clamp(st[0], 0, 1), st[1]); } catch (e) {}
  }
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  /* 上寄りの白銀ハイライト（パチンコ文字のツヤ） */
  let hb = g.createLinearGradient(0, h * 0.085, 0, h * 0.265);
  hb.addColorStop(0.00, "rgba(255,255,255,0)");
  hb.addColorStop(0.36, "rgba(255,255,238,0.42)");
  hb.addColorStop(0.52, "rgba(255,255,245,0.55)");
  hb.addColorStop(0.70, "rgba(255,255,235,0.22)");
  hb.addColorStop(1.00, "rgba(255,255,255,0)");
  g.fillStyle = hb; g.fillRect(0, 0, w, h);
  /* 下側の照り返し */
  const rb = g.createLinearGradient(0, h * 0.70, 0, h * 0.90);
  rb.addColorStop(0, "rgba(255,255,255,0)");
  rb.addColorStop(0.5, "rgba(255,246,220,0.16)");
  rb.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rb; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  cs.tex = tex;
  return tex;
}

function inkBox(img, w, h, cx, baseY, em) {
  const d = img.data;
  let top = 1e9, bottom = -1e9;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] >= 128) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (!(bottom > top)) { top = baseY - em * 0.8; bottom = baseY + em * 0.1; }
  /* y-upに直す：画像の下側ほどワールドでは小さい */
  return { yTop: -(top - baseY) / em, yBottom: -(bottom - baseY) / em };
}

function buildGeometry(text, family, weight, boldEm, outlineEm, dir, depthFrac) {
  const P = () => (window.performance || Date).now();
  const key = [fontEpoch, family, text, dir || "", boldEm.toFixed(4), outlineEm.toFixed(4), depthFrac.toFixed(3)].join("|");
  const hit = geoCache.get(key);
  if (hit) return hit;

  const t0 = P();
  const mask = maskOf(text, family, weight, boldEm, outlineEm, dir);
  const tA = P();
  const em = EM;
  const fillLoops = contoursOf(mask.fillData, mask.cw, mask.chh);
  const rimLoops = outlineEm > 0 ? contoursOf(mask.rimData, mask.cw, mask.chh) : fillLoops;
  const tB = P();

  const fillShapes = shapesFromLoops(fillLoops, mask.cx, mask.baseY, em);
  const rimShapes = outlineEm > 0 ? shapesFromLoops(rimLoops, mask.cx, mask.baseY, em) : fillShapes;
  const innerLoops = outlineEm > 0 ? contoursOf(mask.innerData, mask.cw, mask.chh) : fillLoops;
  const innerShapes = outlineEm > 0 ? shapesFromLoops(innerLoops, mask.cx, mask.baseY, em) : fillShapes;
  const tC = P();

  let face = null, rim = null, inner = null;
  try {
    if (fillShapes.length) {
      const depthEm = clamp(0.30 * depthFrac, 0.02, 0.95);
      face = extrudeGeom(fillShapes, depthEm);
    }
  } catch (e) { face = null; }
  try {
    if (rimShapes.length) {
      const depthEm = clamp(0.30 * depthFrac, 0.02, 0.95) * 0.94;
      rim = extrudeGeom(rimShapes, depthEm);
    }
  } catch (e) { rim = null; }
  try {
    if (innerShapes.length && outlineEm > 0) {
      const depthEm = clamp(0.30 * depthFrac, 0.02, 0.95) * 0.97;
      inner = extrudeGeom(innerShapes, depthEm);
    }
  } catch (e) { inner = null; }

  const box = inkBox(mask.fillData, mask.cw, mask.chh, mask.cx, mask.baseY, em);
  const tD = P();
  if (face) paintUV(face, box.yTop, box.yBottom);
  const rec = {
    face: face, rim: rim, inner: inner,
    inkTop: box.yTop, inkBottom: box.yBottom,
    depthEm: clamp(0.30 * depthFrac, 0.02, 0.95),
    rimDepthEm: clamp(0.30 * depthFrac, 0.02, 0.95) * 0.94,
    innerDepthEm: clamp(0.30 * depthFrac, 0.02, 0.95) * 0.97,
    ms: (window.performance || Date).now() - t0,
    t: { mask: Math.round(tA - t0), contour: Math.round(tB - tA), shape: Math.round(tC - tB), extrude: Math.round(tD - tC) }
  };
  stat.lastT = rec.t;

  if (geoCache.size >= MAX_GEO) {
    const firstKey = geoCache.keys().next().value;
    const old = geoCache.get(firstKey);
    if (old) { if (old.face) old.face.dispose(); if (old.rim) old.rim.dispose(); if (old.inner) old.inner.dispose(); }
    geoCache.delete(firstKey);
  }
  geoCache.set(key, rec);
  stat.geoms = geoCache.size;
  return rec;
}

/* =========================================================
   scene build
========================================================= */
function build(L, pals, o) {
  if (!supported()) return null;
  const t0 = (window.performance || Date).now();
  const F = (window.PTFONTS && window.PTFONTS[o.font]) || (o.fontMeta) || null;
  const bolden = ((F && F.bolden) || o.bolden || 0) + (o.extraBold || 0);
  const ow = (F && F.ow) || 1;
  const depthFrac = clamp((o.depth === undefined ? 46 : o.depth) / 55, 0, 2);

  const entries = [];
  const lines = L.lines || [];
  for (let li = 0; li < lines.length; li++) {
    const ln = lines[li];
    const pal = pals[li] || pals[0];
    if (ln.shape) {
      const outlineEm = 0.098 * (o.border === undefined ? 1 : o.border) * ow * (ln.ow || 1);
      const g = buildGeometry(ln.t, ln.family, (F && F.weight) || 400, bolden, outlineEm, ln.dir, depthFrac);
      entries.push({
        ch: ln.t, text: ln.t, x: 0, y: -(ln.baseline || 0), rot: 0,
        size: ln.size, pal: pal, geo: g, shaped: true
      });
    } else {
      const gs = ln.glyphs || [];
      for (let gi = 0; gi < gs.length; gi++) {
        const gl = gs[gi];
        if (!gl.ch || !gl.ch.trim()) continue;
        const outlineEm = 0.098 * (o.border === undefined ? 1 : o.border) * ow * (ln.ow || 1);
        const g = buildGeometry(gl.ch, ln.family, (F && F.weight) || 400, bolden, outlineEm, "inherit", depthFrac);
        entries.push({
          ch: gl.ch, text: gl.ch, x: gl.cx * 1.045, y: -((ln.baseline || 0) + (gl.dy || 0)), rot: -(gl.rot || 0),
          size: gl.size, pal: pal, geo: g, shaped: false
        });
      }
    }
  }

  const S3 = {
    L: L, pals: pals, o: o, entries: entries,
    root: null, meshList: [], colors: new Map(),
    seed: (o.seed | 0) || 1,
    buildMs: (window.performance || Date).now() - t0,
    disposed: false
  };
  S3REG.add(S3);
  stat.buildMs = S3.buildMs;
  stat.glyphs = entries.length;
  return S3;
}

/* パレットごとの色をキャッシュ */
function colorSetFor(S3, pal) {
  let key = null;
  try { key = pal.stops.map(s => s[1]).join(";") + "|" + (pal.ext ? pal.ext.join(",") : "") + "|" + (pal.outer ? pal.outer.join(",") : ""); }
  catch (e) { key = Math.random() + ""; }
  let set = S3.colors.get(key);
  if (set) return set;
  set = {
    stops: stopColors(pal),
    side: new THREE.Color("rgb(" + (pal.ext[0] | 0) + "," + (pal.ext[1] | 0) + "," + (pal.ext[2] | 0) + ")"),
    rim: new THREE.Color("rgb(" + (pal.outer[0] | 0) + "," + (pal.outer[1] | 0) + "," + (pal.outer[2] | 0) + ")"),
    effect: new THREE.Color("rgb(" + (pal.effect[0] | 0) + "," + (pal.effect[1] | 0) + "," + (pal.effect[2] | 0) + ")")
  };
  S3.colors.set(key, set);
  return set;
}

function ensureMeshes(S3) {
  if (S3.root) return;
  const L = S3.L;
  const root = new THREE.Group();
  root.rotation.order = "YXZ";

  const layout = new THREE.Group();
  layout.matrixAutoUpdate = false;
  const k = L.k || 1, rot = L.rot || 0, skew = L.skew || 0;
  const ca = Math.cos(rot), sa = Math.sin(rot);
  const m = new THREE.Matrix4();
  /* キャンバス座標(y下向き) → ワールド(y上向き) の共役変換 F・M・F */
  m.set(
    k * ca, -(k * (ca * skew - sa)), 0, 0,
    -(k * sa), k * (sa * skew + ca), 0, 0,
    0, 0, k, 0,
    0, 0, 0, 1
  );
  layout.matrix.copy(m);
  root.add(layout);

  const em = EM;
  for (let i = 0; i < S3.entries.length; i++) {
    const e = S3.entries[i];
    const g = e.geo;
    const cs = colorSetFor(S3, e.pal);
    const s = e.size;   /* ジオメトリは1em=1.0の座標なので、そのままpx倍する */
    const group = new THREE.Group();
    group.position.set(e.x, e.y, 0);
    group.rotation.z = e.rot;
    group.scale.setScalar(s);

    const mats = [];
    if (g.rim) {
      const rm = new THREE.MeshStandardMaterial({
        color: cs.rim,
        metalness: 0.6,
        roughness: 0.38,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 1,
        depthWrite: true
      });
      rm.emissive = cs.effect.clone().multiplyScalar(0.06);
      const mesh = new THREE.Mesh(g.rim, rm);
      mesh.frustumCulled = false;
      mesh.position.z = -g.rimDepthEm;
      mesh.renderOrder = 0;
      group.add(mesh);
      mats.push(rm);
    }
    if (g.inner) {
      const im = new THREE.MeshStandardMaterial({
        color: cs.rim,
        metalness: 0.95,
        roughness: 0.15,
        envMapIntensity: 2.3,
        transparent: true,
        opacity: 1,
        depthWrite: true
      });
      im.emissive = cs.effect.clone();
      im.emissiveIntensity = 0.12;
      const mesh = new THREE.Mesh(g.inner, im);
      mesh.frustumCulled = false;
      mesh.position.z = -g.innerDepthEm + 0.004;
      group.add(mesh);
      mats.push(im);
    }
    if (g.face) {
      const fm = new THREE.MeshStandardMaterial({
        map: paletteTexture(cs, e.pal),
        metalness: 0.90,
        roughness: 0.19,
        envMapIntensity: 2.25,
        transparent: true,
        opacity: 1,
        depthWrite: true
      });
      fm.emissive = cs.effect.clone();
      fm.emissiveIntensity = 0.14;
      const faceGeo = g.face;
      const edgeCol = new THREE.Color("rgb(" +
        Math.round((e.pal.rim[0] * 0.62 + e.pal.ext[0] * 0.38)) + "," +
        Math.round((e.pal.rim[1] * 0.62 + e.pal.ext[1] * 0.38)) + "," +
        Math.round((e.pal.rim[2] * 0.62 + e.pal.ext[2] * 0.38)) + ")");
      const mesh = new THREE.Mesh(faceGeo, [fm, new THREE.MeshStandardMaterial({
        color: edgeCol, metalness: 0.95, roughness: 0.17, envMapIntensity: 2.0,
        transparent: true, opacity: 1, depthWrite: true
      })]);
      mesh.frustumCulled = false;
      mesh.position.z = -g.depthEm + 0.009;
      group.add(mesh);
      mats.push(fm, mesh.material[1]);
    }
    layout.add(group);
    e.node = group;
    e.mats = mats;
    e.baseScale = s;
    e.baseZ = 0;
    S3.meshList.push(group);
  }
  S3.root = root;
  S3.layout = layout;
}

/* =========================================================
   render
========================================================= */
function render(S3, W, H, ss, pose, alpha, T2) {
  if (!supported()) return null;
  ensureInit();
  ensureMeshes(S3);

  const pw = Math.max(2, Math.round(W * ss));
  const ph = Math.max(2, Math.round(H * ss));
  if (glcv.width !== pw || glcv.height !== ph) {
    renderer.setSize(pw, ph, false);
  }

  const fov = camera.fov * Math.PI / 180;
  const D = (H / 2) / Math.tan(fov / 2);
  camera.aspect = W / H;
  camera.up.set(0, 1, 0);
  camera.position.set(W / 2, -H / 2, D);
  camera.near = Math.max(1, D * 0.02);
  camera.far = D * 24;
  camera.lookAt(W / 2, -H / 2, 0);
  camera.updateProjectionMatrix();

  const root = S3.root;
  root.position.set(W / 2 + (pose.tx || 0), -(H / 2 + (pose.ty || 0)), (pose.tz || 0));
  root.rotation.set(-(pose.rotX || 0), pose.rotY || 0, -(pose.rotZ || 0));
  root.scale.setScalar(pose.scale || 1);

  /* ライト（光の角度スライダー連動） */
  const ang = ((S3.o.angle === undefined ? 105 : S3.o.angle) * Math.PI) / 180;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  keyLight.position.set(ca * 700, sa * 700, 820);
  fillLight.position.set(-ca * 620, -sa * 620, 420);
  rimLight.position.set(-ca * 500, -sa * 400, -700);
  hemi.intensity = 0.22 + 0.12 * (S3.o.hype || 1);

  const T = T2 || 0;
  const wob = (S3.o.motion === "static") ? 0.45 : 1.0;
  const glyphs = pose.glyphs;
  const A = clamp(alpha === undefined ? 1 : alpha, 0, 1);

  for (let i = 0; i < S3.entries.length; i++) {
    const e = S3.entries[i];
    if (!e.node) continue;
    const st = glyphs && glyphs[i];
    const ph2 = i * 1.37 + (S3.seed % 97) * 0.11;
    const wA = 0.011 * e.size * wob;
    const wx = Math.sin(T * 1.6 + ph2) * wA;
    const wy = Math.cos(T * 1.9 + ph2 * 1.31) * wA * 0.8;
    const wr = Math.sin(T * 1.25 + ph2) * 0.006 * wob;
    const wz = Math.sin(T * 2.2 + ph2 * 0.7) * 0.016 * e.size * wob;

    let sMul = 1, flyZ = 0, rotZ = 0, gl = 0, op = A;
    if (st) {
      sMul = st.s === undefined ? 1 : st.s;
      flyZ = (sMul - 1) * e.size * 1.35;
      rotZ = st.rot || 0;
      gl = st.glow || 0;
      op = A * (st.a === undefined ? 1 : st.a);
    }
    e.node.position.set(e.x + wx, e.y + wy, wz + flyZ);
    e.node.rotation.z = e.rot + rotZ + wr;
    const sc = e.baseScale * sMul;
    e.node.scale.setScalar(sc);
    e.node.visible = op > 0.004;

    const mats = e.mats;
    for (let mi = 0; mi < mats.length; mi++) {
      mats[mi].opacity = op;
    }
    if (mats.length) {
      const eff = mats[0];
      if (eff.emissive && eff.emissiveIntensity !== undefined) {
        eff.emissiveIntensity = 0.16 + gl * 0.9;
      }
    }
  }

  if (currentRoot !== root) {
    if (currentRoot) scene.remove(currentRoot);
    scene.add(root);
    currentRoot = root;
  }

  const t0 = (window.performance || Date).now();
  renderer.render(scene, camera);
  stat.renderMs = (window.performance || Date).now() - t0;
  return glcv;
}

/* =========================================================
   release
========================================================= */
function release(S3) {
  if (!S3 || S3.disposed) return;
  S3.disposed = true;
  S3REG.delete(S3);
  if (S3.root) {
    if (currentRoot === S3.root) { scene.remove(S3.root); currentRoot = null; }
    S3.root.traverse((o) => {
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(m => { if (m && m.dispose) m.dispose(); });
      }
    });
    S3.root = null;
  }
  if (S3.colors) {
    S3.colors.forEach(cs => { if (cs && cs.tex) { cs.tex.dispose(); cs.tex = null; } });
    S3.colors.clear();
  }
  S3.meshList = [];
  S3.entries.forEach(e => { e.node = null; e.mats = null; });
}

function clearCache() {
  fontEpoch++;
  geoCache.forEach((rec) => {
    if (rec.face) rec.face.dispose();
    if (rec.rim) rec.rim.dispose();
  });
  geoCache.clear();
  S3REG.forEach(S3 => release(S3));
  S3REG.clear();
}

function info() {
  return {
    ok: supported(),
    inited: inited,
    geoms: geoCache.size,
    glyphs: stat.glyphs,
    buildMs: Math.round(stat.buildMs * 10) / 10,
    renderMs: Math.round(stat.renderMs * 100) / 100,
    lastT: stat.lastT || null,
    canvas: glcv ? [glcv.width, glcv.height] : null,
    calls: renderer ? renderer.info.render.calls : 0,
    tris: renderer ? renderer.info.render.triangles : 0
  };
}

window.T3D = {
  _raw: function () { return { scene: scene, renderer: renderer, camera: camera, glcv: glcv }; },
  _mat: function (S3) {
    return S3.entries.map(function (e) {
      return (e.mats || []).map(function (m) {
        return { type: m.type, op: m.opacity, vis: m.visible, side: m.side, map: !!m.map,
          emissive: m.emissive ? m.emissive.getHexString() : null, ei: m.emissiveIntensity,
          color: m.color ? m.color.getHexString() : null, tcol: m.color ? m.color.toArray().map(function(v){return +v.toFixed(2);}) : null };
      });
    });
  },
  supported: supported,
  build: build,
  render: render,
  release: release,
  clearCache: clearCache,
  info: info,
  EM: EM
};
})();
