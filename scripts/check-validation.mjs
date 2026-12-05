// Exercise the running local server without creating drafts or changing the saved profile.
import assert from "node:assert/strict"
const base = new URL(process.argv[2] || "http://127.0.0.1:3000")
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
  throw Error("Use a loopback demo server")
async function call(path, data) {
  const r = await fetch(
    new URL("/api/" + path, base),
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  )
  assert.equal(r.status, 200, path + " returned " + r.status)
  return r.json()
}
const [fixtures, seller] = await Promise.all([call("fixtures"), call("seller")])
async function check(id, regime = "full") {
  const sample = fixtures.find((f) => f.id.startsWith(id + "-"))
  assert.ok(sample, "Missing fixture " + id)
  return call("validate", {
    seller: { ...seller, regime, sstRegistered: false },
    draft: { ...sample.draft, issueDate: new Date().toISOString() },
  })
}
for (const [id, regime, route, ready, fields] of [
  ["01", "full", "individual", true, []],
  ["02", "full", "individual", false, ["buyer.tin", "buyer.brn"]],
  ["03", "full", "individual", false, []],
  ["03", "relaxation", "consolidation", false, []],
  ["04", "full", "undecided", false, []],
  ["05", "full", "consolidation", false, []],
  ["06", "full", "individual", false, ["buyer.tin"]],
]) {
  const result = await check(id, regime)
  assert.equal(result.route, route)
  assert.equal(result.ready, ready)
  assert.deepEqual(result.requestFields, fields)
  if (id === "03")
    assert.ok(
      result.issues.some(
        (x) =>
          x.code ===
          (regime === "full" ? "OVER_10K_INDIVIDUAL" : "CONSOLIDATION_ALLOWED"),
      ),
    )
  if (id === "04")
    assert.ok(
      result.issues.some(
        (x) =>
          x.code === "TOTAL_MISMATCH" &&
          x.fix?.set.some(
            (c) => c.path === "totals.total" && c.value === 25500,
          ),
      ),
    )
  console.log(
    id,
    regime,
    route,
    ready ? "ready" : "not ready",
    result.issues.map((i) => i.code).join(", "),
  )
}
