import { DocumentSigner } from "@/components/document-signer"

export default function Page() {
  return (
    <main className="min-h-dvh bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/emprenor-logo.png" alt="Emprenor" className="h-8 w-auto" />
          <div className="ml-auto text-right">
            <p className="text-sm font-semibold text-foreground">Firma Electrónica</p>
            <p className="text-xs text-muted-foreground">Gestión Documental</p>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-pretty text-2xl font-bold text-foreground sm:text-3xl">
            Firmá documentos PDF electrónicamente
          </h1>
          <p className="mt-2 text-pretty leading-relaxed text-muted-foreground">
            Subí tu documento, completá los datos del firmante y obtené un PDF con
            el sello digital de Emprenor, incluyendo fecha, hora y un identificador
            de verificación.
          </p>
        </div>

        <DocumentSigner />

        <footer className="mt-10 border-t border-border pt-6 text-xs text-muted-foreground">
          <p>
            El procesamiento se realiza localmente en tu navegador: el documento no
            se sube a ningún servidor.
          </p>
        </footer>
      </section>
    </main>
  )
}
