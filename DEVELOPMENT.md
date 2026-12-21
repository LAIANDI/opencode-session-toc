# 开发笔记

## 2.6.0 这次断代

OpenCode Desktop 升到 2.6.0 之后，桌面端换成了新的插件格式：一个 GUI 插件是一个带 `plugin.toml` 清单的文件夹，里面直接放 CommonJS 的 `.js`。之前用 `@opencode/plugin/gui` 写 Solid 组件、再用 Vite 打成 `gui-experimental.cjs` 的那套 SDK 不再加载。服务端日志里会看到两句很直白的话：

```text
ignoring invalid ./gui-experimental export ... Unsupported ./gui-experimental target: .../dist/gui-experimental.cjs
legacy Electron .cjs GUI bundle is no longer supported; migrate to Psychoscript plugin.toml
```

表现就是插件列表里 `session-toc` 只剩 `features: { server: true }`，`/api/plugin/gui?id=session-toc` 返回 `No active plugin with a ./gui-experimental manifest`，桌面端里窗口、面板、命令全都不见了，但 server half 还活着。

迁移后项目长这样：

```text
session-toc/
├── package.json          exports."." -> src/index.ts，exports."./gui-experimental" -> gui/plugin.toml
├── src/index.ts          空的 server half，保留插件在服务端的 id 和清单
└── gui/
    ├── plugin.toml       清单：id、version、contract、描述
    ├── init.js           window half：defineWindow(setup)
    ├── globals.d.ts      给 // @ts-check 用的 require/module 声明
    └── tsconfig.json     继承 @opencode/plugin/gui-experimental/tsconfig.json
```

`plugin.toml` 里的 `id` 仍然叫 `session-toc`，和 server half 的 `Plugin.define` 对齐；`contract = "1.20"`，因为用到的 `Timeline.Turns` / `ScrollToMessage` 都是 1.15 之后就有的接口，宿主 2.6.0 实现的是 1.21，同主版本向下兼容。插件没有申请任何 `capabilities`：它只用宿主已经给的窗口服务，不联网、不起进程、不写工作区。

`package.json` 的 `exports["./gui-experimental"]` 必须指向 `plugin.toml` 本身；指到 `.js` 或 `.cjs` 都会被服务端判成无效目标。`files` 现在带 `gui` 和 `src`，不再有 `dist`。`npm install` 只为了编辑器里的类型和 `npm run typecheck`，运行时桌面端直接读 `gui/init.js`，没有构建步骤。

## 现在的实现

`gui/init.js` 的入口是：

```js
const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

module.exports = plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Timeline = ctx.GetService("Timeline")
  const Toast = ctx.GetService("Toast")
  // ...
})
```

`ctx.CreateSignal()` 建了一个 `changed` 信号，`Timeline.Changed` 和搜索框 `editor.Changed` 都连到它上面。宿主看不到普通局部变量的修改，所以切换排序、刷新、外部时间线变化都会 `changed.Fire()`；`render` 返回的树用 `view.Memo("session-toc", version, () => ...)` 包着，version 里带上 `props.sessionId`、`props.width`、`props.placement`、`changed.Version()`、`editor.Version()` 和排序状态。新消息流式进来时 `Timeline.Changed` 会响，面板跟着更新。

搜索框用 `ctx.CreateEditor()` 建，交给 `ui.field({ editor, placeholder: "搜索目录…", icon: "magnifying-glass", clearable: true })`。文本、光标、撤销栈都在宿主手里，热重载不会丢；读内容就 `editor.Text()`。排序状态 `descending` 是 setup 里的普通变量，初始 `false`（正序，`#1` 在最上面），右上角箭头切倒序。

注册的东西有三类：

- `ctx.AddCommand({ id: "toggle", bind: "mod+alt+i", slash: { name: "toc" }, requiresSession: true, ... })`，发布成 `session-toc.toggle`，`run` 调 `Layout.TogglePanel("outline")`。
- `ctx.AddTitlebarItem({ id: "toggle", show: () => ({ label: "目录", title: "打开目录", icon: "bullet-list" }), run: () => Layout.OpenPanel("outline") })`，标题栏上的目录按钮。
- `ctx.AddPanel({ id: "outline", title: "目录", width: 340, mobile: {...}, render(view, props) {...} })`，侧边栏标签。`AddPanel` 默认是 launcher，会自己出现在侧边栏加号和 New tab 列表里，不需要再手写菜单项。

