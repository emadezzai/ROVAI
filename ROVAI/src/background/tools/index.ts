import { TOOLS, register, get, list, execute, clear } from './registry';
import { createToolContext } from './context';
import { formatForLLM, countTokensRough } from './formatter';
import { requestPermission } from './permissions';

// Import all tools so their top-level register() calls run
import './browser-act';
import './browser-read';
import './page-snapshot';
import './navigate';
import './open-page';
import './close-tabs';
import './group-tabs';
import './search-history';
import './search-bookmarks';
import './search-tabs';
import './take-screenshot';
import './get-url-content';
import './download';
import './manage-cookies';
import './search-browser';
import './create-file';
import './export-conversation';
import './manage-tab';
import './ungroup-tabs';
import './list-tab-groups';
import './list-bookmarks';
import './get-page-html';
import './get-selection';
import './find-elements';
import './search-web';
import './clear-browsing-data';
import './manage-permissions';
import './voice-browser-control';
import './generate-image';
import './manage-memories';
import './schedule-task';
import './ask-user';
import './monitor-page';
import './perplexify-page';
import './export-trace';
import './tab-digest';
import './task-complete';
import './browser-act-batch';
import './spawn-subagent';
import './cancel-subagent';

export function initTools(): void {
  // Tools are registered by their module imports
}

export {
  TOOLS,
  register,
  get,
  list,
  execute,
  clear,
  createToolContext,
  formatForLLM,
  countTokensRough,
  requestPermission,
};
