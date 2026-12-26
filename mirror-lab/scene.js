/* 为主相机和镜像相机复用同一套材质、光照与遮挡计算。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  const { compile, bindTexture } = lab.GL;
  const { Ground, Cube, Shadows, Sky } = lab;
  const meshVert = `#version 300 es
  layout(location=0) in vec3 position; layout(location=1) in vec3 normal;
  layout(location=2) in vec2 uv; layout(location=3) in float face;
  uniform mat4 model,vp,lightVP;
  out vec3 world,n,lightPos; out vec2 tex; flat out int part;
  void main(){
    vec4 p=model*vec4(position,1.); world=p.xyz; n=mat3(model)*normal; tex=uv; part=int(round(face));
    lightPos=(lightVP*p).xyz*.5+.5; gl_Position=vp*p;
  }`;

  const sceneFrag = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 world,n,lightPos; in vec2 tex; flat in int part; out vec4 frag;
  uniform sampler2D grass,atlas,digits; uniform sampler2DShadow depthMap;
  uniform vec3 eye,sun,cubeCenter; uniform int material,clipScene; uniform float outline;
  ${Ground.surfaceGLSL}
  ${Cube.surfaceGLSL}
  ${Shadows.samplingGLSL}
  void main(){
    if(clipScene==1 && world.z<.003) discard;
    if(outline>.5){frag=vec4(.09,.48,1.,1.);return;}
    vec3 N=normalize(n), V=normalize(eye-world), H=normalize(V+sun);
    float vis=shadow(N), light=max(0.,dot(N,sun));
    vec3 result;
    if(material==0){
      result=numberedFloor(world.xz)*mix(vec3(.51,.55,.56),vec3(1.),vis);
    } else {
      result=cubeColor(N,V,H,light,vis);
    }
    frag=vec4(result,1.);
  }`;

  class Scene {
    constructor(gl, refresh) {
      this.gl = gl;
      this.shader = compile(gl, meshVert, sceneFrag);
      this.sky = new Sky(gl, lab.Config.FAR_GROUND);
      this.ground = new Ground(gl, refresh);
      this.cube = new Cube(gl, refresh);
    }

    draw(cam, vp, model, shadow, aspect, reflected, highlight) {
      const gl = this.gl;
      this.sky.draw(cam, aspect);
      const {program, u} = this.shader;
      gl.useProgram(program);
      bindTexture(gl, 2, shadow.map);
      gl.uniform1i(u.depthMap, 2);
      gl.uniformMatrix4fv(u.vp, false, vp);
      gl.uniformMatrix4fv(u.lightVP, false, shadow.lightVP);
      gl.uniform3fv(u.eye, cam.eye);
      gl.uniform3fv(u.sun, Sky.sun);
      gl.uniform3f(u.cubeCenter, model[12], model[13], model[14]);
      gl.uniform1i(u.clipScene, reflected ? 1 : 0);
      gl.uniform1f(u.outline, 0);
      this.ground.draw(u);
      this.cube.draw(u, model, cam.eye, highlight && !reflected);
    }
  }

  lab.Scene = Scene;
})();
