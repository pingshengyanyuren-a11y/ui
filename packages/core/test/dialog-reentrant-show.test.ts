// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest"
import { dialog } from "../src/components/dialog/dialog"
import { drawer } from "../src/components/drawer/drawer"
import { loadSheet } from "../src/components/drawer/drawer-api"
import { bind } from "../src/foundation/kernel/part"
import { createStore } from "../src/foundation/kernel/store"
import { activeLayers } from "../src/foundation/platform/layers"
import { createPopupLayer, modalTriple } from "../src/foundation/popups/popup"

HTMLElement.prototype.showPopover ??= function () {}
HTMLElement.prototype.hidePopover ??= function () {}
Element.prototype.getAnimations ??= () => []
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

const cleanups: (() => void)[] = []
afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((stop) => stop())
  document.body.replaceChildren()
})

const relays = () =>
  (globalThis as Record<symbol, { relays?: unknown[] } | undefined>)[
    Symbol.for("ui-sdk.devtools.history@1")
  ]?.relays ?? []

async function expectControlledBindBeforeSetOptions<
  Instance extends ReturnType<typeof dialog> | ReturnType<typeof drawer>,
>(
  name: string,
  create: (options: {
    id: string
    open: boolean
    onOpenChangeComplete: (open: boolean) => void
  }) => Instance,
  contentPart: (instance: Instance) => Parameters<typeof bind>[0]
) {
  await loadSheet()
  relays().splice(0)
  const completed = vi.fn()
  let options = {
    id: `${name}-reentrant`,
    open: false,
    onOpenChangeComplete: completed,
  }
  const instance = create(options)
  cleanups.push(() => instance.destroy())
  instance.follow(() => options)

  options = { ...options, open: true }
  const host = document.createElement("div")
  const content = document.createElement("div")
  host.append(content)
  document.body.append(host)
  cleanups.push(bind(contentPart(instance), content))

  expect(instance.get()).toMatchObject({
    open: true,
    mounted: true,
    nested: false,
    stack: 0,
  })
  expect(activeLayers()).toHaveLength(1)

  instance.setOptions(options)
  await nextFrame()
  await nextFrame()
  expect(instance.get()).toMatchObject({
    open: true,
    mounted: true,
    nested: false,
    stack: 0,
  })
  expect(activeLayers()).toHaveLength(1)
  expect(completed).toHaveBeenCalledWith(true)
  expect(relays()).toEqual([])
}

test("a controlled drawer whose content binds before setOptions opens once without nesting under itself", async () => {
  await expectControlledBindBeforeSetOptions("drawer", drawer, (instance) =>
    instance.part("content")
  )
})

test("a controlled dialog whose content binds before setOptions opens once without nesting under itself", async () => {
  await expectControlledBindBeforeSetOptions("dialog", dialog, (instance) =>
    instance.part("content")
  )
})

test("unmounting a nested dialog's content while open removes it from its parent's stack", () => {
  const outer = dialog({ id: "outer", defaultOpen: true })
  cleanups.push(() => outer.destroy())
  const outerEl = document.createElement("div")
  document.body.append(outerEl)
  cleanups.push(bind(outer.part("content"), outerEl))

  const inner = dialog({ id: "inner", defaultOpen: true })
  cleanups.push(() => inner.destroy())
  const innerEl = document.createElement("div")
  outerEl.append(innerEl)
  const unbindInner = bind(inner.part("content"), innerEl)

  expect(inner.get().nested).toBe(true)
  expect(outer.get().stack).toBe(1)

  unbindInner()
  innerEl.remove()
  expect(outer.get().stack).toBe(0)
})

test("a popup hidden synchronously during onShow cleans up its layer without throwing", () => {
  const store = createStore({ open: true, mounted: true }, [])
  const popup = createPopupLayer({
    preset: "dialog",
    store,
    trigger: () => undefined,
    modal: () => modalTriple(true),
    close: () => {},
    onShow: () => {
      store.set({ open: false, mounted: false })
    },
  })

  const el = document.createElement("div")
  document.body.append(el)
  cleanups.push(popup.bind(el))

  expect(store.get()).toEqual({ open: false, mounted: false })
  expect(activeLayers()).toHaveLength(0)
})
