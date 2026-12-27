import { describe, expect, it } from "vitest"
import vm from "node:vm"
import { isYouTubeAdRequest } from "../src/main/network"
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
  })

  it("prunes adPlacements and playerAds from JSON.parse, ytInitialPlayerResponse, and Response.prototype.json", async () => {
    function FakeResponse(this: any, payload: unknown) {
      this._payload = payload
    }
    FakeResponse.prototype.json = async function (this: any) {
      return this._payload
    }

    const sandbox: any = {
      window: null as any,
      location: { hostname: "www.youtube.com" },
      Response: FakeResponse,
      document: { documentElement: null, querySelector: () => null, querySelectorAll: () => [] },
      setInterval: () => 0,
      JSON: { parse: JSON.parse },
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

    // 3. Response.prototype.json trap (SPA /youtubei/v1/player)
    const resp = new (FakeResponse as any)({
      playerResponse: { adPlacements: [{ ad: 5 }], videoDetails: { title: "Demo" } },
      adSlots: [1],
    })
    const spaData = await resp.json()
    expect(spaData.playerResponse.videoDetails.title).toBe("Demo")
    expect(spaData.playerResponse.adPlacements).toBeUndefined()
    expect(spaData.adSlots).toBeUndefined()
  })
})
