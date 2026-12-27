import type { BrowserState } from "./types"

type StateCb = (state: BrowserState) => void
type CmdCb = (command: string) => void
type StreamCb = (chunk: { id: string; text: string; done: boolean }) => void

declare global {
  interface Window {
    __TAURI__?: {
      core?: { invoke: <T = any>(cmd: string, args?: Record<string, unknown>) => Promise<T> }
      event?: { listen: <T = any>(event: string, handler: (e: { payload: T }) => void) => Promise<() => void> }
    }
    __TAURI_INTERNALS__?: {
      invoke?: <T = any>(cmd: string, args?: Record<string, unknown>) => Promise<T>
    }
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI__?.core?.invoke || window.__TAURI_INTERNALS__?.invoke)
}

function tauriInvoke<T = any>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  if (window.__TAURI__?.core?.invoke) return window.__TAURI__.core.invoke<T>(cmd, args)
  if (window.__TAURI_INTERNALS__?.invoke) return window.__TAURI_INTERNALS__.invoke<T>(cmd, args)
  return Promise.reject(new Error("Tauri runtime unavailable"))
}

function tauriListen<T = any>(eventName: string, cb: (payload: T) => void): () => void {
  let unlisten: (() => void) | null = null
  let disposed = false
  const listener = window.__TAURI__?.event?.listen<T>(eventName, (ev) => cb(ev.payload))
  if (listener) {
    void listener.then((fn) => {
      if (disposed) fn()
      else unlisten = fn
    })
  }
  return () => {
    disposed = true
    if (unlisten) unlisten()
  }
}

if (typeof window !== "undefined" && !window.aether && isTauriRuntime()) {
  window.aether = {
    invoke: (action: string, payload?: unknown) =>
      tauriInvoke("aether_invoke", { action, payload: payload ?? null }),
    onState: (callback: StateCb) => tauriListen<BrowserState>("aether:state", callback),
    onUiCommand: (callback: CmdCb) => tauriListen<string>("aether:ui-command", callback),
    onAiStream: (callback: StreamCb) =>
      tauriListen<{ id: string; text: string; done: boolean }>("aether:ai-stream", callback),
  }
}
