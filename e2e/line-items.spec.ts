import { test, expect } from "@playwright/test"
import { PDFDocument } from "pdf-lib"
import { readFile } from "node:fs/promises"

test("a stale removal cannot delete a different item and the seller can reload", async ({
  page,
  request,
}) => {
  await page.goto("/")
  await page.getByRole("radio", { name: /Corporate HR lunch/i }).check()
  await page.getByRole("button", { name: /Create draft/ }).click()
  const actions = page.locator(".invoice-edit-actions")
  for (const name of ["Edit invoice details", "Add item", "Remove item"]) {
    const button = actions.getByRole("button", { name, exact: true })
    await expect(button).toBeVisible()
    await expect(button).toHaveCSS("border-top-style", "solid")
    expect((await button.boundingBox())?.width).toBeGreaterThanOrEqual(44)
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  }
  const add = actions.getByRole("button", { name: "Add item", exact: true })
  await add.click()
  const editor = page.getByRole("dialog", { name: "Add item" })
  await editor.getByLabel("Item description").fill("Unsaved item")
  await editor.getByRole("button", { name: "Close", exact: true }).press("Enter")
  await expect(editor).toHaveCount(0)
  await add.click()
  await expect(editor.getByLabel("Item description")).toHaveValue("")
  await page.keyboard.press("Escape")
  await expect(editor).toHaveCount(0)
  await actions.getByRole("button", { name: "Remove item", exact: true }).click()
  const endpoint = "/api/drafts/" + page.url().split("/").pop()
  const r = await (await request.get(endpoint)).json()
  // Another seller tab edits the first row before this confirmation.
  const other = await request.post(endpoint + "/review", {
    data: { action: "removeLine", revision: r.revision, index: 0 },
  })
  expect(other.ok()).toBe(true)
  const dlg = page.getByRole("dialog")
  await dlg.getByRole("button", { name: "Confirm removal" }).click()
  await expect(dlg.getByRole("alert")).toContainText("draft changed")
  await dlg.getByRole("button", { name: "Reload current draft" }).click()
  await expect(dlg).toHaveCount(0)
  const latest = await (await request.get(endpoint)).json()
  expect(latest.revision).toBe(r.revision + 1)
  expect(latest.draft.lines).toEqual(r.draft.lines.slice(1))
  expect(latest.draft.totals).toEqual(r.draft.totals)
})

// The buyer link is private, even for this synthetic order.
test.use({ trace: "off", screenshot: "off", video: "off" })
test("pasted 06 order, added and removed items, explicit reconciliation, buyer consent and frozen PDF", async ({
  page,
  browser,
  request,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: "EN", exact: true }).click()
  await page.getByRole("button", { name: "Paste text" }).click()
  await page
    .getByLabel("Order text")
    .fill(await readFile("fixtures/06-ahmad-tin-only.txt", "utf8"))
  await page.getByRole("button", { name: "Create draft" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^INV-/)
  const id = page.url().split("/").pop(),
    endpoint = "/api/drafts/" + id
  const dlg = page.getByRole("dialog")
  await page.locator(".buyer-request > summary").click()
  await page.getByRole("button", { name: "Generate link" }).click()
  const original = await page.getByLabel("Buyer link").inputValue()
  for (const desc of ["Lime juice", "Extra duplicate"]) {
    await page.getByRole("button", { name: "Add item", exact: true }).click()
    await dlg.getByLabel("Item description").fill(desc)
    await dlg.getByLabel("Quantity", { exact: true }).fill("2")
    await dlg.getByLabel("Unit", { exact: true }).fill("cup")
    await dlg.getByLabel("Unit price (RM)").fill("2.50")
    await dlg.getByRole("button", { name: "Save item" }).click()
    await expect(dlg).toHaveCount(0)
  }
  // A buyer must never reply to a request made for the old amount.
  expect((await request.get(original)).status()).toBe(410)
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await page.getByRole("button", { name: "Buang item", exact: true }).click()
  await dlg.getByLabel("Item untuk dibuang").selectOption("2")
  await dlg.getByRole("button", { name: "Tutup", exact: true }).click()
  await expect(dlg).toHaveCount(0)
  expect((await (await request.get(endpoint)).json()).draft.lines).toHaveLength(
    3,
  )
  await page.getByRole("button", { name: "Buang item", exact: true }).click()
  await dlg.getByLabel("Item untuk dibuang").selectOption("2")
  await dlg.getByRole("button", { name: "Sahkan pembuangan" }).click()
  await expect(dlg).toHaveCount(0)
  await page.reload()
  await page.getByRole("button", { name: "EN", exact: true }).click()
  const before = await (await request.get(endpoint)).json()
  expect(before.draft.lines).toHaveLength(2)
  expect(before.draft.totals.total).toBe(1240000)
  await page.getByRole("button", { name: "Review amounts" }).click()
  await dlg.getByRole("button", { name: "Confirm RM12,405.00" }).click()
  await page.locator(".buyer-request > summary").click()
  await page.getByRole("button", { name: "Generate link" }).click()
  const buyerCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  try {
    const buyer = await buyerCtx.newPage()
    await buyer.goto(await page.getByLabel("Buyer link").inputValue())
    await buyer.getByRole("link", { name: "EN", exact: true }).click()
    await expect(buyer.getByText("RM12,405.00", { exact: true })).toBeVisible()
    await expect(buyer.getByRole("textbox")).toHaveCount(1)
    await buyer.getByRole("textbox", { name: /TIN/ }).fill("C20000001111")
    await buyer.getByRole("checkbox").check()
    await buyer.getByRole("button", { name: "Send details" }).click()
    await expect(
      buyer.getByRole("heading", { name: "Details received" }),
    ).toBeVisible()
  } finally {
    await buyerCtx.close()
  }
  await page.getByRole("button", { name: "Submit demo" }).click()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({
    timeout: 12000,
  })
  await expect(
    page.getByRole("button", { name: "Add item", exact: true }),
  ).toHaveCount(0)
  const locked = await (await request.get(endpoint)).json()
  expect(locked.capture.total).toBe(1240000)
  expect(locked.snapshot.draft.totals.total).toBe(1240500)
  expect(
    locked.snapshot.draft.lines.map(
      (l: { description: string }) => l.description,
    ),
  ).toEqual(["Corporate buffet", "Lime juice"])
  await page.getByRole("button", { name: "Share demo PDF" }).click()
  const download = page.waitForEvent("download")
  await dlg.getByRole("link", { name: "Download PDF" }).click()
  const file = await download
  expect(file.suggestedFilename()).toContain(locked.invoiceNo)
  expect(
    (
      await PDFDocument.load(await readFile((await file.path())!))
    ).getPageCount(),
  ).toBeGreaterThan(0)
  const preview = JSON.stringify(
    (await (await request.get(endpoint + "/pdf?view=preview&lang=en")).json())
      .pages,
  )
  expect(preview).toContain("Lime juice")
  expect(preview).toContain("12,405.00")
  expect(preview).not.toContain("Extra duplicate")
})
