// @ts-check
/// <reference path="./globals.d.ts" />

const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

const PANEL_ID = "outline"
const MAX_TEXT = 120
const MAX_REPLY = 56
const PAGE_LIMIT = 200
const MAX_PAGES = 500

/** @typedef {{ id: string, text: string, timestamp: number, hasFiles: boolean }} PromptRow */
/** @typedef {{ id: string, text: string, timestamp: number, reply: string, number: number, hasFiles: boolean, assistantId: string }} EntryRow */

/** @param {unknown} value */
function collapse(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""
}

/** @param {string} value @param {number} limit */
function clip(value, limit) {
  return value.length > limit ? value.slice(0, limit) + "…" : value
}

module.exports = plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Timeline = ctx.GetService("Timeline")
  const Toast = ctx.GetService("Toast")
  const I18n = ctx.GetService("I18n")
  const Server = ctx.GetService("Server")

  const changed = ctx.CreateSignal()
  const editor = ctx.CreateEditor()
  let descending = false

  /** @type {{ sessionId: string, prompts: PromptRow[], loaded: boolean, loading: boolean, error: string, generation: number, signature: string }} */
  const state = {
    sessionId: "",
    prompts: [],
    loaded: false,
    loading: false,
    error: "",
    generation: 0,
    signature: "",
  }

  /** @param {number} value */
  function formatTime(value) {
    return value ? I18n.Date(value, "monthDayTime") : ""
  }

  /** @param {string} sessionId */
  async function load(sessionId) {
    const generation = ++state.generation
    state.sessionId = sessionId
    state.loading = true
    state.error = ""

    try {
      const info = await Server.RequestAsync("GET", `/api/session/${Server.EncodeUri(sessionId)}`)
      const revertID =
        info.ok && info.json && info.json.data && info.json.data.revert
          ? info.json.data.revert.messageID
          : undefined

      /** @type {PromptRow[]} */
      const rows = []
      let cursor
      let pages = 0

      while (pages < MAX_PAGES) {
        let path = `/api/session/${Server.EncodeUri(sessionId)}/message?type=user&limit=${PAGE_LIMIT}`
        if (cursor) path += `&cursor=${Server.EncodeUri(cursor)}`

        const response = await Server.RequestAsync("GET", path)
        if (!response.ok || !response.json || !Array.isArray(response.json.data)) {
          throw new Error(response.error || response.text || `HTTP ${response.status}`)
        }

        for (const message of response.json.data) {
          if (!message || message.type !== "user") continue
          if (revertID && !(message.id < revertID)) continue
          rows.push({
            id: message.id,
            text: collapse(message.text) || "(无文字内容)",
            timestamp: message.time && message.time.created ? message.time.created : 0,
            hasFiles: Array.isArray(message.files) && message.files.length > 0,
          })
        }

        cursor = response.json.cursor && response.json.cursor.next ? response.json.cursor.next : undefined
        pages++
        if (!cursor) break
      }

      if (generation !== state.generation) return
      rows.sort((left, right) => left.timestamp - right.timestamp)
      state.prompts = rows
      state.loaded = true
      state.loading = false
      state.error = ""
      changed.Fire()
    } catch (error) {
      if (generation !== state.generation) return
      state.loading = false
      state.error = error && error.message ? error.message : String(error)
      changed.Fire()
    }
  }

  function reload() {
    if (state.sessionId) void load(state.sessionId)
  }

  /** @param {string} sessionId @param {string} newestUserID */
  function selectSession(sessionId, newestUserID) {
    if (state.sessionId === sessionId) return
    state.sessionId = sessionId
    state.prompts = []
    state.loaded = false
    state.loading = false
    state.error = ""
    state.signature = newestUserID
    void load(sessionId)
  }

  editor.Changed.Connect(() => changed.Fire())

  Timeline.Changed.Connect(() => {
    changed.Fire()
    const sessionId = state.sessionId
    if (!sessionId) return

    const turns = Timeline.Turns(sessionId) || []
    let newestUserID = ""
    for (const turn of turns) {
      if (turn && turn.role === "user" && turn.messageId) newestUserID = turn.messageId
    }

    if (!state.signature) {
      state.signature = newestUserID
    } else if (newestUserID && newestUserID !== state.signature) {
      state.signature = newestUserID
      void load(sessionId)
    }
  })

  Server.OnEvent("session.revert.").Connect(() => reload())

  function toggleSort() {
    descending = !descending
    changed.Fire()
  }

  function refresh() {
    reload()
  }

  /** @param {string} sessionId @param {EntryRow} row */
  function jump(sessionId, row) {
    const target = row.hasFiles && row.assistantId ? row.assistantId : row.id
    const ok = Timeline.ScrollToMessage(sessionId, target, { highlight: true })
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
    show: () => ({ label: "目录", title: "打开 / 关闭目录", icon: "bullet-list" }),
    run: () => Layout.TogglePanel(PANEL_ID),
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
        const hostUsers = []
        for (const turn of turns) {
          if (turn && turn.role === "user") hostUsers.push(turn)
        }
        const newestUserID = hostUsers.length ? hostUsers[hostUsers.length - 1].messageId : ""
        selectSession(sessionId, newestUserID)

        /** @type {EntryRow[]} */
        const entries = []
        /** @type {Record<string, number>} */
        const index = {}

        for (const row of state.prompts) {
          index[row.id] = entries.length
          entries.push({
            id: row.id,
            text: row.text,
            timestamp: row.timestamp,
            reply: "",
            number: 0,
            hasFiles: row.hasFiles,
            assistantId: "",
          })
        }

        for (let position = 0; position < turns.length; position++) {
          const turn = turns[position]
          if (!turn || turn.role !== "user" || !turn.messageId) continue

          let reply = ""
          let assistantId = ""
          for (let next = position + 1; next < turns.length; next++) {
            const item = turns[next]
            if (!item || item.role === "user") break
            if (item.role === "assistant") {
              if (!assistantId && item.messageId) assistantId = item.messageId
              if (!reply && collapse(item.text)) {
                reply = clip(collapse(item.text), MAX_REPLY)
              }
              if (assistantId && reply) break
            }
          }

          const text = collapse(turn.text) || "(无文字内容)"
          const timestamp = turn.timestamp || 0
          if (turn.messageId in index) {
            const entry = entries[index[turn.messageId]]
            entry.text = text
            if (timestamp) entry.timestamp = timestamp
            entry.reply = reply
            entry.assistantId = assistantId
          } else {
            index[turn.messageId] = entries.length
            entries.push({
              id: turn.messageId,
              text,
              timestamp,
              reply,
              number: 0,
              hasFiles: false,
              assistantId,
            })
          }
        }

        entries.sort((left, right) => left.timestamp - right.timestamp)
        for (let position = 0; position < entries.length; position++) {
          entries[position].number = position + 1
        }

        const rows = query
          ? entries.filter((row) => row.text.toLowerCase().includes(query))
          : entries.slice()
        if (descending) rows.reverse()

        const loading = state.loading && entries.length === 0
        const countText = loading
          ? "正在加载历史…"
          : query
            ? `匹配 ${rows.length} / ${entries.length} 条提问`
            : `共 ${entries.length} 条提问`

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

        let body
        if (rows.length > 0) {
          body = ui.virtualList({
            count: rows.length,
            estimatedRowHeight: 62,
            version: [
              props.sessionId,
              changed.Version(),
              editor.Version(),
              descending ? "d" : "a",
              rows.length,
              rows[0] ? rows[0].id : "",
              state.signature,
            ].join(":"),
            w: "full",
            grow: 1,
            gap: 2,
            rowKey: (rowIndex) => (rows[rowIndex] ? rows[rowIndex].id : String(rowIndex)),
            renderRow: (rowIndex) => {
              const row = rows[rowIndex]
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
                  onPress: view.Handler(() => jump(sessionId, row)),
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
        } else if (loading) {
          body = ui.col({ grow: 1, center: true, pad: 24, gap: 6 }, [
            ui.text("正在加载历史…", { size: 13, color: "text-weak" }),
          ])
        } else if (state.error && entries.length === 0) {
          body = ui.col({ grow: 1, center: true, pad: 24, gap: 6 }, [
            ui.text(`目录加载失败：${state.error}`, { size: 12, color: "status-danger" }),
          ])
        } else {
          body = ui.col({ grow: 1, center: true, pad: 24, gap: 6 }, [
            ui.text(query ? "没有匹配的提问" : "还没有提问", { size: 13, color: "text-weak" }),
          ])
        }

        return ui.col({ w: "full", h: "full", fill: "bg-base" }, [header, ui.divider(), body])
      })
    },
  })
})
