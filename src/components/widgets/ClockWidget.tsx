import { useEffect, useState } from 'react';
import type { ClockConfig, GlobalSettings } from '../../types';

interface ClockWidgetProps {
  config: ClockConfig;
  settings: GlobalSettings;
  w: number;
  h: number;
}

function getGreeting(hour: number, name: string): string {
  let base = 'Good evening';
  if (hour >= 5 && hour < 12) base = 'Good morning';
  else if (hour >= 12 && hour < 17) base = 'Good afternoon';
  else if (hour >= 17 && hour < 22) base = 'Good evening';
  else base = 'Good night';

  const trimmed = name.trim();
  return trimmed ? `${base}, ${trimmed}` : base;
}

export function ClockWidget({ config, settings, w, h }: ClockWidgetProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const hours24 = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');

  let timeStr: string;
  let meridiem = '';
  if (settings.clockFormat === '24h') {
    timeStr = `${String(hours24).padStart(2, '0')}:${minutes}`;
  } else {
    const h12 = hours24 % 12 || 12;
    timeStr = `${h12}:${minutes}`;
    meridiem = hours24 >= 12 ? 'pm' : 'am';
  }

  const dateStr = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const weekdayStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
  });

  const greeting = getGreeting(hours24, settings.greetingName);
  const isCompact = w === 1 && h === 1;

  return (
    <div className={`clock-widget ${isCompact ? 'is-compact' : 'is-wide'}`}>
      <div className="clock-time-row">
        <span className="clock-time">{timeStr}</span>
        {meridiem && <span className="clock-meridiem">{meridiem}</span>}
      </div>
      <div className="clock-meta-row">
        <span className="clock-date">
          {isCompact ? dateStr : `${weekdayStr}, ${dateStr}`}
        </span>
        {config.showGreeting && <span className="clock-greeting">{greeting}</span>}
      </div>
    </div>
  );
}
