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
    const toggle = page.locator(".buyer-request > summary")
    await expect(toggle).toContainText(initial === "EN" ? "Request buyer details" : "Minta maklumat pembeli")
    await expect(toggle.getByText(initial === "EN" ? "Show" : "Tunjuk", {exact:true})).toBeVisible()
    await toggle.click()
    const expiryText = page.locator(".buyer-request").getByText(/Link expires at|Pautan tamat/)
    const earlierLink = page.locator(".buyer-request").getByText(/An earlier link|Pautan sebelum ini/)
    await expect(expiryText).toHaveCount(0)
    await expect(earlierLink).toHaveCount(0)
    await expect(toggle.getByText(initial === "EN" ? "Hide" : "Sembunyi", {exact:true})).toBeVisible()
    await expect(page.getByRole("button", {name: /Replace link|Gantikan pautan/})).toHaveCount(0)
    await page.getByRole("button", { name: initial === "EN" ? "Generate link" : "Jana pautan" }).click()
    const { expiresAt } = await (await response).json() as { expiresAt: string }
    const panel = page.locator(".buyer-request")
    const field = panel.getByRole("textbox")
    const original = await field.inputValue()
    await toggle.press("Space")
    await expect(field).toBeHidden()
    await expect(panel.getByRole("button", {name: /Replace link|Gantikan pautan/})).toBeHidden()
    await toggle.press("Enter")
    expect(await field.inputValue() === original).toBe(true)
    const review = new URL(page.url()).pathname
    for (const language of [initial, initial === "EN" ? "BM" : "EN", initial]) {
      const bm = language === "BM"
      await page.getByRole("button", { name: language, exact: true }).click()
      expect(await field.inputValue() === original).toBe(true)
      const actions = panel.locator(".buyer-link-actions")
      await checkTarget(panel.locator(".buyer-link-heading").getByRole("button", {
        name: bm ? "Gantikan pautan" : "Replace link",
      }))
      await checkTarget(actions.getByRole("button", { name: bm ? "Salin pautan" : "Copy link" }))
      await checkTarget(actions.getByRole("button", { name: bm ? "Kongsi pautan" : "Share link" }))
      await expect(panel.getByRole("button", { name: bm ? "Batalkan pautan" : "Revoke link" })).toHaveCount(0)
      const clock = new Date(expiresAt).toLocaleTimeString(bm ? "ms-MY" : "en-MY", {
        timeZone: "Asia/Kuala_Lumpur", timeStyle: "short",
      })
      await expect(expiryText).toContainText(clock)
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
    const generate = panel.getByRole("button", { name: "Jana pautan" })
    await expect(generate).toBeHidden()
    await toggle.click()
    await expect(panel.getByRole("button", {name: "Gantikan pautan"})).toHaveCount(0)
    await checkTarget(generate)
    await expect(earlierLink).toBeVisible()
    await expect(expiryText).toHaveCount(0)
    await generate.click()
    await expect(field).toBeVisible()
    await expect(expiryText).toBeVisible()
    expect((await page.request.get(original)).status()).toBe(410)
    await expect(panel.locator(".buyer-preview")).toHaveCount(0)
    const home = page.getByRole("link", { name: "InvoisKaki", exact: true })
    await checkTarget(home)
    await home.focus()
    await home.press("Enter")
    await expect(page).toHaveURL(url => url.pathname === "/")
  })
}
