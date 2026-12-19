import componentsCss from '@repo/ui/components.css?inline';
import tokensCss from '@repo/ui/tokens.css?inline';
import a2uiMotionCss from '@/features/a2ui/ui/a2ui-motion.css?inline';
import askUserCss from '@/features/ask-user/ui/ask-user.css?inline';
import slashCommandCss from '@/features/slash-command/ui/slash-command.css?inline';
import markdownCss from '@/shared/ui/markdown/markdown.css?inline';
import chatHistoryCss from '@/widgets/chat-history/ui/chat-history.css?inline';
import chatViewCss from '@/widgets/chat-view/ui/chat-view.css?inline';
import fabShellCss from '@/widgets/fab-shell/ui/fab-shell.css?inline';

export const shadowWidgetStyles = [
  tokensCss,
  componentsCss,
  fabShellCss,
  chatHistoryCss,
  chatViewCss,
  markdownCss,
  slashCommandCss,
  askUserCss,
  a2uiMotionCss,
].join('\n');
