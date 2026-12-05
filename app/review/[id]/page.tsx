import { Review } from "../../review"
import { ArchivedAttempt } from "../../rejected-attempts"
export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ attempt?: string | string[] }>
}) {
  const { id } = await params,
    { attempt } = await searchParams
  return typeof attempt === "string" ? (
    <ArchivedAttempt id={id} revision={attempt} />
  ) : (
    <Review id={id} />
  )
}
