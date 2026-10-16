// 起点
var startPoint = [-0.8, -0.6];

// 终点
var endPoint = [0.8, 0.6];

// 两个端点之间插入多少个点
var middlePointCount = 8;

// 顶点着色器
var VSHADER_SOURCE = `
attribute vec2 a_Position;
void main() {
    // 将二维坐标(x,y)
    // 转换成WebGL需要的四维齐次坐标(x,y,z,w)
    gl_Position = vec4(a_Position, 0.0, 1.0);
    // 设置点的大小
    gl_PointSize = 8.0;
}
`;

// 片元着色器
var FSHADER_SOURCE = `
precision mediump float;
void main() {
    // 设置颜色 RGBA
    gl_FragColor = vec4(0.8, 0.8, 0.4, 1.0);
}
`;

function main() {

    // 获取Canvas
    var canvas = document.getElementById('webgl-myname');

    // 获取WebGL 1上下文
    var gl = canvas.getContext('webgl');

    // 创建顶点着色器
    var vertexShader =gl.createShader(gl.VERTEX_SHADER);

    gl.shaderSource(vertexShader,VSHADER_SOURCE);

    gl.compileShader(vertexShader);

    // 创建片元着色器
    var fragmentShader =gl.createShader(gl.FRAGMENT_SHADER);

    gl.shaderSource(fragmentShader,FSHADER_SOURCE);

    gl.compileShader(fragmentShader);

    // 创建Program
    var program =gl.createProgram();

    gl.attachShader(program,vertexShader);

    gl.attachShader(program,fragmentShader);

    gl.linkProgram(program);

    // 使用Shader程序
    gl.useProgram(program);

    // 计算直线上的点
    var points = [];
    var totalPointCount =middlePointCount + 2;

    for (var i = 0;i < totalPointCount;i++) {
        var t =i /(totalPointCount - 1);

        // 计算x坐标
        var x =startPoint[0]+t *(endPoint[0]-startPoint[0]);
        // 计算y坐标
        var y =startPoint[1]+t *(endPoint[1]-startPoint[1]);
        points.push(x);
        points.push(y);
    }

    // 转换成Float32Array
    var vertices =new Float32Array(points);

    // 创建Buffer
    var vertexBuffer =gl.createBuffer();

    // 绑定Buffer
    gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);

    // 将数据传入Buffer
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);

    // 找到Shader中的a_Position
    var a_Position =gl.getAttribLocation(program,'a_Position');

    // 告诉WebGL如何读取Buffer
    gl.vertexAttribPointer(a_Position,2,gl.FLOAT,false,0,0);

    // 开启a_Position
    gl.enableVertexAttribArray(a_Position);

    // 设置Canvas绘制区域
    gl.viewport(0,0,canvas.width,canvas.height);

    // 设置背景颜色
    gl.clearColor(0.0,0.0,0.0,1.0);

    // 清空Canvas
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 画直线
    gl.drawArrays(gl.LINE_STRIP,0,totalPointCount);

    // 画所有点
    gl.drawArrays(gl.POINTS,0,totalPointCount);
}