面板数据分两路。`Timeline.Turns(sessionId)` 返回宿主 `TurnSummary[]`，每项有 `id`、`messageId`、`role`（`user` / `assistant`）、`text`、`timestamp`、`steps`、`completed`；但它是桌面端当前已加载 transcript 的摘要，实测在 2.6.0 里只带当前加载的一小段——这个会话服务端实际有 27 条用户提问，`Turns` 只返回 1 条。所以完整提问目录还是走 server API：`Server.RequestAsync("GET", "/api/session/<id>/message?type=user&limit=200&cursor=...")` 按 `cursor.next` 翻页，同时读一次 `/api/session/<id>` 拿 `revert.messageID`，把已经撤销的提问过滤掉。`Server.EncodeUri` 用来编码 session id 和 cursor；`RequestAsync` 的 GET 不需要声明 capability，`capabilities` 为空也能拉。拉回来的列表按 `time.created` 升序编号，`Timeline.Turns` 只负责给已加载的提问补回答预览（往后找下一条 assistant 文本）和最新文本。`Timeline.Changed` 里比较最新一条用户 turn 的 id，变了就重新拉 API；`Server.OnEvent("session.revert.")` 也会触发重拉。这样新提问、撤销/重做都能反映到列表里。

另一个小坑：Psychoscript 的 VM 里没有 `Intl`。最早用 `new Intl.DateTimeFormat(...).format(...)` 格式化时间，面板里每行都变成红色 `ReferenceError: Unknown ...`，但头部计数正常；换成 `ctx.GetService("I18n").Date(ms, "monthDayTime")` 就正常了。新格式下尽量用宿主给的 `I18n`、`Server`、`Timeline`，少依赖浏览器全局。

UI 全部是 `ui.*` 节点：`ui.col`、`ui.row`、`ui.text`、`ui.field`、`ui.iconButton`、`ui.virtualList`、`ui.divider`。颜色用语义 token（`bg-base`、`text-strong`、`text-weak`、`surface-hover`、`surface-press` 等），明暗主题自己跟着变。提问文本 `maxLines: 2` 截两行，时间/回答预览 `noWrap + truncate`；长列表用 `ui.virtualList`，只构建可见行，`estimatedRowHeight: 62`，`version` 里带行数、首行 id 和信号版本，`rowKey` 用 `messageId`。空列表显示「还没有提问」/「没有匹配的提问」。

跳转现在只有一行：

```js
const ok = Timeline.ScrollToMessage(sessionId, messageId, { highlight: true })
if (!ok) Toast.Error("目录", "没有定位到这条消息")
```

`ScrollToMessage` 在宿主里是一个状态机：目标不在当前已加载行里时按页拉旧历史（有时限、最多 20 页），处理粘性标题让位，滚动到行后再做约 1.5 秒的脉冲高亮。这正是旧实现绕了三圈才勉强做到的事——2.5.x 时桌面端用 MemoryRouter，改 hash 不更新路由；借内置 Jump to message 对话框会闪搜索框；最后用 `message.previous` / `message.next` 一步步走。2.6.0 宿主把 timeline 能力开成了服务，这三套都删掉了。

**2.6.4 带图片附件的提问跳不准。** 提问带附件时，时间线会在用户气泡前多出一行 `ui-<id>`（`UserImages`）。宿主 `ScrollToMessage` 的 `find_row_for_message` / `prompt_list` 会优先把这行当作目标，从远处跳过来时因为它还没布局/测高，实际落点会偏：实测点 #32 落到上一轮 #31，点 #28 落到回答中段，点 #29/#33 干脆不动。插件现在的绕过办法：`load()` 时记下 user 消息的 `files` 是否非空，合并 `Timeline.Turns` 时顺手取该提问之后第一条 assistant turn 的 `messageId`；`jump()` 对有附件且已有回答的提问改传 `assistantId`，宿主按 assistant 行定位，仍会落到这一轮对话；没有回答的才退回用户消息 id。等宿主修好 `ui-` 行锚点后可以删掉这段兜底。

