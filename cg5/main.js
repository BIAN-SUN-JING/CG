(() => {
    'use strict';

    const PLAYER_SIZE = 1.2;
    const PLAYER_HALF = PLAYER_SIZE / 2;
    const CELL_SIZE = 6;
    const FIELD_RADIUS = 67;
    const FIELD_CACHE_RADIUS = FIELD_RADIUS + 2 * CELL_SIZE;
    const ORIGIN_STEP = 24;
    const CAMERA_FOV = 69 * Math.PI / 180;
    const MOVE_SPEED = 5.2;
    const VERTICAL_STEP = PLAYER_SIZE;
    const VERTICAL_SPEED = 3.6;
    const HOLD_DELAY = 0.23;
    const FOG_NEAR = 62;
    const FOG_FAR = 126;
    const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight']);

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
        view: gl.getUniformLocation(sceneProgram, 'uView'),
        projection: gl.getUniformLocation(sceneProgram, 'uProjection'),
        lightPosition: gl.getUniformLocation(sceneProgram, 'uLightPosition'),
        emission: gl.getUniformLocation(sceneProgram, 'uEmission'),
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

    const targetCube = new Cube(gl, {
        size: [PLAYER_SIZE, PLAYER_SIZE, PLAYER_SIZE],
        color: [0.08, 0.42, 1.0]
    });
    // XY 是活动平面，Z 是 Target 中心的高度。
    const target = { x: 0, y: 0, z: PLAYER_HALF };
    const cameraCenter = { x: 0, y: 0 };
    const keys = new Map();
    let field = new Map();
    let fieldColumn;
    let fieldRow;

    let cameraYaw = 0;
    let cameraPitch = 0.66;
    let cameraDistance = 26;
    let lastPointer = null;
    let lastFrameTime = 0;

    function clamp(value, minimum, maximum) {
        return Math.max(minimum, Math.min(maximum, value));
    }

    const model = Cube.createIdentityMatrix();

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
        const right = normalize(cross([0, 0, 1], backward));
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

    function normalSize(mean, deviation, minimum, maximum) {
        let size;
        do {
            const magnitude = Math.sqrt(-2 * Math.log(1 - Math.random()));
            const angle = 2 * Math.PI * Math.random();
            size = mean + deviation * magnitude * Math.cos(angle);
        } while (size < minimum || size > maximum);
        return size;
    }

    function createObstacle(centerX, centerY) {
        const width = normalSize(2.15, 0.90, 0.65, 4.30);
        const depth = normalSize(2.15, 0.90, 0.65, 4.30);
        const height = normalSize(2.9, 1.95, 0.40, 8.5);
        // 每个方块保持在自己的单元内，单元边缘为 Target 留出通道。
        const clearance = 0.7;
        const x = centerX + (Math.random() - 0.5) * (CELL_SIZE - width - 2 * clearance);
        const y = centerY + (Math.random() - 0.5) * (CELL_SIZE - depth - 2 * clearance);
        const cube = new Cube(gl, { size: [width, depth, height], color: randomColor() });
        return { x, y, width, depth, height, cube };
    }

    // 交错的二维单元覆盖圆形区域，缓存边缘为 Target 的移动预留空间。
    function updateField() {
        const column = Math.round(target.x / CELL_SIZE);
        const row = Math.round(target.y / CELL_SIZE);
        if (column === fieldColumn && row === fieldRow) return;
        fieldColumn = column;
        fieldRow = row;
        const nextField = new Map();
        const radius = Math.ceil(FIELD_CACHE_RADIUS / CELL_SIZE);
        for (let j = row - radius; j <= row + radius; j++) {
            const y = j * CELL_SIZE;
            const offset = j % 2 === 0 ? 0 : 0.5;
            for (let i = column - radius; i <= column + radius; i++) {
                if (i === 0 && j === 0) continue; // 起点保留一个空单元。
                const x = (i + offset) * CELL_SIZE;
                if (Math.hypot(x - column * CELL_SIZE, y - row * CELL_SIZE) > FIELD_CACHE_RADIUS) continue;
                const key = `${i},${j}`;
                nextField.set(key, field.get(key) ?? createObstacle(x, y));
            }
        }
        for (const [key, obstacle] of field) {
            if (!nextField.has(key)) obstacle.cube.dispose();
        }
        field = nextField;
    }

    // 方块的 XY 投影重叠时，Target 的底面必须处于障碍物顶面或更高。
    function minimumTargetZ(x, y) {
        let minimum = PLAYER_HALF;
        for (const obstacle of field.values()) {
            if (Math.abs(x - obstacle.x) < PLAYER_HALF + obstacle.width / 2 &&
                Math.abs(y - obstacle.y) < PLAYER_HALF + obstacle.depth / 2) {
                minimum = Math.max(minimum, obstacle.height + PLAYER_HALF);
            }
        }
        return minimum;
    }

    function moveVertically(distance) {
        target.z = Math.max(minimumTargetZ(target.x, target.y), target.z + distance);
    }

    function shiftPressedAt() {
        return Math.min(keys.get('ShiftLeft') ?? Infinity, keys.get('ShiftRight') ?? Infinity);
    }

    function updateVerticalMovement(time, deltaTime) {
        const up = keys.has('Space');
        const down = shiftPressedAt() !== Infinity;
        if (up === down) return;
        const pressedAt = up ? keys.get('Space') : shiftPressedAt();
        const heldTime = Math.max(0, (time - pressedAt) / 1000 - HOLD_DELAY);
        const distance = VERTICAL_SPEED * Math.min(deltaTime, heldTime);
        if (distance > 0) moveVertically(up ? distance : -distance);
    }

    function updateMovement(deltaTime) {
        const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
        const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
        if (!right && !forward) return;

        // 镜头方向投影到水平面后，WASD 始终对应画面中的前后左右。
        const speed = MOVE_SPEED * deltaTime / Math.hypot(right, forward);
        const nextX = target.x + (right * Math.cos(cameraYaw) - forward * Math.sin(cameraYaw)) * speed;
        const nextY = target.y + (right * Math.sin(cameraYaw) + forward * Math.cos(cameraYaw)) * speed;
        if (target.z >= minimumTargetZ(nextX, target.y)) target.x = nextX;
        if (target.z >= minimumTargetZ(target.x, nextY)) target.y = nextY;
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

    function drawCube(cube, x, y, z) {
        model[12] = x;
        model[13] = y;
        model[14] = z;
        gl.uniformMatrix4fv(sceneUniform.model, false, model);
        cube.draw();
    }

    function render() {
        resizeCanvas();
        // 相机、点光源与模型共用重定位后的世界坐标。
        const originX = Math.floor(target.x / ORIGIN_STEP) * ORIGIN_STEP;
        const originY = Math.floor(target.y / ORIGIN_STEP) * ORIGIN_STEP;
        const originZ = Math.floor(target.z / ORIGIN_STEP) * ORIGIN_STEP;
        const aspect = canvas.width / canvas.height;
        const targetPosition = [target.x - originX, target.y - originY, target.z - originZ];
        const eye = [
            (cameraCenter.x - originX) + Math.sin(cameraYaw) * Math.cos(cameraPitch) * cameraDistance,
            (cameraCenter.y - originY) - Math.cos(cameraYaw) * Math.cos(cameraPitch) * cameraDistance,
            targetPosition[2] + Math.sin(cameraPitch) * cameraDistance
        ];
        const view = lookAt(eye, targetPosition);
        const projection = perspective(CAMERA_FOV, aspect, 0.08, 190);

        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.useProgram(skyProgram);
        gl.uniform3fv(skyUniform.right, view.right);
        gl.uniform3fv(skyUniform.up, view.up);
        gl.uniform3fv(skyUniform.forward, view.forward);
        gl.uniform1f(skyUniform.aspect, aspect);
        gl.uniform1f(skyUniform.tanHalfFov, Math.tan(CAMERA_FOV / 2));
        gl.bindVertexArray(skyArray);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(sceneProgram);
        gl.uniformMatrix4fv(sceneUniform.view, false, view.matrix);
        gl.uniformMatrix4fv(sceneUniform.projection, false, projection);
        gl.uniform4f(sceneUniform.lightPosition, ...targetPosition, 1);
        gl.uniform1f(sceneUniform.fogNear, FOG_NEAR);
        gl.uniform1f(sceneUniform.fogFar, FOG_FAR);

        gl.uniform1f(sceneUniform.emission, 0);
        for (const obstacle of field.values()) {
            if (Math.hypot(obstacle.x - target.x, obstacle.y - target.y) <= FIELD_RADIUS) {
                drawCube(obstacle.cube, obstacle.x - originX, obstacle.y - originY, obstacle.height / 2 - originZ);
            }
        }
        gl.uniform1f(sceneUniform.emission, 0.88);
        drawCube(targetCube, ...targetPosition);
        gl.bindVertexArray(null);
    }

    function frame(time) {
        const deltaTime = Math.min((time - lastFrameTime) / 1000 || 0, 0.05);
        lastFrameTime = time;
        updateVerticalMovement(time, deltaTime);
        updateMovement(deltaTime);
        updateField();
        const follow = 1 - Math.exp(-deltaTime * 7);
        cameraCenter.x += (target.x - cameraCenter.x) * follow;
        cameraCenter.y += (target.y - cameraCenter.y) * follow;
        render();

        requestAnimationFrame(frame);
    }

    window.addEventListener('keydown', event => {
        const { code, repeat } = event;
        if (!MOVEMENT_KEYS.has(code)) return;
        event.preventDefault();
        if (repeat || keys.has(code)) return;

        const shiftHeld = shiftPressedAt() !== Infinity;
        keys.set(code, performance.now());
        if (code === 'Space' && !shiftHeld) moveVertically(VERTICAL_STEP);
        if (code.startsWith('Shift') && !shiftHeld && !keys.has('Space')) moveVertically(-VERTICAL_STEP);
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
        cameraDistance = clamp(cameraDistance + event.deltaY * 0.012, 4.5, 44);
    }, { passive: false });

    gl.enable(gl.DEPTH_TEST);
    updateField();
    requestAnimationFrame(frame);
})();
