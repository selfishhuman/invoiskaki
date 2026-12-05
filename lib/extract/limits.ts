export const TEXT_BYTES = 64 * 1024
export const IMAGE_BYTES = 4 * 1024 * 1024
export const JSON_BYTES = TEXT_BYTES * 6 + 1024 // UTF-8 JSON may escape each character.
export const MULTIPART_BYTES = IMAGE_BYTES + 64 * 1024
export const IMAGE_TYPES = ["image/png", "image/jpeg"]
