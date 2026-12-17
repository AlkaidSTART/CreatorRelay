import { BookOpen, FileText, Image, Video } from "../../components/Icons";
import { type ContentKind } from "../../types/content";

export type RightTab = "drafts" | "ai" | "checks" | null;

export const KIND_ICONS: Record<ContentKind, typeof Video> = {
  video: Video,
  imageText: Image,
  imageArticle: BookOpen,
  article: FileText,
};
