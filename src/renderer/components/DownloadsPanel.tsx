import { useMemo, useState } from "react"
import { AlertTriangle, RotateCw, Search } from "lucide-react"
import type { DownloadState } from "../types"
import { estimateRemainingSeconds, formatEta } from "../../main/downloads"
import { EmptyState } from "@/components/uistacks/empty-state"
import { Progress } from "@/components/uistacks/progress"
import { Tabs } from "@/components/uistacks/tabs"

function formatBytes(n: number) {
  if (!n) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`
}

type FilterKind = "all" | "active" | "completed" | "failed"

export function DownloadsPanel({
  downloads,
  invoke,
}: {
  downloads: DownloadState[]
  invoke: (action: string, payload?: unknown) => Promise<any>
}) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<FilterKind>("all")
  const [confirmedDangerousId, setConfirmedDangerousId] = useState<string | null>(null)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return downloads.filter((d) => {
      if (filter === "active" && d.state !== "progressing" && d.state !== "paused") return false
      if (filter === "completed" && d.state !== "completed") return false
      if (filter === "failed" && d.state !== "interrupted" && d.state !== "cancelled") return false
      if (!q) return true
      return d.filename.toLowerCase().includes(q) || (d.sourceHost || "").toLowerCase().includes(q)
    })
  }, [downloads, query, filter])

  return (
    <div className="panel-body downloads-panel uikit-surface">
      <div className="downloads-head">
        <span>{downloads.length} download{downloads.length === 1 ? "" : "s"}</span>
        {downloads.length > 0 && (
          <button onClick={() => invoke("clear-downloads")}>Clear finished</button>
        )}
      </div>

      <div className="downloads-controls">
        <div className="downloads-search">
          <Search size={13} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search downloads…"
            aria-label="Search downloads"
          />
        </div>
        <Tabs
          variant="pill"
          size="sm"
          label="Download status filter"
          value={filter}
          onValueChange={(v) => setFilter(v as FilterKind)}
          items={[
            { value: "all", label: "All", count: downloads.length },
            { value: "active", label: "Active" },
            { value: "completed", label: "Completed" },
            { value: "failed", label: "Failed" },
          ]}
        />
      </div>

      {visible.map((d) => {
        const pct = d.total > 0 ? Math.min(100, Math.round(d.received / d.total * 100)) : 0
        const ext = (d.filename.split(".").pop() || "").toUpperCase().slice(0, 4)
        const eta = d.state === "progressing" ? formatEta(estimateRemainingSeconds(d.received, d.total, d.speed)) : ""
        const failed = d.state === "interrupted" || d.state === "cancelled"
        return (
          <div className={`download-card ${d.state}`} key={d.id}>
            <div className="download-icon">{ext || "FILE"}</div>
            <div className="download-main">
              <strong title={d.filename}>{d.filename}</strong>
              <small>
                {d.state === "progressing"
                  ? `${pct}% · ${formatBytes(d.received)}${d.total ? ` of ${formatBytes(d.total)}` : ""}${d.speed ? ` · ${formatBytes(d.speed)}/s` : ""}${eta ? ` · ${eta}` : ""}`
                  : d.state === "completed" ? `${formatBytes(d.received)} · Completed${d.sourceHost ? ` · ${d.sourceHost}` : ""}`
                  : `${d.state} · ${formatBytes(d.received)}${d.sourceHost ? ` · ${d.sourceHost}` : ""}`}
              </small>
              {d.dangerous && (
                <div className="danger-note">
                  <AlertTriangle size={12} /> Executable/script file — verify source before opening.
                </div>
              )}
              {(d.state === "progressing" || d.state === "paused") && (
                <div className="my-1.5">
                  <Progress
                    value={pct}
                    size="sm"
                    showValue={false}
                    tone={d.state === "paused" ? "accent" : "default"}
                    aria-label={d.filename}
                  />
                </div>
              )}
              <div className="row-actions">
                {d.state === "completed" && (
                  <>
                    {d.dangerous && confirmedDangerousId !== d.id ? (
                      <button onClick={() => setConfirmedDangerousId(d.id)}>Open (Verify)</button>
                    ) : (
                      <button onClick={() => invoke("download-action", { id: d.id, op: "open" })}>Open</button>
                    )}
                    <button onClick={() => invoke("download-action", { id: d.id, op: "show" })}>Show in folder</button>
                  </>
                )}
                {d.state === "progressing" && <button onClick={() => invoke("download-action", { id: d.id, op: "pause" })}>Pause</button>}
                {d.state === "paused" && <button onClick={() => invoke("download-action", { id: d.id, op: "resume" })}>Resume</button>}
                {(d.state === "progressing" || d.state === "paused") && <button onClick={() => invoke("download-action", { id: d.id, op: "cancel" })}>Cancel</button>}
                {failed && <button onClick={() => invoke("download-action", { id: d.id, op: "retry" })}><RotateCw size={12} /> Retry</button>}
                <button onClick={() => invoke("download-action", { id: d.id, op: "remove" })}>Remove</button>
              </div>
            </div>
          </div>
        )
      })}

      {!visible.length && (
        <div className="py-6">
          <EmptyState
            variant={downloads.length ? "no-results" : "first-use"}
            size="sm"
            align="center"
            title={downloads.length ? "No matching downloads" : "No downloads yet"}
            description={
              downloads.length
                ? "Try clearing your search or status filter."
                : "Files you download will appear here with progress, speed, and time remaining."
            }
            primaryAction={
              downloads.length
                ? { label: "Reset filters", onClick: () => { setQuery(""); setFilter("all") } }
                : undefined
            }
          />
        </div>
      )}
    </div>
  )
}
