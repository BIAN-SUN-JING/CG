const VSHADER_SOURCE = `#version 300 es
layout(location = 0) in vec3 a_Position;
layout(location = 1) in vec3 a_Color;

uniform mat4 u_MvpMatrix;

out vec3 v_Color;

void main() {
    gl_Position = u_MvpMatrix * vec4(a_Position, 1.0);
    v_Color = a_Color;
}
`;

const FSHADER_SOURCE = `#version 300 es
precision mediump float;

in vec3 v_Color;
out vec4 outColor;

void main() {
    outColor = vec4(v_Color, 1.0);
}
`;

function main() {
    const canvas = document.getElementById('webgl');
    const bendAngleControl = document.getElementById('bendAngle');
    const bendValue = document.getElementById('bendValue');
    const gl = canvas.getContext('webgl2');

    if (!gl) {
        alert('当前浏览器不支持 WebGL2。');
        return;
    }

    const program = createProgram(gl, VSHADER_SOURCE, FSHADER_SOURCE);

    if (!program) {
        return;
    }

    // 三个 Cube 构成严格的父节点 -> 子节点 -> 子子节点层级。
    const parentCube = new Cube(gl);
    const childCube = new Cube(gl);
    const grandchildCube = new Cube(gl);

    childCube.setParent(parentCube);
    grandchildCube.setParent(childCube);

    const cubes = [parentCube, childCube, grandchildCube];
    const parentScale = 0.3;

    // 每个子节点的边长都是其直接父节点的 0.8 倍。
    const childScale = 0.8;
    const uMvpMatrix = gl.getUniformLocation(program, 'u_MvpMatrix');
    const projectionMatrix = createPerspectiveMatrix(
        Math.PI / 4,
        canvas.width / canvas.height,
        0.1,
        100.0
    );
    const viewMatrix = createTranslationMatrix(0, 0, -4.5);
    const viewProjectionMatrix = multiplyMatrices(projectionMatrix, viewMatrix);

    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.012, 0.027, 0.071, 1.0);
    gl.viewport(0, 0, canvas.width, canvas.height);

    let sceneRotationX = -0.35;
    let sceneRotationY = 0.55;
    let isDragging = false;
    let previousMouseX = 0;
    let previousMouseY = 0;
    let bendAngle = 0;

    function updateHierarchyMatrices() {
        const sceneRotation = multiplyMatrices(
            createRotationYMatrix(sceneRotationY),
            createRotationXMatrix(sceneRotationX)
        );

        parentCube.setLocalMatrix(
            multiplyMatrices(
                createTranslationMatrix(0, -0.8, 0),
                multiplyMatrices(
                    sceneRotation,
                    createScaleMatrix(parentScale)
                )
            )
        );

        // 每个子节点只相对于自己的直接父节点弯曲指定角度。
        childCube.setLocalMatrix(
            createAttachedCubeMatrix(
                bendAngle,
                childScale
            )
        );

        // 子子节点只使用直接父节点 childCube 的状态，不越级读取 parentCube。
        grandchildCube.setLocalMatrix(
            createAttachedCubeMatrix(
                bendAngle,
                childScale
            )
        );

        // 从根节点开始递归：world = parentWorld × local。
        parentCube.updateWorldMatrix();
    }

    function render() {
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        for (const cube of cubes) {
            const mvpMatrix = multiplyMatrices(
                viewProjectionMatrix,
                cube.worldMatrix
            );

            gl.uniformMatrix4fv(uMvpMatrix, false, mvpMatrix);
            cube.draw();
        }
    }

    function updateAndRender() {
        updateHierarchyMatrices();
        render();
    }

    bendAngleControl.addEventListener('input', function() {
        const angleInDegrees = Number(bendAngleControl.value);

        bendAngle = degreesToRadians(angleInDegrees);
        bendValue.value = angleInDegrees + '°';
        updateAndRender();
    });

    // 保留原先的 Canvas 鼠标拖动，用来改变整个层级的观察角度。
    canvas.addEventListener('mousedown', function(event) {
        if (event.button !== 0) {
            return;
        }

        isDragging = true;
        previousMouseX = event.clientX;
        previousMouseY = event.clientY;
        canvas.classList.add('dragging');
    });

    window.addEventListener('mousemove', function(event) {
        if (!isDragging) {
            return;
        }

        const deltaX = event.clientX - previousMouseX;
        const deltaY = event.clientY - previousMouseY;

        sceneRotationY += deltaX * 0.01;
        sceneRotationX += deltaY * 0.01;
        previousMouseX = event.clientX;
        previousMouseY = event.clientY;

        updateAndRender();
    });

    window.addEventListener('mouseup', function() {
        isDragging = false;
        canvas.classList.remove('dragging');
    });

    canvas.addEventListener('mouseleave', function() {
        canvas.classList.remove('dragging');
    });

    updateAndRender();
}

/**
 * 子节点沿父节点的局部 Y 正方向向上生长。
 * 父子表面之间的间隔等于子节点自身边长的一半。
 */
function createAttachedCubeMatrix(jointAngle, scale) {
    // 基础 Cube 的边长为 2；缩放后的半边长为 scale，
    // 因而“自身大小的二分之一”对应的间隔也是 scale。
    const gap = scale;

    return multiplyMatrices(
        // 从父节点中心移动到上表面，再增加指定间隔。
        createTranslationMatrix(0, 1 + gap, 0),
        multiplyMatrices(
            createRotationZMatrix(jointAngle),
            multiplyMatrices(
                // 从旋转支点移动到子节点中心。
                createTranslationMatrix(0, scale, 0),
                createScaleMatrix(scale)
            )
        )
    );
}

function degreesToRadians(degrees) {
    return degrees * Math.PI / 180;
}

function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

    if (!vertexShader || !fragmentShader) {
        return null;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('着色器程序链接失败：', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        return null;
    }

    return program;
}

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('着色器编译失败：', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

// 以下矩阵均采用 WebGL 使用的列主序格式。
function createPerspectiveMatrix(fieldOfView, aspect, near, far) {
    const f = 1.0 / Math.tan(fieldOfView / 2.0);
    const rangeInverse = 1.0 / (near - far);

    return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (near + far) * rangeInverse, -1,
        0, 0, near * far * 2 * rangeInverse, 0
    ]);
}

function createTranslationMatrix(x, y, z) {
    return new Float32Array([
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        x, y, z, 1
    ]);
}

function createScaleMatrix(scale) {
    return new Float32Array([
        scale, 0, 0, 0,
        0, scale, 0, 0,
        0, 0, scale, 0,
        0, 0, 0, 1
    ]);
}

function createRotationXMatrix(angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);

    return new Float32Array([
        1, 0, 0, 0,
        0, cosine, sine, 0,
        0, -sine, cosine, 0,
        0, 0, 0, 1
    ]);
}

function createRotationYMatrix(angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);

    return new Float32Array([
        cosine, 0, -sine, 0,
        0, 1, 0, 0,
        sine, 0, cosine, 0,
        0, 0, 0, 1
    ]);
}

function createRotationZMatrix(angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);

    return new Float32Array([
        cosine, sine, 0, 0,
        -sine, cosine, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1
    ]);
}

function multiplyMatrices(left, right) {
    const result = new Float32Array(16);

    for (let column = 0; column < 4; column++) {
        for (let row = 0; row < 4; row++) {
            let value = 0;

            for (let index = 0; index < 4; index++) {
                value += left[index * 4 + row] * right[column * 4 + index];
            }

            result[column * 4 + row] = value;
        }
    }

    return result;
}
