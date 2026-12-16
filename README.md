<p align="center">
  <img src="./public/brand/starrygal-logo.png" alt="StarryGal" width="430" />
</p>

<h1 align="center">StarryGal 1.0</h1>
<p align="center"><strong>把故事，收进日常。</strong></p>
<p align="center">把本地 Galgame 和已安装的 Steam 作品摆在同一个书架上。<br />下次打开，从上次读到的地方继续。</p>

<p align="center">
  <a href="https://github.com/loveyong07/loveyong-starrygal/releases/download/v1.0.0/StarryGal_1.0.0_windows_x64_setup.exe"><img src="./.github/assets/starrygal-download.svg" width="246" height="58" alt="下载 StarryGal 1.0.0 Windows x64 安装包" /></a>
</p>

<p align="center">
  <a href="https://github.com/loveyong07/loveyong-starrygal/releases/tag/v1.0.0">v1.0.0 · 更新与下载</a> ·
  <a href="https://loveyong07.github.io/loveyong-starrygal/">浏览器体验</a> ·
  <a href="./LICENSE">GPL-3.0-only</a>
</p>

<p align="center">
  <a href="#界面预览">界面预览</a> ·
  <a href="#快速上手">安装与升级</a> ·
  <a href="#数据与备份">数据与备份</a> ·
  <a href="#开发运行">开发运行</a> ·
  <a href="https://loveyong07.top/contact">反馈</a>
</p>

## 界面预览

<p align="center">
  <a href="./.github/screenshots/v1-library.png"><img src="./.github/screenshots/v1-library.png" width="940" alt="StarryGal 1.0 白底游戏库。上方是三张最近打开卡片，下方是封面书架，左栏不显示版本号。" /></a>
</p>
<p align="center"><sub>纯白书架 · 小封面保持原比例，点卡片上的启动按钮即可继续。</sub></p>

<details>
<summary>切换到原版樱花风景，看看玻璃质感</summary>

[![原版樱花背景上的玻璃侧栏和游戏库](./.github/screenshots/v1-stock.png)](./.github/screenshots/v1-stock.png)

在「外观与玻璃」里切换背景，也可以单独调整柔焦和透明度。

</details>

<sub>1.0 界面实拍 · 浏览器 WebGL2 · 1440 × 900。示例作品、封面和游玩记录不会加入正式游戏库。</sub>

### 先试这三个细节

1. **继续上次的故事。** 「最近打开」最多显示三张小卡：等比封面、打开日期和启动按钮。不把封面拉满做横幅，浏览器窄窗口可横向滚动。没有游玩或详情浏览记录时，这一组不会占空间。
2. **让左栏安静下来。** 纯白背景下减淡了整条侧栏的灰底和阴影，保留选中项的淡蓝。原版壁纸模式不受影响；版本信息收进「关于项目」，不再出现在左下角。
3. **调出自己喜欢的玻璃。** 打开「外观与玻璃 → 背景」切换纯白、原版或自定义。滑动调节柔焦、不透明度，或直接选择「通透／柔和／阅读」。界面可关闭动效，也遵从系统的减少动态效果设置；设备不支持 WebGL2 时自动使用 CSS 磨砂。

| 背景 | 什么时候使用 | 已保存的图片 |
| --- | --- | --- |
| 纯白 | 没有外观记录的新用户默认使用，突出封面和文字 | 留在本机 |
| 原版 | 喜欢原来的樱花、湖面与天空；旧版已有外观记录但没选图时沿用 | 留在本机 |
| 自定义 | 选择本地 PNG、JPG 或 WebP；旧版已保存的自定义背景优先沿用 | 替换图片时更新本地副本，不改原文件 |

「晴昼 / 星夜 / 跟随系统」控制明暗。在星夜模式下，「纯白」会显示为「纯色」，底色也会变暗。还可以单独设置主题色（晴空蓝 / 雾凇紫 / 初樱粉）、正文底色和星光微动。点击「恢复默认」也会保留自定义图片。

<details>
<summary>展开查看早期桌面版界面（仅作功能对照，并非本版预览）</summary>

| 作品详情与 PV | 截图、故事标签与资源入口 |
| --- | --- |
| ![早期桌面版的游戏详情页](./.github/screenshots/game-detail.png) | ![早期桌面版的详情页下半部分](./.github/screenshots/game-detail-media.png) |
| **资料匹配** | **数据源与 Token 设置** |
| ![早期桌面版的关键词搜索与候选匹配](./.github/screenshots/touchgal-match.png) | ![早期桌面版的资料设置](./.github/screenshots/metadata-settings.png) |

