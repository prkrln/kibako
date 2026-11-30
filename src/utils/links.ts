import type { MouseEvent } from 'react';

/**
 * Opens a link in a new tab and explicitly moves focus to it on unmodified primary click.
 * Blocks navigation while Edit Mode is active, and falls back to native `<a target="_blank">`
 * if `window.open` is blocked.
 */
export function handleNewTabLinkClick(
  e: MouseEvent<HTMLElement>,
  url: string | undefined,
  editMode = false,
): void {
  if (editMode) {
    e.preventDefault();
    return;
  }

  const trimmed = url?.trim();
  if (!trimmed || trimmed === '#') {
    e.preventDefault();
    return;
  }

  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }

  e.preventDefault();
  const win = window.open(trimmed, '_blank');
  if (win) {
    win.opener = null;
    win.focus();
  }
}
