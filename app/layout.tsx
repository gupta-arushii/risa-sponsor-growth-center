import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'CampusFest Sponsor Growth Center',
  description: 'Sponsorship growth command center: funnel analytics, campaign and task management, and an AI growth copilot.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
