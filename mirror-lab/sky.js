(() => {
  'use strict';

  const lab = window.MirrorLab;
  const { compile } = lab.GL;
  const { norm, TAN_FOV } = lab.Math3D;

  const screenVertex = `#version 300 es
    out vec2 screen;
    void main() {
      screen = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
      gl_Position = vec4(screen, 1.0, 1.0);
    }`;

  function skyFragment(farGroundColor) {
    return `#version 300 es
      precision highp float;
      in vec2 screen;
      out vec4 frag;
      uniform vec3 right, up, forward, sun;
      uniform vec2 frustum;
      void main() {
        vec3 ray = normalize(forward + right * screen.x * frustum.x + up * screen.y * frustum.y);
        vec3 base = ray.y < 0.0 ? ${farGroundColor} : vec3(.73,.85,.94);
        float distanceToSun = length(ray - sun);
        float edge = max(fwidth(distanceToSun), .00001);
        float disk = 1.0 - smoothstep(.012 - edge*.5, .012 + edge*.5, distanceToSun);
        frag = vec4(mix(base, vec3(1.0,.98,.85), disk), 1.0);
      }`;
  }

  class Sky {
    constructor(gl, farGroundColor) {
      this.gl = gl;
      this.shader = compile(gl, screenVertex, skyFragment(farGroundColor));
    }

    // 每个视角用自己的相机基向量还原世界方向，共享同一个太阳位置。
    draw(camera, aspect) {
      const gl = this.gl;
      const { program, u } = this.shader;
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(program);
      gl.uniform3fv(u.sun, Sky.sun);
      gl.uniform3fv(u.right, camera.right);
      gl.uniform3fv(u.up, camera.up);
      gl.uniform3fv(u.forward, camera.forward);
      gl.uniform2f(u.frustum, aspect * TAN_FOV, TAN_FOV);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
    }
  }

  Sky.sun = Object.freeze(norm([-.615, .29, -.725]));
  lab.Sky = Sky;
})();
