/**
 * 一个可被 WebGL2 绘制的长方体。
 *
 * 该类负责保存长方体的顶点数据、创建 GPU 缓冲区并执行绘制；
 * 相机、动画和着色器程序由外部入口程序负责。
 */
class Cube {
    constructor(gl, { size = [2, 2, 2], color } = {}) {
        if (size.length !== 3 || !Array.from(size).every(axis => Number.isFinite(axis) && axis > 0)) {
            throw new RangeError('size 必须包含 X、Y、Z 三个正数。');
        }
        this.gl = gl;
        this.indexCount = 36;
        this.parent = null;
        this.children = [];
        this.localMatrix = Cube.createIdentityMatrix();
        this.worldMatrix = Cube.createIdentityMatrix();

        // 每个面使用四个独立顶点，保留棱边处的法线和颜色变化。
        const faces = [
            { normal: [ 0,  0,  1], color: [0.96, 0.26, 0.21], corners: [-1, -1,  1,  1, -1,  1,  1,  1,  1, -1,  1,  1] },
            { normal: [ 0,  0, -1], color: [0.16, 0.50, 0.73], corners: [-1, -1, -1, -1,  1, -1,  1,  1, -1,  1, -1, -1] },
            { normal: [ 0,  1,  0], color: [0.18, 0.80, 0.44], corners: [-1,  1, -1, -1,  1,  1,  1,  1,  1,  1,  1, -1] },
            { normal: [ 0, -1,  0], color: [0.95, 0.77, 0.06], corners: [-1, -1, -1,  1, -1, -1,  1, -1,  1, -1, -1,  1] },
            { normal: [ 1,  0,  0], color: [0.61, 0.35, 0.71], corners: [ 1, -1, -1,  1,  1, -1,  1,  1,  1,  1, -1,  1] },
            { normal: [-1,  0,  0], color: [0.09, 0.75, 0.81], corners: [-1, -1, -1, -1, -1,  1, -1,  1,  1, -1,  1, -1] }
        ];
        const halfSize = Array.from(size, axis => axis / 2);
        const vertices = new Float32Array(24 * 9);
        for (const [faceIndex, face] of faces.entries()) {
            for (let corner = 0; corner < 4; corner++) {
                const offset = (faceIndex * 4 + corner) * 9;
                for (let axis = 0; axis < 3; axis++) {
                    vertices[offset + axis] = face.corners[corner * 3 + axis] * halfSize[axis];
                }
                vertices.set(color ?? face.color, offset + 3);
                vertices.set(face.normal, offset + 6);
            }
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

        const stride = 9 * Float32Array.BYTES_PER_ELEMENT;

        // layout(location = 0): 顶点位置
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(0);

        // layout(location = 1): 顶点颜色
        gl.vertexAttribPointer(
            1,
            3,
            gl.FLOAT,
            false,
            stride,
            3 * Float32Array.BYTES_PER_ELEMENT
        );
        gl.enableVertexAttribArray(1);

        // layout(location = 2): 面法线
        gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * Float32Array.BYTES_PER_ELEMENT);
        gl.enableVertexAttribArray(2);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    /**
     * 建立父子关系。每个节点只保存自己的直接父节点和直接子节点。
     */
    setParent(parent) {
        if (this.parent) {
            const oldIndex = this.parent.children.indexOf(this);

            if (oldIndex !== -1) {
                this.parent.children.splice(oldIndex, 1);
            }
        }

        this.parent = parent;

        if (parent && !parent.children.includes(this)) {
            parent.children.push(this);
        }
    }

    setLocalMatrix(matrix) {
        this.localMatrix = matrix;
    }

    /**
     * 世界矩阵 = 父节点世界矩阵 × 当前节点局部矩阵。
     * 更新会逐级向直接子节点传递，不跨级访问。
     */
    updateWorldMatrix(parentWorldMatrix = null) {
        this.worldMatrix = parentWorldMatrix
            ? Cube.multiplyMatrices(parentWorldMatrix, this.localMatrix)
            : new Float32Array(this.localMatrix);

        for (const child of this.children) {
            child.updateWorldMatrix(this.worldMatrix);
        }
    }

    draw() {
        const gl = this.gl;

        gl.bindVertexArray(this.vertexArray);
        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(null);
    }

    dispose() {
        const gl = this.gl;

        gl.deleteBuffer(this.vertexBuffer);
        gl.deleteBuffer(this.indexBuffer);
        gl.deleteVertexArray(this.vertexArray);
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
                let value = 0;

                for (let index = 0; index < 4; index++) {
                    value += left[index * 4 + row] * right[column * 4 + index];
                }

                result[column * 4 + row] = value;
            }
        }

        return result;
    }
}
