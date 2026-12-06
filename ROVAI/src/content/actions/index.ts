/* eslint-disable @typescript-eslint/no-explicit-any */
// Action dispatch table — registers and routes all DOM tool actions.

import { click, doubleClick, tripleClick, rightClick } from './click';
import { type } from './type';
import { scroll, scrollTo, scrollToElement, scrollBy } from './scroll';
import { fill } from './fill';
import { select } from './select';
import { press } from './press';
import { drag } from './drag';
import { hover } from './hover';
import { wait } from './wait';
import { read } from './read';
import { screenshot } from './screenshot';

export type ActionHandler = (args: any) => Promise<any>;

// Disallow bare any warnings for the generic dispatch map
/* eslint-disable @typescript-eslint/no-explicit-any */
export const ACTIONS: Record<string, ActionHandler> = {
  click,
  doubleClick,
  tripleClick,
  rightClick,
  type,
  scroll,
  scrollTo,
  scrollToElement,
  scrollBy,
  fill,
  select,
  press,
  drag,
  hover,
  wait,
  read,
  screenshot,

  // Aliases for agent / snake_case compatibility
  getContent: read,
  GET_CONTENT: read,
  double_click: doubleClick,
  triple_click: tripleClick,
  right_click: rightClick,
  scroll_to: scrollTo,
  scroll_to_element: scrollToElement,
  scroll_by: scrollBy,
  take_screenshot: screenshot,
  click_at: click,
  type_at: type,
  fill_input: fill,
  select_option: select,
};

export async function execute(actionName: string, args: any = {}): Promise<any> {
  const fn = ACTIONS[actionName];
  if (!fn) {
    throw new Error(`Unknown action: ${actionName}`);
  }
  return await fn(args);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export {
  click,
  doubleClick,
  tripleClick,
  rightClick,
  type,
  scroll,
  scrollTo,
  scrollToElement,
  scrollBy,
  fill,
  select,
  press,
  drag,
  hover,
  wait,
  read,
  screenshot,
};
