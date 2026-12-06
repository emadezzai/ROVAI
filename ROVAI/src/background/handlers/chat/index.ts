import { createScopedLogger } from '../../../shared/logger';
import { MSG } from '../../../shared/ipc/types';
import { handleUserPromptMessage } from '../../user-prompt';
import { handleUserAsk } from './ask';
import { handleSuggestFollowups } from './followups';
import { handleStudyVideo, handleVideoTranscriptReq } from './transcripts';
import {
  handleOpenSidecar,
  handleUserCancel,
  handleNtpQuery,
  handleOpenConversation,
  handleInflightStatus,
  handleNewChat,
  handleSeedHistory,
} from './session';

const log = createScopedLogger('handlers/chat');

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (msg.type === MSG.PING) return { ok: true, echo: 'PONG', type: MSG.PONG };
  if (handleUserPromptMessage(msg)) return { ok: true, type: msg.type };
  switch (msg.type) {
    case MSG.ROVAI_OPEN_SIDECAR: return handleOpenSidecar(msg.payload, sender);
    case MSG.STUDY_VIDEO: return handleStudyVideo(msg.payload);
    case MSG.VIDEO_TRANSCRIPT_REQ: return handleVideoTranscriptReq(msg.payload);
    case MSG.USER_CANCEL: return handleUserCancel(msg.payload);
    case MSG.NTP_QUERY: return handleNtpQuery(msg.payload, sender);
    case 'OPEN_CONVERSATION': return handleOpenConversation(msg.payload);
    case MSG.CHAT_INFLIGHT_STATUS: return handleInflightStatus(msg.payload);
    case 'NEW_CHAT': return handleNewChat(msg.payload);
    case MSG.SEED_HISTORY: return handleSeedHistory(msg.payload);
    case MSG.SUGGEST_FOLLOWUPS: return handleSuggestFollowups(msg.payload);
    case MSG.USER_ASK: return handleUserAsk(msg);
    default:
      log.debug(`chat ${msg.type}`, msg.payload);
      return { ok: true, echoedType: msg.type, payload: msg.payload };
  }
}
