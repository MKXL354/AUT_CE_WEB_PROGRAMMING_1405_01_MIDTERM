const searchForm = document.querySelector('#search-form');
const cityInput = document.querySelector('#city-input');
const message = document.querySelector('#message');

// Validate the search and show temporary feedback without reloading.
function handleSearch(event) {
  event.preventDefault();
  const city = cityInput.value.trim();

  if (!city) {
    message.textContent = 'نام شهر را وارد کنید.';
    return;
  }

  message.textContent = `نام شهر ثبت شد: ${city}`;
}

searchForm.addEventListener('submit', handleSearch);
