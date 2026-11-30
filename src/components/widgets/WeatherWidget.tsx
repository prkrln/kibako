import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { WeatherConfig, WeatherSettings } from '../../types';
import {
  describeWeatherCode,
  fetchWeather,
  getCachedWeather,
  type WeatherData,
} from '../../utils/weather';
import { DynamicIcon } from '../IconPicker';

interface WeatherWidgetProps {
  config: WeatherConfig;
  weatherSettings: WeatherSettings;
  w: number;
  h: number;
}

function formatDayName(ymd: string, index: number): string {
  if (index === 0) return 'Today';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function WeatherWidget({ config, weatherSettings, w, h }: WeatherWidgetProps) {
  const [data, setData] = useState<WeatherData | null>(() => getCachedWeather(weatherSettings));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchWeather(weatherSettings, force);
        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Weather unavailable');
      } finally {
        setLoading(false);
      }
    },
    [weatherSettings],
  );

  useEffect(() => {
    void load(false);
    const timer = window.setInterval(() => {
      void load(true);
    }, 25 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [load]);

  const unitChar = weatherSettings.unit === 'fahrenheit' ? '°F' : '°C';
  const currentMeta = data ? describeWeatherCode(data.weatherCode) : null;
  const todayForecast = data?.daily[0];
  const isHorizontal = w > h;
  const maxForecastDays = isHorizontal ? (w >= 4 ? 5 : 4) : h <= 1 ? 0 : h === 2 ? 3 : 5;
  const upcomingDays = data ? data.daily.slice(1, 1 + maxForecastDays) : [];

  return (
    <div className={`weather-widget ${isHorizontal ? 'is-horizontal' : 'is-vertical'}`}>
      <div className="widget-header-row">
        <span className="widget-subtle-title">
          {weatherSettings.locationLabel || config.title || 'Weather'}
        </span>
        <button
          type="button"
          className="subtle-icon-btn"
          onClick={() => void load(true)}
          title="Refresh forecast"
          aria-label="Refresh forecast"
        >
          <RefreshCw size={12} strokeWidth={1.5} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {!data && loading ? (
        <div className="widget-empty-hint">Fetching forecast…</div>
      ) : !data && error ? (
        <div className="widget-empty-hint">{error}</div>
      ) : data && currentMeta ? (
        <div className={`weather-body ${isHorizontal ? 'is-horizontal' : 'is-vertical'}`}>
          <div className="weather-current">
            <div className="weather-main-temp-row">
              <DynamicIcon
                name={currentMeta.icon === 'Sun' && !data.isDay ? 'Moon' : currentMeta.icon}
                size={28}
                strokeWidth={1.35}
                className="weather-main-icon"
              />
              <span className="weather-temp">
                {data.currentTemp}
                <span className="weather-unit">{unitChar}</span>
              </span>
            </div>
            <div className="weather-meta-line">
              <span>{currentMeta.label}</span>
              {todayForecast && (
                <span className="weather-hl">
                  H {todayForecast.tempMax}° · L {todayForecast.tempMin}°
                </span>
              )}
            </div>
          </div>

          {upcomingDays.length > 0 && (
            <div
              className={
                isHorizontal ? 'weather-forecast-grid' : 'weather-forecast-list'
              }
            >
              {upcomingDays.map((day, idx) => {
                const desc = describeWeatherCode(day.weatherCode);
                return isHorizontal ? (
                  <div key={day.date} className="sub-item weather-forecast-col">
                    <span className="forecast-day">{formatDayName(day.date, idx + 1)}</span>
                    <DynamicIcon name={desc.icon} size={16} strokeWidth={1.45} />
                    <span className="forecast-hi">{day.tempMax}°</span>
                    <span className="forecast-lo">{day.tempMin}°</span>
                  </div>
                ) : (
                  <div key={day.date} className="sub-item weather-forecast-row">
                    <span className="forecast-day">{formatDayName(day.date, idx + 1)}</span>
                    <DynamicIcon name={desc.icon} size={14} strokeWidth={1.5} />
                    <span className="forecast-temps">
                      <span className="forecast-hi">{day.tempMax}°</span>
                      <span className="forecast-lo">{day.tempMin}°</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
