// @vitest-environment node
import React from 'react';
// @ts-expect-error -- brak @types/react-dom w projekcie; używane tylko w teście
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Render tak jak w PWA: react-native → react-native-web.
// @ts-expect-error -- react-native-web nie ma typów
vi.mock('react-native', async () => await import('react-native-web'));

import { ChatMessageText } from '@/components/ChatMessageText';

describe('ChatMessageText — czysty tekst (K40)', () => {
  it('HTML, skrypt, markdown i link z odpowiedzi trenera nie stają się znacznikami', () => {
    const evil = '<img src=x onerror=alert(1)><script>alert(2)</script> **pogrubione** [klik](https://zly.example) https://zly.example';
    const html = renderToStaticMarkup(React.createElement(ChatMessageText, { text: evil, color: '#fff' }));
    expect(html).not.toMatch(/<img|<script|<a[\s>]|<strong|<b>/i);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('**pogrubione**');
    expect(html).toContain('[klik](https://zly.example)');
  });
});
