import type { QuoteComment } from '../state/types';

/**
 * Turns queued comments into the block the model actually reads. Quotes stay
 * quoted so it can tell the passage apart from the note, and the user's own
 * message (if any) goes last.
 */
export function composeCommentMessage(
  comments: QuoteComment[],
  text: string,
  locale: 'ar' | 'en' = 'ar',
): string {
  const notes = (comments || []).filter((c) => c?.quote?.trim() && c?.comment?.trim());
  if (notes.length === 0) return text;

  const heading =
    locale === 'ar'
      ? notes.length > 1
        ? 'تعليقات على أجزاء من ردّك:'
        : 'تعليق على جزء من ردّك:'
      : notes.length > 1
        ? 'Comments on parts of your answer:'
        : 'Comment on part of your answer:';

  const blocks = notes.map((c, i) => {
    const quote = c.quote
      .trim()
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    const label = notes.length > 1 ? `${i + 1}. ` : '';
    return `${quote}\n\n${label}${c.comment.trim()}`;
  });

  return [heading, '', blocks.join('\n\n'), text.trim() ? `\n${text.trim()}` : '']
    .join('\n')
    .trim();
}
