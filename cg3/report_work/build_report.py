from copy import deepcopy
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

from lxml import etree


REFERENCE = Path(r"C:\Users\10296\Downloads\实验1_WebGL绘制直线_实验报告.docx")
OUTPUT = Path(r"D:\CG\cg3\实验2_WebGL层级Cube与弯曲控制_实验报告.docx")

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
XML_NS = "http://www.w3.org/XML/1998/namespace"
NS = {"w": W_NS}


CONTENT = [
    "实验2  WebGL层级Cube与弯曲控制",
    "课程名称：计算机图形学    实验日期：2026－10－16",
    "班级：____________    姓名：____________    学号：____________",
    "一、实验目的",
    "1、了解 WebGL2 中三维立方体的顶点组织、索引绘制、深度检测与透视投影流程。",
    "2、掌握将 Cube 封装为独立 JavaScript 类的方法，使几何数据、GPU 缓冲区和层级状态集中管理。",
    "3、掌握平移、旋转、缩放、透视投影矩阵的构造与乘法顺序，理解局部矩阵和世界矩阵的区别。",
    "4、实现三级 Cube 父子层级、向上生长、逐级缩放、固定间距和滑条弯曲控制，并保留鼠标拖动观察功能。",
    "二、实验步骤",
    "1、建立 HTML 页面并创建 Canvas 与角度滑条",
    "建立 HTML 页面，以 600×600 的 Canvas 作为 WebGL2 绘图区域，在 Canvas 下方放置角度滑条，并按 Cube.js、main.js 的顺序加载脚本。",
    """<body onload="main()">
    <canvas id="webgl" width="600" height="600"></canvas>
    <div class="controls">
        <label for="bendAngle">弯曲角度</label>
        <input id="bendAngle" type="range"
               min="-90" max="90" value="0">
        <output id="bendValue">0°</output>
    </div>
    <script src="Cube.js"></script>
    <script src="main.js"></script>
</body>""",
    "Canvas 提供三维图形绘制区域；range 控件输出 -90° 到 90° 的弯曲角度。Cube.js 必须先加载，使 main.js 创建节点时能够直接使用 Cube 类。",
    "2、获取 WebGL2 上下文并编写着色器",
    "入口函数通过 getContext('webgl2') 获取绘图上下文。顶点着色器接收位置和颜色，并使用统一变量 u_MvpMatrix 完成模型、观察和投影变换；片元着色器输出插值后的颜色。",
    """const VSHADER_SOURCE = `#version 300 es
layout(location = 0) in vec3 a_Position;
layout(location = 1) in vec3 a_Color;
uniform mat4 u_MvpMatrix;
out vec3 v_Color;
void main() {
    gl_Position = u_MvpMatrix * vec4(a_Position, 1.0);
    v_Color = a_Color;
}`;

const FSHADER_SOURCE = `#version 300 es
precision mediump float;
in vec3 v_Color;
out vec4 outColor;
void main() {
    outColor = vec4(v_Color, 1.0);
}`;""",
    "layout(location) 固定两个顶点属性的位置。每个顶点首先乘以 MVP 矩阵得到裁剪空间坐标，顶点颜色再由光栅化阶段插值并送入片元着色器。初始化阶段调用 gl.enable(gl.DEPTH_TEST)，使遮挡关系按照深度缓冲区正确处理。",
    "3、在独立文件中封装 Cube 类和几何数据",
    "Cube.js 中定义 Cube 类。构造函数保存 WebGL2 上下文、索引数量、父节点、直接子节点、局部矩阵和世界矩阵，并准备立方体的顶点和索引数据。",
    """class Cube {
    constructor(gl) {
        this.gl = gl;
        this.indexCount = 36;
        this.parent = null;
        this.children = [];
        this.localMatrix = Cube.createIdentityMatrix();
        this.worldMatrix = Cube.createIdentityMatrix();

        this.vertexArray = gl.createVertexArray();
        this.vertexBuffer = gl.createBuffer();
        this.indexBuffer = gl.createBuffer();
    }
}""",
    "立方体共有 6 个面，每个面使用 4 个独立顶点，便于为不同面设置颜色。每个面由两个三角形构成，因此索引数组包含 36 个索引。",
    "4、创建 VAO、顶点缓冲区和索引缓冲区",
    "Cube 构造函数为每个实例创建 VAO、顶点缓冲区和索引缓冲区。顶点位置和颜色交错排列，一个顶点占用 6 个 float。",
    """this.vertexArray = gl.createVertexArray();
this.vertexBuffer = gl.createBuffer();
this.indexBuffer = gl.createBuffer();

gl.bindVertexArray(this.vertexArray);
gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride,
    3 * Float32Array.BYTES_PER_ELEMENT);
gl.enableVertexAttribArray(1);

gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);""",
    "位置属性从每个顶点的前 3 个 float 读取，颜色属性从后 3 个 float 读取。索引缓冲区记录三角形顶点次序，绘制时使用 drawElements()。",
    "5、为 Cube 增加父子关系和世界矩阵更新",
    "setParent() 只建立当前节点和直接父节点之间的关系；updateWorldMatrix() 接收父节点世界矩阵，计算当前世界矩阵后，再把结果传给直接子节点。",
    """setParent(parent) {
    this.parent = parent;
    if (parent && !parent.children.includes(this)) {
        parent.children.push(this);
    }
}

updateWorldMatrix(parentWorldMatrix = null) {
    this.worldMatrix = parentWorldMatrix
        ? Cube.multiplyMatrices(parentWorldMatrix, this.localMatrix)
        : new Float32Array(this.localMatrix);

    for (const child of this.children) {
        child.updateWorldMatrix(this.worldMatrix);
    }
}""",
    "递归更新遵循 world = parentWorld × local。子子节点不直接读取根节点，而是只接收子节点传入的世界矩阵，因此每一级坐标变换都由直接父节点叠加而来。",
    "6、构造三维变换矩阵和透视投影矩阵",
    "程序分别实现平移、缩放、绕 X/Y/Z 轴旋转、透视投影和 4×4 矩阵乘法。矩阵按 WebGL 使用的列主序存储。",
    """function createScaleMatrix(scale) {
    return new Float32Array([
        scale, 0,     0,     0,
        0,     scale, 0,     0,
        0,     0,     scale, 0,
        0,     0,     0,     1
    ]);
}

function multiplyMatrices(left, right) {
    const result = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
        for (let row = 0; row < 4; row++) {
            for (let i = 0; i < 4; i++) {
                result[column * 4 + row] +=
                    left[i * 4 + row] * right[column * 4 + i];
            }
        }
    }
    return result;
}""",
    "渲染时先得到 projection × view，再与每个节点的 worldMatrix 相乘。变换顺序从右向左作用于顶点，必须与层级关系和连接点位置保持一致。",
    "7、创建三级节点并设置逐级缩放",
    "创建父节点、子节点和子子节点三个 Cube。父节点相对原始立方体缩放为 0.3；每一级子节点的边长均为其直接父节点的 0.8 倍。",
    """const parentCube = new Cube(gl);
const childCube = new Cube(gl);
const grandchildCube = new Cube(gl);

childCube.setParent(parentCube);
grandchildCube.setParent(childCube);

const cubes = [parentCube, childCube, grandchildCube];
const parentScale = 0.3;
const childScale = 0.8;""",
    "由于缩放矩阵会随父节点世界矩阵继续向下传递，子节点实际边长为原始 Cube 的 0.3×0.8，子子节点实际边长为 0.3×0.8×0.8。",
    "8、计算向上生长和节点间距",
    "子节点沿父节点局部 Y 轴正方向生长。基础 Cube 坐标范围为 -1 到 1，父节点上表面位于 y=1；子节点缩放后的半边长为 scale，节点表面间隔也取 scale。",
    """function createAttachedCubeMatrix(jointAngle, scale) {
    const gap = scale;

    return multiplyMatrices(
        createTranslationMatrix(0, 1 + gap, 0),
        multiplyMatrices(
            createRotationZMatrix(jointAngle),
            multiplyMatrices(
                createTranslationMatrix(0, scale, 0),
                createScaleMatrix(scale)
            )
        )
    );
}""",
    "局部矩阵先移动到父节点上表面并增加间隔，再绕连接支点旋转，最后移动到子节点中心并缩放。这样在任意弯曲角度下都能保持层级关系。",
    "9、使用滑条控制弯曲角度并完成绘制",
    "滑条输入值转换为弧度，作为每一级子节点相对其直接父节点的局部 Z 轴转角。修改角度后重新计算整个层级世界矩阵并绘制三个 Cube。",
    """let bendAngle = 0;

bendAngleControl.addEventListener('input', function () {
    const degrees = Number(bendAngleControl.value);
    bendAngle = degrees * Math.PI / 180;
    bendValue.value = degrees + '°';
    updateAndRender();
});

function updateAndRender() {
    childCube.setLocalMatrix(
        createAttachedCubeMatrix(bendAngle, childScale));
    grandchildCube.setLocalMatrix(
        createAttachedCubeMatrix(bendAngle, childScale));
    parentCube.updateWorldMatrix();
    render();
}""",
    "根节点不发生局部弯曲。子节点旋转 bendAngle，子子节点在继承子节点世界变换后再旋转 bendAngle，因此层级越深，弯曲角度的累积效果越明显。",
    "三、实验涉及 API 调用",
    "1、canvas.getContext('webgl2')",
    "从 Canvas 获取 WebGL2 绘图上下文，返回的 gl 对象是创建资源、设置状态和发出绘制命令的入口。",
    "2、gl.createShader(type)",
    "创建顶点着色器或片元着色器对象。",
    "3、gl.shaderSource(shader, source)",
    "把 GLSL ES 3.00 源代码写入指定 Shader。",
    "4、gl.compileShader(shader)",
    "编译 Shader，并生成可供 Program 链接的着色器对象。",
    "5、gl.createProgram()",
    "创建 Program 对象，用于组合顶点着色器和片元着色器。",
    "6、gl.attachShader(program, shader)",
    "把已经编译的 Shader 附加到 Program。",
    "7、gl.linkProgram(program)",
    "链接 Program，使顶点着色器和片元着色器组成完整的 GPU 绘制程序。",
    "8、gl.useProgram(program)",
    "指定后续绘制使用的 Program。",
    "9、gl.createVertexArray()",
    "创建 VAO，用于记录顶点属性配置以及索引缓冲区绑定状态。",
    "10、gl.bindVertexArray(vertexArray)",
    "绑定 VAO，使后续顶点属性和索引缓冲区配置写入该对象。",
    "11、gl.createBuffer()",
    "创建顶点缓冲区或索引缓冲区对象。",
    "12、gl.bindBuffer(target, buffer)",
    "把 Buffer 绑定到 ARRAY_BUFFER 或 ELEMENT_ARRAY_BUFFER 目标。",
    "13、gl.bufferData(target, data, usage)",
    "把 Float32Array 或 Uint16Array 数据上传到当前绑定的 Buffer。",
    "14、gl.vertexAttribPointer(...)",
    "规定交错顶点数据的分量数量、类型、步长和起始偏移。",
    "15、gl.enableVertexAttribArray(index)",
    "启用指定位置的顶点属性数组。",
    "16、gl.uniformMatrix4fv(location, false, matrix)",
    "把当前 Cube 的 MVP 矩阵写入顶点着色器统一变量。",
    "17、gl.drawElements(mode, count, type, offset)",
    "按照索引缓冲区中的次序绘制三角形。本实验使用 36 个 UNSIGNED_SHORT 索引组成立方体六个面。",
    "四、核心算法和技术细节",
    "1、Cube 顶点组织与索引绘制",
    "每个面使用 4 个独立顶点，同一面的 4 个顶点使用相同颜色。六个面共 24 个顶点，每个顶点包含三维位置和 RGB 颜色。",
    "索引数组按每面两个三角形的顺序保存 36 个索引。使用索引绘制可以让三角形复用同一面的顶点数据，并清楚表达面的组成顺序。",
    """draw() {
    const gl = this.gl;
    gl.bindVertexArray(this.vertexArray);
    gl.drawElements(
        gl.TRIANGLES,
        this.indexCount,
        gl.UNSIGNED_SHORT,
        0
    );
    gl.bindVertexArray(null);
}""",
    "2、局部矩阵与世界矩阵的逐级叠加",
    "局部矩阵只描述节点相对直接父节点的平移、旋转和缩放。世界矩阵描述节点最终位于整个场景中的位置，其计算式为 world = parentWorld × local。",
    """parentCube.updateWorldMatrix();

// Cube.updateWorldMatrix() 内部
this.worldMatrix = parentWorldMatrix
    ? Cube.multiplyMatrices(parentWorldMatrix, this.localMatrix)
    : new Float32Array(this.localMatrix);

for (const child of this.children) {
    child.updateWorldMatrix(this.worldMatrix);
}""",
    "从根节点开始递归后，子节点只接收 parentCube.worldMatrix，子子节点只接收 childCube.worldMatrix。任何父节点变换都会自然传递到后代，同时后代仍可叠加自身局部变换。",
    "3、向上生长、缩放和间距计算",
    """const parentScale = 0.3;
const childScale = 0.8;

// 子节点实际比例：0.3 × 0.8
// 子子节点实际比例：0.3 × 0.8 × 0.8
const gap = childScale;
const toPivot = createTranslationMatrix(
    0,
    1 + gap,
    0
);""",
    "基础 Cube 的半边长为 1。对子节点使用 scale=0.8 后，其半边长为 0.8，自身完整边长为 1.6，因此要求的“自身大小二分之一”间隔正好等于 0.8。",
    "对子子节点重复同一局部规则。由于 childCube.worldMatrix 已包含 0.8 的缩放，子子节点的位移、间隔和尺寸都会在子节点坐标系中按比例缩小。",
    "4、弯曲角度的层级累积",
    "滑条给出的角度是局部角度。若滑条为 θ，子节点相对根节点旋转 θ；子子节点相对子节点再旋转 θ，因此子子节点相对根节点累计旋转 2θ。",
    """childCube.setLocalMatrix(
    createAttachedCubeMatrix(bendAngle, childScale)
);

grandchildCube.setLocalMatrix(
    createAttachedCubeMatrix(bendAngle, childScale)
);

parentCube.updateWorldMatrix();""",
    "这种实现没有跨级访问。根节点更新后，变换按父节点、子节点、子子节点的顺序传递，满足每个子节点坐标变换都由其直接父节点叠加而来的要求。",
    "五、实验结果截图",
    "",
    "附录：核心代码",
    """// 建立三级 Cube 层级
const parentCube = new Cube(gl);
const childCube = new Cube(gl);
const grandchildCube = new Cube(gl);

childCube.setParent(parentCube);
grandchildCube.setParent(childCube);

const cubes = [parentCube, childCube, grandchildCube];
const parentScale = 0.3;
const childScale = 0.8;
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

    childCube.setLocalMatrix(
        createAttachedCubeMatrix(
            bendAngle,
            childScale
        )
    );

    grandchildCube.setLocalMatrix(
        createAttachedCubeMatrix(
            bendAngle,
            childScale
        )
    );

    parentCube.updateWorldMatrix();
}

function createAttachedCubeMatrix(jointAngle, scale) {
    const gap = scale;

    return multiplyMatrices(
        createTranslationMatrix(0, 1 + gap, 0),
        multiplyMatrices(
            createRotationZMatrix(jointAngle),
            multiplyMatrices(
                createTranslationMatrix(0, scale, 0),
                createScaleMatrix(scale)
            )
        )
    );
}

function render() {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    for (const cube of cubes) {
        const mvpMatrix = multiplyMatrices(
            viewProjectionMatrix,
            cube.worldMatrix
        );
        gl.uniformMatrix4fv(
            uMvpMatrix,
            false,
            mvpMatrix
        );
        cube.draw();
    }
}

bendAngleControl.addEventListener('input', function () {
    const angleInDegrees = Number(bendAngleControl.value);
    bendAngle = angleInDegrees * Math.PI / 180;
    bendValue.value = angleInDegrees + '°';
    updateHierarchyMatrices();
    render();
});

// Cube 类中的层级更新方法
updateWorldMatrix(parentWorldMatrix = null) {
    this.worldMatrix = parentWorldMatrix
        ? Cube.multiplyMatrices(
            parentWorldMatrix,
            this.localMatrix
        )
        : new Float32Array(this.localMatrix);

    for (const child of this.children) {
        child.updateWorldMatrix(this.worldMatrix);
    }
}""",
]


