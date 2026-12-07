// "This week": time per day, from the records saved on this computer.
import { S } from '../state.js';
import { dur, dayKey } from '../lib/time.js';
import { weekTotals } from '../lib/records.js';
import { $ } from '../ui.js';

export function renderWeek() {
  const days = weekTotals(S.days, S.manual);
  const most = Math.max(8 * 60, ...days.map((d) => d.minutes));
  $('weekTotal').textContent = dur(days.reduce((a, d) => a + d.minutes, 0));
  $('weekDays').innerHTML = days.map((d) => `
    <div class="wd${d.key === dayKey() ? ' now' : ''}">
      <div class="wd__bar"><i style="height:${(d.minutes / most) * 100}%"></i></div>
      ${new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short' })}<b>${dur(d.minutes)}</b>
    </div>`).join('');
}
