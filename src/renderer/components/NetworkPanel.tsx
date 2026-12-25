import { useEffect, useState } from "react"
import { Lock, MoonStar, RefreshCw, ShieldAlert, ShieldCheck, Upload } from "lucide-react"
import type { BrowserState, TabState } from "../types"
import { describeActiveRoute } from "../../main/network"

function formatDuration(startedAt: number | null, now: number): string {
  if (!startedAt) return "—"
  const sec = Math.max(0, Math.floor((now - startedAt) / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function NetworkPanel({
  state,
  activeTab,
  invoke,
}: {
  state: BrowserState
  activeTab: TabState
  invoke: (action: string, payload?: unknown) => Promise<any>
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!state.vpnConnectedAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [state.vpnConnectedAt])

  const route = describeActiveRoute(
    activeTab.mode,
    state.torStatus,
    state.vpnStatus,
    !!state.settings.torOverVpn,
  )

  return (
    <div className="panel-body network-panel">
      <div className={`route-card ${route.protected ? "ok" : "warn"}`}>
        <div className="route-head">
          {route.protected ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
          <strong>{route.label}</strong>
        </div>
        <p>{route.detail}</p>
      </div>

      <div className="net-section">
        <div className="net-title">
          <MoonStar size={15} />
          <strong>Tor Network</strong>
          <span className={`status-pill ${state.torStatus}`}>{state.torStatus}</span>
        </div>
        {state.torStatus === "starting" && (
          <div className="progress"><span style={{ width: `${state.torBootstrap}%` }} /></div>
        )}
        <p className="hint">{state.torDetail}</p>
        <div className="row-actions">
          <button onClick={() => invoke("test-tor")}>
            {state.torStatus === "online" ? "Re-verify Tor" : "Connect Tor"}
          </button>
          <button onClick={() => invoke("tor-new-identity")} disabled={state.torStatus !== "online"}>
            <RefreshCw size={12} /> New identity
          </button>
          <button onClick={() => invoke("disconnect-tor")} disabled={state.torStatus === "off"}>
            Disconnect
          </button>
        </div>
        <p className="hint small-note">
          Tor tabs use an isolated in-memory session with WebRTC UDP disabled. Aether Tor mode is not equivalent to the hardened Tor Browser; fingerprinting and user behavior can still identify you.
        </p>
      </div>

      <div className="net-section">
        <div className="net-title">
          <Lock size={15} />
          <strong>VPN Tunnel</strong>
          <span className={`status-pill ${state.vpnStatus}`}>{state.vpnStatus}</span>
        </div>
        <p className="hint">{state.vpnDetail}</p>
        {state.vpnStatus === "online" && (
          <div className="info-mini">
            <span>Duration: <strong>{formatDuration(state.vpnConnectedAt, now)}</strong></span>
            {state.vpnExitIp && <span>Exit IP: <strong>{state.vpnExitIp}</strong></span>}
          </div>
        )}
        <label className="field">Mode
          <select
            value={state.settings.vpnMode}
            onChange={(e) => invoke("update-settings", { vpnMode: e.target.value })}
          >
            <option value="free">Cloudflare WARP (sing-box WireGuard)</option>
            <option value="wireguard">Imported WireGuard (.conf)</option>
            <option value="custom">Custom SOCKS5 / HTTP proxy</option>
          </select>
        </label>
        <div className="row-actions">
          <button onClick={() => invoke("test-vpn")}>
            {state.vpnStatus === "online" ? "Verify VPN" : "Connect VPN"}
          </button>
          <button onClick={() => invoke("disconnect-vpn")} disabled={state.vpnStatus !== "online" && state.vpnStatus !== "starting"}>
            Disconnect
          </button>
          <button onClick={() => invoke("import-wireguard-conf")}>
            <Upload size={12} /> Import .conf
          </button>
        </div>
        <label className="customize-toggle" style={{ marginTop: 8 }}>
          <span>Route Tor through verified VPN (Tor over VPN)</span>
          <input
            type="checkbox"
            checked={!!state.settings.torOverVpn}
            onChange={(e) => invoke("update-settings", { torOverVpn: e.target.checked })}
          />
        </label>
        <p className="hint small-note">
          VPN tabs route browser traffic through the local sing-box tunnel (not device-wide OS traffic) and fail closed if the tunnel stops.
        </p>
      </div>
    </div>
  )
}