def replace_paragraph_text(paragraph, text):
    first_run = paragraph.find("w:r", NS)
    run_properties = None
    if first_run is not None:
        original_properties = first_run.find("w:rPr", NS)
        if original_properties is not None:
            run_properties = deepcopy(original_properties)

    paragraph_properties = paragraph.find("w:pPr", NS)
    for child in list(paragraph):
        if child is not paragraph_properties:
            paragraph.remove(child)

    run = etree.SubElement(paragraph, f"{{{W_NS}}}r")
    if run_properties is not None:
        run.append(run_properties)

    lines = text.split("\n")
    for index, line in enumerate(lines):
        text_node = etree.SubElement(run, f"{{{W_NS}}}t")
        text_node.set(f"{{{XML_NS}}}space", "preserve")
        text_node.text = line
        if index < len(lines) - 1:
            etree.SubElement(run, f"{{{W_NS}}}br")


def build():
    with ZipFile(REFERENCE, "r") as source:
        document_xml = source.read("word/document.xml")
        root = etree.fromstring(document_xml)
        paragraphs = root.xpath("/w:document/w:body/w:p", namespaces=NS)

        if len(paragraphs) != len(CONTENT):
            raise RuntimeError(
                f"Template paragraph count {len(paragraphs)} does not match "
                f"content count {len(CONTENT)}"
            )

        for paragraph, text in zip(paragraphs, CONTENT):
            replace_paragraph_text(paragraph, text)

        updated_xml = etree.tostring(
            root,
            xml_declaration=True,
            encoding="UTF-8",
            standalone=True,
        )

        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as target:
            for item in source.infolist():
                data = updated_xml if item.filename == "word/document.xml" else source.read(item.filename)
                target.writestr(item, data)

    print(OUTPUT)


if __name__ == "__main__":
    build()
