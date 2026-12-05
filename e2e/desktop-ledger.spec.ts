import { expect, test } from "@playwright/test"

test.use({ viewport: { width: 1366, height: 900 } })

test("desktop ledger restores the invoice, search, filter and scroll after review", async ({ page, request }) => {
  const catalog = await (await request.get("/api/fixtures")).json()
  const sample = catalog.find((item: { id: string }) => item.id === "06-ahmad-tin-only")
  const buyerName = "Ledger return " + crypto.randomUUID()
  const draft = { ...sample.draft, buyer: { ...sample.draft.buyer, name: buyerName } }
  for (let i = 0; i < 18; i++) {
    const response = await request.post("/api/drafts", {
      data: { draft, derivedFields: sample.derivedFields },
    })
    expect(response.status()).toBe(201)
  }

  await page.goto("/invoices")
  const search = page.getByRole("searchbox")
  const filter = page.getByRole("button", { name: "Needs action" })
  await search.fill(buyerName)
  await filter.click()
  const rows = page.locator(".invoice-row")
  await expect(rows).toHaveCount(18)
  const list = page.getByRole("region", { name: "Invoice list" })
  const details = page.getByRole("region", { name: "Selected invoice" })
  const pageOffset = await page.evaluate(() => window.scrollY)
  const searchTop = (await search.boundingBox())!.y
  const listHeight = (await list.boundingBox())!.height
  for (const index of [17, 9]) {
    const row = rows.nth(index)
    const target = await row.getAttribute("href")
    expect(target).toBeTruthy()
    const invoiceNo = (await row.innerText()).match(/INV-\d+-\d+/)![0]
    await row.click()
    await expect(details).toContainText(invoiceNo)
    await expect(page).toHaveURL(/\/invoices$/)
    expect(await page.evaluate(() => window.scrollY)).toBe(pageOffset)
    expect((await search.boundingBox())!.y).toBe(searchTop)
    expect((await list.boundingBox())!.height).toBe(listHeight)
    const open = page.getByRole("link", { name: "Open invoice" })
    await expect(open).toHaveAttribute("href", target!)
    // Move after selection to check that opening the editor saves our latest position.
    await list.evaluate(el => el.scrollBy(0, -80))
    const offset = await list.evaluate(el => el.scrollTop)
    expect(offset).toBeGreaterThan(200)
    await expect(open).toBeInViewport()
    await open.click()
    await expect(page).toHaveURL(new RegExp(target + "$"))
    await page.getByRole("link", { name: "All invoices" }).click()
    await expect(search).toHaveValue(buyerName)
    await expect(filter).toHaveAttribute("aria-pressed", "true")
    await expect(page.locator(".invoice-row[aria-current=true]")).toHaveAttribute("href", target!)
    await expect(open).toHaveAttribute("href", target!)
    await expect.poll(async () => Math.abs(await list.evaluate(el => el.scrollTop) - offset)).toBeLessThan(6)
  }
})
