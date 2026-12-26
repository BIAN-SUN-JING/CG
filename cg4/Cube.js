class Cube {
    constructor(gl, color = [0.25, 0.55, 1.0]) {
        this.gl = gl;
        this.indexCount = 36;
        this.parent = null;
        this.children = [];
        this.localMatrix = Cube.createIdentityMatrix();
        this.worldMatrix = Cube.createIdentityMatrix();

        // 每个面使用独立顶点，以便给同一颜色的各个面设置明暗。
        const positions = [
            -1, -1,  1,   1, -1,  1,   1,  1,  1,  -1,  1,  1,
            -1, -1, -1,  -1,  1, -1,   1,  1, -1,   1, -1, -1,
            -1,  1, -1,  -1,  1,  1,   1,  1,  1,   1,  1, -1,
            -1, -1, -1,   1, -1, -1,   1, -1,  1,  -1, -1,  1,
             1, -1, -1,   1,  1, -1,   1,  1,  1,   1, -1,  1,
            -1, -1, -1,  -1, -1,  1,  -1,  1,  1,  -1,  1, -1
        ];
        const faceLight = [0.90, 0.68, 1.18, 0.53, 0.80, 0.72];
        const vertices = new Float32Array(24 * 6);

        for (let vertex = 0; vertex < 24; vertex++) {
            const source = vertex * 3;
            const target = vertex * 6;
            const shade = faceLight[Math.floor(vertex / 4)];
            vertices[target] = positions[source];
            vertices[target + 1] = positions[source + 1];
            vertices[target + 2] = positions[source + 2];
            vertices[target + 3] = Math.min(1, color[0] * shade);
            vertices[target + 4] = Math.min(1, color[1] * shade);
            vertices[target + 5] = Math.min(1, color[2] * shade);
        }

        const indices = new Uint16Array([
             0,  1,  2,   0,  2,  3,
             4,  5,  6,   4,  6,  7,
             8,  9, 10,   8, 10, 11,
            12, 13, 14,  12, 14, 15,
            16, 17, 18,  16, 18, 19,
            20, 21, 22,  20, 22, 23
        ]);

        this.vertexArray = gl.createVertexArray();
        this.vertexBuffer = gl.createBuffer();
        this.indexBuffer = gl.createBuffer();

        gl.bindVertexArray(this.vertexArray);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

        const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(
            1, 3, gl.FLOAT, false, stride,
            3 * Float32Array.BYTES_PER_ELEMENT
        );
        gl.enableVertexAttribArray(1);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    setParent(parent) {
        if (this.parent) {
            const index = this.parent.children.indexOf(this);
            if (index !== -1) this.parent.children.splice(index, 1);
        }
        this.parent = parent;
        if (parent && !parent.children.includes(this)) parent.children.push(this);
    }

    setLocalMatrix(matrix) {
        this.localMatrix = matrix;
    }

    // 世界矩阵由直接父节点的世界矩阵与当前局部矩阵相乘得到。
    updateWorldMatrix(parentWorldMatrix = null) {
        this.worldMatrix = parentWorldMatrix
            ? Cube.multiplyMatrices(parentWorldMatrix, this.localMatrix)
            : new Float32Array(this.localMatrix);
        for (const child of this.children) child.updateWorldMatrix(this.worldMatrix);
    }

    draw() {
        this.gl.bindVertexArray(this.vertexArray);
        this.gl.drawElements(this.gl.TRIANGLES, this.indexCount, this.gl.UNSIGNED_SHORT, 0);
        this.gl.bindVertexArray(null);
    }

    dispose() {
        this.gl.deleteBuffer(this.vertexBuffer);
        this.gl.deleteBuffer(this.indexBuffer);
        this.gl.deleteVertexArray(this.vertexArray);
    }

    static createIdentityMatrix() {
        return new Float32Array([
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            0, 0, 0, 1
        ]);
    }

    static multiplyMatrices(left, right) {
        const result = new Float32Array(16);
        for (let column = 0; column < 4; column++) {
            for (let row = 0; row < 4; row++) {
                let sum = 0;
                for (let index = 0; index < 4; index++) {
                    sum += left[index * 4 + row] * right[column * 4 + index];
                }
                result[column * 4 + row] = sum;
            }
        }
        return result;
    }
}
