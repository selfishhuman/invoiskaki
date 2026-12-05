import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { PDFDocument } from "pdf-lib"

// The buyer URL is single-use. Keep it out of recordings and failure artifacts.
test.use({ trace: "off", screenshot: "off", video: "off" })

for (const language of ["EN", "BM"] as const) {
  const bm = language === "BM"
  for (const fixture of ["01", "06"] as const) {
    test(`${language} rehearsal · ${fixture} capture through valid PDF`, async ({ page, browser }) => {
      await page.goto("/")
      await page.getByRole("button", { name: language, exact: true }).click()
      await page.getByRole("radio", {
        name: fixture === "06" ? /Ahmad Catering/ : bm ? /makan tengah hari HR/i : /Corporate HR lunch/i,
      }).check()
      await page.getByRole("button", { name: bm ? /Cipta draf/ : /Create draft/ }).click()
      const heading = page.getByRole("heading", { level: 1 })
      await expect(heading).toHaveText(/^INV-/)
      const invoice = await heading.innerText()
      if (fixture === "06") {
        await page.goto("/invoices")
        await page.getByRole("searchbox").fill("12400")
        await page.getByRole("link", { name: new RegExp(invoice) }).click()
        await page.getByRole("button", { name: bm ? "Minta maklumat" : "Ask buyer" }).click()
        const link = page.getByLabel(bm ? "Pautan pembeli" : "Buyer link")
        const buyerContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
        try {
          const buyer = await buyerContext.newPage()
          await buyer.goto(await link.inputValue())
          await buyer.getByRole("link", { name: language, exact: true }).click()
          await expect(buyer.getByText(invoice, { exact: true })).toBeVisible()
          await expect(buyer.getByText("RM12,400.00", { exact: true })).toBeVisible()
          await expect(buyer.getByRole("textbox")).toHaveCount(1)
          await buyer.getByRole("textbox", { name: /TIN/ }).fill("C20000001111")
          await buyer.getByRole("checkbox").check()
          await buyer.getByRole("button", { name: bm ? "Hantar maklumat" : "Send details" }).click()
          await expect(buyer.getByRole("heading", { name: bm ? "Maklumat diterima" : "Details received" })).toBeVisible()
        } finally {
          await buyerContext.close()
        }
      }
      await page.getByRole("button", { name: bm ? "Hantar demo" : "Submit demo" }).click()
      await expect(page.getByRole("heading", {
        name: bm ? "Dihantar · Menunggu semakan demo" : "Submitted · Awaiting simulator",
      })).toBeVisible()
      await expect(page.getByRole("heading", { name: bm ? "Sah dalam simulasi" : "Mock valid" })).toBeVisible({ timeout: 12000 })
      await page.getByRole("button", { name: bm ? "Kongsi PDF demo" : "Share demo PDF" }).click()
      const dialog = page.getByRole("dialog")
      const download = page.waitForEvent("download")
      await dialog.getByRole("link", { name: bm ? "Muat turun PDF" : "Download PDF" }).click()
      const file = await download
      expect(file.suggestedFilename()).toContain(invoice)
      expect(file.suggestedFilename()).toContain(bm ? "-valid-ms-demo.pdf" : "-valid-en-demo.pdf")
      const pdf = await PDFDocument.load(await readFile((await file.path())!))
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1)
    })
  }

  test(`${language} rehearsal · 03 changing regime restores the original blocker`, async ({ page, request }) => {
    const changeRegime = async (value: "full" | "relaxation") => {
      await page.goto("/menu")
      await page.getByLabel(bm ? "Rejim demo" : "Demo regime").selectOption(value)
      await expect.poll(async () => (await (await request.get("/api/seller")).json()).regime).toBe(value)
    }
    await page.goto("/")
    await page.getByRole("button", { name: language, exact: true }).click()
    await changeRegime("full")
    try {
      await page.goto("/")
      await page.getByRole("radio", { name: bm ? /majlis kahwin/i : /wedding order/i }).check()
      await page.getByRole("button", { name: bm ? /Cipta draf/ : /Create draft/ }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^INV-/)
      const review = page.url()
      for (const regime of ["full", "relaxation", "full"] as const) {
        await changeRegime(regime)
        await page.goto(review)
        const reason = regime === "full"
          ? (bm ? /Rejim penuh demo memerlukan pengenalan pembeli/ : /full demo regime requires buyer identification/)
          : (bm ? /Pesanan ini layak untuk penyatuan/ : /order is eligible for consolidation/)
        const row = page.locator(".row").filter({has: page.getByText(reason)})
        await expect(row).toBeVisible()
        await row.getByText(bm ? "Butiran semakan" : "Check details", {exact:true}).click()
        await expect(page.getByText(regime === "full" ? /OVER_10K_INDIVIDUAL/ : /CONSOLIDATION_ALLOWED/).first()).toBeVisible()
        await expect(page.getByRole("button", { name: bm ? "Hantar demo" : "Submit demo" })).toHaveCount(0)
      }
    } finally {
      await changeRegime("full")
    }
  })
}
