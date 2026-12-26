# 纹理来源

## 草地

- 原作是 ambientCG 的 [Grass 004](https://ambientcg.com/view?id=Grass004)，采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。
- 从 [1K JPG 素材包](https://ambientcg.com/get?file=Grass004_1K-JPG.zip) 取出底色贴图 Grass004_1K-JPG_Color.jpg，保留 1024 × 1024 像素并重新压缩为 grass.jpg。原素材约覆盖 1.4 m × 1.4 m，可平铺。

## 魔方

- [Rubiks cube solved.jpg](https://commons.wikimedia.org/wiki/File:Rubiks_cube_solved.jpg) 由 Mike Gonzalez（TheCoffee）拍摄，Korax1214 调整配色。cube-source.jpg 是下载的原图。
- cube-atlas.jpg 是该照片的改编，采用与原图相同的 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 许可。将蓝色面透视校正为正方形，提取九块贴纸及其接缝、减弱拍摄光照，再映射为六种颜色，以便由场景的日光统一照明。
- 图集共 768 × 512 像素，每面为 256 × 256 像素。上排从左到右为 +X 蓝、−X 绿、+Y 白，下排为 −Y 黄、+Z 红、−Z 橙。

textures.js 携带两张成品贴图的相同字节，让浏览器直接打开本地页面时也能将图像传入 WebGL。上述素材许可同样适用于其内嵌副本。
