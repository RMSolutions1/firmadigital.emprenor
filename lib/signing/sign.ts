import "server-only"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib"
import { SUBFILTER_ETSI_CADES_DETACHED } from "@signpdf/utils"
import { P12Signer } from "@signpdf/signer-p12"
import signpdfPkg from "@signpdf/signpdf"

// @signpdf/signpdf es CJS y expone la instancia como `default`.
const signpdf = (signpdfPkg as any).default ?? signpdfPkg
import QRCode from "qrcode"
import { createHash } from "node:crypto"
import { getOrCreateCert, CERT_PASSPHRASE } from "./certificate"

const BLUE = rgb(0.18, 0.16, 0.42)
const BLACK = rgb(0.1, 0.1, 0.12)
const GRAY = rgb(0.45, 0.45, 0.5)
const HAIRLINE = rgb(0.82, 0.82, 0.88)
const TINT = rgb(0.96, 0.96, 0.99)

const BAND_H = 74

export type SignerData = {
  nombre: string
  apellido: string
  dni: string
  matricula?: string
  cargo?: string
  organizacion: string
}

export type SignInput = {
  pdfBytes: Buffer
  signer: SignerData
  logoPng: Buffer
  code: string
  verifId: string
  verifyUrl: string
  date: string // fecha legible con zona horaria
  reason: string
}

export type SignResult = {
  signedPdf: Buffer
  originalHash: string
  signedHash: string
  pageCount: number
  algorithm: string
  certSubject: string
  certFingerprint: string
}

function sha256Hex(buf: Buffer) {
  return createHash("sha256").update(buf).digest("hex")
}

async function drawFooterSeal(
  page: PDFPage,
  o: {
    fontBold: PDFFont
    font: PDFFont
    logo: any
    qr: any
    signer: SignerData
    date: string
    code: string
    verifId: string
    pageLabel: string
    verifyLabel: string
  },
) {
  const { fontBold, font, logo, qr, signer, date, code, verifId, pageLabel, verifyLabel } = o
  const pageW = page.getWidth()
  const padX = 36
  const top = BAND_H

  // Franja de pie + acento de marca
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: BAND_H, color: TINT })
  page.drawRectangle({ x: 0, y: top - 2, width: pageW, height: 2, color: BLUE })
  page.drawLine({ start: { x: 0, y: top }, end: { x: pageW, y: top }, thickness: 0.75, color: HAIRLINE })

  // QR a la izquierda
  const qrSize = 50
  const qrX = padX
  const qrY = (BAND_H - qrSize) / 2
  page.drawImage(qr, { x: qrX, y: qrY, width: qrSize, height: qrSize })

  // Logo sobre el bloque de texto
  const logoW = 78
  const logoH = logo.height * (logoW / logo.width)
  const col1 = qrX + qrSize + 14
  page.drawImage(logo, { x: col1, y: top - 16 - logoH, width: logoW, height: logoH })

  // Divisor vertical
  const div1 = col1 + 168
  page.drawLine({ start: { x: div1, y: 12 }, end: { x: div1, y: top - 12 }, thickness: 0.75, color: HAIRLINE })

  // Cabecera certificadora
  page.drawText("FIRMADO ELECTRÓNICAMENTE POR", {
    x: col1,
    y: top - 34,
    size: 6,
    font: fontBold,
    color: BLUE,
    characterSpacing: 0.4,
  })
  page.drawText("Emprenor · Gestión Documental Electrónica", { x: col1, y: top - 45, size: 7.5, font: fontBold, color: BLUE })
  page.drawText(date, { x: col1, y: top - 56, size: 7, font, color: GRAY })
  page.drawText("Firma digital PAdES · SHA-256/RSA", { x: col1, y: top - 66, size: 6.5, font, color: GRAY })

  // Datos del firmante
  const col2 = div1 + 16
  page.drawText(`${signer.nombre} ${signer.apellido}`.trim(), { x: col2, y: top - 18, size: 9.5, font: fontBold, color: BLACK })
  const sub = [signer.cargo?.trim(), signer.organizacion.trim()].filter(Boolean).join(" · ")
  if (sub) page.drawText(sub.slice(0, 64), { x: col2, y: top - 30, size: 7, font, color: rgb(0.25, 0.25, 0.3) })
  const docLine = [`DNI ${signer.dni.trim()}`, signer.matricula?.trim() ? `Mat. ${signer.matricula.trim()}` : ""]
    .filter(Boolean)
    .join("   ·   ")
  page.drawText(docLine, { x: col2, y: top - 42, size: 7, font, color: GRAY })
  page.drawText(`Verificar en: ${verifyLabel}`.trim(), { x: col2, y: top - 54, size: 6.5, font, color: GRAY })
  page.drawText(`Código: ${code}`, { x: col2, y: top - 64, size: 6.5, font: fontBold, color: BLUE })

  // Bloque derecho: ID + paginado
  const rightX = pageW - padX
  const idLabel = "ID DE VERIFICACIÓN"
  const idLabelW = fontBold.widthOfTextAtSize(idLabel, 6)
  page.drawText(idLabel, { x: rightX - idLabelW, y: top - 18, size: 6, font: fontBold, color: GRAY, characterSpacing: 0.4 })
  const idW = fontBold.widthOfTextAtSize(verifId, 8)
  page.drawText(verifId, { x: rightX - idW, y: top - 30, size: 8, font: fontBold, color: BLUE })
  const pl = font.widthOfTextAtSize(pageLabel, 6.5)
  page.drawText(pageLabel, { x: rightX - pl, y: top - 42, size: 6.5, font, color: GRAY })
}

