export type ThemePreference = "black" | "white" | "system"
export type ResolvedTheme = "black" | "white"
export type WebsiteColorScheme = "match" | "default" | "light" | "dark"
export type NewTabBackground = "minimal" | "radial" | "grid" | "contrast"
export type StartupBehavior = "restore" | "newtab" | "homepage"

export interface ShortcutItem {
  id: string
  name: string
  url: string
}

export const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  { id: "youtube", name: "YouTube", url: "https://youtube.com" },
  { id: "github", name: "GitHub", url: "https://github.com" },
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com" },
  { id: "x", name: "X", url: "https://x.com" },
  { id: "reddit", name: "Reddit", url: "https://reddit.com" },
  { id: "wikipedia", name: "Wikipedia", url: "https://wikipedia.org" },
]

export function toNativeThemeSource(theme: ThemePreference): "system" | "light" | "dark" {
  if (theme === "white") return "light"
  if (theme === "black") return "dark"
  return "system"
}

export function resolveTheme(theme: ThemePreference, systemShouldUseDarkColors: boolean): ResolvedTheme {
  if (theme === "white") return "white"
  if (theme === "black") return "black"
  return systemShouldUseDarkColors ? "black" : "white"
}

export function resolveWebsiteColorScheme(
  pref: WebsiteColorScheme,
  resolvedTheme: ResolvedTheme,
): "light" | "dark" | null {
  if (pref === "default") return null
  if (pref === "light") return "light"
  if (pref === "dark") return "dark"
  return resolvedTheme === "white" ? "light" : "dark"
}
