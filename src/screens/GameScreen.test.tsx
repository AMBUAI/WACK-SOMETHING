import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameScreen } from './GameScreen';
import { DEFAULT_MOLE_URI } from '../game/defaultMole';
import { HOLE_COUNT, POINTS_PER_HIT } from '../game/engine';

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const PHOTO = `data:image/jpeg;base64,${'Z'.repeat(120)}`;

let container: HTMLDivElement;
let root: Root;

function render(props: Partial<Parameters<typeof GameScreen>[0]> = {}) {
  root.render(
    <GameScreen
      moleUri={DEFAULT_MOLE_URI}
      bestScore={0}
      settings={{ sound: false, vibration: false }}
      onRoundEnd={vi.fn()}
      {...props}
    />,
  );
}

const settle = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

function tap(cell: Element) {
  return act(async () => {
    cell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

function scoreText(): string {
  return container.querySelector('.stat .stat__value')?.textContent ?? '';
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('the 5x5 board', () => {
  it('renders exactly 25 holes numbered 0..24', async () => {
    await act(async () => {
      render();
    });

    const cells = Array.from(container.querySelectorAll('[data-hole]'));
    expect(cells).toHaveLength(HOLE_COUNT);
    expect(cells.map((cell) => cell.getAttribute('data-hole'))).toEqual(
      Array.from({ length: HOLE_COUNT }, (_, index) => String(index)),
    );
    expect(container.querySelectorAll('.pit')).toHaveLength(25);
    expect(container.querySelectorAll('.mound')).toHaveLength(25);
  });

  it('is declared as a fixed 5 column x 5 row grid in the stylesheet', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');
    expect(css).toMatch(/grid-template-columns:\s*repeat\(5,\s*1fr\)/);
    expect(css).toMatch(/grid-template-rows:\s*repeat\(5,\s*1fr\)/);
  });
});

describe('gameplay on the board', () => {
  it('pops a mole up inside a hole of the grid and scores a tap once', async () => {
    await act(async () => {
      render();
    });

    expect(container.querySelectorAll('.mole')).toHaveLength(0);

    await settle(900); // first mole appears after ~420ms

    const board = container.querySelector('.board');
    expect(board).not.toBeNull();

    const hotCells = Array.from(container.querySelectorAll('[data-active="true"]'));
    expect(hotCells.length).toBeGreaterThanOrEqual(1);

    const moleImages = Array.from(container.querySelectorAll('img.mole'));
    expect(moleImages).toHaveLength(hotCells.length);
    for (const image of moleImages) {
      // Every mole image lives inside a hole of the board — never outside the grid.
      expect(board?.contains(image)).toBe(true);
      expect(image.getAttribute('src')).toBe(DEFAULT_MOLE_URI);
      expect(image.closest('[data-hole]')).not.toBeNull();
    }

    const target = hotCells[0];
    await tap(target);

    expect(scoreText()).toBe(String(POINTS_PER_HIT));
    expect(target.getAttribute('data-active')).toBe('false');
    expect(container.querySelectorAll('img.mole').length).toBeLessThan(hotCells.length + 1);
  });

  it('does not score or crash when an empty hole is tapped repeatedly', async () => {
    await act(async () => {
      render();
    });

    const cells = Array.from(container.querySelectorAll<HTMLElement>('[data-hole]'));
    // Tap every hole three times before any mole shows up.
    for (let round = 0; round < 3; round += 1) {
      for (const cell of cells) {
        if (cell.getAttribute('data-active') === 'true') continue;
        await tap(cell);
      }
    }

    expect(scoreText()).toBe('0');
    expect(container.querySelectorAll('[data-hole]')).toHaveLength(HOLE_COUNT);
  });

  it('keeps the HUD timer counting down from 60', async () => {
    await act(async () => {
      render();
    });

    const timeStats = container.querySelectorAll('.stat--time .stat__value');
    expect(timeStats[0]?.textContent).toBe('60');

    await settle(1600);
    const value = Number(timeStats[0]?.textContent);
    expect(value).toBeLessThanOrEqual(59);
    expect(value).toBeGreaterThanOrEqual(57);
  });

  it('uses the custom photo for every mole that appears', async () => {
    await act(async () => {
      render({ moleUri: PHOTO });
    });

    await settle(900);

    const images = Array.from(container.querySelectorAll<HTMLImageElement>('img.mole'));
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image.getAttribute('src')).toBe(PHOTO);
  });

  it('never shows more than four moles at once', async () => {
    await act(async () => {
      render();
    });

    for (let i = 0; i < 12; i += 1) {
      await settle(250);
      const active = container.querySelectorAll('[data-active="true"]');
      expect(active.length).toBeLessThanOrEqual(4);
      expect(container.querySelectorAll('img.mole').length).toBeLessThanOrEqual(4);
    }
  });
});
