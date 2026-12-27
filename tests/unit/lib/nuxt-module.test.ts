import path from "node:path"

import type { Nuxt } from "@nuxt/schema"
import { describe, expect, it, vi } from "vitest"

import nuxtModule from "@/integrations/nuxt-module"
import { file } from "@/utils/fs"
import { prepareFixtures } from "~/utils/fixtures"

vi.mock("@nuxt/kit", () => ({
  defineNuxtModule: ({ setup }: { setup: () => void }) => setup,
}))

describe("server-side rendering with Nuxt", () => {
  const { COMPILED_FOLDER_PATH: rootDir } = prepareFixtures()

  it("injects the loader into the Nitro chunk containing the app head in Nuxt 4", async () => {
    const buildDir = path.join(rootDir, ".nuxt")
    const chunks = path.join(rootDir, ".output", "server", "chunks")
    const renderer = path.join(chunks, "routes", "renderer.mjs")
    const nitro = path.join(chunks, "nitro", "nitro.mjs")
    const head = { script: [] }
    const hooks: Record<string, () => Promise<void>> = {}
    const nuxt = {
      options: { rootDir, buildDir, features: {}, nitro: {}, app: { head } },
      hook(name: string, fn: () => Promise<void>) {
        hooks[name] = fn
      },
    }

    await nuxtModule({ mediaFileMinSize: 0 }, nuxt as unknown as Nuxt)
    await file.write.plain(path.join(buildDir, "dist/client/main.css"), "@media print{body{color:black}}")
    await hooks["build:done"]()
    await file.write.plain(renderer, "export default function render() {}")
    await file.write.plain(nitro, `const appHead = ${JSON.stringify(head)};`)
    await hooks.close()

    expect(await file.read.plain(renderer)).toBe("export default function render() {}")
    const content = await file.read.plain(nitro)
    expect(content).not.toContain("css-media-splitter--nuxt-")
    expect(content).toContain("application/json")
    expect(content).toContain("/main.css")
    expect(content).toContain("print")
  })
})
