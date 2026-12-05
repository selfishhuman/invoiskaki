import { test, expect } from "@playwright/test"
test("01 seller sees pending before mock valid, with a locked record and no external filing", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: /Create draft/ }).click()
  const send = page.getByRole("button", { name: "Submit demo" })
  await expect(send).toBeEnabled()
  const name = page.locator("form input").first(),
    initial = await name.inputValue()
  await name.fill(initial + " edit")
  await expect(send).toBeDisabled()
  await name.fill(initial)
  const ref = await page.getByRole("heading", { level: 1 }).innerText()
  await send.click()
  await expect(
    page.getByRole("heading", { name: "Submitted · Awaiting simulator" }),
  ).toBeVisible()
  await expect(page.getByRole("heading", { name: "Mock valid" })).toBeVisible({
    timeout: 12000,
  })
  await expect(name).toBeDisabled()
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
