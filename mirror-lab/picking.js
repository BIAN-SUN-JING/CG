/* 从屏幕点击生成世界射线，比较镜面、魔方和地面的交点距离。 */
(() => {
  'use strict';

  const {Math3D, Config} = window.MirrorLab;
  const {dot, add, sub, scale, norm, TAN_FOV} = Math3D;
  const {HALF, MIRROR_MIN, MIRROR_MAX} = Config;
  const localMin = [-HALF, -HALF, -HALF];
  const localMax = [HALF, HALF, HALF];

  function rayFromCanvas(x, y, rect, {forward,right,up}) {
    if (!rect.width || !rect.height) return null;
    const nx = 2*(x-rect.left)/rect.width - 1;
    const ny = 1 - 2*(y-rect.top)/rect.height;
    return norm(add(add(forward, scale(right,nx*(rect.width/rect.height)*TAN_FOV)),
                    scale(up,ny*TAN_FOV)));
  }

  // 逐轴求射线进入和离开包围盒的区间，再取区间交集。
  function boxHit(origin, direction, min, max) {
    let near = 0, far = Infinity;
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(direction[axis]) < 1e-8) {
        if (origin[axis] < min[axis] || origin[axis] > max[axis]) return Infinity;
      } else {
        const a = (min[axis] - origin[axis]) / direction[axis];
        const b = (max[axis] - origin[axis]) / direction[axis];
        near = Math.max(near, Math.min(a,b));
        far = Math.min(far, Math.max(a,b));
        if (far < near) return Infinity;
      }
    }
    return near;
  }

  function cubeHit(origin, direction, cube) {
    // 旋转矩阵的转置是它的逆。射线转入魔方局部坐标后，与固定包围盒做相交检测。
    const r = cube.rotation;
    const local = p => [0,4,8].map(i => dot(p, [r[i],r[i+1],r[i+2]]));
    const offset = sub(origin, [cube.x,cube.centerY,cube.z]);
    return boxHit(local(offset), local(direction), localMin, localMax);
  }

  function hitsVisibleCube(origin, direction, cube) {
    const mirrorDistance = boxHit(origin, direction, MIRROR_MIN, MIRROR_MAX);
    return cubeHit(origin, direction, cube) < mirrorDistance;
  }

  function groundPoint(origin, direction, cube) {
    if (direction[1] >= -1e-8) return null;
    const distance = -origin[1] / direction[1];
    if (distance > boxHit(origin, direction, MIRROR_MIN, MIRROR_MAX) ||
        distance > cubeHit(origin, direction, cube)) return null;
    return {x: origin[0] + distance*direction[0], z: origin[2] + distance*direction[2]};
  }

  window.MirrorLab.Picking = {rayFromCanvas, boxHit, cubeHit, hitsVisibleCube, groundPoint};
})();
