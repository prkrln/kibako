import type { BigButtonConfig } from '../../types';
import { DynamicIcon } from '../IconPicker';

interface BigButtonWidgetProps {
  config: BigButtonConfig;
  editMode: boolean;
}

export function BigButtonWidget({ config, editMode }: BigButtonWidgetProps) {
  const safeUrl = config.url?.trim() || '#';
  const target = config.openInNewTab ? '_blank' : undefined;
  const rel = config.openInNewTab ? 'noopener noreferrer' : undefined;

  return (
    <a
      href={safeUrl}
      target={target}
      rel={rel}
      className="big-button-link"
      aria-label={config.label || config.icon || 'Open link'}
      title={config.label || undefined}
      onClick={(e) => {
        if (editMode) e.preventDefault();
      }}
    >
      <div className="big-button-icon">
        <DynamicIcon name={config.icon} size={28} strokeWidth={1.35} />
      </div>
    </a>
  );
}
