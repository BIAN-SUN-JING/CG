/* 右手坐标系，矩阵采用 WebGL 的列主序，四元数按 [x, y, z, w] 排列。 */
(() => {
  'use strict';

  const lab = window.MirrorLab ||= {};
  const TAN_FOV = Math.tan(Math.PI / 8);
  const IDENTITY = new Float32Array([
    1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1
  ]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [
    a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]
  ];
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const scale = (a, s) => a.map(v => v * s);
  const reflectZ = v => [v[0], v[1], -v[2]];

  function norm(v) {
    const length = Math.hypot(...v) || 1;
    return v.map(x => x / length);
  }

  function axisAngle(axis, angle) {
    const s = Math.sin(angle / 2);
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
  }

  function multiplyRotation([a,b,c,d], [x,y,z,w]) {
    return [
      d*x+a*w+b*z-c*y, d*y-a*z+b*w+c*x,
      d*z+a*y-b*x+c*w, d*w-a*x-b*y-c*z
    ];
  }

  function rotationMatrix([x,y,z,w]) {
    return [
      1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0,
      2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0,
      2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0,
      0, 0, 0, 1
    ];
  }

  function multiply(a, b) {
    const result = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
      const i = column * 4;
      for (let row = 0; row < 4; row++) {
        result[i+row] = a[row]*b[i] + a[4+row]*b[i+1]
                      + a[8+row]*b[i+2] + a[12+row]*b[i+3];
      }
    }
    return result;
  }

  function cameraAxes(yaw, pitch) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    return { forward: [sy*cp, sp, -cy*cp], right: [cy,0,sy], up: [-sy*sp,cp,cy*sp] };
  }

  function camera(eye, target) {
    const forward = norm(sub(target,eye));
    // 仰视或俯视时改用 Z 轴计算相机右向，避免叉积退化。
    const right = norm(cross(forward, Math.abs(forward[1]) > .99999 ? [0,0,1] : [0,1,0]));
    return {eye, forward, right, up: cross(right,forward)};
  }

  function view({eye, forward:f, right:r, up:u}) {
    return new Float32Array([
      r[0],u[0],-f[0],0, r[1],u[1],-f[1],0, r[2],u[2],-f[2],0,
      -dot(r,eye), -dot(u,eye), dot(f,eye), 1
    ]);
  }

  function perspective(aspect) {
    const near = .045, far = 450, s = 1 / TAN_FOV;
    return new Float32Array([
      s/aspect,0,0,0, 0,s,0,0, 0,0,(far+near)/(near-far),-1, 0,0,2*far*near/(near-far),0
    ]);
  }

  function orthographic(extent, near, far) {
    return new Float32Array([
      1/extent,0,0,0, 0,1/extent,0,0, 0,0,-2/(far-near),0, 0,0,-(far+near)/(far-near),1
    ]);
  }

  function projectPoint(matrix, [x,y,z], width, height) {
    if (!matrix) return {x:0, y:0, visible:false};
    const m = matrix;
    const w = m[3]*x + m[7]*y + m[11]*z + m[15];
    const nx = (m[0]*x + m[4]*y + m[8]*z + m[12])/w;
    const ny = (m[1]*x + m[5]*y + m[9]*z + m[13])/w;
    return {
      x: (nx+1)*.5*width, y: (1-ny)*.5*height,
      visible: w > .045 && Math.abs(nx) <= 1 && Math.abs(ny) <= 1
    };
  }

  lab.Math3D = {
    IDENTITY, TAN_FOV, clamp, dot, cross, add, sub, scale, norm, reflectZ,
    axisAngle, multiplyRotation, rotationMatrix, multiply, cameraAxes,
    camera, view, perspective, orthographic, projectPoint
  };
})();
