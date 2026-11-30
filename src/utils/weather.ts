import type { WeatherSettings } from '../types';

export interface DailyForecast {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  tempMax: number;
  tempMin: number;
}

export interface WeatherData {
  fetchedAt: number;
  latitude: number;
  longitude: number;
  unit: 'celsius' | 'fahrenheit';
  currentTemp: number;
  apparentTemp: number;
  weatherCode: number;
  isDay: boolean;
  daily: DailyForecast[];
}

const WEATHER_CACHE_KEY = 'bento_weather_cache_v1';
const CACHE_TTL_MS = 20 * 60 * 1000;

export function describeWeatherCode(code: number): { label: string; icon: string } {
  if (code === 0) return { label: 'Clear', icon: 'Sun' };
  if (code === 1) return { label: 'Mostly Clear', icon: 'Sun' };
  if (code === 2) return { label: 'Partly Cloudy', icon: 'CloudSun' };
  if (code === 3) return { label: 'Overcast', icon: 'Cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'CloudFog' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'CloudDrizzle' };
  if (code >= 61 && code <= 67) return { label: 'Rain', icon: 'CloudRain' };
  if (code >= 71 && code <= 77) return { label: 'Snow', icon: 'Snowflake' };
  if (code >= 80 && code <= 82) return { label: 'Showers', icon: 'CloudRain' };
  if (code === 85 || code === 86) return { label: 'Snow Showers', icon: 'Snowflake' };
  if (code >= 95) return { label: 'Storm', icon: 'CloudLightning' };
  return { label: 'Cloudy', icon: 'Cloud' };
}

export function getCachedWeather(settings: WeatherSettings): WeatherData | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherData;
    const sameCoords =
      Math.abs(parsed.latitude - settings.latitude) < 0.01 &&
      Math.abs(parsed.longitude - settings.longitude) < 0.01 &&
      parsed.unit === settings.unit;
    if (!sameCoords) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isWeatherCacheFresh(data: WeatherData | null): boolean {
  if (!data) return false;
  return Date.now() - data.fetchedAt < CACHE_TTL_MS;
}

export async function fetchWeather(settings: WeatherSettings, force = false): Promise<WeatherData> {
  const cached = getCachedWeather(settings);
  if (!force && isWeatherCacheFresh(cached) && cached) {
    return cached;
  }

  const tempUnit = settings.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const params = new URLSearchParams({
    latitude: String(settings.latitude),
    longitude: String(settings.longitude),
    current: 'temperature_2m,apparent_temperature,is_day,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    temperature_unit: tempUnit,
    timezone: 'auto',
    forecast_days: '6',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      is_day: number;
      weather_code: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
    };
  };

  const daily: DailyForecast[] = json.daily.time.map((date, idx) => ({
    date,
    weatherCode: json.daily.weather_code[idx] ?? 0,
    tempMax: Math.round(json.daily.temperature_2m_max[idx] ?? 0),
    tempMin: Math.round(json.daily.temperature_2m_min[idx] ?? 0),
  }));

  const data: WeatherData = {
    fetchedAt: Date.now(),
    latitude: settings.latitude,
    longitude: settings.longitude,
    unit: settings.unit,
    currentTemp: Math.round(json.current.temperature_2m),
    apparentTemp: Math.round(json.current.apparent_temperature),
    weatherCode: json.current.weather_code,
    isDay: json.current.is_day === 1,
    daily,
  };

  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }

  return data;
}
