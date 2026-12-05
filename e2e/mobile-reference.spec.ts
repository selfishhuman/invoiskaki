import { expect, test } from "@playwright/test"
import { openCapture, pasteFixture } from "./capture"
import type { Page } from "@playwright/test"

test.use({ trace: "off", screenshot: "off", video: "off" })

async function fitsViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
}

for (const [width, height] of [[768, 1376], [390, 844]]) {
  test(`seller reference screens at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/welcome")
    await expect(page.getByRole("heading", { name: "InvoisKaki" })).toBeVisible()
    await fitsViewport(page)
    await page.getByRole("link", { name: "Begin" }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole("heading", { name: "LHDN checks and workflows" })).toBeVisible()
    await fitsViewport(page)

    for (const [index, label] of ["Home", "Invoices", "LHDN Rules"].entries()) {
      const tab = page.getByRole("navigation").getByRole("link", { name: label, exact: true })
      await tab.click()
      await expect(tab).toHaveAttribute("aria-current", "page")
      if (index === 2) await expect(page.getByRole("heading", { name: "Single-transaction limit" })).toBeVisible()
      await fitsViewport(page)
    }

    await page.getByRole("link", { name: "Menu", exact: true }).click()
    await expect(page.getByText("Demo Cache Mode")).toBeVisible()
    await fitsViewport(page)
    await page.getByRole("link", { name: /Consolidation Queue/ }).click()
    await expect(page.getByRole("heading", { name: "Consolidation Queue" })).toBeVisible()
    await expect(page.getByText("Total monthly sales")).toBeVisible()
    await fitsViewport(page)

    await page.getByRole("button", { name: /Add daily sales/ }).click()
    const dates = page.getByRole("dialog", { name: "Daily sales" })
    await expect(dates.getByText("Total sales")).toBeVisible()
    await dates.getByRole("button", { name: "Add date" }).click()
    const editor = page.getByRole("dialog", { name: "Sales items" })
    await editor.getByRole("button", { name: /Add item/ }).click()
    await expect(editor.getByLabel("Unit price (RM)")).toBeVisible()
    await fitsViewport(page)
    await editor.getByRole("button", { name: "Back" }).click()
    await dates.getByRole("button", { name: "Close", exact: true }).click()

    for (const [fixture, missing] of [
      ["02-missing-buyer-info", 2],
      ["06-ahmad-tin-only", 1],
      ["01-happy-path", 0],
    ] as const) {
      await page.goto("/")
      await openCapture(page)
      const capture = page.getByRole("dialog", { name: "Capture an order" })
      await expect(capture).toBeVisible()
      await fitsViewport(page)
      await pasteFixture(page, fixture)
      await page.getByRole("button", { name: /Create draft/ }).click()
      await expect(page.getByText("Buyer profile", { exact: true })).toBeVisible()
      await expect(page.locator(".missing-value")).toHaveCount(missing)
      await expect(page.getByRole("button", { name: "Ask buyer" })).toHaveCount(missing ? 1 : 0)
      if (!missing) {
        await expect(page.getByRole("button", { name: "Submit demo" })).toBeEnabled()
        await page.getByRole("button", { name: "Preview saved PDF" }).click()
        const dialog = page.getByRole("dialog")
        await expect(dialog.getByRole("img", { name: "Invoice page 1" })).toBeVisible()
        await expect(dialog.getByRole("link", { name: "Download PDF" })).toBeVisible()
        await dialog.getByRole("button", { name: "Close", exact: true }).click()
      }
      await fitsViewport(page)
    }
  })
}

test("daily sales persist after editing and all saved days enter one monthly invoice", async ({ page, request }) => {
  const sample = await request.post("/api/extract", { data: { fixtureId: "05-manglish-chat" } })
  expect(sample.ok()).toBe(true)
  const draft = await request.post("/api/drafts", { data: await sample.json() })
  expect(draft.ok()).toBe(true)
  const invoice = await draft.json()
  await page.goto("/consolidation")
  await expect(page.getByRole("checkbox")).toHaveCount(0)
  await expect(page.getByText(invoice.invoiceNo, { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: /Add daily sales/ }).click()
  const dates = page.getByRole("dialog", { name: "Daily sales" })
  await dates.getByRole("button", { name: "Add date" }).click()
  const editor = page.getByRole("dialog", { name: "Sales items" })
  await editor.getByRole("button", { name: /Add item/ }).click()
  await editor.getByLabel("Item name").fill("Lunch sets")
  await editor.getByLabel("Quantity").fill("2")
  await editor.getByLabel("Unit price (RM)").fill("12.50")
  await expect(editor.getByText("RM25.00")).toBeVisible()
  await editor.getByRole("button", { name: "Save day" }).click()
  await dates.getByRole("button", { name: /RM25.00/ }).click()
  await expect(editor.getByLabel("Item name")).toHaveValue("Lunch sets")
  await editor.getByLabel("Quantity").fill("3")
  await editor.getByRole("button", { name: "Save day" }).click()
  await expect(dates.getByRole("button", { name: /RM37.50/ })).toBeVisible()
  await dates.getByRole("button", { name: "Close", exact: true }).click()
  const queue = await (await request.get("/api/consolidation")).json()
  const firstOfMonth = queue.today.slice(0, 7) + "-01"
  const hasTwoDays = firstOfMonth !== queue.today
  if (hasTwoDays) {
    const earlier = await request.put("/api/consolidation", {
      data: { date: firstOfMonth, revision: 0, items: [{ name: "Tea", quantity: 1, unitPrice: 250 }] },
    })
    expect(earlier.ok()).toBe(true)
  }
  const monthTotal = hasTwoDays ? "RM40.00" : "RM37.50"
  await page.reload()
  await expect(page.getByText("Total monthly sales").locator("..")).toContainText(monthTotal)
  await expect(page.getByRole("checkbox")).toHaveCount(0)
  await page.getByRole("button", { name: "Submit monthly invoice" }).click()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({ timeout: 15000 })
  await page.getByText("Monthly sales dates").click()
  const datesInInvoice = page.locator("details").filter({ hasText: "Monthly sales dates" })
  await expect(datesInInvoice.getByText(/· RM37.50/)).toBeVisible()
  if (hasTwoDays) await expect(datesInInvoice.getByText(/· RM2.50/)).toBeVisible()
  await page.getByRole("link", { name: "All invoices" }).click()
  await page.getByRole("button", { name: "Consolidated", exact: true }).click()
  await expect(page.getByRole("link", { name: new RegExp("Consolidated invoice.*" + monthTotal) })).toBeVisible()
  await page.goto("/consolidation")
  await expect(page.getByText("A consolidated invoice was submitted for this month.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Submit monthly invoice" })).toHaveCount(0)
  await page.getByRole("button", { name: "View daily sales" }).click()
  await expect(dates.getByRole("button", { name: "Add date" })).toHaveCount(0)
})
