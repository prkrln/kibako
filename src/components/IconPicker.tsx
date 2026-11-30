import {
  AlertCircle,
  Bell,
  BookOpen,
  Bookmark,
  Bot,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  Camera,
  CheckSquare,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Code2,
  Coffee,
  Compass,
  Cpu,
  Database,
  Feather,
  FileText,
  Film,
  Flame,
  Folder,
  Gamepad2,
  GitBranch,
  Globe,
  Grid3x3,
  Headphones,
  Heart,
  Home,
  Inbox,
  Layers,
  List,
  Mail,
  Map,
  MessageSquare,
  Moon,
  Music,
  Music2,
  Newspaper,
  Radio,
  Rss,
  Search,
  Send,
  Server,
  Snowflake,
  Sparkles,
  SquareArrowOutUpRight,
  Star,
  StickyNote,
  Sun,
  Terminal,
  Timer,
  Tv,
  Video,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';

export const ICON_REGISTRY: Record<string, LucideIcon> = {
  Globe,
  Mail,
  Inbox,
  Send,
  Code2,
  Terminal,
  GitBranch,
  Server,
  Database,
  Cpu,
  Compass,
  Bookmark,
  BookOpen,
  FileText,
  Newspaper,
  Rss,
  Headphones,
  Music,
  Radio,
  Video,
  Tv,
  Film,
  Gamepad2,
  Camera,
  Coffee,
  Home,
  Folder,
  Search,
  MessageSquare,
  Layers,
  Briefcase,
  Bot,
  Feather,
  Map,
  Heart,
  Star,
  Sparkles,
  Zap,
  Flame,
  Bell,
  Clock,
  Timer,
  CalendarDays,
  CalendarCheck,
  CheckSquare,
  List,
  Grid3x3,
  StickyNote,
  Music2,
  SquareArrowOutUpRight,
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  Snowflake,
  CloudLightning,
  AlertCircle,
};

export const PICKABLE_ICON_NAMES = Object.keys(ICON_REGISTRY).filter(
  (name) => !['AlertCircle', 'CloudFog', 'CloudDrizzle', 'CloudRain', 'CloudLightning'].includes(name),
);

interface DynamicIconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function DynamicIcon({
  name,
  size = 20,
  strokeWidth = 1.45,
  className,
}: DynamicIconProps) {
  const IconComp = ICON_REGISTRY[name] ?? Globe;
  return <IconComp size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}

interface IconPickerProps {
  value: string;
  onChange: (iconName: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  const [query, setQuery] = useState('');
  const filtered = PICKABLE_ICON_NAMES.filter((n) =>
    n.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="icon-picker">
      <input
        type="text"
        className="bento-input"
        placeholder="Filter icons (e.g. Mail, Code2, Music)..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="icon-picker-grid">
        {filtered.map((iconName) => (
          <button
            key={iconName}
            type="button"
            className={`icon-picker-btn ${value === iconName ? 'is-selected' : ''}`}
            title={iconName}
            onClick={() => onChange(iconName)}
          >
            <DynamicIcon name={iconName} size={18} />
          </button>
        ))}
      </div>
    </div>
  );
}
