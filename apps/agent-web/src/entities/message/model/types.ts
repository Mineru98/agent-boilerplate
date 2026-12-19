import type { AskUserQuestionPayload } from '@repo/shared-types';

export interface ToolBadgeState {
  label: string;
  error?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolBadge?: ToolBadgeState;
  blocked?: boolean;
  askQuestion?: AskUserQuestionPayload;
  askStatus?: 'pending' | 'confirmed' | 'cancelled';
  askSummary?: string;
}
