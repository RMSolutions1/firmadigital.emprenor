"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
  type PDFPage,
} from "pdf-lib"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  FileText,
  UploadCloud,
  PenLine,
  Download,
  CheckCircle2,
  Loader2,
  RotateCcw,
} from "lucide-react"

type SignerData = {
  nombre: string
  apellido: string
  dni: string
  matricula: string
  cargo: string
  organizacion: string
}

type PageTarget = "last" | "first" | "all"

const BLUE = rgb(0.18, 0.16, 0.42) // azul/violeta de marca Emprenor
const BLACK = rgb(0.1, 0.1, 0.12)
const GRAY = rgb(0.45, 0.45, 0.5)
const HAIRLINE = rgb(0.82, 0.82, 0.88)
const TINT = rgb(0.96, 0.96, 0.99)

/** Formato de fecha tipo Acrobat: 2026.06.17 22:41:08 -03'00' */
function formatSignatureDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0")
  const offMin = -d.getTimezoneOffset()
  const sign = offMin >= 0 ? "+" : "-"
  const abs = Math.abs(offMin)
  const offset = `${sign}${p(Math.floor(abs / 60))}'${p(abs % 60)}'`
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(
    d.getHours(),
  )}:${p(d.getMinutes())}:${p(d.getSeconds())} ${offset}`
}

function makeVerificationId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"
  let out = ""
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
    if (i === 3 || i === 7) out += "-"
  }
  return out
}

export function DocumentSigner() {
  const [file, setFile] = useState<File | null>(null)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [signedName, setSignedName] = useState<string>("")
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [data, setData] = useState<SignerData>({
    nombre: "",
    apellido: "",
    dni: "",
    matricula: "",
    cargo: "",
    organizacion: "",
  })
  const [pageTarget, setPageTarget] = useState<PageTarget>("all")

  const update = (key: keyof SignerData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setData((d) => ({ ...d, [key]: e.target.value }))

  const formValid =
    data.nombre.trim() &&
    data.apellido.trim() &&
    data.dni.trim() &&
    data.organizacion.trim()

  const onSelectFile = useCallback((f: File | null) => {
    setError(null)
    setSignedUrl(null)
    if (!f) return
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      setError("Por favor subí un archivo PDF válido.")
      return
    }
    setFile(f)
  }, [])

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    onSelectFile(e.dataTransfer.files?.[0] ?? null)
  }

  // Altura de la banda de pie que se reserva en cada hoja para el sello.
  const BAND_H = 60

  /**
   * Dibuja un sello horizontal de certificación dentro de la banda inferior
   * reservada (y ∈ [0, BAND_H]). Como la banda se agrega como espacio en blanco
   * extra al pie de la página, el sello NUNCA cubre el contenido original.
   */
  function drawFooterSeal(
    page: PDFPage,
    opts: {
      fontBold: PDFFont
      font: PDFFont
      logo: any
      date: string
      verifId: string
      pageLabel: string
    },
  ) {
    const { fontBold, font, logo, date, verifId, pageLabel } = opts
    const pageW = page.getWidth()
    const padX = 36
    const top = BAND_H
    const innerW = pageW - padX * 2

    // Fondo claro de la banda + línea/acento superior de marca
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: BAND_H, color: TINT })
    page.drawRectangle({ x: 0, y: top - 2, width: pageW, height: 2, color: BLUE })
    page.drawLine({
      start: { x: 0, y: top },
      end: { x: pageW, y: top },
      thickness: 0.75,
      color: HAIRLINE,
    })

    // --- Logo (alineado a la izquierda, centrado vertical) ---
    const logoW = 80
    const logoH = logo.height * (logoW / logo.width)
    const logoX = padX
    page.drawImage(logo, { x: logoX, y: (BAND_H - logoH) / 2, width: logoW, height: logoH })

    // Divisor vertical después del logo
    const div1 = logoX + logoW + 16
    page.drawLine({
      start: { x: div1, y: 12 },
      end: { x: div1, y: top - 12 },
      thickness: 0.75,
      color: HAIRLINE,
    })

    // --- Columna 1: entidad certificadora + fecha ---
    const col1 = div1 + 16
    page.drawText("FIRMADO ELECTRÓNICAMENTE POR", {
      x: col1,
      y: top - 18,
      size: 6,
      font: fontBold,
      color: BLUE,
      characterSpacing: 0.4,
    })
    page.drawText("Emprenor · Gestión Documental Electrónica", {
      x: col1,
      y: top - 30,
      size: 7.5,
      font: fontBold,
      color: BLUE,
    })
    page.drawText(date, { x: col1, y: top - 41, size: 7.5, font, color: GRAY })

    // --- Columna 2: datos del firmante ---
    const col2 = col1 + 196
    page.drawText(`${data.nombre} ${data.apellido}`.trim(), {
      x: col2,
      y: top - 18,
      size: 9,
      font: fontBold,
      color: BLACK,
    })
    const sub = [data.cargo.trim(), data.organizacion.trim()].filter(Boolean).join(" · ")
    if (sub) page.drawText(sub, { x: col2, y: top - 30, size: 7, font, color: rgb(0.25, 0.25, 0.3) })
    const docLine = [
      `DNI ${data.dni.trim()}`,
      data.matricula.trim() ? `Mat. ${data.matricula.trim()}` : "",
    ]
      .filter(Boolean)
      .join("   ·   ")
    page.drawText(docLine, { x: col2, y: top - 41, size: 7, font, color: GRAY })

    // --- Bloque derecho: ID de verificación + paginado (alineado a la derecha) ---
    const rightX = padX + innerW
    const idLabel = "ID DE VERIFICACIÓN"
    const idText = verifId
    const idLabelW = fontBold.widthOfTextAtSize(idLabel, 6)
    const idTextW = fontBold.widthOfTextAtSize(idText, 8)
    page.drawText(idLabel, {
      x: rightX - idLabelW,
      y: top - 18,
      size: 6,
      font: fontBold,
      color: GRAY,
      characterSpacing: 0.4,
    })
    page.drawText(idText, {
      x: rightX - idTextW,
      y: top - 30,
      size: 8,
      font: fontBold,
      color: BLUE,
    })
    const pageW2 = font.widthOfTextAtSize(pageLabel, 6.5)
    page.drawText(pageLabel, {
      x: rightX - pageW2,
      y: top - 41,
      size: 6.5,
      font,
      color: GRAY,
    })
  }

  async function handleSign() {
    if (!file || !formValid) return
    setSigning(true)
    setError(null)
    try {
      const [pdfBytes, logoBytes] = await Promise.all([
        file.arrayBuffer(),
        fetch("/emprenor-logo.png").then((r) => r.arrayBuffer()),
      ])

      const pdfDoc = await PDFDocument.load(pdfBytes)
      const logo = await pdfDoc.embedPng(logoBytes)
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

      const date = formatSignatureDate(new Date())
      const verifId = makeVerificationId()

      const pages = pdfDoc.getPages()
      const total = pages.length
      let targetIdx: number[]
      if (pageTarget === "all") targetIdx = pages.map((_, i) => i)
      else if (pageTarget === "first") targetIdx = [0]
      else targetIdx = [total - 1]

      for (const i of targetIdx) {
        const page = pages[i]
        // Reservamos una banda en blanco al pie: crecemos la página y
        // desplazamos el contenido original hacia arriba para no taparlo.
        const w = page.getWidth()
        const h = page.getHeight()
        page.setSize(w, h + BAND_H)
        page.translateContent(0, BAND_H)
        drawFooterSeal(page, {
          fontBold,
          font,
          logo,
          date,
          verifId,
          pageLabel: `Página ${i + 1} de ${total}`,
        })
      }

      // metadata
      pdfDoc.setTitle(file.name.replace(/\.pdf$/i, "") + " (Firmado)")
      pdfDoc.setProducer("Emprenor · Gestión Documental Electrónica")
      pdfDoc.setAuthor(`${data.nombre} ${data.apellido}`.trim())
      pdfDoc.setSubject(
        `Firmado electrónicamente por ${data.nombre} ${data.apellido} - DNI ${data.dni} - ID ${verifId}`,
      )
      pdfDoc.setKeywords(["firma electrónica", "Emprenor", verifId])

      const out = await pdfDoc.save()
      const blob = new Blob([out], { type: "application/pdf" })
      const url = URL.createObjectURL(blob)
      setSignedUrl(url)
      setSignedName(file.name.replace(/\.pdf$/i, "") + "-firmado.pdf")
    } catch (e) {
      console.log("[v0] Error firmando PDF:", (e as Error).message)
      setError("No se pudo firmar el documento. Verificá que el PDF no esté protegido.")
    } finally {
      setSigning(false)
    }
  }

  function reset() {
    setFile(null)
    setSignedUrl(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const [previewDate, setPreviewDate] = useState<string>("")
  useEffect(() => {
    setPreviewDate(formatSignatureDate(new Date()))
    const id = setInterval(() => setPreviewDate(formatSignatureDate(new Date())), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      {/* Columna izquierda: datos + archivo */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PenLine className="size-4 text-primary" aria-hidden />
              Datos del firmante
            </CardTitle>
            <CardDescription>
              Completá los datos antes de firmar. Quedan registrados en el sello.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field id="nombre" label="Nombre" required value={data.nombre} onChange={update("nombre")} placeholder="Juan Gabriel" />
            <Field id="apellido" label="Apellido" required value={data.apellido} onChange={update("apellido")} placeholder="Rodríguez" />
            <Field id="dni" label="DNI" required value={data.dni} onChange={update("dni")} placeholder="30.123.456" />
            <Field id="matricula" label="Matrícula" value={data.matricula} onChange={update("matricula")} placeholder="MP 1234 (opcional)" />
            <Field id="cargo" label="Cargo" value={data.cargo} onChange={update("cargo")} placeholder="Asistente administrativo (opcional)" />
            <Field id="organizacion" label="Empresa / Departamento / Área" required value={data.organizacion} onChange={update("organizacion")} placeholder="Dirección de Servicios" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4 text-primary" aria-hidden />
              Documento a firmar
            </CardTitle>
            <CardDescription>Subí el PDF que querés firmar.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                dragging ? "border-primary bg-accent" : "border-border hover:bg-muted"
              }`}
            >
              <UploadCloud className="size-8 text-muted-foreground" aria-hidden />
              {file ? (
                <span className="text-sm font-medium text-foreground">{file.name}</span>
              ) : (
                <>
                  <span className="text-sm font-medium text-foreground">
                    Arrastrá tu PDF o hacé clic para elegirlo
                  </span>
                  <span className="text-xs text-muted-foreground">Solo archivos .pdf</span>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="sr-only"
                onChange={(e) => onSelectFile(e.target.files?.[0] ?? null)}
              />
            </button>

            <div className="grid gap-2">
              <Label>Hojas a sellar</Label>
              <Select value={pageTarget} onValueChange={(v) => setPageTarget(v as PageTarget)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las hojas (recomendado)</SelectItem>
                  <SelectItem value="last">Solo última hoja</SelectItem>
                  <SelectItem value="first">Solo primera hoja</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                El sello se agrega como pie de página en una franja reservada, por lo que no cubre el
                contenido original del documento.
              </p>
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={handleSign}
                disabled={!file || !formValid || signing}
                className="gap-2"
              >
                {signing ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <PenLine className="size-4" aria-hidden />
                )}
                Firmar documento
              </Button>
              {(file || signedUrl) && (
                <Button variant="outline" onClick={reset} className="gap-2">
                  <RotateCcw className="size-4" aria-hidden />
                  Reiniciar
                </Button>
              )}
            </div>
            {!formValid && (
              <p className="text-xs text-muted-foreground">
                Completá Nombre, Apellido, DNI y Empresa/Departamento para habilitar la firma.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Columna derecha: vista previa del sello + descarga */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Vista previa del sello</CardTitle>
            <CardDescription>
              Así se verá el pie de firma agregado al pie de cada hoja.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Simulación de hoja con el sello como pie de página */}
            <div className="overflow-hidden rounded-md border border-border bg-card shadow-md">
              <div className="space-y-2 p-4">
                <div className="h-2 w-3/4 rounded bg-muted" />
                <div className="h-2 w-full rounded bg-muted" />
                <div className="h-2 w-5/6 rounded bg-muted" />
                <div className="h-2 w-2/3 rounded bg-muted" />
              </div>
              {/* Banda de pie reservada para el sello */}
              <div className="border-t-2 border-primary bg-accent/60">
                <div className="flex items-center gap-3 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/emprenor-logo.png" alt="Logo Emprenor" className="h-5 w-auto shrink-0" />
                  <div className="h-9 w-px shrink-0 bg-border" />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[8px] font-semibold tracking-wide text-primary">
                      FIRMADO ELECTRÓNICAMENTE POR
                    </p>
                    <p className="truncate text-[10px] font-semibold text-primary">
                      Emprenor · Gestión Documental Electrónica
                    </p>
                    <p className="text-[9px] text-muted-foreground">{previewDate}</p>
                  </div>
                  <div className="h-9 w-px shrink-0 bg-border" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-[11px] font-semibold text-foreground">
                      {data.nombre || "Nombre"} {data.apellido || "Apellido"}
                    </p>
                    <p className="truncate text-[9px] text-foreground/80">
                      {[data.cargo, data.organizacion || "Empresa / Departamento"]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="truncate text-[9px] text-muted-foreground">
                      DNI {data.dni || "—"}
                      {data.matricula ? `   ·   Mat. ${data.matricula}` : ""}
                    </p>
                  </div>
                  <div className="ml-auto shrink-0 text-right leading-tight">
                    <p className="text-[8px] font-semibold tracking-wide text-muted-foreground">
                      ID DE VERIFICACIÓN
                    </p>
                    <p className="text-[10px] font-semibold text-primary">XXXX-XXXX-XXXX</p>
                    <p className="text-[8px] text-muted-foreground">Página 1 de 1</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {signedUrl && (
          <Card className="border-primary">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-primary">
                <CheckCircle2 className="size-5" aria-hidden />
                Documento firmado
              </CardTitle>
              <CardDescription>Ya podés descargar tu PDF con el sello aplicado.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <a href={signedUrl} download={signedName}>
                <Button className="w-full gap-2">
                  <Download className="size-4" aria-hidden />
                  Descargar PDF firmado
                </Button>
              </a>
              <iframe
                title="Vista previa del PDF firmado"
                src={signedUrl}
                className="h-72 w-full rounded-md border border-border"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

function Field({
  id,
  label,
  required,
  value,
  onChange,
  placeholder,
}: {
  id: string
  label: string
  required?: boolean
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  placeholder?: string
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input id={id} value={value} onChange={onChange} placeholder={placeholder} />
    </div>
  )
}
