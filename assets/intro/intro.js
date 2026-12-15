/* مقدمة الدعوة: ظرف يُفتح مع أول نقرة، ثم نور يملأ الشاشة وتظهر الصفحة.
   التوقيت (بالثواني بعد النقرة) هو الكائن T أدناه. */
(function () {
const $ = id => document.getElementById('i-' + id);
const intro = document.getElementById('intro');
const clamp = v => Math.min(1, Math.max(0, v));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = p => p*p*p*(p*(p*6 - 15) + 10);          /* soft start, soft landing */
const sine = p => .5 - Math.cos(Math.PI * p) / 2;
const mix = (a, b, p) => a + (b - a) * p;

/* timeline in seconds after the tap: 7 s from tap to the end frame */
const T = {
  press:  [0, .45],     /* seal gives under the finger          */
  trace:  [.25, 2.25],  /* gold light runs once round the ring  */
  fade:   [2.25, 3.0],  /* ring glow dissolves                  */
  wave:   [2.2, 4.8],   /* shimmer across the flowers           */
  open:   [4.2, 6.6],   /* envelope opens, seal rises           */
  settle: [5.4, 7.0], /* light settles into the end frame     */
  bloom:  [6.6, 8.0], /* the camera falls into the light      */
  reveal: [8.0, 9.7]  /* light fades and the invitation shows */
};

/* ---------- the stamp: light travelling round the inner ring ---------- */
const ring = $('ring'), rc = ring.getContext('2d');
const CX = 166, CY = 164, R = 110;                       /* in seal.png pixels */
function drawRing(t) {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.round(ring.clientWidth * d);
  if (ring.width !== size) ring.width = ring.height = size;
  rc.setTransform(1,0,0,1,0,0); rc.clearRect(0,0,size,size);
  const p = ramp(t, ...T.trace), a = ramp(t, T.trace[0], T.trace[0] + .2) * (1 - sine(ramp(t, ...T.fade)));
  if (t < 0 || a <= 0) return;
  rc.setTransform(size/322,0,0,size/322,0,0);
  rc.lineCap = 'round';
  const sweep = sine(p) * Math.PI * 2, top = -Math.PI / 2;
  const head = top - sweep;                              /* counter-clockwise */
  const N = 72;
  rc.fillStyle = `rgba(150,70,20,${a * .17})`;
  rc.beginPath(); rc.arc(CX,CY,R+9,0,7); rc.fill();
  /* trail: brightest at the head, but the whole travelled ring stays lit */
  for (const [width, color, strength] of [[34,'255,150,20',.2],[19,'255,180,30',.55],[10,'255,214,70',.95],[4,'255,250,205',1]]) {
    for (let i = 0; i < N; i++) {
      const f0 = i / N, f1 = (i + 1) / N;                 /* 0 = start, 1 = head */
      if (sweep <= 0) break;
      rc.strokeStyle = `rgba(${color},${a * strength * (.5 + .5 * Math.pow(f1, 2))})`;
      rc.lineWidth = width * (.55 + .45 * f1);
      rc.lineCap = i === N - 1 ? 'round' : 'butt';
      rc.beginPath();
      rc.arc(CX, CY, R, top - sweep*f0, top - sweep*f1 - .004, true);
      rc.stroke();
    }
  }
  /* bright point leading the light */
  const spot = a * (1 - ramp(p, .88, 1));
  const x = CX + R*Math.cos(head), y = CY + R*Math.sin(head);
  const g = rc.createRadialGradient(x,y,0,x,y,40);
  g.addColorStop(0, `rgba(255,255,235,${spot})`);
  g.addColorStop(.25, `rgba(255,220,110,${spot*.8})`);
  g.addColorStop(1, 'rgba(255,180,50,0)');
  rc.fillStyle = g; rc.fillRect(x-40,y-40,80,80);
  /* warmth building across the wax face */
  const w = rc.createRadialGradient(CX,CY,R*.35,CX,CY,R);
  w.addColorStop(0, 'rgba(255,205,90,0)');
  w.addColorStop(1, `rgba(255,205,90,${a * sine(p) * .3})`);
  rc.fillStyle = w; rc.beginPath(); rc.arc(CX,CY,R,0,7); rc.fill();
}

/* ---------- sparkles (one pre-drawn sprite, cheap to repeat) ---------- */
const dot = document.createElement('canvas'); dot.width = dot.height = 32;
{ const c = dot.getContext('2d'), g = c.createRadialGradient(16,16,0,16,16,16);
  g.addColorStop(0,'#fff6d8'); g.addColorStop(.2,'rgba(255,210,120,.9)'); g.addColorStop(1,'rgba(255,170,60,0)');
  c.fillStyle = g; c.fillRect(0,0,32,32); }
const sparks = Array.from({length: 70}, () => ({
  x: .5 + (Math.random() - .5) * .75, y: .5 + (Math.random() - .55) * .55,
  r: 2 + Math.random() * 5, s: .5 + Math.random() * 1.4, f: Math.random() * 7
}));
const cv = $('fx'), ctx = cv.getContext('2d');
function drawSparks(t, alpha) {
  const d = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w*d)) cv.width = Math.round(w*d);
  if (cv.height !== Math.round(h*d)) cv.height = Math.round(h*d);
  ctx.setTransform(d,0,0,d,0,0); ctx.clearRect(0,0,w,h);
  if (!alpha) return;
  for (const p of sparks) {
    ctx.globalAlpha = alpha * Math.pow(Math.max(0, Math.sin(t*p.s + p.f)), 2);
    const y = ((p.y - t*.006*p.s) % 1 + 1) % 1;
    ctx.drawImage(dot, p.x*w - p.r, y*h - p.r, p.r*2, p.r*2);
  }
}

