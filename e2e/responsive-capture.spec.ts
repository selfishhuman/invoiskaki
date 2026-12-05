import { expect, test } from "@playwright/test"

test("capture previews the selected fixture and creates that order", async ({ page }) => {
  await page.goto("/")
  const preview = page.getByRole("region", { name: "Source preview" })
  await expect(page.getByRole("radio", { name: /Corporate HR lunch/ })).toBeChecked()
  await expect(preview.getByRole("heading", { name: "Corporate HR lunch order" })).toBeVisible()
  await expect(preview).toContainText("01-happy-path.txt")
  await expect(preview.getByRole("img")).toHaveCount(0)

  await page.getByRole("radio", { name: /Handwritten receipt/ }).check()
  await expect(preview.getByRole("img")).toBeVisible()
  await expect(preview).toContainText("04-handwritten-receipt.png")
  await page.getByRole("radio", { name: /Ahmad Catering/ }).check()
  await expect(preview).toContainText("06-ahmad-tin-only.txt")
  await expect(preview.getByRole("img")).toHaveCount(0)
  await page.getByRole("button", { name: "Create draft" }).click()
  await expect(page.getByText("Ask the company for its TIN.")).toBeVisible()
  await expect(page.locator(".review-summary-strip")).toContainText("RM12,400.00")
})

test("phone review keeps controls reachable and puts checks before the document", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  for (const language of ["BM", "EN"]) {
    const toggle = page.getByRole("button", { name: language, exact: true })
    const box = await toggle.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
    await toggle.click()
  }
  await page.getByRole("button", { name: "Use sample receipt" }).click()
  await expect(page.getByRole("link", { name: "All invoices" })).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden()
  const checks = page.locator("#review-checks")
  await expect(checks.getByRole("button", { name: "Review amounts" })).toBeVisible()
  const checksBox = await checks.boundingBox()
  const formBox = await page.locator(".review-document").boundingBox()
  expect(checksBox!.y + checksBox!.height).toBeLessThanOrEqual(formBox!.y + 1)
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible()
})
