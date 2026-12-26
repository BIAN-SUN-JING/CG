# WebGL2 茶壶离屏渲染与立方体纹理映射
打开 TeapotOutLine.html。第一遍渲染茶壶到帧缓冲，第二遍更新立方体各面纹理。
茶壶基础程序与控制点来自 Edward Angel、Dave Shreiner 的教材示例（https://github.com/esangel/WebGL/tree/master/Chap11），patches.js 与该 MIT 版本字节一致，vertices.js 中 306 个控制点与该版本一致。FBO 与立方体纹理为课程练习改造。
公开版本保留练习的 HTML/JS，Common 目录使用上述 MIT 版本 MV.js 和少量接口适配、独立 WebGL2 shader 编译函数，不再包含未确认再分发许可的课程原始 Common 文件。许可证见 LICENSE-THIRD-PARTY.md。