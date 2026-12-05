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
  test(`request issued in ${initial} keeps its link, expiry and localized share text`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => {
          document.body.dataset.shareMatches = String(
            data.text === document.querySelector(".buyer-preview")?.textContent,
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
      const copy = await panel.locator(".buyer-preview").innerText()
      expect(copy.startsWith(bm ? "Untuk INV-" : "For INV-")).toBe(true)
      expect(copy.includes("BRN")).toBe(initial === "BM")
      expect(copy.includes("TIN")).toBe(true)
      expect(copy.endsWith(original) && await field.inputValue() === original).toBe(true)
      const actions = panel.locator(".buyer-link-actions")
      await checkTarget(actions.getByRole("button", { name: bm ? "Salin pautan" : "Copy link" }))
      await checkTarget(actions.getByRole("button", { name: bm ? "Kongsi mesej" : "Share message" }))
      const clock = new Date(expiresAt).toLocaleTimeString(bm ? "ms-MY" : "en-MY", {
        timeZone: "Asia/Kuala_Lumpur", timeStyle: "short",
      })
      await expect(panel.getByText(bm ? /^Tamat ·/ : /^Expires ·/)).toContainText(clock)
      await page.evaluate(() => { delete document.body.dataset.shareMatches })
      await panel.getByRole("button", { name: bm ? "Kongsi mesej" : "Share message" }).click()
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
    const revoke = page.getByRole("button", { name: "Batalkan pautan" })
    await checkTarget(revoke)
    await revoke.click()
    await expect(revoke).toHaveCount(0)
    expect((await page.request.get(original)).status()).toBe(410)
    const home = page.getByRole("link", { name: "InvoisKaki", exact: true })
    await checkTarget(home)
    await home.focus()
    await home.press("Enter")
    await expect(page).toHaveURL(url => url.pathname === "/")
  })
}
