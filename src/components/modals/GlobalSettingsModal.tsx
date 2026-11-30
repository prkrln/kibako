import { useEffect, useState, type FormEvent } from 'react';
import { MapPin, Plus, RefreshCw } from 'lucide-react';
import { createId } from '../../data/defaults';
import type { AiProviderProfile, AiThinkingLevel, GlobalSettings } from '../../types';
import {
  decodeModelValue,
  encodeModelValue,
  fetchProviderModels,
  getEnabledModelOptions,
} from '../../utils/ai';
import { testCalDAVConnection, type CalDAVTestResult } from '../../utils/caldav';
import { Modal } from '../Modal';

interface GlobalSettingsModalProps {
  open: boolean;
  settings: GlobalSettings;
  onClose: () => void;
  onSave: (next: GlobalSettings) => void;
  onResetAll: () => void;
}

export function GlobalSettingsModal({
  open,
  settings,
  onClose,
  onSave,
  onResetAll,
}: GlobalSettingsModalProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [testingCaldav, setTestingCaldav] = useState(false);
  const [caldavResult, setCaldavResult] = useState<CalDAVTestResult | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [activeProviderId, setActiveProviderId] = useState(
    settings.ai?.defaultProviderId || settings.ai?.providers[0]?.id || 'openai',
  );
  const [fetchingModels, setFetchingModels] = useState(false);
  const [aiFetchStatus, setAiFetchStatus] = useState<string | null>(null);
  const [customModelInput, setCustomModelInput] = useState('');

  useEffect(() => {
    if (open) {
      const cloned = JSON.parse(JSON.stringify(settings)) as GlobalSettings;
      setDraft(cloned);
      setCaldavResult(null);
      setGeoMessage(null);
      setConfirmReset(false);
      setAiFetchStatus(null);
      setCustomModelInput('');
      setActiveProviderId(
        cloned.ai.defaultProviderId || cloned.ai.providers[0]?.id || 'openai',
      );
    }
  }, [open, settings]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  const handleTestCalDAV = async () => {
    setTestingCaldav(true);
    setCaldavResult(null);
    const result = await testCalDAVConnection(draft.caldav);
    setCaldavResult(result);
    setTestingCaldav(false);
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is unavailable in this browser.');
      return;
    }
    setGeoMessage('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDraft((prev) => ({
          ...prev,
          weather: {
            ...prev.weather,
            latitude: Number(pos.coords.latitude.toFixed(4)),
            longitude: Number(pos.coords.longitude.toFixed(4)),
            locationLabel: prev.weather.locationLabel || 'Current Location',
          },
        }));
        setGeoMessage('Updated coordinates.');
      },
      (err) => {
        setGeoMessage(err.message || 'Could not retrieve location.');
      },
      { timeout: 8000 },
    );
  };

  const activeProvider =
    draft.ai.providers.find((p) => p.id === activeProviderId) ?? draft.ai.providers[0];

  const updateProvider = (id: string, patch: Partial<AiProviderProfile>) => {
    setDraft((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        providers: prev.ai.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      },
    }));
  };

  const handleAddCustomProvider = () => {
    const newId = createId('ai');
    const created: AiProviderProfile = {
      id: newId,
      name: 'Custom Provider',
      baseUrl: '',
      apiKey: '',
      availableModels: [],
      selectedModels: [],
    };
    setDraft((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        providers: [...prev.ai.providers, created],
      },
    }));
    setActiveProviderId(newId);
    setAiFetchStatus(null);
  };

  const handleFetchModels = async () => {
    if (!activeProvider) return;
    setFetchingModels(true);
    setAiFetchStatus(null);
    try {
      const fetched = await fetchProviderModels(activeProvider);
      const merged = Array.from(new Set([...activeProvider.availableModels, ...fetched]));
      updateProvider(activeProvider.id, { availableModels: merged });
      setAiFetchStatus(`Fetched ${fetched.length} model(s). Select which ones to show below.`);
    } catch (err) {
      setAiFetchStatus(err instanceof Error ? err.message : 'Failed to fetch models.');
    } finally {
      setFetchingModels(false);
    }
  };

  const handleToggleModel = (provider: AiProviderProfile, modelId: string) => {
    const exists = provider.selectedModels.includes(modelId);
    const nextSelected = exists
      ? provider.selectedModels.filter((m) => m !== modelId)
      : [...provider.selectedModels, modelId];
    updateProvider(provider.id, { selectedModels: nextSelected });
  };

  const handleAddCustomModel = () => {
    if (!activeProvider) return;
    const model = customModelInput.trim();
    if (!model) return;
    const available = activeProvider.availableModels.includes(model)
      ? activeProvider.availableModels
      : [model, ...activeProvider.availableModels];
    const selected = activeProvider.selectedModels.includes(model)
      ? activeProvider.selectedModels
      : [...activeProvider.selectedModels, model];
    updateProvider(activeProvider.id, { availableModels: available, selectedModels: selected });
    setCustomModelInput('');
  };

  const enabledOptions = getEnabledModelOptions(draft.ai);
  const currentDefaultValue =
    draft.ai.defaultProviderId && draft.ai.defaultModel
      ? encodeModelValue(draft.ai.defaultProviderId, draft.ai.defaultModel)
      : '';

  return (
    <Modal open={open} onClose={onClose} title="Global Settings" width="lg">
      <form onSubmit={handleSubmit} className="settings-form">
        <section className="settings-section">
          <h3 className="settings-heading">Appearance & Clock</h3>
          <div className="settings-grid-2">
            <div className="form-field">
              <span className="form-label">Theme</span>
              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${draft.theme === 'dark' ? 'is-active' : ''}`}
                  onClick={() => setDraft({ ...draft, theme: 'dark' })}
                >
                  Dark (Default)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${draft.theme === 'light' ? 'is-active' : ''}`}
                  onClick={() => setDraft({ ...draft, theme: 'light' })}
                >
                  Light
                </button>
              </div>
            </div>

            <div className="form-field">
              <span className="form-label">Time Format</span>
              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${draft.clockFormat === '12h' ? 'is-active' : ''}`}
                  onClick={() => setDraft({ ...draft, clockFormat: '12h' })}
                >
                  12-hour (9:34 pm)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${draft.clockFormat === '24h' ? 'is-active' : ''}`}
                  onClick={() => setDraft({ ...draft, clockFormat: '24h' })}
                >
                  24-hour (21:34)
                </button>
              </div>
            </div>
          </div>

          <label className="form-field">
            <span className="form-label">Greeting Name (optional)</span>
            <input
              type="text"
              className="bento-input"
              placeholder="Leave blank for minimal greeting (e.g. Good evening)"
              value={draft.greetingName}
              onChange={(e) => setDraft({ ...draft, greetingName: e.target.value })}
            />
          </label>
        </section>

        <section className="settings-section">
          <div className="form-label-row">
            <h3 className="settings-heading">Weather (Open-Meteo)</h3>
            <button type="button" className="text-action-btn" onClick={handleUseLocation}>
              <MapPin size={13} strokeWidth={1.6} />
              <span>Use Current Location</span>
            </button>
          </div>
          {geoMessage && <div className="settings-note">{geoMessage}</div>}
          <div className="settings-grid-3">
            <label className="form-field">
              <span className="form-label">Latitude</span>
              <input
                type="number"
                step="0.0001"
                className="bento-input"
                value={draft.weather.latitude}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    weather: { ...draft.weather, latitude: Number(e.target.value) || 0 },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Longitude</span>
              <input
                type="number"
                step="0.0001"
                className="bento-input"
                value={draft.weather.longitude}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    weather: { ...draft.weather, longitude: Number(e.target.value) || 0 },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Unit</span>
              <select
                className="bento-input"
                value={draft.weather.unit}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    weather: {
                      ...draft.weather,
                      unit: e.target.value === 'celsius' ? 'celsius' : 'fahrenheit',
                    },
                  })
                }
              >
                <option value="fahrenheit">Fahrenheit (°F)</option>
                <option value="celsius">Celsius (°C)</option>
              </select>
            </label>
          </div>
          <label className="form-field">
            <span className="form-label">Location Label</span>
            <input
              type="text"
              className="bento-input"
              placeholder="e.g. Austin, TX"
              value={draft.weather.locationLabel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  weather: { ...draft.weather, locationLabel: e.target.value },
                })
              }
            />
          </label>
        </section>

        <section className="settings-section">
          <div className="form-label-row">
            <h3 className="settings-heading">AI Providers (OpenAI-Compatible)</h3>
            <button type="button" className="text-action-btn" onClick={handleAddCustomProvider}>
              <Plus size={13} strokeWidth={1.6} />
              <span>Add Profile</span>
            </button>
          </div>
          <p className="settings-note">
            Enter an API key for any provider below (stored locally in your browser) and check
            which models should appear in the AI Chat selector.
          </p>

          <div className="settings-grid-2">
            <label className="form-field">
              <span className="form-label">Default Model</span>
              <select
                className="bento-input"
                value={
                  enabledOptions.some((o) => o.value === currentDefaultValue)
                    ? currentDefaultValue
                    : ''
                }
                onChange={(e) => {
                  const decoded = decodeModelValue(e.target.value);
                  setDraft((prev) => ({
                    ...prev,
                    ai: {
                      ...prev.ai,
                      defaultProviderId: decoded?.providerId ?? '',
                      defaultModel: decoded?.modelId ?? '',
                    },
                  }));
                }}
              >
                <option value="">
                  {enabledOptions.length === 0
                    ? 'Select models in a provider below first'
                    : 'First available model'}
                </option>
                {enabledOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.modelId} ({opt.providerName})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Default Thinking Level</span>
              <select
                className="bento-input"
                value={draft.ai.defaultThinkingLevel ?? 'default'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    ai: {
                      ...prev.ai,
                      defaultThinkingLevel: e.target.value as AiThinkingLevel,
                    },
                  }))
                }
              >
                <option value="default">Default (provider default)</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>

          <div className="ai-provider-tabs">
            {draft.ai.providers.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ai-provider-tab ${activeProvider?.id === p.id ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveProviderId(p.id);
                  setAiFetchStatus(null);
                }}
              >
                <span>{p.name}</span>
                {p.selectedModels.length > 0 && (
                  <span className="ai-provider-count">{p.selectedModels.length}</span>
                )}
              </button>
            ))}
          </div>

          {activeProvider && (
            <div className="ai-provider-panel">
              <div className="settings-grid-2">
                <label className="form-field">
                  <span className="form-label">Profile Name</span>
                  <input
                    type="text"
                    className="bento-input"
                    value={activeProvider.name}
                    onChange={(e) => updateProvider(activeProvider.id, { name: e.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span className="form-label">Base URL</span>
                  <input
                    type="url"
                    className="bento-input"
                    placeholder="https://api.openai.com/v1"
                    value={activeProvider.baseUrl}
                    onChange={(e) =>
                      updateProvider(activeProvider.id, { baseUrl: e.target.value })
                    }
                  />
                </label>
              </div>

              <label className="form-field">
                <span className="form-label">API Key</span>
                <input
                  type="password"
                  className="bento-input"
                  placeholder={
                    activeProvider.id === 'ollama'
                      ? 'Optional for local Ollama'
                      : 'sk-...'
                  }
                  value={activeProvider.apiKey}
                  onChange={(e) => updateProvider(activeProvider.id, { apiKey: e.target.value })}
                />
              </label>

              <div className="ai-models-toolbar">
                <button
                  type="button"
                  className="bento-btn"
                  disabled={fetchingModels || !activeProvider.baseUrl.trim()}
                  onClick={() => void handleFetchModels()}
                >
                  <RefreshCw size={12} strokeWidth={1.6} className={fetchingModels ? 'spin' : ''} />
                  <span>{fetchingModels ? 'Fetching...' : 'Fetch Models'}</span>
                </button>
                <div className="ai-custom-model-row">
                  <input
                    type="text"
                    className="bento-input"
                    placeholder="Add custom model ID..."
                    value={customModelInput}
                    onChange={(e) => setCustomModelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomModel();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="bento-btn"
                    onClick={handleAddCustomModel}
                  >
                    <Plus size={13} strokeWidth={1.6} />
                  </button>
                </div>
              </div>

              {aiFetchStatus && <div className="settings-note">{aiFetchStatus}</div>}

              {activeProvider.availableModels.length > 0 && (
                <div className="ai-model-checklist">
                  {activeProvider.availableModels.map((modelId) => {
                    const checked = activeProvider.selectedModels.includes(modelId);
                    return (
                      <label key={modelId} className="form-check ai-model-check-item">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleModel(activeProvider, modelId)}
                        />
                        <span>{modelId}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="settings-section">
          <div className="form-label-row">
            <h3 className="settings-heading">CalDAV (Radicale)</h3>
            <label className="form-check">
              <input
                type="checkbox"
                checked={draft.caldav.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    caldav: { ...draft.caldav, enabled: e.target.checked },
                  })
                }
              />
              <span>Enable CalDAV sync</span>
            </label>
          </div>
          <p className="settings-note">
            Credentials are stored strictly in your browser&apos;s localStorage. When disabled or
            unreachable, Calendar and To-Do List fall back smoothly to local storage.
          </p>

          <label className="form-field">
            <span className="form-label">CalDAV Server or Principal URL</span>
            <input
              type="url"
              className="bento-input"
              placeholder="https://cal.example.com/username/"
              value={draft.caldav.serverUrl}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  caldav: { ...draft.caldav, serverUrl: e.target.value },
                })
              }
            />
          </label>

          <div className="settings-grid-2">
            <label className="form-field">
              <span className="form-label">Username</span>
              <input
                type="text"
                autoComplete="username"
                className="bento-input"
                value={draft.caldav.username}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    caldav: { ...draft.caldav, username: e.target.value },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                className="bento-input"
                value={draft.caldav.password}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    caldav: { ...draft.caldav, password: e.target.value },
                  })
                }
              />
            </label>
          </div>

          <div className="settings-grid-2">
            <label className="form-field">
              <span className="form-label">Calendar Collection URL (optional override)</span>
              <input
                type="url"
                className="bento-input"
                placeholder="Auto-discovered if blank"
                value={draft.caldav.calendarUrl}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    caldav: { ...draft.caldav, calendarUrl: e.target.value },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Tasks Collection URL (optional override)</span>
              <input
                type="url"
                className="bento-input"
                placeholder="Auto-discovered if blank"
                value={draft.caldav.todoUrl}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    caldav: { ...draft.caldav, todoUrl: e.target.value },
                  })
                }
              />
            </label>
          </div>

          <div className="caldav-test-row">
            <button
              type="button"
              className="bento-btn"
              disabled={testingCaldav || !draft.caldav.serverUrl.trim()}
              onClick={handleTestCalDAV}
            >
              <RefreshCw size={13} strokeWidth={1.6} className={testingCaldav ? 'spin' : ''} />
              <span>{testingCaldav ? 'Testing...' : 'Test Connection'}</span>
            </button>
          </div>

          {caldavResult && (
            <div className={`caldav-diagnostic ${caldavResult.ok ? 'is-ok' : 'is-error'}`}>
              <pre className="diagnostic-text">{caldavResult.message}</pre>
            </div>
          )}
        </section>

        <div className="modal-actions is-split">
          <div>
            {!confirmReset ? (
              <button
                type="button"
                className="bento-btn is-danger-subtle"
                onClick={() => setConfirmReset(true)}
              >
                Reset to Defaults
              </button>
            ) : (
              <button
                type="button"
                className="bento-btn is-danger"
                onClick={() => {
                  onResetAll();
                  onClose();
                }}
              >
                Confirm Reset All Data
              </button>
            )}
          </div>
          <div className="modal-actions-right">
            <button type="button" className="bento-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="bento-btn is-primary">
              Save Settings
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
