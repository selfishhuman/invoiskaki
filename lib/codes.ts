import classes from "@/prep-data/classification-codes.json"
import taxes from "@/prep-data/tax-types.json"
import states from "@/prep-data/state-codes.json"
import units from "@/prep-data/unit-types.json"

export const classificationCodes = new Set(classes.map((x) => x.code))
export const taxCodes = new Set(taxes.map((x) => x.code))
export const stateCodes = new Set(states.map((x) => x.code))
export function stateCodeFor(name: string) {
  return states.find(
    (x) =>
      x.code === name.trim() ||
      x.state.toLowerCase() === name.trim().toLowerCase(),
  )?.code
}
export function unitCodeFor(unit: string) {
  // TODO(lead) verify the demo unit fallback before real UBL generation.
  const key = unit.trim().toLowerCase()
  return (
    units.find((x) =>
      [x.code.toLowerCase(), x.name.toLowerCase()].includes(key),
    )?.code ?? "C62"
  )
}
