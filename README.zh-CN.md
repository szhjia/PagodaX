# PagodaX

[English](README.md) · 简体中文

**一座古塔，一次新的远行。**

九台引擎托起水墨长安里的七层大雁塔。用 78 秒飞越云层，在卫星镜头里回望地球，最后降落在月球静海。

[在线体验](https://szhjia.github.io/PagodaX/) · [影像来源与署名](docs/references/SOURCES.md)

![PagodaX 发射控制台](docs/preview.zh-CN.png)

## 体验

- **水墨长安**。雁阵掠过远山，松林与城阙沿水岸展开。塔身逐层收分，放大可见砖砌壁柱、拱券、木栏、叠涩檐和塔刹牵索。
- **取景与回看**。双击画面可围绕指针放大，再次双击回到自动构图。悬停时间轴可预览阶段与秒数。发射后可用发射键旁的按钮暂停或继续，主镜头获得焦点时也可按空格。
- **四个机位**。机位栏只提供当前可用的视角。在长安可看地面和近景，升空后近景切为跟拍，入轨后可切卫星，下降时可选月面和卫星俯拍。切换角度保留播放进度。若塔飞出当前机位的覆盖范围，导播会自动接手。用时间轴跳转航段。
- **卫星合影**。点击“入轨”跳到第 48 秒。暂停、调整构图，点击相机图标即可保存一张不含仪表和字幕的 PNG。
- **静海着陆**。第 59 至 65 秒，导播镜头跟住塔身，月球的弧线逐渐展开为静海的地平线。第 62 秒开始最后 110 米的下降。支架展开，第 72 秒接地。尘土落下后，塔内灯火由下至上亮起。结尾仍可切换机位、取景或重播。
- **原创配乐《月下长安》**。浏览器使用 Web Audio 合成立体声。音符按钮单独控制配乐，扬声器控制全部声音。暂停、回拨和切换标签页时，配乐跟随播放进度。
- **拟态发射键**：LAUNCH 按下后保持下陷，橘色文字带轻微光晕，播放结束恢复并自动弹起。支持时间轴回拨与阶段跳转。
- **镜头控制**：默认自动构图；手动支持 1–5 倍变焦，放大后通过拖动或方向键平移，范围限制在画卷边缘内。
- **四组仪表**。点击文字查看飞行剖面、推进剂余量、引擎状态和飞行预测。离地后每 3 秒自动切换，暂停时可手动查看。入轨后预测图切换为地月航线与着陆倒计时。高度以较近的天体为参照，剖面图采用对数刻度。
- **云雾变化**。点火时塔前的雾气向两侧散开，升空后远山渐明。
- **中英文切换**：界面默认英文，页眉可切换简体中文，不重置飞行；语言和静音选择保存在本机。
- **实际加载进度**。加载页统计七张场景影像和首帧渲染的完成状态，最短展示 1.5 秒。资源准备好且达到最短时长后，再以 600 毫秒平滑淡出并进入控制台。减少动态偏好下跳过淡出动画。

桌面根据视口宽高适配整块控制台，保持摄像头 1.95:1 的比例。小屏保留自然滚动与独立跟踪画面。首次点击发射后启用声音，可随时静音。

<details>
<summary>加载页预览</summary>

![PagodaX 加载页](docs/loading.png)

</details>

## 本地运行

建议使用 Node.js 24 LTS 和 npm。不需要后端、API 密钥或环境变量文件。

```sh
npm ci
npm run dev
```

打开 Vite 输出的本地地址。生产构建与预览：

```sh
npm run build
npm run preview
```

## 部署

[Pages 工作流](.github/workflows/pages.yml) 先运行单元测试并构建，再发布 `dist/`。推送到 `main` 自动部署，也可从 GitHub Actions 手动触发。Fork 后，在 **Settings → Pages → Source** 中选择 **GitHub Actions**。资源采用相对路径，无须将仓库名写死。

发布目录包含运行时所需的水墨素材、地月贴图、静帧和图标。

## 验证

```sh
npm test
npm run test:e2e
npm run build
npm run test:deployment -- https://szhjia.github.io/PagodaX/
```

浏览器测试使用项目锁定的 Playwright 和已安装的 Google Chrome，无须重复下载浏览器。安装依赖时可设置 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`。

`npm run check:assets` 是额外的本地素材溯源检查，需要 `data/` 中的原始照片；原图不进入公开仓库。公开仓库已经包含运行、构建和测试网页所需的全部资源。

## 图片与加载

七张 WebP 分别承载山体明暗、城阙、水岸、纸纹、地球昼夜和月球表面。另有飞行器标记和一张用于 WebGL 不可用时的水墨静帧。正常运行直接加载仓库中的资源。

如需重新制作，先按 [landscape.py](scripts/landscape.py) 开头的命令用 Blender 和 cwebp 生成山体。以下命令在项目根目录执行，导出静帧时需先启动本地开发服务器。

```sh
node scripts/paint-scroll.js
node scripts/export-scroll.js http://127.0.0.1:5173/
blender -b --factory-startup --python-exit-code 1 -P scripts/export-tower.py
```

最后一条命令从网页几何导出独立的建筑模型和渲染图至本机的 `artwork-source/`。该目录由 Git 忽略。

本地开发服务器运行在 5173 端口时，执行 `node scripts/export-journey.js` 可将四张无字幕 PNG 和立体声 WAV 配乐保存到 `artwork-source/flight/`。也可以用第一个参数指定输出目录。

如已安装 FFmpeg，可加上 `--film` 导出 78 秒的 MP4（1872 × 960，每秒 24 帧）。短片只保留配乐，第 15 秒切到跟拍，让塔身离开广场后仍留在画面内。若目录中已有 `PagodaX.mp4`，请另选目录。

## 实现

| 位置 | 用途 |
| --- | --- |
| `src/flight.js` | 动画、遥测与声音共用的确定性任务时钟 |
| `src/renderer.js`、`src/shaders.js` | Three.js 渲染、水墨合成与光照 |
| `src/masonry.js`、`src/tower.js` | 七层砖塔、拱门、檐口与塔刹 |
| `src/camera-control.js`、`src/camera-deck.js`、`src/shots.js` | 切换机位、构图、变焦和平移 |
| `src/sky.js`、`src/moonscape.js` | 星野、地月光照、月面地形、着陆支架与扬尘 |
| `src/audio.js`、`src/score.js` | 引擎声、配乐和音画同步 |
| `src/forecast.js` | 爬升、近地轨道和地月航线 |
| `src/geese.js` | 随任务时钟运动的雁阵 |
| `src/i18n.js` | 英文与简体中文文案 |
| `public/assets/` | 优化后的网页影像 |
| `tests/` | 单元与浏览器回归测试 |

四个机位在同一 WebGL 画布中渲染同一座塔。塔的比例参考正面和斜侧面照片，遮挡处按可见结构推定。实拍参考资料保存在发布目录之外。

## 创作与署名

场景属于艺术创作。入轨和地月转移经过时间压缩，飞行读数、天体大小、静海地形和能见度均来自演出设定。地球和月球贴图的 NASA 来源及制作说明详见 [SOURCES.md](docs/references/SOURCES.md)。

工程使用 [Three.js](https://threejs.org/) 和 [Vite](https://vite.dev/)。项目内开发技能保留上游许可与[来源记录](.agents/skills/provenance.json)。第三方素材遵循各自许可；本仓库不额外授予项目摄影与艺术素材的使用权。
