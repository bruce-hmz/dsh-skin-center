# 更新日志

版本号与插件内的 `SKIN_VERSION` 一致;应用内「检查更新」比对的是本仓库 Releases 的最新 tag。

> 本仓库从插件版起步。v1.0.0(源码补丁形态)的历史见上游 [HeiGeAi/deepseek-harness-skin](https://github.com/HeiGeAi/deepseek-harness-skin)。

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
