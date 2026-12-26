// 场景使用米作为长度单位。普通脚本共享此命名空间，直接打开本地 HTML 也能运行。
window.MirrorLab = {
  Config: Object.freeze({
    HALF: 0.675,
    INITIAL: Object.freeze({ x: -1.45, z: 2.30, centerY: 1.275 }),
    MIRROR_MIN: Object.freeze([-2.9, 0.40, 0]),
    MIRROR_MAX: Object.freeze([2.9, 3.85, 0]),
    PLACEMENT: Object.freeze({ minX: -4, maxX: 4, minZ: 1.05, maxZ: 5.2 }),
    FAR_GROUND: 'vec3(.65,.69,.52)'
  })
};
