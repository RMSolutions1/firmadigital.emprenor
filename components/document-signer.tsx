"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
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
  FileText,
  UploadCloud,
  PenLine,
  Download,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Copy,
  Check,
  QrCode,
} from "lucide-react"

type SignerData = {
  nombre: string
  apellido: string
  dni: string
  matricula: string
  cargo: string
  organizacion: string
}

type SignResult = {
  code: string
  verifId: string
  verifyUrl: string
  date: string
  originalHash: string
  signedHash: string
  pageCount: number
  algorithm: string
  certSubject: string
  certFingerprint: string
  fileName: string
  pdfUrl: string
}

/** Fecha legible con zona horaria de Argentina (solo para la vista previa). */
function formatPreviewDate(d: Date) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Buenos_Aires",
    timeZoneName: "shortOffset",
  }).format(d)
}

export function DocumentSigner() {
  const [file, setFile] = useState<File | null>(null)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SignResult | null>(null)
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
  const [motivo, setMotivo] = useState("")

  const update = (key: keyof SignerData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setData((d) => ({ ...d, [key]: e.target.value }))

  const formValid =
    data.nombre.trim() &&
    data.apellido.trim() &&
    data.dni.trim() &&
    data.organizacion.trim()

  const onSelectFile = useCallback((f: File | null) => {
    setError(null)
    setResult(null)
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

  async function handleSign() {
    if (!file || !formValid) return
    setSigning(true)
    setError(null)
    setResult(null)
    try {
      const fd = new FormData()
      fd.append("file", file)
      fd.append("nombre", data.nombre)
      fd.append("apellido", data.apellido)
      fd.append("dni", data.dni)
      fd.append("matricula", data.matricula)
      fd.append("cargo", data.cargo)
      fd.append("organizacion", data.organizacion)
      fd.append("motivo", motivo)

      const res = await fetch("/api/sign", { method: "POST", body: fd })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "No se pudo firmar el documento.")
      }

      // Decodificar el PDF firmado a un blob descargable.
      const bytes = Uint8Array.from(atob(json.pdfBase64), (c) => c.charCodeAt(0))
      const blob = new Blob([bytes], { type: "application/pdf" })
      const pdfUrl = URL.createObjectURL(blob)

      setResult({
        code: json.code,
        verifId: json.verifId,
        verifyUrl: json.verifyUrl,
        date: json.date,
        originalHash: json.originalHash,
        signedHash: json.signedHash,
        pageCount: json.pageCount,
        algorithm: json.algorithm,
        certSubject: json.certSubject,
        certFingerprint: json.certFingerprint,
        fileName: json.fileName,
        pdfUrl,
      })
    } catch (e) {
      console.log("[v0] Error firmando PDF:", (e as Error).message)
      setError((e as Error).message || "No se pudo firmar el documento.")
    } finally {
      setSigning(false)
    }
  }

  function reset() {
    setFile(null)
    setResult(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const [previewDate, setPreviewDate] = useState<string>("")
  useEffect(() => {
    setPreviewDate(formatPreviewDate(new Date()))
    const id = setInterval(() => setPreviewDate(formatPreviewDate(new Date())), 1000)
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
              Completá los datos antes de firmar. Quedan registrados en el sello y en el certificado.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field id="nombre" label="Nombre" required value={data.nombre} onChange={update("nombre")} placeholder="Juan Gabriel" />
            <Field id="apellido" label="Apellido" required value={data.apellido} onChange={update("apellido")} placeholder="Rodríguez" />
            <Field id="dni" label="DNI" required value={data.dni} onChange={update("dni")} placeholder="30.123.456" />
            <Field id="matricula" label="Matrícula" value={data.matricula} onChange={update("matricula")} placeholder="MP 1234 (opcional)" />
            <Field id="cargo" label="Cargo" value={data.cargo} onChange={update("cargo")} placeholder="Asistente administrativo (opcional)" />
            <Field id="organizacion" label="Empresa / Departamento / Área" required value={data.organizacion} onChange={update("organizacion")} placeholder="Dirección de Servicios" />
            <div className="sm:col-span-2">
              <Field id="motivo" label="Motivo de la firma" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Conformidad y autoría del documento (opcional)" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4 text-primary" aria-hidden />
              Documento a firmar
            </CardTitle>
            <CardDescription>Subí el PDF que querés firmar digitalmente.</CardDescription>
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

            <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <p>
                Se aplica una firma digital criptográfica (PAdES) verificable en Adobe Acrobat, un
                sello visible con código QR en el pie de cada hoja y un registro de verificación en
                línea. El sello no cubre el contenido original.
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
                {signing ? "Firmando…" : "Firmar documento"}
              </Button>
              {(file || result) && (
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

      {/* Columna derecha: vista previa del sello + resultado */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Vista previa del sello</CardTitle>
            <CardDescription>
              Así se verá el pie de firma agregado al pie de cada hoja.
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                  <div className="flex size-12 shrink-0 items-center justify-center rounded border border-border bg-card text-muted-foreground">
                    <QrCode className="size-8" aria-hidden />
                  </div>
                  <div className="h-11 w-px shrink-0 bg-border" />
                  <div className="min-w-0 leading-tight">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/emprenor-logo.png" alt="Logo Emprenor" className="mb-1 h-4 w-auto" />
                    <p className="text-[8px] font-semibold tracking-wide text-primary">
                      FIRMADO ELECTRÓNICAMENTE POR
                    </p>
                    <p className="truncate text-[10px] font-semibold text-primary">
                      Emprenor · Gestión Documental
                    </p>
                    <p className="text-[9px] text-muted-foreground">{previewDate}</p>
                  </div>
                  <div className="h-11 w-px shrink-0 bg-border" />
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
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {result && (
          <Card className="border-primary">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-primary">
                <CheckCircle2 className="size-5" aria-hidden />
                Documento firmado
              </CardTitle>
              <CardDescription>
                Firma digital PAdES aplicada y registrada. Guardá el código de verificación.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <a href={result.pdfUrl} download={result.fileName}>
                <Button className="w-full gap-2">
                  <Download className="size-4" aria-hidden />
                  Descargar PDF firmado
                </Button>
              </a>

              <dl className="grid gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs">
                <Row label="Código de verificación">
                  <CopyValue value={result.code} strong />
                </Row>
                <Row label="ID de verificación">
                  <span className="font-mono">{result.verifId}</span>
                </Row>
                <Row label="Fecha y hora">
                  <span>{result.date}</span>
                </Row>
                <Row label="Hojas selladas">
                  <span>{result.pageCount}</span>
                </Row>
                <Row label="Algoritmo">
                  <span className="text-right">{result.algorithm}</span>
                </Row>
                <Row label="Hash SHA-256 (firmado)">
                  <CopyValue value={result.signedHash} mono truncate />
                </Row>
                <Row label="Certificado">
                  <span className="text-right">{result.certSubject}</span>
                </Row>
              </dl>

              <div className="flex flex-col gap-2 rounded-md border border-border p-3 text-xs">
                <p className="font-medium text-foreground">Cómo verificar este documento</p>
                <p className="text-muted-foreground">
                  1. Escaneá el QR del pie o ingresá el código en el portal de verificación.
                </p>
                <p className="text-muted-foreground">
                  2. En Adobe Acrobat, abrí el panel de firmas para validar la firma digital PAdES.
                </p>
                <a
                  href={`/verificar?codigo=${result.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex w-fit items-center gap-1 font-medium text-primary underline underline-offset-2"
                >
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Abrir portal de verificación
                </a>
              </div>

              <iframe
                title="Vista previa del PDF firmado"
                src={result.pdfUrl}
                className="h-72 w-full rounded-md border border-border"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-foreground">{children}</dd>
    </div>
  )
}

function CopyValue({
  value,
  strong,
  mono,
  truncate,
}: {
  value: string
  strong?: boolean
  mono?: boolean
  truncate?: boolean
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className={`inline-flex max-w-full items-center gap-1 text-right hover:text-primary ${
        strong ? "font-semibold text-primary" : ""
      } ${mono ? "font-mono" : ""}`}
      title="Copiar"
    >
      <span className={truncate ? "truncate" : ""}>{value}</span>
      {copied ? (
        <Check className="size-3 shrink-0" aria-hidden />
      ) : (
        <Copy className="size-3 shrink-0 opacity-60" aria-hidden />
      )}
    </button>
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
