/* Minimal local WebGL2 shader compiler. */
function initShaders(gl, vertexId, fragmentId) {
  const shader = (kind,id) => {
    const s=gl.createShader(kind);
    gl.shaderSource(s,document.getElementById(id).textContent.trim());
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p=gl.createProgram();
  const v=shader(gl.VERTEX_SHADER,vertexId), f=shader(gl.FRAGMENT_SHADER,fragmentId);
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.deleteShader(v);gl.deleteShader(f);
  return p;
}