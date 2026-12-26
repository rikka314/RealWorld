# RealWorld 场景漫游

[打开漫游](https://rikka314.github.io/RealWorld/) · [校图书馆 · Harness](https://rikka314.github.io/RealWorld/?scene=library-h) · [校图书馆 · 无 Harness](https://rikka314.github.io/RealWorld/?scene=library-c)

选角色、选场景，点「开始漫游」。两个版本均从香港中文大学（深圳）图书馆二层中庭进入。左上角可换版本，右上角可看按键和进入全屏。角色与场景偏好保存在当前浏览器中。

| 操作 | 键鼠 |
| --- | --- |
| 移动、加速、蹲下 | W A S D、Shift、C |
| 转向 | 单击锁定鼠标，Esc 释放。也可直接拖动或用方向键 |
| 跳跃 | 单击空格 |
| 开启或退出飞行 | 300 毫秒内按两次空格 |
| 飞行中升降 | 按住空格上升，Shift 或 C 下降 |
| 换楼层、回到当前楼层起点 | 1 至 6、R |
| 返回选角 | J |

手机用左侧摇杆移动，右侧拖动转向，上箭头跳跃，连点两次或点纸飞机切换飞行。

## 场景

这里展示的是两个用 6.3 Astra 建模的独立实验结果。建筑依据公开资料推定，存在尺寸、布局与通行差异。页面与校方无隶属关系，模型不用于实际导航。碰撞采样间距为水平 10 厘米、竖向 4 厘米。飞行可穿过几何，退出飞行时若没有安全落点将返回上次所在楼层。建筑的部分门窗为固定几何。

| 版本 | 原模型 SHA-256 | 三角面数（含实例） |
| --- | --- | ---: |
| Harness | a9fe3139dbab59f97f21b35c9897f55eb66b9ea3e0378cbb12cefb6313e0a1ec | 6,389,094 |
| 无 Harness | acdf53939beecf5c2b56e6fed0e415faf13da38c7b4248e7dc90bd5fc083f1f1 | 2,673,209 |

这是纯静态单人站点。请使用支持 WebGL 2、Import Maps 和 DecompressionStream 的现代浏览器。可以用 `python -m http.server 4386 --bind 127.0.0.1` 在本机预览。新增场景由 scenes.json 登记，资源在 assets/scenes，使用 Y 向上、以米为单位的自包含静态 GLB。每版包含网页模型包、碰撞数据、场景背景和缩略图。

## 素材

- [Three.js](https://threejs.org/) r169，含 GLTFLoader 和 BufferGeometryUtils。[MIT 许可](vendor/THREE-LICENSE.txt)。
- 角色、纹理和动作来自 [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)。本项目由原始 FBX 烘焙动作，生成角色预览。[Microsoft MIT 许可](assets/people/LICENSE.md)。
- Harness 版采用 [Poly Haven](https://polyhaven.com/license)、[ambientCG](https://docs.ambientcg.com/license/) 的 CC0 素材、[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 的公共领域地图数据和自制文字图集。对照版使用程序材质。选角页展示的建筑画面来自对应模型的渲染。
- 图纸、现场照片、实验记录和私人邀请数据均不包含在发布包中。
