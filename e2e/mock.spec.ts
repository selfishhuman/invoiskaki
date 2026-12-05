import { test, expect } from "@playwright/test"
import { openCapture, pasteFixture } from "./capture"
test("01 seller sees pending before mock valid, with a locked record and no external filing", async ({
  page,
}) => {
  await page.goto("/")
  await openCapture(page)
  await pasteFixture(page)
  await page.getByRole("button", { name: /Create draft/ }).click()
  const send = page.getByRole("button", { name: "Submit demo" })
  await expect(send).toBeEnabled()
  const edit = page.getByRole("button", { name: "Edit invoice details" })
  await edit.click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Field", exact: true }).selectOption("buyer.name")
  await dialog.getByRole("textbox", { name: "Buyer name" }).fill("Unsaved edit")
  await expect(send).toBeDisabled()
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(send).toBeEnabled()
  const ref = await page.getByRole("heading", { level: 1 }).innerText()
  await send.click()
  await expect(
    page.getByRole("heading", { name: "Submitted · Awaiting simulator" }),
  ).toBeVisible()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({
    timeout: 12000,
  })
  await expect(edit).toHaveCount(0)
  await page.getByRole("button", { name: "BM", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Sah dalam simulasi" }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole("heading", { name: "Sah dalam simulasi" }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Semua invois" }).click()
  await page.getByRole("button", { name: "Sah", exact: true }).click()
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toBeVisible()
})
