import {
  Command,
  MenuItem,
  Panel,
  Plugin,
  Slot,
  Style,
  type PanelProps,
  type PanelTab,
} from "@opencode/plugin/gui"
import { createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js"

type Prompt = {
  readonly id: string
  readonly text: string
  readonly created: number
}

const PANEL_ID = "outline"
const PANEL_KEY = "session-toc:outline"

const css = `
.session-toc {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--text-base);
  font-family: var(--font-family-sans);
  font-size: var(--font-size-small);
}
.session-toc-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 10px 8px;
  border-bottom: 1px solid var(--border-weaker-base);
  flex: none;
}
.session-toc-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}
.session-toc-search {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--border-weak-base);
  border-radius: var(--radius-md);
  background: var(--background-weak);
  color: var(--text-strong);
  font: inherit;
  outline: none;
}
.session-toc-search:focus {
  border-color: var(--border-selected);
  box-shadow: 0 0 0 2px var(--border-weak-selected);
}
.session-toc-count {
  color: var(--text-weak);
  font-size: 11px;
  padding: 0 2px;
  white-space: nowrap;
}
.session-toc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}
.session-toc-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  margin: 0 0 2px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.session-toc-row:hover {
  background: var(--background-weak);
  border-color: var(--border-weaker-base);
}
.session-toc-row:focus-visible {
  outline: none;
  border-color: var(--border-selected);
  box-shadow: 0 0 0 2px var(--border-weak-selected);
}
.session-toc-num {
  flex: none;
  min-width: 24px;
  color: var(--text-base);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  padding-top: 2px;
}
.session-toc-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.session-toc-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--text-strong);
  line-height: 1.35;
  word-break: break-word;
}
.session-toc-meta {
  color: var(--text-weak);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.session-toc-empty {
  color: var(--text-weak);
  padding: 18px 12px;
  text-align: center;
  line-height: 1.6;
}
.session-toc-mark {
  background: color-mix(in srgb, var(--icon-interactive-base) 22%, transparent);
  color: var(--text-strong);
  border-radius: 2px;
}
.session-toc-flash {
  animation: session-toc-flash 1.1s ease-out;
}
@keyframes session-toc-flash {
  0% { box-shadow: 0 0 0 2px var(--border-selected), 0 0 0 8px var(--border-weak-selected); }
  100% { box-shadow: 0 0 0 0 transparent, 0 0 0 0 transparent; }
}
`

function plain(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""
}

function promptText(message: any) {
  const display = plain(message?.metadata?.displayText)
  return display || plain(message?.text) || "(无文字内容)"
}

function firstLine(value: string) {
  const text = plain(value)
  return text.length > 90 ? text.slice(0, 90) + "…" : text
}

function formatTime(value: number) {
  const date = new Date(value)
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

function Outline(props: PanelProps & { ctx: any }) {
  const ctx = props.ctx
  const server = () => ctx.servers.get(props.session.server.id)
  const data = () => server()?.data
  const client = () => server()?.client

  const [history, setHistory] = createSignal<Prompt[]>([])
  const [loading, setLoading] = createSignal(false)
  const [error, setError] = createSignal<string | undefined>()
  const [query, setQuery] = createSignal("")
  const [descending, setDescending] = createSignal(false)
  const [revertID, setRevertID] = createSignal<string | undefined>()

  let controller: AbortController | undefined
  let generation = 0

  const loaded = () =>
    (data()?.session.message.list(props.session.id) ?? []) as any[]

  const loadedPrompts = createMemo(() =>
    loaded()
      .filter((message) => message?.type === "user")
      .map((message) => ({ id: message.id, text: promptText(message), created: message.time?.created ?? 0 })),
  )

  async function load(sessionID: string) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const token = ++generation

    const connection = client()
    if (!connection) return

    setLoading(true)
    setError(undefined)

    try {
      const rows: Prompt[] = []
      let cursor: string | undefined

      do {
        const page = await connection.message.list(
          { sessionID, type: "user", limit: 200, cursor },
          { signal: current.signal },
        )

        for (const message of page.data as any[]) {
          if (message?.type !== "user") continue
          rows.push({ id: message.id, text: promptText(message), created: message.time?.created ?? 0 })
        }

        cursor = page.cursor?.next ?? undefined
      } while (cursor)

      if (token !== generation || current.signal.aborted) return
      setHistory(rows)
      setRevertID((data()?.session.get(sessionID) as any)?.revert?.messageID)
    } catch (cause) {
      if (token !== generation || current.signal.aborted) return
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (token === generation) setLoading(false)
    }
  }

  let lastSession = ""

  createEffect(() => {
    const sessionID = props.session.id
    const connection = server()
    if (!connection?.client) return

    if (sessionID !== lastSession) {
      lastSession = sessionID
      setHistory([])
      setQuery("")
      setRevertID(undefined)
    }

    void load(sessionID)
  })

  // Undo/redo can remove prompts from the server transcript without adding a
  // new message, so the full history fetched above goes stale. Refresh it when
  // the session's revert marker changes, and track the marker locally so the
  // list reacts even if the data store's session object is not proxied.
  createEffect(() => {
    const store = data()
    if (!store) return
    const sessionID = props.session.id

    const refresh = (eventSessionID: string, next: string | undefined) => {
      if (eventSessionID !== sessionID) return
      setRevertID(next)
      void load(sessionID)
    }

    const stops = [
      store.on("session.revert.staged", (event: any) => refresh(event.data.sessionID, event.data.revert?.messageID)),
      store.on("session.revert.cleared", (event: any) => refresh(event.data.sessionID, undefined)),
      store.on("session.revert.committed", (event: any) => refresh(event.data.sessionID, undefined)),
    ]

    onCleanup(() => stops.forEach((stop) => stop()))
  })

  onCleanup(() => controller?.abort())

  const all = createMemo(() => {
    const map = new Map<string, Prompt>()
    for (const row of history()) map.set(row.id, row)
    for (const row of loadedPrompts()) map.set(row.id, row)

    const reverted =
      revertID() ?? ((data()?.session.get(props.session.id) as any)?.revert?.messageID as string | undefined)
    const pending = new Set((data()?.session.input.list(props.session.id) ?? []) as string[])
    const rows = [...map.values()].filter(
      (row) => row.text.trim() && !pending.has(row.id) && (!reverted || row.id < reverted),
    )
    rows.sort((left, right) => left.created - right.created)
    return rows
  })

  const numbered = createMemo(() => {
    return all().map((row, index) => ({ ...row, number: index + 1 }))
  })

  const filtered = createMemo(() => {
    const needle = query().trim().toLowerCase()
    const rows = needle ? numbered().filter((row) => row.text.toLowerCase().includes(needle)) : numbered()
    return descending() ? [...rows].reverse() : rows
  })

  const assistantFor = (id: string) => {
    const messages = loaded()
    const index = messages.findIndex((message) => message?.id === id)
    if (index < 0) return ""
    for (let next = index + 1; next < messages.length; next++) {
      const message = messages[next]
      if (message?.type === "user") break
      if (message?.type === "assistant" && plain(message.text)) return firstLine(message.text)
    }
    return ""
  }

  function flash(element: HTMLElement) {
    element.classList.remove("session-toc-flash")
    void element.offsetWidth
    element.classList.add("session-toc-flash")
    setTimeout(() => element.classList.remove("session-toc-flash"), 1200)
  }

  const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

  function timelineScroller() {
    const known = document.querySelector<HTMLElement>(".scroll-view__viewport")
    if (known) return known

    let node = document.querySelector<HTMLElement>("[data-message-id]")?.parentElement ?? null
    while (node) {
      const style = getComputedStyle(node)
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 4) return node
      node = node.parentElement
    }
    return undefined
  }

  function currentPromptIndex() {
    const scroller = timelineScroller()
    if (!scroller) return -1

    const box = scroller.getBoundingClientRect()
    const line = box.top + Math.min(120, box.height * 0.25)
    const rows = [...scroller.querySelectorAll<HTMLElement>("[data-message-id]")].map((element) => ({
      element,
      rect: element.getBoundingClientRect(),
    }))
    const hit =
      rows.find(({ rect }) => rect.top <= line && rect.bottom >= box.top) ??
      rows.find(({ rect }) => rect.bottom > box.top && rect.top < box.bottom)
    const messageID = hit?.element.dataset.messageId
    if (!messageID) return -1

    const messages = loaded()
    const index = messages.findIndex((message) => message?.id === messageID)
    let promptID = messageID
    if (index >= 0) {
      for (let cursor = index; cursor >= 0; cursor--) {
        if (messages[cursor]?.type === "user") {
          promptID = messages[cursor].id
          break
        }
      }
    }
    return all().findIndex((row) => row.id === promptID)
  }

  function targetVisible(id: string) {
    const element = document.getElementById(`message-${id}`)
    if (!element) return false
    const scroller = timelineScroller()
    if (!scroller) return true
    const rect = element.getBoundingClientRect()
    const box = scroller.getBoundingClientRect()
    return rect.bottom > box.top + 8 && rect.top < box.bottom - 8
  }

  async function ensureLoaded(id: string) {
    const store = data()
    if (!store) return false
    const sessionID = props.session.id
    let pages = 0
    while (!store.session.message.get(sessionID, id) && store.session.message.more(sessionID) && pages++ < 500) {
      await store.session.message.loadMore(sessionID)
    }
    return !!store.session.message.get(sessionID, id)
  }

  function scrollToTarget(id: string) {
    const element = document.getElementById(`message-${id}`)
    if (!element) return false
    element.scrollIntoView({ block: "center", behavior: "smooth" })
    flash(element)
    return true
  }

  async function jump(id: string) {
    const rows = all()
    const target = rows.findIndex((row) => row.id === id)
    if (target < 0) {
      if (!scrollToTarget(id)) ctx.toast.show({ title: "目录", description: "没有定位到这条消息，可以试试 Ctrl+Alt+G" })
      return
    }

    let toast: { dismiss(): void } | undefined
    const timer = window.setTimeout(() => {
      toast = ctx.toast.show({
        title: "目录",
        description: "正在加载历史…",
        variant: "loading",
        persistent: true,
      })
    }, 300)

    const loadedTarget = await ensureLoaded(id)
    window.clearTimeout(timer)
    toast?.dismiss()

    if (!loadedTarget) {
      if (!scrollToTarget(id)) ctx.toast.show({ title: "目录", description: "没有定位到这条消息，可以试试 Ctrl+Alt+G" })
      return
    }

    await sleep(0)

    let current = currentPromptIndex()
    if (current < 0) current = rows.length - 1
    if (current === target) {
      scrollToTarget(id)
      return
    }

    const command = target > current ? "message.next" : "message.previous"
    const steps = Math.abs(target - current)
    for (let index = 0; index < steps; index++) {
      if (!ctx.commands.run(command)) break
    }

    await sleep(80)

    if (targetVisible(id)) {
      const element = document.getElementById(`message-${id}`)
      if (element) flash(element)
      return
    }

    // The synchronous run may not move on every host; walk the rest of the
    // way with one frame between commands.
    for (let index = 0; index < 300; index++) {
      if (targetVisible(id)) {
        const element = document.getElementById(`message-${id}`)
        if (element) flash(element)
        return
      }
      const now = currentPromptIndex()
      if (now < 0) break
      if (now === target) {
        if (scrollToTarget(id)) return
        break
      }
      const next = target > now ? "message.next" : "message.previous"
      if (!ctx.commands.run(next)) break
      await sleep(80)
    }

    if (!scrollToTarget(id)) ctx.toast.show({ title: "目录", description: "没有定位到这条消息，可以试试 Ctrl+Alt+G" })
  }

  return (
    <div class="session-toc">
      <div class="session-toc-head">
        <div class="session-toc-tools">
          <input
            class="session-toc-search"
            type="search"
            value={query()}
            placeholder="搜索目录…"
            aria-label="搜索目录"
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
          <ctx.ui.IconButton
            icon={descending() ? "arrow-down-to-line" : "arrow-up"}
            label={descending() ? "当前倒序（新→旧），点击切换正序" : "当前正序（旧→新），点击切换倒序"}
            size="small"
            variant="ghost-muted"
            onClick={() => setDescending((value) => !value)}
          />
          <ctx.ui.IconButton
            icon="refresh"
            label="刷新目录"
            size="small"
            variant="ghost-muted"
            busy={loading()}
            onClick={() => void load(props.session.id)}
          />
        </div>
        <div class="session-toc-count">
          {loading() && !all().length
            ? "正在加载历史…"
            : query().trim()
              ? `匹配 ${filtered().length} / ${all().length} 条提问`
              : `共 ${all().length} 条提问`}
        </div>
      </div>

      <div class="session-toc-list">
        <Show when={!loading() || all().length}>
          <Show when={!error()} fallback={<div class="session-toc-empty">目录加载失败：{error()}</div>}>
            <Show when={filtered().length} fallback={<div class="session-toc-empty">没有匹配的提问</div>}>
              {filtered().map((row) => (
                <button
                  type="button"
                  class="session-toc-row"
                  onClick={() => void jump(row.id)}
                  title={row.text}
                >
                  <span class="session-toc-num">#{row.number}</span>
                  <span class="session-toc-main">
                    <span class="session-toc-text">{row.text}</span>
                    <span class="session-toc-meta">
                      {formatTime(row.created)}
                      {assistantFor(row.id) ? ` · ${assistantFor(row.id)}` : ""}
                    </span>
                  </span>
                </button>
              ))}
            </Show>
          </Show>
        </Show>
        <Show when={loading() && !all().length}>
          <div class="session-toc-empty">正在加载历史…</div>
        </Show>
      </div>
    </div>
  )
}

