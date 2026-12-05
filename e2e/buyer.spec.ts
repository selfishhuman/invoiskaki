import { test, expect } from "@playwright/test"
// A trace would contain the single-use link. Keep buyer evidence out of artifacts.
test.use({ trace: "off", screenshot: "off", video: "off" })
test("06 seller and isolated buyer complete a TIN-only request through the buyer-only listener", async ({
  page,
  browser,
  request,
}) => {
  await page.goto("/")
  await page.getByRole("radio", { name: /Ahmad Catering/ }).check()
  await page.getByRole("button", { name: /Create draft/ }).click()
  await page.locator(".buyer-request > summary").click()
  await page.getByRole("button", { name: "Generate link" }).click()
  const link = page.getByLabel("Buyer link")
  await expect(link).toBeVisible()
  const url = await link.inputValue()
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  try {
    const buyer = await ctx.newPage()
    await buyer.goto(url)
    await expect(buyer.getByText("RM12,400.00")).toBeVisible()
    await expect(buyer.getByRole("textbox")).toHaveCount(1)
    await expect(
      buyer.getByRole("navigation", { name: "Main navigation" }),
    ).toHaveCount(0)
    await buyer.getByRole("link", { name: "BM" }).click()
    const tin = buyer.getByRole("textbox", { name: "TIN syarikat" })
    await buyer.emulateMedia({ colorScheme: "light" })
    await tin.focus()
    await expect(tin).toHaveCSS("outline-style", "none")
    await expect(tin).toHaveCSS("border-top-width", "3px")
    await expect(tin).toHaveCSS("border-top-color", "rgb(22, 116, 174)")
    await tin.fill("C12")
    await expect(tin).toHaveCSS("border-top-color", "rgb(163, 39, 32)")
    await expect(buyer.getByText("Semak format", { exact: true })).toBeVisible()
    await tin.fill("C20000001111")
    await expect(tin).toBeFocused()
    await expect(tin).toHaveCSS("outline-style", "none")
    await expect(tin).toHaveCSS("border-top-color", "rgb(33, 100, 55)")
    await expect(buyer.getByText("✓ Format betul")).toBeVisible()
    await buyer.emulateMedia({ colorScheme: "dark" })
    await expect(tin).toHaveCSS("border-top-color", "rgb(161, 221, 186)")
    await tin.fill("C12")
    await expect(buyer.getByText("Semak format", { exact: true })).toHaveCSS("color", "rgb(255, 185, 173)")
    await tin.fill("C20000001111")
    await buyer.getByRole("button", { name: "Hantar maklumat" }).click()
    await expect(buyer.getByRole("checkbox")).not.toBeChecked()
    await expect(buyer.getByRole("textbox")).toBeVisible()
    await buyer.getByRole("checkbox").check()
    await buyer.getByRole("button", { name: "Hantar maklumat" }).click()
    await expect(
      buyer.getByRole("heading", { name: "Maklumat diterima" }),
    ).toBeVisible()
    await expect(page.getByText("Ready for the next step.")).toBeVisible({
      timeout: 12000,
    })
    await expect(link).toHaveCount(0)
    const noReuse = await buyer.goto(url)
    expect(noReuse?.status()).toBe(410)
    await expect(buyer.getByText("RM12,400.00")).toHaveCount(0)
    const gateway = new URL(url).origin
    expect((await request.get(gateway + "/api/seller")).status()).toBe(404)
    expect((await request.get(gateway + "/api/drafts")).status()).toBe(404)
    await page.getByRole("button", { name: "Submit demo" }).click()
    await expect(
      page.getByRole("heading", { name: "Submitted · Awaiting simulator" }),
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible(
      { timeout: 12000 },
    )
    await page.goto("/menu")
    await expect(page.getByText("completed · TIN").first()).toBeVisible()
  } finally {
    await ctx.close()
  }
})
