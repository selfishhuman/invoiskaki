import { readFile } from "node:fs/promises"
import type { Page } from "@playwright/test"

export function captureTrigger(page: Page) {
  return page.getByRole("button", { name: /new invoice from chat or receipt/i })
}

export async function openCapture(page: Page) {
  await captureTrigger(page).click()
}

export async function pasteFixture(page: Page, id = "01-happy-path") {
  const capture = page.getByRole("dialog", { name: "Capture an order" })
  await capture.getByRole("textbox", { name: "Order text" }).fill(
    await readFile("fixtures/" + id + ".txt", "utf8"),
  )
}

export async function uploadFixtureReceipt(page: Page) {
  const capture = page.getByRole("dialog", { name: "Capture an order" })
  await capture.getByRole("button", { name: "Receipt image" }).click()
  await capture.getByLabel("Choose a PNG or JPEG").setInputFiles("fixtures/04-handwritten-receipt.png")
}
