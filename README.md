![RealWorld · 校园场景漫游](.github/readme/banner.svg)

**[开始漫游](https://rikka314.github.io/RealWorld/) · [一起游览](#一起游览) · [键鼠与手机操作](#操作) · [模型资料](#场景)**

从香港中文大学（深圳）图书馆二层中庭出发，步行或飞行探索六层空间。切换四个版本，比较不同模型和建模方式下的空间布局。

## 选择图书馆

点击渲染图进入对应版本。想和朋友碰面，请选同一张图，并在选角页开启「公开联机」。想独自游览，可在进入前关闭联机。

| 使用 Harness | 未使用 Harness |
| :---: | :---: |
| [![6.3 Astra 使用 Harness 的图书馆](assets/scenes/library-h-thumb.webp)](https://rikka314.github.io/RealWorld/?scene=library-h) | [![6.3 Astra 未使用 Harness 的图书馆](assets/scenes/library-c-thumb.webp)](https://rikka314.github.io/RealWorld/?scene=library-c) |
| [6.3 Astra · 启用](https://rikka314.github.io/RealWorld/?scene=library-h) | [6.3 Astra · 未启用](https://rikka314.github.io/RealWorld/?scene=library-c) |
| [![6 Astra 使用 Harness 的图书馆](assets/scenes/library-6-h-thumb.webp)](https://rikka314.github.io/RealWorld/?scene=library-6-h) | [![6 Astra 未使用 Harness 的图书馆](assets/scenes/library-6-c-thumb.webp)](https://rikka314.github.io/RealWorld/?scene=library-6-c) |
| [6 Astra · 启用](https://rikka314.github.io/RealWorld/?scene=library-6-h) | [6 Astra · 未启用](https://rikka314.github.io/RealWorld/?scene=library-6-c) |

选好角色后点「开始漫游」。点左上角的版本名切换场景，会保留角色和当前楼层。角色、场景与联机偏好保存在当前浏览器中。

> 建筑依据公开资料推定，与实地有差异。本项目与校方无隶属关系，请勿用作实际导航。

## 一起游览

进入同一场景、同一模型版本的访客会自动相遇，无需邀请码。Harness 与无 Harness 版各自独立。头顶显示角色和临时编号，选了相同角色也能分辨。按 P 或点左上角人数可查看同伴所在楼层，点「到身边」会寻找附近能站立或悬停的位置。切回单人或返回选角会退出联机。

联机通过 [EMQX 公共 MQTT 服务](https://www.emqx.com/en/mqtt/public-mqtt5-broker) 交换临时编号、角色、场景内坐标、朝向、动作和同步时间信息。任何人均可订阅或向公开频道发送消息。网站不要求登录，访客身份未经认证。每个浏览器最多显示 32 位同伴。网络受限或服务不稳定时会自动重连，期间可继续漫游。希望独自游览时，在选角页关闭「公开联机」即可。

## 操作

| 操作 | 键鼠 |
| --- | --- |
| 移动、加速、蹲下 | W A S D、Shift、C |
| 转向 | 单击锁定鼠标，Esc 释放。也可直接拖动或用方向键 |
| 跳跃 | 单击空格 |
| 开启或退出飞行 | 300 毫秒内按两次空格 |
| 飞行中升降 | 按住空格上升，Shift 或 C 下降 |
| 换楼层、回到当前楼层起点 | 1 至 6、R |
| 查看同伴、会合或切换单人 | P 或点左上角人数 |
| 返回选角 | J |

手机用左侧摇杆移动，右侧拖动转向，上箭头跳跃，连点两次或点纸飞机切换飞行。

## 场景

这里展示 6.3 Astra 和 6 Astra 各自使用与未使用 Harness 的四份建模结果。建筑尺寸、布局与通行情况可能与实地不同。碰撞采样间距为水平 10 厘米、竖向 4 厘米。飞行可穿过几何，退出飞行时若没有安全落点将返回上次所在楼层。建筑的部分门窗为固定几何。

| 版本 | 原模型 SHA-256 | 三角面数（含实例） |
| --- | --- | ---: |
| 6.3 Astra · Harness | a9fe3139dbab59f97f21b35c9897f55eb66b9ea3e0378cbb12cefb6313e0a1ec | 6,389,094 |
| 6.3 Astra · 无 Harness | acdf53939beecf5c2b56e6fed0e415faf13da38c7b4248e7dc90bd5fc083f1f1 | 2,673,209 |
| 6 Astra · Harness | 465d9c9d843032c30e950962074246e2ad07eb5d744e0f1cac7cb7ffb9550ab7 | 15,651,352 |
| 6 Astra · 无 Harness | 1d05437b84aadd6bedf60fcd29d6e8a122387ad8294546f084530eb032412f1e | 941,788 |

6 Astra 的 Harness 网页版按材质与空间位置合并绘制，重复家具采用 GPU 实例化，保留原模型的三角面。玻璃和水面以透明混合近似折射。碰撞数据仍由合并前的几何生成，部分通道存在原模型的遮挡，可通过楼层按钮或飞行查看。

## 本地预览

网页和模型由 GitHub Pages 静态托管。请使用支持 WebGL 2、Import Maps 和 DecompressionStream 的现代浏览器。在仓库根目录运行下列命令，打开 [本机预览](http://127.0.0.1:4386/)。

```sh
python -m http.server 4386 --bind 127.0.0.1
```

预览和线上使用不同的公共联机频道。新增场景由 [scenes.json](scenes.json) 登记，资源在 [assets/scenes](assets/scenes)，使用 Y 向上、以米为单位的自包含静态 GLB。每版包含网页模型包、碰撞数据、场景背景和缩略图。

## 素材

- [Three.js](https://threejs.org/) r169，含 GLTFLoader 和 BufferGeometryUtils。[MIT 许可](vendor/THREE-LICENSE.txt)。
- 角色、纹理和动作来自 [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)。本项目由原始 FBX 烘焙动作，生成角色预览。[Microsoft MIT 许可](assets/people/LICENSE.md)。
- 两个 Harness 版均使用 [Poly Haven](https://polyhaven.com/license) 的 CC0 素材。6 Astra 版使用大理石与樱桃木纹理。6.3 Astra 版还采用 [ambientCG](https://docs.ambientcg.com/license/) 的 CC0 素材、[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 的公共领域地图数据和自制文字图集。两个无 Harness 版均使用程序材质。选角页的建筑画面来自对应模型的渲染。
- 图纸、现场照片、实验记录和私人邀请数据均不包含在发布包中。
