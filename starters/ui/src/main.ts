import { injectUiStyles } from '@pallattu/ui/tokens';
import { renderStatStripHtml } from '@pallattu/ui/primitives';
import { PallattuTabs } from '@pallattu/ui/tabs';
import { PallattuKanban } from '@pallattu/ui/kanban';
import { PallattuCalendar } from '@pallattu/ui/calendar';

injectUiStyles();

const statsHost = document.getElementById('ui-stats');
const tabsHost = document.getElementById('ui-tabs');
const kanbanHost = document.getElementById('ui-kanban');
const calendarHost = document.getElementById('ui-calendar');
const statusEl = document.getElementById('ui-status');
const themeBtn = document.getElementById('toggle-theme');

let theme: 'light' | 'dark' = 'light';

if (statsHost) {
  statsHost.innerHTML = renderStatStripHtml({
    ariaLabel: 'Operations summary',
    items: [
      { label: 'Open Requests', value: '24', delta: '+4', deltaDirection: 'up', tone: 'accent' },
      { label: 'SLA Met', value: '99.2%', delta: '0.0%', deltaDirection: 'flat', tone: 'success' },
      { label: 'Active Alerts', value: '2', delta: '-1', deltaDirection: 'down', tone: 'info' },
    ],
  });
}

const tabs = tabsHost
  ? new PallattuTabs(tabsHost, {
      theme,
      items: [
        { id: 'board', label: 'Dispatch Board', content: 'Move cards across columns with drag, buttons, or Space + Arrow keys.' },
        { id: 'schedule', label: 'Release Calendar', content: 'UTC-safe month, week, day, and agenda views with rescheduling.' },
      ],
      onChange: (ev) => {
        if (statusEl) statusEl.textContent = `Switched active tab to "${ev.id}".`;
      },
    })
  : null;

const kanban = kanbanHost
  ? new PallattuKanban(kanbanHost, {
      theme,
      ariaLabel: 'Release readiness board',
      enforceWipLimit: true,
      columns: [
        { id: 'backlog', title: 'Backlog', allowedTransitions: ['doing'] },
        { id: 'doing', title: 'In Progress', wipLimit: 2, allowedTransitions: ['backlog', 'done'] },
        { id: 'done', title: 'Done', allowedTransitions: ['doing'] },
      ],
      cards: [
        { id: 'kb-1', columnId: 'backlog', title: 'Verify dark theme contrast', subtitle: 'WCAG AA', tone: 'warning' },
        { id: 'kb-2', columnId: 'doing', title: 'Run packed consumer checks', badge: 'CI', tone: 'info' },
        { id: 'kb-3', columnId: 'done', title: 'Ship tokens subpath', badge: 'Done', tone: 'success' },
      ],
      onCardMove: (ev) => {
        if (statusEl) statusEl.textContent = `Moved card ${ev.cardId} to ${ev.toColumnId}.`;
      },
    })
  : null;

const calendar = calendarHost
  ? new PallattuCalendar(calendarHost, {
      theme,
      view: 'month',
      focusDate: '2026-05-06',
      today: '2026-05-06',
      allowReschedule: true,
      events: [
        { id: 'ev-1', title: 'Maintenance Window', start: '2026-05-05', end: '2026-05-07', allDay: true, tone: 'accent' },
        { id: 'ev-2', title: 'Dispatch Sync', start: '2026-05-06', startTime: '09:30', endTime: '10:30', tone: 'info' },
      ],
      onEventReschedule: (ev) => {
        if (statusEl) statusEl.textContent = `Rescheduled "${ev.event.title}" to ${ev.newStart}.`;
      },
    })
  : null;

themeBtn?.addEventListener('click', () => {
  theme = theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
  tabs?.update({ theme });
  kanban?.update({ theme });
  calendar?.update({ theme });
});
