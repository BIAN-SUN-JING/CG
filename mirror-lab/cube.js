/* 三阶魔方网格、六面图集、模型变换和准心选中轮廓。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  const { mesh, quad, vertex, loadPhoto, bindTexture, draw } = lab.GL;
  const { HALF } = lab.Config;
  const { dot, norm } = lab.Math3D;
  const surfaceGLSL = `
    vec3 cubeColor(vec3 N, vec3 V, vec3 H, float light, float vis) {
      vec3 base=vec3(.045,.052,.051);
      if(part>=0){
        vec2 cell=vec2(float(part%3),float(part/3));
        vec2 atlasUV=(cell+clamp(vec2(tex.x,1.-tex.y),.002,.998))/vec2(3.,2.);
        base=texture(atlas,atlasUV).rgb;
      }
      float facing=max(0.,dot(N,V));
      float sky=.78+.16*N.y+.045*N.x;
      vec3 result=base*(sky+light*vis*.45)+vec3(.035,.044,.053)*pow(1.-facing,3.);
      result+=vec3(1.,.94,.78)*pow(max(0.,dot(N,H)),68.)*.24*vis;
      return result;
    }`;

  // Each local cube face has a consistent photo orientation and its own atlas tile.
  const faces=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],
    [[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],
    [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];

  function block(vertices,center,half,kind,radius,cubePart=false) {
    for(let k=0;k<faces.length;k++){
      const [out,u,v]=faces[k], du=dot(half,u.map(Math.abs)), dv=dot(half,v.map(Math.abs));
      const us=[-du,-du+radius,du-radius,du], vs=[-dv,-dv+radius,dv-radius,dv];
      const photo=cubePart && dot(center,out)>.44 ? k : -1;
      const row=[];
      for(const y of vs) for(const x of us){
        const p=out.map((n,i)=>n*half[i]+u[i]*x+v[i]*y);
        const closest=p.map((a,i)=>Math.max(-half[i]+radius,Math.min(half[i]-radius,a)));
        const normal=norm(p.map((a,i)=>a-closest[i]));
        const pos=closest.map((a,i)=>a+center[i]+normal[i]*radius);
        const uv=[.5+dot(pos,u)/(2*HALF),.5+dot(pos,v)/(2*HALF)];
        row.push(vertex(pos,normal,uv,cubePart?photo:kind));
      }
      for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
        const n=i*4+j; quad(vertices,row[n],row[n+1],row[n+5],row[n+4]);
      }
    }
  }

  function makeCube(gl){
    const verts=[];
    for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++){
      if(x||y||z) block(verts,[x*.45,y*.45,z*.45],[.224,.224,.224],0,.025,true);
    }
    return mesh(gl,verts);
  }

  class Cube {
    constructor(gl, refresh) {
      this.gl = gl;
      this.mesh = makeCube(gl);
      const outer = [];
      block(outer, [0,0,0], [HALF,HALF,HALF], 0, .033);
      this.outlineMesh = mesh(gl, outer);
      this.atlas = loadPhoto(gl, window.MIRROR_TEXTURES?.cube || 'assets/cube-atlas.jpg',
        [210,75,45], false, refresh);
    }

    modelMatrix({ x, z, centerY, rotation = lab.Math3D.IDENTITY }) {
      const model = new Float32Array(rotation);
      model[12] = x;
      model[13] = centerY ?? HALF * (Math.abs(rotation[1]) + Math.abs(rotation[5]) + Math.abs(rotation[9]));
      model[14] = z;
      return model;
    }

    draw(u, model, eye, highlight) {
      const gl = this.gl;
      bindTexture(gl, 1, this.atlas);
      gl.uniform1i(u.atlas, 1);
      gl.uniform1i(u.material, 1);
      if (highlight) {
        const enlarged = new Float32Array(model);
        const distance = Math.hypot(eye[0]-model[12], eye[1]-model[13], eye[2]-model[14]);
        const width = lab.Math3D.clamp(.0032 * distance, .022, .055);
        for (let i=0; i<12; i++) enlarged[i] *= 1 + width / HALF;
        gl.uniformMatrix4fv(u.model, false, enlarged);
        gl.uniform1f(u.outline, 1);
        gl.depthMask(false);
        draw(gl, this.outlineMesh);
        gl.depthMask(true);
        gl.uniform1f(u.outline, 0);
      }
      gl.uniformMatrix4fv(u.model, false, model);
      draw(gl, this.mesh);
    }
  }

  Cube.surfaceGLSL = surfaceGLSL;
  lab.Cube = Cube;
})();
