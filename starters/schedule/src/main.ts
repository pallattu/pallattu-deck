import {
  PallattuSchedule,
  type ScheduleDependency,
  type ScheduleResource,
  type ScheduleTask,
} from '@pallattu/schedule';

const RESOURCES: ScheduleResource[] = [
  { id: 'eng-core', label: 'Platform Team', group: 'Engineering' },
  { id: 'eng-web', label: 'Web UI Team', group: 'Engineering' },
  { id: 'qa', label: 'Release QA', group: 'Verification' },
];

const TASKS: ScheduleTask[] = [
  {
    id: 'schema',
    resourceId: 'eng-core',
    title: 'API Schema Contract',
    start: '2026-03-02T00:00:00Z',
    end: '2026-03-04T00:00:00Z',
    progress: 100,
  },
  {
    id: 'grid-ui',
    resourceId: 'eng-web',
    title: 'Timeline & Grid Shell',
    start: '2026-03-04T00:00:00Z',
    end: '2026-03-07T00:00:00Z',
    progress: 60,
  },
  {
    id: 'e2e',
    resourceId: 'qa',
    title: 'E2E & WCAG Regression',
    start: '2026-03-07T00:00:00Z',
    end: '2026-03-10T00:00:00Z',
    progress: 25,
  },
  {
    id: 'launch',
    resourceId: 'qa',
    title: 'GA Release',
    start: '2026-03-10T00:00:00Z',
    end: '2026-03-10T00:00:00Z',
    milestone: true,
  },
];

const DEPENDENCIES: ScheduleDependency[] = [
  { id: 'd1', fromTaskId: 'schema', toTaskId: 'grid-ui', type: 'FS' },
  { id: 'd2', fromTaskId: 'grid-ui', toTaskId: 'e2e', type: 'FS' },
  { id: 'd3', fromTaskId: 'e2e', toTaskId: 'launch', type: 'FS' },
];

const host = document.getElementById('schedule-mount');
const statusEl = document.getElementById('schedule-status');
const criticalBtn = document.getElementById('btn-critical');
const undoBtn = document.getElementById('btn-undo');
const redoBtn = document.getElementById('btn-redo');
const themeBtn = document.getElementById('toggle-theme');

if (host) {
  let theme: 'light' | 'dark' = 'light';
  let showCriticalPath = true;

  const schedule = new PallattuSchedule(host, {
    resources: RESOURCES,
    tasks: TASKS,
    dependencies: DEPENDENCIES,
    zoom: 'day',
    theme,
    showCriticalPath,
    workingHours: { workDays: [1, 2, 3, 4, 5], holidays: ['2026-03-09'] },
    onTaskChange: (ev) => {
      if (statusEl) {
        statusEl.textContent = `Action: ${ev.action} | Moved: ${ev.movedTaskIds.join(', ') || 'none'}`;
      }
    },
  });

  criticalBtn?.addEventListener('click', () => {
    showCriticalPath = !showCriticalPath;
    schedule.update({ showCriticalPath });
  });
  undoBtn?.addEventListener('click', () => schedule.undo());
  redoBtn?.addEventListener('click', () => schedule.redo());
  themeBtn?.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
    schedule.update({ theme });
  });
}
