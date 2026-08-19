# Known Issues

## P1: 选中皮肤后，设置面板的 Skin 行在下次打开时消失

**状态**: 已复现确认（2026-08-19，DSH 0.1.0-rc.7 + dsh-skin-center 2.1.0-rc.1，macOS Chrome 实测；Windows 用户同现象报告）

**复现步骤**（确定性触发）:
1. 启动 `dsh web`，打开 设置 → General → Skin 行正常显示
2. 点击任意皮肤按钮选中（chrome 类如 QQ 2007、非 chrome 类如 Catppuccin Mocha 均可触发）
3. 关闭设置弹窗
4. 重新打开设置 → **Skin 行完全消失**（DOM 中 `[class*="dsh-scr"]` 元素数为 0）

**排除项**（均实测验证）:
- ❌ 不是滚动/视口问题：DOM 级检查确认元素不在文档中
- ❌ 不是重复安装：重跑 `plugin add` 后 package.json 无重复注册
- ❌ 不是注册方式过时：官方 ui-theme 的 Appearance 行用完全相同的 `id/order` 注册且从不消失
- ❌ 不是 chrome 皮肤专属：非 chrome 皮肤同样触发
- ❌ 不选皮肤只开关弹窗：行存活（对照实验通过）

**存活的部分**: 插件 vanilla DOM 半完全存活——标题栏浮岛、body 皮肤属性（`data-dsh-skin`/`data-skin-chrome`）、盖章观察器均在，皮肤本身持续生效且持久化正常。

**恢复方法**: 浏览器刷新（F5）后 Skin 行完整恢复，选择不丢。

**根因假设**（待修复时验证）: `setSkin` → `saveSelection` 的异步写回 continuation 在设置弹窗关闭、槽位作用域销毁后落地，异常或副作用触发 cordis 效应链级联卸载了 `ctx.slots.inject('settings.general.item', ...)` 的注册，而 vanilla DOM 部分（无作用域绑定）不受影响。

**修复方向**:
1. 捕获异步 continuation 的异常（`saveSelection().then` 链加 catch + 作用域存活检查）
2. 或把槽位注册改为对重挂载幂等的设计（每次 register 重建 store）
3. 修复时顺带做 UX 改进：38 按钮大墙改为紧凑下拉/分组折叠，并加 `/skin` 快捷命令（独立 backlog 项，本 bug 证实入口可发现性差）
