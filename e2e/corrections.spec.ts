import { expect, test } from "@playwright/test"
test("04 requires explicit approval for RM255 and separate checks for quantity and buyer type", async ({
  page,
  request,
}) => {
  await page.goto("/")
  await page.getByRole("radio", { name: /Handwritten receipt/ }).check()
  await page.getByRole("button", { name: /Create draft/ }).click()
  const amountWarning = page.locator('.check-issue[data-severity="error"]').filter({hasText: "RM255.00"}),
    amounts = amountWarning.getByRole("button", { name: "Review amounts" }),
    dlg = page.getByRole("dialog")
  await expect(amounts).toBeVisible()
  const id = page.url().split("/").pop()!,
    get = async () => await (await request.get("/api/drafts/" + id)).json()
  expect((await get()).draft.totals.total).toBe(26500)
  await page.getByText("View original demo receipt").click()
  await expect(page.getByAltText(/Receipt showing/)).toBeVisible()
  await amounts.click()
  await expect(dlg.getByText(/Kuih muih.*RM135.00/)).toBeVisible()
  await expect(dlg.getByText(/Mee goreng.*RM120.00/)).toBeVisible()
  await dlg.getByRole("button", { name: "Close", exact: true }).click()
  expect((await get()).revision).toBe(1)
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await page.getByRole("button", { name: "Semak amaun" }).click()
  await dlg.getByRole("button", { name: "Sahkan RM255.00" }).click()
  await expect(page.getByText(/Jumlah asal yang dibaca/)).toContainText(
    "RM265.00",
  )
  expect((await get()).draft.totals.total).toBe(25500)
  await page.reload()
  await expect(page.getByText(/Jumlah asal yang dibaca/)).toContainText(
    "RM265.00",
  )
  await page
    .getByRole("button", {
      name: /Semak nilai yang dibaca · Butiran 2 · Kuantiti/,
    })
    .click()
  await expect(dlg.getByLabel("Butiran 2 · Kuantiti")).toHaveValue("2")
  await dlg.getByRole("button", { name: "Sahkan perubahan" }).click()
  await page
    .getByRole("button", { name: "Semak nilai yang dibaca · Jenis pembeli" })
    .click()
  await expect(
    dlg.getByRole("button", { name: "Sahkan perubahan" }),
  ).toBeDisabled()
  await dlg.getByLabel("Jenis pembeli").selectOption("individual")
  await dlg.getByRole("button", { name: "Sahkan perubahan" }).click()
  await expect(page.getByText("Layak untuk penyatuan sahaja.")).toBeVisible()
  expect((await get()).confirmed).toEqual({
    "lines.1.qty": 2,
    "buyer.type": "individual",
  })
  await expect(page.getByRole("button", { name: "Hantar demo" })).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
test("04 stale total confirmation cannot overwrite another edit", async ({
  page,
  request,
}) => {
  await page.goto("/")
  await page.getByRole("radio", { name: /Handwritten receipt/ }).check()
  await page.getByRole("button", { name: /Create draft/ }).click()
  await page.getByRole("button", { name: "Review amounts" }).click()
  const id = page.url().split("/").pop(),
    url = "/api/drafts/" + id,
    current = await (await request.get(url)).json()
  const saved = await request.put(url, {
    data: {
      revision: current.revision,
      draft: {
        ...current.draft,
        buyer: { ...current.draft.buyer, name: "Updated while reviewing" },
      },
      confirmed: {},
    },
  })
  expect(saved.ok()).toBe(true)
  await page.getByRole("button", { name: "Confirm RM255.00" }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "changed",
  )
  await page.getByRole("button", { name: "Reload current draft" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.locator("form input").first()).toHaveValue(
    "Updated while reviewing",
  )
  expect((await (await request.get(url)).json()).draft.totals.total).toBe(26500)
})
