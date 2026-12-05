import { z } from "zod"
import { AppError } from "../errors"
import { deadline, liveEnabled, post, unavailableAI } from "./provider"
import { extractLive } from "./live"
import { TEXT_BYTES } from "./limits"
export async function extractAudio(file: File) {
  if (!liveEnabled()) throw unavailableAI()
  const buf = Buffer.from(await file.arrayBuffer())
  const at = (s: string, n = 0) => buf.toString("ascii", n, n + s.length) === s
  const ext = at("OggS")
    ? "ogg"
    : at("RIFF") && at("WAVE", 8)
      ? "wav"
      : at("ftyp", 4)
        ? "m4a"
        : buf.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))
          ? "webm"
          : at("ID3") || (buf[0] === 255 && (buf[1] & 224) === 224)
            ? "mp3"
            : undefined
  if (!ext)
    throw new AppError(
      415,
      "UNSUPPORTED_MEDIA",
      "Choose an OGG, M4A, MP3, WAV or WebM voice note.",
    )
  const data = new FormData()
  data.set(
    "file",
    new Blob([new Uint8Array(buf)], {
      type: {
        ogg: "audio/ogg",
        wav: "audio/wav",
        m4a: "audio/mp4",
        mp3: "audio/mpeg",
        webm: "audio/webm",
      }[ext],
    }),
    "note." + ext,
  )
  data.set("model", process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-transcribe")
  const signal = deadline()
  const result = z
    .object({ text: z.string().trim().min(1) })
    .safeParse(await post("audio/transcriptions", data, signal))
  if (!result.success || Buffer.byteLength(result.data.text) > TEXT_BYTES)
    throw unavailableAI()
  return extractLive({ kind: "voice", text: result.data.text }, signal)
}
