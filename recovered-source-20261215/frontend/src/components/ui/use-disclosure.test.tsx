// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useConfirmDialog } from './use-confirm-dialog';
import { useDisclosure } from './use-disclosure';

afterEach(cleanup);

function DisclosureHarness() {
  const { open, setOpen, menuRef, trigger, menuId } = useDisclosure();
  return (
    <div>
      <button type="button">Outside</button>
      <div ref={menuRef}>
        <button type="button" ref={trigger} aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen(!open)}>
          Menu
        </button>
        {open && <div id={menuId}><button type="button">Item</button></div>}
      </div>
    </div>
  );
}

function ConfirmHarness() {
  const { open, setOpen, close, triggerRef, cancelRef } = useConfirmDialog();
  return (
    <div>
      <button type="button" ref={triggerRef} onClick={() => setOpen(true)}>Delete</button>
      {open && (
        <div role="alertdialog" aria-label="Confirm">
          <button type="button" ref={cancelRef} onClick={close}>Cancel</button>
          <button type="button">Confirm</button>
        </div>
      )}
    </div>
  );
}

it('closes a disclosure on outside pointerdown and restores focus on Escape', () => {
  render(<DisclosureHarness />);
  const trigger = screen.getByRole('button', { name: 'Menu' });
  fireEvent.click(trigger);
  expect(screen.getByRole('button', { name: 'Item' })).toBeVisible();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('button', { name: 'Item' })).toBeNull();
  expect(document.activeElement).toBe(trigger);

  fireEvent.click(trigger);
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
  expect(screen.queryByRole('button', { name: 'Item' })).toBeNull();
});

function TernaryConfirmHarness() {
  const { open, setOpen, close, triggerRef, cancelRef } = useConfirmDialog();
  return (
    <div>
      {open ? (
        <div role="alertdialog" aria-label="Confirm">
          <button type="button" ref={cancelRef} onClick={close}>Cancel</button>
          <button type="button" onClick={() => setOpen(false)}>Confirm</button>
        </div>
      ) : (
        <button type="button" ref={triggerRef} onClick={() => setOpen(true)}>Withdraw</button>
      )}
    </div>
  );
}

it('focuses cancel when confirm dialog opens and restores focus to trigger on Escape', () => {
  render(<ConfirmHarness />);
  const trigger = screen.getByRole('button', { name: 'Delete' });
  fireEvent.click(trigger);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('restores focus after remounting a ternary-unmounted trigger on Cancel and Escape', () => {
  render(<TernaryConfirmHarness />);
  fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
  expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  expect(document.activeElement).toBe(cancel);

  fireEvent.click(cancel);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Withdraw' }));

  fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Withdraw' }));
});
