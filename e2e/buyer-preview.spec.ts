import { expect, test, type Locator } from "@playwright/test"

// Keep the single-use URL out of artifacts and assertion diagnostics.
test.use({ trace: "off", video: "off", screenshot: "off" })

async function checkTarget(link: Locator) {
  await expect(link).toBeVisible()
  const box = await link.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(44)
  expect(box?.width).toBeGreaterThanOrEqual(44)
}

for (const initial of ["EN", "BM"] as const) {
  test(`request issued in ${initial} shares only the original link across language changes`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => {
          document.body.dataset.shareMatches = String(
            !data.text && data.url === document.querySelector<HTMLInputElement>(".buyer-request input")?.value,
          )
        },
      })
    })
    let issued = 0
    page.on("request", r => {
      if (r.method() === "POST" && r.url().endsWith("/buyer-request")) issued++
    })
    await page.goto("/")
    await page.getByRole("radio", {
      name: initial === "EN" ? /Ahmad Catering/ : /New corporate client/,
    }).check()
    await page.getByRole("button", { name: /Create draft/ }).click()
    await page.getByRole("button", { name: initial, exact: true }).click()
    const response = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/buyer-request"))
    await page.getByRole("button", { name: initial === "EN" ? "Ask buyer" : "Minta maklumat" }).click()
    const { expiresAt } = await (await response).json() as { expiresAt: string }
    const panel = page.locator(".buyer-request")
    const field = panel.getByRole("textbox")
    const original = await field.inputValue()
    const review = new URL(page.url()).pathname
    for (const language of [initial, initial === "EN" ? "BM" : "EN", initial]) {
      const bm = language === "BM"
      await page.getByRole("button", { name: language, exact: true }).click()
      expect(await field.inputValue() === original).toBe(true)
      const actions = panel.locator(".buyer-link-actions")
      await checkTarget(actions.getByRole("button", { name: bm ? "Salin pautan" : "Copy link" }))
      await checkTarget(actions.getByRole("button", { name: bm ? "Kongsi pautan" : "Share link" }))
      await expect(panel.getByRole("button", { name: bm ? "Batalkan pautan" : "Revoke link" })).toHaveCount(0)
      const clock = new Date(expiresAt).toLocaleTimeString(bm ? "ms-MY" : "en-MY", {
        timeZone: "Asia/Kuala_Lumpur", timeStyle: "short",
      })
      await expect(panel.getByText(bm ? /^Tamat ·/ : /^Expires ·/)).toContainText(clock)
      await page.evaluate(() => { delete document.body.dataset.shareMatches })
      await panel.getByRole("button", { name: bm ? "Kongsi pautan" : "Share link" }).click()
      await expect(page.locator("body")).toHaveAttribute("data-share-matches", "true")
    }
    expect(issued).toBe(1)
    await page.goto("/menu")
    for (const language of ["EN", "BM"]) {
      await page.getByRole("button", { name: language, exact: true }).click()
      await checkTarget(page.getByRole("link", { name: "InvoisKaki", exact: true }))
      await checkTarget(page.locator(`a[href="${review}"]`))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    const history = page.locator(`a[href="${review}"]`)
    await history.focus()
    await history.press("Enter")
    await expect(page).toHaveURL(url => url.pathname === review)
    const home = page.getByRole("link", { name: "InvoisKaki", exact: true })
    await checkTarget(home)
    await home.focus()
    await home.press("Enter")
    await expect(page).toHaveURL(url => url.pathname === "/")
  })
}
