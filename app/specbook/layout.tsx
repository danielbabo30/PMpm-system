import './specbook.css';
import SpecbookGuard from './_components/SpecbookGuard';
export default function SpecbookLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 overflow-auto bg-gray-50" dir="rtl"><SpecbookGuard>{children}</SpecbookGuard></div>;
}
