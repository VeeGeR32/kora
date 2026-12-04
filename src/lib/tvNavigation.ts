import { useEffect, useRef } from 'react';

export type TvDirection = 'up' | 'down' | 'left' | 'right';

export interface TvRemoteCallbacks {
  onBack?: () => boolean | void;
  onPlayPause?: () => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  onSeekDelta?: (deltaSec: number) => void;
  onVolumeDelta?: (delta: number) => void;
  onToggleMute?: () => void;
  onUserActivity?: () => void;
  disabled?: boolean;
}

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable;
}

function isVisibleFocusable(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  if (el.getAttribute('data-tv-disabled') === 'true') return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') {
    return false;
  }
  return true;
}

function getActiveScopeRoot(): ParentNode {
  const modals = Array.from(document.querySelectorAll<HTMLElement>('[data-tv-scope="modal"]')).filter(
    (m) => {
      const r = m.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }
  );
  if (modals.length > 0) {
    return modals[modals.length - 1];
  }
  return document.querySelector('[data-tv-root="true"]') || document.body;
}

export function getAllTvFocusables(scope?: ParentNode): HTMLElement[] {
  const root = scope || getActiveScopeRoot();
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-tv-focusable="true"]'));
  return nodes.filter(isVisibleFocusable);
}

export function focusTvElement(el: HTMLElement | null, scroll = true): boolean {
  if (!el || !isVisibleFocusable(el)) return false;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  if (scroll) {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    } catch {
      el.scrollIntoView();
    }
  }
  return true;
}

export function focusFirstTvElement(scope?: ParentNode): boolean {
  const candidates = getAllTvFocusables(scope);
  if (candidates.length === 0) return false;
  const preferred =
    candidates.find((c) => c.getAttribute('data-tv-autofocus') === 'true') ||
    candidates.find((c) => c.closest('[data-tv-zone="content"]')) ||
    candidates[0];
  return focusTvElement(preferred, false);
}

function scoreCandidate(
  currentRect: DOMRect,
  candRect: DOMRect,
  dir: TvDirection,
  sameRowBonus: boolean
): number {
  const cx = currentRect.left + currentRect.width / 2;
  const cy = currentRect.top + currentRect.height / 2;
  const tx = candRect.left + candRect.width / 2;
  const ty = candRect.top + candRect.height / 2;

  const dx = tx - cx;
  const dy = ty - cy;

  // Must lie strictly in the requested direction
  if (dir === 'right' && dx <= 4) return Infinity;
  if (dir === 'left' && dx >= -4) return Infinity;
  if (dir === 'down' && dy <= 4) return Infinity;
  if (dir === 'up' && dy >= -4) return Infinity;

  let primary = 0;
  let secondary = 0;
  let hasOverlap = false;

  if (dir === 'right' || dir === 'left') {
    primary = Math.abs(dx);
    secondary = Math.abs(dy);
    const vOverlap =
      Math.min(currentRect.bottom, candRect.bottom) - Math.max(currentRect.top, candRect.top);
    hasOverlap = vOverlap > Math.min(currentRect.height, candRect.height) * 0.2;
    // Reject steep diagonal jumps if not overlapping vertically unless nothing else exists
    if (!hasOverlap && secondary > primary * 2.2) {
      return primary + secondary * 6.5;
    }
  } else {
    primary = Math.abs(dy);
    secondary = Math.abs(dx);
    const hOverlap =
      Math.min(currentRect.right, candRect.right) - Math.max(currentRect.left, candRect.left);
    hasOverlap = hOverlap > Math.min(currentRect.width, candRect.width) * 0.15;
    if (!hasOverlap && secondary > primary * 2.4) {
      return primary + secondary * 5.2;
    }
  }

  // Primary axis distance + weighted perpendicular drift
  let score = primary + secondary * (hasOverlap ? 1.15 : 2.9);
  if (sameRowBonus) {
    score *= 0.72;
  }
  return score;
}

