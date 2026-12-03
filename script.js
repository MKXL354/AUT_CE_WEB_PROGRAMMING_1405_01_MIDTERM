// CONFIG
const millisecondsPerMinute = 60 * 1000;
const cacheDuration = 30 * millisecondsPerMinute;
const weatherCachePrefix = 'weather:';
const temperatureUnitKey = 'temperature-unit';
const recentCitiesKey = 'recent-cities';
const maxSearchResults = 5;
const maxRecentCities = 5;
const forecastDays = 7;
const searchLanguage = 'fa';
const geocodingUrl = 'https://geocoding-api.open-meteo.com/v1/search';
const forecastUrl = 'https://api.open-meteo.com/v1/forecast';

const searchForm = document.querySelector('#search-form');
const cityInput = document.querySelector('#city-input');
const message = document.querySelector('#message');
const searchButton = searchForm.querySelector('button[type="submit"]');
const cityChoices = document.querySelector('#city-choices');
const recentCitiesSection = document.querySelector('#recent-cities');
const recentCityButtons = document.querySelector('#recent-city-buttons');
const currentWeather = document.querySelector('#current-weather');
const forecast = document.querySelector('#forecast');
const forecastCards = document.querySelector('#forecast-cards');
const fahrenheitToggle = document.querySelector('#fahrenheit-toggle');

let busy = false;
let selectedCity = null;
let displayedWeather = null;
let recentCities = [];

class City {
    // Keep the location fields used by the app from a geocoding result.
    constructor(result) {
        this.name = result.name;
        this.admin1 = result.admin1;
        this.country = result.country;
        this.latitude = result.latitude;
        this.longitude = result.longitude;
    }
}

class CurrentWeather {
    // Keep the current weather readings used by the app.
    constructor(current) {
        this.temperature_2m = current.temperature_2m;
        this.apparent_temperature = current.apparent_temperature;
        this.relative_humidity_2m = current.relative_humidity_2m;
        this.wind_speed_10m = current.wind_speed_10m;
        this.weather_code = current.weather_code;
        this.is_day = current.is_day;
    }
}

class DailyWeather {
    // Keep the parallel daily arrays requested for the forecast.
    constructor(daily) {
        this.time = daily.time;
        this.weather_code = daily.weather_code;
        this.temperature_2m_max = daily.temperature_2m_max;
        this.temperature_2m_min = daily.temperature_2m_min;
        this.precipitation_probability_max = daily.precipitation_probability_max;
    }
}

class WeatherResponse {
    // Convert the nested weather data into explicit classes.
    constructor(result) {
        this.current = new CurrentWeather(result.current || {});
        this.daily = new DailyWeather(result.daily || {});
    }
}

// Request matching cities using the trimmed search text.
async function searchCities(query) {
    const parameters = new URLSearchParams({ name: query, count: maxSearchResults, language: searchLanguage });
    const response = await fetch(`${geocodingUrl}?${parameters}`);

    if (!response.ok) {
        throw new Error('City search failed');
    }

    const data = await response.json();
    const cities = [];
    for (const result of data.results || []) {
        cities.push(new City(result));
    }
    return cities;
}

// Request current conditions and daily data for the selected coordinates.
async function fetchWeather(city) {
    const parameters = new URLSearchParams({
        latitude: city.latitude,
        longitude: city.longitude,
        current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: 'auto',
        forecast_days: forecastDays
    });
    const response = await fetch(`${forecastUrl}?${parameters}`);
    if (!response.ok) {
        throw new Error('Weather request failed');
    }
    const data = await response.json();
    return new WeatherResponse(data);
}

// Read a valid forecast for these coordinates, including expired entries.
function readWeatherCache(city) {
    try {
        const key = `${weatherCachePrefix}${city.latitude}:${city.longitude}`;
        const entry = JSON.parse(localStorage.getItem(key));
        if (!entry || typeof entry.savedAt !== 'number' || !Number.isFinite(entry.savedAt)) return null;

        const age = Date.now() - entry.savedAt;
        const data = entry.data;
        if (age < 0 || !data || typeof data !== 'object' ||
            !data.current || typeof data.current !== 'object' || Array.isArray(data.current) ||
            !data.daily || typeof data.daily !== 'object' || Array.isArray(data.daily) ||
            !Array.isArray(data.daily.time) || data.daily.time.length === 0) return null;

        for (const date of data.daily.time) {
            if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return null;
        }
        for (const field of ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max']) {
            if (data.daily[field] != null && !Array.isArray(data.daily[field])) return null;
        }
        return { data: new WeatherResponse(data), age, savedAt: entry.savedAt };
    } catch (error) {
        return null;
    }
}

// Save the weather response without interrupting lookup if storage fails.
function saveWeatherCache(city, data, savedAt) {
    try {
        const key = `${weatherCachePrefix}${city.latitude}:${city.longitude}`;
        localStorage.setItem(key, JSON.stringify({ savedAt, data }));
    } catch (error) {
        return;
    }
}

