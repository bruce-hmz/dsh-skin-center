# 更新日志

版本号与插件内的 `SKIN_VERSION` 一致;应用内「检查更新」比对的是本仓库 Releases 的最新 tag。

> 本仓库从插件版起步。v1.0.0(源码补丁形态)的历史见上游 [HeiGeAi/deepseek-harness-skin](https://github.com/HeiGeAi/deepseek-harness-skin)。

## v2.2.0-rc.1 — 2026-09-15

**适配 DeepSeek Harness `0.1.5-rc.2` 与官方 Electron 桌面端**

- **载体无关化(桌面端可装可用)**:Host 半边不再依赖 `webServer` 服务。首屏引导改走 `webserver/index-inject` 注入表(Web 宿主与桌面宿主同源);全部数据路由改到 connection 服务的 `/api` 精确路由注册表——Web 载体由 HTTP 桥自动挂载,桌面载体由 `dsh-app://` 分发,一套代码双端通用。
- **路由迁移**:皮肤样式表 `/dsh-skins/skins.css` → `/api/skin-center/skins.css`;主题包导出 `/dsh-skins/themes.json` → `/api/skin-center/themes.json`;背景图前缀路由 → 精确路由 `?name=` 选取(`asset` 与 `skin-image`),连接注册表不支持前缀匹配。
- **跟随上游 UI 改名**:右侧详情栏类名 `detailsCol` → `rightbarCol`(v0.1.x 改名,旧选择器静默失效);视图页签盖章收窄到会话头部 tablist——v0.1.5 起「插件管理」设置区与轨迹详情也渲染 `role="tab"`,原规则会误吃到 chrome 皮肤的 QQ 页签样式。
- **客户端 externals 对齐 v0.1.5 模块表**:冻结模块表不再播种 `dsh-client-runtime/client`(store 引擎迁至新平台模块 `@deepseek-ai/dsh-client-store`)及 web-react/ui-attachment/schema-form——皮肤行的 store 已迁移,externals 清单收紧为 PLATFORM_MODULES 子集,否则加载器报 "missed the module table" 且插件静默失效。
- **真机回归**:DSH `0.1.5-rc.2` Web UI,35 套皮肤 × 8 项对比度契约构建期全过;数据路由、首屏内联、运行时盖章、设置面板皮肤行、QQ 标题栏与换肤渲染逐项验证。
- 基线提升到 `0.1.5-rc.2`;旧宿主(rc.6 ~ rc.7)请继续使用 v2.1.0-rc.2。

## v2.1.0-rc.2 — 2026-08-19

**修复 P1:选中皮肤后设置面板的 Skin 行消失**

- 症状:点击任意皮肤后,设置 → 通用设置 里的皮肤选择区在当前及后续打开中消失(需刷新页面恢复)。每个新用户首次换肤必现。
- 根因:`selection.imported` 是 Record 对象,`loadSelection().then` 与 `adopt()` 两处将其原样传入 `syncSkin`,SkinRow 渲染 `imported.map` 抛 TypeError,槽位渲染器捕获后卸载整个条目。详见 docs/KNOWN-ISSUES.md。
- 修复:两处改传 `Object.values(selection.imported)`;store 增加数组防御。
- 回归:DSH 0.1.0-rc.7 真机,chrome 皮肤(QQ 2007/2008 Pink)、非 chrome(Catppuccin Mocha)、默认、关开弹窗×3、页面刷新,选择器全程健在。

## v2.1.0-rc.1 — 2026-08-15

从"一套皮肤"升级为"皮肤平台":新增开发者经典配色包与皮肤包导入/导出。

**开发者经典配色包(14 套,全部为开源配色,零 IP 风险)**

- Gruvbox 深/浅、Nord、Dracula、Tokyo Night 夜/风暴、Solarized 深/浅、One Dark/One Light、Rosé Pine 夜/晨、Catppuccin Mocha/Latte。
- 纯配色路线(无背景大图),终端美学定位,与既有 ACG 系列形成两条产品线;35 套皮肤 × 8 项对比度契约构建期全过。

**皮肤包导入/导出(平台化第一步)**

- 设置面板新增「导入皮肤包 / 导出皮肤包」:导入接受单个主题 JSON、数组或 `{skins:[…]}` 包格式;四色种 + 外观 + 边框风格即一套皮肤,运行时经与内置/自定义皮肤完全相同的派生管线渲染,无需重新构建。
- 导出一键下载完整包(全部内置主题 + 已导入皮肤),JSON 可分享、可入库、可投稿。
- 导入皮肤持久化于 `~/.dsh/skins/selection.json`,首屏由 Host 内联渲染(零闪屏),色卡预览与选中态完整支持。
- 修复:boot 首屏注入加防御——任何皮肤引导异常只回退原生首屏,不再影响页面渲染。

## v2.0.0-rc.2 — 2026-08-15

文案双语补全。

- 标题栏按钮悬停提示（收起/侧栏开合）接入 locale，随界面语言切换（中文/英文）。
- 「复制更新指令」的升级指引文本双语：英文界面下复制出英文指引，命令行不变。
- 皮肤行其余文案自 v2.0.0-rc.1 起即双语，本次补齐最后两处硬编码中文。

## v2.0.0-rc.1 — 2026-08-15

首个插件版候选发布:一行命令安装的官方插件,不再修改 DSH 源码。

- **官方插件形态**:`dsh plugin --profile web add dsh-skin-center` 一条命令安装,`update` / `remove` 同样一条命令;要求 DSH `0.1.0-rc.6+`,`npx` 直接跑 DSH 的用户首次可以安装。
- **零宿主源码改动**:界面钩子(消息气泡、会话面板、视图页签、主按钮、右侧详情栏、应用框架)由插件在浏览器运行时「盖章」标注(CSS Module 类名后缀 + 原生 ARIA 属性双路匹配),皮肤 CSS 与 19 张背景图走插件自有路由;宿主升级最坏情况是个别效果暂时退化为纯换肤。
- **加法安装**:官方外观行原样保留,皮肤行新增于其下;默认选「默认」,安装不改变现有外观。
- **自带持久化**:换肤选择存 `~/.dsh/skins/selection.json`(宿主的浏览器 settings RPC 对第三方命名空间白名单关闭,插件自带状态通道),多标签页经 BroadcastChannel 实时同步;首屏配色由 Host 在 HTML 内联,无闪屏。
- **QQ/XP 标题栏**:插件自有 DOM 岛(固定定位 + body 让位),收起与侧栏开合可用。
- **更新指令**:「检查更新」发现新版时复制出的就是一条 `dsh plugin --profile web update …`。
- 皮肤引擎、21 套皮肤与取色算法源自上游 HeiGeAi/deepseek-harness-skin v1.0.0(MIT),许可与素材登记随仓库保留。
