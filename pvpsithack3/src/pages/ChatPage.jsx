import React from 'react';
import { ChatWorkspace } from '../components/chat/ChatWorkspace';

export function ChatPage({ defaultMode = 'quick_answer', pageTitle = 'AI Research & Learning Chat' }) {
  return <ChatWorkspace defaultMode={defaultMode} pageTitle={pageTitle} />;
}