// Translate a weather code into a Persian description and icon.
function getWeatherCondition(code) {
    if (code === 0) return { description: 'صاف', icon: '☀️' };
    if ([1, 2].includes(code)) return { description: 'کمی ابری', icon: '⛅' };
    if (code === 3) return { description: 'ابری', icon: '☁️' };
    if ([45, 48].includes(code)) return { description: 'مه', icon: '🌫️' };
    if ([51, 53, 55, 56, 57].includes(code)) return { description: 'نم‌نم باران', icon: '🌦️' };
    if ([61, 63, 65, 66, 67].includes(code)) return { description: 'باران', icon: '🌧️' };
    if ([71, 73, 75, 77].includes(code)) return { description: 'برف', icon: '❄️' };
    if ([80, 81, 82].includes(code)) return { description: 'رگبار باران', icon: '🌧️' };
    if ([85, 86].includes(code)) return { description: 'رگبار برف', icon: '🌨️' };
    if ([95, 96, 99].includes(code)) return { description: 'رعد و برق', icon: '⛈️' };
    return { description: 'نامشخص', icon: '❔' };
}

// Show a reading with its unit, preserving zero and marking missing values.
function formatReading(value, unit) {
    return value == null ? '—' : `${value} ${unit}`;
}

// Format a Celsius reading in the selected temperature unit.
function formatTemperature(value) {
    if (value == null) return '—';
    if (fahrenheitToggle.checked) {
        const fahrenheit = Math.round((value * 9 / 5 + 32) * 10) / 10;
        return formatReading(fahrenheit, '°F');
    }
    return formatReading(value, '°C');
}

// Display the selected city's current weather using the response data.
function renderCurrentWeather(city, data) {
    const current = data.current || {};
    const condition = getWeatherCondition(current.weather_code);
    document.querySelector('#weather-city').textContent = [city.name, city.country].filter(Boolean).join('، ');
    document.querySelector('#weather-condition').textContent = `${condition.icon} ${condition.description}`;
    document.querySelector('#weather-temperature').textContent = formatTemperature(current.temperature_2m);
    document.querySelector('#weather-feels-like').textContent = `دمای احساسی: ${formatTemperature(current.apparent_temperature)}`;
    document.querySelector('#weather-humidity').textContent = `رطوبت: ${formatReading(current.relative_humidity_2m, '%')}`;
    document.querySelector('#weather-wind').textContent = `سرعت باد: ${formatReading(current.wind_speed_10m, 'km/h')}`;
    currentWeather.classList.toggle('is-night', current.is_day === 0);
    currentWeather.hidden = false;
}

// Build one forecast card from values at the same daily array index.
function createForecastCard(daily, index) {
    const card = document.createElement('article');
    card.className = 'forecast-card';

    const day = document.createElement('h3');
    day.textContent = index === 0 ? 'امروز' : new Date(`${daily.time[index]}T00:00:00Z`)
        .toLocaleDateString('fa-IR', { weekday: 'long', timeZone: 'UTC' });

    const condition = getWeatherCondition(daily.weather_code?.[index]);
    const icon = document.createElement('span');
    icon.className = 'forecast-icon';
    icon.textContent = condition.icon;
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', condition.description);

    const high = document.createElement('p');
    high.textContent = `بیشینه: ${formatTemperature(daily.temperature_2m_max?.[index])}`;
    const low = document.createElement('p');
    low.textContent = `کمینه: ${formatTemperature(daily.temperature_2m_min?.[index])}`;
    const precipitation = document.createElement('p');
    precipitation.textContent = `احتمال بارش: ${formatReading(daily.precipitation_probability_max?.[index], '%')}`;

    card.append(day, icon, high, low, precipitation);
    return card;
}

// Replace the forecast cards up to the configured day limit.
function renderForecast(daily) {
    forecastCards.replaceChildren();
    const dates = daily.time || [];
    for (let index = 0; index < dates.length && index < forecastDays; index++) {
        forecastCards.append(createForecastCard(daily, index));
    }
    forecast.hidden = dates.length === 0;
}

// Update the search and city-choice controls while a request is in progress.
function setBusy(value) {
    busy = value;
    cityInput.disabled = value;
    searchButton.disabled = value;
    for (const button of cityChoices.querySelectorAll('button')) {
        button.disabled = value;
    }
    for (const button of recentCityButtons.querySelectorAll('button')) {
        button.disabled = value;
    }
}

// Render recent cities as buttons using the shared city-selection handler.
function renderRecentCities() {
    recentCityButtons.replaceChildren();
    for (const city of recentCities) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = [city.name, city.admin1, city.country].filter(Boolean).join('، ');
        button.city = city;
        button.disabled = busy;
        button.addEventListener('click', handleCityChoice);
        recentCityButtons.append(button);
    }
    recentCitiesSection.hidden = recentCities.length === 0;
}

