import type { BigButtonConfig } from '../../types';
import { handleNewTabLinkClick } from '../../utils/links';
import { DynamicIcon } from '../IconPicker';

interface BigButtonWidgetProps {
  config: BigButtonConfig;
  editMode: boolean;
}

export function BigButtonWidget({ config, editMode }: BigButtonWidgetProps) {
  const safeUrl = config.url?.trim() || '#';

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="big-button-link"
      aria-label={config.label || config.icon || 'Open link'}
      title={config.label || undefined}
      onClick={(e) => handleNewTabLinkClick(e, safeUrl, editMode)}
    >
      <div className="big-button-icon">
        <DynamicIcon name={config.icon} size={28} strokeWidth={1.35} />
      </div>
    </a>
  );
}
