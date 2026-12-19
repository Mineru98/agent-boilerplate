import componentsCss from '@repo/ui/components.css?inline';
import tokensCss from '@repo/ui/tokens.css?inline';
import { createRoot } from 'react-dom/client';
import { FabWidget, type WidgetConfig } from './FabWidget';
import widgetCss from './widget.css?inline';

const HOST_ID = 'tds-agent-fab-host';

function resolveScriptConfig(): WidgetConfig {
  const current =
    (document.currentScript as HTMLScriptElement | null) ||
    document.querySelector<HTMLScriptElement>('script[data-agent-api]') ||
    document.querySelector<HTMLScriptElement>('script[src*="widget.js"]');

  return {
    authEndpoint: (current?.dataset.authEndpoint || 'http://localhost:8080').replace(/\/+$/, ''),
    agentApi: (current?.dataset.agentApi || 'http://localhost:3002').replace(/\/+$/, ''),
  };
}

function mountWidget(config: WidgetConfig): void {
  if (document.getElementById(HOST_ID)) {
    return;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = `${tokensCss}\n${componentsCss}\n${widgetCss}`;
  shadowRoot.appendChild(styleEl);

  const mountNode = document.createElement('div');
  shadowRoot.appendChild(mountNode);

  createRoot(mountNode).render(<FabWidget config={config} />);
}

const config = resolveScriptConfig();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mountWidget(config), { once: true });
} else {
  mountWidget(config);
}
