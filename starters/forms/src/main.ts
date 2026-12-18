import {
  FORMS_SCHEMA_VERSION,
  PallattuForm,
  parseFormDraft,
  serializeFormDraft,
  type FormSchema,
} from '@pallattu/forms';

const STORAGE_KEY = 'pallattu.starter.forms.draft';

const SCHEMA: FormSchema = {
  schemaVersion: FORMS_SCHEMA_VERSION,
  id: 'onboarding-wizard',
  title: 'Workspace Onboarding',
  steps: [
    {
      id: 'account',
      title: 'Account Details',
      fields: [
        {
          name: 'accountType',
          label: 'Account Type',
          type: 'select',
          required: true,
          defaultValue: 'personal',
          options: [
            { value: 'personal', label: 'Personal Workspace' },
            { value: 'business', label: 'Business / Organization' },
          ],
        },
        {
          name: 'companyName',
          label: 'Company Name',
          type: 'text',
          required: true,
          placeholder: 'Acme Corp',
          visibleWhen: { field: 'accountType', op: 'eq', value: 'business' },
        },
        {
          name: 'handle',
          label: 'Workspace Handle (try "taken")',
          type: 'text',
          required: true,
          asyncValidate: async (val) => {
            await new Promise((resolve) => setTimeout(resolve, 20));
            return String(val).trim().toLowerCase() === 'taken'
              ? 'That workspace handle is already taken.'
              : null;
          },
        },
      ],
    },
    {
      id: 'team',
      title: 'Team & Budget',
      fields: [
        {
          name: 'budget',
          label: 'Monthly Budget (USD)',
          type: 'currency',
          currency: 'USD',
          defaultValue: 2500,
          min: 100,
        },
        {
          name: 'members',
          label: 'Team Members',
          type: 'array',
          minItems: 1,
          items: [
            { name: 'email', label: 'Member Email', type: 'email', required: true },
            { name: 'role', label: 'Role', type: 'text', defaultValue: 'Analyst' },
          ],
        },
      ],
    },
  ],
};

const host = document.getElementById('forms-mount');
const statusEl = document.getElementById('forms-status');
const previewEl = document.getElementById('forms-preview');
const saveDraftBtn = document.getElementById('btn-save-draft');
const loadDraftBtn = document.getElementById('btn-load-draft');
const themeBtn = document.getElementById('toggle-theme');

if (host) {
  let theme: 'light' | 'dark' = 'light';

  const updatePreview = (form: PallattuForm, note?: string): void => {
    const state = form.getState();
    if (statusEl) {
      statusEl.textContent =
        note ??
        `Step ${state.stepIndex + 1} of ${state.totalSteps} | Dirty: ${state.dirtyFields.length} | Errors: ${state.errors.length}`;
    }
    if (previewEl) {
      previewEl.textContent = JSON.stringify(
        { stepIndex: state.stepIndex, dirty: state.dirty, values: state.values },
        null,
        2
      );
    }
  };

  const form = new PallattuForm(host, {
    schema: SCHEMA,
    theme,
    autosaveDebounceMs: 250,
    onChange: () => updatePreview(form),
    onStepChange: (ev) => updatePreview(form, `Moved to step ${ev.stepIndex + 1}: ${ev.stepTitle}`),
    onDraftSave: (draft) => {
      localStorage.setItem(STORAGE_KEY, serializeFormDraft(draft));
      updatePreview(form, `Saved draft at step ${draft.stepIndex + 1}`);
    },
    onSubmit: (ev) => updatePreview(form, `Submitted ${Object.keys(ev.values).length} fields.`),
  });

  updatePreview(form);

  saveDraftBtn?.addEventListener('click', () => {
    const draft = form.saveDraft();
    localStorage.setItem(STORAGE_KEY, serializeFormDraft(draft));
  });
  loadDraftBtn?.addEventListener('click', () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      if (statusEl) statusEl.textContent = 'No saved draft in localStorage yet.';
      return;
    }
    form.loadDraft(parseFormDraft(raw));
    updatePreview(form, 'Restored saved draft.');
  });
  themeBtn?.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.textContent = theme === 'light' ? 'Toggle Dark Mode' : 'Toggle Light Mode';
    form.setTheme(theme);
  });
}
