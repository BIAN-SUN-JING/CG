(() => {
  'use strict';

  const lab = window.MirrorLab;
  const { compile, draw } = lab.GL;
  const { camera, view, multiply, orthographic, IDENTITY } = lab.Math3D;
  const resolution = 1536;

  const shadowVertex = `#version 300 es
    layout(location=0) in vec3 position;
    uniform mat4 vp, model;
    void main() {
      gl_Position = vp * model * vec4(position, 1.0);
    }`;
  const shadowFragment = `#version 300 es
    precision mediump float;
    void main() {}`;

  // 场景着色器插入这段函数，对日光深度图进行八点 PCF 采样。
  const samplingGLSL = `
    float shadow(vec3 N) {
      if (any(lessThan(lightPos, vec3(0.0))) || any(greaterThan(lightPos, vec3(1.0)))) return 1.0;
      float bias = max(.00012, .00055 * (1.0 - max(0.0, dot(N,sun))));
      float radius = mix(1.1, 2.9, clamp(length(world.xz-cubeCenter.xz)*.28, 0.0, 1.0)) / ${resolution}.0;
      float sum = 0.0;
      for (int i=0; i<8; i++) {
        float angle = float(i)*2.39996;
        vec2 tap = vec2(cos(angle),sin(angle)) * sqrt((float(i)+.5)/8.0) * radius;
        sum += texture(depthMap, vec3(lightPos.xy+tap, lightPos.z-bias));
      }
      return sum * .125;
    }`;

  function makeLightVP(sun) {
    // 平行日光使用正交投影，采样和绘制两端使用同一个 lightVP。
    const lightCamera = camera(sun.map(v => v*32), [0,0,0]);
    return multiply(orthographic(18, .3, 67), view(lightCamera));
  }

  class Shadows {
    constructor(gl, sun) {
      this.gl = gl;
      this.shader = compile(gl, shadowVertex, shadowFragment);
      this.lightVP = makeLightVP(sun);
      this.map = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.map);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, resolution, resolution, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error('无法初始化日光阴影。');
    }

    render(mirrorMesh, cubeMesh, cubeModel) {
      const gl = this.gl;
      const { program, u } = this.shader;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, resolution, resolution);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(u.vp, false, this.lightVP);

      gl.uniformMatrix4fv(u.model, false, IDENTITY);
      draw(gl, mirrorMesh);
      gl.uniformMatrix4fv(u.model, false, cubeModel);
      draw(gl, cubeMesh);
    }
  }

  Shadows.samplingGLSL = samplingGLSL;
  lab.Shadows = Shadows;
})();
