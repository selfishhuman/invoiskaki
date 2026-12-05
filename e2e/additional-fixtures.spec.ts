import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"

test.use({ trace: "off", screenshot: "off", video: "off" })

test("02 · buyer supplies both missing company identifiers in BM", async ({ page, browser }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await page.getByRole("radio", { name: /Pelanggan syarikat baharu/ }).check()
  await page.getByRole("button", { name: "Cipta draf" }).click()
  await page.locator(".buyer-request > summary").click()
  await page.getByRole("button", { name: "Jana pautan" }).click()
  const link = page.getByLabel("Pautan pembeli")
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const buyer = await context.newPage()
    await buyer.goto(await link.inputValue())
    await buyer.getByRole("link", { name: "BM", exact: true }).click()
    await expect(buyer.getByRole("textbox")).toHaveCount(2)
    await buyer.getByLabel("TIN syarikat", { exact: true }).fill("C20000001111")
    const brn = buyer.getByRole("textbox", { name: /BRN/ })
    await buyer.getByRole("checkbox").check()
    await buyer.getByRole("button", { name: "Hantar maklumat" }).click()
    await expect(brn).toBeFocused()
    await brn.fill("202301001111")
    await buyer.getByRole("button", { name: "Hantar maklumat" }).click()
    await expect(buyer.getByRole("heading", { name: "Maklumat diterima" })).toBeVisible()
  } finally {
    await context.close()
  }
  await expect(page.getByRole("button", { name: "Hantar demo" })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText("Lengkapkan alamat pengebilan syarikat.")).toBeVisible()
  await expect(page.locator(".buyer-request")).toHaveCount(0)
})

test("05 · pasted Manglish order calculates RM600 and stays consolidation-only", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "EN", exact: true }).click()
  await page.getByRole("button", { name: "Paste text" }).click()
  await page.getByLabel("Order text").fill(await readFile("fixtures/05-manglish-chat.txt", "utf8"))
  await page.getByRole("button", { name: "Create draft" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^INV-/)
  await expect(page.getByText("RM600.00", { exact: true }).first()).toBeVisible()
  await expect(page.getByText("Calculated from items")).toBeVisible()
  await expect(page.getByText("Eligible for consolidation only.")).toBeVisible()
  await expect(page.locator(".buyer-request")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Submit demo" })).toHaveCount(0)
})
