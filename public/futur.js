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
  try { gl = toile.getContext('webgl', opt) || toile.getContext('experimental-webgl', opt); } catch (e) {}
  if (!gl) { racine.style.fontSize = (window.innerWidth || 1920) / 19.2 + 'px'; ecrire($('attente'), 'Cet écran ne peut pas afficher la version du futur. Retour à l’écran habituel…'); setTimeout(function () { location.replace('/tv-ancien' + location.search); }, APERCU ? 0 : 5000); return; }
  toile.addEventListener('webglcontextlost', function (e) { e.preventDefault(); // la puce n'a pas suivi : la prochaine fois, image plus légère
    try { localStorage.setItem('leger', JSON.stringify({ e: Math.max(.34, ECH - .22), f: FIN, p: 1, t: new Date().getTime() })); } catch (x) {} setTimeout(function () { location.reload(); }, 2000); });
  var ECH = 1, FIN = 1; // définition de l'image et part des points affichés : baissées si la télé est trop lente
  // Écrans Android professionnels (iiyama) : petite puce graphique, on démarre léger, avec des images moins lourdes en mémoire
  var PETIT = /Android/.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent); if (PETIT) { ECH = .67; FIN = .7; }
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
    'varying vec2 vU;uniform sampler2D uX;uniform float uRev,uAl,uLu,uGl,uCa,uRf;uniform vec2 uPx;uniform vec3 uTo;' +
    'void main(){if(vU.y>uRev)discard;vec2 u=vU;if(uRf>.5)u.y=1.-u.y;vec4 c=texture2D(uX,u);if(uCa>.5){vec2 b=min(vU,1.-vU)/uPx;float m=min(b.x,b.y);c=m<4.?vec4(1.,.8,.42,1.)*(m<2.8?1.:.25):c;c.a=1.;}' +
    'vec2 q=(vU-uTo.xy)*vec2(1.,uPx.x/uPx.y);vec3 r=c.rgb*uLu;float z=uTo.z*exp(-dot(q,q)*1.1);r*=1.+z*(1.-smoothstep(.25,.95,max(c.r,max(c.g,c.b))));float g=vU.x+vU.y*.25-uGl;r+=c.a*vec3(1.,.95,.84)*.26*smoothstep(.10,0.,abs(g));if(uRev<1.)r+=c.a*vec3(1.,.75,.4)*smoothstep(.09,0.,uRev-vU.y)*.8;float a=uAl;if(uRf>.5)a*=.2*(1.-vU.y);gl_FragColor=vec4(r*a,c.a*a);}');
  // Lumière : socle, cône, anneau, onde, fond, selon uM
  var pLum = programme(TETE + 'attribute vec2 aQ;uniform vec4 uB;varying vec2 vU;void main(){vU=aQ;gl_Position=P(uB.xy+aQ*uB.zw);}',
    'varying vec2 vU;uniform float uM,uT,uA,uE,uK;' +
    'float gr(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float bru(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gr(i),gr(i+vec2(1.,0.)),f.x),mix(gr(i+vec2(0.,1.)),gr(i+vec2(1.,1.)),f.x),f.y);}' +
    // une langue de feu : large à la base, pointue en haut, qui ondule et change de taille
    'float langue(float x,float h,float t,float N,float s){float X=x*N+s*5.3,id=floor(X),r=gr(vec2(id,s)),u=fract(X)-.5,b=smoothstep(.5,.36,abs(u)),H=(.42+.58*r)*(.62+.55*bru(vec2(t*2.1+id*5.7,s)))*(1.-.62*x*x),y=h/H;if(y>1.||y<-.2)return 0.;float z=max(y,0.);u+=(bru(vec2(id*3.1+u*.6,z*2.3-t*2.4))-.5)*1.05*z+sin(z*4.2-t*5.+id*2.)*.13*z+(r-.5)*.10;float w=.46*(1.-z)*(1.+.9*z*(1.-z));return b*smoothstep(0.,.34,w-abs(u))*(1.-.62*y);}' +
    'float arc(float r,float R,float w){return smoothstep(w,w*.45,abs(r-R));}float tr(float a,float n,float p){return smoothstep(.0,.03,fract(a*n)-p);}' +
    'void main(){vec2 p=vU*2.-1.;vec3 c=vec3(0.);float al=0.;' +
    'if(uM<.5){float r=length(p)*1.18,a=atan(p.y,p.x)/6.28318+.5;vec3 o=vec3(1.,.8,.42),b=vec3(1.,.24,.3);' +
    'c+=o*arc(r,1.,.018)*tr(a+uT*.1,8.,.2)+b*arc(r,.86,.045)*tr(a-uT*.15,4.,.4)+o*.9*arc(r,.72,.014)*tr(a+uT*.07,60.,.45)+o*arc(r,.62,.018)*tr(a+uT*.2,4.,.16)+o*.6*arc(r,1.12,.009)*tr(a-uT*.05,70.,.6);c+=vec3(1.,.72,.36)*uE*.75*smoothstep(.62,0.,r);c*=uA;}' +
    'else if(uM<1.5){float w=mix(.98,.58,vU.y),e=smoothstep(w,w-.03,abs(p.x));c=vec3(1.,.55,.24)*e*pow(vU.y,2.2)*smoothstep(1.,.9,vU.y+.06*p.x*p.x)*uA*uE*.55;}' +
    'else if(uM<2.5){float r=length(p);c=(vec3(1.,.95,.8)*arc(r,.9,.02)+vec3(1.,.42,.2)*arc(r,.9,.1)*.5+vec3(1.,.6,.3)*.12*step(r,.9))*uA;}' +
    'else if(uM<3.5){float r=length(p);c=vec3(1.,.8,.48)*arc(r,.94,.05*uA+.004)*uA;}' +
    'else if(uM>8.5){float h=1.-vU.y,x=p.x*uK;vec2 q=vec2(x*1.5+uE*4.,h*1.9-uT*.34);q+=vec2(bru(vec2(x*1.2+uE,h*1.6-uT*.25)),bru(vec2(x*1.3-uT*.12,h*2.+uE)))*1.15;float f=bru(q)*.52+bru(q*2.1+vec2(1.7,-uT*.22))*.30+bru(q*4.3-vec2(0.,uT*.4))*.18;' +
    'f=smoothstep(.40,.80,f)*smoothstep(1.,.25,abs(p.x)*(1.25-.35*h))*smoothstep(0.,.28,h)*smoothstep(1.,.38,h)*uA;c=vec3(1.,.93,.86)*f;al=f*.55;}' +
    'else if(uM>7.5){float h=1.-vU.y-.10*p.x*p.x,v=max(max(langue(p.x,h,uT,uK,uE),langue(p.x,h*1.25,uT*1.13+9.,uK*1.45,uE+3.7)*.95),langue(p.x,h*1.7,uT*1.31+4.,uK*2.1,uE+8.3)*.9);' +
    'c=mix(vec3(.95,.13,.0),vec3(1.,.47,.02),smoothstep(.05,.42,v));c=mix(c,vec3(1.,.86,.34),smoothstep(.42,.92,v));al=smoothstep(.0,.30,v)*smoothstep(-.02,.24,h)*smoothstep(1.,.74,abs(p.x))*uA;c*=al;c+=vec3(1.,.42,.08)*.22*exp(-h*3.)*(1.-p.x*p.x)*uA;}' +
    'else if(uM>6.5){float v=vU.y,x=p.x-uE*v,w=uK*mix(.10,1.,v),e=smoothstep(w,w*.25,abs(x)),co=smoothstep(w*.55,0.,abs(x));float po=.72+.5*bru(vec2(p.x*9.+uT*.25,v*7.-uT*.5));c=vec3(1.,.90,.68)*(e*.55+co*.35)*mix(1.,.38,v)*smoothstep(1.,.82,v)*po*uA;vec2 s=vec2(p.x/uK*5.,v*13.);c+=vec3(1.,.96,.84)*exp(-dot(s,s))*1.6*uA;}' +
    'else if(uM>5.5){vec2 q=vec2(vU.x*7.,vU.y*2.2);float f=bru(q+vec2(uT*.16,uT*.05))*.55+bru(q*2.1-vec2(uT*.22,-uT*.09))*.3+bru(q*4.3+vec2(uT*.3,0.))*.15;f=smoothstep(.36,.82,f);c=vec3(1.,.42,.26)*f*uA*smoothstep(0.,.45,vU.y)*smoothstep(1.,.6,vU.y)*(.35+.65*smoothstep(.55,.0,abs(vU.x-uE)));}' +
    'else if(uM>4.5){float r=length(p);c=vec3(1.,.82,.5)*uA*exp(-r*r*4.);}' +
    'else{float r=length((vU-vec2(.5,.44))*vec2(1.6,1.));c=mix(vec3(.95,.12,.17),vec3(.68,.065,.115),smoothstep(0.,.50,r));c=mix(c,vec3(.30,.025,.055),smoothstep(.36,1.15,r));c+=vec3(1.,.50,.24)*.20*exp(-vU.y*3.2)*(.55+.45*exp(-pow((vU.x-.5)*2.2,2.)));c*=mix(.58,1.,uA);vec2 q=(vU-vec2(.5,-.32))*vec2(1.78,1.);float an=atan(q.x,q.y),ra=pow(.5+.5*sin(an*15.+uT*.42),4.)+.8*pow(.5+.5*sin(an*22.-uT*.31+1.),5.);c+=vec3(.70,.16,.10)*ra*exp(-length(q)*1.2)*.85*uA;c+=vec3(.75,.42,.14)*pow(.5+.5*sin(an*11.-uT*.23+2.),9.)*exp(-length(q)*1.1)*.95*uA;c+=(gr(vU*917.)-.5)*.012;al=1.;}' +
    'gl_FragColor=vec4(c,al);}');
  // Autour de la viande, toujours derrière elle : comètes d'or en orbite et étincelles qui montent
  var pOrb = programme(TETE + 'attribute vec4 aV;uniform vec4 uB;uniform float uT,uS,uA;varying float vA;void main(){vec2 p;float k=aV.w;if(k<4.5){float d=k<.5?1.:k<1.5?-1.:k<2.5?1.:-1.,v=.16+k*.035,g=fract(aV.x-d*uT*v),a=(aV.x)*6.28318;float q=d>0.?g:1.-g;vA=pow(1.-q,7.)*1.5+.07+.16*step(.965,aV.y);float R=uB.z*(1.+k*.10)+(aV.z-.5)*(6.+34.*pow(q,.6)),ti=-.42+k*.27;vec2 e=vec2(cos(a)*R,sin(a)*R*.40);p=uB.xy+vec2(e.x*cos(ti)-e.y*sin(ti),e.x*sin(ti)+e.y*cos(ti));gl_PointSize=uS*(2.2+4.2*(1.-q)+aV.y*2.);}' +
    'else{float u=fract(aV.y+uT*(.10+aV.z*.16)),a=aV.x*6.28318+u*2.2;float R=uB.z*(.55+aV.z*.75);p=vec2(uB.x+cos(a)*R,uB.w+sin(a)*R*.16-u*(520.+300.*aV.z));vA=sin(u*3.1416)*(.5+.5*sin(uT*7.+aV.x*90.))*1.1;gl_PointSize=uS*(2.5+aV.z*5.);}vA*=uA;gl_Position=P(p);}',
    'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.70,.32)*vA*(smoothstep(1.,.0,d)*.6+smoothstep(.45,.1,d)),0.);}');
  // Vitesse lumière, à l'entrée de chaque rayon
  var pVit = programme(TETE + 'attribute vec4 aV;uniform float uT,uA;varying float vA;void main(){float u=fract(aV.y+uT*(.55+aV.z*.5)),r=60.+1500.*u*u,l=(20.+520.*u*u)*aV.w;vA=uA*u*(1.-aV.w*.9)*(.35+.65*aV.z);float a=aV.x*6.28318;gl_Position=P(vec2(960.,500.)+vec2(cos(a),sin(a)*.8)*(r-l+520.*u*u));}', 'varying float vA;void main(){gl_FragColor=vec4(vec3(1.,.66,.36)*vA,0.);}');
  // Lignes du sol et poussière d'or
  var pSol = programme(TETE + 'attribute vec2 aV;uniform vec3 uZ;uniform float uT;varying float vI;varying vec2 vQ;void main(){vec2 p;vQ=vec2(aV.y,aV.x>=2.?-9.:aV.x);if(aV.x>=2.){float u=fract((aV.x-2.+uT*.5)/12.);vI=.06+.5*u;p=vec2(aV.y*1920.,uZ.x+uZ.y*u*u);}else{vI=.2;p=vec2(960.+aV.x*(aV.y>0.?6500.:1612.),uZ.x+uZ.y*aV.y);}vI*=uZ.z;gl_Position=P(p);}',
    'varying float vI;varying vec2 vQ;uniform float uT;void main(){float q=vQ.y<-5.?0.:pow(fract(sqrt(max(vQ.x,0.))*-1.+uT*.32+fract(sin(floor(vQ.y*26.+.5)*78.2)*437.5)),14.);gl_FragColor=vec4(vec3(1.,.36,.3)*vI+vec3(1.,.62,.3)*q*(vI*2.6+.02),0.);}');
  var pOr = programme(TETE + 'attribute vec4 aV;uniform float uT,uS;varying float vA;void main(){float y=mod(aV.y-uT*(24.+aV.z*95.),1080.);vA=(.30+.80*abs(sin(uT*2.6+aV.w*20.)))*smoothstep(0.,260.,y);gl_Position=P(vec2(aV.x+sin(uT*.9+aV.w*9.)*34.+sin(uT*2.3+aV.w*31.)*9.,y));gl_PointSize=uS*(2.6+aV.z*aV.z*8.);}',
    'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.70,.26)*vA*(smoothstep(1.,.0,d)*.7+smoothstep(.5,.1,d)*.8),0.);}');

  // --- Les bêtes d'or : une vraie caméra 3D. gl_Position garde la profondeur, la puce coupe ce qui passe derrière nous.
  var CAM = 'precision highp float;uniform vec3 uE,uRi,uUp,uFo;\nvec4 V(vec3 p){vec3 d=p-uE;float z=dot(d,uFo);return vec4(dot(d,uRi)*1.22,dot(d,uUp)*2.169,z-.2,z);}\nfloat ss(float u){u=clamp(u,0.,1.);return u*u*(3.-2.*u);}\n';
  var pBete = programme(CAM +
    'attribute vec3 aP,aQ,aN;attribute float aL;attribute vec2 aB;attribute vec3 aR;uniform float uMi,uS,uAl,uX,uMir,uT;uniform vec4 uO;varying float vA,vL,vC;' +
    'vec2 px(vec2 p){return vec2(p.x/960.-1.,1.-p.y/540.);}' +
    'void main(){vec3 p=mix(aP,aQ,uMi)*4.;p.y*=uMir;float c=cos(uO.w),s=sin(uO.w);p=vec3(p.x*c+p.z*s,p.y+uO.y*uMir,-p.x*s+p.z*c)+vec3(uO.x,0.,uO.z);vec3 n=normalize(aN);n.y*=uMir;n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);' +
    'vec3 w=normalize(uE-p);float f=dot(n,w),v=smoothstep(-.08,.3,f),r=pow(1.-clamp(f,0.,1.),2.6),li=.35+.65*clamp(dot(n,normalize(vec3(.5,.8,.45))),0.,1.);' +
    'vec4 q=V(p);vA=uAl*max(v*(.36+1.05*aL)*li+r*v*1.05,uX>0.?.55*ss(uX*4.):0.);vL=.12+aL*.75*li+r*.55;vC=r;float z=max(q.w,.3);gl_PointSize=uS*clamp(27./z,2.2,10.)*(.7+aR.z*.6);' +
    'if(uX>0.){if(q.w<.12){gl_Position=vec4(2.,2.,0.,1.);return;}float m=ss(uX*1.55-aR.y*.55);vec2 a=q.xy/q.w;vec2 e=vec2(cos(aR.x),sin(aR.x)*1.6)*(.25+aR.z*1.1)*ss(uX*2.6);a+=normalize(a+vec2(.001))*.35*ss(uX*2.6)*aR.y+e*.75;' +
    'float t=6.2831*(1.-m)*.35;a=mat2(cos(t),sin(t),-sin(t),cos(t))*mix(a,px(aB),m);if(m>.999)a=px(aB);gl_Position=vec4(a,0.,1.);gl_PointSize=uS*mix(gl_PointSize/uS,3.6,m);vC*=1.-m;vL=mix(vL,.75,m);}else gl_Position=q;}',
    'varying float vA,vL,vC;void main(){float d=length(gl_PointCoord-.5)*2.;float k=clamp(1.-d,0.,1.);k=k*k*.5+smoothstep(.6,.35,d);gl_FragColor=vec4(mix(vec3(1.,.42+vL*.5,.1+vL*.5),vec3(1.,.5,.3),vC*.5)*vA*k,0.);}');
  var pGr = programme(CAM + 'attribute vec2 aV;uniform float uAl;varying float vD;void main(){vec4 q=V(vec3(aV.x,0.,aV.y));vD=uAl*clamp(1.-length(vec2(aV.x,aV.y)-uE.xz)/30.,0.,1.);gl_Position=q;}', 'varying float vD;void main(){gl_FragColor=vec4(vec3(1.,.34,.28)*vD*vD*.6,0.);}');
  var pEcl = programme(CAM + 'attribute vec4 aP;attribute vec3 aW;uniform float uT,uS;varying float vA;void main(){float a=(uT-aP.w)/.95;vec3 p=aP.xyz+aW*a*.95;p.y=max(.01,p.y-2.2*a*a);vA=a<0.||a>1.?0.:(1.-a)*1.7;vec4 q=V(p);gl_Position=vA<=0.?vec4(2.,2.,0.,1.):q;gl_PointSize=uS*clamp(26./max(q.w,.3),2.,12.);}', 'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.62,.24)*vA*smoothstep(1.,.15,d),0.);}');

  function tampon(l) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.STATIC_DRAW); return b; }
  var CARRE = tampon([0, 0, 1, 0, 0, 1, 1, 1]), SOL, nSol, POUD, i, l = [];
  for (i = 0; i < 12; i++) l.push(2 + i, 0, 2 + i, 1);
  for (i = -26; i <= 26; i++) l.push(i / 26, 0, i / 26, 1);
  SOL = tampon(l); nSol = l.length / 2; l = [];
  for (i = 0; i < 380; i++) l.push(Math.random() * 1920, Math.random() * 1080, Math.random(), Math.random());
  POUD = tampon(l); var ORB, nOrb, VIT, nVit = 520; l = [];
  for (i = 0; i < 3400; i++) l.push(i / 3400 * 4 % 1, Math.random(), Math.random(), i % 3);
  for (i = 0; i < 300; i++) l.push(Math.random(), Math.random(), Math.random(), 5);
  ORB = tampon(l); nOrb = l.length / 4; l = [];
  for (i = 0; i < nVit; i++) { var h1 = Math.random(), h2 = Math.random(), h3 = Math.random(); l.push(h1, h2, h3, 0, h1, h2, h3, 1); }
  VIT = tampon(l);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // couleur sans transparence = lumière qui s'ajoute
  var GRILLE, nGrille; l = [];
  for (i = -40; i <= 40; i++) for (var j0 = -48; j0 < 24; j0 += 6) l.push(i, j0, i, j0 + 6);
  for (i = -48; i <= 24; i++) for (j0 = -40; j0 < 40; j0 += 8) l.push(j0, i, j0 + 8, i);
  GRILLE = tampon(l); nGrille = l.length / 2;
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
  function image(o, cx, cy, w, rev, al, lu, gli, reflet, to) {
    if (!o.tex || rev <= 0 || al <= 0.004) return;
    var h = w * o.r; gl.useProgram(pImg.p); gl.bindBuffer(gl.ARRAY_BUFFER, CARRE); attributs(pImg, [['aQ', 2, 2, 0]]);
    gl.bindTexture(gl.TEXTURE_2D, o.tex);
    if (reflet) gl.uniform4f(pImg.u.uB, cx - w / 2, reflet, w, h * .45); else gl.uniform4f(pImg.u.uB, cx - w / 2, cy - h / 2, w, h);
    gl.uniform1f(pImg.u.uRev, rev); gl.uniform3f(pImg.u.uTo, to ? to[0] : .5, to ? to[1] : .5, to ? to[2] : 0); gl.uniform1f(pImg.u.uAl, al); gl.uniform1f(pImg.u.uLu, lu); gl.uniform1f(pImg.u.uGl, gli == null ? -9 : gli);
    gl.uniform1f(pImg.u.uCa, o.entiere ? 1 : 0); gl.uniform1f(pImg.u.uRf, reflet ? 1 : 0); gl.uniform2f(pImg.u.uPx, 1 / w, 1 / h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function orbites(cx, cy, r, by, al, t) { if (al <= .01 || FIN < 1) return; gl.useProgram(pOrb.p); gl.bindBuffer(gl.ARRAY_BUFFER, ORB); attributs(pOrb, [['aV', 4, 4, 0]]); var u = pOrb.u; gl.uniform4f(u.uB, cx, cy, r, by); gl.uniform1f(u.uT, t); gl.uniform1f(u.uS, toile.width / 1920); gl.uniform1f(u.uA, al); gl.drawArrays(gl.POINTS, 0, nOrb); }
  function vitesse(al, t) { if (al <= .01) return; gl.useProgram(pVit.p); gl.bindBuffer(gl.ARRAY_BUFFER, VIT); attributs(pVit, [['aV', 4, 4, 0]]); gl.uniform1f(pVit.u.uT, t); gl.uniform1f(pVit.u.uA, al); gl.drawArrays(gl.LINES, 0, nVit * 2); }
  function points(b, n, o) {
    if (!b || o.al <= 0.004) return;
    gl.useProgram(pPts.p); gl.bindBuffer(gl.ARRAY_BUFFER, b); attributs(pPts, [['aDe', 2, 9, 0], ['aA', 4, 9, 2], ['aR', 3, 9, 6]]);
    var u = pPts.u; gl.uniform2f(u.uC, o.cx, o.cy); gl.uniform1f(u.uW, o.w); gl.uniform1f(u.uTh, o.th || 0); gl.uniform1f(u.uF, o.f); gl.uniform1f(u.uRev, o.rev || 0); gl.uniform1f(u.uH, o.r || 0); gl.uniform1f(u.uBy, o.by || 0);
    gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uS, o.s * toile.width / 1920); gl.uniform1f(u.uAl, o.al); gl.uniform1f(u.uK, o.k ? 1 : 0); gl.uniform1f(u.uD, o.d || 0); gl.drawArrays(gl.POINTS, 0, Math.floor(n * FIN));
  }
  function socle(cx, by, r, on, t, force) { lumiere(1, cx - r * 1.12, by - r * 1.72, r * 2.24, r * 1.72, t, on, force); lumiere(0, cx - r * 1.18, by - r * .236, r * 2.36, r * .472, t, on, force); }
  // Une lampe torche au-dessus d'un produit : elle s'allume en clignotant, puis reste sur lui
  function allumage(u) { return u <= 0 ? 0 : u < .07 ? 1 : u < .15 ? .12 : u < .22 ? .85 : u < .3 ? .25 : .25 + .75 * doux((u - .3) / .25); }
  // La torche vise le produit lui-même : (cx, cy) son centre, l et h sa taille à l'écran. Le faisceau s'arrête sur lui.
  function torche(sx, haut, cx, cy, l, h, a, T) {
    if (a <= .01) return; var larg = l * .55, bas = cy + h * .42, k = (cy - haut) / (bas - haut), e = (cx - sx) / k, w = Math.abs(e) + larg * 1.05; gl.useProgram(pLum.p); gl.uniform1f(pLum.u.uK, larg / w);
    lumiere(5, cx - l * .92, cy - h * 1.02, l * 1.84, h * 2.04, T, a * .85); // halo juste autour de lui
    lumiere(7, sx - w, haut, w * 2, bas - haut, T, a * 1.75, e / w);
  }
  // De petites flammes au pied du produit : derrière lui, et une toute petite rangée devant son bord bas
  function feu(cx, cy, l, h, a, T, k, devant) {
    if (a <= .01) return; var bas = cy + h * .5 + (devant ? h * .06 : h * .02), H = Math.min(h * (devant ? .30 : .95), l * (devant ? .19 : .64)), w = l * (devant ? .46 : .66);
    gl.useProgram(pLum.p); gl.uniform1f(pLum.u.uK, w / H * (devant ? 1.15 : 1.9)); lumiere(8, cx - w, bas - H, w * 2, H, T + k * 3.7, a, k % 7 + .3);
  }
  // La fumée qui monte de la viande chaude
  function fumee(cx, cy, l, h, haut, a, T, k) { if (a <= .01 || FIN < 1) return; var bas = cy + h * .10, w = l * .62; gl.useProgram(pLum.p); gl.uniform1f(pLum.u.uK, w / (bas - haut) * 1.6); lumiere(9, cx - w, haut, w * 2, bas - haut, T + k * 5.1, a, k % 5 + .4); }
  function lampe(p, cy, l, a, T) { torche(p.bx + p.bw - p.H * .13, p.by + 2, p.cx, cy, l, l * p.r, a, T); }
  function anneau(cx, cy, w, h, rev, t) { if (rev <= 0 || rev >= 1) return; var r = w * .66; lumiere(2, cx - r, cy - h / 2 + h * rev - r * .11, r * 2, r * .22, t, 1); }

  /* ---------- La bête d'or ---------- */
  var BETES = { boeuf: { f: 7, c: .62 }, vache: { f: 7, c: .62 }, mouton: { f: 7, c: .5 }, poule: { f: 7, c: .62 } }, T_COURSE = 2.75, T_ECLAT = 5.35, T_BETE = 6.75, NB = 16000, NI = 12;
  var BETE_OK = /[?&]betes/.test(location.search); // non retenu : visible seulement avec ?betes
  function quelleBete(t) { t = t.toLowerCase(); return /b(œ|oe)uf/.test(t) ? 'boeuf' : /veau/.test(t) ? 'vache' : /agneau|mouton/.test(t) ? 'mouton' : /volaille|poulet|dinde/.test(t) ? 'poule' : null; }
  var HASARD = null, ETINC = null, nEt = 2600;
  function chargerBete(nom, suite) {
    var b = BETES[nom]; if (b.b || b.rate) return suite();
    var x = new XMLHttpRequest(); x.open('GET', '/bete-' + nom + '.bin', true); x.responseType = 'arraybuffer';
    x.onload = function () { if (x.status === 200 && x.response && x.response.byteLength === NB * NI * 10) { b.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, x.response, gl.STATIC_DRAW); } suite(); };
    x.onerror = function () { suite(); }; x.send();
  }
  function chemin(g) { // place de la bête selon le temps du film : elle arrive du fond en serpentant
    var u = g / T_COURSE, z = -21 + 17.6 * u, x = Math.sin((1 - u) * 5.2) * 3.4 * (1 - u), dx = -(5.2 * Math.cos((1 - u) * 5.2) * 3.4 * (1 - u) + Math.sin((1 - u) * 5.2) * 3.4);
    var s = (g - T_COURSE + .32) / .64, y = s > 0 ? 1.15 * 4 * s * (1 - s) * .55 : 0; return [x, Math.max(0, y), z, Math.atan2(dx, 17.6)];
  }
  function film3d(t) { return t < T_COURSE ? t : T_COURSE + (t - T_COURSE) * .035; } // le temps s'arrête presque pendant le saut
  function preparerHasard() {
    var a = [], k, g, c, l = []; for (k = 0; k < NB; k++) a.push(Math.random() * 6.283, Math.random(), Math.random()); HASARD = tampon(a);
    for (k = 0; k < nEt; k++) { g = Math.random() * (T_COURSE - .3); c = chemin(g); l.push(c[0] + (Math.random() - .5) * .8, .03, c[2] + (Math.random() - .5) * 1.6, g, (Math.random() - .5) * 3.4, .7 + Math.random() * 3, -2 + Math.random() * 4.5); } ETINC = tampon(l);
  }
  function vise(e, c) { // caméra placée en e, tournée vers c
    var f = [c[0] - e[0], c[1] - e[1], c[2] - e[2]], n = Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2]), r; f = [f[0] / n, f[1] / n, f[2] / n]; n = Math.sqrt(f[0] * f[0] + f[2] * f[2]); r = [-f[2] / n, 0, f[0] / n];
    return { e: e, r: r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], f: f };
  }
  function camera(p, c) { gl.useProgram(p.p); gl.uniform3f(p.u.uE, c.e[0], c.e[1], c.e[2]); gl.uniform3f(p.u.uRi, c.r[0], c.r[1], c.r[2]); gl.uniform3f(p.u.uUp, c.u[0], c.u[1], c.u[2]); gl.uniform3f(p.u.uFo, c.f[0], c.f[1], c.f[2]); }
  function tracerBete(o, g, cam, al, mir, ex, n, T) {
    var b = o.bete, ph = b.f / NI + (g - T_COURSE) / b.c, k, i0, i1, c = chemin(g), pas = NB * 10; ph -= Math.floor(ph); k = ph * NI; i0 = Math.floor(k) % NI; i1 = (i0 + 1) % NI;
    camera(pBete, cam); for (var q = 0; q < actifs.length; q++) gl.disableVertexAttribArray(actifs[q]); actifs = [];
    function at(nom, t, ty, no, st, de) { var a = pBete.a[nom]; if (a == null || a < 0) return; gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, t, ty, no, st, de); actifs.push(a); }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.b); at('aP', 3, gl.SHORT, true, 10, i0 * pas); at('aQ', 3, gl.SHORT, true, 10, i1 * pas); at('aN', 3, gl.BYTE, true, 10, i0 * pas + 6); at('aL', 1, gl.UNSIGNED_BYTE, true, 10, i0 * pas + 9);
    gl.bindBuffer(gl.ARRAY_BUFFER, HASARD); at('aR', 3, gl.FLOAT, false, 12, 0); gl.bindBuffer(gl.ARRAY_BUFFER, o.cible); at('aB', 2, gl.FLOAT, false, 8, 0);
    gl.uniform1f(pBete.u.uMi, k - i0); gl.uniform1f(pBete.u.uS, toile.width / 1920); gl.uniform1f(pBete.u.uAl, al); gl.uniform1f(pBete.u.uX, ex); gl.uniform1f(pBete.u.uMir, mir); gl.uniform4f(pBete.u.uO, c[0], c[1], c[2], c[3]);
    gl.drawArrays(gl.POINTS, 0, Math.floor(n * FIN));
  }
  function dessinerBete(o, t, T) {
    var g = film3d(t), c = chemin(g), a = doux((t - T_COURSE + .1) / (T_ECLAT - T_COURSE)) * 5.6, k = doux((t - T_COURSE + .1) / 1), R = -chemin(film3d(T_COURSE - .1))[2], cam, ex = (t - T_ECLAT) / 1.2, but = [c[0] * k, mix(1.05, 1.02, k) + c[1], c[2]], fin = doux((t - T_BETE + .5) / .5);
    // d'abord posée au sol, puis elle tourne autour de la bête suspendue
    cam = k <= 0 ? vise([0, .8, 0], but) : vise([but[0] + Math.sin(a) * mix(R, 3.75, k), mix(.8, .55 + 1.1 * Math.sin(a * .5), k), but[2] + Math.cos(a) * mix(R, 3.75, k)], but);
    var pas0 = (g % .31) / .31, choc = t < T_COURSE - .25 ? Math.exp(-pas0 * 7) * borne(1 + c[2] / 21, 0, 1) : 0; cam.e[1] += choc * .045 * Math.sin(pas0 * 40);
    gl.viewport(0, 0, toile.width, toile.height); gl.disable(gl.BLEND); lumiere(4, 0, 0, 1920, 1080, T, 1); gl.enable(gl.BLEND);
    camera(pGr, cam); gl.bindBuffer(gl.ARRAY_BUFFER, GRILLE); attributs(pGr, [['aV', 2, 2, 0]]); gl.uniform1f(pGr.u.uAl, borne(t / .5, 0, 1) * (1 - doux(ex * 1.6))); gl.drawArrays(gl.LINES, 0, nGrille);
    camera(pEcl, cam); gl.bindBuffer(gl.ARRAY_BUFFER, ETINC); attributs(pEcl, [['aP', 4, 7, 0], ['aW', 3, 7, 4]]); gl.uniform1f(pEcl.u.uT, g); gl.uniform1f(pEcl.u.uS, toile.width / 1920); gl.drawArrays(gl.POINTS, 0, Math.floor(nEt * FIN));
    var al = borne(t / .4, 0, 1), dz = cam.e[2] - c[2], ec = 1171 / Math.max(1, dz), sx = 960 + c[0] * ec, sy = 540 + (cam.e[1] + .05) * ec * .98;
    if (k <= 0 && t < T_COURSE - .3) { var q = ec * (.4 + 2.6 * pas0); lumiere(3, sx - q, sy - q * .2, q * 2, q * .4, T, (1 - pas0) * .8 * al); lumiere(5, sx - ec * 2.6, sy - ec * .6, ec * 5.2, ec * 1.2, T, .4 * al); }
    else if (k > 0 && ex <= 0) lumiere(5, 960 - 1100, 540 - 700, 2200, 1400, T, .16 * k);
    if (ex <= 0) { tracerBete(o, g, cam, al * .3, -1, 0, 9000, T); for (var i = 1; i < 4; i++) tracerBete(o, Math.max(0, g - i * .055), cam, al * (.34 - i * .07) * (1 - k * .8), 1, 0, 5000, T); }
    tracerBete(o, g, cam, al * (1 - fin), 1, Math.max(0, ex), NB, T);
    if (ex > 0) { lumiere(5, 960 - 1500, 540 - 1100, 3000, 2200, T, 1.1 * Math.exp(-ex * 5)); onde(960, 560, t - T_ECLAT, T); onde(960, 560, t - T_ECLAT - .16, T); }
    classe(o.eTitre, 'vu', t > T_BETE - .55);
  }

  /* ---------- Des images aux points ---------- */
  var brouillon = document.createElement('canvas'), bx = brouillon.getContext('2d');
  function lirePixels(dessin, w, h) { brouillon.width = w; brouillon.height = h; bx.clearRect(0, 0, w, h); dessin(bx); return bx.getImageData(0, 0, w, h).data; }
  function depart(n, de) { // d'où partent les points : une liste de places, sinon un anneau au centre
    var k; if (de && de.length) { k = Math.floor(Math.random() * de.length / 2) * 2; return [de[k] + Math.random() * 3, de[k + 1] + Math.random() * 3]; }
    k = Math.random() * 6.283; return [960 + Math.cos(k) * (90 + Math.random() * 40), 560 + Math.sin(k) * (36 + Math.random() * 24)];
  }
  function nuage(o, n, de) {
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
    var n = l.length / 2, saut = Math.max(1, n / max), m = Math.floor(n / saut), f = new Float32Array(m * 9), k, j, p;
    for (k = 0; k < m; k++) { j = Math.floor(k * saut) * 2; p = depart(k, de); f[k * 9] = p[0]; f[k * 9 + 1] = p[1]; f[k * 9 + 2] = l[j] / 1000; f[k * 9 + 3] = l[j + 1] / 1000; f[k * 9 + 4] = 0; f[k * 9 + 5] = .6 + Math.random() * .4; f[k * 9 + 6] = Math.random() * 6.283; f[k * 9 + 7] = Math.random(); f[k * 9 + 8] = Math.random(); }
    // ordre mélangé : en réduisant le nombre de points, la forme reste entière
    for (k = m - 1; k > 0; k--) { j = Math.floor(Math.random() * (k + 1)); for (p = 0; p < 9; p++) { var t = f[k * 9 + p]; f[k * 9 + p] = f[j * 9 + p]; f[j * 9 + p] = t; } }
    return { b: tampon(f), n: m };
  }
  function texture(img, max) {
    if (PETIT) max = Math.round(max * .62);
    var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'), t = gl.createTexture();
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  /* ---------- Les scènes ---------- */
  var donnees = null, build = racine.getAttribute('data-build'), liste = [], nScene = -1, tour = 0, S = null, suivant = null, t0 = 0, RANGS = [0, [1], [2], [3], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [3, 3, 3], [3, 4, 3], [4, 3, 4], [4, 4, 4], [4, 5, 4], [5, 4, 5], [5, 5, 5], [5, 6, 5], [6, 5, 6], [6, 6, 6]], MAX = 18;
  function unite(u) { return u === 'kg' ? 'le kilo' : u === 'pièce' ? 'la pièce' : u === 'lot' ? 'le lot' : u === 'barquette' ? 'la barquette' : 'les ' + u; }
  // Un conseil de cuisson pour la pièce géante ; rien si on n'est pas sûr
  var CUISSON = [[/merguez|saucisse|brochette/, 'Au grill ou au barbecue'], [/souris|collier|jarret|paleron|g[iî]te|queue|langue|tripe/, 'À mijoter doucement'], [/filet de b(œ|oe)uf/, 'En tournedos ou en rôti'], [/entrec[oô]te|faux-filet|bavette|c[oô]te de b(œ|oe)uf|c[oô]telette|c[oô]te filet|c[oô]te d[eé]couverte/, 'Au grill ou à la poêle'], [/rumsteck|bifteck|steak|c[oô]te de veau|magret|foie d|foie de|filet de (poulet|dinde)/, 'À la poêle'], [/gigot|carr[eé]|quasi|[eé]paule d.agneau|filet de veau/, 'Au four, en rôti'], [/noix de veau/, 'En escalopes ou en rôti'], [/poulet entier|poulet fermier|cuisse (de poulet|fermi)|pilon|ailes|cailles/, 'Au four ou au grill']];
  function conseil(nom) { nom = nom.toLowerCase(); if (/foie gras|confit/.test(nom)) return ''; for (var i = 0; i < CUISSON.length; i++) if (CUISSON[i][0].test(nom)) return CUISSON[i][1]; return ''; }
  function euros(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }
  function adresse(x) { return '/photo/' + x.photo + (x.holo ? '-h' + x.holo + '.webp' : '.jpg'); }
  function chargerImage(url, suite) { var n = 0; (function va() { var i = new Image(); i.onload = function () { suite(i); }; i.onerror = function () { if (++n < 5) setTimeout(va, 1500 * n); else suite(null); }; i.src = url; })(); }
  function pret(o, img) { o.img = img; if (img) o.r = img.naturalHeight / img.naturalWidth; }

  function preparer(s, fini) {
    var o = { s: s, pieces: [], libre: [], avant: 0 }, travail = [], attend = 0, mort = false;
    o.annuler = function () { mort = true; jeter(o); };
    function suite() { if (mort) return; var f = travail.shift(); if (f) { f(); setTimeout(suite, TEST ? 0 : 30); } else fini(o); }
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
      o.pieces.push({ x: x, bx: b * W + 10, by: 131 + a * H + 9, bw: W - 20, bh: H - 18, cx: b * W + W / 2, sol: 131 + a * H + H * (rangs.length > 1 ? .71 : .67), cy: 131 + a * H + H * (rangs.length > 1 ? .378 : .44), W: W, H: H, r: 1, entiere: !x.holo }); k++;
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
        p.w = p.entiere ? Math.min(p.W * .82, p.H * .62 / p.r) : Math.min(p.W * .88, p.H * .70 / p.r);
        if (!h) p.tex = texture(p.img, Math.min(720, Math.round(p.w * Math.max(1, p.r) * 1.25)));
        p.pts = nuage(p, Math.max(650, Math.round(11000 / n)), null); o.libre.push(p.pts.b);
      });
    })(o.pieces[k], k);
    // La bête du rayon : ses points finissent sur les lettres du nom
    var nb = s.type === 'rayon' ? BETE_OK && quelleBete(s.titre) : null;
    if (nb) { attend++; chargerBete(nb, chargee); travail.push(function () { if (!BETES[nb].b || !o.titre.length) return; if (!HASARD) preparerHasard(); var l = [], k, q; for (k = 0; k < NB; k++) { q = Math.floor(Math.random() * o.titre.length / 2) * 2; l.push(o.titre[q] + Math.random() * 3, o.titre[q + 1] + Math.random() * 3); } o.cible = tampon(l); o.libre.push(o.cible); o.bete = BETES[nb]; o.avant = T_BETE; }); }
    chargee();
    return o;
  }
  function jeter(o) { var k; if (!o) return; for (k = 0; k < o.libre.length; k++) gl.deleteBuffer(o.libre[k]); for (k = 0; k < o.pieces.length; k++) { if (o.pieces[k].tex) gl.deleteTexture(o.pieces[k].tex); o.pieces[k].tex = o.pieces[k].img = null; } o.libre = []; }

  // Les moments d'une scène, en secondes
  var T_FORME = 1.35, T_LASER = 3.95, T_PRIX = 4.6, T_VOL = 8.4, T_GRILLE = 8.6;
  function monter(o) { // les textes
    var s = o.s, h = $('heros'), c = $('cases'), k; vider(h); vider(c);
    classe(ecran, 'grille', false); classe(ecran, 'enseigne', s.type === 'accueil');
    classe(ecran, 'cinema', s.type === 'film'); $('mention').style.display = 'none';
    if (s.type === 'film') { o.duree = film ? borne(film.duree, 1, 15) : 0; if (film) try { film.e.currentTime = 0; var pl = film.e.play(); if (pl && pl['catch']) pl['catch'](function () {}); } catch (e) {} return; }
    if (film) try { film.e.pause(); } catch (e) {}
    for (k = 0; k < o.pieces.length; k++) if (o.pieces[k].x.illustration) $('mention').style.display = 'block';
    classe($('grand'), 'vu', false); classe($('ghalal'), 'vu', false);
    if (s.type === 'accueil') { o.duree = 6.4; o.eBien = el('div', 'fondu', accueilDuMoment()); o.eBien.id = 'bienvenue'; h.appendChild(o.eBien); return; }
    ecrire($('rayon'), s.titre); $('rayon').style.fontSize = Math.min(.96, 9.6 / s.titre.length) + 'rem';
    ecrire($('suite'), fermeture() || (s.suite ? 'À suivre : ' + s.suite : '')); classe($('suite'), 'ferme', !!fermeture());
    o.eTitre = el('h1', 'fondu or', s.titre); o.eTitre.id = 'titre'; o.eTitre.style.fontSize = o.corpsTitre + 'rem'; o.eTitre.style.top = 5.4 - o.corpsTitre * 0.8835 + 'rem'; h.appendChild(o.eTitre);
    var x = o.pieces[o.heros].x, f = el('div', 'fondu'); f.id = 'fiche';
    if (s.promo || x.ancien) { var ru = el('div', '', 'Promotion'); ru.id = 'ruban'; f.appendChild(ru); }
    f.appendChild(el('h2', 'ombre' + (x.nom.length > 12 ? ' long' : ''), x.nom)); f.appendChild(el('i')); h.appendChild(f); o.eFiche = f;
    var g = el('div', 'gprix fondu'), e = el('div', 'e or', String(Math.floor(x.prix / 100))), ce = el('div', 'c or', '€' + ('0' + x.prix % 100).slice(-2)), u = el('div', 'u', unite(x.unite));
    ce.style.left = o.wEntier / 100 + .14 + 'rem'; u.style.left = o.wEntier / 100 + .2 + 'rem'; g.appendChild(e); g.appendChild(ce); g.appendChild(u); h.appendChild(g); o.ePrix = g;
    var d = el('div', 'fondu'); d.id = 'detail'; if (x.ancien) { d.appendChild(el('span', '', 'au lieu de ')); d.appendChild(el('s', '', euros(x.ancien))); } else if (x.detail) d.appendChild(el('span', '', x.detail)); if (s.fin) d.appendChild(el('div', '', 'Jusqu’au ' + dateFr(s.fin))); var co = s.conseil || conseil(x.nom); if (co) { co = el('div', '', co); co.id = 'conseil'; d.appendChild(co); } h.appendChild(d); o.eDetail = d;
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
    var n = o.pieces.length; o.pas = Math.min(.17, 1.5 / n); o.tour = T_GRILLE + 3.6 + n * o.pas; o.fois = Math.min(borne(donnees.duree_page * .24, 1.1, 2.4), 17 / n);
    o.duree = s.promo ? T_VOL + Math.max(0, donnees.duree_promo - 4) : Math.max(o.tour + 7, o.tour + n * o.fois + 1.2);
  }

  var LUM = [1, 1, 1, 1.12, 1.25];
  function dessiner(o, t, T) { // t : temps dans la scène, T : temps général
    var s = o.s, k, p, u, lum = LUM[donnees.luminosite || 2], sortie = doux((t - o.duree + .9) / .9), G = s.type === 'rayon' ? doux((t - T_GRILLE + .3) / 1) : 0;
    if (s.type === 'film') return;
    if (o.bete && !o.suite) { if (t < T_BETE) { dessinerBete(o, t, T); return; } if (!o.suite) { o.suite = true; dessiner(o, t - T_BETE, T); o.suite = false; return; } }
    gl.viewport(0, 0, toile.width, toile.height);
    gl.disable(gl.BLEND); lumiere(4, 0, 0, 1920, 1080, T, 1 - .45 * G); gl.enable(gl.BLEND);
    if (G < 1) sol(760, 320, 1 - G, T);
    if (G > 0) for (k = 0; k < o.rangs.length; k++) sol(131 + o.H * k + o.H * .62, o.H * .38, G, T);
    gl.useProgram(pOr.p); gl.bindBuffer(gl.ARRAY_BUFFER, POUD); attributs(pOr, [['aV', 4, 4, 0]]); gl.uniform1f(pOr.u.uT, T); gl.uniform1f(pOr.u.uS, toile.width / 1920); gl.drawArrays(gl.POINTS, 0, Math.floor(380 * FIN));

    if (s.type === 'accueil') {
      u = (t - .2) / 2.1; socle(960, 960, 620, lent(t / .8) * (1 - sortie), T, 1);
      classe($('grand'), 'vu', t > 2.1 && sortie < .05); classe($('ghalal'), 'vu', t > 2.3 && sortie < .05); classe(o.eBien, 'vu', t > 2.7 && sortie < .05);
      feu(960, 800, 1150, 300, lent((t - 1.2) / 1.2) * (1 - sortie) * .9, T, 4); fumee(960, 800, 1150, 300, 420, lent((t - 1.8) / 1.5) * (1 - sortie) * .4, T, 2);
      if (o.enseigne) points(o.enseigne.b, o.enseigne.n, { cx: 0, cy: 0, w: 1000, f: u, t: T, s: 6, al: u < 0 ? 0 : 1 - .75 * doux((t - 2.1) / .8) + sortie * .6, d: sortie * 1.4 });
      onde(960, 960, t - 2.1, T); return;
    }
    if (G < 1 && FIN === 1) lumiere(6, 0, 640, 1920, 440, T, .34 * (1 - G), .36);
    vitesse(1.9 * (1 - doux((t - .7) / 1.3)) + sortie * .9, T);
    // --- la pièce géante
    p = o.pieces[o.heros];
    var titre = t < T_FORME; if (!s.promo) { lumiere(5, 960 - 1300, 430 - 480, 2600, 960, T, .5 * pic((t - .3) * 2.2)); onde(960, 560, t - .12, T); } classe(o.eTitre, 'vu', t > .08 && t < 1.15 && !s.promo);
    if (o.gros) {
      var vol = s.promo ? 0 : doux((t - T_VOL + .25) / 1.15), fl = Math.sin(T * 1.5) * mix(12, p.H * .014, vol), W = mix(o.GW, p.w, vol), cx = mix(690, p.cx, vol), cy = mix(530, p.cy, vol) + fl - Math.sin(vol * 3.14) * 60, by = mix(900, p.sol, vol), r = mix(560, Math.min(p.W * .36, p.H * .5), vol);
      var on = lent((t - T_FORME + .3) / .7) * (1 - sortie), f = (t - T_FORME) / 2, rev = borne((t - T_LASER) / 1, 0, 1), th = p.entiere ? 0 : (1 - lent((t - T_FORME - .25) / 2.7)) * -7.4 + (1 - rev) * Math.sin(T * 2) * .05, foc = vol >= 1 ? foyer(o, o.heros, t) : 0;
      if (vol < 1) { // l'instrument du futur : un grand cadran de lumière tourne derrière la viande
        var ap = lent((t - T_LASER + .5) / 1.2) * (1 - vol) * (1 - sortie), Rc = 505 * mix(.55, 1, ap);
        lumiere(5, cx - 760, 530 - 640, 1520, 1280, T, .45 * ap); lumiere(0, cx - Rc, 505 - Rc, Rc * 2, Rc * 2, T * 1.3, .34 * ap, 0); orbites(cx, 520, 610, 900, ap, T);
      }
      var tz = allumage(t - T_LASER - 1.1) * (1 - sortie), hb = vol >= 1 ? foc : 0;
      socle(cx, by, r, on, T, mix(mix(1.2, .6, rev) + foc * .5, .22, tz));
      if (vol < 1) { torche(634, -14, cx, cy, W * .9, W * p.r, tz * (1 - vol) * .8, T); torche(1480, -14, cx, cy, W * .9, W * p.r, tz * (1 - vol) * .8, T); }
      if (vol > .5) lampe(p, cy, W * (1 + foc * .13), tz * (vol * 2 - 1) * (1 + hb * .4), T);
      onde(690, 900, t - T_FORME + .1, T); onde(690, 900, t - T_LASER - .9, T);
      if (vol < 1) image(p, cx, cy, W, rev, (1 - vol) * (1 - sortie), lum, null, by + 14);
      W *= 1 + foc * .13; if (vol >= 1) cy = Math.max(cy, 146 + W * p.r / 2);
      if (vol < 1) fumee(cx, cy, W * 1.25, W * p.r, -60, tz * (1 - vol) * .95, T, 0); else fumee(cx, cy, W * 1.2, W * p.r, p.by, tz * (.45 + .5 * foc), T, 0);
      feu(cx, cy, W, W * p.r, tz * .95, T, 0); image(p, cx, cy, W, rev, 1 - sortie, lum, null, 0, [.5, .5, .85 * tz * (1 + hb * .3)]);
      feu(cx, cy, W, W * p.r, tz * .85, T, 1, true);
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
    $('avance').style.webkitTransform = $('avance').style.transform = 'scaleX(' + borne((t - T_GRILLE) / (o.duree - T_GRILLE), 0, 1).toFixed(4) + ')';
    if (t < T_GRILLE - .2) return;
    // celle que la lumière éclaire passe devant les autres
    var ordre = [], vedette = -1, fm = 0; for (k = 0; k < o.pieces.length; k++) { var fk = foyer(o, k, t); if (fk > fm) { fm = fk; vedette = k; } ordre.push(k); } if (vedette >= 0) { ordre.splice(vedette, 1); ordre.push(vedette); }
    for (var ko = 0; ko < ordre.length; ko++) {
      k = ordre[ko]; p = o.pieces[k]; u = t - T_GRILLE - k * o.pas; var foy = foyer(o, k, t);
      classe(p.e, 'vu', u > (k === o.heros ? .9 : 1.3) && sortie < .1); classe(p.e, 'phare', foy > .3);
      if (k === o.heros && o.gros || u <= 0) continue;
      var R2 = Math.min(p.W * .36, p.H * .5), rv = borne((u - 1.3) / .6, 0, 1), yy = p.cy + Math.sin(T * 1.5 + k * 1.1) * p.H * .014, w2 = (p.w || 1) * (1 + foy * .13);
      var tk = allumage(u - 2.05) * (1 - sortie);
      socle(p.cx, p.sol, R2, lent(u / .5) * (1 - sortie), T + k, mix(mix(1.15, .6, rv) + foy * .5, .22, tk));
      yy = Math.max(yy, 146 + w2 * p.r / 2); if (p.tex) lampe(p, yy, w2, tk * (1 + foy * .4), T);
      if (!p.tex) continue;
      if (foy > 0) fumee(p.cx, yy, w2 * 1.2, w2 * p.r, p.by, tk * foy * .95, T, k);
      feu(p.cx, yy, w2, w2 * p.r, tk * .95, T, k + 2); image(p, p.cx, yy, w2, rv, 1 - sortie, lum, null, 0, [.5, .5, .85 * tk * (1 + foy * .3)]);
      feu(p.cx, yy, w2, w2 * p.r, tk * .85, T, k + 3, true);
      if (rv < 1) points(p.pts.b, p.pts.n, { cx: p.cx, cy: yy, w: w2, th: p.entiere ? 0 : (1 - lent(u / 1.5)) * -5, f: u / 1.25, rev: rv, r: p.r, by: p.sol, t: T, s: 5, al: borne(u * 5, 0, 1), k: true });
      if (sortie > 0) points(p.pts.b, p.pts.n, { cx: p.cx, cy: yy, w: w2, f: 9, r: p.r, t: T, s: 5, al: Math.sin(sortie * 3.14) * 1.1, d: sortie });
      anneau(p.cx, yy, w2, w2 * p.r, rv, T);
    }
  }
  function onde(x, y, u, T) { u = u / .9; if (u > 0 && u < 1) { var m = 1700 * lent(u); lumiere(3, x - m, y - m * .2, m * 2, m * .4, T, 1 - u); } }
  // La lumière passe d'un morceau à l'autre
  function foyer(o, k, t) { var u = (t - o.tour) / o.fois - k; return u > 0 && u < 1 ? Math.min(doux(u / .22), doux((1 - u) / .22)) : 0; }

  /* ---------- Enchaînement ---------- */
  // La vidéo de la boucherie, si une vidéo a été envoyée ; illisible, elle est sautée
  var film = null;
  function preparerFilm(v) {
    if (film && v && film.id === v.id) return; vider($('film')); film = null; if (!v) return;
    var e = el('video'); e.muted = true; e.defaultMuted = true; e.loop = true; e.preload = 'auto'; e.setAttribute('muted', ''); e.setAttribute('playsinline', '');
    var f = film = { id: v.id, duree: v.duree, e: e }; e.onerror = function () { if (film === f) { f.duree = 0; if (S && S.s.type === 'film') S.duree = 0; } }; e.src = '/video/' + v.id; $('film').appendChild(e);
  }
  // L'écran regarde l'heure de Paris, le jour et la saison, puis choisit parmi les produits du moment. Il n'invente ni produit ni prix.
  function maintenantParis() {
    var f = /[?&]quand=(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(location.search); if (f) return new Date(Date.UTC(+f[1], f[2] - 1, +f[3], +f[4], +f[5]));
    var n = new Date(); return decalage === null ? new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())) : new Date(n.getTime() + decalage);
  }
  var IDEES = {
    couscous: ['Couscous du vendredi', 'Pour un bon couscous', [/^collier d.agneau/, /^merguez nature/, /^cuisse de poulet/, /^souris d.agneau/]],
    grill: ['Grillades du samedi', 'Pour une belle grillade', [/^entrec/, /^brochettes marin/, /^c[oô]telettes d.agneau/, /^merguez/]],
    dimanche: ['Rôti du dimanche', 'Pour le repas en famille', [/^gigot/, /^poulet fermier/, /^quasi/, /^filet de b/]],
    potaufeu: ['Idée pot-au-feu', 'Pour un pot-au-feu', [/^g[iî]te/, /^paleron/, /^queue de b/, /^jarret de b/]],
    tajine: ['Idée tajine', 'Pour un bon tajine', [/^souris d.agneau/, /^collier d.agneau/, /^[eé]paule d.agneau/, /^cuisse de poulet/]],
    enfants: ['Mercredi des enfants', 'Les enfants adorent', [/^steak hach/, /^filet de poulet/, /^pilon de poulet/, /^saucisses/]],
    blanquette: ['Idée blanquette', 'Pour une blanquette', [/^collier de veau/, /^[eé]paule de veau/, /^jarret de veau/]],
    rapide: ['Vite prêt ce soir', 'Prêt en quelques minutes', [/^bifteck/, /^steak hach/, /^filet de poulet/, /^filet de dinde/]],
    ete: ['Idée barbecue', 'Pour le barbecue', [/^merguez/, /^brochettes/, /^c[oô]te filet/, /^ailes de poulet/]]
  };
  function quelleIdee(d) { // d : l'heure de Paris
    var j = d.getUTCDay(), h = d.getUTCHours(), ete = d.getUTCMonth() > 3 && d.getUTCMonth() < 9;
    if (j === 5) return 'couscous'; if (j === 6) return 'grill'; if (j === 0) return 'dimanche'; if (h >= 16) return ete ? 'ete' : 'rapide';
    return j === 3 ? 'enfants' : ete ? 'ete' : j === 1 ? 'potaufeu' : j === 2 ? 'tajine' : 'blanquette';
  }
  function idee() {
    var x = IDEES[quelleIdee(maintenantParis())], l = [], i, j, k, r = donnees.rayons; if (!r.length) return null;
    for (k = 0; k < x[2].length; k++) cherche: for (i = 0; i < r.length; i++) for (j = 0; j < r[i].produits.length; j++) { var y = r[i].produits[j]; if (y.photo && x[2][k].test(y.nom.toLowerCase())) { l.push(y); break cherche; } }
    return l.length < 3 ? null : { type: 'rayon', cle: 'idee', idee: true, titre: x[0], conseil: x[1], produits: l, suite: r[0].nom };
  }
  function accueilDuMoment() {
    var d = maintenantParis(), h = d.getUTCHours(), m = d.getUTCMonth(), j = d.getUTCDate(); if (m === 0 && j < 8) return 'Bonne année ' + d.getUTCFullYear();
    return h < 5 || h >= 18 ? 'Bonsoir et bienvenue' : h >= 12 && h < 14 ? 'Bon appétit' : 'Bonjour et bienvenue';
  }
  function fermeture() { var d = maintenantParis(), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 1170 && m < 1200 ? 'Nous fermons à 20 h' : ''; }
  function construire(d) {
    var r = d.rayons, i, j, k = 0; donnees = d; liste = []; preparerFilm(d.video);
    if (r.length && d.video) liste.push({ type: 'film', cle: 'film' });
    if (r.length) liste.push({ type: 'accueil', cle: 'accueil' });
    var id = idee(); if (id) liste.push(id);
    for (i = 0; i < r.length; i++) {
      var l = r[i].produits, nb = Math.ceil(l.length / MAX), q = Math.ceil(l.length / nb);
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
  function lancer(n) { if (!liste.length) return; nScene = n % liste.length; if (liste[nScene].idee) { var id = idee(); if (id) liste[nScene] = id; } liste[nScene].passage = tour; suivant = preparer(liste[nScene], function (o) { suivant = o; o.ok = true; }); }
  function prevoir() { if (!liste.length || suivant) return; var n = (nScene + 1) % liste.length; if (n === 0) tour++; lancer(n); }
  function changer() { var v = S; S = suivant; suivant = null; monter(S); t0 = maintenant(); if (v) jeter(v); prevoir(); }
  function maintenant() { return (window.performance && performance.now ? performance.now() : new Date().getTime()) / 1000; }
  function temps(T) { return S ? T - t0 : 0; }
  var avant = 0, images = 0, debut = 0, ips = 0, lents = 0;
  function boucle() {
    requestAnimationFrame(boucle);
    var T = maintenant(), t = temps(T);
    if (S && S.presse && suivant && suivant.ok) { S.presse = false; S.duree = Math.min(S.duree, Math.max(0, t - S.avant) + .9); }
    if ((!S || t > S.duree + S.avant) && suivant && suivant.ok) { changer(); t = 0; }
    if (!S || !donnees) return;
    dessiner(S, t, T % 3600);
    // Mesure : si la télé peine, moins de définition, puis moins de points
    images++; if (T - debut >= 3) {
      if (debut && T - debut < 6) { ips = Math.round(images / (T - debut)); if (ips < 26) lents++; else lents = 0; if (lents >= 2) { lents = 0; if (ECH > .55) ECH -= .22; else if (FIN > .4) FIN -= .3; taille(); try { localStorage.setItem('leger', JSON.stringify({ e: ECH, f: FIN, t: new Date().getTime() })); } catch (e) {} } if (MESURE) ecrire($('mesure'), ips + ' images/s · ' + toile.width + ' × ' + toile.height + (FIN < 1 ? ' · points ' + Math.round(FIN * 100) + ' %' : '')); }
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
    var d = maintenantParis(), t = ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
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
    x.open('GET', '/api/futur?v=' + (donnees ? donnees.v : '') + (VUE || !ips ? '' : '&ips=' + encodeURIComponent(ips + ' ' + toile.width + ' ' + FIN)) + (APERCU ? '&apercu=1' : '') + '&plein=' + (plein() ? 1 : 0) + '&n=' + new Date().getTime(), true); x.send();
  }
  function demanderPlein() { var f = racine.requestFullscreen || racine.webkitRequestFullscreen || racine.webkitRequestFullScreen; $('aide').style.display = 'none'; if (f && !plein()) try { var p = f.call(racine); if (p && p['catch']) p['catch'](function () {}); } catch (e) {} }
  document.addEventListener('click', demanderPlein); document.addEventListener('keydown', function (e) { if (e.keyCode === 13 || e.keyCode === 32) demanderPlein(); });
  taille(); window.addEventListener('resize', taille); horloge(); setInterval(horloge, 1000);
  function demarrer() {
    if (TEST) { window.futurTest = function (t) { if (!S && suivant && suivant.ok) changer(); if (S) dessiner(S, t, t + 3); return !!S; }; verifier(); return; }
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
