import { createRoot } from 'react-dom/client';
import { FabWidget } from '@/pages/assistant';
import { WIDGET_HOST_ID, type WidgetConfig } from '@/shared/config';
import { shadowWidgetStyles } from './styles/widgetStyles';

export function mountWidget(config: WidgetConfig): void {
  if (document.getElementById(WIDGET_HOST_ID)) {
    return;
  }

  const host = document.createElement('div');
  host.id = WIDGET_HOST_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = shadowWidgetStyles;
  shadowRoot.appendChild(styleEl);

  const mountNode = document.createElement('div');
  shadowRoot.appendChild(mountNode);

  createRoot(mountNode).render(<FabWidget config={config} />);
}