/* ---------- the envelope: real pieces that change shape (no double images) ----------
   Every point has a closed position and an open position (artwork pixels, 941 x 1672). */
const W = 941, H = 1672;
const along = (pts, y) => {                      /* x of an edge at height y */
  let i = 1;
  while (i < pts.length - 1 && pts[i][1] < y) i++;
  const [ax, ay] = pts[i-1], [bx, by] = pts[i];
  return ax + (bx - ax) * (y - ay) / (by - ay);
};
/* edges in the open (last) frame */
const topL  = [[0,0],[100,89],[200,167],[300,251],[420,362],[474,410]];
const topR  = [[941,0],[900,40],[800,118],[700,202],[600,295],[525,364],[474,410]];
const sideL = [[4,0],[30,40],[100,150],[200,305],[300,455],[410,610],[472,695]];
const sideR = [[937,0],[920,40],[875,108],[750,302],[650,450],[590,538],[478,695]];
const botL  = [[418,910],[350,1000],[270,1103],[200,1200],[100,1343],[0,1495]];
const botR  = [[535,910],[600,995],[700,1128],[800,1268],[900,1410],[941,1470]];
/* edges in the closed (first) frame */
const cTL = y => 28 + y * .625,   cTR = y => 915 - y * .630;
const cBL = y => (1525 - y) * .611, cBR = y => 941 - (1525 - y) * .578;
const O = 7;                                     /* each piece keeps its own gold edge */

/* a piece is a list of rows; a row is [closedLeft, openLeft, closedRight, openRight] */
function mesh(rows, bulge = 0) {
  const out = [], M = 8;
  const point = (r, u) => {
    const c = [mix(r[0][0], r[2][0], u), mix(r[0][1], r[2][1], u)];
    const o = [mix(r[1][0], r[3][0], u), mix(r[1][1], r[3][1], u)];
    if (r === rows[0]) o[1] -= bulge * Math.sin(Math.PI * u);
    return [c[0]/W, c[1]/H, o[0]/W, o[1]/H];
  };
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < M; j++) {
      const a = point(rows[i], j/M), b = point(rows[i], (j+1)/M);
      const c = point(rows[i+1], j/M), d = point(rows[i+1], (j+1)/M);
      out.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  return out;
}
const steps = n => Array.from({length: n + 1}, (_, i) => i / n);

const topRows = steps(24).map(s => {
  const yc = s * 724, yo = s * 410;
  return [[cTL(yc) - O, yc], [along(topL, yo) - O, yo], [cTR(yc) + O, yc], [along(topR, yo) + O, yo]];
});
const bottomRows = steps(24).map(s => {
  const yc = mix(734, 1525, s), yl = mix(910, 1495, s), yr = mix(910, 1470, s);
  return [[cBL(yc) - O, yc], [along(botL, yl) - O, yl], [cBR(yc) + O, yc], [along(botR, yr) + O, yr]];
});
bottomRows.push([[0,H],[0,H],[W,H],[W,H]]);

