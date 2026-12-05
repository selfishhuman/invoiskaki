import { expect, test } from "@playwright/test"

test("390px · keyboard capture, ledger search, bilingual review and direct links", async ({
  page,
}) => {
  const failures: string[] = []
  page.on("pageerror", (e) => failures.push(e.message))
  await page.goto("/")
  await page.keyboard.press("Tab")
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("main")).toBeFocused()
  await expect(page.getByRole("button", { name: "Snap order" })).toBeVisible()
  await expect(page.locator('input[capture="environment"]')).toHaveAttribute(
    "accept",
    "image/png,image/jpeg",
  )
  const create = page.getByRole("button", { name: /Create draft/ })
  await expect(
    page.getByRole("radio", { name: /Corporate HR lunch/ }),
  ).toBeChecked()
  await create.focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/review\/[\da-f-]+$/)
  await expect(page.getByText("Ready for the next step.")).toBeVisible()
  await page.getByRole("link", { name: "InvoisKaki", exact: true }).click()
  await page.getByRole("radio", { name: /Ahmad Catering/ }).check()
  await create.click()
  await expect(page.getByText("Ask the company for its TIN.")).toBeVisible()
  const expectedUrl = page.url(),
    ref = await page.getByRole("heading", { level: 1 }).innerText()
  await page.getByRole("link", { name: "All invoices" }).click()
  const search = page.getByRole("searchbox")
  await search.fill("RM 12,400.00")
  await page.getByRole("button", { name: "Needs action" }).click()
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toBeVisible()
  await search.fill("ahmad")
  await page.getByRole("link", { name: new RegExp(ref) }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(expectedUrl)
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await expect(page.getByText("TIN syarikat belum diisi")).toBeVisible()
  await page.getByRole("link", { name: "Semua invois" }).click()
  await expect(search).toHaveValue("ahmad")
  await expect(
    page.getByRole("button", { name: "Perlu tindakan" }),
  ).toHaveAttribute("aria-pressed", "true")
  await search.fill("missing-order")
  await expect(page.getByText(/Tiada padanan/)).toBeVisible()
  for (const nav of ["Invois", "Panduan", "Menu", "Utama"]) {
    await page
      .getByRole("navigation")
      .getByRole("link", { name: nav, exact: true })
      .click()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await page.goto(expectedUrl)
  await expect(page.getByRole("heading", { name: ref })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "BM", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  expect(failures).toEqual([])
})
test("seller setting, request history and manifest work, offline screen is private", async ({
  page,
  request,
  context,
}) => {
  await page.goto("/menu")
  await page.getByLabel("Demo regime").selectOption("relaxation")
  await expect
    .poll(async () => (await (await request.get("/api/seller")).json()).regime)
    .toBe("relaxation")
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Rules" })
    .click()
  await expect(page.getByLabel("Demo regime")).toHaveValue("relaxation")
  await page.getByLabel("Demo regime").selectOption("full")
  await page.getByRole("navigation").getByRole("link", { name: "Menu" }).click()
  await expect(
    page.getByRole("status").filter({ hasText: /\d+ requests/ }),
  ).toBeVisible()
  const manifest = await (await request.get("/manifest.webmanifest")).json()
  expect(manifest.display).toBe("standalone")
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src)
    expect(response.status()).toBe(200)
    expect(response.headers()["content-type"]).toContain("image/png")
  }
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(
    page.getByText("Demo server unavailable. Reconnect and reload."),
  ).toBeVisible()
  expect(await page.evaluate(() => caches.keys())).toEqual([])
})
test("unavailable ledger offers a working retry", async ({ page }) => {
  await page.route("**/api/drafts", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "UNAVAILABLE", message: "Unavailable" },
      }),
    }),
  )
  await page.goto("/invoices")
  await expect(page.getByText(/Could not load data/)).toBeVisible()
  await page.unroute("**/api/drafts")
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByText(/Could not load data/)).toHaveCount(0)
  await expect(page.locator(".ledger [role=status]")).toContainText("invoice")
})

test("returning from review restores a scrolled ledger and keeps same-amount buyers separate", async ({
  page,
  request,
}) => {
  const catalog = await (await request.get("/api/fixtures")).json()
  for (let i = 0; i < 12; i++) {
    const f = catalog[i % 2 === 0 ? 2 : 5]
    expect(
      (
        await request.post("/api/drafts", {
          data: { draft: f.draft, derivedFields: f.derivedFields },
        })
      ).status(),
    ).toBe(201)
  }
  await page.goto("/invoices")
  await page.getByRole("searchbox").fill("RM12,400.00")
  const card = page.locator(".invoice-row").last()
  await card.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(200)
  const target = await card.getAttribute("href")
  await card.click()
  await expect(page).toHaveURL(new RegExp(target + "$"))
  await page.getByRole("link", { name: "All invoices" }).click()
  await expect(page.getByRole("searchbox")).toHaveValue("RM12,400.00")
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => scrollY)) - before))
    .toBeLessThan(6)
})
