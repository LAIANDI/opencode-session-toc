# opencode-session-toc

这是给 OpenCode Desktop 用的侧边栏目录插件。会话一长，想找回前面某次提问很麻烦；装上之后侧边栏会多出一个「目录」，把本会话的用户提问按顺序列出来，带时间、摘要和回答预览，点一下就跳到那条消息，旧提问会自动把历史拉回来。

## 用起来

打开任意会话，按 `Ctrl+Alt+I`；也可以在 `Ctrl+K` 命令面板里搜「目录」或「toc」，或者在输入框敲 `/toc`。会话标题栏右侧也有一个列表图标。面板顶部能搜索、刷新，右边的小箭头在正序和倒序之间切换。

| 操作 | 快捷键 |
| --- | --- |
| 打开 / 关闭目录 | `Ctrl+Alt+I` |
| 命令面板 | `Ctrl+K`，搜「目录」或「toc」 |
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

仓库里已经带了构建好的 `dist/gui-experimental.cjs`，克隆完就能用。改源码才需要重新构建：

```powershell
cd <你克隆到的目录>
npm install
npm run build
```

配置改完 OpenCode 会自动重载；如果目录面板没变化，按一次 `Ctrl+R` 重载窗口，或者关掉「目录」标签重新打开。

有一个坑要避开：同一个插件目录不要既放在 `~/.config/opencode/plugins/` 下，又写进 `opencode.json`。前者会被自动发现，后者会再注册一次，最后报 `Duplicate plugin ID`。放在 `plugins/` 下就不要再写配置；放在 `plugins/` 外再写配置，本项目推荐后者。

也可以试试 `opencode plugin add LAIANDI/opencode-session-toc`，但要看当前版本是否支持 git 包；不支持就用上面的本地目录方式。

## 一点说明

目录只列用户提问，不会把每条 assistant 消息和工具调用都铺开，这样才像一份目录而不是第二份聊天记录。回答摘要只从已经加载的消息里取，所以很旧的条目可能暂时只有时间，等你滚到附近把它加载出来之后才会补上。

点击目录项时，插件会调用 OpenCode 内置的「Jump to message」对话框，把这条提问的文本填进搜索框并选中对应结果，真正的滚动和旧历史加载仍然交给官方逻辑。桌面版用的是 MemoryRouter，直接改 URL hash 不会更新应用的路由，所以没有走 `#message-<id>` 那条路。

GUI 插件 API 目前还是 experimental，OpenCode 大版本升级后可能需要跟着适配。终端版不用装这个，内置的 `/timeline` 已经够用。

开发、构建和踩坑记录在 [DEVELOPMENT.md](./DEVELOPMENT.md)。

## License

MIT © 2026 Lai Andi
