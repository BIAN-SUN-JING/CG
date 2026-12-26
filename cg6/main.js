(() => {
  'use strict';
  const S = SolarSystem;
  const canvas = document.querySelector('#scene');
  const gl = canvas.getContext('webgl2', {alpha: false, antialias: true});
  const rate = document.querySelector('#rate'), speed = document.querySelector('#speed');
  const rates = [0, 0.01, 0.03, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 32];
  let days = 0, previous = null, daysPerSecond = rates[rate.value];
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const halfFov = 25 * Math.PI / 180;
  const orbitCamera = {yaw: -1.45, pitch: 0.58, zoom: 1};
  const fly = {position: [0,0,0], yaw: 0, pitch: 0};
  let overview = true, drag = null;
  const keys = new Set();
  function setRate() {
    daysPerSecond = rates[rate.value];
    speed.value = daysPerSecond ? daysPerSecond+' 天/秒' : '暂停';
    rate.setAttribute('aria-valuetext', speed.value);
  }
  setRate();
  rate.addEventListener('input', setRate);

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const uniforms = {};
    for (let i=0; i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); ++i) {
      const name = gl.getActiveUniform(p,i).name;
      uniforms[name] = gl.getUniformLocation(p,name);
    }
    return {p, u: uniforms};
  }

  function buffer(target, data) {
    const handle = gl.createBuffer();
    gl.bindBuffer(target,handle);
    gl.bufferData(target,data,gl.STATIC_DRAW);
  }
  function sphereMesh() {
    const vao = gl.createVertexArray(), rows = 96, cols = 192;
    const vertices = [], indices = [];
    for (let j=0; j<=rows; ++j) {
      const v = j/rows, lat = (v-0.5)*Math.PI;
      for (let i=0; i<=cols; ++i) {
        const u = i/cols, lon = (u-0.5)*S.TAU;
        vertices.push(Math.cos(lat)*Math.cos(lon), Math.cos(lat)*Math.sin(lon), Math.sin(lat), u, v);
        if (i<cols && j<rows) {
          const a = j*(cols+1)+i, b = a+cols+1;
          indices.push(a,a+1,b,a+1,b+1,b);
        }
      }
    }
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
    buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
    return {vao,count:indices.length};
  }
  function orbitMesh(radius, tilt) {
    const vao = gl.createVertexArray(), count = 512, vertices = [];
    for (let i=0; i<count; ++i) vertices.push(...S.circle(S.TAU*i/count,radius,tilt));
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    return {vao,count};
  }
  async function texture(file, unit) {
    const img = new Image();
    img.src = file;
    await img.decode();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function direction(yaw,pitch) {
    return [Math.cos(yaw)*Math.cos(pitch), Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch)];
  }
  function visitEarth() {
    const earth = S.pose(days).earth;
    const sunward = S.unit(S.scale(earth,-1));
    const offset = S.unit(S.add(sunward,[sunward[1]*0.9,-sunward[0]*0.9,0.38]));
    fly.position = S.add(earth,S.scale(offset,3.15));
    fly.yaw = Math.atan2(-offset[1],-offset[0]);
    fly.pitch = Math.asin(-offset[2]);
  }
  function switchView() {
    overview = !overview;
    if (!overview) visitEarth();
    canvas.focus({preventScroll:true});
  }
  const moveKeys = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight']);
  window.addEventListener('keydown',e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code==='KeyV' && !e.repeat) switchView();
    if (e.code==='KeyF' && !overview && !e.repeat) visitEarth();
    if (moveKeys.has(e.code)) keys.add(e.code);
  });
  window.addEventListener('keyup',e => keys.delete(e.code));
  window.addEventListener('blur',() => {keys.clear(); drag=null;});
  document.addEventListener('visibilitychange',() => {previous=null; keys.clear();});
  canvas.addEventListener('dblclick',switchView);
  canvas.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button!==0) return;
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX,e.clientY];
  });
  canvas.addEventListener('pointermove',e => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX-drag[0], dy = e.clientY-drag[1];
    drag = [e.clientX,e.clientY];
    const c = overview ? orbitCamera : fly;
    c.yaw -= dx*0.005;
    c.pitch = clamp(c.pitch+(overview?1:-1)*dy*0.005,-1.555,1.555);
  });
  canvas.addEventListener('lostpointercapture',() => {drag=null;});
  canvas.addEventListener('wheel',e => {
    e.preventDefault();
    const delta = clamp(e.deltaY * (e.deltaMode===1 ? 16 : e.deltaMode===2 ? canvas.clientHeight : 1),-240,240);
    if (overview) orbitCamera.zoom = clamp(orbitCamera.zoom*Math.exp(delta*0.001),0.45,4);
    else fly.position = S.add(fly.position,S.scale(direction(fly.yaw,fly.pitch),-delta*0.003));
  },{passive:false});

  function camera(dt,aspect) {
    let forward, right, eye;
    if (overview) {
      const c = orbitCamera, radial = direction(c.yaw,c.pitch);
      const extent = S.earthOrbit+S.moonOrbit+S.radius.moon;
      const fitWidth = Math.hypot(Math.cos(c.pitch),1/(0.91*aspect*Math.tan(halfFov)));
      const fitHeight = Math.cos(c.pitch)+Math.abs(Math.sin(c.pitch))/(0.79*Math.tan(halfFov));
      eye = S.scale(radial,(extent*Math.max(fitWidth,fitHeight)+1.2)*c.zoom);
      forward = S.scale(radial,-1);
      right = S.unit(S.cross(forward,[0,0,1]));
    } else {
      forward = direction(fly.yaw,fly.pitch);
      right = S.unit(S.cross(forward,[0,0,1]));
      const axis = (plus,minus) => Number(keys.has(plus))-Number(keys.has(minus));
      const walk = S.add(S.scale(forward,axis('KeyW','KeyS')),S.scale(right,axis('KeyD','KeyA')));
      walk[2] += axis('KeyE','KeyQ');
      const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
      fly.position = S.add(fly.position,S.scale(S.unit(walk),dt*(boost?10:1.25)));
      eye = fly.position;
    }
    const up = S.cross(right,forward);
    return {eye,forward,right,up,basis:[...right,...up,...forward],aspect};
  }

  async function start() {
    if (!gl) throw Error('此浏览器未启用 WebGL 2。请使用支持硬件加速的浏览器。');
    const sky = program(SKY.skyVertex,SKY.skyFragment);
    const surface = program(surfaceVertex,surfaceFragment);
    const orbit = program(orbitVertex,orbitFragment), glow = program(glowVertex,glowFragment);
    const sphere = sphereMesh(), earthRing = orbitMesh(S.earthOrbit,0);
    const moonRing = orbitMesh(S.moonOrbit,S.lunarInclination), empty = gl.createVertexArray();
    await Promise.all([texture('EarthTexture.jpg',0),texture('EarthNormTexture.png',1)]);
    const identity = S.frame(0,0);
    function useCamera(pass,c) {
      gl.useProgram(pass.p);
      gl.uniform3fv(pass.u.eye,c.eye);
      gl.uniformMatrix3fv(pass.u.camera,false,c.basis);
      gl.uniform2f(pass.u.lens,1/(c.aspect*Math.tan(halfFov)),1/Math.tan(halfFov));
    }
    function drawBody(id, center, frame, radius) {
      gl.uniform1i(surface.u.body,id);
      gl.uniform3fv(surface.u.center,center);
      gl.uniformMatrix3fv(surface.u.bodyFrame,false,frame);
      gl.uniform1f(surface.u.radius,radius);
      gl.drawElements(gl.TRIANGLES,sphere.count,gl.UNSIGNED_SHORT,0);
    }
    function drawRing(mesh,center,color) {
      gl.bindVertexArray(mesh.vao);
      gl.uniform3fv(orbit.u.center,center);
      gl.uniform4fv(orbit.u.color,color);
      gl.drawArrays(gl.LINE_LOOP,0,mesh.count);
    }
    function render(now) {
      const dt = previous===null ? 0 : (now-previous)/1000;
      previous = now;
      days += dt*daysPerSecond;
      const s = S.pose(days), dpr = Math.min(window.devicePixelRatio || 1,2);
      const w = Math.max(1,Math.round(canvas.clientWidth*dpr)), h = Math.max(1,Math.round(canvas.clientHeight*dpr));
      if (canvas.width!==w || canvas.height!==h) {canvas.width=w; canvas.height=h;}
      gl.viewport(0,0,w,h);
      const c = camera(Math.min(dt,0.1),w/h);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.useProgram(sky.p);
      gl.bindVertexArray(empty);
      gl.uniform3fv(sky.u.uCameraForward,c.forward);
      gl.uniform3fv(sky.u.uCameraRight,c.right);
      gl.uniform3fv(sky.u.uCameraUp,c.up);
      gl.uniform1f(sky.u.uAspect,c.aspect);
      gl.uniform1f(sky.u.uTanHalfFov,Math.tan(halfFov));
      gl.drawArrays(gl.TRIANGLES,0,3);
      useCamera(glow,c);
      gl.uniform1f(glow.u.radius,S.radius.sun);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      useCamera(surface,c);
      gl.bindVertexArray(sphere.vao);
      gl.uniform1i(surface.u.colorMap,0);
      gl.uniform1i(surface.u.normalMap,1);
      drawBody(0,S.origin,identity,S.radius.sun);
      drawBody(1,s.earth,s.earthFrame,S.radius.earth);
      drawBody(2,s.moon,s.moonFrame,S.radius.moon);
      if (overview) {
        useCamera(orbit,c);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        drawRing(earthRing,S.origin,[0.44,0.66,0.88,0.52]);
        drawRing(moonRing,s.earth,[0.81,0.78,0.68,0.56]);
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);
  }
  start().catch(err => {
    const message = document.querySelector('#error');
    message.textContent = location.protocol==='file:' ? '请双击同目录的 start.cmd 启动本地服务并载入贴图。' : '场景加载失败。'+err.message;
    message.hidden = false;
    console.error(err);
  });
})();
