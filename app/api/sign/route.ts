import { type NextRequest, NextResponse } from "next/server"
import { signPdf, type SignerData } from "@/lib/signing/sign"
import { generateCode, generateVerifId, formatSignatureDate, SIGNING_TIMEZONE } from "@/lib/signing/util"
import { db } from "@/lib/db"
import { signatures } from "@/lib/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

function required(v: FormDataEntryValue | null, name: string) {
  const s = typeof v === "string" ? v.trim() : ""
  if (!s) throw new Error(`Falta el campo obligatorio: ${name}`)
  return s
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const file = form.get("file")
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Debe adjuntar un archivo PDF." }, { status: 400 })
    }
    if (file.type && file.type !== "application/pdf") {
      return NextResponse.json({ error: "El archivo debe ser un PDF." }, { status: 400 })
    }

    const signer: SignerData = {
      nombre: required(form.get("nombre"), "Nombre"),
      apellido: required(form.get("apellido"), "Apellido"),
      dni: required(form.get("dni"), "DNI"),
      organizacion: required(form.get("organizacion"), "Empresa / Departamento"),
      matricula: (form.get("matricula") as string)?.trim() || undefined,
      cargo: (form.get("cargo") as string)?.trim() || undefined,
    }
    const reason =
      (form.get("motivo") as string)?.trim() ||
      "Conformidad y autoría del documento por parte del firmante."

    const pdfBytes = Buffer.from(await file.arrayBuffer())

    // Logo servido por la app (confiable en dev y producción).
    const origin = req.nextUrl.origin
    const logoRes = await fetch(`${origin}/emprenor-logo.png`)
    if (!logoRes.ok) throw new Error("No se pudo cargar el logo de Emprenor.")
    const logoPng = Buffer.from(await logoRes.arrayBuffer())

    const code = generateCode()
    const verifId = generateVerifId()
    const verifyUrl = `${origin}/verificar?codigo=${code}`
    const now = new Date()
    const date = formatSignatureDate(now, SIGNING_TIMEZONE)

    const result = await signPdf({
      pdfBytes,
      signer,
      logoPng,
      code,
      verifId,
      verifyUrl,
      date,
      reason,
    })

    await db.insert(signatures).values({
      code,
      verifId,
      originalHash: result.originalHash,
      signedHash: result.signedHash,
      signerNombre: signer.nombre,
      signerApellido: signer.apellido,
      signerDni: signer.dni,
      signerMatricula: signer.matricula ?? null,
      signerCargo: signer.cargo ?? null,
      signerOrganizacion: signer.organizacion,
      reason,
      documentName: file.name || "documento.pdf",
      pageCount: result.pageCount,
      algorithm: result.algorithm,
      certSubject: result.certSubject,
      certFingerprint: result.certFingerprint,
      timezone: SIGNING_TIMEZONE,
    })

    return NextResponse.json({
      ok: true,
      code,
      verifId,
      verifyUrl,
      date,
      originalHash: result.originalHash,
      signedHash: result.signedHash,
      pageCount: result.pageCount,
      algorithm: result.algorithm,
      certSubject: result.certSubject,
      certFingerprint: result.certFingerprint,
      fileName: (file.name || "documento").replace(/\.pdf$/i, "") + "-firmado.pdf",
      pdfBase64: result.signedPdf.toString("base64"),
    })
  } catch (err) {
    console.error("[v0] sign error:", err)
    const message = err instanceof Error ? err.message : "Error al firmar el documento."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
