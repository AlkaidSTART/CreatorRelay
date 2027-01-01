import type { CSSProperties, JSX } from "react";
import {
  AlertCircle as LucideAlertCircle,
  AlertTriangle as LucideAlertTriangle,
  AlignLeft as LucideAlignLeft,
  ArrowDown as LucideArrowDown,
  ArrowDownToLine as LucideArrowDownToLine,
  ArrowRight as LucideArrowRight,
  ArrowUp as LucideArrowUp,
  ArrowUpRight as LucideArrowUpRight,
  BarChart3 as LucideBarChart3,
  BookOpen as LucideBookOpen,
  Bot as LucideBot,
  Calendar as LucideCalendar,
  Check as LucideCheck,
  CheckCircle2 as LucideCheckCircle2,
  ChevronDown as LucideChevronDown,
  ChevronLeft as LucideChevronLeft,
  ChevronRight as LucideChevronRight,
  ChevronsUpDown as LucideChevronsUpDown,
  Clock3 as LucideClock3,
  Command as LucideCommand,
  Copy as LucideCopy,
  ExternalLink as LucideExternalLink,
  Eye as LucideEye,
  FilePlus2 as LucideFilePlus2,
  FileText as LucideFileText,
  FolderOpen as LucideFolderOpen,
  Globe2 as LucideGlobe2,
  PanelsTopLeft as LucidePanelsTopLeft,
  Workflow as LucideWorkflow,
  GripVertical as LucideGripVertical,
  History as LucideHistory,
  Image as LucideImage,
  Info as LucideInfo,
  KeyRound as LucideKeyRound,
  LayoutDashboard as LucideLayoutDashboard,
  Library as LucideLibrary,
  Link2 as LucideLink2,
  LoaderCircle as LucideLoaderCircle,
  type LucideIcon,
  MoreHorizontal as LucideMoreHorizontal,
  Moon as LucideMoon,
  Palette as LucidePalette,
  PanelLeft as LucidePanelLeft,
  PanelLeftClose as LucidePanelLeftClose,
  PanelLeftOpen as LucidePanelLeftOpen,
  Pencil as LucidePencil,
  Play as LucidePlay,
  Plug as LucidePlug,
  Plus as LucidePlus,
  RefreshCw as LucideRefreshCw,
  RotateCcw as LucideRotateCcw,
  Save as LucideSave,
  Search as LucideSearch,
  Send as LucideSend,
  Server as LucideServer,
  Settings2 as LucideSettings2,
  Shield as LucideShield,
  ShieldAlert as LucideShieldAlert,
  ShieldCheck as LucideShieldCheck,
  Sparkles as LucideSparkles,
  Star as LucideStar,
  Sun as LucideSun,
  Tags as LucideTags,
  Terminal as LucideTerminal,
  Trash2 as LucideTrash2,
  TrendingUp as LucideTrendingUp,
  Video as LucideVideo,
  X as LucideX,
} from "lucide-react";

export type IconProps = {
  className?: string;
  size?: number | string;
  strokeWidth?: number;
  style?: CSSProperties;
};

export type IconComponent = (props: IconProps) => JSX.Element;

function withStroke(Icon: LucideIcon): IconComponent {
  return function AppIcon({ className, size = 16, strokeWidth = 1.5, style }: IconProps) {
    return (
      <Icon
        className={className}
        size={size}
        strokeWidth={strokeWidth}
        style={style}
        aria-hidden="true"
      />
    );
  };
}

export const AlertCircle = withStroke(LucideAlertCircle);
export const AlertTriangle = withStroke(LucideAlertTriangle);
export const AlignLeft = withStroke(LucideAlignLeft);
export const ArrowDown = withStroke(LucideArrowDown);
export const ArrowDownToLine = withStroke(LucideArrowDownToLine);
export const ArrowRight = withStroke(LucideArrowRight);
export const ArrowUp = withStroke(LucideArrowUp);
export const ArrowUpRight = withStroke(LucideArrowUpRight);
export const BarChart3 = withStroke(LucideBarChart3);
export const BookOpen = withStroke(LucideBookOpen);
export const Bot = withStroke(LucideBot);
export const Calendar = withStroke(LucideCalendar);
export const Check = withStroke(LucideCheck);
export const CheckCircle2 = withStroke(LucideCheckCircle2);
export const ChevronDown = withStroke(LucideChevronDown);
export const ChevronLeft = withStroke(LucideChevronLeft);
export const ChevronRight = withStroke(LucideChevronRight);
export const ChevronsUpDown = withStroke(LucideChevronsUpDown);
export const Clock3 = withStroke(LucideClock3);
export const Command = withStroke(LucideCommand);
export const Copy = withStroke(LucideCopy);
export const ExternalLink = withStroke(LucideExternalLink);
export const Eye = withStroke(LucideEye);
export const FilePlus2 = withStroke(LucideFilePlus2);
export const FileText = withStroke(LucideFileText);
export const FolderOpen = withStroke(LucideFolderOpen);
export const Workflow = withStroke(LucideWorkflow);
export const PanelsTopLeft = withStroke(LucidePanelsTopLeft);
export const Globe2 = withStroke(LucideGlobe2);
export const GripVertical = withStroke(LucideGripVertical);
export const History = withStroke(LucideHistory);
export const Image = withStroke(LucideImage);
export const Info = withStroke(LucideInfo);
export const KeyRound = withStroke(LucideKeyRound);
export const LayoutDashboard = withStroke(LucideLayoutDashboard);
export const Library = withStroke(LucideLibrary);
export const Link2 = withStroke(LucideLink2);
export const LoaderCircle = withStroke(LucideLoaderCircle);
export const MoreHorizontal = withStroke(LucideMoreHorizontal);
export const Moon = withStroke(LucideMoon);
export const Palette = withStroke(LucidePalette);
export const PanelLeft = withStroke(LucidePanelLeft);
export const PanelLeftClose = withStroke(LucidePanelLeftClose);
export const PanelLeftOpen = withStroke(LucidePanelLeftOpen);
export const Pencil = withStroke(LucidePencil);
export const Play = withStroke(LucidePlay);
export const Plug = withStroke(LucidePlug);
export const Plus = withStroke(LucidePlus);
export const RefreshCw = withStroke(LucideRefreshCw);
export const RotateCcw = withStroke(LucideRotateCcw);
export const Save = withStroke(LucideSave);
export const Search = withStroke(LucideSearch);
export const Send = withStroke(LucideSend);
export const Server = withStroke(LucideServer);
export const Settings2 = withStroke(LucideSettings2);
export const Shield = withStroke(LucideShield);
export const ShieldAlert = withStroke(LucideShieldAlert);
export const ShieldCheck = withStroke(LucideShieldCheck);
export const Sparkles = withStroke(LucideSparkles);
export const Star = withStroke(LucideStar);
export const Sun = withStroke(LucideSun);
export const Tags = withStroke(LucideTags);
export const Terminal = withStroke(LucideTerminal);
export const Trash2 = withStroke(LucideTrash2);
export const TrendingUp = withStroke(LucideTrendingUp);
export const Video = withStroke(LucideVideo);
export const X = withStroke(LucideX);
