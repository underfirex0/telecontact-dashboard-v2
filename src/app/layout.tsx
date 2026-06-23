import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Telecontact Dashboard',
  description: 'Live scraping dashboard',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  )
}
