
//顶点着色器程序
var VSHADER_SOURCE =
    'void main() {\n' +
    'gl_Position = vec4(0.5, 0.5, 0.0, 1.0);\n' + //设置坐标
    'gl_Position = vec4(-0.5, 0.5, 0.0, 1.0);\n' + //设置坐标
    'gl_PointSize =5.0;\n' + //设置尺寸
    '}\n';

//片元着色器程序
var FSHADER_SOURCE =
    'void main(){\n' +
    'gl_FragColor = vec4(0.2, 0.5, 0.4, 1.0);\n' + //设置颜色
    '}\n';

function main() {

    var canvas = document.getElementById('webgl-myname');

    //获取WebGL绘图上下文
    /** @type {WebGLRenderingContext} */
    var gl = canvas.getContext('webgl2');
    if (!gl) {
        console.log('Failed to get the rendering context for WebGL');
        alert("WebGL 2.0 isn't available");
        return;
    }


    //创建顶点着色器
    var vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, VSHADER_SOURCE);
    gl.compileShader(vertexShader);

    //创建片元着色器
    var fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, FSHADER_SOURCE);
    gl.compileShader(fragmentShader);

    //创建WebGL GPU上的程序对象
    var program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.useProgram(program);



    //设置WebGL状态数据
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    //Draw Call
    gl.drawArrays(gl.POINTS, 0, 8);
    


    //Test Second Canvas
    // var canvas = document.getElementById('webgl2-myname');
    // var gl2 = canvas.getContext('webgl2');
    // gl2.clearColor(1.0, 0.0, 0.0, 1.0);
    // gl2.clear(gl2.COLOR_BUFFER_BIT);
    
}