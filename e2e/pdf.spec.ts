import { test, expect } from "@playwright/test"
import { openCapture, pasteFixture } from "./capture"
import { PDFDocument } from "pdf-lib"
import { readFile } from "node:fs/promises"
test("390px seller previews, closes and downloads the valid invoice in BM", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    }),
  )
  await page.goto("/")
  await openCapture(page)
  await pasteFixture(page)
  await page.getByRole("button", { name: /Create draft/ }).click()
  const btn = page.getByRole("button", { name: "Preview saved PDF" })
  await btn.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByText("DRAFT", { exact: true }).first()).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await page.getByRole("button", { name: "Submit demo" }).click()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({
    timeout: 12000,
  })
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await page.getByRole("button", { name: "Kongsi PDF demo" }).click()
  await expect(
    dialog.getByRole("img", { name: "Halaman invois 1" }),
  ).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth <= innerWidth)).toBe(true)
  await dialog.getByRole("button", { name: "Kongsi PDF", exact: true }).click()
  await expect(
    dialog.getByText(/Perkongsian fail tidak tersedia/),
  ).toBeVisible()
  const event = page.waitForEvent("download")
  await dialog.getByRole("link", { name: "Muat turun PDF" }).click()
  const download = await event
  expect(download.suggestedFilename()).toMatch(/-valid-ms-demo\.pdf$/)
  const pdf = await PDFDocument.load(await readFile((await download.path())!))
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1)
  await dialog.getByRole("button", { name: "Tutup", exact: true }).click()
  await expect(dialog).toHaveCount(0)
})
