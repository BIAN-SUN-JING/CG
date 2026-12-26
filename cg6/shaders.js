// 投影直接使用相机的正交基。所有受光量在世界坐标下计算。
const projectionGLSL = `
  uniform vec3 eye;
  uniform mat3 camera; // columns: right, up, forward
  uniform vec2 lens;
  vec4 project(vec3 world) {
    vec3 p = transpose(camera) * (world - eye);
    const float near = 0.015, far = 4000.0;
    float z = ((far + near) * p.z - 2.0 * far * near) / (far - near);
    return vec4(p.xy * lens, z, p.z);
  }`;

const surfaceVertex = `#version 300 es
  layout(location=0) in vec3 sphere;
  layout(location=1) in vec2 uv;
  uniform vec3 center;
  uniform float radius;
  uniform mat3 bodyFrame;
  out vec3 world, local;
  out vec2 texCoord;
  ${projectionGLSL}
  void main() {
    local = sphere;
    world = center + radius * (bodyFrame * sphere);
    texCoord = uv;
    gl_Position = project(world);
  }`;

const surfaceFragment = `#version 300 es
  precision highp float;
  in vec3 world, local;
  in vec2 texCoord;
  uniform int body; // 0 Sun, 1 Earth, 2 Moon
  uniform mat3 bodyFrame;
  uniform vec3 eye;
  uniform sampler2D colorMap, normalMap;
  out vec4 frag;

  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 c = floor(p), a = fract(p);
    a = a*a*(3.0-2.0*a);
    vec4 lo = vec4(hash(c), hash(c+vec3(1,0,0)), hash(c+vec3(0,1,0)), hash(c+vec3(1,1,0)));
    c.z += 1.0;
    vec4 hi = vec4(hash(c), hash(c+vec3(1,0,0)), hash(c+vec3(0,1,0)), hash(c+vec3(1,1,0)));
    vec4 slab = mix(lo, hi, a.z);
    return mix(mix(slab.x,slab.y,a.x), mix(slab.z,slab.w,a.x), a.y);
  }

  // 局部球面陨坑：坑心固定在月面，坑缘斜率随太阳方位产生明暗。
  vec4 crater(vec3 n, float frequency) {
    vec3 p = n * frequency, cell = floor(p), gradient = vec3(0);
    float stain = 0.0;
    for (int i=-1; i<=1; ++i)
    for (int j=-1; j<=1; ++j)
    for (int k=-1; k<=1; ++k) {
      vec3 c = cell + vec3(i,j,k);
      vec3 seed = c + vec3(hash(c), hash(c+17.0), hash(c+43.0));
      if (abs(length(seed)-frequency) > 0.43) continue;
      vec3 d = p - normalize(seed)*frequency;
      float size = mix(0.14, 0.52, hash(c+71.0)), r = length(d)/size;
      if (r >= 1.2) continue;
      float bowl = 1.0 - smoothstep(0.48, 0.98, r);
      float rim = 1.0 - smoothstep(0.0, 0.22, abs(r-0.94));
      stain += 0.09*rim - 0.13*bowl;
      gradient += d/max(length(d),0.001) * (smoothstep(0.25,0.8,r)*bowl - rim*sign(r-0.94));
    }
    return vec4(gradient,stain);
  }
  void main() {
    vec3 n = normalize(local), geom = bodyFrame * n;
    vec3 V = normalize(eye-world);
    if (body == 0) {
      float pattern = 0.50*noise3(n*7.0) + 0.34*noise3(n*27.0) + 0.16*noise3(n*90.0);
      float centerLight = sqrt(max(dot(geom,V),0.0));
      vec3 sun = mix(vec3(1.0,0.44,0.12), vec3(1.0,0.91,0.62),
                     smoothstep(0.02,0.98,pattern*0.76+centerLight*0.42));
      frag = vec4(sun,1);
      return;
    }
    vec3 N, albedo;
    if (body == 1) {
      float lon = (texCoord.x-0.5)*6.28318530718;
      vec3 T = vec3(-sin(lon),cos(lon),0);
      vec3 B = normalize(cross(n,T));
      vec3 detail = texture(normalMap,texCoord).rgb*2.0-1.0;
      detail.xy *= 1.4;
      N = normalize(bodyFrame * (T*detail.x+B*detail.y+n*detail.z));
      albedo = texture(colorMap,texCoord).rgb;
    } else {
      vec4 relief = crater(n,5.0) + 0.53*crater(n,15.0);
      vec3 slope = relief.xyz - n*dot(n,relief.xyz);
      N = normalize(bodyFrame * (n-0.38*slope));
      float maria = smoothstep(0.36,0.62,noise3(n*3.4)+0.20*(noise3(n*10.0)-0.5));
      albedo = vec3(0.73,0.72,0.70)*(0.69+0.31*maria+relief.w+0.09*(noise3(n*86.0)-0.5));
    }
    vec3 L = normalize(-world); // point light at the Sun's fixed world origin
    float day = smoothstep(-0.015,0.06,dot(geom,L));
    float diffuse = day*max(dot(N,L),0.0);
    vec3 linear = pow(albedo,vec3(2.2))*(0.042 + 1.58*diffuse);
    frag = vec4(pow(linear,vec3(1.0/2.2)),1);
  }`;

const orbitVertex = `#version 300 es
  layout(location=0) in vec3 offset;
  uniform vec3 center;
  ${projectionGLSL}
  void main() { gl_Position = project(center+offset); }`;
const orbitFragment = `#version 300 es
  precision highp float;
  uniform vec4 color;
  out vec4 frag;
  void main() { frag = color; }`;

const glowVertex = `#version 300 es
  ${projectionGLSL}
  out vec2 coord;
  uniform float radius;
  void main() {
    coord = vec2((gl_VertexID & 1)==0 ? -1.0 : 1.0, gl_VertexID<2 ? -1.0 : 1.0);
    gl_Position = project(radius*3.0*(camera[0]*coord.x+camera[1]*coord.y));
  }`;
const glowFragment = `#version 300 es
  precision highp float;
  in vec2 coord;
  out vec4 frag;
  void main() {
    float r = length(coord)*3.0;
    float halo = exp(-3.6*max(r-1.0,0.0))*(1.0-smoothstep(1.7,3.0,r));
    frag = vec4(vec3(0.56,0.28,0.084)*halo,1.0);
  }`;
