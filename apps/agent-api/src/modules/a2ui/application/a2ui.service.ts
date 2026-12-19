import { Injectable } from '@nestjs/common';
import type {
  A2uiActionPayload,
  A2uiMessage,
  A2uiSurfaceState,
  AskUserQuestionPayload,
} from '@repo/shared-types';
import type { ToolExecutionRecord } from '../../orchestration/domain/agent-state';
import { resolveA2uiAction, type ResolvedA2uiAction } from '../domain/a2ui-action.resolver';
import {
  foldA2uiMessagesToSurfaces,
  validateA2uiMessages,
} from '../domain/a2ui-catalog.validator';
import {
  buildElicitationSurfaceMessages,
  buildToolResultSurfaceMessages,
} from '../domain/a2ui-surface.builder';

@Injectable()
export class A2uiService {
  buildElicitation(question: AskUserQuestionPayload): A2uiMessage[] {
    return validateA2uiMessages(buildElicitationSurfaceMessages(question));
  }

  buildToolResult(
    execution: ToolExecutionRecord,
    allowedTools: ReadonlySet<string>,
  ): A2uiMessage[] {
    return validateA2uiMessages(buildToolResultSurfaceMessages(execution, allowedTools));
  }

  resolveAction(action: A2uiActionPayload): ResolvedA2uiAction {
    return resolveA2uiAction(action);
  }

  foldToSurfaces(messages: readonly A2uiMessage[]): A2uiSurfaceState[] {
    return foldA2uiMessagesToSurfaces(messages);
  }
}
