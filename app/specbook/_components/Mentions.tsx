'use client';
// תיוג אנשים: שדה טקסט עם השלמה אוטומטית אחרי "@", והצגת תיוגים מודגשים.
import { useState } from 'react';
import { inputCls } from './shared';

export interface UserLite { id: number; name: string }

export function MentionInput({ value, onChange, mentions, onMentions, users, rows = 3, placeholder, autoFocus }: {
  value: string; onChange: (v: string) => void; mentions: UserLite[]; onMentions: (m: UserLite[]) => void;
  users: UserLite[]; rows?: number; placeholder?: string; autoFocus?: boolean;
}) {
  const [query, setQuery] = useState<string | null>(null); const [idx, setIdx] = useState(0);
  const matches = query === null ? [] : users.filter(u => u.name.includes(query)).slice(0, 6);

  const handle = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value; onChange(v);
    const m = /(?:^|\s)@([^\s@]*)$/.exec(v.slice(0, e.target.selectionStart)); // "@" שנכתב עכשיו ליד הסמן
    setQuery(m ? m[1] : null); setIdx(0);
  };
  const pick = (u: UserLite) => {
    onChange(value.replace(/(^|\s)@([^\s@]*)$/, `$1@${u.name} `));
    if (!mentions.some(m => m.id === u.id)) onMentions([...mentions, u]);
    setQuery(null);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (query === null || !matches.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => (i + 1) % matches.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => (i - 1 + matches.length) % matches.length); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[idx]); }
    else if (e.key === 'Escape') setQuery(null);
  };

  return (
    <div className="relative">
      <textarea className={inputCls} rows={rows} value={value} onChange={handle} onKeyDown={keys} placeholder={placeholder} autoFocus={autoFocus} />
      {query !== null && matches.length > 0 && (
        <ul className="absolute z-30 right-0 mt-1 w-56 bg-white border rounded-lg shadow-lg overflow-hidden text-sm">
          {matches.map((u, i) => (
            <li key={u.id}><button type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(u)}
              className={`w-full text-right px-3 py-1.5 ${i === idx ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50'}`}>@{u.name}</button></li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-gray-400 mt-1">הקלידו @ כדי לתייג מישהו — הוא יקבל התראה.</p>
    </div>
  );
}

/** מציג טקסט כשהתיוגים (@שם) מודגשים */
export function MentionText({ text, mentions }: { text: string; mentions: UserLite[] }) {
  if (!mentions?.length) return <>{text}</>;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(@(?:${mentions.map(m => esc(m.name)).join('|')}))`, 'g');
  return <>{text.split(re).map((part, i) => part.startsWith('@') && mentions.some(m => part === `@${m.name}`)
    ? <span key={i} className="bg-blue-50 text-blue-700 rounded px-1 font-medium">{part}</span> : <span key={i}>{part}</span>)}</>;
}

/** מזהי המתויגים שעדיין מופיעים בטקסט (אם מחקו את ה-@שם, התיוג מתבטל) */
export const activeMentionIds = (text: string, mentions: UserLite[]) => mentions.filter(m => text.includes(`@${m.name}`)).map(m => m.id);
