'use client';

import { useEffect, useState } from 'react';

// דף הגדרה לטאב בערוץ ב-Microsoft Teams (configurableTabs.configurationUrl)
export default function TeamsConfigPage() {
  const [status, setStatus] = useState('טוען...');

  useEffect(() => {
    const s = document.createElement('script');
    s.src = 'https://res.cdn.office.net/teams-js/2.31.1/js/MicrosoftTeams.min.js';
    s.onload = async () => {
      try {
        const teams = (window as any).microsoftTeams;
        await teams.app.initialize();
        const origin = window.location.origin;
        teams.pages.config.registerOnSaveHandler((saveEvent: any) => {
          teams.pages.config.setConfig({
            entityId: 'pm-master',
            suggestedDisplayName: 'PM System',
            contentUrl: `${origin}/master`,
            websiteUrl: `${origin}/master`,
          });
          saveEvent.notifySuccess();
        });
        teams.pages.config.setValidityState(true);
        setStatus('לחצו "שמור" כדי להוסיף את מערכת ה-PM כטאב בערוץ.');
      } catch {
        setStatus('הדף נפתח מחוץ ל-Teams.');
      }
    };
    s.onerror = () => setStatus('טעינת Teams SDK נכשלה.');
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, []);

  return (
    <div className="p-8 text-center text-gray-700" dir="rtl">
      <h1 className="text-xl font-semibold mb-2">מערכת ניהול פרויקטים</h1>
      <p>{status}</p>
    </div>
  );
}
