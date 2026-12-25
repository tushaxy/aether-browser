import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("aether", {
  invoke: (action: string, payload?: unknown) => ipcRenderer.invoke("aether:invoke", action, payload),
  onState: (callback: (state: unknown) => void) => {
    const listener = (_event: unknown, state: unknown) => callback(state)
    ipcRenderer.on("aether:state", listener)
    return () => ipcRenderer.removeListener("aether:state", listener)
  },
  onUiCommand: (callback: (command: string) => void) => {
    const listener = (_event: unknown, command: string) => callback(command)
    ipcRenderer.on("aether:ui", listener)
    return () => ipcRenderer.removeListener("aether:ui", listener)
  },
  onAiStream: (callback: (chunk: { id: string; text: string; done: boolean }) => void) => {
    const listener = (_event: unknown, chunk: { id: string; text: string; done: boolean }) => callback(chunk)
    ipcRenderer.on("aether:ai-stream", listener)
    return () => ipcRenderer.removeListener("aether:ai-stream", listener)
  },
})
