import { WIDGET_CATALOG } from '../../data/defaults';
import type { WidgetType } from '../../types';
import { DynamicIcon } from '../IconPicker';
import { Modal } from '../Modal';

interface AddWidgetModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (type: WidgetType) => void;
}

export function AddWidgetModal({ open, onClose, onAdd }: AddWidgetModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Add Widget" width="md">
      <div className="add-widget-grid">
        {WIDGET_CATALOG.map((item) => (
          <button
            key={item.type}
            type="button"
            className="add-widget-card"
            onClick={() => {
              onAdd(item.type);
              onClose();
            }}
          >
            <div className="add-widget-card-head">
              <DynamicIcon name={item.icon} size={18} strokeWidth={1.5} />
              <span className="add-widget-span">
                {item.defaultW}×{item.defaultH}
              </span>
            </div>
            <div className="add-widget-name">{item.name}</div>
            <div className="add-widget-desc">{item.description}</div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
