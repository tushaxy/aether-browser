// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { DownloadsPanel } from "../src/renderer/components/DownloadsPanel"
import type { DownloadState } from "../src/renderer/types"

describe("DownloadsPanel UI", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("filters by search and status, shows ETA, retry, and dangerous-file verify gate", () => {
    const invoke = vi.fn(async () => true)
    const items: DownloadState[] = [
      {
        id: "d1",
        filename: "setup.exe",
        url: "https://cdn.example.com/setup.exe",
        path: "C:\\Downloads\\setup.exe",
        received: 1024,
        total: 1024,
        state: "completed",
        startedAt: 1,
        dangerous: true,
        sourceHost: "cdn.example.com",
      },
      {
        id: "d2",
        filename: "ubuntu.iso",
        url: "https://releases.ubuntu.com/ubuntu.iso",
        path: "C:\\Downloads\\ubuntu.iso",
        received: 500,
        total: 1500,
        state: "progressing",
        startedAt: 2,
        speed: 250,
      },
      {
        id: "d3",
        filename: "report.pdf",
        url: "https://docs.example.com/report.pdf",
        path: "C:\\Downloads\\report.pdf",
        received: 100,
        total: 1000,
        state: "interrupted",
        startedAt: 3,
      },
    ]

    render(<DownloadsPanel downloads={items} invoke={invoke} />)

    expect(screen.getByText(/4s left/)).toBeTruthy()
    expect(screen.getByText(/Executable\/script file/)).toBeTruthy()

    // First click requires verification before opening executable
    fireEvent.click(screen.getByRole("button", { name: "Open (Verify)" }))
    expect(invoke).not.toHaveBeenCalledWith("download-action", { id: "d1", op: "open" })
    fireEvent.click(screen.getByRole("button", { name: "Open" }))
    expect(invoke).toHaveBeenCalledWith("download-action", { id: "d1", op: "open" })

    // Retry failed download
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    expect(invoke).toHaveBeenCalledWith("download-action", { id: "d3", op: "retry" })

    // Search filters down to ubuntu.iso
    fireEvent.change(screen.getByLabelText("Search downloads"), { target: { value: "ubuntu" } })
    expect(screen.queryByText("setup.exe")).toBeNull()
    expect(screen.getByText("ubuntu.iso")).toBeTruthy()
  })
})
