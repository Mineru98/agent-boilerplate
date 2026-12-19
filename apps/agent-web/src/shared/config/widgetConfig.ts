export interface WidgetConfig {
  authEndpoint: string;
  agentApi: string;
}

export const WIDGET_HOST_ID = 'tds-agent-fab-host';

export function resolveScriptConfig(): WidgetConfig {
  const current =
    (document.currentScript as HTMLScriptElement | null) ||
    document.querySelector<HTMLScriptElement>('script[data-agent-api]') ||
    document.querySelector<HTMLScriptElement>('script[src*="widget.js"]');

  return {
    authEndpoint: (current?.dataset.authEndpoint || 'http://localhost:8080').replace(/\/+$/, ''),
    agentApi: (current?.dataset.agentApi || 'http://localhost:3002').replace(/\/+$/, ''),
  };
}
