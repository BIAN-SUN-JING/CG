/* 按需更新深度图，再依次绘制镜像视图、主视图和镜面矩形。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  const { camera, perspective, view, multiply, projectPoint } = lab.Math3D;

  class MirrorRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', {alpha:false, antialias:true, powerPreference:'high-performance'});
      if (!gl) throw Error('当前浏览器未能启用 WebGL 2。');
      this.gl = gl;
      this.width = this.height = 0;
      this.shadow = new lab.Shadows(gl, lab.Sky.sun);
      this.mirror = new lab.PlanarMirror(gl);
      this.scene = new lab.Scene(gl, () => { this.drawKey = null; });
      gl.bindVertexArray(null);
      gl.disable(gl.CULL_FACE);
    }

    resize() {
      const canvas = this.canvas;
      const cw = Math.max(1, canvas.clientWidth), ch = Math.max(1, canvas.clientHeight);
      const density = Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(2100000 / (cw*ch)));
      const w = Math.max(1, Math.round(cw*density)), h = Math.max(1, Math.round(ch*density));
      if (w === this.width && h === this.height) return;
      this.width = canvas.width = w;
      this.height = canvas.height = h;
      this.drawKey = null;
      this.mirror.resize(w, h);
    }

    drawWorld(cam, vp, model, reflected, highlight) {
      const gl = this.gl;
      gl.viewport(0, 0, this.width, this.height);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.scene.draw(cam, vp, model, this.shadow, this.width/this.height, reflected, highlight);
    }

    render(state) {
      const gl = this.gl;
      if (gl.isContextLost()) return;
      this.resize();
      this.lastState = state;
      const { eye, target, cube, highlight } = state;
      const model = this.scene.cube.modelMatrix(cube);
      const cubeKey = model.join(',');
      const key = [...eye, ...target, cubeKey, Boolean(highlight)].join(',');
      if (key === this.drawKey) return;
      this.drawKey = key;

      // 太阳和镜面固定，相机移动时可以复用上一次的阴影贴图。
      if (cubeKey !== this.shadowKey) {
        this.shadow.render(this.mirror.mesh, this.scene.cube.mesh, model);
        this.shadowKey = cubeKey;
      }
      const main = camera(eye, target);
      const projection = perspective(this.width / this.height);
      const virtual = this.mirror.beginReflection(main);
      this.drawWorld(virtual, multiply(projection, view(virtual)), model, true, false);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.mainVP = multiply(projection, view(main));
      this.drawWorld(main, this.mainVP, model, false, highlight);
      this.mirror.draw(this.mainVP);
      gl.bindVertexArray(null);
    }

    project(point) {
      return projectPoint(this.mainVP, point, this.canvas.clientWidth, this.canvas.clientHeight);
    }
  }

  window.MirrorRenderer = MirrorRenderer;
})();