## 迁移时踩的坑

**服务端缓存 `package.json`。** 改完 `exports` 后 `opencode reload`，日志里服务端仍然在解析旧的 `dist/gui-experimental.cjs`。原因是 Node 会缓存读过的 `package.json`，热重载清不掉。为了不重启正在干活的 server，我先把 `package.json`、`src/index.ts`、`gui/` 拷到一个新路径 `extensions/session-toc-v2`，把 `opencode.json` 指过去，服务端立刻报出 `features: {"server": true, "gui": true}`。确认新格式能被解析后，再把配置指回原目录并重启桌面端。你自己改 `exports` 或清单路径后如果服务端还报旧目标，重启一次桌面端最省事。

**空 server half 还要留着。** 新的 GUI 插件本身是个带 `plugin.toml` 的包，但本地目录如果只有 GUI 部分，服务端找不到 server entry，插件列表不会出现它。`src/index.ts` 里那句空的 `Plugin.define({ id: "session-toc", setup() {} })` 继续保留，它就是服务端识别插件 id 的地方。

**类型检查。** 新插件是纯 JS，不需要编译，但 `// @ts-check` 能提前抓到 `Timeline.Turns`、`ui.virtualList` 这些调用里的字段错误。`gui/tsconfig.json` 继承 `@opencode/plugin/gui-experimental/tsconfig.json`，里面把 `@opencode/plugin`、`@opencode/ui` 映射到包里的 ambient d.ts；`gui/globals.d.ts` 补了 `require` / `module` 的声明（包的 tsconfig 里 `types: []`，没有 Node 类型）。`ui.*` 的 props 很多，`ui.virtualList` 的 `renderRow` 必须同步返回 `UiNode`，`rowKey` 要稳定，否则滚动时行会重建。

**别再 import 旧 SDK。** 旧的 `@opencode/plugin/gui` 类型在 2.6.0 的包里已经不存在了，`src/gui.tsx`、`vite.config.ts`、`dist/gui-experimental.cjs` 都已经从仓库删掉；依赖里只剩 `@opencode/plugin`（类型与 server 运行时）和 devDependency `typescript`。`solid-js`、`vite`、`vite-plugin-solid`、`happy-dom` 都不再需要。

## 本地开发和验证

```powershell
cd D:\opencode\config\opencode\extensions\session-toc
npm install
npm run typecheck
```

改完 `gui/init.js` 后，桌面端如果开着 `--plugin-hot` 会自动重载；普通启动就在「设置 → 扩展 → 插件」里点 Reload，或者重载窗口。新格式第一次加载时应用会询问是否启用本地插件，允许一次即可。

服务端侧可以这样确认插件清单被认出来：

```powershell
opencode api get /api/plugin
opencode api get "/api/plugin/gui?id=session-toc"
```

第一条在 `session-toc` 的 `features` 里应该同时有 `server: true` 和 `gui: true`；第二条返回 `manifest` 路径和 `gui` 目录、`revision`。服务端日志在数据目录的 `log/opencode.log`，如果看到 `Unsupported ./gui-experimental target` 或 `No active plugin with a ./gui-experimental manifest`，基本就是 `exports` 指错或者服务端还在用缓存的旧清单。

## 兼容性

当前 `main` 要求 **OpenCode Desktop 2.6.0+**。2.5.x 还能用的最后版本是 git 历史里的 `88f6265`（`@opencode/plugin/gui` + Vite + Solid + `.cjs`），两个分支的 `package.json`、`gui/` 结构完全不同，不能混用。新 GUI 插件格式仍是 experimental，contract 目前是 1.21；`Timeline` 服务、`ui.*` 节点和 manifest 字段以后改名了，跟着 `@opencode/plugin` 的 `gui-experimental/opencode.d.ts` 和 `plugin.schema.json` 改即可。终端版不用装这个，内置的 `/timeline` 已经够用。
