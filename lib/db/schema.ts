import {
  bigint,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core"

// Certificado de firma de la aplicación (fila única id=1).
export const signingCert = pgTable("signing_cert", {
  id: integer("id").primaryKey().default(1),
  subject: text("subject").notNull(),
  certPem: text("cert_pem").notNull(),
  keyPem: text("key_pem").notNull(),
  p12B64: text("p12_b64").notNull(),
  serial: text("serial").notNull(),
  validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
  validTo: timestamp("valid_to", { withTimezone: true }).notNull(),
  fingerprintSha256: text("fingerprint_sha256").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// Registro de verificación de cada documento firmado.
export const signatures = pgTable("signatures", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  code: text("code").notNull().unique(),
  verifId: text("verif_id").notNull(),
  originalHash: text("original_hash").notNull(),
  signedHash: text("signed_hash").notNull(),
  signerNombre: text("signer_nombre").notNull(),
  signerApellido: text("signer_apellido").notNull(),
  signerDni: text("signer_dni").notNull(),
  signerMatricula: text("signer_matricula"),
  signerCargo: text("signer_cargo"),
  signerOrganizacion: text("signer_organizacion").notNull(),
  reason: text("reason"),
  documentName: text("document_name"),
  pageCount: integer("page_count").notNull(),
  algorithm: text("algorithm").notNull(),
  certSubject: text("cert_subject").notNull(),
  certFingerprint: text("cert_fingerprint").notNull(),
  signedAt: timestamp("signed_at", { withTimezone: true }).notNull().defaultNow(),
  timezone: text("timezone").notNull(),
})
