'use client';

import type { ComponentProps, MouseEvent } from 'react';
import type { AssistantMode } from '@/features/assistant/types';
import { openYumiChat } from '@/features/yumi/pet-events';
import { Link } from '@/i18n/navigation';

const ASSISTANT_PATH_PATTERN = /\/assistant(\/|$)/;

export type YumiChatLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & {
  href: string;
  query?: string;
  mode?: AssistantMode;
};

export function YumiChatLink({ href, query, mode, onClick, ...props }: YumiChatLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) {
      return;
    }
    if (typeof window !== 'undefined' && ASSISTANT_PATH_PATTERN.test(window.location.pathname)) {
      return;
    }
    event.preventDefault();
    openYumiChat({
      ...(query ? { query } : {}),
      ...(mode ? { mode } : {}),
    });
  }

  return <Link href={href} prefetch={false} onClick={handleClick} {...props} />;
}
