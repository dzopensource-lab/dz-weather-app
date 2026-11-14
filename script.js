const API_GEO = "https://geocoding-api.open-meteo.com/v1/search";
const API_WEATHER = "https://api.open-meteo.com/v1/forecast";
const STORAGE_KEY = "dz-weather-last";

const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const suggestions = document.getElementById("suggestions");
const status = document.getElementById("status");
const weatherEl = document.getElementById("weather");
const errorEl = document.getElementById("error");
const geoBtn = document.getElementById("geo-btn");

const WEATHER_CODES = {
  0: { emoji: "☀️", label: "Clear sky" },
  1: { emoji: "🌤️", label: "Mainly clear" },
  2: { emoji: "⛅", label: "Partly cloudy" },
  3: { emoji: "☁️", label: "Overcast" },
  45: { emoji: "🌫️", label: "Fog" },
  48: { emoji: "🌫️", label: "Rime fog" },
  51: { emoji: "🌦️", label: "Light drizzle" },
  53: { emoji: "🌦️", label: "Drizzle" },
  55: { emoji: "🌦️", label: "Heavy drizzle" },
  61: { emoji: "🌧️", label: "Light rain" },
  63: { emoji: "🌧️", label: "Rain" },
  65: { emoji: "🌧️", label: "Heavy rain" },
  71: { emoji: "🌨️", label: "Light snow" },
  73: { emoji: "🌨️", label: "Snow" },
  75: { emoji: "❄️", label: "Heavy snow" },
  80: { emoji: "🌦️", label: "Rain showers" },
  95: { emoji: "⛈️", label: "Thunderstorm" },
  99: { emoji: "⛈️", label: "Thunderstorm + hail" },
};

function getWeather(code) {
  return WEATHER_CODES[code] || { emoji: "❓", label: "Unknown" };
}

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.classList.remove("hidden");
  weatherEl.classList.add("hidden");
  setTimeout(() => errorEl.classList.add("hidden"), 5000);
}

function showLoading() {
  weatherEl.innerHTML = '<div class="loading"><div class="spinner"></div><p style="margin-top:1rem">Loading...</p></div>';
  weatherEl.classList.remove("hidden");
}

function formatDay(dateStr, index) {
  if (index === 0) return "Today";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en", { weekday: "short" });
}

async function fetchWeather(lat, lon, name, country) {
  showLoading();
  try {
    const url = `${API_WEATHER}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=7`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Weather API failed");
    const data = await res.json();

    const current = data.current;
    const daily = data.daily;
    const cond = getWeather(current.weather_code);

    const forecastHTML = daily.time.map((date, i) => {
      const c = getWeather(daily.weather_code[i]);
      return `
        <div class="forecast-day">
          <div class="day-name">${formatDay(date, i)}</div>
          <div class="emoji">${c.emoji}</div>
          <div class="temp-range">
            <span class="temp-max">${Math.round(daily.temperature_2m_max[i])}°</span>
            <span class="temp-min">${Math.round(daily.temperature_2m_min[i])}°</span>
          </div>
        </div>
      `;
    }).join("");

    weatherEl.innerHTML = `
      <div class="city-name">${name}</div>
      <div class="city-country">${country}</div>
      <div class="current">
        <div class="emoji">${cond.emoji}</div>
        <div>
          <div class="temp">${Math.round(current.temperature_2m)}°C</div>
          <div class="condition">${cond.label}</div>
        </div>
      </div>
      <div class="details">
        <div class="detail">
          <div class="label">Humidity</div>
          <div class="value">${current.relative_humidity_2m}%</div>
        </div>
        <div class="detail">
          <div class="label">Wind</div>
          <div class="value">${current.wind_speed_10m} km/h</div>
        </div>
        <div class="detail">
          <div class="label">Feels like</div>
          <div class="value">${Math.round(current.temperature_2m)}°C</div>
        </div>
      </div>
      <div class="forecast-title">7-Day Forecast</div>
      <div class="forecast">${forecastHTML}</div>
    `;
    weatherEl.classList.remove("hidden");
    errorEl.classList.add("hidden");

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lat, lon, name, country }));
  } catch (err) {
    showError("Failed to load weather. Try again.");
    console.error(err);
  }
}

let searchTimeout;
function debounce(fn, delay) {
  return (...args) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => fn(...args), delay);
  };
}

async function searchCities(query) {
  if (query.length < 2) {
    suggestions.innerHTML = "";
    return;
  }
  try {
    const res = await fetch(`${API_GEO}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`);
    const data = await res.json();
    if (!data.results) {
      suggestions.innerHTML = "";
      return;
    }
    suggestions.innerHTML = data.results.map(r => `
      <div class="suggestion" data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${r.name}" data-country="${r.country || ''}">
        ${r.name} <span class="country">${r.country || r.admin1 || ''}</span>
      </div>
    `).join("");

    suggestions.querySelectorAll(".suggestion").forEach(el => {
      el.addEventListener("click", () => {
        const { lat, lon, name, country } = el.dataset;
        suggestions.innerHTML = "";
        input.value = name;
        fetchWeather(lat, lon, name, country);
      });
    });
  } catch (err) {
    console.error("Search failed", err);
  }
}

input.addEventListener("input", debounce((e) => searchCities(e.target.value.trim()), 300));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const query = input.value.trim();
  if (!query) return;

  try {
    const res = await fetch(`${API_GEO}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`);
    const data = await res.json();
    if (!data.results || !data.results.length) {
      showError("City not found. Try another name.");
      return;
    }
    const r = data.results[0];
    suggestions.innerHTML = "";
    fetchWeather(r.latitude, r.longitude, r.name, r.country || "");
  } catch (err) {
    showError("Search failed. Check connection.");
  }
});

geoBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showError("Geolocation not supported.");
    return;
  }
  showLoading();
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=&latitude=${latitude}&longitude=${longitude}&count=1&language=en&format=json`);
        const data = await res.json();
        const name = data.results?.[0]?.name || "My location";
        const country = data.results?.[0]?.country || "";
        fetchWeather(latitude, longitude, name, country);
      } catch {
        fetchWeather(latitude, longitude, "My location", "");
      }
    },
    () => showError("Location access denied."),
    { timeout: 10000 }
  );
});

// Load last city on start
window.addEventListener("DOMContentLoaded", () => {
  const last = localStorage.getItem(STORAGE_KEY);
  if (last) {
    try {
      const { lat, lon, name, country } = JSON.parse(last);
      fetchWeather(lat, lon, name, country);
    } catch {}
  }
});