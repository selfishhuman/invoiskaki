import { expect, test } from "@playwright/test"

for (const [width, height] of [[360,640], [390,844]]) {
  test(`home actions and capture fit a ${width}px phone in both languages`, async ({page}, info) => {
    await page.setViewportSize({width, height})
    await page.goto("/")
    const home = page.locator(".home-actions")
    for (const bm of [false,true]) {
      await page.getByRole("button",{name:bm?"BM":"EN",exact:true}).click()
      for (const control of [home.getByRole("link",{name:bm?/Perlu tindakan/:/Needs action/}),
        home.getByRole("link",{name:bm?/Lihat & edit draf/:/View & Edit Drafts/}),
        home.locator("summary"),home.locator(".home-capture")]) {
        const box = await control.boundingBox()
        expect(box!.height).toBeGreaterThanOrEqual(44)
        expect(box!.y).toBeGreaterThanOrEqual(0)
        const usableBottom = (await page.locator(".appnav").boundingBox())!.y
        expect(box!.y + box!.height).toBeLessThanOrEqual(usableBottom)
      }
      expect(await page.evaluate(()=>scrollY===0 && document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      if (!bm && width===390) await page.screenshot({path:info.outputPath("home-390.png")})
    }
    await home.locator(".home-capture").click()
    await expect(page.getByRole("button",{name:"Ambil gambar pesanan"})).toBeInViewport()
  })
}

test("home shortcuts open matching invoices and pending requests",async({page})=>{
  await page.goto("/")
  await page.getByRole("radio",{name:/Ahmad Catering/}).check()
  await page.getByRole("button",{name:"Create draft"}).click()
  const buyerLink = page.locator(".buyer-request")
  await buyerLink.locator("summary").click()
  await buyerLink.getByRole("button",{name:"Generate link",exact:true}).click()
  await expect(buyerLink.getByRole("textbox",{name:"Buyer link",exact:true})).toBeVisible()
  const review=new URL(page.url()).pathname
  await page.goto("/")
  for(const [shortcut,filter] of [[/Needs action/,"Needs action"],[/View & Edit Drafts/,"Drafts"]] as const){
    await page.locator(".home-actions").getByRole("link",{name:shortcut}).click()
    await expect(page.getByRole("button",{name:filter,exact:true})).toHaveAttribute("aria-pressed","true")
    await expect(page.locator(`a.invoice-row[href="${review}"]`)).toBeVisible()
    await page.goto("/")
  }
  const pending=page.locator(".pending-orders")
  await pending.locator("summary").click()
  const link=pending.locator(`a[href="${review}"]`)
  await expect(link).toContainText("TIN")
  await link.click()
  await expect(page).toHaveURL(url=>url.pathname===review)
})
