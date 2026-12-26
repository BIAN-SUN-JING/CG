/* 管理布置与观察两种模式，共用同一份相机和魔方状态。 */
(() => {
  'use strict';

  const {Config, Math3D, Picking} = window.MirrorLab;
  const {HALF, INITIAL, MIRROR_MIN, MIRROR_MAX, PLACEMENT} = Config;
  const {
    TAN_FOV, clamp, dot, add, sub, scale, norm, cameraAxes,
    axisAngle, multiplyRotation, rotationMatrix
  } = Math3D;
  const MOVEMENT_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'
  ]);

  class MirrorControls {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.callbacks = callbacks;
      this.mode = 'setup';
      this.keys = new Set();
      this.touches = new Map();
      this.mouseButton = null;
      this.dragging = false;
      this.highlight = false;
      this._q = axisAngle([0,1,0], 0.12);
      this.cube = { ...INITIAL, rotation: rotationMatrix(this._q) };
      this._aspect = 0;
      this._fitSetup();
      this._events = new AbortController();
      const on = (target, name, fn) => target.addEventListener(name, fn.bind(this), {
        signal: this._events.signal, passive: false
      });
      on(canvas, 'pointerdown', this._pointerDown);
      on(document, 'pointermove', this._pointerMove);
      on(document, 'mousemove', this._lockedMouseMove);
      on(document, 'pointerup', this._pointerUp);
      on(document, 'pointercancel', this._pointerUp);
      on(canvas, 'contextmenu', e => e.preventDefault());
      on(document, 'keydown', this._key);
      on(document, 'keyup', this._key);
      on(document, 'pointerlockchange', this._lockChanged);
      on(window, 'blur', this._clearInput);
      on(document, 'visibilitychange', () => {
        if (document.hidden) this._clearInput();
      });
    }

    get locked() { return document.pointerLockElement === this.canvas; }

    get view() {
      return { eye: this.eye, target: add(this.eye, this._axes().forward),
        cube: this.cube, highlight: this.highlight, mode: this.mode,
        dragging: this.dragging, locked: this.locked };
    }

    get _center() {
      return [this.cube.x, this.cube.centerY, this.cube.z];
    }

    _axes() {
      return cameraAxes(this.yaw, this.pitch);
    }

    _lookAt(point) {
      const d = norm(sub(point, this.eye));
      this.yaw = Math.atan2(d[0], -d[2]);
      this.pitch = Math.asin(clamp(d[1], -1, 1));
    }

    _fitSetup(snap = true) {
      this._aspect = (this.canvas.clientWidth || 1) / (this.canvas.clientHeight || 1);
      const focus = [-0.13, 1.48, 0.68];
      const cameraOffset = [4.33,1.37,7.55];
      const lastEye = this.eye;
      this.eye = add(focus, cameraOffset);
      this._lookAt(focus);
      const {right,up,forward} = this._axes();
      const points = [];
      for (const x of [MIRROR_MIN[0],MIRROR_MAX[0]]) {
        for (const y of [MIRROR_MIN[1],MIRROR_MAX[1]]) points.push([x,y,0]);
      }
      const r = this.cube.rotation, center = this._center;
      for (const x of [-HALF,HALF]) for (const y of [-HALF,HALF]) for (const z of [-HALF,HALF]) {
        points.push(center.map((v,i) => v + r[i]*x + r[4+i]*y + r[8+i]*z));
      }
      // 将各角点裁剪约束求交，得到能同时放下镜面、魔方和标签的取景距离。
      const sx = 0.88*TAN_FOV*this._aspect, top = 0.78*TAN_FOV, bottom = 0.88*TAN_FOV;
      let left = -Infinity, rightLimit = Infinity, low = -Infinity, high = Infinity;
      for (const point of points) {
        const offset = sub(point, focus);
        const depth = dot(offset,forward), x = dot(offset,right), y = dot(offset,up);
        left = Math.max(left, x - sx*depth);
        rightLimit = Math.min(rightLimit, x + sx*depth);
        low = Math.max(low, y - top*depth);
        high = Math.min(high, y + bottom*depth);
      }
      const baseline = Math.hypot(...cameraOffset) * Math.max(1, 1.16/this._aspect);
      const distance = Math.max(baseline, (left-rightLimit)/(2*sx), (low-high)/(top+bottom));
      const panX = clamp(0, left-sx*distance, rightLimit+sx*distance);
      const panY = clamp(0, low-top*distance, high+bottom*distance);
      this._setupGoal = add(add(add(focus, scale(forward,-distance)), scale(right,panX)), scale(up,panY));
      this.eye = snap || !lastEye ? this._setupGoal : lastEye;
    }

    _aimHitsCube() {
      return Picking.hitsVisibleCube(this.eye, this._axes().forward, this.cube);
    }

    _refresh() {
      this.highlight = this.mode === 'observe' && (this.dragging || this._aimHitsCube());
      this.callbacks.onChange?.(this.view);
    }

    setCubePosition(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z) ||
          x < PLACEMENT.minX || x > PLACEMENT.maxX ||
          z < PLACEMENT.minZ || z > PLACEMENT.maxZ) return false;
      const r = this.cube.rotation;
      const depth = HALF * (Math.abs(r[2]) + Math.abs(r[6]) + Math.abs(r[10]));
      this.cube.x = x;
      this.cube.z = Math.max(z, depth + MIRROR_MAX[2] + 0.01);
      if (this.mode === 'setup') this._fitSetup(false);
      this.callbacks.onPlace?.({ x: this.cube.x, z: this.cube.z });
      this._refresh();
      return true;
    }

    resetPlacement() {
      this._q = axisAngle([0,1,0], 0.12);
      this.cube.rotation = rotationMatrix(this._q);
      this.setCubePosition(INITIAL.x, INITIAL.z);
    }

    aimAtCube() {
      this._lookAt(this._center);
      this._refresh();
    }

    requestLook() {
      if (this.mode !== 'observe' || this.locked || !this.canvas.requestPointerLock) return;
      // 部分浏览器限制锁鼠，仍可使用按键拖动环视。
      try { this.canvas.requestPointerLock()?.catch(() => {}); } catch { /* 保留拖动交互 */ }
    }

    setMode(mode) {
      if (mode !== 'observe' && mode !== 'setup') return;
      if (mode === this.mode) return;
      this._clearInput();
      this.mode = mode;
      if (mode === 'observe') {
        this._lookAt(this._center);
        this.canvas.focus({ preventScroll: true });
        if (!window.matchMedia('(pointer: coarse)').matches) this.requestLook();
      } else {
        if (this.locked) document.exitPointerLock();
        this._fitSetup();
      }
      this.callbacks.onMode?.(mode);
      this._refresh();
    }

    _pickGround(x, y) {
      const ray = Picking.rayFromCanvas(x, y, this.canvas.getBoundingClientRect(), this._axes());
      if (!ray) return;
      const point = Picking.groundPoint(this.eye, ray, this.cube);
      if (point) this.setCubePosition(point.x, point.z);
    }

    _clearInput() {
      this.keys.clear();
      this.touches.clear();
      this.mouseButton = null;
      this.tap = null;
      this.dragging = false;
      this._refresh();
    }

    _lockChanged() {
      if (!this.locked) this._clearInput();
      if (this.locked && this.mode !== 'observe') document.exitPointerLock();
      this.callbacks.onPointerLock?.(this.locked);
      this._refresh();
    }

    _capture(id) {
      if (!this.locked) {
        try { this.canvas.setPointerCapture(id); } catch { /* 可继续通过文档事件跟踪指针 */ }
      }
    }

    _pointerDown(e) {
      if (e.button !== 0 && e.button !== 2) return;
      // 锁鼠状态使用 mousemove，因此保留鼠标指针的原生兼容事件。
      if (e.pointerType !== 'mouse') e.preventDefault();
      this._capture(e.pointerId);
      if (this.mode === 'setup') {
        if (e.button === 0) this.tap = {id:e.pointerId, x:e.clientX, y:e.clientY};
        return;
      }
      this.canvas.focus({ preventScroll: true });
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, [e.clientX,e.clientY]);
        this.dragging = this.touches.size === 1 && this._aimHitsCube();
      } else {
        this.mouseButton = e.button;
        this.dragging = e.button === 0 && this._aimHitsCube();
        if (e.pointerType === 'mouse') this.requestLook();
      }
      this._refresh();
    }

    _pointerUp(e) {
      if (this.mode === 'setup') {
        if (this.tap?.id === e.pointerId) {
          if (e.type === 'pointerup' &&
              Math.hypot(e.clientX-this.tap.x, e.clientY-this.tap.y) < 6) {
            this._pickGround(e.clientX,e.clientY);
          }
          this.tap = null;
        }
        return;
      }
      if (e.pointerType === 'touch') this.touches.delete(e.pointerId);
      else this.mouseButton = null;
      this.dragging = false;
      this._refresh();
    }

    _look(dx,dy) {
      this.yaw += dx * 0.0026;
      this.pitch = clamp(this.pitch - dy*0.0026, -1.545, 1.545);
    }

    _rotate(dx,dy) {
      const {right,up} = this._axes();
      // 在相机的上、右两个轴上合成拖动旋转，并归一化以抑制累计误差。
      const change = multiplyRotation(axisAngle(up, dx*0.009), axisAngle(right, dy*0.009));
      this._q = norm(multiplyRotation(change, this._q));
      this.cube.rotation = rotationMatrix(this._q);
      const r = this.cube.rotation;
      const depth = HALF * (Math.abs(r[2]) + Math.abs(r[6]) + Math.abs(r[10]));
      if (this.cube.z < depth + MIRROR_MAX[2] + 0.01) {
        this.setCubePosition(this.cube.x, depth + MIRROR_MAX[2] + 0.01);
      }
    }

    _lockedMouseMove(e) {
      if (this.locked) this._mouseMove(e);
    }

    _pointerMove(e) {
      if (e.pointerType === 'touch') this._touchMove(e);
      else if (!this.locked) this._mouseMove(e);
    }

    _mouseMove(e) {
      if (this.mode !== 'observe' || (!this.locked && this.mouseButton === null)) return;
      if (this.dragging) this._rotate(e.movementX || 0,e.movementY || 0);
      else this._look(e.movementX || 0,e.movementY || 0);
      this._refresh();
    }

    _touchMove(e) {
      const last = this.touches.get(e.pointerId);
      if (this.mode !== 'observe' || !last) return;
      e.preventDefault();
      const next = [e.clientX,e.clientY];
      const dx = next[0]-last[0], dy = next[1]-last[1];
      if (this.touches.size === 1) {
        if (this.dragging) this._rotate(dx,dy);
        else this._look(dx,dy);
      } else {
        const other = [...this.touches].find(([id]) => id !== e.pointerId)[1];
        const distance = p => Math.hypot(p[0]-other[0],p[1]-other[1]);
        this._look(dx/2,dy/2);
        this._move(0, (distance(next)-distance(last))*0.023, 0);
      }
      this.touches.set(e.pointerId, next);
      this._refresh();
    }

    _key(e) {
      if (this.mode !== 'observe') return;
      if (e.code === 'Escape' && e.type === 'keydown') {
        if (this.locked) document.exitPointerLock();
        this._clearInput();
        return;
      }
      if (!MOVEMENT_KEYS.has(e.code) || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.type === 'keyup') this.keys.delete(e.code);
      else {
        if (e.target?.closest?.('input,select,textarea,[contenteditable="true"]')) return;
        this.keys.add(e.code);
      }
      e.preventDefault();
    }

    setMotion(code, pressed) {
      if (!MOVEMENT_KEYS.has(code)) return;
      if (!pressed) this.keys.delete(code);
      else if (this.mode === 'observe') this.keys.add(code);
    }

    _move(strafe, forward, up) {
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      this.eye = [
        clamp(this.eye[0]+strafe*cy+forward*sy,-75,75),
        clamp(this.eye[1]+up,0.22,36),
        clamp(this.eye[2]+strafe*sy-forward*cy,-75,75)
      ];
    }

    update(dtSeconds) {
      if (this.mode === 'setup') {
        const aspect = (this.canvas.clientWidth || 1) / (this.canvas.clientHeight || 1);
        if (Math.abs(aspect - this._aspect) > 0.001) this._fitSetup();
        const delta = sub(this._setupGoal, this.eye);
        if (Math.hypot(...delta) > 0.0001) {
          const t = 1 - Math.exp(-12 * clamp(Number(dtSeconds) || 0, 0, 0.09));
          this.eye = add(this.eye, scale(delta, t));
        }
      } else if (this.keys.size) {
        const dt = clamp(Number(dtSeconds) || 0, 0, 0.09);
        const key = name => Number(this.keys.has(name));
        const delta = [key('KeyD')-key('KeyA'), key('KeyW')-key('KeyS'), key('KeyE')-key('KeyQ')];
        const step = dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 7 : 3);
        const move = scale(norm(delta), step);
        this._move(...move);
        this.yaw += (key('ArrowRight')-key('ArrowLeft')) * dt * 1.35;
        this.pitch = clamp(this.pitch + (key('ArrowUp')-key('ArrowDown'))*dt*1.35,-1.545,1.545);
        this._refresh();
      }
      return this.view;
    }

    destroy() {
      this._events.abort();
      if (this.locked) document.exitPointerLock();
      this._clearInput();
    }
  }

  window.MirrorControls = MirrorControls;
})();
