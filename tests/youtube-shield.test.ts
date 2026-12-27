import { describe, expect, it } from "vitest"
import vm from "node:vm"
import { isYouTubeAdRequest, isYouTubeJsonNoopRequest } from "../src/main/network"
import { isInternalPageUrl, normalizeInput } from "../src/main/security"
import { YOUTUBE_SHIELD_SCRIPT } from "../src/main/youtube-shield"

describe("YouTube ad blocking (network + main-world scriptlet)", () => {
  it("blocks YouTube ad endpoints and ad videoplayback params without blocking regular streams", () => {
    expect(isYouTubeAdRequest("https://www.youtube.com/pagead/viewthroughconversion/123")).toBe(true)
    expect(isYouTubeAdRequest("https://www.youtube.com/api/stats/ads?foo=1")).toBe(true)
    expect(isYouTubeAdRequest("https://www.youtube.com/get_midroll_info?v=abc")).toBe(true)
    expect(isYouTubeAdRequest("https://googleads.g.doubleclick.net/pagead/id")).toBe(true)
    expect(isYouTubeAdRequest("https://rr1---sn-xyz.googlevideo.com/videoplayback?expire=1&oad=123")).toBe(true)
    expect(isYouTubeAdRequest("https://rr1---sn-xyz.googlevideo.com/videoplayback?expire=1&adformat=15_2_1")).toBe(true)

    // Regular video & player requests must remain allowed
    expect(isYouTubeAdRequest("https://rr1---sn-xyz.googlevideo.com/videoplayback?expire=1&itag=251")).toBe(false)
    expect(isYouTubeAdRequest("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")).toBe(false)

    // Ad probes get instant 200 {} JSON noop instead of retry-stalling network aborts
    expect(isYouTubeJsonNoopRequest("https://www.youtube.com/youtubei/v1/player/ad_break?key=1")).toBe(true)
    expect(isYouTubeJsonNoopRequest("https://www.youtube.com/get_midroll_info?v=abc")).toBe(true)
    expect(isYouTubeJsonNoopRequest("https://www.youtube.com/youtubei/v1/player")).toBe(false)

    // Internal browser pages resolve safely
    expect(isInternalPageUrl("aether://pay")).toBe(true)
    expect(isInternalPageUrl("aether://muse")).toBe(true)
    expect(isInternalPageUrl("aether://studio")).toBe(true)
    expect(normalizeInput("aether://pay")).toBe("aether://pay")
  })

  it("prunes adPlacements and playerAds from JSON.parse, ytInitialPlayerResponse, Response.json, Response.text, and short-circuits fetch ad_break", async () => {
    function FakeResponse(this: any, payload: unknown, opts?: any) {
      this._payload = payload
      this._opts = opts || {}
    }
    FakeResponse.prototype.json = async function (this: any) {
      return typeof this._payload === "string" ? JSON.parse(this._payload) : this._payload
    }
    FakeResponse.prototype.text = async function (this: any) {
      return typeof this._payload === "string" ? this._payload : JSON.stringify(this._payload)
    }

    const sandbox: any = {
      window: null as any,
      location: { hostname: "www.youtube.com" },
      Response: FakeResponse,
      fetch: async () => new (FakeResponse as any)({ ok: true }),
      document: { documentElement: null, querySelector: () => null, querySelectorAll: () => [] },
      setInterval: () => 0,
      JSON: { parse: JSON.parse, stringify: JSON.stringify },
    }
    sandbox.window = sandbox

    vm.runInNewContext(YOUTUBE_SHIELD_SCRIPT, sandbox)

    // 1. JSON.parse pruning
    const parsed = sandbox.JSON.parse(
      JSON.stringify({
        videoDetails: { videoId: "abc" },
        adPlacements: [{ ad: 1 }],
        playerAds: [{ ad: 2 }],
        adSlots: [{ ad: 3 }],
      }),
    )
    expect(parsed.videoDetails.videoId).toBe("abc")
    expect(parsed.adPlacements).toBeUndefined()
    expect(parsed.playerAds).toBeUndefined()
    expect(parsed.adSlots).toBeUndefined()

    // 2. ytInitialPlayerResponse setter trap
    sandbox.ytInitialPlayerResponse = {
      streamingData: { formats: [1] },
      adPlacements: [{ ad: 9 }],
      adBreakHeartbeatParams: "xyz",
    }
    expect(sandbox.ytInitialPlayerResponse.streamingData.formats).toEqual([1])
    expect(sandbox.ytInitialPlayerResponse.adPlacements).toBeUndefined()
    expect(sandbox.ytInitialPlayerResponse.adBreakHeartbeatParams).toBeUndefined()

    // 3. Response.prototype.json & Response.prototype.text trap (SPA /youtubei/v1/player)
    const resp = new (FakeResponse as any)({
      playerResponse: { adPlacements: [{ ad: 5 }], videoDetails: { title: "Demo" } },
      adSlots: [1],
    })
    const spaData = await resp.json()
    expect(spaData.playerResponse.videoDetails.title).toBe("Demo")
    expect(spaData.playerResponse.adPlacements).toBeUndefined()
    expect(spaData.adSlots).toBeUndefined()

    const rawResp = new (FakeResponse as any)(
      JSON.stringify([{ playerResponse: { adPlacements: [1], streamingData: { itag: 248 } } }]),
    )
    const prunedText = JSON.parse(await rawResp.text())
    expect(prunedText[0].playerResponse.streamingData.itag).toBe(248)
    expect(prunedText[0].playerResponse.adPlacements).toBeUndefined()

    // 4. fetch() ad_break instant 200 {} noop
    const adBreakRes = await sandbox.fetch("https://www.youtube.com/youtubei/v1/player/ad_break?alt=json")
    expect(await adBreakRes.text()).toBe("{}")
  })
})
