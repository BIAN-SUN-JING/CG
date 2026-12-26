const SHADERS = {
    sceneVertex: `#version 300 es
        layout(location = 0) in vec3 aPosition;
        layout(location = 1) in vec3 aColor;
        layout(location = 2) in vec3 aNormal;

        uniform mat4 uModel;
        uniform mat4 uView;
        uniform mat4 uProjection;
        uniform vec4 uLightPosition;

        out vec3 vColor;
        out vec3 vEyePosition;
        out vec3 vEyeNormal;
        out vec3 vToLight;
        out float vEmissionShade;

        void main() {
            mat4 modelView = uView * uModel;
            vec4 eyePosition = modelView * vec4(aPosition, 1.0);
            // PPT 方案一：着色器用视图矩阵将世界空间点光源变换到视空间。
            vec3 lightEye = (uView * uLightPosition).xyz;
            vColor = aColor;
            vEyePosition = eyePosition.xyz;
            vEyeNormal = transpose(inverse(mat3(modelView))) * aNormal;
            vToLight = lightEye - vEyePosition;
            vEmissionShade = 0.68 + dot(aNormal, vec3(-0.10, -0.06, 0.20));
            gl_Position = uProjection * eyePosition;
        }
    `,

    sceneFragment: `#version 300 es
        precision highp float;

        in vec3 vColor;
        in vec3 vEyePosition;
        in vec3 vEyeNormal;
        in vec3 vToLight;
        in float vEmissionShade;

        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uEmission;

        out vec4 outColor;

        void main() {
            vec3 N = normalize(vEyeNormal);
            float lightDistance = length(vToLight);
            vec3 L = vToLight / max(lightDistance, 0.0001);
            vec3 E = normalize(-vEyePosition);
            vec3 halfVector = L + E;
            vec3 H = halfVector / max(length(halfVector), 0.0001);

            float facing = max(dot(N, L), 0.0);
            float highlight = facing > 0.0 ? pow(max(dot(N, H), 0.0), 24.0) : 0.0;
            const float lightIntensity = 2.90;
            float attenuation = 1.0 / (1.0 + 0.035 * lightDistance + 0.010 * lightDistance * lightDistance);

            vec3 ambient = 0.39 * vColor;
            vec3 diffuse = 1.12 * vColor * facing;
            vec3 specular = vec3(0.95, 0.96, 1.0) * (0.85 * highlight);
            vec3 lit = ambient + lightIntensity * attenuation * (diffuse + specular);
            lit += uEmission * vEmissionShade * vColor;

            float fog = smoothstep(uFogNear, uFogFar, length(vEyePosition));
            vec3 fogColor = vec3(0.020, 0.043, 0.087);
            outColor = vec4(mix(lit, fogColor, fog), 1.0);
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
