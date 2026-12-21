import './globals.css';
import { AppProvider } from '@/context/AppContext';
import Shell from '@/components/Shell';

export const metadata = { title: 'SkySong EMS · Workspace', description: 'EMS sales and room analytics' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <body><AppProvider><Shell>{children}</Shell></AppProvider></body>
    </html>
  );
}
