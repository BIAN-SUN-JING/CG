/* 地面、无规律采样和连续编号。镜像与主视图共用世界坐标。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  const { mesh, quad, vertex, loadPhoto, bindTexture, draw } = lab.GL;
  const farGroundColor = lab.Config.FAR_GROUND;
  const surfaceGLSL = `
  vec3 grassSeed(vec2 site){
    vec3 p=fract(vec3(site.xyx+vec3(7.1,19.3,11.7))*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
  }
  float meadowNoise(vec2 p){
    vec2 cell=floor(p), t=fract(p);
    t=t*t*(3.-2.*t);
    return mix(mix(grassSeed(cell).x,grassSeed(cell+vec2(1,0)).x,t.x),
               mix(grassSeed(cell+vec2(0,1)).x,grassSeed(cell+vec2(1)).x,t.x),t.y);
  }
  vec3 sampleGrassPatch(vec2 site,vec2 uv,vec2 dx,vec2 dy){
    vec3 seed=grassSeed(site);
    float angle=6.2831853*seed.z;
    float c=cos(angle),s=sin(angle);
    mat2 transform=mat2(c,s,-s,c)*mix(.90,1.12,fract(13.7*seed.y));
    // Derivatives belong to the continuous UVs, not the jump between random offsets.
    return textureGrad(grass,transform*uv+seed.xy,transform*dx,transform*dy).rgb;
  }
  vec3 meadowColor(vec2 ground){
    vec2 uv=ground/2.85, dx=dFdx(uv), dy=dFdy(uv);
    // Three neighboring patches overlap on a triangular lattice fixed to the ground.
    vec2 grid=vec2(ground.x-.5773503*ground.y,1.1547005*ground.y)/2.15;
    vec2 cell=floor(grid), f=fract(grid);
    bool lower=f.x+f.y<1.;
    vec2 tip=lower?cell:cell+vec2(1);
    vec3 w=lower?vec3(1.-f.x-f.y,f.x,f.y):vec3(f.x+f.y-1.,1.-f.y,1.-f.x);
    w*=w;
    w/=dot(w,vec3(1));
    vec3 base=w.x*sampleGrassPatch(tip,uv,dx,dy)
             +w.y*sampleGrassPatch(cell+vec2(1,0),uv,dx,dy)
             +w.z*sampleGrassPatch(cell+vec2(0,1),uv,dx,dy);
    float cover=.68*meadowNoise(ground*.16)+.32*meadowNoise(ground*.43+vec2(31.2,-9.7));
    vec3 tint=mix(vec3(.93,.97,.92),vec3(1.08,1.03,.98),cover);
    return (base*vec3(1.42,1.44,1.13)+vec3(.045,.055,.025))*tint+(cover-.5)*.065;
  }
  // The 7x7 grid in front of the mirror reads from left to right. Extend it
  // one square ring at a time so every other tile also has a unique number.
  int tileNumber(ivec2 cell){
    ivec2 p=cell-ivec2(0,3);
    int r=max(abs(p.x),abs(p.y));
    if(r<=3) return 1+(p.y+3)*7+(p.x+3);
    int offset;
    if(p.x==r && p.y<r) offset=r-1-p.y;
    else if(p.y==-r) offset=2*r+(r-1-p.x);
    else if(p.x==-r) offset=4*r+(p.y+r-1);
    else offset=6*r+(p.x+r-1);
    return (2*r-1)*(2*r-1)+1+offset;
  }
  float numeralInk(int number,vec2 local,vec2 dx,vec2 dy){
    const int powers[6]=int[6](1,10,100,1000,10000,100000);
    int count=1;
    for(int i=1;i<6;i++) if(number>=powers[i]) count=i+1;
    float advance=min(.38,.92/float(count));
    float height=min(.74,advance*2.);
    vec2 text=(local-.5)/vec2(advance,height)+vec2(float(count)*.5,.5);
    int slot=int(floor(text.x));
    if(slot<0 || slot>=count || text.y<0. || text.y>1.) return 0.;
    int digit=(number/powers[count-1-slot])%10;
    vec2 uv=vec2((float(digit)+fract(text.x))*.1,text.y);
    vec2 uvScale=vec2(.1/advance,1./height);
    return textureGrad(digits,uv,dx*uvScale,dy*uvScale).r;
  }
  // Integral of a repeating thin line. Averaging over a pixel keeps the grid
  // stable even when several rows project onto a single pixel near the horizon.
  vec2 gridLineIntegral(vec2 p){
    const float width=.014;
    return floor(p)*width+min(fract(p),vec2(width));
  }
  vec3 numberedFloor(vec2 point){
    vec2 grid=point/2.+vec2(.5,0.);
    vec2 local=fract(grid), dx=dFdx(grid), dy=dFdy(grid);
    vec2 pixel=max(abs(dx)+abs(dy),vec2(.00001));
    vec2 centered=local+.007;
    vec2 lines=clamp((gridLineIntegral(centered+.5*pixel)-gridLineIntegral(centered-.5*pixel))/pixel,0.,1.);
    float rule=1.-(1.-lines.x)*(1.-lines.y);
    float legible=1.-smoothstep(.22,1.0,max(pixel.x,pixel.y));
    float ink=numeralInk(tileNumber(ivec2(floor(grid))),local,dx,dy)*legible;
    vec3 farGround=${farGroundColor};
    vec3 surface=mix(vec3(.78,.79,.77),meadowColor(point),.42);
    surface=mix(surface,vec3(.34,.38,.31),rule*.70);
    surface=mix(surface,vec3(.09,.12,.09),ink);
    // Only the outer edge of the finite mesh needs to match the horizon plane.
    return mix(surface,farGround,smoothstep(255.,305.,max(abs(point.x),abs(point.y))));
  }
  `;

  function makeField(gl){
    const vertices=[];
    const ground=(x,z)=>vertex([x,0,z],[0,1,0]);
    const extent=315, north=7-extent, south=7+extent;
    quad(vertices,ground(-extent,north),ground(-extent,south),ground(extent,south),ground(extent,north));
    return mesh(gl,vertices);
  }

  // Pack the ten glyphs once. The floor shader assembles each tile's number
  // from this atlas, so the same text is available to both scene cameras.
  function makeDigits(gl){
    const canvas=document.createElement('canvas');
    const width=80, height=128;
    canvas.width=10*width; canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#000'; ctx.fillRect(0,0,canvas.width,height);
    ctx.font='bold 96px Arial, sans-serif';
    ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.textBaseline='alphabetic';
    const bounds=ctx.measureText('8');
    const baseline=(height+bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)/2;
    for(let i=0;i<10;i++) ctx.fillText(String(i),(i+.5)*width,baseline);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  }

  class Ground {
    constructor(gl, refresh) {
      this.gl = gl;
      this.mesh = makeField(gl);
      this.digits = makeDigits(gl);
      this.grass = loadPhoto(gl, window.MIRROR_TEXTURES?.grass || 'assets/grass.jpg',
        [99,124,70], true, refresh);
    }

    draw(u) {
      const gl = this.gl;
      bindTexture(gl, 0, this.grass);
      bindTexture(gl, 3, this.digits);
      gl.uniform1i(u.grass, 0);
      gl.uniform1i(u.digits, 3);
      gl.uniform1i(u.material, 0);
      gl.uniformMatrix4fv(u.model, false, lab.Math3D.IDENTITY);
      draw(gl, this.mesh);
    }
  }

  Ground.surfaceGLSL = surfaceGLSL;
  lab.Ground = Ground;
})();
