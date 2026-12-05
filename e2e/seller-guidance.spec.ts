import { test, expect } from "@playwright/test"

test("seller can act on eight distinct checks in English and BM without duplicated AI guidance", async ({page, request}) => {
  const created = await request.post("/api/drafts", {data: {draft: {
    source: "whatsapp", buyer: {type: "unknown"},
    lines: [{description: "pandan buns", qty: 7, unitPrice: 340}],
    totals: {subtotal: 2380, total: 2380, currency: "MYR"}, issueDate: new Date().toISOString(),
    confidence: {"lines.0.description": 0.6, "lines.0.qty": 0.6, "lines.0.unitPrice": 0.6, "totals.total": 0.6}
  }}})
  expect(created.ok()).toBe(true)
  const draft = await created.json()
  await page.route("**/api/capture-mode", route => route.fulfill({json:{live:true}}))
  let template = false
  await page.route("**/api/explain", async route => {
    const input = route.request().postDataJSON()
    const response = await request.post("/api/explain",{data:input})
    const body = await response.json()
    await route.fulfill({json:{...body, mode: template ? "template" : "live"}})
  })
  await page.goto("/review/" + draft.id)
  for (const bm of [false,true]) {
    if (bm) await page.getByRole("button",{name:"BM",exact:true}).click()
    const details = page.getByText(bm ? "Butiran semakan" : "Check details",{exact:true})
    await expect(details).toHaveCount(8)
    for (const fragment of bm
      ? ["Siapa yang membuat pesanan?", "Invois ini atas nama siapa?", "sekotak", "tiada cukai dikenakan"]
      : ["Who placed the order?", "Whose name belongs on the invoice?", "piece, box", "no tax was charged"])
      await expect(page.getByText(fragment,{exact:false})).toBeVisible()
    for (const v of ["pandan buns","7","RM3.40","RM23.80"])
      await expect(page.getByText((bm ? "Nilai dalam draf" : "Value in draft") + " · " + v,{exact:true})).toBeVisible()
    await details.first().click()
    await expect(page.getByText(/buyer.type · MISSING_REQUIRED_FIELD/)).toBeVisible()
    await details.first().click()
    const ai = page.getByRole("button",{name:bm ? "Terangkan semakan dengan OpenAI" : "Explain checks with OpenAI"})
    template = bm
    await ai.click()
    await expect(page.getByText(bm ? "Panduan luar talian digunakan." : "OpenAI guidance is shown below.")).toBeVisible()
    await expect(details).toHaveCount(8)
    await expect(page.getByText(bm ? "Invois ini atas nama siapa?" : "Whose name belongs on the invoice?",{exact:false})).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  const final = await (await request.get("/api/drafts/" + draft.id)).json()
  expect(final.revision).toBe(draft.revision)
  expect(final.confirmed).toEqual(draft.confirmed)
})
