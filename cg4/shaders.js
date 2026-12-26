const SHADERS = {
    sceneVertex: `#version 300 es
        layout(location = 0) in vec3 aPosition;
        layout(location = 1) in vec3 aColor;

        uniform mat4 uModel;
        uniform mat4 uViewProjection;
        uniform vec3 uCameraPosition;

        out vec3 vColor;
        out float vCameraDistance;

        void main() {
            vec4 world = uModel * vec4(aPosition, 1.0);
            vColor = aColor;
            vCameraDistance = distance(world.xyz, uCameraPosition);
            gl_Position = uViewProjection * world;
        }
    `,

    sceneFragment: `#version 300 es
        precision highp float;

        in vec3 vColor;
        in float vCameraDistance;

        uniform float uFogNear;
        uniform float uFogFar;

        out vec4 outColor;

        void main() {
            float fog = smoothstep(uFogNear, uFogFar, vCameraDistance);
            vec3 fogColor = vec3(0.020, 0.043, 0.087);
            outColor = vec4(mix(vColor, fogColor, fog), 1.0);
        }
    `,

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

        in vec2 vScreen;

        uniform vec3 uCameraRight;
        uniform vec3 uCameraUp;
        uniform vec3 uCameraForward;
        uniform float uAspect;
        uniform float uTanHalfFov;

        out vec4 outColor;

        float hash(vec3 p) {
            return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }

        void main() {
            vec3 ray = normalize(
                uCameraForward +
                vScreen.x * uAspect * uTanHalfFov * uCameraRight +
                vScreen.y * uTanHalfFov * uCameraUp
            );

            float horizon = exp(-abs(ray.y) * 7.0);
            vec3 color = mix(vec3(0.004, 0.009, 0.034), vec3(0.020, 0.043, 0.087), horizon);
            color += vec3(0.006, 0.012, 0.025) * pow(max(ray.y, 0.0), 0.7);

            vec3 cell = floor(ray * 430.0);
            float star = step(0.9977, hash(cell));
            float sparkle = 0.65 + 0.35 * hash(cell + 19.0);
            color += vec3(0.66, 0.78, 1.0) * star * sparkle * smoothstep(0.015, 0.11, abs(ray.y));

            outColor = vec4(color, 1.0);
        }
    `
};
