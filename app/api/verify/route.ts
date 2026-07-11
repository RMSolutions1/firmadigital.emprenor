import { type NextRequest, NextResponse } from "next/server"
import { createHash } from "node:crypto"
import { db } from "@/lib/db"
import { signatures } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

function publicRecord(row: typeof signatures.$inferSelect, matchedBy: "codigo" | "archivo") {
  return {
    matchedBy,
    code: row.code,
    verifId: row.verifId,
    signer: {
      nombre: row.signerNombre,
      apellido: row.signerApellido,
      dni: row.signerDni,
      matricula: row.signerMatricula,
      cargo: row.signerCargo,
      organizacion: row.signerOrganizacion,
    },
    reason: row.reason,
    documentName: row.documentName,
    pageCount: row.pageCount,
    algorithm: row.algorithm,
    certSubject: row.certSubject,
    certFingerprint: row.certFingerprint,
    signedAt: row.signedAt,
    timezone: row.timezone,
    originalHash: row.originalHash,
    signedHash: row.signedHash,
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || ""

    // Verificación por archivo (multipart): recomputa el hash del PDF subido.
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData()
      const file = form.get("file")
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Debe adjuntar el PDF firmado." }, { status: 400 })
      }
      const buf = Buffer.from(await file.arrayBuffer())
      const hash = createHash("sha256").update(buf).digest("hex")
      const rows = await db.select().from(signatures).where(eq(signatures.signedHash, hash)).limit(1)
      if (rows.length === 0) {
        return NextResponse.json({
          ok: true,
          valid: false,
          computedHash: hash,
          reason:
            "El documento no coincide con ningún registro. Puede haber sido modificado después de la firma o no fue firmado con este sistema.",
        })
      }
      return NextResponse.json({ ok: true, valid: true, computedHash: hash, record: publicRecord(rows[0], "archivo") })
    }

    // Verificación por código.
    const body = await req.json().catch(() => ({}))
    const code = (body.code as string)?.trim().toUpperCase()
    if (!code) {
      return NextResponse.json({ error: "Ingrese un código de verificación." }, { status: 400 })
    }
    const rows = await db.select().from(signatures).where(eq(signatures.code, code)).limit(1)
    if (rows.length === 0) {
      return NextResponse.json({ ok: true, valid: false, reason: "No existe un documento con ese código de verificación." })
    }
    return NextResponse.json({ ok: true, valid: true, record: publicRecord(rows[0], "codigo") })
  } catch (err) {
    console.error("[v0] verify error:", err)
    const message = err instanceof Error ? err.message : "Error al verificar."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
