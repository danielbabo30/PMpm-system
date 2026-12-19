import './specbook.css';
export default function SpecbookLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 overflow-auto bg-gray-50" dir="rtl">{children}</div>;
}
