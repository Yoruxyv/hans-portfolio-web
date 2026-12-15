// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { byId } from '@/shared/by-id';
function copyWithSelection(value: string, label: string): boolean {
  const previous = document.activeElement;
  const text = document.createElement('textarea');
  text.value = value;
  text.readOnly = true;
  text.tabIndex = -1;
  text.setAttribute('aria-label', label);
  text.className = 'copy-selection';
  document.body.append(text);
  try {
    text.focus({ preventScroll: true });
    text.select();
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Safari and insecure contexts can reject the Clipboard API.
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    text.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
}

async function copyEmail(value: string, label: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return copyWithSelection(value, label);
  }
}

/** Bind the rendered email and announce copy status. The page signal owns the timer. */
export function mountContact(signal: AbortSignal) {
  const button = document.querySelector<HTMLButtonElement>('button[data-copy-email]');
  const status = byId('contact-status');
  const email = button?.dataset.copyEmail;
  if (!button || !email || !status) return;
  let timer = 0;
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer);
    },
    { once: true },
  );

  const update = (copied: boolean) => {
    button.removeAttribute('aria-busy');
    if (signal.aborted) return;
    button.dataset.copyState = copied ? 'copied' : 'idle';
    status.dataset.copyFeedback = copied ? 'success' : 'error';
    status.textContent =
      (copied ? button.dataset.copiedLabel : button.dataset.copyFallback) ?? email;
    if (copied)
      timer = window.setTimeout(() => {
        button.dataset.copyState = 'idle';
        status.textContent = '';
        status.dataset.copyFeedback = 'idle';
      }, 2600);
  };

  button.addEventListener(
    'click',
    () => {
      if (button.getAttribute('aria-busy') === 'true') return;
      clearTimeout(timer);
      button.setAttribute('aria-busy', 'true');
      copyEmail(email, button.dataset.selectionLabel ?? email)
        .then(update)
        .catch(() => {
          update(false);
        });
    },
    { signal },
  );
}
