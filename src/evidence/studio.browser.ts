// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { pageDialog } from '@/browser/dialogs';

const tabs = (root: Element) => [
  ...root.querySelectorAll<HTMLElement>('[data-studio-tab]'),
];

function selectTab(root: Element, id: string, focus = false) {
  for (const button of tabs(root)) {
    const active = button.dataset.studioTab === id;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    if (active && focus) button.focus();
  }
  if (id === 'lab') {
    for (const observations of root.querySelectorAll<HTMLDetailsElement>(
      'details.lab-observations',
    ))
      observations.open = false;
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
  listeners(signal)(content, 'keydown', (event) => {
    const key = ['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(event.key);
    if (key < 0) return;
    const items = tabs(content);
    const position = items.findIndex((tab) => tab === event.target);
    if (position < 0) return;
    const size = items.length;
    const next = [(position + 1) % size, (position + size - 1) % size, 0, size - 1][
      key
    ];
    const id = items[next ?? position]?.dataset.studioTab;
    if (!id) return;
    event.preventDefault();
    selectTab(content, id, true);
  });
}

/** Restore the active device and worker count after replacing the dialog body. */
function bindControls(content: HTMLElement, signal: AbortSignal) {
  let device: string | undefined;
  let workers: string | undefined;
  const current = () =>
    content.querySelector<HTMLElement>('[data-device-panel]:not([hidden])');
  const observations = () =>
    current()?.querySelector<HTMLDetailsElement>('.lab-observations');
  const restore = () => {
    device ??= current()?.dataset.devicePanel;
    if (!device) return;
    selectOption(content, 'device', 'device-panel', device);
    const panel = current();
    if (!panel) return;
    workers ??= panel.querySelector<HTMLElement>('[data-workers][aria-pressed="true"]')
      ?.dataset.workers;
    if (workers) selectOption(panel, 'workers', 'worker-stat', workers);
  };

  listeners(signal)(content, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const data = event.target.closest('button')?.dataset;
    if (!data) return;
    const tab = data.selectTab ?? data.studioTab;
    if (tab) selectTab(content, tab, !!data.selectTab);
    if (data.storyVersion)
      selectOption(content, 'story-version', 'version-panel', data.storyVersion);
    if (data.device || data.workers) {
      const expanded = observations()?.open;
      device = data.device ?? device;
      workers = data.workers ?? workers;
      restore();
      const next = observations();
      if (next) next.open = expanded ?? false;
    }
  });
  return restore;
}

/** Bind the rendered evidence dialogs for the lifetime of the page signal. */
export function mountEvidence(signal: AbortSignal) {
  const viewer = pageDialog('work-dialog', signal);
  const title = byId('work-title');
  const kicker = byId('work-kicker');
  const content = byId('work-content');
  if (!viewer || !title || !kicker || !content) return;

  const on = listeners(signal);
  const restoreBenchmark = bindControls(content, signal);
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-open-project], [data-open-story]',
  )) {
    const { openProject, openStory } = button.dataset;
    const key = openProject ? `project-${openProject}` : `story-${openStory ?? ''}`;
    const template = byId('evidence-' + key);
    if (!(template instanceof HTMLTemplateElement)) continue;
    on(button, 'click', () => {
      title.textContent = template.dataset.title ?? '';
      kicker.textContent = template.dataset.kicker ?? '';
      content.replaceChildren(template.content.cloneNode(true));
      restoreBenchmark();
      selectTab(content, button.dataset.openTab ?? 'overview');
      viewer.show(button);
    });
  }
  bindTabs(content, signal);
  on(viewer.dialog, 'close', () => {
    if (!viewer.dialog.open) content.replaceChildren();
  });
}
