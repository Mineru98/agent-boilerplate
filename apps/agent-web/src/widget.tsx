import { mountWidget } from '@/app';
import { resolveScriptConfig } from '@/shared/config';

const config = resolveScriptConfig();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mountWidget(config), { once: true });
} else {
  mountWidget(config);
}