function sideRows(right) {
  const edge = right ? sideR : sideL, bot = right ? botR : botL;
  const ct = right ? cTR : cTL, cb = right ? cBR : cBL, dir = right ? -1 : 1;
  const X = right ? W : 0, end = right ? 1470 : 1495;
  const row = (c, o) => [[X, c[1]], [X, o[1]], c, o];
  const upper = yc => row([ct(yc) + dir*O, yc], [along(edge, yc * 695/735) + dir*O, yc * 695/735]);
  const lower = yc => { const yo = mix(910, end, (yc - 735) / 790);
    return row([cb(yc) + dir*O, yc], [along(bot, yo) + dir*O, yo]); };
  const rows = steps(20).map(s => upper(s * 660));
  /* the junction keeps some height, so no texture gets smeared as the gap opens */
  rows.push(row([478 + dir*O, 735], [(right ? 512 : 440) + dir*O, 800]));
  steps(20).forEach(s => rows.push(lower(mix(810, 1525, s))));
  rows.push(row([X, H], [X, H]));
  return rows;
}

const backdrop = mesh([[[0,0],[0,0],[W,0],[W,0]], [[0,H],[0,H],[W,H],[W,H]]]);
const pieces = [mesh(sideRows(false)), mesh(sideRows(true)), mesh(bottomRows, 8), mesh(topRows)];

const scene = $('scene');
const gl = scene.getContext('webgl', {antialias: true, alpha: false});
let uni, buffers, sceneReady = false, last = [0, 0];

function initScene(closedImg, openImg) {
  const prog = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, `attribute vec2 a, b; uniform float p; varying vec2 va, vb;
      void main(){ va = a; vb = b; vec2 q = mix(a, b, p); gl_Position = vec4(q.x*2.-1., 1.-q.y*2., 0., 1.); }`],
    [gl.FRAGMENT_SHADER, `precision mediump float; uniform sampler2D c, o; uniform float k; varying vec2 va, vb;
      void main(){ gl_FragColor = mix(texture2D(c, va), texture2D(o, vb), k); }`]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  [closedImg, openImg].forEach((img, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [n, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
                          [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
      gl.texParameteri(gl.TEXTURE_2D, n, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  });
  gl.uniform1i(gl.getUniformLocation(prog, 'c'), 0);
  gl.uniform1i(gl.getUniformLocation(prog, 'o'), 1);
  uni = {p: gl.getUniformLocation(prog, 'p'), k: gl.getUniformLocation(prog, 'k')};
  const locs = [gl.getAttribLocation(prog, 'a'), gl.getAttribLocation(prog, 'b')];
  buffers = [backdrop, ...pieces].map(data => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return {buf, n: data.length / 4, locs};
  });
  sceneReady = true;
}

/* p = how far the pieces have moved, k = blend from closed colours to lit colours */
function drawScene(p, k) {
  last = [p, k];
  if (!gl) {
    scene.style.background = `url(${k < .5 ? $('poster').src : (window.INTRO_TEXTURES || {}).open}) 0 0/100% 100%`;
    return;
  }
  if (!sceneReady) return;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(scene.clientWidth * d), h = Math.round(scene.clientHeight * d);
  if (scene.width !== w || scene.height !== h) { scene.width = w; scene.height = h; }
  gl.viewport(0, 0, w, h);
  buffers.forEach(({buf, n, locs}, i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    locs.forEach((loc, j) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 16, j * 8); });
    gl.uniform1f(uni.p, i ? p : 1);              /* piece 0 is what lies behind: it never moves */
    gl.uniform1f(uni.k, i ? k : 1);
    gl.drawArrays(gl.TRIANGLES, 0, n);
  });
}
addEventListener('resize', () => drawScene(...last));

function render(t) {
  const o = smooth(ramp(t, ...T.open));
  const press = Math.sin(Math.PI * ramp(t, ...T.press));

  drawRing(t);
  $('halo').style.opacity = t < 0 ? 0 : Math.max(
    .7 * sine(ramp(t, .5, 2.0)) * (1 - sine(ramp(t, 2.2, 3.4))), o * .5);

  const w = ramp(t, ...T.wave), gold = $('gold');
  gold.style.opacity = sine(ramp(w, 0, .12)) * (1 - sine(ramp(w, .85, 1)));
  if (w > 0 && w < 1) {
    const r = mix(4, 132, sine(w));
    gold.style.maskImage = gold.style.webkitMaskImage =
      `radial-gradient(ellipse 100% 62% at 50% 46%, transparent ${r-42}%, #000 ${r-22}%, #000 ${r-8}%, transparent ${r+12}%)`;
  }

  drawScene(o, sine(ramp(o, .02, .75)));

  const dip = 1 - .045 * press;
  $('seal').style.transform =
    `translate(-50%,-50%) translate(calc(var(--w) * ${.00107*o}), calc(var(--h) * ${-.17763*o})) ` +
    `scale(${mix(1, 296/322, o) * dip}, ${mix(1, 284/322, o) * dip})`;
  const swap = sine(ramp(t, T.open[0] + .7, T.open[1] - .2));
  $('seal2').style.opacity = swap;
  $('seal1').style.opacity = swap < 1 ? 1 : 0;

  const burst = Math.pow(Math.sin(Math.PI * ramp(t, T.open[0], T.settle[1])), 2);
  const idle = sine(ramp(t, ...T.settle));
  $('light').style.opacity = Math.min(1, burst*.9 + idle*(.12 + .12*Math.sin(t*1.8)));
  $('rays').style.opacity = Math.min(1, burst*.6 + idle*(.22 + .08*Math.sin(t*1.3)));
  $('rays').style.transform = `rotate(${t*3}deg)`;
  drawSparks(t, sine(ramp(t, T.open[0] + .5, T.settle[1])));
  transition(t);
}


