/* App Store スクショ — shodai4.com
   すべてブラウザの中だけで完結します。 */
(function () {
  'use strict';

  var W0 = 1320, H0 = 2868;

  var FONTS = {
    noto:   { family: '"Noto Sans JP"',       weight: 900 },
    maru:   { family: '"M PLUS Rounded 1c"',  weight: 800 },
    dot:    { family: '"DotGothic16"',        weight: 400 },
    mincho: { family: '"Shippori Mincho"',    weight: 700 }
  };

  var FRAMES = {
    black:    { stops: ['#414145', '#1d1d20', '#0b0b0d'], edge: 'rgba(255,255,255,0.18)', btn: '#26262a', btnEdge: 'rgba(255,255,255,0.14)' },
    white:    { stops: ['#ffffff', '#eceae5', '#cbc8c1'], edge: 'rgba(255,255,255,0.95)', btn: '#dcdad4', btnEdge: 'rgba(0,0,0,0.10)' },
    titanium: { stops: ['#ded8cd', '#b6afa3', '#8f887c'], edge: 'rgba(255,255,255,0.60)', btn: '#aaa397', btnEdge: 'rgba(255,255,255,0.35)' },
    deepblue: { stops: ['#414d6d', '#222b46', '#121828'], edge: 'rgba(205,220,255,0.32)', btn: '#2b3555', btnEdge: 'rgba(205,220,255,0.24)' }
  };

  var PRESETS = [
    { name: '標準',       top: '#ffffff', bottom: '#ececea', angle: 180, text: '#0d0d0d', sub: '#1c1c1c' },
    { name: '淡いブルー', top: '#f8fbff', bottom: '#dbe8f6', angle: 180, text: '#0d1117', sub: '#1e2a3a' },
    { name: 'クリーム',   top: '#fffdf7', bottom: '#f5ecda', angle: 180, text: '#231c12', sub: '#3a3023' },
    { name: 'ミント',     top: '#f7fdfa', bottom: '#dbeee4', angle: 180, text: '#0e1b16', sub: '#1d3029' },
    { name: '濃紺',       top: '#1b2740', bottom: '#070b14', angle: 180, text: '#f4efe3', sub: '#b9c6dc' },
    { name: 'ピンク',     top: '#fff9fb', bottom: '#fae1e9', angle: 180, text: '#2a1218', sub: '#3d2027' },
    { name: 'ラベンダー', top: '#faf9ff', bottom: '#e7e1f7', angle: 180, text: '#171229', sub: '#2a2340' },
    { name: '夜明け',     top: '#ffeeda', bottom: '#d7e2f8', angle: 158, text: '#241a12', sub: '#33291f' }
  ];

  var state = {
    template: 'light',
    bg: { top: '#ffffff', bottom: '#ececea', angle: 180 },
    text: { family: 'noto', size: 104, lineHeight: 125, color: '#0d0d0d', subColor: '#1c1c1c', align: 'center', top: 4.5 },
    device: { color: 'black', radius: 15, scale: 100, shadow: true, strength: 100 },
    slides: [],
    active: 0
  };

  var canvas = document.getElementById('preview');
  var ctx = canvas.getContext('2d');
  var thumbsDirty = true;

  /* ---------- small helpers ---------- */

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r);
    c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h);
    c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
    c.closePath();
  }

  function fontString(family, size) {
    var f = FONTS[family] || FONTS.noto;
    return f.weight + ' ' + size.toFixed(2) + 'px ' + f.family;
  }

  function fontLoaded(family) {
    var f = FONTS[family] || FONTS.noto;
    if (!document.fonts) return Promise.resolve();
    return document.fonts.load(f.weight + ' 100px ' + f.family, 'あいうABC123').then(function () {
      return document.fonts.ready;
    }).catch(function () {});
  }

  /* ---------- text layout ---------- */

  function splitLines(c, text, maxW) {
    var out = [];
    String(text == null ? '' : text).split('\n').forEach(function (par) {
      if (!par) { out.push(''); return; }
      var line = '';
      for (var i = 0; i < par.length; i++) {
        var ch = par[i];
        var test = line + ch;
        if (line && c.measureText(test).width > maxW) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      out.push(line);
    });
    // 末尾の空行は落とす
    while (out.length > 1 && out[out.length - 1] === '') out.pop();
    return out;
  }

  function layoutText(c, W, H, slide, st) {
    var u = W / W0;
    var align = st.text.align;
    var maxW = W * (align === 'center' ? 0.86 : 0.86);
    var size = st.text.size * u;
    var family = st.text.family;

    c.font = fontString(family, size);
    var lines = splitLines(c, slide.title, maxW);
    var guard = 0;
    while (guard++ < 40) {
      var widest = 0;
      for (var i = 0; i < lines.length; i++) widest = Math.max(widest, c.measureText(lines[i]).width);
      if (widest <= maxW || size <= 12) break;
      size *= 0.96;
      c.font = fontString(family, size);
      lines = splitLines(c, slide.title, maxW);
    }

    var lh = size * (st.text.lineHeight / 100);
    var top = H * (st.text.top / 100);
    var subSize = Math.max(size * 0.40, 12);
    var subText = String(slide.sub == null ? '' : slide.sub);
    c.font = fontString(family, subSize);
    var guard2 = 0;
    while (subText && c.measureText(subText).width > W * 0.90 && subSize > 11 && guard2++ < 40) {
      subSize *= 0.97;
      c.font = fontString(family, subSize);
    }

    return {
      size: size, lines: lines, lineHeight: lh, top: top,
      subSize: subSize, subText: subText,
      subTop: top + Math.max(lines.length, 1) * lh + H * 0.016,
      align: align, family: family, maxW: maxW
    };
  }

  function drawText(c, W, H, layout, st) {
    var x = layout.align === 'center' ? W / 2 : W * 0.07;
    c.textAlign = layout.align === 'center' ? 'center' : 'left';
    c.textBaseline = 'middle';
    c.fillStyle = st.text.color;
    c.font = fontString(layout.family, layout.size);
    for (var i = 0; i < layout.lines.length; i++) {
      if (!layout.lines[i]) continue;
      c.fillText(layout.lines[i], x, layout.top + layout.lineHeight * i + layout.lineHeight * 0.5);
    }
    if (layout.subText) {
      c.fillStyle = st.text.subColor;
      c.font = fontString(layout.family, layout.subSize);
      c.fillText(layout.subText, x, layout.subTop + layout.subSize * 0.72);
    }
  }

  /* ---------- background ---------- */

  var dotPattern = null, dotKey = '';

  function dotFill(c, u) {
    var key = u.toFixed(3);
    if (key !== dotKey) {
      var gap = Math.max(6, Math.round(40 * u));
      var cv = document.createElement('canvas');
      cv.width = cv.height = gap;
      var cc = cv.getContext('2d');
      cc.fillStyle = 'rgba(226,235,250,0.085)';
      cc.beginPath();
      cc.arc(gap / 2, gap / 2, Math.max(0.8, 2.1 * u), 0, Math.PI * 2);
      cc.fill();
      dotPattern = c.createPattern(cv, 'repeat');
      dotKey = key;
    }
    return dotPattern;
  }

  function drawBackground(c, W, H, st) {
    var a = (st.bg.angle || 180) * Math.PI / 180;
    var dx = Math.sin(a), dy = -Math.cos(a);
    var len = Math.abs(W * dx) + Math.abs(H * dy);
    var cxp = W / 2, cyp = H / 2;
    var g = c.createLinearGradient(cxp - dx * len / 2, cyp - dy * len / 2, cxp + dx * len / 2, cyp + dy * len / 2);
    g.addColorStop(0, st.bg.top);
    g.addColorStop(1, st.bg.bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    if (st.template === 'navy') {
      var u = W / W0;
      c.save();
      c.fillStyle = dotFill(c, u);
      c.fillRect(0, 0, W, H);
      // 端のドット枠
      var inset = 44 * u;
      c.strokeStyle = 'rgba(238,229,208,0.22)';
      c.lineWidth = Math.max(1, 3 * u);
      c.lineCap = 'round';
      c.setLineDash([0.1, 13 * u]);
      roundRect(c, inset, inset, W - inset * 2, H - inset * 2, 34 * u);
      c.stroke();
      c.setLineDash([]);
      c.restore();
    }
  }

  /* ---------- device ---------- */

  function deviceLayout(W, H, d) {
    var u = W / W0;
    var phoneW = 1040 * u * (d.scale / 100);
    var phoneH = phoneW / 0.4615;
    var bottom = H - 84 * u;
    var top = bottom - phoneH;
    return {
      u: u, cx: W / 2, top: top, bottom: bottom,
      phoneW: phoneW, phoneH: phoneH,
      radius: phoneW * (d.radius / 100),
      bezel: phoneW * 0.018
    };
  }

  function drawSideButton(c, x, y, w, h, pal) {
    c.fillStyle = pal.btn;
    roundRect(c, x, y, w, h, w / 2);
    c.fill();
    c.strokeStyle = pal.btnEdge;
    c.lineWidth = Math.max(0.5, w * 0.12);
    c.stroke();
  }

  function drawDevice(c, W, H, st, slide) {
    var d = st.device;
    var L = deviceLayout(W, H, d);
    var u = L.u;
    var pal = FRAMES[d.color] || FRAMES.black;

    c.save();

    // 影
    if (d.shadow) {
      var s = d.strength / 100;
      c.save();
      c.shadowColor = 'rgba(16,14,10,' + (0.30 * s).toFixed(3) + ')';
      c.shadowBlur = 52 * u * Math.max(0.25, s);
      c.shadowOffsetY = 26 * u * Math.max(0.3, s);
      c.fillStyle = '#000';
      roundRect(c, L.cx - L.phoneW / 2, L.top, L.phoneW, L.phoneH, L.radius);
      c.fill();
      c.restore();
    }

    // 側面ボタン
    var bw = 7 * u, gap = 1.5 * u;
    var lx = L.cx - L.phoneW / 2 - bw - gap;
    var rx = L.cx + L.phoneW / 2 + gap;
    drawSideButton(c, lx, L.top + L.phoneH * 0.106, bw, L.phoneH * 0.031, pal);
    drawSideButton(c, lx, L.top + L.phoneH * 0.159, bw, L.phoneH * 0.061, pal);
    drawSideButton(c, lx, L.top + L.phoneH * 0.234, bw, L.phoneH * 0.061, pal);
    drawSideButton(c, rx, L.top + L.phoneH * 0.182, bw, L.phoneH * 0.089, pal);

    // フレーム
    var fg = c.createLinearGradient(L.cx - L.phoneW * 0.6, L.top, L.cx + L.phoneW * 0.6, L.top + L.phoneH);
    fg.addColorStop(0, pal.stops[0]);
    fg.addColorStop(0.45, pal.stops[1]);
    fg.addColorStop(1, pal.stops[2]);
    c.fillStyle = fg;
    roundRect(c, L.cx - L.phoneW / 2, L.top, L.phoneW, L.phoneH, L.radius);
    c.fill();
    c.strokeStyle = pal.edge;
    c.lineWidth = Math.max(0.8, 1.4 * u);
    c.stroke();

    // 画面
    var sx = L.cx - L.phoneW / 2 + L.bezel;
    var sy = L.top + L.bezel;
    var sw = L.phoneW - L.bezel * 2;
    var sh = L.phoneH - L.bezel * 2;
    var sr = Math.max(2, L.radius - L.bezel * 0.85);

    c.save();
    roundRect(c, sx, sy, sw, sh, sr);
    c.clip();
    if (slide.img) {
      var img = slide.img;
      var scale = Math.max(sw / img.width, sh / img.height) * ((slide.zoom || 100) / 100);
      var dw = img.width * scale, dh = img.height * scale;
      var dx = sx + (sw - dw) / 2;
      var dy = sy + (sh - dh) * ((slide.posY == null ? 50 : slide.posY) / 100);
      c.fillStyle = '#000';
      c.fillRect(sx, sy, sw, sh);
      c.drawImage(img, dx, dy, dw, dh);
    } else {
      var bg = c.createLinearGradient(sx, sy, sx, sy + sh);
      if (st.template === 'navy') { bg.addColorStop(0, '#18213a'); bg.addColorStop(1, '#0a0f1c'); }
      else { bg.addColorStop(0, '#f3f1ec'); bg.addColorStop(1, '#dedad2'); }
      c.fillStyle = bg;
      c.fillRect(sx, sy, sw, sh);
      c.fillStyle = st.template === 'navy' ? 'rgba(230,236,248,0.55)' : 'rgba(60,56,50,0.45)';
      c.font = fontString('noto', 34 * u);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('スクショを追加', sx + sw / 2, sy + sh / 2);
    }
    c.restore();

    // Dynamic Island
    var iw = sw * 0.305, ih = iw * 0.285;
    var ix = sx + (sw - iw) / 2, iy = sy + sh * 0.0125;
    c.fillStyle = '#000';
    roundRect(c, ix, iy, iw, ih, ih / 2);
    c.fill();
    c.fillStyle = '#0a0c12';
    c.beginPath();
    c.arc(ix + iw * 0.79, iy + ih / 2, ih * 0.31, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#101722';
    c.beginPath();
    c.arc(ix + iw * 0.79, iy + ih / 2, ih * 0.15, 0, Math.PI * 2);
    c.fill();

    // 画面の縁の反射
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = Math.max(0.8, 1.6 * u);
    roundRect(c, sx + 1.2 * u, sy + 1.2 * u, sw - 2.4 * u, sh - 2.4 * u, sr - 1.2 * u);
    c.stroke();

    c.restore();
  }

  /* ---------- whole scene ---------- */

  function drawScene(c, W, H, slide, st) {
    c.save();
    c.clearRect(0, 0, W, H);
    drawBackground(c, W, H, st);

    if (st.template === 'navy') {
      var g = c.createRadialGradient(W / 2, H * 0.66, 0, W / 2, H * 0.66, W * 0.62);
      g.addColorStop(0, 'rgba(84,124,196,0.20)');
      g.addColorStop(1, 'rgba(84,124,196,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }

    var layout = layoutText(c, W, H, slide, st);
    drawText(c, W, H, layout, st);
    drawDevice(c, W, H, st, slide);
    c.restore();
    return layout;
  }

  /* ---------- preview ---------- */

  var renderPending = false;

  function requestRender() {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(function () {
      renderPending = false;
      renderPreview();
      renderThumbs();
    });
  }

  function renderPreview() {
    var wrap = $('#canvasWrap');
    if (!wrap) return;
    var availW = wrap.clientWidth, availH = wrap.clientHeight;
    if (!availW || !availH) return;
    var ratio = W0 / H0;
    var w = availW, h = w / ratio;
    if (h > availH) { h = availH; w = h * ratio; }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    var cw = Math.max(2, Math.round(w * dpr));
    var ch = Math.max(2, Math.round(cw / ratio));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    drawScene(ctx, canvas.width, canvas.height, activeSlide(), state);
  }

  /* ---------- slides ---------- */

  function slideEl(sl, i) {
    var li = document.createElement('li');
    li.className = 'slide' + (i === state.active ? ' is-on' : '');
    li.draggable = true;
    li.dataset.index = i;

    var b = document.createElement('button');
    b.className = 'slide-thumb';
    b.type = 'button';
    b.setAttribute('aria-label', (i + 1) + '枚目を表示');
    var cv = document.createElement('canvas');
    cv.width = 76; cv.height = 164;
    b.appendChild(cv);
    b.addEventListener('click', function () { setActive(i); });

    var del = document.createElement('button');
    del.className = 'slide-del';
    del.type = 'button';
    del.setAttribute('aria-label', (i + 1) + '枚目を削除');
    del.textContent = '×';
    del.addEventListener('click', function (e) { e.stopPropagation(); removeSlide(i); });

    li.appendChild(b);
    li.appendChild(del);

    li.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/plain', String(i));
      e.dataTransfer.effectAllowed = 'move';
    });
    li.addEventListener('dragover', function (e) { e.preventDefault(); });
    li.addEventListener('drop', function (e) {
      e.preventDefault();
      var from = parseInt(e.dataTransfer.getData('text/plain'), 10);
      if (!isNaN(from) && from !== i) moveSlide(from, i);
    });

    return li;
  }

  function renderThumbs() {
    var list = $('#slides');
    if (!list) return;
    list.innerHTML = '';
    state.slides.forEach(function (sl, i) {
      list.appendChild(slideEl(sl, i));
    });
    var add = document.createElement('li');
    var btn = document.createElement('button');
    btn.className = 'slide-add';
    btn.type = 'button';
    btn.textContent = '+';
    btn.setAttribute('aria-label', 'スクショを追加');
    btn.addEventListener('click', function () { $('#file').click(); });
    add.appendChild(btn);
    list.appendChild(add);

    // サムネイル本体
    var cvs = $$('.slide-thumb canvas', list);
    state.slides.forEach(function (sl, i) {
      var c = cvs[i];
      if (!c) return;
      drawScene(c.getContext('2d'), c.width, c.height, sl, state);
    });
  }

  function setActive(i) {
    if (i < 0 || i >= state.slides.length) return;
    state.active = i;
    syncFields();
    requestRender();
  }

  function addSlide(slide) {
    if (state.slides.length >= 6) return false;
    state.slides.push(slide);
    return true;
  }

  function removeSlide(i) {
    if (state.slides.length <= 1) {
      state.slides[0] = emptySlide();
      state.active = 0;
    } else {
      state.slides.splice(i, 1);
      state.active = clamp(state.active > i ? state.active - 1 : state.active, 0, state.slides.length - 1);
    }
    syncFields();
    requestRender();
    save();
  }

  function moveSlide(from, to) {
    var s = state.slides.splice(from, 1)[0];
    state.slides.splice(to, 0, s);
    state.active = to;
    syncFields();
    requestRender();
  }

  function emptySlide() {
    return { title: '', sub: '', posY: 50, zoom: 100, img: null };
  }

  function activeSlide() { return state.slides[state.active] || emptySlide(); }

  /* ---------- images ---------- */

  function loadImageSrc(src) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = rej;
      img.src = src;
    });
  }

  function readFile(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function (e) { URL.revokeObjectURL(url); rej(e); };
      img.src = url;
    });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files).filter(function (f) { return /^image\//.test(f.type); });
    if (!list.length) return;
    var jobs = list.slice(0, 6).map(readFile);
    Promise.all(jobs.map(function (p) { return p.catch(function () { return null; }); })).then(function (imgs) {
      imgs.forEach(function (img) {
        if (!img) return;
        var cur = activeSlide();
        if (cur && !cur.img) {
          cur.img = img;
          cur.posY = 50;
          cur.zoom = 100;
        } else {
          if (!addSlide({ title: '', sub: '', posY: 50, zoom: 100, img: img })) return;
          state.active = state.slides.length - 1;
        }
      });
      syncFields();
      requestRender();
    });
  }

  /* ---------- export ---------- */

  var SIZES = {
    '1320x2868': { w: 1320, h: 2868, label: '6.9inch' },
    '1290x2796': { w: 1290, h: 2796, label: '6.7inch' },
    '1242x2688': { w: 1242, h: 2688, label: '6.5inch' }
  };

  function renderToBlob(slide, sizeKey) {
    var s = SIZES[sizeKey];
    var cv = document.createElement('canvas');
    cv.width = s.w; cv.height = s.h;
    drawScene(cv.getContext('2d'), s.w, s.h, slide, state);
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(new Error('PNGを作れませんでした')); }, 'image/png');
    });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function status(msg) { $('#status').textContent = msg || ''; }

  function selectedSizes() {
    return $$('.sizeBox').filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
  }

  function exportOne() {
    var sizes = selectedSizes();
    if (!sizes.length) { status('サイズを選んでください'); return; }
    var key = sizes[0];
    status('書き出し中…');
    fontLoaded(state.text.family).then(function () {
      return renderToBlob(activeSlide(), key);
    }).then(function (blob) {
      download(blob, 'appstore-' + SIZES[key].label + '-' + String(state.active + 1).padStart(2, '0') + '.png');
      status('保存しました（' + SIZES[key].w + ' × ' + SIZES[key].h + '）');
    }).catch(function (e) { status('書き出しに失敗しました'); console.error(e); });
  }

  function exportZip() {
    var sizes = selectedSizes();
    if (!sizes.length) { status('サイズを選んでください'); return; }
    var btn = $('#exportZip');
    btn.disabled = true;
    var files = [];
    var total = sizes.length * state.slides.length;
    var done = 0;

    fontLoaded(state.text.family).then(function () {
      var chain = Promise.resolve();
      sizes.forEach(function (key) {
        state.slides.forEach(function (sl, i) {
          chain = chain.then(function () {
            status('書き出し中… ' + (done + 1) + ' / ' + total);
            return renderToBlob(sl, key).then(function (blob) {
              return blob.arrayBuffer().then(function (buf) {
                files.push({
                  name: 'appstore-' + SIZES[key].label + '-' + String(i + 1).padStart(2, '0') + '.png',
                  data: new Uint8Array(buf)
                });
                done++;
              });
            });
          });
        });
      });
      return chain;
    }).then(function () {
      var zip = createZip(files);
      var d = new Date();
      var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
      download(zip, 'appstore-screenshots-' + stamp + '.zip');
      status('ZIPを保存しました（' + files.length + '枚）');
    }).catch(function (e) {
      status('書き出しに失敗しました');
      console.error(e);
    }).then(function () {
      btn.disabled = false;
    });
  }

  /* ---------- fields ⇄ state ---------- */

  function syncFields() {
    var sl = activeSlide() || emptySlide();
    $('#heading').value = sl.title;
    $('#sub').value = sl.sub;
    $('#posY').value = sl.posY;
    $('#zoom').value = sl.zoom;

    $('#font').value = state.text.family;
    $('#size').value = state.text.size;
    $('#lineHeight').value = state.text.lineHeight;
    $('#textTop').value = state.text.top;
    $('#textColor').value = state.text.color;
    $('#textColorHex').value = state.text.color;
    $('#subColor').value = state.text.subColor;
    $('#subColorHex').value = state.text.subColor;
    $$('#align button').forEach(function (b) { b.classList.toggle('is-on', b.dataset.align === state.text.align); });

    $('#bgTop').value = state.bg.top;
    $('#bgTopHex').value = state.bg.top;
    $('#bgBottom').value = state.bg.bottom;
    $('#bgBottomHex').value = state.bg.bottom;
    $('#bgAngle').value = state.bg.angle;
    $('#angleVal').textContent = state.bg.angle + '°';
    $$('#angles button').forEach(function (b) { b.classList.toggle('is-on', Number(b.dataset.angle) === Number(state.bg.angle)); });
    syncPresetSelection();

    $$('#devcolors .dev').forEach(function (b) { b.classList.toggle('is-on', b.dataset.device === state.device.color); });
    $('#radius').value = state.device.radius;
    $('#scale').value = state.device.scale;
    $('#shadow').checked = state.device.shadow;
    $('#shadowStrength').value = state.device.strength;

    $$('#templates .tpl').forEach(function (b) { b.classList.toggle('is-on', b.dataset.template === state.template); });
    $('#exportZip').textContent = '全' + state.slides.length + '枚をZIPで保存';
  }

  function syncPresetSelection() {
    $$('#presets .preset').forEach(function (b) {
      var p = PRESETS[Number(b.dataset.i)];
      b.classList.toggle('is-on', p && p.top === state.bg.top && p.bottom === state.bg.bottom);
    });
  }

  function save() {
    try {
      localStorage.setItem('appstore-shots-v1', JSON.stringify({
        template: state.template, bg: state.bg, text: state.text, device: state.device
      }));
    } catch (e) { /* 保存できなくても動く */ }
  }

  function restore() {
    try {
      var raw = localStorage.getItem('appstore-shots-v1');
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s.template) state.template = s.template;
      if (s.bg) state.bg = Object.assign(state.bg, s.bg);
      if (s.text) state.text = Object.assign(state.text, s.text);
      if (s.device) state.device = Object.assign(state.device, s.device);
    } catch (e) { /* 壊れていたら初期値 */ }
  }

  /* ---------- wiring ---------- */

  function hexOk(v) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v); }

  function bindHex(colorEl, hexEl, get, set) {
    colorEl.addEventListener('input', function () { set(colorEl.value); syncFields(); requestRender(); save(); });
    hexEl.addEventListener('change', function () {
      var v = hexEl.value.trim();
      if (/^[0-9a-f]{6}$/i.test(v)) v = '#' + v;
      if (hexOk(v)) set(v);
      syncFields(); requestRender(); save();
    });
    hexEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') hexEl.blur(); });
  }

  function init() {
    restore();

    // presets
    var wrap = $('#presets');
    PRESETS.forEach(function (p, i) {
      var b = document.createElement('button');
      b.className = 'preset';
      b.type = 'button';
      b.dataset.i = i;
      b.title = p.name;
      b.innerHTML = '<span class="preset-swatch" style="background:linear-gradient(180deg,' + p.top + ',' + p.bottom + ')"></span>' +
        '<span class="preset-name">' + p.name + '</span>';
      b.addEventListener('click', function () {
        state.bg.top = p.top; state.bg.bottom = p.bottom; state.bg.angle = p.angle;
        state.text.color = p.text; state.text.subColor = p.sub;
        syncFields(); requestRender(); save();
      });
      wrap.appendChild(b);
    });

    // templates
    $$('#templates .tpl').forEach(function (b) {
      b.addEventListener('click', function () {
        state.template = b.dataset.template;
        if (state.template === 'navy') {
          state.bg.top = '#1b2740'; state.bg.bottom = '#070b14';
          state.text.color = '#f4efe3'; state.text.subColor = '#b9c6dc';
          state.device.color = 'deepblue';
        } else {
          var p = PRESETS[0];
          state.bg.top = p.top; state.bg.bottom = p.bottom; state.bg.angle = 180;
          state.text.color = p.text; state.text.subColor = p.sub;
          state.device.color = 'black';
        }
        syncFields(); requestRender(); save();
      });
    });

    // tabs
    $$('#tabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        $$('#tabs .tab').forEach(function (x) { x.classList.toggle('is-on', x === t); });
        $$('.pane').forEach(function (p) { p.classList.toggle('is-on', p.dataset.pane === t.dataset.tab); });
        $('.tab-body').scrollTop = 0;
      });
    });

    // text
    $('#heading').addEventListener('input', function () {
      activeSlide().title = this.value; requestRender(); save();
    });
    $('#sub').addEventListener('input', function () {
      activeSlide().sub = this.value; requestRender(); save();
    });
    $('#posY').addEventListener('input', function () {
      activeSlide().posY = Number(this.value); requestRender(); save();
    });
    $('#zoom').addEventListener('input', function () {
      activeSlide().zoom = Number(this.value); requestRender(); save();
    });
    $('#font').addEventListener('change', function () {
      state.text.family = this.value;
      fontLoaded(this.value).then(function () { requestRender(); });
      requestRender(); save();
    });
    $('#size').addEventListener('input', function () { state.text.size = Number(this.value); requestRender(); save(); });
    $('#lineHeight').addEventListener('input', function () { state.text.lineHeight = Number(this.value); requestRender(); save(); });
    $('#textTop').addEventListener('input', function () { state.text.top = Number(this.value); requestRender(); save(); });
    $$('#align button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.text.align = b.dataset.align;
        $$('#align button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        requestRender(); save();
      });
    });

    bindHex($('#textColor'), $('#textColorHex'), function () { return state.text.color; }, function (v) { state.text.color = v; });
    bindHex($('#subColor'), $('#subColorHex'), function () { return state.text.subColor; }, function (v) { state.text.subColor = v; });

    $('#applyAll').addEventListener('click', function () {
      var src = activeSlide();
      state.slides.forEach(function (s) {
        if (s === src) return;
        s.title = src.title;
        s.sub = src.sub;
      });
      requestRender();
      status('全' + state.slides.length + '枚の文字をそろえました');
    });

    // background
    bindHex($('#bgTop'), $('#bgTopHex'), function () { return state.bg.top; }, function (v) { state.bg.top = v; });
    bindHex($('#bgBottom'), $('#bgBottomHex'), function () { return state.bg.bottom; }, function (v) { state.bg.bottom = v; });
    $('#bgAngle').addEventListener('input', function () {
      state.bg.angle = Number(this.value);
      $('#angleVal').textContent = state.bg.angle + '°';
      $$('#angles button').forEach(function (b) { b.classList.toggle('is-on', Number(b.dataset.angle) === state.bg.angle); });
      requestRender(); save();
    });
    $$('#angles button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.bg.angle = Number(b.dataset.angle);
        $('#bgAngle').value = state.bg.angle;
        $('#angleVal').textContent = state.bg.angle + '°';
        $$('#angles button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        requestRender(); save();
      });
    });

    // device
    $$('#devcolors .dev').forEach(function (b) {
      b.addEventListener('click', function () {
        state.device.color = b.dataset.device;
        $$('#devcolors .dev').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        requestRender(); save();
      });
    });
    $('#radius').addEventListener('input', function () { state.device.radius = Number(this.value); requestRender(); save(); });
    $('#scale').addEventListener('input', function () { state.device.scale = Number(this.value); requestRender(); save(); });
    $('#shadow').addEventListener('change', function () { state.device.shadow = this.checked; requestRender(); save(); });
    $('#shadowStrength').addEventListener('input', function () { state.device.strength = Number(this.value); requestRender(); save(); });

    // files
    var file = $('#file');
    file.addEventListener('change', function () {
      addFiles(this.files);
      this.value = '';
    });
    var drop = $('#drop');
    drop.addEventListener('click', function () { file.click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });

    // export
    $('#exportOne').addEventListener('click', exportOne);
    $('#exportZip').addEventListener('click', exportZip);

    // keyboard
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight') setActive(Math.min(state.slides.length - 1, state.active + 1));
      if (e.key === 'ArrowLeft') setActive(Math.max(0, state.active - 1));
    });

    window.addEventListener('resize', function () { requestRender(); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { requestRender(); });
      ro.observe($('#canvasWrap'));
    }

    // スマホではプレビューをタップで全画面に
    canvas.addEventListener('click', function () {
      if (!window.matchMedia('(max-width:860px)').matches) return;
      document.body.classList.toggle('zoom-preview');
      requestRender();
    });
    $('#zoomClose').addEventListener('click', function (e) {
      e.stopPropagation();
      document.body.classList.remove('zoom-preview');
      requestRender();
    });

    // 起動
    var samples = [
      { src: 'samples/1.jpg', title: '歩くだけで\n街が白黒に染まる', sub: '毎日の散歩や通勤がリアル陣取りバトルに！' },
      { src: 'samples/2.jpg', title: '一週間ごとに\n陣地が塗り替わる', sub: 'シーズン制だから、毎週まっさらな街で始まる。' },
      { src: 'samples/3.jpg', title: '記録は、\nぜんぶ残る', sub: '歩いた道も、塗った街も、あとから振り返れる。' }
    ];

    Promise.all(samples.map(function (s) {
      return loadImageSrc(s.src).then(function (img) {
        return { title: s.title, sub: s.sub, posY: 50, zoom: 100, img: img };
      }).catch(function () {
        return { title: s.title, sub: s.sub, posY: 50, zoom: 100, img: null };
      });
    })).then(function (slides) {
      state.slides = slides;
      state.active = 0;
      return Promise.all([fontLoaded('noto'), document.fonts ? document.fonts.ready : null]);
    }).then(function () {
      syncFields();
      renderPreview();
      renderThumbs();
    });

    syncFields();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
