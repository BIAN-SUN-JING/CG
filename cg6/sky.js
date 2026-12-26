// 星空着色器沿用实验 4 (cg5/shaders.js)。
const SKY = {
    skyVertex: `#version 300 es
        out vec2 vScreen;

        void main() {
            vec2 position = vec2(
                (gl_VertexID == 2) ? 3.0 : -1.0,
                (gl_VertexID == 1) ? 3.0 : -1.0
            );
            vScreen = position;
            gl_Position = vec4(position, 0.0, 1.0);
        }
    `,

    skyFragment: `#version 300 es
        precision highp float;
        precision highp int;

        in vec2 vScreen;

        uniform vec3 uCameraRight;
        uniform vec3 uCameraUp;
        uniform vec3 uCameraForward;
        uniform float uAspect;
        uniform float uTanHalfFov;

        out vec4 outColor;

        float starHash(ivec3 cell) {
            uvec3 p = uvec3(cell);
            uint hash = (p.x * 374761393u) ^ (p.y * 668265263u) ^ (p.z * 2246822519u);
            hash = (hash ^ (hash >> 13u)) * 1274126177u;
            return float(hash >> 8u) / 16777216.0;
        }

        void main() {
            vec3 ray = normalize(
                uCameraForward +
                vScreen.x * uAspect * uTanHalfFov * uCameraRight +
                vScreen.y * uTanHalfFov * uCameraUp
            );

            float horizon = exp(-abs(ray.z) * 7.0);
            vec3 color = mix(vec3(0.004, 0.009, 0.034), vec3(0.020, 0.043, 0.087), horizon);
            color += vec3(0.006, 0.012, 0.025) * pow(max(ray.z, 0.0), 0.7);

            ivec3 cell = ivec3(floor(ray * 430.0));
            float star = step(0.9977, starHash(cell));
            float sparkle = 0.65 + 0.35 * starHash(cell + ivec3(19));
            color += vec3(0.66, 0.78, 1.0) * star * sparkle * smoothstep(0.015, 0.11, abs(ray.z));

            outColor = vec4(color, 1.0);
        }
    `
};
