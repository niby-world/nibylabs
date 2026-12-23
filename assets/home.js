(() => {
  'use strict';
  const melt = 1.0; // amplitude of sag and flow
  const tape = 1.0; // tracking and chromatic separation
  const mark = document.querySelector('.wordmark');
  const canvas = mark.querySelector('canvas');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const stacked = matchMedia('(max-aspect-ratio: 4/5)');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
  let width, height, letters;
  if (!gl) {
    sculpt();
    stacked.addEventListener('change',sculpt);
    mark.addEventListener('click', event => {
      if (motion.matches || !mark.animate) return;
      const r = mark.getBoundingClientRect();
      mark.style.transformOrigin = event.detail ? `${event.clientX-r.left}px ${event.clientY-r.top}px` : 'center';
      mark.animate([
        { transform:'scale(1)' },
        { transform:'scale(1.035,.94) skewX(-3deg)', filter:'brightness(1.4)' },
        { transform:'scale(1)' }
      ],{ duration:520, easing:'ease-out' });
    });
    return;
  }

  // Inflate the ink like a membrane with fixed edges. Relax a Poisson
  // surface first on coarse grids, then carry its shape to the fine grid.
  function relief(ink, w, h, stride = 4) {
    const n = w * h;
    let field = new Float32Array(n);
    const inside = new Float32Array(n);
    for (let i=0; i<n; i++) inside[i] = ink[i*stride+stride-1] / (stride===4 ? 255 : 1);
    if (w >= 100 && !(w%2 || h%2)) {
      const small = new Float32Array(n/4);
      for (let i=0; i<n/4; i++) {
        const k = 2*i + Math.floor(2*i/w)*w;
        small[i] = (inside[k]+inside[k+1]+inside[k+w]+inside[k+w+1])*.25;
      }
      const coarse = relief(small,w/2,h/2,1);
      for (let i=0; i<n; i++) {
        if (!inside[i]) continue;
        const y = Math.floor(i/w);
        const j = (y>>1)*(w/2)+((i%w)>>1);
        const dx = i%2 ? 1 : -1;
        const dy = y%2 ? w/2 : -w/2;
        field[i] = (.75*(3*coarse[j]+coarse[j+dx]) + .25*(3*coarse[j+dy]+coarse[j+dy+dx]))*inside[i];
      }
    }
    const iterations = stride===4 ? 5 : 14;
    for (let pass=0; pass<iterations; pass++) {
      for (let i=w; i<n-w; i++) {
        if (inside[i]) field[i] = inside[i]*(1+field[i-1]+field[i+1]+field[i-w]+field[i+w])*.25;
      }
    }
    return field;
  }

  function sculpt() {
    const mobile = stacked.matches;
    width = mobile ? 632 : 1080;
    height = mobile ? 448 : 272;
    const scale = !gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 2*width ? 2 : 1;
    const surface = document.createElement('canvas');
    const w = surface.width = width*scale;
    const h = surface.height = height*scale;
    const ctx = surface.getContext('2d');
    ctx.scale(scale,scale);
    letters = [];
    const lines = mobile ? ['NIBY','world'] : ['NIBY world'];
    lines.forEach((text, index) => {
      const line = lettering(text);
      const left = (width-line.width)/2-3;
      const top = mobile ? 40 + 183*index : 47;
      for (const {x,advance,path} of line.letters) {
        if (!path) continue;
        ctx.save();
        ctx.transform(1,0,-.19,1,left+x+21,top);
        ctx.fill(new Path2D(path),'evenodd');
        ctx.restore();
        letters.push([left+x+advance/2+5, top+80, advance]);
      }
    });
    // Small satellites of liquid mercury breaking away from the terminals.
    const drops = mobile ? [[71,100,6],[83,84,3],[484,186,5],[226,398,4],[579,370,7],[594,359,3]]
                         : [[17,155,6],[12,170,2.7],[100,224,4],[493,85,5],[556,233,4],[1058,191,8],[1070,177,3.8]];
    for (const [x,y,r] of drops) {
      ctx.beginPath();
      ctx.ellipse(x,y,r*.84,r*1.16,.5,0,Math.PI*2);
      ctx.fill();
    }
    const pixels = ctx.getImageData(0,0,w,h).data;
    const field = relief(pixels,w,h);
    for (let i=0; i<field.length; i++) field[i] = Math.sqrt(field[i]);
    for (let i=0; i<field.length; i++) {
      const nx = field[i-1]-field[i+1];
      const ny = field[i-w]-field[i+w];
      const length = 127/Math.sqrt(nx*nx+ny*ny+1.12);
      pixels[4*i] = 128+nx*length;
      pixels[4*i+1] = 128+ny*length;
      pixels[4*i+2] = field[i]*8/scale;
    }
    if (gl) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);

    // Reuse the normals for a still reflection behind the glow and without WebGL.
    // The blurred version only needs one sample per layout pixel.
    const step = gl ? scale : 1;
    const still = ctx.createImageData(w/step,h/step);
    const rgba = still.data;
    let j = 0;
    for (let y=0; y<h; y+=step) {
      for (let x=0; x<w; x+=step,j+=4) {
        const i = 4*(y*w+x);
        if (!pixels[i+3]) continue;
        const nx = (pixels[i]-128)/127, ny = (pixels[i+1]-128)/127;
        const z = Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
        const reflection = 2*ny*z + .16*Math.sin(5*nx+x/scale*.03) + .32*z*z - .16;
        const sky = reflection < 0 ? 240+165*reflection : 20+48*reflection;
        const strip = Math.max(0,1-Math.abs(Math.abs(reflection)-.82)*6);
        const rim = Math.max(0,1-Math.abs(z-.49)*10);
        const light = sky*(.34+.66*z) + 225*strip + 170*rim + 155*(1-z)**4;
        rgba[j] = light;
        rgba[j+1] = light*1.04;
        rgba[j+2] = light*1.1+4;
        rgba[j+3] = pixels[i+3];
      }
    }
    surface.width = still.width;
    surface.height = still.height;
    ctx.putImageData(still,0,0);
    mark.style.setProperty('--chrome', `url("${surface.toDataURL()}")`);
  }

  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part,source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part,gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(part));
    }
    gl.attachShader(program,part);
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(.5 + position.x*.5, .5 - position.y*.5);
      gl_Position = vec4(position,0.,1.);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D metal;
    uniform vec2 size;
    uniform vec3 pointer;
    uniform vec4 pulse;
    uniform float t;
    uniform float tracking;
    uniform float melt;
    uniform float tape;

    float bell(float v) { return exp(-v*v); }
    // A mirrored studio with long softboxes, a broken horizon and dark flags.
    vec3 studio(vec2 n, vec2 p) {
      float z = sqrt(max(.001,1.-dot(n,n)));
      vec3 r = vec3(2.*n*z,2.*z*z-1.);
      float x = r.x+.35*sin(t*.71+p.x*.018);
      float y = r.y+.18*r.z+.125*sin(3.2*x+p.x*.031+t*.59)+.09*sin(5.*r.z+t*.61);
      float horizon = smoothstep(-.075,.035,y);
      vec3 sky = mix(vec3(.25,.29,.37),vec3(1.05,1.08,1.12),smoothstep(-1.,-.08,y));
      vec3 floorLight = mix(vec3(.022,.019,.027),vec3(.30,.29,.30),smoothstep(.15,.83,y));
      vec3 c = mix(sky,floorLight,horizon);
      c *= .35+.65*smoothstep(-.18,.06,r.z+.46*sin(x*3.+t*.42));
      c += vec3(.86,.95,1.)*(.92*bell((y+.86)*6.)+.66*bell((y-.24)*14.));
      c += vec3(1.,.96,.89)*1.25*bell((y-.84+.13*x)*6.);
      c += vec3(.73,.84,1.)*.64*bell((r.z+.52)*11.);
      c += vec3(1.,.99,.98)*1.1*bell((x+.85-.25*y)*9.)*smoothstep(.1,.65,r.z);
      c += vec3(.88,.94,1.)*.86*pow(1.-z,3.);
      return c;
    }
    void main() {
      vec2 px = uv*size;
      vec2 p = px;
      float tear = bell((px.y-tracking)*.15);
      p.x += tape*(.25*sin(p.y*.38+t*4.)+.1*sin(p.y*1.8+t*7.)+tear*4.);
      vec2 delta = px-pointer.xy;
      float heat = pointer.z*exp(-dot(delta,delta)/4800.);
      p -= delta*.17*heat;
      vec2 local = (px-pulse.xy)/vec2(pulse.z,88.);
      float kick = pulse.w*exp(-dot(local,local)*2.8);
      p += kick*vec2(10.*sin(px.y*.094+t*4.),-18.*cos(local.x*4.));
      float u = p.x*.06;
      float flow = sin(u+t*.82)+.6*sin(p.y*.082+u*.44+t*1.13);
      float sag = pow(.5+.5*sin(p.x*.109+sin(u+t*.5)),6.)*(.5+.5*sin(u*.4+t*1.44));
      float base = size.y>300. ? (px.y>221. ? 223. : 40.) : 47.;
      p.y -= melt*(flow*2.35+9.*sag*smoothstep(82.,153.,px.y-base));
      p.x += melt*(1.65*sin(p.y*.044+t*.91+u*.45)+.7*flow);
      vec2 coord = p/size;
      vec4 data = texture2D(metal,coord);
      float split = tape*(.8+tear*2.4+kick*2.);
      vec2 offset = vec2(split/size.x,0.);
      float red = texture2D(metal,coord+offset).a;
      float blue = texture2D(metal,coord-offset).a;
      float a = max(max(red,blue)*.64,data.a);
      if (a<.002) { gl_FragColor=vec4(0.); return; }
      vec2 n = data.rg*2.-1.;
      n += vec2(.08*sin(p.y*.091+t)+.052*flow,.12*sin(u*.8+t*.69)+.05*cos(p.y*.11+u+t));
      n += .027*vec2(sin(u*2.5+p.y*.12+t*.9),cos(u*2.1-p.y*.09+t*.8));
      n += heat*delta*.009 + kick*vec2(.45,-.29);
      vec3 color = studio(n,p);
      color += heat*vec3(.31,.38,.48)*(.7+.3*sin(length(delta)*.35-t*8.));
      color += kick*.18+tear*.18;
      color += vec3(.08,.095,.13)*smoothstep(.42,.85,data.b);
      color *= .975+.025*sin(px.y*1.85);
      color = min(vec3(1.),color)*data.a;
      color += vec3(.74,.085,.16)*max(0.,red-data.a);
      color += vec3(.035,.57,.79)*max(0.,blue-data.a);
      gl_FragColor = vec4(color,a);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program,'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);

  const uniform = key => gl.getUniformLocation(program,key);
  const time = uniform('t'), pointer = uniform('pointer'), pulse = uniform('pulse'), tracking = uniform('tracking');
  gl.uniform1f(uniform('melt'),melt);
  gl.uniform1f(uniform('tape'),tape);
  let frame, last, t=0, next=4, origin=-5, selected=[0,0,1];
  let x=0, y=0, active=0, heat=0;
  function disturb(event) {
    if (motion.matches) return;
    const rect = mark.getBoundingClientRect();
    x = (event.clientX-rect.left)*width/rect.width;
    y = (event.clientY-rect.top)*height/rect.height;
    active=1;
    if (event.pointerType==='touch') heat=.88;
  }
  function change(letter) {
    selected = letter;
    origin = t;
    next = t+5+Math.random()*5;
  }
  mark.addEventListener('pointermove',disturb);
  mark.addEventListener('pointerdown',disturb);
  mark.addEventListener('pointerleave',()=>active=0);
  mark.addEventListener('click',event=>{
    if (motion.matches) return;
    if (!event.detail) return change(letters[Math.floor(Math.random()*letters.length)]);
    const distance = l => Math.hypot(l[0]-x,l[1]-y);
    change(letters.reduce((a,b)=>distance(a)<distance(b)?a:b));
  });
  function draw(now) {
    const dt = Math.min(.05,(now-last)/1000 || 0);
    last = now;
    t += dt;
    if (t>next) change(letters[Math.floor(Math.random()*letters.length)]);
    heat += (active-heat)*(1-Math.exp(-dt*9));
    const elapsed = t-origin;
    const amount = elapsed>1.3 ? 0 : Math.sin(elapsed*5.2)*Math.exp(-elapsed*2.6)*1.96;
    gl.uniform4f(pulse,...selected,amount);
    gl.uniform3f(pointer,x,y,heat);
    gl.uniform1f(time,t);
    gl.uniform1f(tracking,((t%12.)-10.9)*height*1.4);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if (!motion.matches && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden || gl.isContextLost()) return;
    if (!width || stacked.matches !== (width===632)) sculpt();
    if (motion.matches) { active=heat=0; origin=-5; }
    const dpr = Math.min(Math.max(devicePixelRatio,mark.clientWidth<740 ? 2 : 1.35),2);
    canvas.width = Math.min(width*2,Math.round(mark.clientWidth*dpr));
    canvas.height = Math.round(canvas.width*height/width);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(uniform('size'),width,height);
    last=undefined;
    draw(performance.now());
    mark.classList.add('live');
  }
  canvas.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(frame);
    mark.classList.remove('live');
  });
  document.addEventListener('visibilitychange',refresh);
  stacked.addEventListener('change',refresh);
  motion.addEventListener('change',refresh);
  new ResizeObserver(refresh).observe(mark);
  refresh();
})();