export async function signPdf(input: SignInput): Promise<SignResult> {
  const originalHash = sha256Hex(input.pdfBytes)

  const pdfDoc = await PDFDocument.load(input.pdfBytes)
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const logo = await pdfDoc.embedPng(input.logoPng)

  const qrDataUrl = await QRCode.toDataURL(input.verifyUrl, { margin: 0, width: 200 })
  const qrBytes = Buffer.from(qrDataUrl.split(",")[1], "base64")
  const qr = await pdfDoc.embedPng(qrBytes)

  const verifyLabel = input.verifyUrl.replace(/^https?:\/\//, "")

  const pages = pdfDoc.getPages()
  const total = pages.length
  for (let i = 0; i < total; i++) {
    const page = pages[i]
    const w = page.getWidth()
    const h = page.getHeight()
    // Reservamos banda inferior para NO cubrir el contenido original.
    page.setSize(w, h + BAND_H)
    page.translateContent(0, BAND_H)
    await drawFooterSeal(page, {
      fontBold,
      font,
      logo,
      qr,
      signer: input.signer,
      date: input.date,
      code: input.code,
      verifId: input.verifId,
      pageLabel: `Página ${i + 1} de ${total}`,
      verifyLabel,
    })
  }

  // Placeholder de firma PAdES (invisible; el sello visible ya está dibujado)
  const cert = await getOrCreateCert()
  pdflibAddPlaceholder({
    pdfDoc,
    reason: input.reason,
    contactInfo: "gestiondocumental@emprenor",
    name: `${input.signer.nombre} ${input.signer.apellido}`.trim(),
    location: input.signer.organizacion,
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
  })

  const pdfWithPlaceholder = Buffer.from(await pdfDoc.save())
  const signer = new P12Signer(cert.p12, { passphrase: CERT_PASSPHRASE })
  const signedPdf = await signpdf.sign(pdfWithPlaceholder, signer)

  const signedBuf = Buffer.from(signedPdf)
  return {
    signedPdf: signedBuf,
    originalHash,
    signedHash: sha256Hex(signedBuf),
    pageCount: total,
    algorithm: "PAdES (ETSI.CAdES.detached) · RSA-2048 · SHA-256",
    certSubject: cert.subject,
    certFingerprint: cert.fingerprint,
  }
}
