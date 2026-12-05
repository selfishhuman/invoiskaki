// Navigation fallback only. Never cache buyer details, pages, API responses or tokens.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET")
    return
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InvoisKaki</title><main><h1>InvoisKaki</h1><p>Demo server unavailable. Reconnect and reload.</p><p lang="ms">Pelayan demo tidak tersedia. Sambung semula dan muat semula.</p></main></html>',
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  )
})