[查看早期外观设置](./.github/screenshots/appearance-glass.png) · [查看早期游戏库](./public/brand/starrygal-preview.png)

</details>

## 快速上手

**只提供 Windows 10 / 11 x64 中文安装版。** 从 [v1.0.0 发布页](https://github.com/loveyong07/loveyong-starrygal/releases/tag/v1.0.0) 的 Assets 下载 [`StarryGal_1.0.0_windows_x64_setup.exe`](https://github.com/loveyong07/loveyong-starrygal/releases/download/v1.0.0/StarryGal_1.0.0_windows_x64_setup.exe)。首次安装可选目录；已安装旧版的用户，先正常退出游戏和启动器（含系统托盘），再用同一个 Windows 用户运行新版安装包，**无需先卸载**。

> [!NOTE]
> v1.0.0 不发便携版。GitHub 自动生成的 Source code 不是安装包；网页演示也不是 Windows 应用。用过旧便携版的用户请先[备份](#数据与备份)再转到安装版，不要用安装包替换旧 EXE。

<details>
<summary>核对安装包 SHA-256</summary>

在安装包所在文件夹打开 PowerShell，运行：

```powershell
Get-FileHash .\StarryGal_1.0.0_windows_x64_setup.exe -Algorithm SHA256
```

结果应与同版本 [`SHA256SUMS.txt`](https://github.com/loveyong07/loveyong-starrygal/releases/download/v1.0.0/SHA256SUMS.txt) 的记录一致。不一致时不要运行，回发布页重新下载。

</details>

### 在 Windows 添加第一部作品

1. 打开已安装的 StarryGal，阅读公告。首次自动发现会查找常用游戏目录与 Steam 库，**核对候选名称和路径后再导入**。
2. 游戏在别的盘？用「导入游戏 → 扫描文件夹」。只想添加一部作品？点「添加游戏」，选择或拖入游戏主程序 `.exe`。
3. 填写准确的作品名，便于匹配封面和简介。也可以点「补全资料」，或进入详情页用「匹配资料」手动确认。**没有匹配结果也能添加和启动**。
4. 点击「开始游戏」。如需切换启动程序、添加参数或选择 Locale Emulator 日文区域与 Magpie 全屏超分，进入详情页的「启动与辅助」。
5. 在「存档备份」中选择该游戏实际使用的存档目录，再创建快照或设置自动备份。移动游戏目录后，用「更多 → 路径检查与修复」更新记录。

> 本启动器完全开源免费，请使用时务必将游戏名称填入正确的名称，以便于自动导入

### 收藏、筛选与详情

- **游戏库**：按游玩状态筛选，按最近添加、最近打开、名称或时长排序；可选小封面、大封面或列表。返回游戏库时恢复原本的滚动位置。
- **游玩记录**：进入详情页后，未开始作品切换为「游玩中」，但不会因此增加游玩时长。桌面端按实际运行进程计时；「已通关」由你手动标记，再次打开不会覆盖。
- **封面与影片**：封面支持放大、自定义和恢复原图。可查看作品简介、官网、截图和标签；视频直链可在详情页播放，Bilibili、YouTube、Vimeo 等页面通过浏览器打开。放大截图后可以横滑翻页。影片区支持手动设置 PV / OP 链接。
- **外部资源**：「探索与资源」保留 [TouchGal](https://www.touchgal.ink/)、[InariGAL](https://inarigal.com/) 和 [Moyu Moe](https://www.moyu.moe/) 入口。资源和补丁在对应网站处理，启动器不提供游戏本体。

### 快捷键与窗口

| 操作 | 效果 |
| --- | --- |
| `Ctrl + K` 或 `Ctrl + F` | 聚焦搜索；在详情页时先返回游戏库 |
| `Esc` | 清除搜索或关闭当前弹窗、菜单 |
| `←` / `→` | 查看放大的截图时翻页；也可操作横向排列的筛选按钮 |
| `↑` / `↓` | 聚焦桌面左侧导航时切换收藏、最近游玩等栏目 |
| 拖动 / 双击顶部空白处 | 移动窗口 / 切换最大化 |
| 拖动窗口边缘 | 调整尺寸，桌面版记住上次窗口状态 |
| 关闭窗口 | 按偏好进入托盘或退出；有游戏在运行时可先结算时长 |

桌面窗口首次以 `1280×720` 居中启动，最小尺寸为 `1100×700`。版本号可点左下的「关于项目」图标查看；公告可从「更多 → 公告」重新打开。

## 数据与备份

**本次更新沿用原应用标识 `top.loveyong.opengal`、SQLite 数据库和已有外观存储键。** 背景选择与图片分开保存，不需要为换背景重新导入游戏。若旧图片暂时读不到，会显示纯色背景，可以重新选图。

| 项目 | 保存位置与说明 |
| --- | --- |
| 游戏库、收藏、记录、设置 | 桌面版使用 `%APPDATA%\top.loveyong.opengal\galgame.db`。程序管理的封面和 TouchGal 缓存分别位于同一目录下的 `covers\`、`touchgal-cache\v1\`。 |
| 存档快照 | `%LOCALAPPDATA%\top.loveyong.opengal\save-backups\<游戏 ID>\`。游戏正在使用的原始存档可能位于其他位置。 |
| 外观与背景 | 桌面 WebView 或浏览器的 `localStorage`（`galgame.studio.appearance.v1`）与 IndexedDB（`starrygal.preview.media.v1`）。大图可能缩小后保存副本。 |
| 源码预览游戏库 | 在同一浏览器配置和同一来源下保存（`galgame.preview.library.v1`）。浏览器与桌面端不互通，更换域名、端口或清除站点数据可能看不到旧记录。 |
| 游戏本体 | 仍在原安装目录。「移出游戏库」移除管理记录，不会删除游戏程序。 |

### 升级前备份，升级后核对

1. 正常退出游戏和启动器（含托盘），复制上表中的两个 `top.loveyong.opengal` 目录到其他位置，再单独备份游戏本身的存档与自定义背景原图。只复制 EXE 或数据库不能带走全部数据。备份可能含私人路径和 Token，请勿公开上传。
2. 安装版从同一 Windows 用户直接覆盖升级，不要勾选删除应用数据。使用旧便携版的用户可另存旧程序，安装新版后从开始菜单打开；不要让两个版本同时运行。
3. 打开新版，先核对游戏库、收藏、游玩时长、背景和存档快照。若发现数据缺失，不要立即重新导入或覆盖备份。先退出新版并另存当前应用目录，再用升级前的备份恢复；需回退时，保留旧安装包与对应的旧数据备份，不要直接让旧程序写入新版正在使用的数据。

## 资料匹配与常见问题

**选了壁纸却看不到？** 检查「背景」是否选中了「原版」或「自定义」，再调高「背景不透明度」。若提示无法读取图片，可重新选择本机原图。

**搜不到作品？** 用 3～100 个字符的名称、别名或原文搜索。默认只查询全年龄条目，分级范围可在「资料设置」中调整。未收录或资料不全的作品允许手动填写。

**想更新资料但保留自己的封面？** 默认只补空白字段。「更新资料」或「从网站重新获取」可刷新缓存，匹配前可选择替换接口资料；自定义封面和手动 PV 单独保留。

**遇到网络或额度问题？** 稍后重试，或通过 [TouchGal API 文档](https://developer.touchgal.com/docs/api) 申请个人 Token，在「资料设置」填写。只向可信服务提供 Token。已有本地资料和本地启动不依赖本次查询成功。

**怎样检查更新？** 打开「更多 → 检查更新」。发现新版本时可前往 [GitHub Releases](https://github.com/loveyong07/loveyong-starrygal/releases/latest)，不会自动安装。历史发行版仍可在发布列表查看。

<details>
<summary>TouchGal 中转、缓存与部署说明</summary>

- 默认公开中转为 `https://loveyong07.top/api/starrygal`。搜索词、条目标识和分级选项会按需发送给所用资料服务。使用自定义地址前，请确认该服务可信。
- `src/features/galgame/touchgal.ts` 处理搜索、详情解析、标题匹配与资料合并。`src-tauri/src/commands/touchgal.rs` 负责桌面请求、超时和响应大小限制；浏览器预览发起不带 Cookie 的请求。
- 桌面端 `src-tauri/src/commands/touchgal_cache.rs` 按地址、分级、关键词、分页与条目标识区分缓存，合并重复请求。本地缓存包括成功但未命中的结果，不记录 Token。刷新失败时保留原缓存。
- `api/starrygal.js` 是 Vercel 中转函数，支持请求合并、缓存与实例级限流。共享密钥只从服务端环境变量 `TOUCHGAL_API_TOKEN` 读取，勿加 `VITE_` 前缀，也不要提交真实密钥。

</details>

## 开发运行

[浏览器体验](https://loveyong07.github.io/loveyong-starrygal/) 与桌面端数据隔离。浏览器可体验外观、收藏和搜索；不会扫描电脑、启动 EXE、读取桌面保存的记录或管理存档。之前分享的单文件 HTML 也是演示页，不是便携版程序。

使用 Node.js 24 和 `package.json` 中固定的 pnpm 版本。**在包含本次修改的源码根目录**运行以下命令，无需安装 Rust 或编译 Windows 程序：

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

打开开发服务显示的地址（默认 `http://localhost:1420`）。桌面浏览器建议使用 `1280×720` 或更大窗口。全新预览没有你的桌面游戏数据，可手动添加测试条目。不要把真实凭据和私密路径用于公开演示。

### 验证预览

```bash
pnpm typecheck
pnpm test
pnpm check:ipc
pnpm check:release
pnpm build
pnpm build:pages
```

`build` 和 `build:pages` 只构建前端；后者针对 GitHub Pages 子路径。`check:release` 核对版本、应用标识和安装配置，不执行打包或发布。

<details>
<summary>桌面开发、版本与发布流程</summary>

- 在 Windows x64 上另装 Rust stable、MSVC C++ 构建工具、Windows SDK 和 WebView2。`pnpm tauri dev` 启动桌面开发版；建议使用隔离测试账户，以免读写实际游戏库。
- 在桌面环境运行 `cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --locked` 验证原生逻辑。浏览器预览不能取代 Steam、进程计时、存档快照或 Windows 覆盖升级测试。
- 同步维护 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 和 [RELEASE.md](RELEASE.md)。应用标识、数据库位置和安装升级标识不要随版本变更。
- [.github/workflows/release.yml](.github/workflows/release.yml) 的候选分支只构建和验收，不发布。发布前检查自定义目录安装、启动和覆盖升级；正式发行只上传 NSIS 安装器与 `SHA256SUMS.txt`，不分发便携应用。预览版本号不会进入正式发布流程。
- NSIS 中文模板基于 Tauri CLI 2.12.2，升级 CLI 时应同步核对 `src-tauri/windows/` 下的模板和 MIT 许可。签名更新产物尚未启用。

</details>

### 源码导航

| 位置 | 内容 |
| --- | --- |
| [src/features/galgame](src/features/galgame/) | React 18、TypeScript、Vite、Tailwind CSS；游戏库、详情、外观、媒体、资料适配 |
| [src/lib/liquid-glass](src/lib/liquid-glass/) | WebGL2 玻璃渲染与光学参数 |
| [src-tauri/src](src-tauri/src/) | Tauri 2、Rust、SQLite；本地与 Steam 扫描、启动、存档与缓存 |
| [api](api/) | TouchGal 资料中转 |
| [tests](tests/) · [scripts](scripts/) | 单元测试、IPC 契约、版本一致性与升级验证 |

## 致谢与许可

- 基于 [morilove37/KoiPage](https://github.com/morilove37/KoiPage) 开发，保留原作者署名与 [GPL-3.0-only](LICENSE) 许可。代码免费提供，不附带担保。
- 界面交互参考 [Liquid Glass UI 文档](https://liquidglass.onemorethink.dev/docs)。玻璃渲染沿用 [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) 的开源实现；[上游来源及 MIT 许可](public/third-party/liquid-glass.txt)随前端分发。
- 资料接口设计参考 [KunMoe/kun-touchgal-next](https://github.com/KunMoe/kun-touchgal-next)，资料来自 TouchGal。感谢 [Phosphor Icons](https://github.com/phosphor-icons/react)、[Manrope](https://github.com/sharanda/manrope)、Tauri、React 及其他上游维护者。
- Locale Emulator、Magpie、LunaTranslator、7-Zip 各自的许可、声明和对应源码见 [src-tauri/resources](src-tauri/resources/)。再分发时请一并保留。
- StarryGal 人物抱星标志由使用者原创提供，透明素材经 ImageGen 处理，原版背景由 ImageGen 生成。游戏封面、简介、截图、影片及上游保留的角色素材归各自权利方所有，代码许可不改变素材权利。

欢迎通过 [反馈与联系](https://loveyong07.top/contact) 告诉我你的使用体验。如果遇到问题，请附上版本、操作步骤和已遮挡个人信息的截图。
