import { bindDialog } from './dialogs';

function selectTab(root: Element, id: string, focus = false) {
  for (const button of root.querySelectorAll<HTMLElement>('[data-studio-tab]')) {
    const active = button.dataset.studioTab === id;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    if (active && focus) button.focus();
  }
  for (const panel of root.querySelectorAll<HTMLElement>('[data-studio-panel]')) {
    panel.hidden = panel.dataset.studioPanel !== id;
  }
}

function selectOption(
  root: Element,
  selector: 'device' | 'story-version' | 'workers',
  panelKey: 'device-panel' | 'version-panel' | 'worker-stat',
  value: string,
) {
  for (const button of root.querySelectorAll(`[data-${selector}]`)) {
    button.setAttribute(
      'aria-pressed',
      String(button.getAttribute(`data-${selector}`) === value),
    );
  }
  for (const panel of root.querySelectorAll<HTMLElement>(`[data-${panelKey}]`)) {
    panel.hidden = panel.getAttribute(`data-${panelKey}`) !== value;
  }
}

function bindTabs(content: HTMLElement, signal: AbortSignal) {
  content.addEventListener(
    'keydown',
    (event) => {
      const tabList = content.querySelector('[role="tablist"]');
      const tabs = [...(tabList?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
      const position = tabs.findIndex((tab) => tab === document.activeElement);
      if (position < 0) return;
      const destinations = {
        ArrowRight: (position + 1) % tabs.length,
        ArrowLeft: (position - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      const next = Object.entries(destinations).find(([key]) => event.key === key)?.[1];
      const id = next === undefined ? undefined : tabs[next]?.dataset.studioTab;
      if (id === undefined) return;
      event.preventDefault();
      selectTab(content, id, true);
    },
    { signal },
  );
}

function bindControls(content: HTMLElement, signal: AbortSignal) {
  content.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button) return;
      const {
        selectTab: preferred,
        studioTab: tab,
        device,
        workers,
        storyVersion,
      } = button.dataset;
      if (preferred ?? tab)
        selectTab(content, preferred ?? tab ?? 'overview', Boolean(preferred));
      if (device) selectOption(content, 'device', 'device-panel', device);
      if (storyVersion)
        selectOption(content, 'story-version', 'version-panel', storyVersion);
      const devicePanel = button.closest('[data-device-panel]');
      if (workers && devicePanel)
        selectOption(devicePanel, 'workers', 'worker-stat', workers);
    },
    { signal },
  );
}

export function mountEvidence(signal: AbortSignal) {
  const dialog = document.querySelector('#work-dialog');
  const close = document.querySelector('#work-close');
  const title = document.querySelector('#work-title');
  const kicker = document.querySelector('#work-kicker');
  const content = document.querySelector('#work-content');
  if (
    !(dialog instanceof HTMLDialogElement) ||
    !(close instanceof HTMLElement) ||
    !title ||
    !kicker ||
    !(content instanceof HTMLElement)
  )
    return;

  const open = bindDialog(dialog, close, signal);
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-open-project], [data-open-story]',
  )) {
    const template = document.getElementById(
      `evidence-${button.dataset.openProject ?? button.dataset.openStory ?? ''}`,
    );
    if (!(template instanceof HTMLTemplateElement)) continue;
    button.addEventListener(
      'click',
      () => {
        title.textContent = template.dataset.title ?? '';
        kicker.textContent = template.dataset.kicker ?? '';
        content.replaceChildren(template.content.cloneNode(true));
        selectTab(content, button.dataset.openTab ?? 'overview');
        open(button);
      },
      { signal },
    );
  }
  bindTabs(content, signal);
  bindControls(content, signal);
  dialog.addEventListener(
    'close',
    () => {
      content.replaceChildren();
    },
    { signal },
  );
}
