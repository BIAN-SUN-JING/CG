/* 着色器编译、顶点布局和二维纹理上传。所有资源属于传入的 WebGL 2 上下文。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  function compile(gl,vertex,fragment) {
    const program = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const u={};
    for (let i=0; i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS); i++) {
      const name=gl.getActiveUniform(program,i).name;
      u[name]=gl.getUniformLocation(program,name);
    }
    return {program,u};
  }

  function mesh(gl,vertices) {
    const vao=gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    for (const [index,size,offset] of [[0,3,0],[1,3,12],[2,2,24],[3,1,32]]) {
      gl.enableVertexAttribArray(index); gl.vertexAttribPointer(index,size,gl.FLOAT,false,36,offset);
    }
    gl.bindVertexArray(null);
    return {vao,count:vertices.length/9};
  }

  const vertex=(p,n,uv=[0,0],kind=0) => [...p,...n,...uv,kind];
  function quad(vertices,a,b,c,d) { vertices.push(...a,...b,...c,...a,...c,...d); }

  function colorTexture(gl,w,h){
    const texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  }

  function loadPhoto(gl,src,fallback,repeat,onLoad){
    const imageTexture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,imageTexture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([...fallback,255]));
    for(const param of [gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_S]) gl.texParameteri(gl.TEXTURE_2D,param,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const image=new Image();
    image.onload=()=>{
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,imageTexture);
      // Atlas rows are defined top to bottom. The mesh shader accounts for this
      // convention, so the browser's image rows are uploaded without a flip.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
      if(aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      onLoad();
    };
    image.src=src;
    return imageTexture;
  }

  function bindTexture(gl, unit, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  function draw(gl, geometry) {
    gl.bindVertexArray(geometry.vao);
    gl.drawArrays(gl.TRIANGLES, 0, geometry.count);
  }

  lab.GL = { compile, mesh, vertex, quad, colorTexture, loadPhoto, bindTexture, draw };
})();
