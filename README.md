# 汐云桌面（M17.63 · 0.19.63）

> 桌宠已从汐云桌面移除：雪绒相关源码、素材、文档与片段已迁到独立桌宠项目，后续单独维护。汐云桌面不再启动桌宠窗口、不再提供桌宠设置/托盘项；AI 助手一并移除，只保留翻译功能可选的 AI 接口（设置 → 翻译接口）。

> 2027-01-01：桌面图标（文件/快捷方式）普通模式下可直接拖进其他窗口，松手后由系统接收文件。
>
> 2026-12-28：截图回到透明覆盖层：不再冻结全屏底图，框选时直接看到实时桌面；同时修正高 DPI/任务栏区域裁剪坐标。
>
> 2026-12-27：检索到已有同名桌面产品。为避免重名，本软件更名为「汐云桌面」，关于页标语为「汐上云端」，并启用全新云与潮汐图标。

贴在 Windows 桌面边缘（默认右缘，可切左缘）的侧拉工作台：宽约显示器 1/4（可在设置里切「窄 / 标准 / 宽」三档）、高铺满工作区，鼠标移出自动贴边隐藏成一条细边。**不打断当前窗口**——没有顶栏、没有 Dock，只有一条从上往下自然延伸的纵向流：**此刻 → 今天 → 桌面 → 工具**。

- **此刻**：时间直接压在壁纸上（不做卡片），日期 / 天气 / 下班进度一行读完；进度条按「上午 / 午休 / 下午」分段并标出三处时刻，上下班与午休时间、天气城市都可在设置里改。右上角「···」是常驻主入口。
- **今天**：待办卡（含「下一个日程」），可加日历。日历带农历、节气、节日、休班与调休上班标记；某天没有安排时右侧显示诗词短句，可「换一句」。日程到点与提前 10 分钟会弹**静默系统通知**（不发声）。
- **桌面**：固定 **5 列**图标流，默认最多显示 **39 项**，「**全部应用**」排在最后一个可见图标之后（浮层内分组 + 搜索），旁边是手动「**添加**」入口；段头有「**自动归组**」，按类型（快捷方式 / 文档 / 图片 / 音视频 / 压缩包 / 文件夹）把散落图标一键收进九宫格，可撤销；**小米式大文件夹**可见方块 = 2×2 四个正常图标合起来的大小（紧凑档约 140×140、标准档约 178×178），空位不显示，第 9 格「更多」打开纯毛玻璃九宫格（无边框 / 无背景）；图标名最多两行；图标 / 间距随面板宽度缩放（标准档 62px、紧凑档约 45px、300px 窄档约 34px）。
- **图标**：主进程改为批量调用 Windows Shell 256px 图标（解决 `app.getFileIcon` 大量返回通用白纸的问题）；显示统一成微信图标大小的圆角方块，不规则图标提取主色填充底、原图 86% 居中，兼顾原样与统一大小。
- **工具**：两列卡片规格（整行 / 半宽），「半宽 / 整行」设置始终生效（紧凑档也保留半宽并排）；可拖动排序、切宽窄、移除；底部「＋ 添加组件」。控制中心高度随内容自适应；音乐卡显示 Windows 正在播放的歌名 / 歌手 / 播放状态 / 进度条（SMTC，已修复 PowerShell 中文编码乱码）；点「此刻」的天气可看未来 4 天预报、日出日落 / 降水 / AQI，可自动定位与快捷切城市；音乐卡支持拖动进度并显示 SMTC 真实专辑封面（取不到时回退动态主题封面）。组件共 11 个：待办、日历、音乐、便签、番茄钟、控制中心、系统监控 + **剪贴板历史（文字 + 图片）/ 文件暂存（可拖出）/ 快捷指令（网址、路径、锁屏/睡眠/回收站/媒体键/换壁纸等系统操作）/ 倒计时**（时间 / 天气已并入「此刻」）。
- **日历**：紧凑宽度下改成单列（月历占满整宽）；可编辑已有日程，支持每天 / 每周重复，全天日程当天 09:00 静默提醒；重复日程可「仅删本次 / 删除全部」，日程行可拖到日期上改期，提醒弹出时可点「稍后 10 分钟」。
- **其他**：默认隐藏 Windows 桌面图标（可在 设置 → 面板 关闭，退出应用时自动恢复系统原状态）；设置里可选贴左缘 / 右缘与所在显示器；「添加」打开开始菜单应用库（搜索 + 一键固定，也可从文件选 exe）；不随桌面同步删除；首次启动有 3 步引导；备份支持自动保留最近 7 份与分项恢复；强调色可跟随壁纸取色。

纵向滚动，上下边缘用遮罩渐隐提示内容延续；视觉参考与落地对照见 [`docs/m5-visual-refs.md`](docs/m5-visual-refs.md)，定位与案例见 [`docs/m5-positioning.md`](docs/m5-positioning.md)。

## 源码仓库

