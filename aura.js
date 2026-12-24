// Bewegtes Licht hinter dem Kopfbereich (WebGL). Ohne WebGL bleibt der CSS-Verlauf aus style.css stehen.
const Aura = (() => {
  const C = { // drei Farben je Trainingstag
    oka: [[.08, .28, 1], [.52, .12, 1], [.1, .75, 1]], uka: [[1, .16, .12], [.95, .42, .02], [.85, .04, .38]],
    ukb: [[0, .62, .55], [.05, .3, .95], [.35, .95, .6]], bp: [[.95, .1, .45], [.5, .1, .95], [1, .45, .45]]
  };
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const cv = document.getElementById('aura'), gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return { set() {}, hit() {} };
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 v;uniform float t,e,h,r;uniform vec3 c0,c1,c2;
    void main(){
      vec2 p=(v-.5)*vec2(r,1.)*2.6,q=p;
      for(float i=1.;i<5.;i++){q.x+=.62/i*sin(i*1.7*q.y+t*.42+i*2.1);q.y+=.5/i*cos(i*1.45*q.x-t*.33+i);}
      float a=.5+.5*sin(q.x*1.3+t*.2),b=.5+.5*cos(q.y*1.6-t*.16);
      float ridge=pow(1.-abs(sin(q.x*1.5+q.y*1.1)),9.);
      vec3 c=mix(c0,c1,a)*(.28+.5*b)+c2*ridge*(.3+.5*e)+vec3(1.)*pow(ridge,4.)*(.1+.3*e);
      float d=length(p-vec2(0.,.25)),w=h*3.2;
      c+=(c2+.35)*exp(-pow((d-w)*5.,2.))*(1.-h)*step(.001,h)*1.4;
      c*=(.62+.45*e)*smoothstep(0.,.62,v.y);
      gl_FragColor=vec4(c,1.);
    }`));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { set() {}, hit() {} };
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n), u = Object.fromEntries(['t', 'e', 'h', 'r', 'c0', 'c1', 'c2'].map(n => [n, U(n)]));
  let to = C.oka, col = C.oka.map(c => [...c]), e = 0, eTo = 0, hit = 0, last = 0, time = 20;
  const size = () => { cv.width = Math.min(260, cv.clientWidth / 1.5) | 0; cv.height = Math.max(1, cv.width * cv.clientHeight / Math.max(1, cv.clientWidth)) | 0; gl.viewport(0, 0, cv.width, cv.height); };
  function paint() {
    gl.uniform1f(u.t, time); gl.uniform1f(u.e, e); gl.uniform1f(u.h, hit); gl.uniform1f(u.r, cv.width / cv.height);
    col.forEach((c, i) => gl.uniform3fv(u['c' + i], c));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(n) {
    requestAnimationFrame(loop);
    // 30 Bilder pro Sekunde reichen und schonen den Akku. Außerhalb des Bildes wird nicht gezeichnet.
    if (n - last < 32 || document.hidden || scrollY > cv.clientHeight || still.matches) return;
    const d = Math.min(.1, (n - last) / 1000); last = n; time += d * (1 + e * .9);
    const k = 1 - Math.exp(-d * 3);
    col.forEach((c, i) => c.forEach((_, j) => c[j] += (to[i][j] - c[j]) * k));
    e += (eTo - e) * k; if (hit) hit = hit + d * .95 >= 1 ? 0 : hit + d * .95;
    paint();
  }
  size(); paint(); requestAnimationFrame(loop);
  addEventListener('resize', () => { size(); paint(); });
  return {
    set(name, energy) { to = C[name] || C.oka; eTo = energy; if (still.matches) { col = to.map(c => [...c]); e = energy; paint(); } },
    hit() { hit = .01; }
  };
})();
