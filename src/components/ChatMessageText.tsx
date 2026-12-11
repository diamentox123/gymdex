/**
 * Treść wiadomości czatu jako czysty tekst (K40, model zagrożeń: XSS przez
 * odpowiedź trenera). Bez HTML, markdownu i klikalnych linków — tylko węzeł
 * tekstowy React, który zawsze jest escapowany.
 */
import React from 'react';
import { Text } from 'react-native';

export function ChatMessageText({ text, color }: { text: string; color: string }) {
  return (
    <Text selectable dataDetectorType="none" style={{ color, fontSize: 15, lineHeight: 21 }}>
      {String(text)}
    </Text>
  );
}