// Load valid recent city objects when browser storage is available.
function loadRecentCities() {
    try {
        const saved = JSON.parse(localStorage.getItem(recentCitiesKey));
        if (!Array.isArray(saved)) return;
        for (const city of saved) {
            if (recentCities.length >= maxRecentCities) break;
            if (city && typeof city.name === 'string' && Number.isFinite(city.latitude) &&
                Number.isFinite(city.longitude)) {
                recentCities.push(new City(city));
            }
        }
    } catch (error) {
        return;
    }
}

// Move a viewed city to the front and save up to the configured limit.
function rememberCity(city) {
    const updated = [city];
    for (const recent of recentCities) {
        if (recent.latitude !== city.latitude || recent.longitude !== city.longitude) {
            updated.push(recent);
        }
    }
    recentCities = updated.slice(0, maxRecentCities);
    renderRecentCities();
    try {
        localStorage.setItem(recentCitiesKey, JSON.stringify(recentCities));
    } catch (error) {
        return;
    }
}

// Fetch and display weather for the selected city.
async function selectCity(city) {
    selectedCity = city;
    setBusy(true);
    cityChoices.replaceChildren();
    cityChoices.hidden = true;
    currentWeather.hidden = true;
    forecast.hidden = true;
    message.textContent = 'در حال دریافت وضعیت هوا…';

    try {
        const cached = readWeatherCache(city);
        let data;
        let status = '';
        if (cached && cached.age < cacheDuration) {
            data = cached.data;
            const minutes = Math.floor(cached.age / millisecondsPerMinute).toLocaleString('fa-IR');
            status = `داده از حافظهٔ موقت؛ ${minutes} دقیقه پیش دریافت شده است.`;
        } else {
            try {
                data = await fetchWeather(city);
                saveWeatherCache(city, data, Date.now());
            } catch (error) {
                if (!cached) throw error;
                data = cached.data;
                const minutes = Math.floor((Date.now() - cached.savedAt) / millisecondsPerMinute).toLocaleString('fa-IR');
                status = `دریافت وضعیت هوا انجام نشد. دوباره تلاش کنید. دادهٔ قدیمی؛ ${minutes} دقیقه پیش دریافت شده است.`;
            }
        }
        renderCurrentWeather(city, data);
        renderForecast(data.daily);
        displayedWeather = data;
        message.textContent = status;
        rememberCity(city);
    } catch (error) {
        currentWeather.hidden = true;
        forecast.hidden = true;
        message.textContent = 'دریافت وضعیت هوا انجام نشد. دوباره تلاش کنید.';
    } finally {
        setBusy(false);
    }
}

// Select the city associated with the clicked choice.
function handleCityChoice(event) {
    if (!busy) selectCity(event.currentTarget.city);
}

// Show accessible choices up to the configured search result limit.
function showCityChoices(cities) {
    for (const city of cities.slice(0, maxSearchResults)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = [city.name, city.admin1, city.country].filter(Boolean).join('، ');
        button.city = city;
        button.addEventListener('click', handleCityChoice);
        cityChoices.append(button);
    }
    cityChoices.hidden = false;
    message.textContent = 'شهر مورد نظر را انتخاب کنید.';
}

// Validate the form and handle the city search result.
async function handleSearch(event) {
    event.preventDefault();
    if (busy) return;

    const query = cityInput.value.trim();

    if (!query) {
        message.textContent = 'نام شهر را وارد کنید.';
        return;
    }

    cityChoices.replaceChildren();
    cityChoices.hidden = true;
    selectedCity = null;
    currentWeather.hidden = true;
    forecast.hidden = true;
    setBusy(true);
    message.textContent = 'در حال جستجو…';

    try {
        const cities = await searchCities(query);
        if (cities.length === 0) {
            message.textContent = 'شهری با این نام پیدا نشد';
        } else if (cities.length === 1) {
            await selectCity(cities[0]);
        } else {
            showCityChoices(cities);
        }
    } catch (error) {
        message.textContent = 'جستجو انجام نشد. دوباره تلاش کنید.';
    } finally {
        setBusy(false);
    }
}

// Restore the saved temperature unit when storage is available.
function loadTemperatureUnit() {
    try {
        fahrenheitToggle.checked = localStorage.getItem(temperatureUnitKey) === 'F';
    } catch (error) {
        return;
    }
}

// Re-render visible weather and save the selected temperature unit.
function handleTemperatureChange() {
    if (displayedWeather && !currentWeather.hidden) {
        renderCurrentWeather(selectedCity, displayedWeather);
        renderForecast(displayedWeather.daily);
    }
    try {
        localStorage.setItem(temperatureUnitKey, fahrenheitToggle.checked ? 'F' : 'C');
    } catch (error) {
        return;
    }
}

loadTemperatureUnit();
loadRecentCities();
renderRecentCities();
fahrenheitToggle.addEventListener('change', handleTemperatureChange);
searchForm.addEventListener('submit', handleSearch);