- GitHub：[yahaha12128/xiyun-desktop](https://github.com/yahaha12128/xiyun-desktop)
- 最新安装包：[Releases](https://github.com/yahaha12128/xiyun-desktop/releases/latest)

## 快速开始

```bash
npm install

npm run dev      # 开发模式：Vite 热更新 + Electron 侧拉面板
npm start        # 构建后以生产模式运行
npm test         # 单元测试（17 个文件，132 个用例）
npm run typecheck
npm run build    # Vite 渲染层 + 主进程 TS 构建
npm run pack     # 打包成 release\win-unpacked（免安装绿色版目录）
npm run dist:win # 打包成 NSIS 安装包 release\Xiyun-0.19.63-Setup.exe
```

> 远程桌面 / 虚拟机里如果 Electron 报 `GPU process isn't usable`，用
> `DISABLE_GPU=1 npm run dev`（启动脚本会自动追加 `--no-sandbox --in-process-gpu`）。
> 国内网络如果首次下载 Electron / NSIS 卡住，先设置镜像再打包：
> `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ npm run dist:win`

## 打包与安装（0.9.0 起）

- `npm run dist:win` 产出 `release\Xiyun-0.19.63-Setup.exe`（约 78MB，未签名，Windows SmartScreen 首次可能提示）；安装器为每用户安装、可选择目录、创建桌面 / 开始菜单快捷方式，卸载可选择保留数据。
- 安装版继续使用 `%APPDATA%\fudao-desktop` 数据目录，开发测试版里的布局、图标缓存、偏好与备份会无缝沿用。
- 安装版的开机自启直接指向安装后的 `汐云桌面.exe`；之前在测试版勾过的自启指向开发目录，升级后需要在托盘菜单或设置里重新勾一次。
- 已实测：安装包静默安装到独立目录 → 启动 → 版本 / 布局 / 开始菜单应用库正常 → 静默卸载，快捷方式与安装目录清理干净。

## M10（0.12.0）本轮变更

### 1. 雪绒看板娘 + 插件中心
- 新增常驻右下角的看板娘「雪绒」（占位立绘，名字/头像后续可替换）：单击 → 暖心对话气泡（性格：暖心、乖巧、怕做错事，绝不嘴毒）；鼠标靠近显示右上角菜单键、移开自动隐藏，**双击菜单键** → 打开「雪绒的工具箱」；单击菜单键不触发；气泡内也有「打开工具箱」兜底入口（触摸/键盘可达）。
- 插件中心是独立弹层（不放进控制中心、不占组件卡片），带搜索、分类卡片、可返回的工具工作区；沿用主题、毛玻璃、焦点陷阱与零提示音。
- 占位立绘用内联 SVG 兔子（白兔耳/奶茶发/湖蓝眼/JK 领）。

### 2. 已接入的工具插件
- **截图 / 取色器 / 贴图置顶 / OCR 识识字 / 屏幕标尺**：抓当前主屏后在预览里拖选裁剪、取色自动复制色值、保存 / 复制 / 贴图到屏幕最上层（可拖动、Esc 或 × 关闭）、Windows 自带 OCR、拖选查看像素尺寸。
- **录屏**：系统选择器选屏/窗口，录制为 WebM，可保存。
- **翻译**：中/英/日互译（MyMemory 公共接口，离线报错）。
- **计算器 / 单位换算**：本地自然语言算式与长度/重量/数据/时间/面积/速度/温度换算。
- **二维码**：生成（保存 PNG）与识别图片二维码。
- **图片**：压缩 / 改最长边 / JPG·PNG·WebP 转换；多图拼长图、单图切九宫格、图片拼接。
- **长截图**：当前提供多张连续截图拼长图模式（自动滚动截屏待补）。
- **文件**：文件夹扫描（大文件 Top / SHA1 重复组）、批量重命名（预览后应用）、SHA-256、zip 压缩解压；PDF 合并 / 拆分（pdf-lib，本地）。
- **网络 / 电源 / 快传**：Ping / DNS 查询；定时关机/重启/睡眠/锁屏/清空回收站；局域网快传（本地 HTTP 服务，手机扫码上传，关闭停止）。
- 新 IPC：`capture:screen`、`capture:pin`、`ocr:recognize`、`translate:text`、`files:save`、`dir:pick/open/list/scan`、`files:hash`、`files:batch-rename`、`archive:zip`、`pdf:merge/split`、`net:probe`、`lan:start/stop/status`。

### 3. 截长图
- 「截长图（自动滚动）」：先抓屏拖选区域 → 自动隐藏面板、向区域中心发送滚轮 → 连续截帧 → 按相邻帧重叠检测拼成一张 PNG；失败时保留「图片拼接 / 九宫格」手动拼长图兜底。

## M17.8（0.19.8）截图翻译原位覆盖 + 系统音频实时双语字幕

- **截图翻译（对齐有道）**：截图后不再关掉结果只在面板显示文本。OCR 返回每行文字 + 包围盒（2.5× 放大后识别，去掉 CJK 间多余空格/纯符号行）；按行用 AI（未配置 AI 时回退公共接口）翻译，然后弹出全屏透明结果层：**在原来屏幕位置显示捕获的截图，并在每条原文下方叠加译文字块**（原文可见，译文贴在下面）；Esc / 右键 / 点击空白关闭，右上角 ×。
- 新增 `SHOT_RESULT` 窗口（`tr-result.html` + `TrResultApp`）：`translate:result-open/state/close` IPC；OCR 事件带图、行框、屏幕坐标。
- **实时翻译（对齐豆包）**：改为抓取**电脑内视频/音乐的系统声音**（Electron `getDisplayMedia` → Windows loopback audio），不再用麦克风录音。音频经 VAD 切成短句，送入常驻本地 Whisper worker（`scripts/whisper_worker.py`，模型只加载一次，GPU 推理，缓存 D 盘）；原文先到、译文后补，显示在**屏幕正下方的透明双语字幕层**（`live.html`，最多 3 行滚动，原文小字 + 译文大字，点击穿透），点「实时翻译 / 停止实时翻译」开关；开始后首句延迟 ≈ 停顿 0.65s + Whisper 约 0.6s + 翻译。
- 删除旧的麦克风录音按钮/20s 手动录音流程（`translate:voice` 仅保留兼容）。
- 实测：页面播放 WAV 时实时层收到 `Hello, how are you today?` 原文；Whisper worker 常驻后单句识别 ~0.6s；结果层截图 / 译文块正常渲染；e2e 213 通过。

## M17.7（0.19.7）翻译工具：截图 / 语音 / 手动（中英日韩法）

- 工具箱第二个改为「翻译」（原取色器移除，旧翻译卡片合并）：中 / 英 / 日 / 韩 / 法 五语互译，初始英→中；提供源/目标语言下拉 + 交换按钮。
- **手动翻译**：保留粘贴框，Ctrl+Enter 或「翻译」按钮；结果可复制、朗读（Web Speech，用户点击才发声）、清空；优先使用设置里的 AI 接口（`ai:complete`）翻译，未配置 AI 时回退 MyMemory 公共接口（`translate:text` 已扩展 ko/fr）。
- **截图翻译（参考有道）**：点「截图翻译」直接进入实时透明全屏框选；松手后主进程裁剪 → Windows OCR → `TRANSLATE_SHOT_EVENT` 把识别文字发回翻译面板，自动填入粘贴框并翻译；Esc/右键取消会发 cancelled 事件复位状态。
- **语音翻译（参考豆包）**：录音（16k mono WAV）→ 检测到说话结束后调用本地 Whisper（`scripts/whisper_stt.py`，transformers `openai/whisper-small`，模型缓存 `D:\AI\zhuomian\.runtime\hf-cache`，GPU 推理）→ 文本自动填入并翻译；20 秒自动截止；支持朗读译文。
- 语音识别 IPC `translate:voice`、截图翻译 IPC `translate:ocr-shot` 与事件 `translate:shot-event` 已打通；主进程允许麦克风 `media` 权限。
- 实测：手动英→中翻译成功；`translate:voice` 用本地测试 WAV 返回 "Hello, how are you today?"；截图翻译框选 OCR 回填并触发翻译；e2e 213 通过。

## M17.6（0.19.6）主界面组件去标题 + 截图快捷键修复

- 去掉所有组件卡片顶部的组件名标题：快捷指令、剪贴板、倒计时、文件暂存、音乐控制、番茄钟、控制中心、系统状态、待办；图标/设置齿轮/统计与动态内容保留（日历月份、便签名等非组件名保留）。音乐卡同时去掉「系统媒体键」小徽标。
- 修复全局截图快捷键：之前快捷键只发送 `run-plugin: shot`，而截图卡片改为直接打开覆盖层后没有 render，导致无动作；现在快捷键直接调用主进程 `openShotOverlay`，不再依赖工具箱/主面板，且同样不冻结、不隐藏主面板与桌宠。
- 组件卡高度、拖动排序等 e2e 均保持通过。

## M17.5（0.19.5）本地 Comfy 生成 2D 雪绒立绘

- 本地 ComfyUI（RTX 4070 SUPER，Animagine XL 3.1，D 盘 `D:\Comfy-Desktop\ComfyUI-Shared\models\checkpoints`）生成平涂 2D 日系 Q 版常服/圣诞装各一张（832×1216）；抽取纯白背景并保留最大主体，圣诞星点/彩屑清除，白袜/兔耳/白裙完整保留。
- `snowvelvet/assets/pet/2d/regular.png` / `christmas.png` 已替换为本地生成立绘；`Snowvelvet2DAvatar` 画幅改为 832×1216，UV 区域（头/兔耳/双马尾）按新构图微调，桌宠比例同步改成 0.684。
- 2D 立绘下 15 个动作、眨眼/视线、透明覆盖层拖动、圣诞装设置都与之前一致；生成脚本 `.workbuddy/shots/gen_local.py`、抠图脚本 `.workbuddy/shots/make_local_2d_assets.py`（均为本地临时脚本）。
- **统一脸规范**：雪绒所有形态（2.5D 桌宠全部换装、3D Q 版、3D 正常比例母版、官网/其它软件）以后都必须与 `snowvelvet/assets/pet/2d/regular.png` 同一张脸；换装或重做 3D 前先核对脸一致。

## M17.4（0.19.4）截图卡片直接进入框选

- 工具箱「截图」卡片不再进入自由截图说明页（删除 `ShotView.tsx`）：点击卡片直接调用 `shot:overlay` 进入实时透明全屏框选；失败时只弹 toast。
- 主面板和桌宠保持可见，框选/双击全屏后松手自动复制并关闭截图层。

## M17.3（0.19.3）截图改为实时透明全屏框选

- 截图不再冻结画面、不在截图前隐藏主面板和桌宠：点「截图」后直接弹出透明全屏覆盖层，底层屏幕实时可见，选区外仅做暗幕。
- 拖动框选/双击全屏，松手后才隐藏选区层 140ms，按当前实时屏幕重新抓图并裁剪；主面板/桌宠未被隐藏，会按屏幕上实际样子进入截图。
- 裁剪与剪贴板写入移到主进程：`shot:capture` 接收选区与视口尺寸，`desktopCapturer` → `nativeImage.crop` → `clipboard.writeImage`，成功后立即关闭截图窗口。
- 保留 Esc/右键取消、像素尺寸提示；`shot:state` 保留兼容但不再用于冻结画面。
- CDP 实测：透明覆盖层（无背景图、主窗口仍 visible），框选 500×340 → 剪贴板 500×347 PNG，截图窗口自动关闭。

## M17.2（0.19.2）PixPin 风自由截图

- 工具箱「截图」重做：点开即收起面板/隐藏窗口，冻结光标所在屏幕，进入全屏 PixPin 风格框选：暗幕、亮选区委、四角手柄、实时像素尺寸、双击全屏、Esc/右键取消。
- 松手即把选区裁剪成 PNG 写入系统剪贴板（`clipboard:write-image`），覆盖层显示「已复制到剪贴板 · 去其他窗口 Ctrl+V 粘贴」后自动关闭；主窗口以 showInactive 恢复，不抢焦点。
- 新 IPC：`shot:overlay` / `shot:state` / `shot:close`；新增渲染入口 `shot.html`、`src/renderer/shot/*`、`ShotView.tsx`；主进程 `openShotOverlay` 隐藏主面板/桌宠后抓取光标所在显示器（最多 4096px）。
- CDP 实测：2560×1440 屏幕框选 500×340 → 剪贴板得到 500×347 PNG；截图窗口关闭、主窗口恢复。
- 保留原 `CaptureView` 给取色/贴图/OCR 工具；截图工具的旧「预览后再裁剪」入口不再使用。

## M17.1（0.19.1）覆盖层多屏/全屏避让/后台降帧

- 桌宠覆盖层改为覆盖**整个虚拟桌面**（所有显示器 bounds 的并集），可把雪绒拖到副屏；监听 `display-added/removed/metrics-changed` 自动重算覆盖层尺寸。
- 全屏避让接入桌宠：全屏应用时同时隐藏主面板与覆盖层（不修改“显示桌宠”偏好），退出全屏后恢复。
- 2.5D 渲染性能：覆盖层隐藏时停止 WebGL 渲染（visibilitychange 恢复）；静止待机且鼠标 2.5 秒未动时降到 ~30fps，动作/心情/交互时保持 60fps。
- 仍待：设置搜索/恢复默认、统一备份恢复、模型下载完成后替换 2D 立绘。

## M17.0（0.19.0）桌宠 2.5D Live2D 风重做

- 桌宠改用 `Snowvelvet2DAvatar`：透明 2D 立绘（常服/圣诞装）+ Three.js ShaderMaterial 正交平面，UV 局部变形做呼吸、头部/视线、兔耳、双马尾、裙摆摆动；15 个自主动作（hop/lookLeft/lookRight/tilt/nod/stretch/shiver/bow/doze/peek/cheer/shy/spin/sway/talk）由 2D 变换驱动，叠加眨眼/表情 mood、按压 Q 弹。
- 桌宠窗口改为**全屏透明覆盖层**：默认点击穿透（`setIgnoreMouseEvents(true,{forward:true})`），鼠标移到雪绒/气泡/聊天/菜单时接管；角色在渲染层用 DOM transform 拖动，松手 20px 内吸附边缘、贴左镜像、坐标存 localStorage；不再由主进程轮询移动小窗口。
- 对齐蓝色小女仆：按压 Q 弹最短 32ms、0.22s 弹簧回弹；点击气泡队列、点击气泡收起、随机/事件气泡、双击对话、摸头害羞、右键菜单、隐藏菜单按钮、大小滑杆、静音都保留；气泡/聊天支持贴右自动对齐。
- 圣诞装：设置 → 桌宠区「圣诞装」开关（点击即刻切换）；默认 12/24 00:00–12/26 23:59 自动穿，12/27 00:00 自动回常服并清手动覆盖；右键菜单加临时「换上圣诞装/换回常服」（不改持久值）；圣诞气泡写入 `character.json`。
- 2D 立绘先用现有 Q 版设定图抠图（透明 PNG）+ 截图重上色做圣诞装；Comfy Cloud/Pollinations 当日配额不可用，未生成全新平涂 Live2D 原画，可后续直接替换 `assets/pet/2d/*.png` 而不用改动作代码。
- 测试：单测 136；e2e 213；CDP 验证覆盖层拖动（16,1206→76,1182）、单击/双击/气泡/右键菜单/聊天输入聚焦；应用重启。

## M16.16（0.18.16）15 个桌宠自主动作

参考对象：VPet 虚拟桌宠模拟器（32 种 × 状态 × 类型的动画，含摸头/提起/爬墙等）、柴郡 Live2D 桌宠（鼠标互动、动作）、胡桃打字桌宠（键鼠/手柄互动 + 眼动追踪）、KuroCat（打字互动/摸头呼噜）以及蓝色小女仆的随机台词与按压 Q 弹。

`snowvelvet/SnowvelvetAvatar.tsx` 内新增 `PET_ACTIONS`（15 个）与 `PET_ACTION_MS`，全部由 Three.js 程序化驱动，叠在骨骼 Idle/眨眼/视线跟随上：

1. `hop` 小跳　2. `lookLeft` 向左看　3. `lookRight` 向右看　4. `tilt` 歪头　5. `nod` 点头
6. `stretch` 伸懒腰　7. `shiver` 打个小冷颤　8. `bow` 鞠躬　9. `doze` 打瞌睡　10. `peek` 探头
11. `cheer` 开心跳　12. `shy` 害羞（配害羞气泡）　13. `spin` 转圈　14. `sway` 左右摇摆　15. `talk` 自言自语（配随机气泡）

`PetApp` 每 7–14 秒随机挑一个不重复的动作；聊天/菜单/忙碌时暂停；`prefers-reduced-motion` 时只保留 `talk`；`petBubbles` 关闭时 `talk` 也会跳过。摸头会触发 `shy`。

## M16.15（0.18.15）更丰富的自主待机动作

- 自主待机调度扩展为 4 类随机动作：小跳、左右扭一扭、原地转一圈（Three.js 缓出 950ms）、随机冒一句台词；每 9–18 秒触发一次，聊天/菜单/忙碌时暂停，减少动态效果时跳过位移类动作。
- 配合已有 Idle 骨骼动画（头/兔耳/双马尾轻摆）、4.8 秒眨眼、视线跟随、按压 Q 弹，桌宠不再只等点击。

## M16.14（0.18.14）桌宠拖动手感与自主待机动作

- 拖动改为 pointermove → `pet:drag-move` IPC 实时更新窗口（rAF 合并），主进程保留 16ms 轮询兜底；解决拖动明显滞后。
- 按压 Q 弹至少保持 32ms 再回弹（参考蓝色小女仆的可见压扁），避免快速点击看不到手感。
- 新增自主待机动作：每 9–18 秒在非聊天/非菜单/非忙碌时随机小跳或冒一句台词（可在设置里关气泡），配合 Idle 骨骼动画与眨眼。
- 仍保留：按住拖动、贴边吸附、贴左镜像、右键菜单、静音。

## M16.13（0.18.13）工具完成反馈桌宠

- 新增 IPC `pet:react`（kind: tool-done）与 `PetEvent` 的 `tool-done`；内置工具视图关闭/返回工具箱时，`PluginCenter` 调 `finishTool` 通知主进程，桌宠短暂开心并冒「已经整理好了，您看看这样行不行…」气泡（静音）。
- 桌宠事件联动现已覆盖：AI 思考/完成/出错、工具/设置菜单、面板收起/展开、待办提醒、内置工具完成。

## M16.12（0.18.12）提醒事件联动桌宠

- `app:notify` 静默系统通知发出时，主进程额外发送 `PET_EVENT`（kind: reminder, title），桌宠弹出「主人，提醒时间到了：<标题>」气泡并短暂开心，默认仍无声音。
- 现在桌宠事件联动：AI 思考/完成/出错（本地）、工具/设置菜单（本地）、面板收起/展开与待办提醒（跨窗口主进程事件）。
- 仍待完成：工具窗口完成后的事件反馈。

## M16.11（0.18.11）真正 FLIP 反演 + 面板→桌宠事件

- 工具视图展开改为真正的 FLIP：记录点击卡片的首 rect，工具视图挂载后取末 rect，计算 dx/dy/scaleX/scaleY，用 Web Animations API 从卡片位置/大小反演到目标位置（320ms ease-out）；减少动态效果时跳过。
- 新增 `PET_EVENT`（`panel-collapsed` / `panel-expanded`）：主进程面板收起/展开时发给桌宠窗口，雪绒短暂变垂耳/开心；`shared/ipc.ts`、preload、mock、`electron/pet.ts`、`electron/main.ts`、`PetApp` 全部接通。
- 仍未完成：工具完成/待办提醒等事件联动。

## M16.10（0.18.10）工具视图原位展开（FLIP 近似）

- 点击工具卡片时记录卡片中心在面板内的坐标，工具视图以该点为 transform-origin，从 scale(0.84) + opacity 0 放大进场（320ms ease-out），减少动态效果时降级；实现于 `PluginCenter.tsx` + `.plugin-flip`。
- 仍待完成：真正基于首末 rect 的 FLIP 反演、更多跨窗口事件联动（工具完成/提醒/面板收起）。

## M16.9（0.18.9）母版眨眼 + 磁吸主按钮 + 桌宠菜单气泡

- 正常比例母版 `fullbody-rigged.glb` 增加 `Blink` 表情 morph（`tools/add_blink_master.py`）；`SnowvelvetAvatar` 的 master 变体也会自动眨眼。
- 新增磁吸主按钮（`src/renderer/ui/magnetic.ts`）：指针靠近 `.btn--primary` 时按钮最多偏移 8px，离开弹回；`prefers-reduced-motion` 下关闭。
- 桌宠菜单键/右键的“工具箱”“配置 API”会先弹一句雪绒台词并配合开心/等待 mood，再执行操作；默认静音。
- 仍未完成：真正 FLIP 原位展开、更多跨窗口事件联动（面板收起/工具完成/提醒）。

## M16.8（0.18.8）Q 版眨眼表情 morph

- 在 Blender 里给 Q 版 rigged GLB 增加 `Blink` 形态键（按眼部区域压缩眼睑几何），Three.js 每 4.8 秒自动眨眼；`snowvelvet/tools/add_blink.py` 可复现。
- `snowvelvet/assets/pet/chibi-rigged.glb` 同时带有 skin、`Idle` 动画与 `Blink` morph target。
- 仍未完成：正常比例母版的 Blink/其它表情 morph、磁吸主按钮、真正的 FLIP 原位展开、更多跨窗口联动。

## M16.7（0.18.7）正常比例母版骨架

- 用 Blender 4.5 给正常比例全身体 `snowvelvet/assets/master/fullbody.glb` 加上人形骨架 + 兔耳/双马尾次级骨（最近骨段反距离权重）并导出 `fullbody-rigged.glb`（约 5MB，含 skin/JOINTS_0/WEIGHTS_0 + `Idle` 动画）；生成脚本 `snowvelvet/tools/rig_master.py`。
- `SnowvelvetAvatar` 的 `master` 变体改加载带骨骼的母版并播放 `Idle`，桌宠 Q 版不变；两套资产都已有骨架与 Idle。
- 仍未完成：表情 morph（眨眼/说话）、磁吸主按钮、真正的 FLIP 原位展开、更多跨窗口事件联动。

## M16.6（0.18.6）雪绒 Q 版骨骼与 Idle 动画

- 用 Blender 4.5 给 Q 版全身 GLB 加上人形骨架（头/颈/脊柱/髋/四肢）+ 兔耳两节骨 + 双马尾两节骨，手动按最近骨段分配平滑权重（自动热权重失败，改用每顶点最近 3 根骨反距离权重）；导出 `snowvelvet/assets/pet/chibi-rigged.glb`（4MB，含 skin/JOINTS_0/WEIGHTS_0 与 `Idle` 动画）。
- 桌宠 `SnowvelvetAvatar` 改用 `chibi-rigged.glb`，Three.js AnimationMixer 播放 `Idle`：头部/脊柱/兔耳/双马尾轻柔摆动，叠加原有呼吸、视线跟随与 Q 弹。
- 生成脚本 `snowvelvet/tools/rig_chibi.py`；Blender 便携版放在 `.workbuddy/tools/`（未纳入安装包）。
- 仍未完成：表情 morph（眨眼/说话）、正常比例母版骨架/次级骨、磁吸主按钮与 FLIP 原位展开。

## M16.5（0.18.5）桌宠设置补全

- 设置面板新增：雪绒大小（160–190px，作用于桌宠显示区并保持气泡/聊天自动避让）、点击气泡开关、气泡自动关闭时间（2/4/6 秒）、隐藏菜单按钮（右键仍可打开菜单）。
- 桌宠窗口通过 `storage` 事件自动 rehydrate 设置，主面板修改后立即生效；单击/双击/摸头手势说明同步更新。
- 仍待补：骨架/表情 morph/次级骨、磁吸主按钮与更多跨窗口联动。

## M16.4（0.18.4）Q 版全身桌宠 + 气泡交互 + 界面动效起步

- **两套雪绒资产**：`snowvelvet/assets/master/fullbody.glb`（正常比例、2K 贴图、约 5.6 万面，供官网/其它软件）与 `snowvelvet/assets/pet/chibi.glb`（Comfy Cloud 生成的 Q 版全身，2.5–3 头身、大眼、完整腿脚；1K 贴图、约 3.7MB；参考图 `assets/pet/chibi-reference.jpg`）。
- **桌宠全身 Q 版**：显示区 140×180，不再自动推近；保留呼吸、轻微转身、视线跟随、表情 mood；耳朵/双马尾弹簧后续骨骼化。
- **交互（参考蓝色小女仆）**：单击身体 Q 弹 + 气泡推进（可点击收起/4.2s 自动关闭）；双击打开对话；点头/耳朵 = 摸头害羞气泡；右键/菜单键保留；拖拽/吸附；贴左整体镜像；AI 思考/完成/出错同步 mood + 气泡；默认静音。
- **界面动效起步**：全局 motion token（120/200/300/360ms + 统一缓动）；设置 tab 流体高亮滑块；工具卡片错落浮现 + 指针追光；遮罩/弹层/命令面板淡入缩放；`prefers-reduced-motion` 降级。
- **未完成/后续**：全身体母版与 Q 版的骨架、表情 morph、耳朵/双马尾/裙摆次级骨尚未添加（当前只有程序化呼吸/转身/视线/Q 弹）；磁吸主按钮、原位展开跨窗口近似、更多联动事件待续。

## M16.3（0.18.3）雪绒真正可旋转的 3D 模型（GLB）

- **新造型**：Comfy Cloud 生成正面 A-pose 图（高双马尾、白兔耳、湖蓝眼、无人类耳朵、深蓝高定水手裙 + 冰蓝丝带/雪花胸针/蕾丝衬裙/腰带银扣/蕾丝袖口与袜子/漆皮玛丽珍鞋），再用云端的 Pixal3D 图生 3D 生成 GLB。
- **模型优化**：原始 GLB 55MB（70 万三角面、4K 贴图）→ 焊接、减面到约 5.6 万三角面、贴图缩至 1024 并转 WebP → 最终约 3.5MB；作为独立资源放在 `snowvelvet/assets/snowvelvet.glb`，参考图在 `snowvelvet/assets/snowvelvet-reference.jpg`。
- **接入桌宠**：`SnowvelvetAvatar` 改为用 GLTFLoader 加载 GLB，Three.js 实时渲染；保留呼吸起伏、轻微转身、脚下柔和投影、透明窗口和 WebGL 软件回退；PBR 灯光让水手裙、蕾丝、皮革有真实材质感。交互动作（点击反应、害羞、开心、挥手等）后续再加。
- **设定同步**：`snowvelvet/character.json` 的 appearance 更新为双马尾、雪花发饰、蕾丝/雪花刺绣水手裙等新造型；`@snowvelvet` 仍可独立复用，`snowvelvet/README.md` 增加 GLB 用法。

## M16.2（0.18.2）主面板改为贴在桌面的底层窗口

- 主面板窗口 `alwaysOnTop` 从 `true` 改为 `false`：不再压在其他普通窗口上面。桌面有其他窗口时，鼠标移到面板上不会再盖住它们；其他窗口激活并覆盖时，面板自然位于下面，表现接近贴在桌面的小部件。
- 保留贴边隐藏、手动收起、全屏避让、托盘、快捷键与设置/插件窗口的行为；桌宠「雪绒」与工具窗口仍保持置顶，不受影响。
- 说明：显式从托盘 / 快捷键 / 桌宠菜单打开面板或设置时仍会临时激活面板（否则会被其他窗口挡住无法操作），失焦后回到其他窗口下面。

## M16.1（0.18.1）雪绒 3D 形象精修

- 脸部改为**高分辨率贴图 + 3D 头模**：手绘感的湖蓝渐变大眼、高光、睫毛、双眼皮、眉毛、腮红、鼻子、微笑；眨眼用开/闭两张脸部贴图切换，不再用简单的几何球拼眼睛。
- 头发重做：加长后背发、落肩侧发、更柔和的刘海层次与发丝高光；兔耳加长；水手领改成真正的 V 形白领片；裙子用带褶皱的 flat-shading 裙摆 + 白色裙边；小皮鞋加湖蓝搭扣。
- 渲染调优：降低过曝、加深发色、提高画布像素比到 1.5–2，保留呼吸/兔耳轻摆/轻微转身/地面投影。图像生成订阅未登录不可用，本轮用 Three.js 渲染 + 截图对比反复迭代。

## M16（0.18.0）雪绒 3D 形象与独立角色设定

- **3D 化**：新增 `snowvelvet/SnowvelvetAvatar.tsx`，用 Three.js 实时渲染的 3D Q 版手办雪绒（不是 2D 纸片/SVG）：兔耳、奶茶色长发与刘海、湖蓝大眼、腮红、深蓝 JK 水手连衣裙 + 白领蓝蝴蝶结 + 白色裙边/袖口、小皮鞋、蓝粉发夹。带呼吸起伏、眨眼、兔耳轻摆、轻微转身与地面柔和投影；`mood` 支持 idle / happy / shy / thinking / sorry，窗口隐藏时停止渲染。
- **桌宠替换**：桌面雪绒从占位 SVG 换成 3D 组件，显示尺寸放大到 112×136（对话/右键菜单位置上移避让）；拖拽、点击、右键、菜单键等交互不变。
- **独立角色设定**：新增 `snowvelvet/` 目录（`character.json`、`persona.ts`、`README.md`、`package.json`、`index.ts`）：身份（150cm/85斤，北境雪线守钟人 → 汐云工具间管理员）、外观、性格、爱好（听雪、热可可加棉花糖、折纸兔子、给工具贴手写标签、雪花玻璃球、擦钟表齿轮、白噪音、烤小点心、记住主人今天做完的小事）、说话方式（称呼、语气词、紧张/道歉/被夸/不确定时的习惯）、常用台词、系统提示词。
- **接入**：雪绒对话（PetApp）与工具箱 AI 助手（AiView）都改为调用 `buildSnowvelvetSystemPrompt()`，不再各自硬编码人格；其它软件可直接读取 `snowvelvet/character.json` 或复制 `snowvelvet/` 目录复用（详见 `snowvelvet/README.md`）。新增 `src/shared/snowvelvet.test.ts` 覆盖人格/台词/爱好。
- **依赖**：新增 `three`（约 0.188）与 `@types/three`；Vite/TS 增加 `@snowvelvet` 别名。

## M15.10（0.17.10）极简细线的竖线加长

- A 极简细线的竖线从 40px（上下各留 12px）加长到 56px（上下各留 4px），手动收起把手与收起后边缘箭头同步加长；箭头、点击区域与交互不变。

## M15.9（0.17.9）A 极简细线把手

- 手动收起把手（贴边隐藏关闭时）与收起后边缘展开箭头统一换成 A 极简细线：去掉底板、描边、圆角与毛玻璃，只保留一条 1.5px 细竖线 + 22px 细箭头。
- 右缘停靠：手动把手在面板左缘（细线在箭头右侧）、展开箭头在屏幕右缘（细线在箭头左侧）；左缘停靠整体镜像。
- 悬停时箭头/细线提亮，点击区域仍为 26×64（收起）与 22×64（手动），功能不变。

## M15.8（0.17.8）关闭贴边隐藏后的手动收起箭头

- 贴边隐藏关闭时，面板内侧左缘出现一个 22×64 的半透明箭头把手（`data-manual-collapse`，右缘停靠时在左、左缘停靠时在右，箭头指向停靠侧）；点击即手动收起面板。
- 收起后主进程同样缩成 26px 细条，屏幕边缘显示原有展开箭头；此时**需点击箭头展开**（贴边隐藏关闭时不响应悬停自动展开），展开后手动收起把手恢复。
- 贴边隐藏开启时行为不变：鼠标移出自动收起、移到箭头自动展开；手动把手不显示。
- 实测（e2e 环境）：关闭贴边隐藏 → 点手动把手 → 窗口缩到 26px、边缘箭头可见 → 点箭头恢复 640px → 鼠标移出不再自动收起。

## M15.7（0.17.7）修复点桌面被误判全屏导致面板隐藏

- 根因：全屏避让脚本只检查「前台窗口矩形是否铺满显示器」，点击桌面时前台窗口是 Shell 的 `WorkerW` / `Progman`，同样铺满屏幕，被误判为全屏应用 → 执行 `win.hide()` 隐藏面板；随后点击雪绒对话窗口（属于本进程、非全屏）→ 全屏状态变为 false → 自动 `show()`，面板又出现。与贴边隐藏开关无关。
- 修复：`electron/fullscreen.ts` watcher 增加 `IsWindowVisible` / `IsIconic` 检查与 Shell 窗口类排除（`Progman`、`WorkerW`、`Shell_TrayWnd`、`Shell_SecondaryTrayWnd`、`Windows.UI.Core.CoreWindow`、`ApplicationManager_DesktopShellWindow`），并排除 `explorer.exe` 进程；点击桌面 / 任务栏 / 开始菜单不再触发避让。
- 验证：PowerShell 用同一段 C# 对 `WorkerW`、`Shell_TrayWnd`、当前前台窗口测试均返回 `fullscreen=False`；e2e 213/213 通过。

## M15.6（0.17.6）桌宠右键菜单与对话关闭

- 桌宠对话框右上角 `×` 改为只关闭当前对话（`setChatOpen(false)`），不再隐藏桌宠。
- 桌宠支持鼠标右键菜单：打开对话 / 工具箱 / 配置 API / 清空对话 / 关闭桌宠。
  - 「配置 API」通过新增 `pet:open-settings` → 主进程展开面板 → `open-settings(tab:'ai')` → 设置直接打开 AI 助手页。
  - 「关闭桌宠」只隐藏桌宠窗口，可从托盘或设置重新显示；「工具箱」仍打开主面板插件中心。
  - 右键菜单支持点击外部 / Esc / 失焦关闭，纯自定义 UI，与桌宠透明窗口点击穿透互不干扰。
- 设置 → 快捷键页的雪绒手势说明补充右键菜单。

## M15.5（0.17.5）桌宠菜单单击 + 贴边箭头兜底

- **雪绒菜单键改单击**：桌宠右上角菜单键单击即打开主面板工具箱（不再需要双击）；Enter / 空格仍可用；提示与设置手势文案同步更新。
- **贴边隐藏箭头兜底**：主进程把窗口缩到细条宽度后，渲染层监听 `resize` 并回查 `panel:info`；只要主进程处于 collapsed 状态就强制进入折叠态，保证 `.edge` 箭头可见；`setPanelCollapsed(true)` 时若窗口意外隐藏会先 `showInactive()` 再通知渲染层。任何弹层退出后再收起，屏幕上都会保留可点击的箭头。

## M15.4（0.17.4）整合雪绒：只保留桌面桌宠

- 面板内不再渲染第二只雪绒（去掉 `.mascot` 看板娘、气泡与右上角菜单键）；`MascotHost` 现在只是工具箱宿主，监听 `fudao:open-plugin` 后弹出插件中心。
- 唯一入口变成桌面桌宠：单击对话、双击她右上角菜单键 → 主面板打开工具箱；托盘 / 设置里的「雪绒桌宠」控制显示隐藏。
- 全局搜索里的工具命令、全局快捷键仍然可以打开插件中心；e2e 等测试模式不创建桌宠，因此面板里也不会再有看板娘。
- 移除面板看板娘后，`plugin-check.mjs` 的旧断言作废（改为验证工具箱宿主）；核心 e2e 无需修改。

## M15.3（0.17.3）工具箱去外框与标题图标

- 工具箱 `.plugin-panel` 去掉整体外边框（保留背景、圆角与阴影）。
- 工具箱标题旁「兔」字小方块图标移除，只保留标题文字与关闭按钮。

## M15.2（0.17.2）工具箱线性图标

- 工具箱 24 个插件不再用首字当图标，改为统一 24×24、1.7 描边的功能线性图标（截图取景框、取色滴管、图钉、OCR 扫描框+A、摄像机、长截图、翻译「文/A」、计算器、二维码、图片、拼图网格、扫描放大镜、重命名铅笔、#、压缩盒、文档、Wi-Fi、电源、快传双箭头、标尺、转码箭头、锁、PDF 图片、AI 星芒）。
- 图标颜色继续跟随主题强调色，卡片保持 icon + 名称；无首字。

## M15.1（0.17.1）桌宠拖动 / 初始位置与透明壁纸可读性

- **桌宠全身可拖动**：去掉只能拖耳朵的透明条，按住雪绒任意位置即可拖动（renderer 用 pointer capture + `pet:drag-start` / `pet:drag-end`，主进程轮询光标平滑移动窗口，松手吸附屏幕边缘并保存）；单击仍打开对话，拖动超过 4px 不会误触单击。
- **桌宠无背景填充**：默认不再显示玻璃提示气泡，未打开对话时只看到雪绒本身；按钮背景透明、无边框无阴影；对话面板仍只有点开才出现。
- **初始位置在左侧**：桌宠默认贴桌面左下角，并且窗口内雪绒也改到左侧、对话面板向右展开；`pet.json` 增加 version=2，旧版在右侧的默认坐标会一次性迁回左侧（之后记住用户拖动的位置）。
- **全透明壁纸可读性**：新增 `--modal-bg` 深 / 浅色 token；透明壁纸下设置、工具箱、右键菜单、搜索栏、九宫格 / 添加应用等二级弹层改用高不透明度实底，不再透出后方内容看花。
- **工具箱去多余文字**：标题下副标题、每张工具卡的说明文字都去掉；搜索框占位改为「搜索工具…」；卡片更紧凑。
- 引导页同步去掉「长按图标」与「设置 → 帮助」旧文案。

## M15（0.17.0）透明 / 液态玻璃壁纸与设置细节

- 壁纸新增「全透明」：面板本体背景完全透明（隐藏 sheen），桌面直接从面板处透出，卡片仍保留玻璃与模糊；预览方块用淡玻璃效果，避免看起来像空白。
- 壁纸新增「液态玻璃」：通透的青紫渐变基底 + 流动高光 sheen 动画（尊重减少动效设置）；自动强调色跟随壁纸时映射为暮紫。
- 壁纸网格保留 4 列，8 个预设刚好两行；自定义壁纸入口移到网格下方一行（未选择时只有一个「选择本地图片…」，选择后按需显示使用 / 更换 / 移除），不再多占一个不齐的格子。
- 设置弹窗去掉顶部「汐云桌面 · 设置」小字，去掉整体外边框（只保留内部卡片分隔线）。
- 关于页「更新与安装」块与版本信息之间增加 34px 留白。
- 备份 schema 支持新的壁纸枚举。

## M14.1（0.16.1）设置页去解释文字

- 移除设置页所有标题下的解释文字与多余说明：外观 / 面板 / AI 助手 / 快捷键 / 数据 / 关于的静态 `settings__hint`、AI 隐私说明块、数据页「数据存在哪里」说明、关于页介绍段与功能列表、底部「改动即时生效 · 自动保存」全部删除。
- 只保留功能性状态：当前工作时段、毛玻璃当前值、快捷键「已生效 / 未生效 / 未绑定」、更新状态；错误校验（工作时段顺序）仍显示。
- 控制项与文案结构不变；测试断言同步更新。

## M14（0.16.0）设置页重构

- **六个标签页**：外观 / 面板 / AI 助手 / 快捷键 / 数据 / 关于；固定设置弹窗高度 `min(86vh, 920px)`，切换标签时不再上下跳，并自动滚回顶部。
- **面板与行为**：只保留工作时段、天气城市、应用打开方式、贴边隐藏、全屏自动收起、开机自启，并新增「雪绒桌宠」显示 / 隐藏开关（`pet:status` / `pet:toggle`）。AI 与全局快捷键已拆走；旧「长按图标」帮助文案清理。
- **AI 助手独立页**：Base URL / 模型 / API Key、保存当前为配置 / 切换 / 更新 / 删除、测试连接、隐私说明集中在一页。
- **快捷键独立页**：全局快捷键改为「点按钮后按键盘录制」，Esc 取消、Backspace 清空、可一键恢复默认；每项显示 已生效 / 未生效（冲突或格式不支持）/ 未绑定 状态；下方保留应用内快捷键与手势，并补上雪绒操作说明。
- **外观页**：自定义壁纸去掉重复的「选择本地图片…」按钮（没有自定义图时点「自定义」块即可选图）；面板尺寸示意条补上 窄 / 标准 / 宽 标签。
- **关于页重写**：介绍雪绒、工具箱、AI 与自动更新；更新源收进「高级：自建更新源」折叠块，去掉 example.com 占位地址；显示更新状态，未下载更新时「重启安装更新」禁用。
- **备份修正**：导出 / 自动备份新增全局快捷键、AI 接口地址与模型、更新源；数据页明确列出备份内容与「不会进入备份」的项（API Key、多套配置加密 token、雪绒位置、每屏布局快照、剪贴板与文件暂存）；数据页恢复默认布局与导入导出做视觉分隔。
- 测试：typecheck、单测、e2e（设置相关断言已按新标签更新）、feature-check 通过；设置页 CDP 实测 6 个标签高度一致、快捷键录制与冲突状态正常。

## M13（0.15.0）任务四进度（桌宠 + 流式 AI 对话）

- **独立桌宠窗口**：新增透明、无边框、置顶、不占任务栏的「雪绒」桌宠窗口（生产模式启动即显示，测试模式不创建以免干扰 e2e）；`electron/pet.ts` 负责窗口、位置持久化到 `userData/pet.json`、拔掉显示器后自动夹回现有屏幕、松手 18px 内吸附工作区边缘；托盘新增「显示/隐藏雪绒」；透明区域鼠标穿透、只有雪绒/气泡/聊天框接管鼠标。用对话框右上角的 × 可隐藏（托盘再打开）。**拖动方式：捏住雪绒耳朵上方那条透明区域拖**；窗口显示用 `showInactive()` 不抢焦点、全程无提示音。
- **交互**：单击雪绒本体 → 打开对话气泡/聊天面板；未展开时显示暖心提示气泡（也可点击/回车打开）；雪绒右上角菜单键默认隐藏、鼠标靠近雪绒或键盘聚焦才出现、移开消失，**双击**打开主面板的插件中心（复用任务一，走 `pet:open-tools` → 主窗口 `open-tools` → 雪绒工具箱），单击不触发；菜单键可用 Enter / 空格兜底。
- **AI 接入**：`ai:stream` 主进程调用 OpenAI 兼容 `/chat/completions`（`stream:true`），按 SSE 解析后经 `AI_STREAM_EVENT` 逐段推送；雪绒桌宠支持上下文聊天（保留最近 16 轮）、流式显示、清空历史、设置 → 行为里的 API Base URL / 模型 / API Key、插件中心 AI 助手的「测试连接」；桌宠快捷按钮可对剪贴板内容总结/翻译/提取待办、截图 OCR 后总结、选择文本文件总结；默认人格为暖心、乖巧、容易紧张、怕做错事的雪绒；无 Key / 离线 / 401 / 429 / 超时都会给出清晰且不刻薄的中文提示。
- **Key 安全**：API Key 不再写入布局缓存/备份；新增 `secret:set` / `secret:get`，用 `safeStorage` 加密存到 `userData/ai-key.bin`（系统不支持时退化为 base64 并标记，解密失败返回空串）。AI 请求只在用户点发送或快捷按钮时发起，不自动上传。
- **隐私说明**：设置 → 行为里注明 Key 只存本机；README 本节说明所有快捷按钮读取的内容只会发送到用户自己配置的 API 地址。
- **M13.1（0.15.1）补充：多套 API 配置**：设置 → 行为 → AI 助手新增「多套 API 配置」——保存当前为配置（名称 / Base URL / 模型 / 加密 Key token）、下拉立即切换、更新所选、删除；配置列表存 `localStorage[fudao.aiProfiles.v1]`，每个 Key 通过 `secret:encrypt` 用 safeStorage 加密成 token 后才落盘，明文 Key 仍只通过 `secret:get` 从 `ai-key.bin` 取回；切换后 AI 助手与雪绒桌宠的请求立即使用新 Base URL/模型/Key。
- **验收**：typecheck、单测 132/132、e2e 213/213、桌宠非测试模式 CDP 检查（窗口渲染、单击开对话、无 Key 友好报错、双击菜单键打开主面板插件中心、本地 SSE 流式验证）完成。

## M12.1（0.14.1）任务三完成（A/B/C）

- **系统状态补全（B）**：系统监控新增 GPU 使用率与显存（systeminformation graphics，优先选带 utilizationGpu 的独显；读不到显示「—」），保留 CPU/内存/磁盘，网速上下行继续显示在底部；sysmon 卡片高度 186px。
- **自动更新与签名（C）**：接入 electron-updater；设置 → 关于新增更新源地址（latest.yml 所在目录）与「检查更新 / 重启安装更新」；安装版检查更新后自动下载并在退出时安装，发现新版本/下载完成/失败通过静默 Toast 提示；离线、未配置更新源、开发模式都有清晰提示。构建新增 generic publish 配置（release 会生成 latest.yml）；electron-builder 已支持 `CSC_LINK` / `CSC_KEY_PASSWORD` 环境变量自动签名，无证书时跳过签名不失败。
- **性能现代化（A）**：新增常驻 PowerShell worker（`electron/psWorker.ts`）：全应用只保留 1 个 powershell.exe，首次加载 C#/WinRT 类型后复用；命令以 base64 脚本经 stdin 发送，stdout 用 `__FUDAO_BEGIN/END_<id>__` 标记切分；严格串行队列、单命令超时后杀 worker 并自动重启、脚本里的 `exit N` 会被剥掉避免杀掉 worker。
  - 媒体信息 / 封面 / 跳转、音量读取与设置/静音、亮度、主题全部切到常驻 worker（实测音频 get 首次 274ms → 第二次 4ms，媒体信息首次 67ms → 3ms，封面 29ms）。
  - 音频脚本的 `Add-Type` 加了类型存在判断，避免常驻会话重复加载同名 C# 类型；`runPowerShellScript` 仍留给 OCR / 文件占用 / 锁屏脚本等一次性任务。
  - 全屏检测本来就是常驻 helper；系统动作走 Node 原生 API；图标提取已是批量 + 缓存，保留原因：只在同步桌面/首次渲染时跑，不在热路径。

## M11（0.13.0）任务二完成（5/5）

- **万能命令栏**：全局搜索新增「工具：…」命令（截图/OCR/录屏/截长图/翻译/计算/二维码/图片/文件/PDF/快传/转码/占用查询/定时电源等）直接打开对应插件；新增系统动作（锁屏/睡眠/回收站/任务管理器）；新增本地桌面/文档/下载文件搜索（`files:search`）；支持单位换算（复用计算器）与 `译 文本` 直接翻译；全部键盘可达。
- **可配置全局快捷键**：设置 → 行为新增 唤出搜索 / 截图 / 录屏 / 静音 四个 Electron accelerator 输入框，自动同步主进程重新注册；空串取消绑定；生效失败静默记录，冲突由主进程日志提示（后续可加 UI 提示）。主进程 shell 指令新增 `run-plugin` / `toggle-mute`。
- **轻量 AI 助手**：设置里手动配置 Base URL / 模型 / API Key（OpenAI 兼容，默认 DeepSeek，仅本地保存）；插件中心新增「AI 助手 · 雪绒」，支持读取剪贴板、总结、翻译、提取待办、自由对话；无 Key/离线/401/429 都有清晰报错；仅点按钮才发请求。
- **待办升级**：待办支持截止时间（datetime-local）与优先级（高/普通/低），列表显示截止时间与高优先级标记；到点 90 秒内未完成会静默通知一次并可「稍后 10 分钟」。
- **多屏独立布局**：`prefs.json` 新增 `displayProfiles`，每块显示器各自记住面板宽度 / 贴边方向；切屏时先保存旧屏再恢复目标屏配置。布局快照存 `localStorage[fudao.displayLayouts]`（按实际显示器 id），切屏时保存旧屏 doc 并恢复目标屏 doc，首次到新屏沿用当前布局并自动落一份；拔掉显示器时主进程回退到现有可用屏，不丢当前布局。

## M10.2（0.12.2）补充
- 新增自动滚动截长图（`capture:long`）：归一化区域 + 2–10 帧滚动截图 + 像素重叠检测拼接 + 保存 PNG。
- 新增 ipc：`capture:long`。

## M10.1（0.12.1）补充

- **压缩与转码**：接入 `ffmpeg-static`（国内镜像下载；`asarUnpack` 解包；也支持 `FFMPEG_PATH` / 系统 ffmpeg），可做视频压缩→MP4、视频→GIF、提取音频→M4A、GIF 压缩；失败时返回 ffmpeg 的实际错误。
- **文件占用查询**：Windows Restart Manager 查占用进程（PID + 名称），查不到时给说明。
- **PDF 转图片**：pdfjs-dist 在本地把指定页范围导出 PNG（一次最多 20 页），支持保存全部。
- 工具箱 23 个插件卡片全部可打开，不再有「下一批接入」占位。
- 安装依赖提示：国内下 ffmpeg 二进制如卡住，用 `FFMPEG_BINARIES_URL=https://cdn.npmmirror.com/binaries/ffmpeg-static npm install` 或直接设 `FFMPEG_PATH`。

## M9.1（0.11.1）修复

- **控制中心音量**：修好 CoreAudio COM 定义缺 `[ComImport]` 导致 `Ok=false`、整条音量不可用的问题；音量请求在主进程串行执行，滑块拖动以本地值为准、不被慢回包拽回；拖滑块会自动取消静音，并合并成一次请求。
- **四个新工具卡片等高**：文件暂存从 184px 改为 164px，与剪贴板 / 快捷指令 / 倒计时及其它半宽卡片一致。
- **删空「今天」组件后留白**：没有 today 组件时整段隐藏（含段头），不再显示虚线空态说明。
- **去掉面板外阴影**：面板左 / 下 / 圆角外的黑色投影全部移除，只保留玻璃本体与内描边。
- **九宫格贴边隐藏**：打开九宫格等弹层时立即取消队列里的收起计时，弹层存在期间 `collapseNow` 直接拒绝；若仍出现收起与弹层交错，收起后自动隐藏弹层并把边缘箭头提到最上层。

## M9（0.11.0）本轮变更

### 1. 桌面图标自动归组
- 桌面段头新增「自动归组」：只处理顶层散落图标，按类型归类（快捷方式 / 文件夹 / 文档 / 图片 / 音视频 / 压缩包 / 其他文件），同类型 ≥2 个才收进九宫格；已有九宫格顺序与内容不动。
- 若已有同名九宫格（例如上次归组留下的「文档」），新成员直接并进去，不重复建组；没有可归组内容时只给提示。
- 走 `commit` 撤销栈：Toast 里可直接点「撤销」，或按 `Ctrl+Z` 恢复原布局。
- 纯函数 `autoGroupHomeItems()` + store `autoGroupHome()`；新增 `grouping.test.ts` 4 个用例（单测 132 / 17 文件）。

### 2. 快捷指令支持系统操作
- `快捷指令` 的「类型」新增「系统操作」，可选：锁屏、睡眠、打开回收站、任务管理器、Windows 设置、下一张汐云壁纸、播放/暂停、下一首、上一首、静音、音量 ±。
- 系统操作通过白名单 IPC `system:action` 执行（不放开任意命令）；「下一张汐云壁纸」在本地轮换预设壁纸并提示结果。

### 3. 顺手修掉的隐患
- 剪贴板图片预览从 720px / JPEG82 压到 360px / JPEG80（原图另存 `clipboard-cache`），避免 4 张截图把布局与备份撑大。
- 自动备份改为「内容没变不写」：之前每 30 分钟都会生成一份内容相同的备份，白白占满 7 份轮转。
- 说明：剪贴板历史仍保存在布局 JSON / 自动备份里（文本与 360px 预览），如果介意截图进入备份，可在剪贴板组件里点「清空未置顶」或暂停记录。

## M8（0.10.0）本轮变更

### 1. 真实专辑封面
- `getMediaArt` / `system:media-art`：通过 SMTC Thumbnail 读取当前播放器的专辑封面（JPEG/PNG data URL），PowerShell 用反射调用 `AsStreamForRead` 绕开 Win32 流接口转换问题。
- 音乐卡切歌时自动取封面并缓存；切歌早期拿不到会重试 2 次；取不到时回退「按歌名变色的主题封面 + 首字」。实测网易云「若把你」封面正常显示。

### 2. 剪贴板支持图片
- 后台每 1.2 秒同时轮询文本与图片指纹（16×16 位图哈希）；新图片自动进入历史，最多保留 4 张图片（总记录仍 30 条），列表显示缩略图与分辨率。
- 原图按 PNG 存到 `<数据目录>\clipboard-cache`（只保留最近 12 张），点击图片记录时优先用原图回填；缓存缺失时才退回预览图（M9 起为 360px）。新增 IPC：`clipboard:image-hash / read-image / write-image / restore-image`。

### 3. 文件暂存拖出
- 暂存区每一行加拖拽手柄（⠿），`dragstart` 时调主进程 `files:start-drag` → `webContents.startDrag`，可直接把文件 / 文件夹拖到资源管理器、聊天窗口等；编辑布局模式下自动关闭拖出，避免抢卡片拖动。

### 4. 强调色跟随壁纸
- 新增设置「强调色跟随壁纸」：预设壁纸按主色查表（极光→暮紫、日落→暖橙、海盐→青碧、樱霞→玫粉、森林→青碧、石墨→星蓝），自定义壁纸缩到 48×48 采样按色相打分挑最接近的预设强调色；加载失败回退星蓝。
- 点任意手动色块会关闭跟随并应用所选色；设置持久化与备份（`accentAuto`）一并支持。实测自定义粉色壁纸自动取到玫粉。

## M7（0.9.0）本轮变更

### 1. 开始菜单应用库
- 桌面「添加」改为打开「添加应用」浮层：扫描用户 + 公共开始菜单（lnk / url / appref-ms），支持搜索、预览图标、显示路径与「已添加」状态，一键固定；仍保留「从文件选择 exe / 快捷方式…」。
- 新 IPC：`apps:start-menu`、`apps:resolve-paths`；主进程 `startMenuApps()` / `appsFromPaths()`。

### 2. 日程增强
- 重复日程删除时可选「仅本次」或「全部」；`CalendarEvent.skipDates` 记录被单独跳过的日期，`eventsOn / occursOn / reminders` 都遵守。
- 日程行可拖到月历任意日期改期；提醒触发时 Toast 带「稍后 10 分钟」，系统通知点击会把面板唤到前台。
- 备份包与校验支持 `skipDates`。

### 3. 音乐 / 天气
- 音乐进度条可点击 / 拖动跳转（SMTC `TryChangePlaybackPositionAsync`，新 IPC `system:media-seek`），也支持键盘 ←/→ 每次 5 秒；无专辑封面时用「按歌名取色相 + 首字」的动态主题封面，避免空白。
- 天气字段新增日出 / 日落 / 降水概率 / AQI；天气弹层可「自动定位」（IP 粗略城市）与 8 个城市快捷切换；设置里也加了「自动定位」按钮（新 IPC `weather:locate`）。

### 4. 新工具组件（11 个组件）
- **剪贴板**：自动记录最近复制的文字（最多 30 条，可置顶 / 删除 / 暂停 / 清空未置顶），点击即复制回去；数据只存本地布局。
- **文件暂存**：把文件 / 文件夹从资源管理器拖进组件即可暂存（也可点「＋ 添加」），点击打开、可定位与移除；新 IPC `files:pick / files:info`，preload 用 Electron `webUtils.getPathForFile` 拿真实路径。
- **快捷指令**：自定义网址 / 文件 / 文件夹按钮，支持新增与删除。
- **倒计时**：自定义名称与目标时间，显示剩余天数与时分秒，过期后显示已过去多久（默认预填下一年元旦）。
- 新增 IPC：`clipboard:read / clipboard:write`；组件卡片高度 164px（文件暂存 184px）。

### 5. 备份自动保留与分项恢复
- 真实模式启动后 8 秒、之后每 30 分钟自动写一份统一备份到 `<数据目录>\backups\`，只保留最近 7 份（新 IPC `backup:auto`）。
- 设置 → 数据：导入备份时可勾选「布局与组件 / 日程 / 外观与偏好 / 面板设置」只恢复所需部分；旧版纯布局 JSON 仍需勾选布局。
- 打包：接入 electron-builder（`npm run pack` / `npm run dist:win`），生成 256px 应用图标与 NSIS 安装包，数据目录沿用 `fudao-desktop`。
- 版本 0.11.0 · M9；单测 132（17 文件），e2e 213 项。

## M6（0.8.0）本轮变更

### 1. 图标体系重做
- `electron/icons.ts`：一次 PowerShell 批量调用 `SHGetFileInfo + SHGetImageList(SHIL_JUMBO)` 取 256px 图标；与通用白纸一致的结果按缺失处理，回退自绘字形；图标缓存版本升到 4。
- `.lnk` 的 `IconLocation` 优先于目标 exe（修正 WorkBuddy 国内版等用 cmd 启动但自定义图标的快捷方式）。
- 渲染层分析图标透明度 / 包围盒 / 主色：实心方形直接裁进圆角方块；不规则图标用主题色渐变填充底，原图 86% 居中，统一成微信图标占位大小。

### 2. 桌面图标流（按小米大文件夹思路）
- 大文件夹可见方块 = 2×2 四个正常图标合起来的视觉大小（`min(两列跨度, 2×图标 + 行间距 + 40px)`，紧凑档约 140×140、标准档约 178×178），仍占 2×2 网格位；空位不画虚线框；展开九宫格只留 `backdrop-filter` 毛玻璃，去掉面板 / 格子背景与边框，只渲染实际应用。
- 图标名最多两行（统一两行高度）；图标与列 / 行间距随面板宽度连续缩放。
- 「全部应用」与「添加」两个入口移回网格末尾，排在最后一个可见图标之后。

### 2.1 第二轮修正（同日）
- 大文件夹大小按「四个正常图标一起」重算；空位继续不显示；展开层保持纯模糊无边框。
- 贴边隐藏：去掉收起后残留的半透明阴影竖条；把手放大为 26×64 的箭头胶囊（收起窗口宽 26px），方向随贴边左 / 右自动翻转，并修正贴左缘时的面板圆角。
- 音乐歌名不显示根因：PowerShell 5.1 默认用 ANSI 代码页写 stdout，中文歌名被 Node 按 UTF-8 解码成乱码；`mediaInfoScript` 显式设置 `[Console]::OutputEncoding = UTF8`，实测能正确显示中文歌名 / 歌手与进度（如「予你 · 队长」）。
- 去掉窄面板强制单列：半宽组件在紧凑档仍按半宽并排，只保留小字抬到 12px。
- 全局动效：新增 `--ease-out / --ease-spring` 令牌，面板滑入滑出、图标按压回弹、卡片悬浮轻抬、菜单 / 弹层弹性入场、设置分页淡入上移，统一更跟手的节奏并尊重 `prefers-reduced-motion`。

### 3. 日历与重复日程
- 容器宽度 < 430px 时改成单列：月历 344px 占满整宽，下方只留农历信息 + 添加行（此前紧凑面板里挤成两栏，像只显示了左半区）。
- 日程支持 ✎ 编辑已有项、重复规则（不重复 / 每天 / 每周）；`eventsOn` 按规则展开重复项。
- 全天日程（不填时间）在当天 09:00 提醒一次；带时间日程仍提前 10 分钟 + 到点提醒；提醒 key 带日期，兼容重复日程。

### 4. 音乐 / 天气
- SMTC 增加读取播放进度与总时长；音乐卡播放 / 暂停图标随状态切换，播放时本地每秒推进进度条并显示 `当前 / 总时长`。
- Open-Meteo 请求改为 4 天并带每日天气码；点「此刻」的天气打开预报弹层（今天 / 明天 / 周X 高低温）并可手动刷新（新 IPC `weather:refresh`）；去掉重复的「默认北京」chip。

### 5. 面板位置、手动添加、首次引导
- `prefs.json` 新增 `panelEdge: 'left' | 'right'` 与 `displayId`；`panelMetrics` 支持任意显示器 + 左右缘；设置外观页新增贴边位置与显示器下拉（新 IPC `panel:set-edge / panel:set-display / displays:list`）。
- 手动添加应用：`apps:pick` 打开文件选择框（默认定位开始菜单程序目录，可多选 exe / lnk / url 等），`apps:icons` 补图标；布局里 `manual: true` 的项在桌面同步时不会被删除，右键可「从面板移除」。
- 首次启动（非测试模式）显示 3 步引导，只出现一次，之后可在 设置 → 帮助 查看。
- 版本 0.8.0 · M6；单测 128（16 文件）。

## M5.4（0.7.0）本轮变更

### 1. 统一备份包（布局 + 日程 + 偏好）

- 设置 → 数据 → **导出备份**：一个 JSON 里打包布局与组件设置、待办、便签、日程（`agenda`）、主题 / 壁纸 / 毛玻璃 / 工作时段 / 打开方式 / 贴边隐藏 / 全屏避让、面板宽度与天气城市。
- **导入备份**：覆盖当前布局、日程与偏好，同时把 `panelWidth` / `weatherCity` 写回主进程；布局仍可按 `Ctrl + Z` 撤销。旧版纯布局 JSON 也兼容（并提示不含日程与偏好）。
- `src/shared/backup.ts` 用 zod 校验备份结构与日程时间；`parseBackup` 里的布局仍走 `parseLayout`（可迁移 v2 / v3 旧布局）。

### 2. 贴边隐藏更懂「别打断」

- 便签 / 待办 / 日历 / 城市输入框聚焦（含 `contenteditable`）时，鼠标移出不再自动收起。
- 新增**全屏时自动收起**（默认开）：主进程常驻 PowerShell 小助手（P/Invoke user32）检测前台窗口是否覆盖整块显示器，全屏视频 / 游戏 / 演示时隐藏面板，离开全屏后恢复。测试模式下不启动。

### 3. 图标 / 九宫格交互与键盘可达

- 桌面图标 `HomeTile` 改为 `role="button"` 的容器（不再用 button 套 button）；大文件夹前 8 格与「更多」是真正的 `<button>`，可 Tab 聚焦。
- 九宫格浮层里的图标支持 Enter 启动；文件夹前 8 格与九宫格浮层也遵循「单击打开 / 双击打开」。
- 设置、全局搜索、全部应用、九宫格四个弹层补齐**焦点圈定与焦点恢复**（`useFocusTrap`）。

### 4. 控制中心不再嵌套滚动

- 移除固定的 236px 卡高，高度随内容；动作网格去掉内部滚动条，窄 / 紧凑面板下也不会出现「卡片里再滚一层」。
- 全屏避让、音量 / 亮度缓存见下文性能章节。

### 5. 设置面板重整

- 面板高度随内容（上限 `100vh - 40px`），不再固定撑满整屏留一大片空白。
- 新增独立「帮助」页：快捷键 + 手势与鼠标操作从「行为」页搬出，「行为」页只留可调项。
- 版本号来自 `package.json`（`app:status`），里程碑来自 `src/shared/version.ts`（当前 `M5.4`）；修正关于页「待办同步到日程」等不实文案。
- 数据页文案更新为「导出备份 / 导入备份」。

### 6. 精简重复组件

- 下架「时钟日历」「天气」两个与顶部 Hero 重复的组件（`src/renderer/widgets/clock`、`weather` 已移除）；添加面板剩 7 个组件。
- 布局解析时会把 v4 里残留的 `clock` / `weather` 组件直接丢弃。

### 7. 文案与入口

- 桌面段头改为「已同步 · N 项」（N 含文件 / 文件夹 / 九宫格成员）；「全部应用 ›」移到段头右侧，不再孤零零占一行；超出 39 项时显示 `全部应用 +N ›`。
- 全部应用浮层：头部「共 N 项」，右上角改为 `×` 关闭按钮。
- 添加组件 / 行为页 / 帮助页文案同步，设置页不再出现「9 个组件」「M5.1」等旧说法。

### 8. 拖拽自动滚动

- 整理模式拖动卡片、拖动桌面图标靠近面板上下边缘时自动滚动（`src/renderer/ui/edgeScroll.ts`），滚动后实时重算落点。

### 9. 性能

- 系统状态采集 1.5s → **3s**，且面板收起 / 隐藏 / 不可见时暂停（主进程轮询改为递归 `setTimeout`，只在上一次完成后排下一次）。
- 控制中心每次窗口 focus 不再连起 3 个 PowerShell：8 秒内不重复探测；无亮度设备的结果记住，之后不再白跑 WMI。
- 音乐正在播放查询缓存 2.5s、10 秒节流；面板不可见时跳过定时轮询。

### 10. 静默日程通知

- `upcomingReminders` 纯函数计算「提前 10 分钟 + 到点」两次提醒；App 每 30 秒对表，日程被改 / 删时清理旧定时器。
- 主进程 `app:notify` 校验标题 / 正文长度并去控制字符，发**静默** Windows 通知。

### 11. 音乐卡显示正在播放

- 通过 WinRT SMTC（`system:media-info` IPC + 缓存）读取当前媒体会话的歌名 / 歌手 / 来源应用 / 播放状态；无会话时回退到原提示。
- 媒体键发出后 0.5s / 1.4s 各补一次刷新；暂停时均衡器动画停止。

## 快捷键与鼠标

| 操作 | 作用 |
| --- | --- |
| 上下滚动面板 | 浏览 此刻 / 今天 / 桌面 / 工具（上下边缘渐隐提示） |
| 点按大文件夹里的图标 | 直接打开该应用（前 8 个，遵循单击 / 双击设置）；点第 9 格「更多」打开九宫格浮层 |
| 点图标流末尾的「全部应用」 | 打开全部应用浮层（分组 + 搜索） |
| 拖动整理模式中的卡片 | 与另一张卡片换序（跨段拖动会改归属段），靠近上下边缘自动滚动 |
| 拖动图标到另一图标中心 | 合并成大文件夹 / 并入已有文件夹 |
| 拖动图标到图标边缘或空白 | 按阅读顺序插入，靠近上下边缘自动滚动 |
| 长按图标 480ms | 进入整理模式并开始拖动 |
| 右键空白处 / 图标 / 大文件夹 | 面板菜单 / 图标菜单 / 文件夹菜单 |
| 「···」按钮 | 打开面板菜单 |
| 鼠标移出面板（650ms） | 贴边隐藏成所在侧边缘细条；移到细条展开；正在输入时不收起 |
| 前台出现全屏应用 | 自动收起面板，离开全屏后恢复（设置可关） |
| `Ctrl + K` | 打开 / 关闭全局搜索 |
| `Ctrl + Alt + Space` | 系统级全局快捷键唤起搜索（被占用时仅告警） |
| `Ctrl + ,` | 打开 / 关闭设置 |
| `Ctrl + E` | 进入 / 退出整理模式 |
| `Ctrl + Z` | 撤销上一步布局改动 |
| `Esc` | 关闭最上层浮层 / 右键菜单 / 退出整理模式 |
| `Delete / Backspace` | 整理模式下移除焦点卡片 |
| `↑ / ↓` | 整理模式下焦点卡片与同段相邻卡片换位 |
| `Tab` / `Enter` / `Space` | 桌面图标可聚焦并用键盘打开；弹层内焦点圈定 |

## 目录结构

```text
assets/                   托盘图标
electron/                 主进程
  main.ts                 侧拉面板窗口、贴边收起 / 展开、托盘、全局快捷键、全屏避让接线
  panel.ts                面板几何：三档宽度、全高、10px 收起细条
  prefs.ts                prefs.json：panelWidth / weatherCity 持久化
  tray.ts                 托盘菜单
  icons.ts                批量提取 Windows Shell 256px 图标
  fullscreen.ts           全屏应用检测小助手（PowerShell + user32 P/Invoke）
  media.ts                Windows SMTC 正在播放信息（缓存 + 解析）
  autostart.ts, systemActions.ts, audio.ts, brightness.ts, theme.ts, powerShell.ts
  ipc/index.ts            IPC（layout:export/import、panel:*、app:prefs、app:notify、system:media-info 等）
  providers/
    apps.ts               只扫桌面 + 内置系统应用、图标提取与缓存、fs.watch 监听
    lnk.ts                .lnk / .url 解析（目标 exe / 图标位置）+ 单测
    system.ts, weather.ts 系统状态（3s 活跃时采集）；Open-Meteo 天气与城市解析
  store/layout.ts         layout.json 读写与损坏备份
src/preload/              contextBridge 白名单
src/shared/
  ipc.ts                  IPC 通道与类型
  schema.ts               zod LayoutDoc v4 schema 与迁移
  backup.ts               统一备份包 schema / 解析 + 单测
  system.ts               系统动作 / 音量 / 亮度 / 主题 / 通知校验 / 媒体脚本 + 单测
  version.ts              里程碑常量
src/renderer/
  core/home/              图标模型与单测、workday.ts 工作时段
  core/layout/            默认纵向流布局、zustand 布局 store（撤销、保存、导入替换、syncDesktop）+ 单测
  core/agenda/            全局日程 store、reminders.ts 提醒调度 + 单测
  core/settings/          外观与行为偏好（theme / accent / glassBlur / wallpaper / workStart..end / openMode / edgeHide / fullscreenAutoHide）
  core/theme/             6 组预设壁纸 + 自定义壁纸压缩 + applyAppearance / defaultWallpaper
  core/registry/          WidgetDef 契约 + 自动注册
  core/viewport/          面板尺寸 store（--panel-w / --panel-h）
  core/focus/, core/pomodoro/, core/apps/（真实图标缓存 + visual.ts 兜底配色 / 类型标签）
  home/                   桌面图标流 HomeApps、Tile（图标 / 大文件夹面板 / 幽灵）、AllApps、GridOverlay、useTileDrag、home.css
  shell/                  Hero（此刻）、 Desktop（纵向流）、 WidgetFrame、 EditBar、 ContextMenu、 hero.css
  shell/settings/         设置面板（外观 / 行为 / 帮助 / 数据 / 关于）
  shell/palette/          全局搜索面板
  widgets/                calendar / music / notes / pomodoro / quick / sysmon / todo
  ui/                     Toast、ConfirmButton、MiniPanel、useOutsideDismiss、useFocusTrap、edgeScroll、Onboarding、isImeComposing
  styles/                 tokens.css（设计令牌、深 / 浅色、卡片材质）、 global.css（外壳、纵向流、卡片流、编辑态、添加面板）
scripts/                  启动脚本、托盘图标生成脚本
```

## 数据与调试

- **布局** `%APPDATA%/fudao-desktop/layout.json`（v4：`widgets[]` + `apps[]` + `appsSeeded`）；读到 v3 及更早自动迁移，损坏或不兼容先备份 `layout.corrupt-<时间>.json` 再回退默认。
- **偏好** `%APPDATA%/fudao-desktop/prefs.json`（`panelWidth: 'compact' | 'standard' | 'wide'`、`weatherCity`、`panelEdge: 'left' | 'right'`、`displayId`）。
- **图标缓存** `%APPDATA%/fudao-desktop/icon-cache.json`（可随时删除；版本号变更自动失效）。
- **本地缓存**：`localStorage['fudao.settings']`（`theme / accent / glassBlur / wallpaper / wallpaperCustom / panelWidth / weatherCity / panelEdge / displayId / 工作时段四段 / openMode / edgeHide / fullscreenAutoHide`）、`localStorage['fudao.agenda']`（全局日程，**备份包导出时会一并带走**）、`localStorage['fudao.pomodoro']`（番茄钟计时）。待办条目、便签内容与全部组件设置随布局 `widget.settings` 保存 / 导出。
- **备份包**：`{ kind: 'fudao-backup', version: 1, exportedAt, layout, agenda, settings, prefs }`；导入旧版纯布局 JSON 仍兼容。备份写着日程也会一起丢的问题已修。
- 环境变量：`FUDAO_USER_DATA=<dir>`；`FUDAO_DESKTOP_DIR=<dir[;dir]>`；`FORCE_DARK=1` / `FORCE_LIGHT=1`；`DISABLE_GPU=1`；`FUDAO_NO_AUTOSTART=1`。
- 自动化测试专用：`FUDAO_TEST_MODE=1` 时 `apps:launch`、`apps:reveal`、`system:action`、`shell:open-external` 只校验不产生副作用，`system:audio` 走内存模拟，`system:media-info` 返回空会话，`app:notify` 不真弹，全屏避让不启动；`FUDAO_TEST_LAYOUT_FILE=<path>`、`FUDAO_TEST_WALLPAPER_FILE=<png>`。
- 主进程：面板可见时每 3 秒采集系统状态、天气每小时刷新、桌面 700ms 防抖重扫；数据走 `data:update`，面板尺寸 / 收起走 `panel:update`，托盘与快捷键指令走 `shell:command`。
- 新 IPC（累计）：`app:notify`、`app:set-fullscreen-guard`、`system:media-info`、`system:media-seek`、`weather:refresh`、`weather:locate`、`apps:pick`、`apps:icons`、`apps:start-menu`、`apps:resolve-paths`、`files:pick`、`files:info`、`clipboard:read`、`clipboard:write`、`backup:auto`、`panel:set-edge`、`panel:set-display`、`displays:list`。设置里版本与里程碑显示为 `0.9.0 · M7`。

## 验收与质量

- **单元测试**：`npm test` **128 个用例 / 16 个文件**：图标模型 22、布局 store 10、系统动作 / 音量 / 通知 / 媒体脚本 20、schema 8（含 v4 丢弃时钟 / 天气残留）、`.lnk` / `.url` 解析 8、搜索 5、日历 model 12（含重复日程）、工作时段 8、待办 7、番茄钟 model 5 + store 4、诗词 3、图标兜底 3、便签 3、备份包 5、日程提醒 5。
- **端到端验收脚本**：`.workbuddy/shots/m5-verify.mjs`（CDP 真实鼠标 / 键盘事件，带断言与退出码），在 `FUDAO_TEST_MODE=1` + 隔离数据目录 + 夹具桌面下覆盖 **213 项**，当前 **213/213 PASS**（日志 `.workbuddy/shots/m5-verify.log`），17 节：

  ```bash
  # 1. 生成夹具桌面（文件 / 文件夹 / .url / 复制一个真实 .lnk）
  node .workbuddy/shots/m4-fixture.mjs .workbuddy/m5-verify-desktop
  # 2. 用隔离数据与夹具桌面启动（另开一个终端）
  FUDAO_USER_DATA="$PWD/.workbuddy/m5-verify-data" FUDAO_TEST_MODE=1 FUDAO_NO_AUTOSTART=1 \
  FUDAO_DESKTOP_DIR="$PWD/.workbuddy/m5-verify-desktop" DISABLE_GPU=1 \
  node scripts/launch-electron.mjs . --remote-debugging-port=9251
  # 3. 跑验收
  node .workbuddy/shots/m5-verify.mjs 9251 .workbuddy/m5-verify-desktop
  ```

  覆盖：首次启动默认外观 → 外框与此刻 → 纵向流结构 / 卡片高度（控制中心随内容）→ 480×1040 滚动与上下 mask → 桌面图标段（5 列 / 大文件夹约 178px 可见方块 / 自绘兜底 / 全部应用与添加入口排在末尾 / 图标两行）→ 菜单 / 右键 / 九宫格（无空位、纯模糊）→ 全部应用 → 待办增改勾选 + 输入聚焦不自动收起 + 下一个日程 → 添加组件（11 项）→ 日历增强 → 整理模式 → 合并 / 排序 / 撤销 → `fs.watch` → 全局搜索与设置（帮助页 / 版本 0.9.0 · M7 / 数据页备份文案）→ 重载持久化 → 贴边隐藏 → 39 项上限 → 300px 窄面板回归 → 浅色材质 → 无 Runtime 异常。
- **本轮附加集成检查**：`.workbuddy/shots/feature-check.mjs`（日历编辑 / 重复 / 全天、紧凑日历单列、贴边位置切换、手动添加 charmap.exe 并跨桌面同步保留、九宫格纯模糊无空位、图标统一 62px 且不规则带主题色）全 PASS；`backup-check.mjs` 备份往返全 PASS；`onboard-check.mjs` 非测试模式 3 步引导出现并写入 `fudao.onboarded=1` 全 PASS。
- 文档截图已清理，不再随源码仓库分发。
- **自动化里的真实副作用边界**（`FUDAO_TEST_MODE=1` 下只验证调用链，仍需真机手动确认）：
  - 真实启动桌面应用（`shell.openPath`）与「在资源管理器中显示」；
  - 系统音量（PowerShell + CoreAudio）、屏幕亮度（WMI）、锁屏 / 睡眠 / 重启 / 关机；系统文件对话框；
  - 系统通知实际弹出样式（自动化里验证了校验与调用链，未等待真实通知）；
  - Windows SMTC 有会话时的歌名 / 歌手显示（本机测试时无正在播放会话，已验证无会话回退与脚本查询成功）；
  - 多显示器 / 不同 DPI 下的面板三档宽度与换屏重算（当前只按主屏工作区）；
  - 天气城市解析依赖 Open-Meteo 联网（验收里用「上海」验证过成功路径；断网时保留旧天气并提示）；
  - 全局快捷键 `Ctrl+Alt+Space` 被占用时仅控制台告警；贴边隐藏的真实鼠标移出由 `document` 的 `mouseleave` 驱动，自动化中通过合成 `mouseleave` 事件验证；
  - 全屏避让的 PowerShell 小助手已用临时全屏窗口单独验证 hide / show 切换；未在真实游戏 / 全屏视频上长时间观察。
- **仍未做 / 留待后续**：打包 exe / 安装器与自启路径迁移到安装目录、多显示器独立布局、大文件夹成员拖回桌面独立（现有九宫格浮层拖出即移出）、未读角标、剪贴板历史、相册、布局云同步、插件机制、天气多日预报。
