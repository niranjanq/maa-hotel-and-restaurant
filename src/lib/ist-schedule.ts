export const CLOSED_ORDER_MESSAGE =
  "Sorry, we're closed — please come back tomorrow at 9:00 AM for ordering.";

export interface IstScheduleStatus {
  isOpen: boolean;
  isWednesday: boolean;
  message: string;
  nextOpenLabel: string;
  closingLabel: string;
}

export function getIstScheduleStatus(now: Date = new Date()): IstScheduleStatus {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find(p => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
  const mins = hour * 60 + minute;

  const isWednesday = weekday === 'Wed';
  const openMins = 9 * 60; // 9:00 AM
  const closeMins = isWednesday ? 22 * 60 + 30 : 23 * 60; // 10:30 PM Wed, 11:00 PM Mon-Tue, Thu-Sun
  const isOpen = mins >= openMins && mins < closeMins;

  return {
    isOpen,
    isWednesday,
    message: isOpen ? 'Open for ordering' : CLOSED_ORDER_MESSAGE,
    nextOpenLabel: '9:00 AM IST',
    closingLabel: isWednesday ? '10:30 PM IST' : '11:00 PM IST',
  };
}
