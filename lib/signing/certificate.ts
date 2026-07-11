import "server-only"
import forge from "node-forge"
import { createHash } from "node:crypto"
import { db } from "@/lib/db"
import { signingCert } from "@/lib/db/schema"
import { eq } from "drizzle-orm"

export const CERT_PASSPHRASE = "emprenor"

export const CERT_SUBJECT_ATTRS = [
  { name: "commonName", value: "Emprenor - Gestion Documental Electronica" },
  { name: "organizationName", value: "Emprenor" },
  { name: "organizationalUnitName", value: "Firma Electronica" },
  { name: "countryName", value: "AR" },
  { name: "localityName", value: "Argentina" },
]

export type LoadedCert = {
  p12: Buffer
  certPem: string
  subject: string
  serial: string
  fingerprint: string
  validFrom: Date
  validTo: Date
}

function subjectString() {
  return CERT_SUBJECT_ATTRS.map((a) => `${shortName(a.name)}=${a.value}`).join(", ")
}

function shortName(name: string) {
  switch (name) {
    case "commonName":
      return "CN"
    case "organizationName":
      return "O"
    case "organizationalUnitName":
      return "OU"
    case "countryName":
      return "C"
    case "localityName":
      return "L"
    default:
      return name
  }
}

function generateSelfSigned(): {
  certPem: string
  keyPem: string
  p12B64: string
  serial: string
  fingerprint: string
  validFrom: Date
  validTo: Date
} {
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey

  const serialHex = forge.util.bytesToHex(forge.random.getBytesSync(16))
  cert.serialNumber = "00" + serialHex

  const validFrom = new Date()
  const validTo = new Date()
  validTo.setFullYear(validTo.getFullYear() + 10)
  cert.validity.notBefore = validFrom
  cert.validity.notAfter = validTo

  cert.setSubject(CERT_SUBJECT_ATTRS)
  cert.setIssuer(CERT_SUBJECT_ATTRS) // autofirmado: emisor = sujeto
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    {
      name: "keyUsage",
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: true,
    },
    { name: "extKeyUsage", emailProtection: true, clientAuth: true },
    { name: "subjectKeyIdentifier" },
  ])

  cert.sign(keys.privateKey, forge.md.sha256.create())

  const certPem = forge.pki.certificateToPem(cert)
  const keyPem = forge.pki.privateKeyToPem(keys.privateKey)

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], CERT_PASSPHRASE, {
    algorithm: "3des",
  })
  const p12Der = forge.asn1.toDer(p12Asn1).getBytes()
  const p12B64 = forge.util.encode64(p12Der)

  // Fingerprint SHA-256 del certificado (DER)
  const certDer = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const fingerprint = createHash("sha256")
    .update(Buffer.from(certDer, "binary"))
    .digest("hex")
    .match(/.{2}/g)!
    .join(":")
    .toUpperCase()

  return {
    certPem,
    keyPem,
    p12B64,
    serial: cert.serialNumber,
    fingerprint,
    validFrom,
    validTo,
  }
}

/**
 * Devuelve el certificado de firma de la aplicación. Si no existe en la base
 * de datos, genera uno autofirmado estable y lo persiste (identidad única).
 */
export async function getOrCreateCert(): Promise<LoadedCert> {
  const existing = await db
    .select()
    .from(signingCert)
    .where(eq(signingCert.id, 1))
    .limit(1)

  if (existing.length > 0) {
    const row = existing[0]
    return {
      p12: Buffer.from(row.p12B64, "base64"),
      certPem: row.certPem,
      subject: row.subject,
      serial: row.serial,
      fingerprint: row.fingerprintSha256,
      validFrom: row.validFrom,
      validTo: row.validTo,
    }
  }

  const generated = generateSelfSigned()
  const subject = subjectString()

  await db
    .insert(signingCert)
    .values({
      id: 1,
      subject,
      certPem: generated.certPem,
      keyPem: generated.keyPem,
      p12B64: generated.p12B64,
      serial: generated.serial,
      validFrom: generated.validFrom,
      validTo: generated.validTo,
      fingerprintSha256: generated.fingerprint,
    })
    .onConflictDoNothing({ target: signingCert.id })

  // Re-leemos por si otra request lo creó en paralelo.
  return getOrCreateCert()
}
