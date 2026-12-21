# opencode-session-toc

给 OpenCode Desktop 用的侧边栏会话目录插件。会话一长，想找回前面某次提问很麻烦；装上之后侧边栏会多出一个「目录」，把本会话的用户提问按顺序列出来，带编号、时间、摘要和回答预览，点一下就跳到那条消息。旧提问的历史由宿主时间线自己分页加载，不弹搜索框，也不会闪。

> 当前版本针对 **OpenCode Desktop 2.6.0+** 的 GUI 插件格式：`gui/plugin.toml` + CommonJS `gui/init.js`。2.5.x 的旧 `@opencode/plugin/gui` 预编译包格式已经不被新版本加载，旧实现留在 git 历史里（`88f6265` 及之前）。

## 用起来

打开任意会话，按 `Ctrl+Alt+I`；也可以在 `Ctrl+K` 命令面板里搜「目录」或 `toc`，在输入框敲 `/toc`，或者点标题栏上的「目录」。面板顶部能搜索、刷新，右边的小箭头切换正序/倒序。点任意一条，时间线会直接滚到对应消息并闪一下高亮。

| 操作 | 快捷键 |
| --- | --- |
| 打开 / 关闭目录 | `Ctrl+Alt+I` |
| 命令面板 | `Ctrl+K`，搜「目录」或 `toc` |
| 斜杠命令 | `/toc` |
| 跳转 | 点击目录里的任意一条 |

## 装法

推荐把仓库克隆到 OpenCode 配置目录下的 `extensions/session-toc`。Windows 默认的配置目录是 `%USERPROFILE%\.config\opencode`：

```powershell
git clone https://github.com/LAIANDI/opencode-session-toc.git `
  "$HOME\.config\opencode\extensions\session-toc"
```

如果你的 OpenCode 配置目录在别处（比如 `D:\opencode\config\opencode`），把路径换成那里就行。然后在全局 `opencode.json` 的 `plugins` 里加上这个目录的绝对路径：

```json
{
  "plugins": [
    "C:/Users/you/.config/opencode/extensions/session-toc"
  ]
}
```

插件由 OpenCode 直接读取 `gui/plugin.toml` 和 `gui/init.js`，**不需要构建**。`npm install` 只用于编辑器类型和 `npm run typecheck`：

```powershell
cd <你克隆到的目录>
npm install
npm run typecheck
```

配置改完 OpenCode 会重载；如果之前装过旧 GUI SDK 版本，或者服务端一直报旧的 `./gui-experimental` 警告，需要**重启一次桌面端**，让服务端重新读 `package.json`（Node 会缓存包清单，热重载有时清不掉）。新格式第一次运行时桌面端可能会请你确认启用这个本地插件，允许即可；它没有申请任何特权能力。

有一个坑要避开：同一个插件目录不要既放在 `~/.config/opencode/plugins/` 下，又写进 `opencode.json`。前者会被自动发现，后者会再注册一次，最后报 `Duplicate plugin ID`。放在 `plugins/` 下就不要再写配置；本项目推荐放在 `plugins/` 外再写配置。

也可以试试 `opencode plugin add LAIANDI/opencode-session-toc`，但要看当前版本是否支持 git 包；不支持就用上面的本地目录方式。

## 一点说明

目录只列用户提问，不会把每条 assistant 消息和工具调用都铺开。完整提问列表通过 `Server.RequestAsync("GET", "/api/session/<id>/message?type=user&limit=200&cursor=...")` 分页拉取，读完 `/api/session/<id>` 里的 revert 标记后过滤掉被撤销的消息。宿主自己的 `Timeline.Turns(sessionId)` 只带桌面端当前已经加载的 turn，所以它只用来给可见提问补上回答预览和最新文本；新提问、撤销/重做分别靠 `Timeline.Changed` 和 `session.revert.*` 事件触发重新拉取。

点击条目时直接调用 `Timeline.ScrollToMessage(sessionId, messageId, { highlight: true })`。滚动、旧历史的分页加载、粘性标题让位和脉冲高亮都由 OpenCode 的时间线服务处理，插件不再自己操作 DOM，也不需要借内置对话框或一步步调用消息导航命令。带图片附件的提问在 2.6.4 上直接传用户消息 id 会因为宿主的图片行锚点偏移而落错位置，插件改为传同一轮第一条 assistant 消息的 id（仍定位到该轮对话），没有回答时才退回用户消息本身。

GUI 插件 API（contract 1.20）目前还是 experimental，`Timeline.Turns` / `ScrollToMessage` 是 2.6.0 宿主的服务。OpenCode 升级后如果 service 或 `ui.*` 节点有变化，需要跟着适配；终端版不用装这个，内置的 `/timeline` 已经够用。

开发、迁移记录和踩坑在 [DEVELOPMENT.md](./DEVELOPMENT.md)。

## License

MIT © 2026 Lai Andi
