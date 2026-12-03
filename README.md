# هوای شهر من | My City's Weather

A Persian-language weather site built as a midterm project for **Web Programming**. Search for a city in Persian or English to see its current weather and seven-day forecast.

## Features

- City search and selection using Open-Meteo geocoding.
- Current conditions and a seven-day forecast, with day and night styles.
- Celsius/Fahrenheit switch and up to five recently viewed cities.
- A 30-minute weather cache; expired data is labeled if a fresh request fails.
- Responsive, right-to-left layout with Persian labels.

## Run locally

1. Clone the repository and open its folder:
   ```sh
   git clone https://github.com/MKXL354/AUT_CE_WEB_PROGRAMMING_1405_01_MIDTERM.git
   cd AUT_CE_WEB_PROGRAMMING_1405_01_MIDTERM
   ```
2. Start a local server, for example with Python:
   ```sh
   python -m http.server 8000
   ```
3. Open `http://localhost:8000/` in your browser. Search for a city and select a match if prompted.

No dependencies, build step, or API key are required. Internet access is needed to fetch weather data.

## GitHub Pages

Open the site at [GitHub Pages](https://mkxl354.github.io/AUT_CE_WEB_PROGRAMMING_1405_01_MIDTERM/).

## Built with

HTML, CSS, browser JavaScript, and the [Open-Meteo API](https://open-meteo.com/). Preferences, recent cities, and cached forecasts use browser local storage.
