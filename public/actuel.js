/* Écran du futur : chaque viande naît de points d'or, puis un anneau laser la rend réelle.
   Tout est dessiné par la puce graphique (WebGL 1) ; les textes sont du HTML. ES5 volontairement. */
(function () {
  'use strict';
  var racine = document.documentElement, ecran = $('ecran'), toile = $('gl');
  var TEST = /[?&]t=/.test(location.search), APERCU = /[?&]apercu=/.test(location.search), VUE = APERCU || /[?&]ips=0/.test(location.search), MESURE = /[?&]mesure/.test(location.search);
  function $(id) { return document.getElementById(id); }
  function el(b, c, t) { var e = document.createElement(b); if (c) e.className = c; if (t != null) e.appendChild(document.createTextNode(t)); return e; }
  function classe(e, n, oui) { var c = (' ' + e.className + ' ').replace(' ' + n + ' ', ' '); if (oui) c += n; c = c.replace(/^\s+|\s+$/g, ''); if (e.className !== c) e.className = c; }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function ecrire(e, t) { vider(e); if (t) e.appendChild(document.createTextNode(t)); }
  function borne(v, a, b) { return v < a ? a : v > b ? b : v; }
  function doux(u) { u = borne(u, 0, 1); return u * u * (3 - 2 * u); }
  function lent(u) { return 1 - Math.pow(1 - borne(u, 0, 1), 3); }
  function mix(a, b, u) { return a + (b - a) * u; }
  function pic(x) { return Math.exp(-x * x); }

  // /futur?planche=1 : toutes les viandes isolées sur une page, pour les contrôler d'un coup d'œil
  if (/[?&]planche=/.test(location.search)) {
    var q = new XMLHttpRequest(); q.onload = function () {
      var d = JSON.parse(q.responseText), i, j; document.body.style.cssText = 'overflow:auto;cursor:auto;height:auto;background:#5e1420;font:14px Arial;color:#fff'; vider(document.body);
      for (i = 0; i < d.rayons.length; i++) for (j = 0; j < d.rayons[i].produits.length; j++) { var x = d.rayons[i].produits[j], c = el('div'), m = el('img'); c.style.cssText = 'display:inline-block;width:170px;height:158px;margin:2px;text-align:center;vertical-align:top;font-size:14px'; m.src = '/photo/' + x.photo + (x.holo ? '-h' + x.holo + '.webp' : '.jpg'); m.style.cssText = 'max-width:166px;max-height:130px;' + (x.holo ? '' : 'border:2px solid #fc6'); c.appendChild(m); c.appendChild(el('div', '', x.nom + (x.holo ? '' : ' (entière)'))); document.body.appendChild(c); }
    }; q.open('GET', '/api/futur', true); q.send(); return;
  }

  /* ---------- Puce graphique ---------- */
  var gl = null, opt = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: TEST, powerPreference: 'high-performance' };
  // Puce bloquée ou qui a lâché deux fois en 24 h : même écran, mais dessiné sans elle (SANS), avec de simples images
  var perte = null; try { perte = JSON.parse(localStorage.getItem('perte')); } catch (e) {} if (!perte || new Date().getTime() - perte.t > 864e5) perte = { n: 0, t: 0 };
  // Écrans Android professionnels (iiyama) : leur puce se fige au bout de quelques heures, on ne s'en sert jamais
  var ANDROID = /Android/.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent), FORCE = ANDROID || perte.n >= 2 || /[?&]sans/.test(location.search);
  if (!FORCE) try { gl = toile.getContext('webgl', opt) || toile.getContext('experimental-webgl', opt); } catch (e) {}
  var SANS = null;
  if (!gl && window.Proxy) {
    SANS = { calque: el('div'), socles: [], anneaux: [], ns: 0, na: 0 }; SANS.calque.id = 'sans'; ecran.insertBefore(SANS.calque, toile.nextSibling); toile.style.display = 'none';
    SANS.fond = el('img'); SANS.fond.src = '/coucher-1.jpg'; SANS.fond.id = 'sansfond'; SANS.calque.appendChild(SANS.fond);
    gl = new Proxy({}, { get: function (o, n) { n = String(n); if (/^[A-Z0-9_]+$/.test(n)) return 0; if (n === 'getShaderParameter') return function () { return true; }; if (n === 'getProgramParameter') return function () { return 0; }; if (/^create/.test(n)) return function () { return {}; }; if (n === 'deleteTexture') return function (e) { if (e && e.parentNode) { e.parentNode.removeChild(e); e.width = e.height = 1; } }; return function () {}; } });
    if (!FORCE) setInterval(function () { try { var c = document.createElement('canvas'), g = c.getContext('webgl'); if (g && !g.isContextLost()) location.reload(); } catch (e) {} }, 600000); // la puce remarche : on y revient
  }
  function poser(e, t, a) { if (e.sT !== t) { e.sT = t; e.style.transform = t; } a = a.toFixed(3); if (e.sA !== a) { e.sA = a; e.style.opacity = a; } }
  function piece(l, n, c, src) { if (!l[n]) { l[n] = el(src ? 'img' : 'div', c); if (src) l[n].src = src; SANS.calque.insertBefore(l[n], SANS.fond.nextSibling); } return l[n]; }
  if (!gl) { racine.style.fontSize = (window.innerWidth || 1920) / 19.2 + 'px'; ecrire($('attente'), 'Cet écran ne peut pas afficher la version du futur. Retour à l’écran habituel…'); setTimeout(function () { location.replace('/tv-ancien' + location.search); }, APERCU ? 0 : 5000); return; }
  toile.addEventListener('webglcontextlost', function (e) { e.preventDefault(); // la puce n'a pas suivi : la prochaine fois, image plus légère
    try { localStorage.setItem('perte', JSON.stringify({ n: perte.n + 1, t: new Date().getTime() })); localStorage.setItem('leger', JSON.stringify({ e: Math.max(.34, ECH - .22), f: FIN, p: 1, t: new Date().getTime() })); } catch (x) {} setTimeout(function () { location.reload(); }, 2000); });
  var ECH = 1, FIN = 1; // définition de l'image et part des points affichés : baissées si la télé est trop lente
  // Écrans Android professionnels (iiyama) : petite puce graphique, on démarre léger, avec des images moins lourdes en mémoire
  var PETIT = ANDROID; if (PETIT) { ECH = .67; FIN = .7; }
  if (!TEST) try { var lg = JSON.parse(localStorage.getItem('leger')); if (lg && new Date().getTime() - lg.t < 6048e5) { ECH = Math.min(ECH, borne(lg.e, .3, 1)); FIN = Math.min(FIN, borne(lg.f, .1, 1)); if (lg.p) PETIT = true; } } catch (e) {}

  function programme(v, f) {
    function s(t, c) { var o = gl.createShader(t); gl.shaderSource(o, c); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    var p = gl.createProgram(), i, n, u = {}, a = {};
    gl.attachShader(p, s(gl.VERTEX_SHADER, v)); gl.attachShader(p, s(gl.FRAGMENT_SHADER, '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' + f)); gl.linkProgram(p);
    for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { var x = gl.getActiveUniform(p, i).name; u[x] = gl.getUniformLocation(p, x); }
    for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { var y = gl.getActiveAttrib(p, i).name; a[y] = gl.getAttribLocation(p, y); }
    return { p: p, u: u, a: a };
  }
  var TETE = 'precision highp float;\nvec4 P(vec2 p){return vec4(p.x/960.-1.,1.-p.y/540.,0.,1.);}\nfloat ss(float u){u=clamp(u,0.,1.);return u*u*(3.-2.*u);}\n';
  // Les points : du titre (ou du centre) au tourbillon, puis à la forme de la viande, en relief
  var pPts = programme(TETE +
    'attribute vec2 aDe;attribute vec4 aA;attribute vec3 aR;uniform vec2 uC;uniform float uW,uTh,uF,uRev,uH,uBy,uT,uS,uAl,uK,uD;varying float vA,vL;' +
    'void main(){float C=cos(uTh),S=sin(uTh);float X=aA.x*C+aA.z*S,Z=-aA.x*S+aA.z*C,pe=1./(1.+Z*.55);vec2 but=uC+vec2(X,aA.y)*uW*pe;' +
    'float m=ss(uF*1.7-aR.y*.7),a=1.;vec2 p=but;' +
    'if(m<1.){vec2 v;if(uK>.5){float an=aR.x+(1.-m)*7.+uT*1.1,ra=uW*(.52-.2*m)*(1.+aR.z*.25);v=vec2(uC.x+cos(an)*ra,uBy+sin(an)*ra*.2-aR.y*uW*.62*ss(uF*2.2));v=mix(aDe,v,ss(uF*3.2-aR.z*.6));}else{v=aDe;v.y-=sin(m*3.14159)*(90.+aR.y*160.);}p=mix(v,but,m);}' +
    'p+=vec2(cos(aR.x)*.34*aR.z,sin(aR.x)*.26*aR.z-.08)*uD*uW;' +
    'if(uRev>0.&&aA.y+uH*.5<uH*uRev)a=0.;' +
    'vL=aA.w;vA=a*uAl*clamp(1.15-Z*1.6,.3,1.3)*(.34+vL*.8);gl_Position=vA<.01?vec4(2.,2.,0.,1.):P(p);gl_PointSize=uS*(.7+vL*.7)*pe;}',
    'varying float vA,vL;void main(){float d=length(gl_PointCoord-.5)*2.;float k=clamp(1.-d,0.,1.);k=k*k*.55+smoothstep(.52,.3,d);gl_FragColor=vec4(vec3(1.,.41+vL*.55,.13+vL*.5)*vA*k,0.);}');
  // Les photos : révélation par le laser, éclat de lumière, reflet au sol, cadre d'or si la photo est entière
  var pImg = programme(TETE + 'attribute vec2 aQ;uniform vec4 uB;varying vec2 vU;void main(){vU=aQ;gl_Position=P(uB.xy+aQ*uB.zw);}',
    'varying vec2 vU;uniform sampler2D uX;uniform float uRev,uAl,uLu,uGl,uCa,uRf;uniform vec2 uPx;' +
    'void main(){if(vU.y>uRev)discard;vec2 u=vU;if(uRf>.5)u.y=1.-u.y;vec4 c=texture2D(uX,u);if(uCa>.5){vec2 b=min(vU,1.-vU)/uPx;float m=min(b.x,b.y);c=m<4.?vec4(1.,.8,.42,1.)*(m<2.8?1.:.25):c;c.a=1.;}' +
    'vec3 r=c.rgb*uLu;float g=vU.x+vU.y*.25-uGl;r+=c.a*vec3(1.,.95,.84)*.6*smoothstep(.13,0.,abs(g));if(uRev<1.)r+=c.a*vec3(1.,.75,.4)*smoothstep(.09,0.,uRev-vU.y)*.8;float a=uAl;if(uRf>.5)a*=.2*(1.-vU.y);gl_FragColor=vec4(r*a,c.a*a);}');
  // Le coucher de soleil derrière la scène ; la mer ondule doucement. Tant qu'il n'est pas chargé, le fond reste noir.
  var pFond = programme(TETE + 'attribute vec2 aQ;varying vec2 vU;void main(){vU=aQ;gl_Position=P(aQ*vec2(1920.,1080.));}',
    'varying vec2 vU;uniform sampler2D uX;uniform float uT,uA;void main(){vec2 u=vU;float m=smoothstep(.705,.80,u.y)*smoothstep(.15,.22,u.x)*smoothstep(.93,.86,u.x);u.x+=(sin(u.y*190.-uT*1.7)*.0016+sin(u.y*83.+uT*1.1+u.x*9.)*.0013)*m*(.4+u.y);u.y+=sin(u.x*38.+uT*.9)*.0012*m;gl_FragColor=vec4(texture2D(uX,u).rgb*mix(vec3(1.,.72,.42),vec3(1.),smoothstep(.34,.86,uA))*uA,1.);}');
  var decor = null;
  // Lumière : socle, cône, anneau, onde, fond, selon uM
  var pLum = programme(TETE + 'attribute vec2 aQ;uniform vec4 uB;varying vec2 vU;void main(){vU=aQ;gl_Position=P(uB.xy+aQ*uB.zw);}',
    'varying vec2 vU;uniform float uM,uT,uA,uE;' +
    'float arc(float r,float R,float w){return smoothstep(w,w*.45,abs(r-R));}float tr(float a,float n,float p){return smoothstep(.0,.03,fract(a*n)-p);}' +
    'void main(){vec2 p=vU*2.-1.;vec3 c=vec3(0.);float al=0.;' +
    'if(uM<.5){float r=length(p)*1.18,a=atan(p.y,p.x)/6.28318+.5;vec3 o=vec3(1.,.8,.42),b=vec3(1.,.24,.3);' +
    'c+=o*arc(r,1.,.018)*tr(a+uT*.1,8.,.2)+b*arc(r,.86,.045)*tr(a-uT*.15,4.,.4)+o*.9*arc(r,.72,.014)*tr(a+uT*.07,60.,.45)+o*arc(r,.62,.018)*tr(a+uT*.2,4.,.16)+o*.6*arc(r,1.12,.009)*tr(a-uT*.05,70.,.6);c+=vec3(1.,.72,.36)*uE*.75*smoothstep(.62,0.,r);c*=uA;}' +
    'else if(uM<1.5){float w=mix(.98,.58,vU.y),e=smoothstep(w,w-.03,abs(p.x));c=vec3(1.,.55,.24)*e*pow(vU.y,2.2)*smoothstep(1.,.9,vU.y+.06*p.x*p.x)*uA*uE*.55;}' +
    'else if(uM<2.5){float r=length(p);c=(vec3(1.,.95,.8)*arc(r,.9,.02)+vec3(1.,.42,.2)*arc(r,.9,.1)*.5+vec3(1.,.6,.3)*.12*step(r,.9))*uA;}' +
    'else if(uM<3.5){float r=length(p);c=vec3(1.,.8,.48)*arc(r,.94,.05*uA+.004)*uA;}' +
    'else{float r=length((vU-vec2(.5,.44))*vec2(1.6,1.));c=mix(vec3(.052,.046,.044),vec3(0.),smoothstep(0.,.62,r));al=1.;}' +
    'gl_FragColor=vec4(c,al);}');
  // Lignes du sol et poussière d'or
  var pSol = programme(TETE + 'attribute vec2 aV;uniform vec3 uZ;uniform float uT;varying float vI;void main(){vec2 p;if(aV.x>=2.){float u=fract((aV.x-2.+uT*.5)/12.);vI=.06+.5*u;p=vec2(aV.y*1920.,uZ.x+uZ.y*u*u);}else{vI=.2;p=vec2(960.+aV.x*(aV.y>0.?6500.:1612.),uZ.x+uZ.y*aV.y);}vI*=uZ.z;gl_Position=P(p);}',
    'varying float vI;void main(){gl_FragColor=vec4(vec3(1.,.36,.3)*vI,0.);}');
  var pOr = programme(TETE + 'attribute vec4 aV;uniform float uT,uS;varying float vA;void main(){float y=mod(aV.y-uT*(10.+aV.z*34.),1080.);vA=.12+.55*abs(sin(uT*1.4+aV.w*20.));gl_Position=P(vec2(aV.x+sin(uT*.7+aV.w*9.)*22.,y));gl_PointSize=uS*(2.4+aV.z*4.);}',
    'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.78,.42)*vA*smoothstep(1.,.1,d),0.);}');

  function tampon(l) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.STATIC_DRAW); return b; }
  var CARRE = tampon([0, 0, 1, 0, 0, 1, 1, 1]), SOL, nSol, POUD, i, l = [];
  for (i = 0; i < 12; i++) l.push(2 + i, 0, 2 + i, 1);
  for (i = -26; i <= 26; i++) l.push(i / 26, 0, i / 26, 1);
  SOL = tampon(l); nSol = l.length / 2; l = [];
  for (i = 0; i < 220; i++) l.push(Math.random() * 1920, Math.random() * 1080, Math.random(), Math.random());
  POUD = tampon(l);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // couleur sans transparence = lumière qui s'ajoute
  var actifs = [];
  function attributs(p, l) { // l : [nom, taille, pas, décalage]
    var k, i; for (k = 0; k < actifs.length; k++) gl.disableVertexAttribArray(actifs[k]);
    actifs = []; for (i = 0; i < l.length; i++) { var a = p.a[l[i][0]]; if (a == null || a < 0) continue; gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, l[i][1], gl.FLOAT, false, l[i][2] * 4, l[i][3] * 4); actifs.push(a); }
  }
  function lumiere(m, x, y, w, h, t, a, e) {
    if (a <= 0.004) return;
    gl.useProgram(pLum.p); gl.bindBuffer(gl.ARRAY_BUFFER, CARRE); attributs(pLum, [['aQ', 2, 2, 0]]);
    gl.uniform4f(pLum.u.uB, x, y, w, h); gl.uniform1f(pLum.u.uM, m); gl.uniform1f(pLum.u.uT, t % 100); gl.uniform1f(pLum.u.uA, a); gl.uniform1f(pLum.u.uE, e || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function sol(hz, h, a, t) {
    if (a <= 0.01) return;
    gl.useProgram(pSol.p); gl.bindBuffer(gl.ARRAY_BUFFER, SOL); attributs(pSol, [['aV', 2, 2, 0]]);
    // on ne dessine que dans la bande du sol
    var H = toile.height; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.floor(H - (hz + h) * H / 1080)), toile.width, Math.ceil(h * H / 1080));
    gl.uniform3f(pSol.u.uZ, hz, h, a); gl.uniform1f(pSol.u.uT, t); gl.drawArrays(gl.LINES, 0, nSol); gl.disable(gl.SCISSOR_TEST);
  }
  function image(o, cx, cy, w, rev, al, lu, gli, reflet) {
    if (SANS) { if (reflet) return; var e = o.tex; if (!e.sW) { e.sW = w; e.style.width = w / 100 + 'rem'; e.style.left = -w / 200 + 'rem'; e.style.top = -w * o.r / 200 + 'rem'; if (o.entiere) e.style.outline = '.03rem solid #ffd978'; }
      var cl = rev < 1 ? 'inset(0 0 ' + ((1 - rev) * 100).toFixed(1) + '% 0)' : 'none'; if (e.sC !== cl) { e.sC = cl; e.style.clipPath = cl; } return poser(e, 'translate(' + (cx / 100).toFixed(3) + 'rem,' + (cy / 100).toFixed(3) + 'rem) scale(' + (w / e.sW).toFixed(4) + ')', al); }
    if (!o.tex || rev <= 0 || al <= 0.004) return;
    var h = w * o.r; gl.useProgram(pImg.p); gl.bindBuffer(gl.ARRAY_BUFFER, CARRE); attributs(pImg, [['aQ', 2, 2, 0]]);
    gl.bindTexture(gl.TEXTURE_2D, o.tex);
    if (reflet) gl.uniform4f(pImg.u.uB, cx - w / 2, reflet, w, h * .45); else gl.uniform4f(pImg.u.uB, cx - w / 2, cy - h / 2, w, h);
    gl.uniform1f(pImg.u.uRev, rev); gl.uniform1f(pImg.u.uAl, al); gl.uniform1f(pImg.u.uLu, lu); gl.uniform1f(pImg.u.uGl, gli == null ? -9 : gli);
    gl.uniform1f(pImg.u.uCa, o.entiere ? 1 : 0); gl.uniform1f(pImg.u.uRf, reflet ? 1 : 0); gl.uniform2f(pImg.u.uPx, 1 / w, 1 / h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function points(b, n, o) {
    if (!b || o.al <= 0.004) return;
    gl.useProgram(pPts.p); gl.bindBuffer(gl.ARRAY_BUFFER, b); attributs(pPts, [['aDe', 2, 9, 0], ['aA', 4, 9, 2], ['aR', 3, 9, 6]]);
    var u = pPts.u; gl.uniform2f(u.uC, o.cx, o.cy); gl.uniform1f(u.uW, o.w); gl.uniform1f(u.uTh, o.th || 0); gl.uniform1f(u.uF, o.f); gl.uniform1f(u.uRev, o.rev || 0); gl.uniform1f(u.uH, o.r || 0); gl.uniform1f(u.uBy, o.by || 0);
    gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uS, o.s * toile.width / 1920); gl.uniform1f(u.uAl, o.al); gl.uniform1f(u.uK, o.k ? 1 : 0); gl.uniform1f(u.uD, o.d || 0); gl.drawArrays(gl.POINTS, 0, Math.floor(n * FIN));
  }
  function socle(cx, by, r, on, t, force) { if (SANS) { var e = piece(SANS.socles, SANS.ns++, 'socle', '/socle.svg'), l = (r * 2.36).toFixed(0); if (e.sL !== l) { e.sL = l; e.style.width = l / 100 + 'rem'; } return poser(e, 'translate(' + ((cx - r * 1.18) / 100).toFixed(3) + 'rem,' + ((by - r * 1.72) / 100).toFixed(3) + 'rem)', Math.min(1, on)); } lumiere(1, cx - r * 1.12, by - r * 1.72, r * 2.24, r * 1.72, t, on, force); lumiere(0, cx - r * 1.18, by - r * .236, r * 2.36, r * .472, t, on, force); }
  function anneau(cx, cy, w, h, rev, t) { if (rev <= 0 || rev >= 1) return; var r = w * .66; if (SANS) { var e = piece(SANS.anneaux, SANS.na++, 'anneau'); e.style.width = r / 50 + 'rem'; e.style.height = r * .22 / 100 + 'rem'; return poser(e, 'translate(' + ((cx - r) / 100).toFixed(3) + 'rem,' + ((cy - h / 2 + h * rev - r * .11) / 100).toFixed(3) + 'rem)', 1); } lumiere(2, cx - r, cy - h / 2 + h * rev - r * .11, r * 2, r * .22, t, 1); }

  /* ---------- Des images aux points ---------- */
  var brouillon = document.createElement('canvas'), bx = brouillon.getContext('2d');
  function lirePixels(dessin, w, h) { brouillon.width = w; brouillon.height = h; bx.clearRect(0, 0, w, h); dessin(bx); return bx.getImageData(0, 0, w, h).data; }
  function depart(n, de) { // d'où partent les points : une liste de places, sinon un anneau au centre
    var k; if (de && de.length) { k = Math.floor(Math.random() * de.length / 2) * 2; return [de[k] + Math.random() * 3, de[k + 1] + Math.random() * 3]; }
    k = Math.random() * 6.283; return [960 + Math.cos(k) * (90 + Math.random() * 40), 560 + Math.sin(k) * (36 + Math.random() * 24)];
  }
  function nuage(o, n, de) {
    if (SANS) return { b: {}, n: 0 };
    var w = o.r > 1.2 ? 200 : 250, h = Math.max(8, Math.round(w * o.r)), d = lirePixels(function (x) { x.drawImage(o.img, 0, 0, w, h); }, w, h), N = w * h, dist = new Float32Array(N), poids = new Float32Array(N), x, y, i, tot = 0, L = new Float32Array(N);
    for (i = 0; i < N; i++) { dist[i] = d[i * 4 + 3] > 130 ? 99 : 0; L[i] = (d[i * 4] * .5 + d[i * 4 + 1] * .35 + d[i * 4 + 2] * .15) / 255; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; if (dist[i]) dist[i] = Math.min(dist[i], (x ? dist[i - 1] : 0) + 1, (y ? dist[i - w] : 0) + 1, (x && y ? dist[i - w - 1] : 0) + 1.4); }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) { i = y * w + x; if (dist[i]) dist[i] = Math.min(dist[i], (x < w - 1 ? dist[i + 1] : 0) + 1, (y < h - 1 ? dist[i + w] : 0) + 1, (x < w - 1 && y < h - 1 ? dist[i + w + 1] : 0) + 1.4); }
    for (i = w; i < N - w; i++) if (dist[i]) { tot += .35 + (Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w])) * 5 + (dist[i] < 2.2 ? 2 : 0); poids[i] = tot; } else poids[i] = tot;
    for (; i < N; i++) poids[i] = tot;
    var l = new Float32Array(n * 9), k, a, b, m, q, z, av, p;
    for (k = 0; k < n; k++) {
      q = Math.random() * tot; a = 0; b = N - 1; while (a < b) { m = (a + b) >> 1; if (poids[m] < q) a = m + 1; else b = m; }
      x = a % w; y = (a / w) | 0; av = Math.random() < .74; z = o.entiere ? .01 : (Math.sqrt(Math.min(dist[a], 27) / 27) * 21 + (L[a] - .43) * 8) / w; p = depart(k, de);
      l[k * 9] = p[0]; l[k * 9 + 1] = p[1]; l[k * 9 + 2] = (x + Math.random() - w / 2) / w; l[k * 9 + 3] = (y + Math.random() - h / 2) / w; l[k * 9 + 4] = av ? z : -z; l[k * 9 + 5] = L[a] * (av ? 1 : .6);
      l[k * 9 + 6] = Math.random() * 6.283; l[k * 9 + 7] = Math.random(); l[k * 9 + 8] = Math.random();
    }
    return { b: tampon(l), n: n };
  }
  // Points d'un texte ou d'un logo, en places d'écran
  function places(dessin, x0, y0, w, h, pas) {
    var d = lirePixels(dessin, w, h), l = [], x, y; for (y = 0; y < h; y += pas) for (x = 0; x < w; x += pas) if (d[(y * w + x) * 4 + 3] > 120) l.push(x0 + x, y0 + y); return l;
  }
  function nuagePlaces(l, de, max) {
    if (SANS) return { b: {}, n: 0 };
    var n = l.length / 2, saut = Math.max(1, n / max), m = Math.floor(n / saut), f = new Float32Array(m * 9), k, j, p;
    for (k = 0; k < m; k++) { j = Math.floor(k * saut) * 2; p = depart(k, de); f[k * 9] = p[0]; f[k * 9 + 1] = p[1]; f[k * 9 + 2] = l[j] / 1000; f[k * 9 + 3] = l[j + 1] / 1000; f[k * 9 + 4] = 0; f[k * 9 + 5] = .6 + Math.random() * .4; f[k * 9 + 6] = Math.random() * 6.283; f[k * 9 + 7] = Math.random(); f[k * 9 + 8] = Math.random(); }
    // ordre mélangé : en réduisant le nombre de points, la forme reste entière
    for (k = m - 1; k > 0; k--) { j = Math.floor(Math.random() * (k + 1)); for (p = 0; p < 9; p++) { var t = f[k * 9 + p]; f[k * 9 + p] = f[j * 9 + p]; f[j * 9 + p] = t; } }
    return { b: tampon(f), n: m };
  }
  function texture(img, max) {
    if (SANS) { // une copie à la taille affichée : dix fois moins de mémoire que la photo d'origine
      var e = el('canvas', 'viande'), q = Math.min(1, max * .85 / Math.max(img.naturalWidth, img.naturalHeight)); e.width = Math.max(1, Math.round(img.naturalWidth * q)); e.height = Math.max(1, Math.round(img.naturalHeight * q));
      var g = e.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, e.width, e.height); SANS.calque.appendChild(e); return e; }
    if (PETIT) max = Math.round(max * .62);
    var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'), t = gl.createTexture();
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  /* ---------- Les scènes ---------- */
  var donnees = null, build = racine.getAttribute('data-build'), liste = [], nScene = -1, tour = 0, S = null, suivant = null, t0 = 0, RANGS = [0, [1], [2], [3], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [3, 3, 3], [3, 4, 3], [4, 3, 4], [4, 4, 4], [4, 5, 4], [5, 4, 5], [5, 5, 5]];
  function unite(u) { return u === 'kg' ? 'le kilo' : u === 'pièce' ? 'la pièce' : u === 'lot' ? 'le lot' : u === 'barquette' ? 'la barquette' : 'les ' + u; }
  function euros(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }
  function adresse(x) { return '/photo/' + x.photo + (x.holo ? '-h' + x.holo + '.webp' : '.jpg'); }
  function chargerImage(url, suite) { // jamais d'attente sans fin : une photo qui ne répond pas est redemandée, puis laissée de côté
    var n = 0; (function va() { var i = new Image(), g = setTimeout(rate, 20000); function rate() { clearTimeout(g); i.onload = i.onerror = null; if (++n < 5) setTimeout(va, 1500 * n); else suite(null); }
      i.onload = function () { clearTimeout(g); i.onload = i.onerror = null; suite(i); }; i.onerror = rate; i.src = url; })(); }
  function pret(o, img) { o.img = img; if (img) o.r = img.naturalHeight / img.naturalWidth; }

  function preparer(s, fini) {
    var o = { s: s, pieces: [], libre: [] }, travail = [], attend = 0, mort = false;
    o.annuler = function () { mort = true; jeter(o); };
    function suite() { if (mort) return; var f = travail.shift(); if (f) { try { f(); } catch (e) {} setTimeout(suite, TEST ? 0 : 30); } else fini(o); }
    function chargee() { if (--attend === 0) suite(); }
    if (s.type === 'film') { travail.push(function () {}); setTimeout(suite, 0); return o; }
    if (s.type === 'accueil') {
      attend = 2; var lo, ha; chargerImage('/logo-grand.png', function (i) { lo = i; chargee(); }); chargerImage('/halal.png', function (i) { ha = i; chargee(); });
      travail.push(function () {
        var l = lo ? places(function (x) { x.drawImage(lo, 0, 0, 1400, 295); }, 260, 210, 1400, 295, 4) : []; if (ha) l = l.concat(places(function (x) { x.drawImage(ha, 0, 0, 467, 220); }, 726, 610, 467, 220, 4));
        o.enseigne = nuagePlaces(l, null, 9000); o.libre.push(o.enseigne.b);
      });
      return o;
    }
    var l = s.produits, n = l.length, rangs = RANGS[n], bas = donnees.message ? 1020 : 1080, H = (bas - 131) / rangs.length, a, b, k = 0, heros = 0, W;
    // La pièce géante : une viande bien isolée, les plus belles à tour de rôle
    var c = []; for (a = 0; a < n; a++) if (l[a].photo) c.push(a);
    c.sort(function (x, y) { return (l[y].ancien ? 1 : 0) - (l[x].ancien ? 1 : 0) || (l[y].holo ? 1 : 0) - (l[x].holo ? 1 : 0) || l[y].prix - l[x].prix; });
    var bons = 0; for (a = 0; a < c.length; a++) if (l[c[a]].holo) bons++;
    if (c.length) heros = c[(s.passage || 0) % Math.max(1, Math.min(4, bons))];
    for (a = 0; a < rangs.length; a++) for (b = 0; b < rangs[a]; b++) {
      W = 1920 / rangs[a]; var x = l[k];
      o.pieces.push({ x: x, bx: b * W + 10, by: 131 + a * H + 9, bw: W - 20, bh: H - 18, cx: b * W + W / 2, sol: 131 + a * H + H * .71, cy: 131 + a * H + H * .365, W: W, H: H, r: 1, entiere: !x.holo }); k++;
    }
    o.heros = heros; o.rangs = rangs; o.H = H; attend = 1;
    for (k = 0; k < n; k++) if (l[k].photo) (function (p) { attend++; chargerImage(adresse(p.x), function (i) { pret(p, i); chargee(); }); })(o.pieces[k]);
    travail.push(function () {
      var t = s.titre, c = Math.min(300, 1700 / (t.length * .52)), f = c + 'px Abril, Georgia, serif';
      o.corpsTitre = c / 100; o.titre = places(function (x) { x.font = f; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(t, 960, 330); }, 0, 210, 1920, 460, 4);
    });
    travail.push(function () {
      var p = o.pieces[heros]; if (!p.img) return; o.gros = nuage(p, 11000, o.titre); o.libre.push(o.gros.b); p.tex = texture(p.img, 1024);
      var L = Math.min(1010, 700 / p.r); o.GW = L;
    });
    travail.push(function () { // le grand prix, dessiné aux mêmes places que le texte
      var x = o.pieces[heros].x, e = String(Math.floor(x.prix / 100)), ce = '€' + ('0' + x.prix % 100).slice(-2), w;
      var pl = places(function (g) { g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.font = '800 300px Hanken, Arial'; w = g.measureText(e).width; g.fillText(e, 0, 255); g.font = '800 140px Hanken, Arial'; g.fillText(ce, w + 14, 131); }, 1235, 540, 680, 300, 5), de = [], q;
      o.wEntier = w; for (k = 0; k < 200; k++) { q = Math.random() * 6.283; de.push(690 + Math.cos(q) * 430, 540 + Math.sin(q) * 240); }
      o.prix = nuagePlaces(pl, de, 3200); o.libre.push(o.prix.b);
    });
    for (k = 0; k < n; k++) (function (p, k) {
      travail.push(function () {
        if (!p.img) return; var h = k === heros;
        p.w = p.entiere ? Math.min(p.W * .8, p.H * .58 / p.r) : Math.min(p.W * .76, p.H * .62 / p.r);
        if (!h) p.tex = texture(p.img, Math.min(720, Math.round(p.w * Math.max(1, p.r) * 1.25)));
        p.pts = nuage(p, Math.max(650, Math.round(11000 / n)), null); o.libre.push(p.pts.b);
      });
    })(o.pieces[k], k);
    chargee();
    return o;
  }
  function jeter(o) { var k; if (!o) return; for (k = 0; k < o.libre.length; k++) gl.deleteBuffer(o.libre[k]); for (k = 0; k < o.pieces.length; k++) { if (o.pieces[k].tex) gl.deleteTexture(o.pieces[k].tex); o.pieces[k].tex = o.pieces[k].img = null; } o.libre = []; }

  // Les moments d'une scène, en secondes
  var T_FORME = 1.35, T_LASER = 3.95, T_PRIX = 4.6, T_VOL = 7.6, T_GRILLE = 7.8;
  function monter(o) { // les textes
    var s = o.s, h = $('heros'), c = $('cases'), k; vider(h); vider(c);
    classe(ecran, 'grille', false); classe(ecran, 'enseigne', s.type === 'accueil');
    classe(ecran, 'cinema', s.type === 'film'); $('mention').style.display = 'none';
    if (s.type === 'film') { o.duree = film ? borne(film.duree, 1, 15) : 0; if (film) try { film.e.currentTime = 0; var pl = film.e.play(); if (pl && pl['catch']) pl['catch'](function () {}); } catch (e) {} return; }
    if (film) try { film.e.pause(); } catch (e) {}
    for (k = 0; k < o.pieces.length; k++) if (o.pieces[k].x.illustration) $('mention').style.display = 'block';
    classe($('grand'), 'vu', false); classe($('ghalal'), 'vu', false);
    if (s.type === 'accueil') { o.duree = 6.4; return; }
    ecrire($('rayon'), s.titre); $('rayon').style.fontSize = s.titre.length > 9 ? '.82rem' : '';
    ecrire($('suite'), s.suite ? 'À suivre : ' + s.suite : '');
    o.eTitre = el('h1', 'fondu or', s.titre); o.eTitre.id = 'titre'; o.eTitre.style.fontSize = o.corpsTitre + 'rem'; o.eTitre.style.top = 5.4 - o.corpsTitre * 0.8835 + 'rem'; h.appendChild(o.eTitre);
    var x = o.pieces[o.heros].x, f = el('div', 'fondu'); f.id = 'fiche';
    if (s.promo || x.ancien) { var ru = el('div', '', 'Promotion'); ru.id = 'ruban'; f.appendChild(ru); }
    f.appendChild(el('h2', 'ombre' + (x.nom.length > 12 ? ' long' : ''), x.nom)); f.appendChild(el('i')); h.appendChild(f); o.eFiche = f;
    var g = el('div', 'gprix fondu'), e = el('div', 'e or', String(Math.floor(x.prix / 100))), ce = el('div', 'c or', '€' + ('0' + x.prix % 100).slice(-2)), u = el('div', 'u', unite(x.unite));
    ce.style.left = o.wEntier / 100 + .14 + 'rem'; u.style.left = o.wEntier / 100 + .2 + 'rem'; g.appendChild(e); g.appendChild(ce); g.appendChild(u); h.appendChild(g); o.ePrix = g;
    var d = el('div', 'fondu'); d.id = 'detail'; if (x.ancien) { d.appendChild(el('span', '', 'au lieu de ')); d.appendChild(el('s', '', euros(x.ancien))); } else if (x.detail) d.appendChild(el('span', '', x.detail)); if (s.fin) d.appendChild(el('div', '', 'Jusqu’au ' + dateFr(s.fin))); h.appendChild(d); o.eDetail = d;
    if (!s.promo) for (k = 0; k < o.pieces.length; k++) {
      var p = o.pieces[k], q = el('div', 'case'), y = p.x, gros = Math.min(p.H / 475 * 1.24, p.W / 640 * 1.4, 1.25), nom = Math.min(gros * .48, (p.bw / 100 - .3) / (y.nom.length * .58)), deux = nom < gros * .34, n2; if (deux) nom = gros * .37;
      q.style.left = p.bx / 100 + 'rem'; q.style.top = p.by / 100 + 'rem'; q.style.width = p.bw / 100 + 'rem'; q.style.height = p.bh / 100 + 'rem';
      q.appendChild(el('b', 'a')); q.appendChild(el('b', 'b')); q.appendChild(el('b', 'd')); q.appendChild(el('b', 'f'));
      n2 = el('h2', 'ombre', y.nom); n2.style.cssText = 'font-size:' + nom + 'rem;line-height:' + nom * 1.1 + 'rem;bottom:' + gros * 1.02 + 'rem;' + (deux ? 'right:.1rem' : 'white-space:nowrap'); q.appendChild(n2);
      var pr = el('div', 'prix'), v = el('span', 'or', String(Math.floor(y.prix / 100))), w = el('span'), z = el('div', 'or', '€' + ('0' + y.prix % 100).slice(-2)), uu = el('div', 'u', unite(y.unite));
      pr.style.bottom = gros * .06 + 'rem'; v.style.cssText = 'font-size:' + gros + 'rem;line-height:' + gros * .95 + 'rem'; w.style.marginLeft = gros * .07 + 'rem'; z.style.cssText = 'font-size:' + gros * .48 + 'rem;line-height:' + gros * .5 + 'rem;margin-top:' + gros * .1 + 'rem'; uu.style.cssText = 'font-size:' + gros * .265 + 'rem;line-height:' + gros * .3 + 'rem';
      w.appendChild(z); w.appendChild(uu); pr.appendChild(v); pr.appendChild(w); q.appendChild(pr);
      if (y.ancien || y.detail) { var de = el('p', 'ombre'); de.style.cssText = 'bottom:' + gros * .16 + 'rem;font-size:' + gros * .27 + 'rem'; if (y.ancien) { de.appendChild(el('span', '', 'au lieu de ')); de.appendChild(el('s', '', euros(y.ancien))); } else de.appendChild(document.createTextNode(y.detail)); q.appendChild(de); }
      c.appendChild(q); p.e = q;
    }
    var n = o.pieces.length; o.pas = Math.min(.17, 1.5 / n); o.tour = T_GRILLE + 3.6 + n * o.pas; o.fois = borne(donnees.duree_page * .24, 1.1, 2.4);
    o.duree = s.promo ? T_VOL + Math.max(0, donnees.duree_promo - 4) : Math.max(o.tour + 7, o.tour + n * o.fois + 1.2);
  }

  var LUM = [1, 1, 1.05, 1.17, 1.3];
  function dessiner(o, t, T) { // t : temps dans la scène, T : temps général
    var s = o.s, k, p, u, lum = LUM[donnees.luminosite || 2], sortie = doux((t - o.duree + .9) / .9), G = s.type === 'rayon' ? doux((t - T_GRILLE + .3) / 1) : 0;
    if (s.type === 'film') return;
    gl.viewport(0, 0, toile.width, toile.height);
    gl.disable(gl.BLEND); if (decor) { gl.useProgram(pFond.p); gl.bindBuffer(gl.ARRAY_BUFFER, CARRE); attributs(pFond, [['aQ', 2, 2, 0]]); gl.bindTexture(gl.TEXTURE_2D, decor); gl.uniform1f(pFond.u.uT, T % 628.3185); gl.uniform1f(pFond.u.uA, mix(.86, .34, G)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } else lumiere(4, 0, 0, 1920, 1080, T, 1); gl.enable(gl.BLEND);
    if (G < 1) sol(760, 320, 1 - G, T);
    if (G > 0) for (k = 0; k < o.rangs.length; k++) sol(131 + o.H * k + o.H * .62, o.H * .38, G, T);
    gl.useProgram(pOr.p); gl.bindBuffer(gl.ARRAY_BUFFER, POUD); attributs(pOr, [['aV', 4, 4, 0]]); gl.uniform1f(pOr.u.uT, T); gl.uniform1f(pOr.u.uS, toile.width / 1920); gl.drawArrays(gl.POINTS, 0, Math.floor(220 * FIN));

    if (s.type === 'accueil') {
      u = (t - .2) / 2.1; socle(960, 960, 620, lent(t / .8) * (1 - sortie), T, 1);
      classe($('grand'), 'vu', t > 2.1 && sortie < .05); classe($('ghalal'), 'vu', t > 2.3 && sortie < .05);
      if (o.enseigne) points(o.enseigne.b, o.enseigne.n, { cx: 0, cy: 0, w: 1000, f: u, t: T, s: 6, al: u < 0 ? 0 : 1 - .75 * doux((t - 2.1) / .8) + sortie * .6, d: sortie * 1.4 });
      onde(960, 960, t - 2.1, T); return;
    }
    // --- la pièce géante
    p = o.pieces[o.heros];
    var titre = t < T_FORME; classe(o.eTitre, 'vu', t > .08 && t < 1.15 && !s.promo);
    if (o.gros) {
      var vol = s.promo ? 0 : doux((t - T_VOL + .25) / 1.15), fl = Math.sin(T * 1.5) * mix(12, p.H * .014, vol), W = mix(o.GW, p.w, vol), cx = mix(690, p.cx, vol), cy = mix(530, p.cy, vol) + fl - Math.sin(vol * 3.14) * 60, by = mix(900, p.sol, vol), r = mix(560, Math.min(p.W * .36, p.H * .5), vol);
      var on = lent((t - T_FORME + .3) / .7) * (1 - sortie), f = (t - T_FORME) / 2, rev = borne((t - T_LASER) / 1, 0, 1), th = p.entiere ? 0 : (1 - lent((t - T_FORME - .25) / 2.7)) * -7.4 + (1 - rev) * Math.sin(T * 2) * .05, foc = vol >= 1 ? foyer(o, o.heros, t) : 0;
      socle(cx, by, r, on, T, mix(1.2, .6, rev) + foc * .5);
      onde(690, 900, t - T_FORME + .1, T); onde(690, 900, t - T_LASER - .9, T);
      if (vol < 1) image(p, cx, cy, W, rev, (1 - vol) * (1 - sortie), lum, null, by + 14);
      if (!SANS) W *= 1 + foc * .13;
      image(p, cx, cy, W, rev, 1 - sortie, lum * (1 + .8 * pic((t - T_LASER - 1) * 5)), vol < .05 ? (t - T_LASER - 1.5) * 1.5 : foc > 0 ? eclat(o, o.heros, t) : null);
      if (rev < 1) points(o.gros.b, o.gros.n, { cx: cx, cy: cy, w: W, th: th, f: Math.max(0, f), rev: rev, r: p.r, by: by, t: T, s: 6.4, al: s.promo && t < .3 ? 0 : t < .5 ? 0 : borne((t - .5) / .6, 0, 1), k: true });
      if (sortie > 0) points(p.pts.b, p.pts.n, { cx: cx, cy: cy, w: W, f: 9, r: p.r, t: T, s: 5, al: Math.sin(sortie * 3.14) * 1.1, d: sortie });
      anneau(cx, cy, W, W * p.r, rev, T);
    }
    // --- son nom et son prix
    var finPrix = s.promo ? o.duree - .9 : T_VOL - .3, pu = (t - T_PRIX) / 1.15;
    classe(o.eFiche, 'vu', t > T_PRIX && t < finPrix); classe(o.ePrix, 'vu', pu > .9 && t < finPrix); classe(o.eDetail, 'vu', pu > 1 && t < finPrix);
    if (o.prix && pu > 0 && pu < 1.5) points(o.prix.b, o.prix.n, { cx: 0, cy: 0, w: 1000, f: pu, t: T, s: 7, al: borne(pu * 5, 0, 1) * (1 - doux((pu - 1) / .45)) });
    if (s.type !== 'rayon') return;
    // --- tout le rayon
    classe(ecran, 'grille', t > T_GRILLE - .2);
    var av = 'scaleX(' + borne((t - T_GRILLE) / (o.duree - T_GRILLE), 0, 1).toFixed(SANS ? 2 : 4) + ')'; if (o.av !== av) { o.av = av; $('avance').style.webkitTransform = $('avance').style.transform = av; }
    if (t < T_GRILLE - .2) return;
    for (k = 0; k < o.pieces.length; k++) {
      p = o.pieces[k]; u = t - T_GRILLE - k * o.pas; var foy = foyer(o, k, t);
      classe(p.e, 'vu', u > (k === o.heros ? .9 : 1.3) && sortie < .1); classe(p.e, 'phare', foy > .3);
      if (k === o.heros && o.gros || u <= 0) continue;
      var R2 = Math.min(p.W * .36, p.H * .5), rv = borne((u - 1.3) / .6, 0, 1), yy = p.cy + Math.sin(T * 1.5 + k * 1.1) * p.H * .014, w2 = (p.w || 1) * (1 + (SANS ? 0 : foy) * .13);
      socle(p.cx, p.sol, R2, lent(u / .5) * (1 - sortie), T + k, mix(1.15, .6, rv) + foy * .5);
      if (!p.tex) continue;
      image(p, p.cx, yy, w2, rv, 1 - sortie, lum * (1 + .7 * pic((u - 1.95) * 6)), foy > 0 ? eclat(o, k, t) : null);
      if (rv < 1) points(p.pts.b, p.pts.n, { cx: p.cx, cy: yy, w: w2, th: p.entiere ? 0 : (1 - lent(u / 1.5)) * -5, f: u / 1.25, rev: rv, r: p.r, by: p.sol, t: T, s: 5, al: borne(u * 5, 0, 1), k: true });
      if (sortie > 0) points(p.pts.b, p.pts.n, { cx: p.cx, cy: yy, w: w2, f: 9, r: p.r, t: T, s: 5, al: Math.sin(sortie * 3.14) * 1.1, d: sortie });
      anneau(p.cx, yy, w2, w2 * p.r, rv, T);
    }
  }
  function onde(x, y, u, T) { u = u / .9; if (u > 0 && u < 1) { var m = 1700 * lent(u); lumiere(3, x - m, y - m * .2, m * 2, m * .4, T, 1 - u); } }
  // La lumière passe d'un morceau à l'autre
  function foyer(o, k, t) {  var u = (t - o.tour) / o.fois - k; return u > 0 && u < 1 ? Math.min(doux(u / .22), doux((1 - u) / .22)) : 0; }
  function eclat(o, k, t) { return ((t - o.tour) / o.fois - k) * 2 - .3; }

  /* ---------- Enchaînement ---------- */
  // La vidéo de la boucherie, si une vidéo a été envoyée ; illisible, elle est sautée
  var film = null;
  function preparerFilm(v) {
    if (film && v && film.id === v.id) return; vider($('film')); film = null; if (!v) return;
    var e = el('video'); e.muted = true; e.defaultMuted = true; e.loop = true; e.preload = 'auto'; e.setAttribute('muted', ''); e.setAttribute('playsinline', '');
    var f = film = { id: v.id, duree: v.duree, e: e }; e.onerror = function () { if (film === f) { f.duree = 0; if (S && S.s.type === 'film') S.duree = 0; } }; e.src = '/video/' + v.id; $('film').appendChild(e);
  }
  function construire(d) {
    var r = d.rayons, i, j, k = 0; donnees = d; liste = []; preparerFilm(d.video);
    if (r.length && d.video) liste.push({ type: 'film', cle: 'film' });
    if (r.length) liste.push({ type: 'accueil', cle: 'accueil' });
    for (i = 0; i < r.length; i++) {
      var l = r[i].produits, nb = Math.ceil(l.length / 15), q = Math.ceil(l.length / nb);
      for (j = 0; j < nb; j++) liste.push({ type: 'rayon', cle: r[i].nom + j, titre: r[i].nom, produits: l.slice(j * q, j * q + q), suite: r.length > 1 ? r[(i + 1) % r.length].nom : '' });
      if (d.promos.length) ajouterPromo(d.promos[k++ % d.promos.length]);
    }
    while (k < d.promos.length) ajouterPromo(d.promos[k++]);
    ecrire($('message'), d.message); $('message').style.display = d.message ? 'block' : 'none';
    ecrire($('attente'), liste.length ? '' : 'Ouverture dans un instant');
    if (suivant) { suivant.annuler(); suivant = null; }
    if (!S) lancer(TEST ? +(/[?&]scene=(\d+)/.exec(location.search) || [0, 0])[1] : 0); else {
      // On reprend là où on en est ; si un prix du rayon affiché a changé, il est rejoué tout de suite
      var ici = S.s, n = -1; for (i = 0; i < liste.length; i++) if (liste[i].cle === ici.cle) { n = i; break; }
      if (n >= 0 && ici.type === 'rayon' && JSON.stringify(liste[n].produits) !== JSON.stringify(ici.produits)) { S.presse = true; lancer(n); }
      else { nScene = n >= 0 ? n : -1; prevoir(); }
    }
  }
  function ajouterPromo(o) { liste.push({ type: 'promo', promo: true, cle: 'promo', titre: 'Promotion', fin: o.fin, produits: [{ nom: o.titre, detail: o.detail, prix: o.prix, ancien: o.ancien, unite: o.unite, photo: o.photo, holo: o.holo }] }); }
  function lancer(n) { if (!liste.length) return; nScene = n % liste.length; liste[nScene].passage = tour; suivant = preparer(liste[nScene], function (o) { suivant = o; o.ok = true; }); }
  function prevoir() { if (!liste.length || suivant) return; var n = (nScene + 1) % liste.length; if (n === 0) tour++; lancer(n); }
  function changer() { var v = S; S = suivant; suivant = null; monter(S); t0 = maintenant(); if (v) jeter(v); prevoir(); }
  function maintenant() { return (window.performance && performance.now ? performance.now() : new Date().getTime()) / 1000; }
  function temps(T) { return S ? T - t0 : 0; }
  var avant = 0, images = 0, debut = 0, ips = 0, lents = 0;
  function peindre(o, t, T) {
    if (!SANS) return dessiner(o, t, T); var k; SANS.ns = SANS.na = 0; dessiner(o, t, 0);
    var a = (o.s.type === 'film' ? 0 : mix(.86, .30, o.s.type === 'rayon' ? doux((t - T_GRILLE + .3) / 1) : 0)).toFixed(3); if (SANS.fond.sA !== a) { SANS.fond.sA = a; SANS.fond.style.opacity = a; }
    for (k = SANS.ns; k < SANS.socles.length; k++) poser(SANS.socles[k], SANS.socles[k].sT || '', 0); for (k = SANS.na; k < SANS.anneaux.length; k++) poser(SANS.anneaux[k], SANS.anneaux[k].sT || '', 0);
  }
  var peint = 0, ne = maintenant(), vivant = ne, relance = false;
  function relancer() { if (relance || TEST) return; relance = true; location.reload(); }
  // Gardien : plus d'image depuis 25 s, ou une scène qui dure 45 s de trop : la page se relance d'elle-même
  setInterval(function () { if (document.hidden) { vivant = maintenant(); return; } var T = maintenant(); if (T - vivant > 25 || (S && S.duree && T - t0 > S.duree + 45)) { if (T - ne > 90) relancer(); } }, 5000);
  function boucle() {
    requestAnimationFrame(boucle);
    var T = maintenant(), t = temps(T); vivant = T; if (relance) return;
    if (S && S.presse && suivant && suivant.ok) { S.presse = false; S.duree = Math.min(S.duree, t + .9); }
    if ((!S || t > S.duree) && suivant && suivant.ok) { if (SANS && T - ne > 2700 && suivant.s.type === 'accueil' && !plein()) return relancer(); // mémoire remise à neuf toutes les 45 minutes, entre deux tours
      changer(); t = 0; }
    if (!S || !donnees) return;
    if (SANS) { if (T - peint < .045) return; peint = T; }
    peindre(S, t, T % 3600);
    // Mesure : si la télé peine, moins de définition, puis moins de points
    images++; if (T - debut >= 3) {
      if (debut && T - debut < 6) { ips = Math.round(images / (T - debut)); if (ips < 26 && !SANS) lents++; else lents = 0; if (lents >= 2) { lents = 0; if (ECH > .55) ECH -= .22; else if (FIN > .4) FIN -= .3; taille(); try { localStorage.setItem('leger', JSON.stringify({ e: ECH, f: FIN, t: new Date().getTime() })); } catch (e) {} } if (MESURE) ecrire($('mesure'), ips + ' images/s · ' + toile.width + ' × ' + toile.height + (FIN < 1 ? ' · points ' + Math.round(FIN * 100) + ' %' : '')); }
      debut = T; images = 0;
    }
  }
  function taille() {
    var w = window.innerWidth || racine.clientWidth, h = window.innerHeight || racine.clientHeight, rem = Math.min(w / 19.2, h / 10.8); racine.style.fontSize = rem + 'px';
    var l = Math.round(Math.min(1920, rem * 19.2 * (window.devicePixelRatio || 1)) * ECH); if (toile.width !== l) { toile.width = l; toile.height = Math.round(l * 9 / 16); }
  }

  /* ---------- Heure, prix à jour, plein écran ---------- */
  var decalage = null, affichee = '';
  function dateFr(s) { var m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], a = s.split('-'); return (+a[2] === 1 ? '1er' : +a[2]) + ' ' + m[a[1] - 1]; }
  function horloge() {
    var n = new Date(), d = decalage === null ? new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())) : new Date(n.getTime() + decalage), t = ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
    var j = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()] + ' ' + dateFr(d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate());
    if (t + j !== affichee) { affichee = t + j; ecrire($('horloge').getElementsByTagName('b')[0], t); ecrire($('horloge').getElementsByTagName('span')[0], j); }
  }
  function plein() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  // La page connaît sa propre version : si le site en a une autre, on remplace la copie gardée et on recharge (pas plus d'une fois toutes les 3 minutes pour une même version)
  function rafraichir(v) {
    var n = new Date().getTime(), k = null; try { k = JSON.parse(localStorage.getItem('maj')); } catch (e) {} if (k && k.v === v && n - k.t < 180000) return;
    try { localStorage.setItem('maj', JSON.stringify({ v: v, t: n })); } catch (e) {}
    // on va d'abord chercher la page neuve (elle remplace la copie gardée), puis on recharge : jamais d'écran vide si le réseau coupe
    var x = new XMLHttpRequest(); x.onload = function () { if (x.status === 200 && x.responseText.indexOf(v) > 0) location.reload(); }; x.open('GET', location.pathname, true); x.send();
  }
  var echecs = 0;
  function verifier() {
    var x = new XMLHttpRequest(), fait = false; function fin(ok) { if (fait) return; fait = true; clearTimeout(g); echecs = ok ? 0 : echecs + 1; $('coupure').style.display = echecs >= 5 ? 'block' : 'none'; setTimeout(verifier, ok ? 5000 : 10000); } var g = setTimeout(function () { fin(false); try { x.abort(); } catch (e) {} }, 20000);
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || fait) return; var d = null; if (x.status === 200) try { d = JSON.parse(x.responseText); } catch (e) {}
      if (!d || !d.v) return fin(false);
      if (d.heure) { decalage = d.heure - new Date().getTime(); horloge(); }
      if (d.rayons) { try { localStorage.setItem('futur', x.responseText); } catch (e) {} if (!donnees || d.v !== donnees.v) construire(d); }
      if (build && d.build && build !== d.build && (!plein() || new Date().getHours() < 6)) rafraichir(d.build); fin(true);
    };
    x.open('GET', '/api/futur?v=' + (donnees ? donnees.v : '') + (VUE || !ips ? '' : '&ips=' + encodeURIComponent(ips + ' ' + toile.width + ' ' + FIN)) + (APERCU ? '&apercu=1' : '') + (SANS ? '&gl=0' : '') + '&plein=' + (plein() ? 1 : 0) + '&n=' + new Date().getTime(), true); x.send();
  }
  function demanderPlein() { var f = racine.requestFullscreen || racine.webkitRequestFullscreen || racine.webkitRequestFullScreen; $('aide').style.display = 'none'; if (f && !plein()) try { var p = f.call(racine); if (p && p['catch']) p['catch'](function () {}); } catch (e) {} }
  document.addEventListener('click', demanderPlein); document.addEventListener('keydown', function (e) { if (e.keyCode === 13 || e.keyCode === 32) demanderPlein(); });
  taille(); window.addEventListener('resize', taille); horloge(); setInterval(horloge, 1000);
  function demarrer() {
    if (!SANS) chargerImage('/coucher-1.jpg', function (i) { if (i) decor = texture(i, 1920); });
    if (TEST) { window.futurTest = function (t) { if (!S && suivant && suivant.ok) changer(); if (S) peindre(S, t, t + 3); return !!S; }; verifier(); return; }
    if (!APERCU && 'serviceWorker' in navigator) try { navigator.serviceWorker.register('/tv-sw.js', { scope: '/tv' }).then(null, function () {}); } catch (e) {}
    if (!APERCU) $('aide').style.display = 'block'; setTimeout(function () { $('aide').style.display = 'none'; }, 12000);
    try { var v = JSON.parse(localStorage.getItem('futur')); if (v && v.rayons) construire(v); } catch (e) {}
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(null, function () {}); } catch (e) {}
    verifier(); boucle();
  }
  // Les lettres servent à placer les points : on attend les polices, au plus 3 secondes
  var parti = false; function va() { if (!parti) { parti = true; demarrer(); } }
  setTimeout(va, 3000); if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('40px Abril'), document.fonts.load('800 40px Hanken')]).then(va, va);
})();
