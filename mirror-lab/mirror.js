(() => {
  'use strict';

  const lab = window.MirrorLab;
  const { compile, mesh, quad, vertex, colorTexture, draw } = lab.GL;
  const { reflectZ } = lab.Math3D;
  const reflectionUnit = 4;

  const mirrorVertex = `#version 300 es
    layout(location=0) in vec3 position;
    uniform mat4 vp;
    void main() {
      gl_Position = vp * vec4(position, 1.0);
    }`;

  const mirrorFragment = `#version 300 es
    precision highp float;
    out vec4 frag;
    uniform vec2 size;
    uniform sampler2D reflection;
    void main() {
      vec3 color = gl_FrontFacing ? .87 * texture(reflection, gl_FragCoord.xy / size).rgb : vec3(.50);
      frag = vec4(color, 1.0);
    }`;

  function makePlane(gl) {
    const vertices = [];
    const front = [0, 0, 1];
    const [left, bottom, z] = lab.Config.MIRROR_MIN;
    const [right, top] = lab.Config.MIRROR_MAX;
    quad(vertices,
      vertex([left,bottom,z], front), vertex([right,bottom,z], front),
      vertex([right,top,z], front), vertex([left,top,z], front)
    );
    return mesh(gl, vertices);
  }

  class PlanarMirror {
    constructor(gl) {
      this.gl = gl;
      this.shader = compile(gl, mirrorVertex, mirrorFragment);
      this.mesh = makePlane(gl);
      this.fbo = gl.createFramebuffer();
      this.depth = gl.createRenderbuffer();
      this.texture = colorTexture(gl, 1, 1);
      this.width = 0;
      this.height = 0;
    }

    resize(width, height) {
      if (this.width === width && this.height === height) return;
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + reflectionUnit);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error('无法初始化镜面反射。');
      this.width = width;
      this.height = height;
    }

    beginReflection(mainCamera) {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
      // 连同右方向一起反射，镜中图像可以正确表现左右手性变化。
      return {
        eye: reflectZ(mainCamera.eye),
        right: reflectZ(mainCamera.right),
        up: reflectZ(mainCamera.up),
        forward: reflectZ(mainCamera.forward)
      };
    }

    // 在主画面上绘制矩形。片元坐标与反射帧缓冲使用相同的像素尺寸。
    draw(mainVP) {
      const gl = this.gl;
      const { program, u } = this.shader;
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0 + reflectionUnit);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.uniform1i(u.reflection, reflectionUnit);
      gl.uniformMatrix4fv(u.vp, false, mainVP);
      gl.uniform2f(u.size, this.width, this.height);
      draw(gl, this.mesh);
    }
  }

  lab.PlanarMirror = PlanarMirror;
})();
