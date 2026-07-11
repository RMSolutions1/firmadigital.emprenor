import { randomBytes } from "node:crypto"

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // sin caracteres ambiguos

function randomGroup(len: number) {
  const bytes = randomBytes(len)
  let out = ""
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length]
  return out
}

/** Código público de verificación, ej: EMP-4KD9-7XZ2-Q8MW */
export function generateCode() {
  return `EMP-${randomGroup(4)}-${randomGroup(4)}-${randomGroup(4)}`
}

/** ID interno de verificación, ej: 7XZ2-Q8MW */
export function generateVerifId() {
  return `${randomGroup(4)}-${randomGroup(4)}`
}

/** Fecha legible con zona horaria de Argentina. */
export function formatSignatureDate(date: Date, timeZone = "America/Argentina/Buenos_Aires") {
  const fmt = new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone,
    timeZoneName: "shortOffset",
  })
  return fmt.format(date)
}

export const SIGNING_TIMEZONE = "America/Argentina/Buenos_Aires"
