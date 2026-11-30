import type { ScratchpadConfig } from '../../types';

interface ScratchpadWidgetProps {
  config: ScratchpadConfig;
  onChangeConfig: (next: ScratchpadConfig) => void;
}

export function ScratchpadWidget({ config, onChangeConfig }: ScratchpadWidgetProps) {
  return (
    <div className="scratchpad-widget">
      <textarea
        className="scratchpad-textarea"
        placeholder={config.placeholder || 'Scratchpad...'}
        value={config.content}
        onChange={(e) =>
          onChangeConfig({
            ...config,
            content: e.target.value,
          })
        }
        aria-label="Scratchpad"
      />
    </div>
  );
}