export function moveTvFocus(dir: TvDirection): boolean {
  const scope = getActiveScopeRoot();
  const candidates = getAllTvFocusables(scope);
  if (candidates.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    return focusFirstTvElement(scope);
  }

  const curZone = active.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') || '';
  const curRow = active.closest('[data-tv-row]')?.getAttribute('data-tv-row') || '';
  const curRect = active.getBoundingClientRect();

  // Special ergonomic zone transition: pressing Right from left Nav rail jumps to Content
  if (dir === 'right' && curZone === 'nav') {
    const contentCandidates = candidates.filter(
      (c) => c.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') === 'content'
    );
    if (contentCandidates.length > 0) {
      const remembered = contentCandidates.find(
        (c) => c.getAttribute('data-tv-last-content') === 'true'
      );
      if (remembered) return focusTvElement(remembered, true);
      let best: HTMLElement | null = null;
      let bestScore = Infinity;
      for (const c of contentCandidates) {
        const sc = scoreCandidate(curRect, c.getBoundingClientRect(), 'right', false);
        if (sc < bestScore) {
          bestScore = sc;
          best = c;
        }
      }
      if (best) return focusTvElement(best, true);
    }
  }

  // Special ergonomic zone transition: pressing Left from the leftmost edge of a content row focuses active Nav item
  if (dir === 'left' && curZone === 'content') {
    const rowItems = curRow
      ? candidates.filter(
          (c) =>
            c !== active &&
            c.closest('[data-tv-row]')?.getAttribute('data-tv-row') === curRow &&
            c.getBoundingClientRect().left < curRect.left - 4
        )
      : [];
    if (curRow && rowItems.length === 0) {
      // Check if there is any content element strictly to the left in the same horizontal band
      const leftContentSameBand = candidates.filter((c) => {
        if (c === active) return false;
        if (c.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') !== 'content') return false;
        const r = c.getBoundingClientRect();
        const vOverlap = Math.min(curRect.bottom, r.bottom) - Math.max(curRect.top, r.top);
        return r.right <= curRect.left + 8 && vOverlap > 12;
      });
      if (leftContentSameBand.length === 0) {
        const navActive =
          candidates.find(
            (c) =>
              c.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') === 'nav' &&
              c.getAttribute('data-tv-nav-active') === 'true'
          ) ||
          candidates.find(
            (c) => c.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') === 'nav'
          );
        if (navActive) {
          // Remember where we came from in content!
          document
            .querySelectorAll('[data-tv-last-content="true"]')
            .forEach((n) => n.removeAttribute('data-tv-last-content'));
          active.setAttribute('data-tv-last-content', 'true');
          return focusTvElement(navActive, true);
        }
      }
    }
  }

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    if (cand === active) continue;

    // Keep Up/Down navigation inside Nav rail when currently focused in Nav rail
    if ((dir === 'up' || dir === 'down') && curZone === 'nav') {
      if (cand.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') !== 'nav') continue;
    }

    const candRow = cand.closest('[data-tv-row]')?.getAttribute('data-tv-row') || '';
    const sameRowBonus =
      (dir === 'left' || dir === 'right') && Boolean(curRow) && curRow === candRow;

    const score = scoreCandidate(curRect, cand.getBoundingClientRect(), dir, sameRowBonus);
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  if (best && Number.isFinite(bestScore)) {
    if (best.closest('[data-tv-zone]')?.getAttribute('data-tv-zone') === 'content') {
      document
        .querySelectorAll('[data-tv-last-content="true"]')
        .forEach((n) => n.removeAttribute('data-tv-last-content'));
      best.setAttribute('data-tv-last-content', 'true');
    }
    return focusTvElement(best, true);
  }

  return false;
}

function isBackKeyEvent(e: KeyboardEvent): boolean {
  const k = e.key;
  const code = e.keyCode || e.which;
  if (
    k === 'Escape' ||
    k === 'BrowserBack' ||
    k === 'GoBack' ||
    k === 'XF86Back' ||
    code === 10009 || // Samsung Tizen Return
    code === 461 || // LG webOS Back
    code === 4 || // Android TV Back
    code === 166
  ) {
    return true;
  }
  if (k === 'Backspace' && !isEditableElement(document.activeElement)) {
    return true;
  }
  return false;
}

export function useTvRemoteNavigation(callbacks: TvRemoteCallbacks) {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    if (callbacks.disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const cb = cbRef.current;
      cb.onUserActivity?.();

      const activeEl = document.activeElement as HTMLElement | null;
      const editing = isEditableElement(activeEl);
      const code = e.keyCode || e.which;

      // 1. Hardware Media Keys (Smart TV remotes & keyboards)
      if (e.key === 'MediaPlayPause' || code === 179 || e.key === 'MediaPlay' || code === 415 || e.key === 'MediaPause' || code === 19) {
        e.preventDefault();
        cb.onPlayPause?.();
        return;
      }
      if (e.key === 'MediaTrackNext' || code === 176) {
        e.preventDefault();
        cb.onNextTrack?.();
        return;
      }
      if (e.key === 'MediaTrackPrevious' || code === 177) {
        e.preventDefault();
        cb.onPrevTrack?.();
        return;
      }
      if (e.key === 'MediaFastForward' || code === 417) {
        e.preventDefault();
        cb.onSeekDelta?.(15);
        return;
      }
      if (e.key === 'MediaRewind' || code === 412) {
        e.preventDefault();
        cb.onSeekDelta?.(-15);
        return;
      }

      // 2. Back / Return across Samsung Tizen, LG webOS, Android TV & Desktop
      if (isBackKeyEvent(e)) {
        if (editing && e.key === 'Escape') {
          activeEl?.blur();
        }
        e.preventDefault();
        cb.onBack?.();
        return;
      }

      // 3. Spacebar toggles Play/Pause when not typing inside a text field
      if ((e.key === ' ' || e.code === 'Space') && !editing) {
        // If focused on a button that specifically opts into Space-as-click, let Enter handle clicks & Space handle Play/Pause
        e.preventDefault();
        cb.onPlayPause?.();
        return;
      }

      // 4. Volume shortcuts when not typing
      if (!editing) {
        if (e.key === 'AudioVolumeUp' || e.key === '+' || e.key === '=') {
          e.preventDefault();
          cb.onVolumeDelta?.(0.1);
          return;
        }
        if (e.key === 'AudioVolumeDown' || e.key === '-') {
          e.preventDefault();
          cb.onVolumeDelta?.(-0.1);
          return;
        }
        if (e.key === 'AudioVolumeMute' || e.key.toLowerCase() === 'm') {
          e.preventDefault();
          cb.onToggleMute?.();
          return;
        }
        if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          cb.onNextTrack?.();
          return;
        }
        if (e.key.toLowerCase() === 'p') {
          e.preventDefault();
          cb.onPrevTrack?.();
          return;
        }
      }

      // 5. D-Pad directional spatial navigation
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        // Inside a text input: allow Left/Right caret movement, use Up/Down to escape input
        if (editing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          return;
        }
        // Custom seekbar handling: elements with data-tv-seekbar="true" handle Left/Right themselves
        if (
          activeEl?.getAttribute('data-tv-seekbar') === 'true' &&
          (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        ) {
          e.preventDefault();
          cb.onSeekDelta?.(e.key === 'ArrowRight' ? 10 : -10);
          return;
        }
        e.preventDefault();
        const dir: TvDirection =
          e.key === 'ArrowUp'
            ? 'up'
            : e.key === 'ArrowDown'
            ? 'down'
            : e.key === 'ArrowLeft'
            ? 'left'
            : 'right';
        moveTvFocus(dir);
        return;
      }

      // 6. Enter / OK triggers click on focused element if not a native button/input
      if (e.key === 'Enter' && activeEl && !editing) {
        if (activeEl.tagName !== 'BUTTON' && activeEl.tagName !== 'A') {
          e.preventDefault();
          activeEl.click();
        }
      }
    };

    const onPointerActivity = () => {
      cbRef.current.onUserActivity?.();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousemove', onPointerActivity, { passive: true });
    window.addEventListener('mousedown', onPointerActivity, { passive: true });

    // Gamepad API loop (PS5 / Xbox / Android TV Bluetooth controllers)
    let rafId = 0;
    let lastGamepadActionAt = 0;
    const prevButtons: Record<number, boolean> = {};

    const pollGamepad = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && Array.from(pads).find((p) => Boolean(p && p.connected));
      if (pad) {
        const now = performance.now();
        const canRepeat = now - lastGamepadActionAt > 175;
        const axisX = pad.axes[0] || 0;
        const axisY = pad.axes[1] || 0;

        const up = pad.buttons[12]?.pressed || axisY < -0.55;
        const down = pad.buttons[13]?.pressed || axisY > 0.55;
        const left = pad.buttons[14]?.pressed || axisX < -0.55;
        const right = pad.buttons[15]?.pressed || axisX > 0.55;

        if (canRepeat && (up || down || left || right)) {
          lastGamepadActionAt = now;
          cbRef.current.onUserActivity?.();
          if (up) moveTvFocus('up');
          else if (down) moveTvFocus('down');
          else if (left) moveTvFocus('left');
          else if (right) moveTvFocus('right');
        }

        const justPressed = (idx: number) => {
          const pressed = Boolean(pad.buttons[idx]?.pressed);
          const was = Boolean(prevButtons[idx]);
          prevButtons[idx] = pressed;
          return pressed && !was;
        };

        if (justPressed(0)) {
          // A / Cross -> OK
          cbRef.current.onUserActivity?.();
          const el = document.activeElement as HTMLElement | null;
          el?.click();
        }
        if (justPressed(1)) {
          // B / Circle -> Back
          cbRef.current.onUserActivity?.();
          cbRef.current.onBack?.();
        }
        if (justPressed(3) || justPressed(9)) {
          // Y / Start -> Play/Pause
          cbRef.current.onUserActivity?.();
          cbRef.current.onPlayPause?.();
        }
        if (justPressed(5)) {
          // RB -> Next
          cbRef.current.onUserActivity?.();
          cbRef.current.onNextTrack?.();
        }
        if (justPressed(4)) {
          // LB -> Prev
          cbRef.current.onUserActivity?.();
          cbRef.current.onPrevTrack?.();
        }
      }
      rafId = window.requestAnimationFrame(pollGamepad);
    };

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      rafId = window.requestAnimationFrame(pollGamepad);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousemove', onPointerActivity);
      window.removeEventListener('mousedown', onPointerActivity);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [callbacks.disabled]);
}
