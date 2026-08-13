'use client';

import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  wide?: boolean;
  noPadding?: boolean;
}

export default function Modal({ open, onClose, title, children, wide, noPadding }: ModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div
        className={`relative bg-white rounded-2xl shadow-2xl flex flex-col ${wide ? 'w-[900px] h-[94vh]' : 'w-[520px] max-h-[90vh]'} mx-4`}
        dir="rtl"
      >
        {title && (
          <div className="flex items-center justify-between px-6 py-4 border-b">
            <h2 className="text-lg font-bold text-gray-800">{title}</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>
        )}
        <div className={noPadding ? 'flex-1 min-h-0 overflow-hidden flex flex-col' : 'overflow-y-auto flex-1 px-6 py-4 min-h-0'}>{children}</div>
      </div>
    </div>
  );
}