const tab: PanelTab = {
  id: PANEL_ID,
  get title() {
    return "目录"
  },
  closable: "compact",
}

export default Plugin.define({
  setup(ctx) {
    ctx.add(Style, css)

    ctx.add(Panel, {
      id: PANEL_ID,
      region: "side",
      width: 340,
      mobile: {
        get title() {
          return "目录"
        },
        order: 24,
        kind: "menu",
        icon: "bullet-list",
      },
      list: (input) => (input.open.includes(PANEL_ID) ? [tab] : []),
      render: (props) => <Outline ctx={ctx} {...props} />,
    })

    ctx.add(MenuItem, () => ({
      menu: "session.panel" as const,
      id: PANEL_ID,
      title: "目录",
      order: 24,
      icon: "bullet-list" as const,
      keybind: `${ctx.id}.toggle`,
      run: () => {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(PANEL_KEY, session)
      },
    }))

    ctx.add(Command, () => ({
      id: "toggle",
      title: "目录",
      description: "在侧边栏显示本会话的提问目录（TOC）",
      keywords: "toc outline index timeline 目录 索引 大纲",
      group: "目录",
      section: "navigation" as const,
      bind: "mod+alt+i",
      slash: { name: "toc" },
      suggested: true,
      run: () => {
        const session = ctx.sessions.current()
        if (!session) {
          ctx.toast.show({ title: "目录", description: "请先打开一个会话" })
          return
        }
        ctx.layout.toggle(PANEL_KEY, session)
      },
    }))

    ctx.add(Slot, {
      at: "session.header",
      order: 24,
      render: (input) => (
        <ctx.ui.IconButton
          icon="bullet-list"
          label="目录"
          size="small"
          variant="ghost-muted"
          onClick={() => ctx.layout.open(PANEL_KEY, input.session)}
        />
      ),
    })
  },
})




