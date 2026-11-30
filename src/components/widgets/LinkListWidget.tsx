import { useEffect, useState } from 'react';
import type { LinkListConfig } from '../../types';
import { checkSiteStatus, type SiteStatus } from '../../utils/siteStatus';
import { DynamicIcon } from '../IconPicker';

interface LinkListWidgetProps {
  config: LinkListConfig;
  editMode: boolean;
}

export function LinkListWidget({ config, editMode }: LinkListWidgetProps) {
  const target = config.openInNewTab ? '_blank' : undefined;
  const rel = config.openInNewTab ? 'noopener noreferrer' : undefined;
  const checkEnabled = Boolean(config.checkStatus);
  const [statuses, setStatuses] = useState<Record<string, SiteStatus>>({});

  const linksSignature = config.links.map((l) => `${l.id}:${l.url}`).join('|');

  useEffect(() => {
    if (!checkEnabled) {
      setStatuses({});
      return;
    }

    let cancelled = false;
    const initial: Record<string, SiteStatus> = {};
    for (const link of config.links) {
      initial[link.id] = 'checking';
    }
    setStatuses(initial);

    void Promise.all(
      config.links.map(async (link) => {
        const result = await checkSiteStatus(link.url);
        if (!cancelled) {
          setStatuses((prev) => ({ ...prev, [link.id]: result }));
        }
      }),
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkEnabled, linksSignature]);

  return (
    <div className="link-list-widget">
      <div className="link-list-header">
        <DynamicIcon name={config.icon} size={18} strokeWidth={1.45} />
        {config.title && <span className="link-list-title">{config.title}</span>}
      </div>
      <nav className="link-list-items" aria-label={config.title || 'Links'}>
        {config.links.length === 0 ? (
          <div className="widget-empty-hint">No links</div>
        ) : (
          config.links.map((link) => {
            const status = statuses[link.id];
            const statusTitle =
              status === 'up'
                ? 'Online'
                : status === 'down'
                  ? 'Unreachable'
                  : status === 'checking'
                    ? 'Checking...'
                    : undefined;

            return (
              <a
                key={link.id}
                href={link.url || '#'}
                target={target}
                rel={rel}
                className="sub-item link-list-row"
                onClick={(e) => {
                  if (editMode) e.preventDefault();
                }}
              >
                {checkEnabled && (
                  <span
                    className={`site-status-dot is-${status ?? 'checking'}`}
                    title={statusTitle}
                    aria-label={statusTitle}
                  />
                )}
                <span className="link-list-label">{link.label || link.url}</span>
              </a>
            );
          })
        )}
      </nav>
    </div>
  );
}