/* ---------- from the envelope into the invitation ---------- */
const root = document.documentElement;
const env = $('env'), bloom = $('bloom'), flash = $('flash');
let box = null, revealed = false, finished = false, raf = 0;

function unlock() {                      /* page is free to scroll, hero animations start */
  if (revealed) return;
  revealed = true;
  root.classList.remove('intro-lock');
  intro.style.pointerEvents = 'none';
}
function finish() {
  if (finished) return;
  finished = true; cancelAnimationFrame(raf);
  try { const x = gl && gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); } catch (e) {}
  intro.remove();
  root.classList.remove('intro-lock');
  window.dispatchEvent(new Event('intro:done'));
}
function transition(t) {
  const b = ramp(t, ...T.bloom), r = ramp(t, ...T.reveal);
  if (b <= 0) return;
  if (!box) { const e = env.getBoundingClientRect(); box = { x: e.left + e.width * .51, y: e.top + e.height * .49 }; }
  const vmax = Math.max(innerWidth, innerHeight), size = vmax * 4;
  /* push in towards the light, faster and faster */
  env.style.transform = `scale(${1 + 1.1 * Math.pow(b, 2.4)})`;
  /* a disc of light grows from the opening until it covers the whole screen */
  bloom.style.width = bloom.style.height = size + 'px';
  bloom.style.left = (box.x - size / 2) + 'px'; bloom.style.top = (box.y - size / 2) + 'px';
  bloom.style.transform = `scale(${mix(.02, 1, smooth(b))})`;
  bloom.style.opacity = sine(ramp(b, 0, .3)) * (r > 0 ? 0 : 1);
  if (r <= 0) { flash.style.opacity = ramp(b, .62, 1); return; }
  /* fully covered: swap the envelope for the page, then let the light go */
  if (!revealed) { env.style.visibility = 'hidden'; intro.style.background = 'transparent'; unlock(); }
  flash.style.opacity = 1 - smooth(r);
  if (r >= 1) finish();
}
function quickOpen() {                   /* reduced motion, or pictures failed to load */
  unlock();
  intro.style.transition = 'opacity .8s ease';
  intro.style.opacity = 0;
  setTimeout(finish, 850);
}

/* decode every picture before the first tap so nothing pops in mid-way */
const load = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
const script = src => new Promise((ok, fail) => {
  const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = fail;
  document.body.appendChild(el);
});
const ready = Promise.all([
  script('assets/intro/textures.js').then(() => Promise.all([load(window.INTRO_TEXTURES.closed), load(window.INTRO_TEXTURES.open)])),
  ...['assets/intro/gold.webp', 'assets/intro/seal-end.webp'].map(src => load(src).catch(() => {}))
]).then(([[closedImg, openImg]]) => {
  if (gl) initScene(closedImg, openImg);
  drawScene(...last);
  scene.style.opacity = 1;
}).catch(() => 'failed');

/* show the envelope only once its picture and seal are decoded, so they appear together */
Promise.all([$('poster').decode(), $('seal1').decode()]).catch(() => {}).then(() => intro.classList.add('ready'));
setTimeout(() => intro.classList.add('ready'), 3000);

let started = false;
async function openEnvelope() {
  if (started) return;
  started = true;
  $('btn').remove();
  /* the music starts inside the tap itself, the only moment browsers allow it */
  if (window.startMusic) window.startMusic();
  const result = await ready;
  if (result === 'failed' || matchMedia('(prefers-reduced-motion: reduce)').matches) { quickOpen(); return; }
  let t0;
  raf = requestAnimationFrame(function frame(now) {
    t0 ??= now;
    render((now - t0) / 1000);
    if (!finished) raf = requestAnimationFrame(frame);
  });
}

try { history.scrollRestoration = 'manual'; } catch (e) {}
scrollTo(0, 0);
render(-1);
$('btn').addEventListener('click', openEnvelope);
if (location.search.includes('introDebug')) window.__intro = { render, T };

})();
