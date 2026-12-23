import { useEffect, useState } from 'react';

function ScrollFlourish({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      width="56"
      height="20"
      viewBox="0 0 56 20"
      fill="none"
      className={flip ? 'hours-flourish flip' : 'hours-flourish'}
      aria-hidden="true"
    >
      <path
        d="M2 10C10 10 14 4 21 4C26 4 28 8 24 11C21 13.5 16 11.5 17 8.5C18 6 22 6 24 8.5C27 12 34 15 44 10C48 8 51 9 54 10"
        stroke="var(--maa-gold, #b5945b)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M36 10C40 10 43 14 47 14C50 14 51 11.5 49 10"
        stroke="var(--maa-gold, #b5945b)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface IstStatus {
  isWednesday: boolean;
  isOpenNow: boolean;
}

export function getIstScheduleStatus(): IstStatus {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const weekday = parts.find(p => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
  const mins = hour * 60 + minute;

  const isWednesday = weekday === 'Wed';
  const openMins = 9 * 60; // 9:00 AM
  const closeMins = isWednesday ? 22 * 60 + 30 : 23 * 60; // 10:30 PM Wed, 11:00 PM others

  return {
    isWednesday,
    isOpenNow: mins >= openMins && mins < closeMins,
  };
}

export function OpeningHoursCard() {
  const [ist, setIst] = useState<IstStatus>(() => getIstScheduleStatus());

  useEffect(() => {
    const id = window.setInterval(() => {
      setIst(getIstScheduleStatus());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    e.currentTarget.style.setProperty('--mx', `${x.toFixed(1)}%`);
    e.currentTarget.style.setProperty('--my', `${y.toFixed(1)}%`);
  };

  return (
    <div className="hours-card-wrap">
      <section
        className="porcelain-card-hours maa-sheen-card maa-float-reveal-1"
        aria-label="Opening hours"
        onPointerMove={handlePointerMove}
      >
        <header className="hours-card-header">
          <ScrollFlourish />
          <h2>HOURS</h2>
          <ScrollFlourish flip />
        </header>

        <div className="hours-rows">
          <div className={`hours-row today ${!ist.isWednesday ? 'is-today-active' : ''}`}>
            <span className="hours-day">
              Mon – Tue, Thu – Sun
              {!ist.isWednesday && <em className="hours-today-tag">Today</em>}
            </span>
            <span className="hours-leader" aria-hidden="true" />
            <span className="hours-time">
              9:00 <small>AM</small> – 11:00 <small>PM</small>
            </span>
          </div>

          <div className={`hours-row today ${ist.isWednesday ? 'is-today-active' : ''}`}>
            <span className="hours-day">
              Wednesday
              {ist.isWednesday && <em className="hours-today-tag">Today</em>}
            </span>
            <span className="hours-leader" aria-hidden="true" />
            <span className="hours-time">
              9:00 <small>AM</small> – 10:30 <small>PM</small>
            </span>
          </div>
        </div>

        <div className="hours-status-footer">
          <span className={ist.isOpenNow ? 'hours-live-pill open' : 'hours-live-pill closed'}>
            <span className="hours-live-dot" aria-hidden="true" />
            {ist.isOpenNow ? 'Open Now' : 'Opens at 9:00 AM'}
          </span>
        </div>
      </section>
    </div>
  );
}
