import type { ReactNode } from 'react'

/** A page of its own, for what comes before the team is on screen. */
export function Welcome({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-2xl gap-8 px-6 py-16">
        <header className="grid gap-2">
          <h1 className="font-semibold text-3xl tracking-tight">{title}</h1>
          <p className="text-muted-foreground">{text}</p>
        </header>
        {children}
      </div>
    </main>
  )
}
