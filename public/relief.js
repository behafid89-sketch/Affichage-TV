/* Relief 3D à partir d'une simple photo : la viande (couleurs chaudes) est mise en avant, éclairée, et le fond blanc devient rouge sombre.
   ES5 + WebGL 1. Sans WebGL, Relief() renvoie null et l'écran garde les photos normales. */
function Relief() {
  'use strict';
  var c = document.createElement('canvas'), gl = null, textures = {}, cartes = {}, ordre = [];
  try { gl = c.getContext('webgl', { alpha: false, antialias: false }) || c.getContext('experimental-webgl', { alpha: false, antialias: false }); } catch (e) {}
  if (!gl) return null;
  var VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var FS = [
    'precision highp float;varying vec2 v;uniform sampler2D img,rel;uniform vec2 cadre,cam;uniform float zoom;uniform vec2 lum;',
    'vec2 P(vec2 u){return vec2(u.x,1.-u.y);}',
    'float D(vec2 u){return texture2D(rel,u).r;}',
    'float L(vec2 u){vec3 k=texture2D(img,u).rgb;return dot(k,vec3(.3,.5,.2));}',
    'void main(){',
    ' vec2 u=(P(v)-.5)*cadre;',
    ' vec2 q=u/zoom+.5;',
    // La profondeur décale chaque point : ce qui est devant bouge plus et paraît plus près
    ' for(int i=0;i<6;i++){float d=D(q)-.35;q=u/(zoom*(1.+.10*d))+.5-cam*d;}',
    ' vec4 r=texture2D(rel,q);float d=r.r,fond=r.g;vec3 k=texture2D(img,q).rgb;',
    ' float e=.018;vec2 g=vec2(D(q+vec2(e,0.))-D(q-vec2(e,0.)),D(q+vec2(0.,e))-D(q-vec2(0.,e)));',
    ' float f=.0028;vec2 h=vec2(L(q+vec2(f,0.))-L(q-vec2(f,0.)),L(q+vec2(0.,f))-L(q-vec2(0.,f)));',
    ' vec3 n=normalize(vec3(-g*1.7-h*1.5,1.));',
    ' vec3 l=normalize(vec3(lum,.75));',
    ' float devant=smoothstep(.25,.6,d)*(1.-fond);',
    ' float dif=.62+.62*max(dot(n,l),0.);',
    ' float brille=pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),42.);',
    // Fond blanc : multiplié par un rouge laqué, éclairé au centre ; les ombres restent naturelles
    ' float rayon=length((P(v)-vec2(.52,.46))*vec2(1.25,1.4));',
    ' vec3 laque=mix(vec3(.62,.045,.085),vec3(.05,.004,.01),smoothstep(.05,.85,rayon));',
    ' float ombre=smoothstep(.0,.45,D(q-vec2(.035,.05))-d);',
    ' vec3 arriere=k*mix(vec3(1.),laque,fond)*(1.-.6*ombre);',
    ' vec3 avant=k*mix(1.,dif,.9)+vec3(1.,.93,.86)*brille*.34*devant;',
    ' vec3 o=mix(arriere,avant,max(devant,(1.-fond)*.35));',
    ' gl_FragColor=vec4(o,1.);}'
  ].join('\n');
  function compiler(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  var p, U = {};
  try {
    p = gl.createProgram(); gl.attachShader(p, compiler(gl.VERTEX_SHADER, VS)); gl.attachShader(p, compiler(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('programme');
  } catch (e) { if (window.console) console.log('Relief : ' + e.message); return null; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); var A = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(A); gl.vertexAttribPointer(A, 2, gl.FLOAT, false, 0, 0);
  ['img', 'rel', 'cadre', 'cam', 'zoom', 'lum'].forEach(function (n) { U[n] = gl.getUniformLocation(p, n); });
  gl.uniform1i(U.img, 0); gl.uniform1i(U.rel, 1);

  function flou(a, w, h, r) { // flou de boîte, deux passes
    var b = new Float32Array(w * h), x, y, s, i;
    for (y = 0; y < h; y++) { s = 0; for (i = -r; i <= r; i++) s += a[y * w + Math.max(0, Math.min(w - 1, i))]; for (x = 0; x < w; x++) { b[y * w + x] = s / (2 * r + 1); s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
    for (x = 0; x < w; x++) { s = 0; for (i = -r; i <= r; i++) s += b[Math.max(0, Math.min(h - 1, i)) * w + x]; for (y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
    return a;
  }
  // Referme les creux (dilater puis éroder), puis remplit les trous intérieurs
  function boucher(m, W, H, r) {
    var n = W * H, a = flou(new Float32Array(m), W, H, r), b = new Float32Array(n), vu = new Uint8Array(n), pile = [], i;
    for (i = 0; i < n; i++) b[i] = a[i] > .02 ? 0 : 1;
    flou(b, W, H, r);
    for (i = 0; i < n; i++) m[i] = b[i] > .02 && m[i] < .5 ? 0 : 1;
    function va(j) { if (!vu[j] && !m[j]) { vu[j] = 1; pile.push(j); } }
    for (i = 0; i < W; i++) { va(i); va((H - 1) * W + i); }
    for (i = 0; i < H; i++) { va(i * W); va(i * W + W - 1); }
    while (pile.length) { i = pile.pop(); if (i % W) va(i - 1); if (i % W < W - 1) va(i + 1); if (i >= W) va(i - W); if (i < n - W) va(i + W); }
    for (i = 0; i < n; i++) if (!vu[i]) m[i] = 1;
    return m;
  }
  // La carte de profondeur : chaud = devant, fond blanc repéré depuis les bords
  function carte(img) {
    var W = 320, H = Math.max(8, Math.round(320 * img.naturalHeight / img.naturalWidth)), k = document.createElement('canvas'), x, i, n = W * H, pile = [];
    k.width = W; k.height = H; x = k.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    var im = x.getImageData(0, 0, W, H), o = im.data, prof = new Float32Array(n), fond = new Float32Array(n);
    function blanc(j) { var a = o[j * 4], b = o[j * 4 + 1], c = o[j * 4 + 2], M = Math.max(a, b, c), m = Math.min(a, b, c); return m > 150 && M - m < 20 + (m > 235 ? 8 : 0); }
    function voir(j) { if (!fond[j] && blanc(j)) { fond[j] = 1; pile.push(j); } }
    for (i = 0; i < W; i++) { voir(i); voir((H - 1) * W + i); }
    for (i = 0; i < H; i++) { voir(i * W); voir(i * W + W - 1); }
    var pris = 0;
    while (pile.length) { i = pile.pop(); pris++; if (i % W) voir(i - 1); if (i % W < W - 1) voir(i + 1); if (i >= W) voir(i - W); if (i < n - W) voir(i + W); }
    var clair = pris > n * .12;
    for (i = 0; i < n; i++) {
      if (!clair) fond[i] = 0;
      var chaud = Math.max(0, Math.min(1, (o[i * 4] - o[i * 4 + 2] - 14) / 55));
      prof[i] = clair ? 1 - fond[i] : chaud;
    }
    // Silhouette pleine (les reflets et le gras ne font pas de trous), puis volume bombé
    if (!clair) { flou(prof, W, H, 5); for (i = 0; i < n; i++) prof[i] = prof[i] > .34 ? 1 : 0; prof = boucher(prof, W, H, 12); }
    else prof = boucher(prof, W, H, 3);
    var bord = flou(new Float32Array(prof), W, H, 5), dome = flou(flou(new Float32Array(prof), W, H, 24), W, H, 24);
    flou(fond, W, H, 2);
    for (i = 0; i < n; i++) {
      var v = Math.min(1, bord[i] * (.38 + .62 * dome[i]));
      o[i * 4] = v * 255; o[i * 4 + 1] = Math.min(1, fond[i] * 1.9) * 255; o[i * 4 + 2] = 0; o[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0); return k;
  }
  function texture(source, u) {
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); return t;
  }
  function preparer(id, img) {
    if (textures[id]) return textures[id];
    var t = textures[id] = { img: texture(img, 0), rel: texture(cartes[id] || (cartes[id] = carte(img)), 1), ratio: img.naturalWidth / img.naturalHeight };
    ordre.push(id);
    if (ordre.length > 20) { var v = ordre.shift(); gl.deleteTexture(textures[v].img); gl.deleteTexture(textures[v].rel); delete textures[v]; }
    return t;
  }
  // Dessine la photo dans un canvas 2D ; t en secondes, force = ampleur du mouvement
  function dessiner(id, img, cible, t, force) {
    if (gl.isContextLost()) return false;
    var q = preparer(id, img), w = cible.width, h = cible.height, r = w / h;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.img); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q.rel);
    gl.uniform2f(U.cadre, r > q.ratio ? 1 : r / q.ratio, r > q.ratio ? q.ratio / r : 1);
    gl.uniform2f(U.cam, Math.sin(t * 1.25) * .06 * force, Math.cos(t * .95) * .026 * force);
    gl.uniform1f(U.zoom, 1.07 + .05 * force * (1 - Math.cos(t * .7)) / 2);
    gl.uniform2f(U.lum, Math.sin(t * 1.25 + .8) * .75, -.55 + Math.cos(t * .9) * .2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cible.getContext('2d').drawImage(c, 0, 0); return true;
  }
  return { dessiner: dessiner };
}
