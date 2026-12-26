(() => {
    'use strict';

    const PLAYER_SIZE = 1.2;
    const ROAD_WIDTH = PLAYER_SIZE * 15;
    const ROAD_HALF = ROAD_WIDTH / 2;
    const PLAYER_HALF = PLAYER_SIZE / 2;
    const CHUNK_LENGTH = 24;
    const RENDER_DISTANCE = 144;
    const MOVE_SPEED = 5.2;
    const FOG_NEAR = 62;
    const FOG_FAR = 126;

    const canvas = document.getElementById('scene');
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });

    if (!gl) {
        console.error('当前浏览器无法启用 WebGL2。');
        return;
    }

    function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const error = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error(error);
        }
        return shader;
    }

    function createProgram(vertexSource, fragmentSource) {
        const vertex = compileShader(gl.VERTEX_SHADER, vertexSource);
        const fragment = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const error = gl.getProgramInfoLog(program);
            gl.deleteProgram(program);
            throw new Error(error);
        }
        return program;
    }

    let sceneProgram;
    let skyProgram;
    try {
        sceneProgram = createProgram(SHADERS.sceneVertex, SHADERS.sceneFragment);
        skyProgram = createProgram(SHADERS.skyVertex, SHADERS.skyFragment);
    } catch (error) {
        console.error('着色器错误：', error);
        return;
    }

    const sceneUniform = {
        model: gl.getUniformLocation(sceneProgram, 'uModel'),
        viewProjection: gl.getUniformLocation(sceneProgram, 'uViewProjection'),
        cameraPosition: gl.getUniformLocation(sceneProgram, 'uCameraPosition'),
        fogNear: gl.getUniformLocation(sceneProgram, 'uFogNear'),
        fogFar: gl.getUniformLocation(sceneProgram, 'uFogFar')
    };
    const skyUniform = {
        right: gl.getUniformLocation(skyProgram, 'uCameraRight'),
        up: gl.getUniformLocation(skyProgram, 'uCameraUp'),
        forward: gl.getUniformLocation(skyProgram, 'uCameraForward'),
        aspect: gl.getUniformLocation(skyProgram, 'uAspect'),
        tanHalfFov: gl.getUniformLocation(skyProgram, 'uTanHalfFov')
    };

    const skyArray = gl.createVertexArray();

    const playerCube = new Cube(gl, [0.08, 0.42, 1.0]);
    const player = { x: 0, z: 0 };
    const cameraTarget = { x: 0, z: 0 };
    const keys = new Set();
    const chunks = new Map();

    let cameraYaw = 0;
    let cameraPitch = 0.4;
    let cameraDistance = 14;
    let lastPointer = null;
    let lastFrameTime = 0;

    function clamp(value, minimum, maximum) {
        return Math.max(minimum, Math.min(maximum, value));
    }

    function translation(x, y, z) {
        return new Float32Array([
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            x, y, z, 1
        ]);
    }

    function scale(x, y, z) {
        return new Float32Array([
            x, 0, 0, 0,
            0, y, 0, 0,
            0, 0, z, 0,
            0, 0, 0, 1
        ]);
    }

    function modelMatrix(x, y, z, width, height, length) {
        return Cube.multiplyMatrices(translation(x, y, z), scale(width, height, length));
    }

    function perspective(fov, aspect, near, far) {
        const f = 1 / Math.tan(fov / 2);
        const inverseRange = 1 / (near - far);
        return new Float32Array([
            f / aspect, 0, 0, 0,
            0, f, 0, 0,
            0, 0, (near + far) * inverseRange, -1,
            0, 0, 2 * near * far * inverseRange, 0
        ]);
    }

    function subtract(a, b) {
        return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    }

    function cross(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
    }

    function dot(a, b) {
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    }

    function normalize(vector) {
        const length = Math.hypot(...vector) || 1;
        return vector.map(value => value / length);
    }

    function lookAt(eye, target) {
        const backward = normalize(subtract(eye, target));
        const right = normalize(cross([0, 1, 0], backward));
        const up = cross(backward, right);
        return {
            matrix: new Float32Array([
                right[0], up[0], backward[0], 0,
                right[1], up[1], backward[1], 0,
                right[2], up[2], backward[2], 0,
                -dot(right, eye), -dot(up, eye), -dot(backward, eye), 1
            ]),
            right,
            up,
            forward: backward.map(value => -value)
        };
    }

    function randomColor() {
        // 色相避开蓝色区间，使障碍物容易与玩家区分。
        const ranges = [[0, 0.13], [0.19, 0.39], [0.83, 0.97]];
        const range = ranges[Math.floor(Math.random() * ranges.length)];
        const hue = range[0] + Math.random() * (range[1] - range[0]);
        const saturation = 0.65 + Math.random() * 0.25;
        const value = 0.68 + Math.random() * 0.25;
        const index = hue * 6;
        const chroma = value * saturation;
        const secondary = chroma * (1 - Math.abs(index % 2 - 1));
        const base = value - chroma;
        const choices = [
            [chroma, secondary, 0], [secondary, chroma, 0],
            [0, chroma, secondary], [0, secondary, chroma],
            [secondary, 0, chroma], [chroma, 0, secondary]
        ];
        return choices[Math.floor(index) % 6].map(channel => channel + base);
    }

    function createChunk(index) {
        const obstacles = [];

        for (let row = 0; row < 4; row++) {
            const z = index * CHUNK_LENGTH + 3 + row * 6 + (Math.random() - 0.5) * 1.2;
            if (Math.abs(z) < 10) continue;

            // 横向位置在整个可通行宽度内抽取；每排最多两个，保留可绕行的开口。
            const rowObstacles = [];
            const count = 1 + Number(Math.random() < 0.8);
            for (let slot = 0; slot < count; slot++) {
                const size = PLAYER_SIZE * (0.8 + Math.random() * 1.7);
                const xLimit = ROAD_HALF - size / 2 - 0.15;
                let x = 0;
                let foundSpace = false;

                for (let attempt = 0; attempt < 12; attempt++) {
                    x = (Math.random() * 2 - 1) * xLimit;
                    if (rowObstacles.every(other =>
                        Math.abs(x - other.x) >= (size + other.size) / 2 + 0.25
                    )) {
                        foundSpace = true;
                        break;
                    }
                }
                if (!foundSpace) continue;

                const obstacle = { x, z, size, cube: new Cube(gl, randomColor()) };
                rowObstacles.push(obstacle);
                obstacles.push(obstacle);
            }
        }

        return { index, obstacles };
    }

    // 离开渲染范围的路段被释放；再次进入时生成新的障碍布局。
    function updateChunks() {
        const first = Math.floor((player.z - RENDER_DISTANCE) / CHUNK_LENGTH);
        const last = Math.floor((player.z + RENDER_DISTANCE) / CHUNK_LENGTH);

        for (let index = first; index <= last; index++) {
            if (!chunks.has(index)) chunks.set(index, createChunk(index));
        }
        for (const [index, chunk] of chunks) {
            if (index < first || index > last) {
                for (const obstacle of chunk.obstacles) obstacle.cube.dispose();
                chunks.delete(index);
            }
        }
    }

    function collidesWithObstacle(x, z) {
        for (const chunk of chunks.values()) {
            if (Math.abs((chunk.index + 0.5) * CHUNK_LENGTH - z) > CHUNK_LENGTH) continue;
            for (const obstacle of chunk.obstacles) {
                const limit = PLAYER_HALF + obstacle.size / 2;
                if (Math.abs(x - obstacle.x) < limit && Math.abs(z - obstacle.z) < limit) {
                    return true;
                }
            }
        }
        return false;
    }

    function updateMovement(deltaTime) {
        const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
        const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
        if (!right && !forward) return;

        // 镜头方向投影到水平面后，WASD 始终对应画面中的前后左右。
        const speed = MOVE_SPEED * deltaTime / Math.hypot(right, forward);
        const nextX = player.x + (right * Math.cos(cameraYaw) - forward * Math.sin(cameraYaw)) * speed;
        const nextZ = player.z - (right * Math.sin(cameraYaw) + forward * Math.cos(cameraYaw)) * speed;
        const wallLimit = ROAD_HALF - PLAYER_HALF;
        const boundedX = clamp(nextX, -wallLimit, wallLimit);

        if (!collidesWithObstacle(boundedX, player.z)) player.x = boundedX;
        if (!collidesWithObstacle(player.x, nextZ)) player.z = nextZ;
    }

    function resizeCanvas() {
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
        const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function drawCube(cube, x, z, size, originZ) {
        const half = size / 2;
        cube.setLocalMatrix(modelMatrix(x, half, z - originZ, half, half, half));
        cube.updateWorldMatrix();
        gl.uniformMatrix4fv(sceneUniform.model, false, cube.worldMatrix);
        cube.draw();
    }

    function render() {
        resizeCanvas();
        const originZ = Math.floor(player.z / CHUNK_LENGTH) * CHUNK_LENGTH;
        const aspect = canvas.width / canvas.height;
        const target = [cameraTarget.x, PLAYER_HALF * 0.95, cameraTarget.z - originZ];
        const eye = [
            target[0] + Math.sin(cameraYaw) * Math.cos(cameraPitch) * cameraDistance,
            target[1] + Math.sin(cameraPitch) * cameraDistance,
            target[2] + Math.cos(cameraYaw) * Math.cos(cameraPitch) * cameraDistance
        ];
        const view = lookAt(eye, target);
        const fov = Math.PI / 3;
        const projection = perspective(fov, aspect, 0.08, 190);
        const viewProjection = Cube.multiplyMatrices(projection, view.matrix);

        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.useProgram(skyProgram);
        gl.uniform3fv(skyUniform.right, view.right);
        gl.uniform3fv(skyUniform.up, view.up);
        gl.uniform3fv(skyUniform.forward, view.forward);
        gl.uniform1f(skyUniform.aspect, aspect);
        gl.uniform1f(skyUniform.tanHalfFov, Math.tan(fov / 2));
        gl.bindVertexArray(skyArray);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(sceneProgram);
        gl.uniformMatrix4fv(sceneUniform.viewProjection, false, viewProjection);
        gl.uniform3fv(sceneUniform.cameraPosition, eye);
        gl.uniform1f(sceneUniform.fogNear, FOG_NEAR);
        gl.uniform1f(sceneUniform.fogFar, FOG_FAR);

        for (const chunk of chunks.values()) {
            for (const obstacle of chunk.obstacles) {
                if (Math.abs(obstacle.z - player.z) <= RENDER_DISTANCE) {
                    drawCube(obstacle.cube, obstacle.x, obstacle.z, obstacle.size, originZ);
                }
            }
        }
        drawCube(playerCube, player.x, player.z, PLAYER_SIZE, originZ);
        gl.bindVertexArray(null);
    }

    function frame(time) {
        const deltaTime = Math.min((time - lastFrameTime) / 1000 || 0, 0.05);
        lastFrameTime = time;
        updateChunks();
        updateMovement(deltaTime);
        updateChunks();
        const follow = 1 - Math.exp(-deltaTime * 7);
        cameraTarget.x += (player.x - cameraTarget.x) * follow;
        cameraTarget.z += (player.z - cameraTarget.z) * follow;
        render();

        requestAnimationFrame(frame);
    }

    window.addEventListener('keydown', event => {
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
            keys.add(event.code);
            event.preventDefault();
        }
    });
    window.addEventListener('keyup', event => keys.delete(event.code));
    window.addEventListener('blur', () => keys.clear());

    // 鼠标在画面内滑动时调整镜头朝向。
    canvas.addEventListener('pointerenter', event => {
        lastPointer = [event.clientX, event.clientY];
    });
    canvas.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') return;
        if (lastPointer) {
            cameraYaw -= (event.clientX - lastPointer[0]) * 0.006;
            cameraPitch = clamp(
                cameraPitch + (event.clientY - lastPointer[1]) * 0.004,
                0.12, 1.1
            );
        }
        lastPointer = [event.clientX, event.clientY];
    });
    canvas.addEventListener('pointerleave', () => { lastPointer = null; });
    canvas.addEventListener('wheel', event => {
        event.preventDefault();
        cameraDistance = clamp(cameraDistance + event.deltaY * 0.012, 4.5, 20);
    }, { passive: false });

    gl.enable(gl.DEPTH_TEST);
    updateChunks();
    requestAnimationFrame(frame);
})();
