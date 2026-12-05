import { expect, test } from "@playwright/test"
import { openCapture, pasteFixture } from "./capture"
test("seller corrects a rejected invoice, retries and can still open the original result and PDF", async ({
  page,
  request,
}) => {
  const sample = await (
    await request.post("/api/extract", { data: { fixtureId: "01-happy-path" } })
  ).json()
  // Extra demo buyer ID is malformed, triggering the local simulator's independent identity check.
  sample.draft.buyer.idNo = "check-source"
  const record = await (
    await request.post("/api/drafts", { data: sample })
  ).json()
  await page.goto("/review/" + record.id)
  await page.getByRole("button", { name: "Submit demo" }).click()
  await expect(page.getByRole("heading", { name: "Mock invalid" })).toBeVisible(
    { timeout: 12000 },
  )
  const rejected = await (await request.get("/api/drafts/" + record.id)).json()
  await page.getByRole("button", { name: "Correct rejected invoice" }).click()
  await page.getByRole("button", { name: "Retry demo submission" }).click()
  await expect(
    page.getByRole("alert").filter({ hasText: /data is unchanged/ }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Edit invoice details" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Field", exact: true }).selectOption("buyer.idNo")
  await dialog.getByLabel("Buyer ID", { exact: true }).fill("")
  await dialog.getByRole("button", { name: "Save field" }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole("button", { name: "Retry demo submission" }).click()
  await expect(
    page.getByRole("heading", { name: "Submitted · Awaiting simulator" }),
  ).toBeVisible()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({
    timeout: 12000,
  })
  await page.reload()
  await page.getByRole("link", { name: /View original result/ }).click()
  await expect(
    page.getByRole("heading", { name: "Original rejected result" }),
  ).toBeVisible()
  await expect(
    page.getByText(rejected.snapshot.uuid, { exact: false }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Preview saved PDF" }).click()
  await expect(
    dialog.getByText("Mock invalid", { exact: true }).first(),
  ).toBeVisible()
  await expect(
    dialog.getByText("PARTY_IDENTITY", { exact: true }),
  ).toBeVisible()
  await dialog.getByRole("button", { name: "Close", exact: true }).click()
  await page.getByRole("link", { name: "Back to current invoice" }).click()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible()
})
test("an intake rejection is visible without reloading and the seller can correct the invoice-specific MSIC in BM", async ({
  page,
  request,
}) => {
  const original = await (await request.get("/api/seller")).json()
  try {
    expect(
      (
        await request.patch("/api/seller", { data: { msic: "demo-invalid" } })
      ).ok(),
    ).toBe(true)
    await page.goto("/")
    await openCapture(page)
    await pasteFixture(page)
    await page.getByRole("button", { name: /Create draft/ }).click()
    await page.getByRole("button", { name: "Submit demo" }).click()
    await expect(
      page.getByRole("heading", { name: "Rejected by simulator at receipt" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "BM", exact: true }).click()
    await page.getByRole("button", { name: "Betulkan invois ditolak" }).click()
    await page.getByRole("button", { name: "Edit butiran invois" }).click()
    const dlg = page.getByRole("dialog")
    await dlg.getByRole("combobox", { name: "Medan", exact: true }).selectOption("supplier.msic")
    await dlg
      .getByLabel("MSIC pembekal (invois ini)", { exact: true })
      .fill(original.msic)
    await dlg.getByRole("button", { name: "Simpan medan" }).click()
    await expect(dlg).toHaveCount(0)
    await page
      .getByRole("button", { name: "Cuba semula penghantaran demo" })
      .click()
    await expect(
      page.getByRole("heading", { name: "Sah dalam simulasi" }),
    ).toBeVisible({ timeout: 12000 })
    expect((await (await request.get("/api/seller")).json()).msic).toBe(
      "demo-invalid",
    )
  } finally {
    await request.patch("/api/seller", { data: { msic: original.msic } })
  }
})
