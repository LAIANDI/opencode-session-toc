// @ts-check
/// <reference path="./globals.d.ts" />

const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

const PANEL_ID = "outline"
const MAX_TEXT = 120
const MAX_REPLY = 56

/** @param {unknown} value */
function collapse(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""
}

/** @param {string} value @param {number} limit */
function clip(value, limit) {
  return value.length > limit ? value.slice(0, limit) + "…" : value
}

/** @param {number} value */
function formatTime(value) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""

  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) {
    return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(date)
  }

  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat(undefined, {
    ...(sameYear ? {} : { year: "numeric" }),
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

module.exports = plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Timeline = ctx.GetService("Timeline")
  const Toast = ctx.GetService("Toast")

  const changed = ctx.CreateSignal()
  const editor = ctx.CreateEditor()
  let descending = false

  editor.Changed.Connect(() => changed.Fire())
  Timeline.Changed.Connect(() => changed.Fire())

  function toggleSort() {
    descending = !descending
    changed.Fire()
  }

  function refresh() {
    changed.Fire()
  }

  /** @param {string} sessionId @param {string} messageId */
  function jump(sessionId, messageId) {
    const ok = Timeline.ScrollToMessage(sessionId, messageId, { highlight: true })
    if (!ok) Toast.Error("目录", "没有定位到这条消息")
  }

  ctx.AddCommand({
    id: "toggle",
    title: "目录",
    description: "在侧边栏显示本会话的提问目录",
    keywords: "toc outline index timeline 目录 索引 大纲",
    group: "目录",
    section: "navigation",
    bind: "mod+alt+i",
    slash: { name: "toc" },
    suggested: true,
    requiresSession: true,
    run: () => Layout.TogglePanel(PANEL_ID),
  })

  ctx.AddTitlebarItem({
    id: "toggle",
    show: () => ({ label: "目录", title: "打开目录", icon: "bullet-list" }),
    run: () => Layout.OpenPanel(PANEL_ID),
  })

  ctx.AddPanel({
    id: PANEL_ID,
    title: "目录",
    description: "列出本会话的用户提问，搜索并点击跳转",
    icon: "bullet-list",
    order: 24,
    width: 340,
    mobile: { title: "目录", order: 24, kind: "menu", icon: "bullet-list", cached: true },
    render: (view, props) => {
      const version = [
        props.sessionId,
        props.width,
        props.placement,
        changed.Version(),
        editor.Version(),
        descending ? "d" : "a",
      ].join(":")

      return view.Memo("session-toc", version, () => {
        const sessionId = props.sessionId
        const query = editor.Text().trim().toLowerCase()
        const turns = Timeline.Turns(sessionId) || []
        const prompts = []

        for (let index = 0; index < turns.length; index++) {
          const turn = turns[index]
          if (!turn || turn.role !== "user") continue

          let reply = ""
          for (let next = index + 1; next < turns.length; next++) {
            const item = turns[next]
            if (!item || item.role === "user") break
            if (item.role === "assistant" && collapse(item.text)) {
              reply = clip(collapse(item.text), MAX_REPLY)
              break
            }
          }

          prompts.push({
            id: turn.messageId,
            text: collapse(turn.text) || "(无文字内容)",
            reply,
            timestamp: turn.timestamp || 0,
            number: prompts.length + 1,
          })
        }

        const rows = query
          ? prompts.filter((row) => row.text.toLowerCase().includes(query))
          : prompts.slice()
        if (descending) rows.reverse()

        const countText = query
          ? `匹配 ${rows.length} / ${prompts.length} 条提问`
          : `共 ${prompts.length} 条提问`

        const header = ui.col({ w: "full", pad: 10, gap: 8 }, [
          ui.row({ w: "full", gap: 6, align: "center" }, [
            ui.field({
              editor,
              grow: 1,
              placeholder: "搜索目录…",
              icon: "magnifying-glass",
              clearable: true,
              size: "small",
              label: "搜索目录",
            }),
            ui.iconButton({
              icon: descending ? "arrow-down-to-line" : "arrow-up",
              label: descending ? "当前倒序（新→旧），点击切换正序" : "当前正序（旧→新），点击切换倒序",
              size: "small",
              variant: "ghost",
              onPress: view.Handler(toggleSort),
            }),
            ui.iconButton({
              icon: "refresh",
              label: "刷新目录",
              size: "small",
              variant: "ghost",
              onPress: view.Handler(refresh),
            }),
          ]),
          ui.text(countText, { size: 11, color: "text-weak" }),
        ])

        const body =
          rows.length > 0
            ? ui.virtualList({
                count: rows.length,
                estimatedRowHeight: 62,
                version: [
                  props.sessionId,
                  changed.Version(),
                  editor.Version(),
                  descending ? "d" : "a",
                  rows.length,
                  rows[0]?.id ?? "",
                ].join(":"),
                w: "full",
                grow: 1,
                gap: 2,
                rowKey: (index) => rows[index]?.id ?? String(index),
                renderRow: (index) => {
                  const row = rows[index]
                  if (!row) return ui.box({})

                  const meta = [formatTime(row.timestamp), row.reply].filter(Boolean).join(" · ")
                  return ui.row(
                    {
                      key: row.id,
                      w: "full",
                      gap: 8,
                      pad: 8,
                      radius: 6,
                      align: "start",
                      hover: "surface-hover",
                      press: "surface-press",
                      focusable: true,
                      onPress: view.Handler(() => jump(sessionId, row.id)),
                    },
                    [
                      ui.text(`#${row.number}`, {
                        w: 32,
                        size: 11,
                        color: "text-base",
                        weight: "medium",
                        tabular: true,
                        pt: 2,
                      }),
                      ui.col({ grow: 1, gap: 2 }, [
                        ui.text(clip(row.text, MAX_TEXT), {
                          size: 13,
                          color: "text-strong",
                          lineHeight: 18,
                          maxLines: 2,
                        }),
                        ui.text(meta, {
                          size: 11,
                          color: "text-weak",
                          noWrap: true,
                          truncate: true,
                        }),
                      ]),
                    ],
                  )
                },
              })
            : ui.col({ grow: 1, center: true, pad: 24, gap: 6 }, [
                ui.text(query ? "没有匹配的提问" : "还没有提问", { size: 13, color: "text-weak" }),
              ])

        return ui.col({ w: "full", h: "full", fill: "bg-base" }, [header, ui.divider(), body])
      })
    },
  })
})
