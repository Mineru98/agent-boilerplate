import { Injectable } from '@nestjs/common';
import {
  ALLOWED_MCP_TOOLS,
  DELETE_DENIED_MESSAGE,
  DENIED_DELETE_TOOLS,
  type AllowedMcpToolName,
  type JwtClaims,
  type McpToolDescriptor,
  type PolicyDecision,
  TOOL_POLICY_TABLE,
} from '@repo/shared-types';

function isAllowedToolName(name: string): name is AllowedMcpToolName {
  return (ALLOWED_MCP_TOOLS as readonly string[]).includes(name);
}

function isDeniedDeleteTool(name: string): boolean {
  return (DENIED_DELETE_TOOLS as readonly string[]).includes(name);
}

@Injectable()
export class PolicyEngine {
  evaluate(claims: JwtClaims, toolName: string): PolicyDecision {
    if (isDeniedDeleteTool(toolName)) {
      return {
        kind: 'deny',
        tool: toolName,
        code: 'DELETE_FORBIDDEN',
        message: DELETE_DENIED_MESSAGE,
      };
    }

    if (!isAllowedToolName(toolName)) {
      return {
        kind: 'deny',
        tool: toolName,
        code: 'UNKNOWN_TOOL',
        message: `등록되지 않은 MCP 툴입니다: ${toolName}`,
      };
    }

    const rule = TOOL_POLICY_TABLE[toolName];

    if (!rule.allowedActors.includes(claims.actor_type)) {
      return {
        kind: 'deny',
        tool: toolName,
        code: 'ACTOR_FORBIDDEN',
        message: `현재 주체(${claims.actor_type})는 ${toolName} 툴을 호출할 수 없습니다.`,
      };
    }

    if (!rule.allowedRoles.includes(claims.role)) {
      return {
        kind: 'deny',
        tool: toolName,
        code: 'ROLE_FORBIDDEN',
        message: `현재 역할(${claims.role})로는 ${toolName} 툴을 실행할 수 없습니다.`,
      };
    }

    return { kind: 'allow', tool: toolName, rule };
  }

  filterAllowed(
    claims: JwtClaims,
    descriptors: readonly McpToolDescriptor[],
  ): McpToolDescriptor[] {
    return descriptors.filter((tool) => this.evaluate(claims, tool.name).kind === 'allow');
  }
}
