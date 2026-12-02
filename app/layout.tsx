import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'JEBAVERSE — Your cinema universe',
  description: 'Discover films, keep your cinematic diary, and join the conversation.',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
