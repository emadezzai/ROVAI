export interface TranscriptSegment {
  time: number | null;
  text: string;
}

export interface ChapterMarker {
  time: number;
  title: string;
}

export interface VideoStudyPayload {
  videoId: string;
  videoTitle: string;
  videoUrl: string;
  chapters: ChapterMarker[];
  ts: number;
}

export interface SectionVideo {
  index: number;
  title: string;
  duration: string;
  url: string;
  isCurrent?: boolean;
  isQuiz?: boolean;
}

export interface CourseStudyPayload {
  courseTitle: string;
  courseUrl: string;
  sections: Array<{ sectionTitle: string; videos: SectionVideo[] }>;
  ts: number;
  kind?: 'course' | 'video';
  videoId?: string;
}

export interface Suggestion {
  icon: string;
  label: string;
  prompt: string;
  action?: boolean;
  wide?: boolean;
}
