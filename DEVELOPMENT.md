# 开发笔记

## 为什么有两半

OpenCode 的插件是一个包，可以同时有 server、TUI、GUI 三部分。这个插件真正干活的是 GUI 部分，但 `src/index.ts` 里还是留了一个空的 server half：

```ts
export default Plugin.define({
  id: "session-toc",
  setup() {},
})
```

原因很实际。本地目录如果只有 `./gui-experimental`，服务器列插件时看不到它，桌面端也就拿不到 GUI bundle。留一个空的 server 入口之后，服务端会把它列出来，`package.json` 里的 `./gui-experimental` 再被解析成 `dist/gui-experimental.cjs`。另外，GUI 入口必须是 `.cjs` 或 `.js`，Vite 构建出来的正好是前者。

所以 `package.json` 的 `exports` 要同时有 `.` 和 `./gui-experimental`：

```json
"exports": {
  ".": "./src/index.ts",
  "./gui-experimental": "./dist/gui-experimental.cjs"
}
```

## 数据和跳转

面板里的数据其实混了两份。一份是 `data.session.message.list(session.id)`，也就是已经加载到前端的消息；新提问、当前正在看的回答都从这里来。另一份是打开面板时通过 `server.client.message.list({ sessionID, type: "user", limit: 200, cursor })` 分页拉下来的完整提问列表。两份按 id 合并，去掉 pending 和已经 revert 的消息，再按时间排序。编号永远按时间正序给，所以不管显示顺序怎么切，`#1` 都是最早那条。

这里有一个很容易踩的坑：桌面端的 `OpenCodeClient` 是顶层方法，`client.message.list`，不是 `client.api.message.list`。后者是别的地方的 SDK 包装，写成 `.api` 运行时会抛 `Cannot read properties of undefined (reading 'message')`。

回答预览只从已加载消息里找：对每条 user 消息，往后扫到下一个 user 之前的第一条 assistant，取前 90 个字。这样不用为了目录把所有历史都拉下来。

撤回/重做是后来补上的。OpenCode 的 revert 会让服务端删除或隐藏一部分消息，但面板打开时拉下来的完整历史不会自己更新；所以插件订阅了 `session.revert.staged` / `cleared` / `committed`，在这几个事件里重新拉一遍历史，同时用一个本地的 revert 标记把撤回点之后的提问过滤掉。这样目录里不会留下已经撤掉的对话。

跳转这块踩了两个坑。一开始想用 `#message-<id>` 加 `popstate`，网页版能工作，但桌面版用的是 MemoryRouter，`history.replaceState` 不会更新 `useLocation`，所以点了没反应。后来改成借内置的「Jump to message」对话框，能跳，但会闪一下搜索框；把对话框临时隐藏也还是会有焦点和重绘的抖动。

现在走的是纯导航命令：先确认目标消息已经被加载，需要的话调用 `data.session.message.loadMore` 把历史补齐；然后算出目标在当前提问列表里的位置，调用内置命令 `message.previous` / `message.next` 一步一步走过去。`ctx.commands.run` 会直接跑命令，不走键盘事件；能同步走完就同步走完，桌面端如果没跟上，再用每帧一次的循环补几步。这样不打开任何对话框，滚动、虚拟列表和跟随状态都由 timeline cursor 自己处理，界面不会闪。代价是目标离得很远时要多走几步，历史加载期间会有一个「正在加载历史…」的 toast。

## 界面怎么挂上去

`setup` 里注册了五样东西：一段 `Style`、一个 side region 的 `Panel`、一个 `session.panel` 菜单项、一个命令、一个 `session.header` 图标。`Panel` 的 `list` 只在 `input.open` 包含 `"outline"` 时返回 tab，所以命令和图标都用 `ctx.layout.open("session-toc:outline", session)` 打开。命令同时挂了 `/toc` 和 `Ctrl+Alt+I`，菜单项把快捷键展示出来。

面板宽度写死 340px，列表用 flex 加 `overflow-y: auto`。颜色全部走 OpenCode 的 CSS 变量（`--text-base`、`--text-strong`、`--border-*` 这些），明暗主题都能跟着变。序号最早用 `--text-weaker`，在浅色主题下几乎看不清，现在改成 `--text-base` 并加了一点字重。

## 本地开发

```powershell
npm install
npm run typecheck
npm run build
```

插件目录要在 `opencode.json` 里注册，或者放在 `plugins/` 下自动发现，但别两边都做。服务器会 watch `dist/gui-experimental.cjs`，构建完桌面端会自动重载 GUI；如果面板没变，`Ctrl+R` 重载窗口，或者关掉目录标签重新打开。

调试可以用这几条：

```powershell
opencode plugin list
opencode api get /api/plugin
opencode api get "/api/plugin/gui?id=session-toc"
```

服务端日志在数据目录的 `log/opencode.log`，桌面端日志在 `%APPDATA%\ai.opencode.desktop\logs`。

## 发布和兼容性

`dist` 是提交进仓库的，别人 clone 下来不用构建就能用。改完源码记得 `npm run build` 再提交。`package.json` 的 `files` 带上 `dist`、`src`、`README.md`、`DEVELOPMENT.md` 和 `LICENSE`。以后如果要发 npm，注意 GUI bundle 必须是单个 CJS；Vite preset 已经帮我们内联了动态 import，并把宿主提供的模块留成 external。

主要针对 OpenCode Desktop 2.5.1 和 `@opencode/plugin` 2.5.1 开发。GUI 插件 API 还在 experimental，升级时优先看 `@opencode/plugin/gui` 的类型有没有变。TUI 没有 GUI 这层，内置 `/timeline` 已经做了类似的事，所以这个插件只面向桌面端。
