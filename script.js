const searchForm = document.querySelector('#search-form');
const cityInput = document.querySelector('#city-input');
const message = document.querySelector('#message');
const searchButton = searchForm.querySelector('button[type="submit"]');
const cityChoices = document.querySelector('#city-choices');
let busy = false;
let selectedCity = null;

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

// Request matching cities using the trimmed search text.
async function searchCities(query) {
    const parameters = new URLSearchParams({ name: query, count: '5', language: 'fa' });
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${parameters}`);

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

// Remember the selected city and display its available location details.
function selectCity(city) {
    selectedCity = city;
    cityChoices.replaceChildren();
    cityChoices.hidden = true;
    message.textContent = `شهر انتخاب‌شده: ${[city.name, city.admin1, city.country].filter(Boolean).join('، ')}`;
}

// Select the city associated with the clicked choice.
function handleCityChoice(event) {
    selectCity(event.currentTarget.city);
}

// Show up to five accessible choices for matching cities.
function showCityChoices(cities) {
    for (const city of cities.slice(0, 5)) {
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
    busy = true;
    searchButton.disabled = true;
    message.textContent = 'در حال جستجو…';

    try {
        const cities = await searchCities(query);
        if (cities.length === 0) {
            message.textContent = 'شهری با این نام پیدا نشد';
        } else if (cities.length === 1) {
            selectCity(cities[0]);
        } else {
            showCityChoices(cities);
        }
    } catch (error) {
        message.textContent = 'جستجو انجام نشد. دوباره تلاش کنید.';
    } finally {
        busy = false;
        searchButton.disabled = false;
    }
}

searchForm.addEventListener('submit', handleSearch);
