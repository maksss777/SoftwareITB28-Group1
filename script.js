/* ==========================================================
   Софтверити — скрипт
   1. Данные и сохранение
   2. Помощники для дат
   3. Шаблоны экранов (Day, Week, Month, Settings, Results)
   4. Полоса прокрутки недели
   5. Показ экрана и обработка кликов
   ========================================================== */


/* ---------- 1. Данные и сохранение ---------- */

// Короткая запись для document.querySelector
const $ = (selector) => document.querySelector(selector);

const MS_IN_DAY = 24 * 60 * 60 * 1000;

// Праздники: "месяц-день" -> название
const HOLIDAYS = {
  "01-01": "Новый год",
  "03-08": "8 марта",
  "05-01": "1 мая",
  "05-05": "Cinco de Mayo",
  "05-09": "9 мая",
  "12-31": "Канун НГ",
};

// Сегодняшняя дата без времени
const now = new Date();
const TODAY = new Date(now.getFullYear(), now.getMonth(), now.getDate());

// Всё состояние сайта лежит в одном объекте
const state = {
  view: "day",        // какой экран открыт: day | week | month | settings | results
  date: TODAY,        // выбранная дата
  tasks: {},          // задачи: { "2026-12-20": [ {id, text, status}, ... ] }
  prefs: {            // настройки
    accent: "#ff9999",
    dark: false,
    notify: false,
  },
};

// Статусы задачи: "todo" (не отмечена), "done", "fail", "later"

// Загружаем сохранённое из браузера
try {
  const saved = JSON.parse(localStorage.getItem("softy") || "null");
  if (saved) {
    state.tasks = saved.tasks || {};
    Object.assign(state.prefs, saved.prefs);
  }
} catch (error) {
  // если хранилище недоступно — просто работаем без сохранения
}

function save() {
  try {
    localStorage.setItem("softy", JSON.stringify({
      tasks: state.tasks,
      prefs: state.prefs,
    }));
  } catch (error) {
    // игнорируем
  }
}


/* ---------- 2. Помощники для дат ---------- */

// Дата -> строка "2026-12-20" (по ней храним задачи)
function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Строка "2026-12-20" -> дата
function parseKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// Прибавить дни к дате (можно отрицательные)
function addDays(date, count) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

// Понедельник той недели, в которой лежит дата
function mondayOf(date) {
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return addDays(date, -daysSinceMonday);
}

// Форматирование даты по-русски
function formatDate(date, options) {
  return date.toLocaleDateString("ru-RU", options);
}

// Первая буква заглавная
function capitalize(text) {
  return text[0].toUpperCase() + text.slice(1);
}

// Защита от вставки html в текст задачи
function escapeHtml(text) {
  const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  return text.replace(/[&<>"]/g, (char) => replacements[char]);
}

// Список задач дня (если его нет — создаём пустой)
function tasksOf(key) {
  if (!state.tasks[key]) {
    state.tasks[key] = [];
  }
  return state.tasks[key];
}

// Сколько процентов задач дня выполнено
function donePercent(key) {
  const list = tasksOf(key);
  if (list.length === 0) return 0;
  const done = list.filter((task) => task.status === "done").length;
  return Math.round((done / list.length) * 100);
}


/* ---------- 3. Шаблоны экранов ---------- */

// Одна задача (используется в Day и Week)
function taskHtml(key, task) {
  const isDone = task.status === "done";
  const isFail = task.status === "fail";
  const data = `data-key="${key}" data-id="${task.id}"`;

  return `
    <div class="task ${isDone ? "done" : ""}">
      <button class="icon ok ${isDone ? "on" : ""}" data-action="done" ${data}
              aria-label="Выполнено" aria-pressed="${isDone}">✓</button>
      <p>${escapeHtml(task.text)}</p>
      <button class="icon no ${isFail ? "on" : ""}" data-action="fail" ${data}
              aria-label="Не выполнено" aria-pressed="${isFail}">✕</button>
      <button class="mini" data-action="later" ${data}
              title="Отложить на завтра" aria-label="Отложить на завтра">⏱</button>
      <button class="mini" data-action="delete" ${data}
              title="Удалить" aria-label="Удалить">🗑</button>
    </div>`;
}

// Шапка: стрелка назад, заголовок, стрелка вперёд
function headerHtml(title) {
  return `
    <div class="top">
      <button class="nav" data-step="-1" aria-label="Назад">‹</button>
      <div class="title" aria-live="polite">${title}</div>
      <button class="nav" data-step="1" aria-label="Вперёд">›</button>
    </div>`;
}

/* --- Экран Day --- */
function dayView() {
  const key = dateKey(state.date);
  const list = tasksOf(key);
  const title = capitalize(formatDate(state.date, { weekday: "long", day: "numeric", month: "long" }));

  const tasksHtml = list.length > 0
    ? list.map((task) => taskHtml(key, task)).join("")
    : `<p class="empty">На этот день задач нет. Добавьте первую выше.</p>`;

  return headerHtml(title) + `
    <section class="panel">
      <form class="add" data-add="${key}">
        <input name="text" placeholder="Новая задача" aria-label="Новая задача" autocomplete="off">
        <button>Добавить</button>
      </form>
      <div class="bar" style="margin-bottom:16px"><i style="width:${donePercent(key)}%"></i></div>
      ${tasksHtml}
    </section>`;
}

/* --- Экран Week --- */
function weekView() {
  const monday = mondayOf(state.date);

  // Номер недели в году
  const firstMonday = mondayOf(new Date(state.date.getFullYear(), 0, 1));
  const weekNumber = Math.round((monday - firstMonday) / (7 * MS_IN_DAY)) + 1;

  // Семь карточек: с понедельника по воскресенье
  let cards = "";
  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    const key = dateKey(day);
    const list = tasksOf(key);
    const percent = donePercent(key);
    const isToday = key === dateKey(TODAY);

    const tasksHtml = list.length > 0
      ? list.map((task) => taskHtml(key, task)).join("")
      : `<p class="empty">Пусто</p>`;

    cards += `
      <article class="week-card ${isToday ? "today" : ""}">
        <div class="week-head">
          <span>${formatDate(day, { weekday: "short" })} ${day.getDate()}</span>
          <button data-open-day="${key}" aria-label="Добавить задачу">+</button>
        </div>
        <div class="bar" title="${percent}%"><i style="width:${percent}%"></i></div>
        <div class="week-list">${tasksHtml}</div>
        <button class="week-result" data-go="results">${percent ? percent + "%" : "Результат"}</button>
      </article>`;
  }

  return headerHtml("Week " + weekNumber) + `
    <div class="scrollbar" id="scrollbar" aria-hidden="true"><div class="thumb"></div></div>
    <section class="week-scroll" id="weekScroll" tabindex="0" aria-label="Задачи недели">
      ${cards}
    </section>`;
}

/* --- Экран Month --- */
function monthView() {
  const year = state.date.getFullYear();
  const month = state.date.getMonth();
  const gridStart = mondayOf(new Date(year, month, 1));

  // Названия дней недели
  const weekdayNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  let html = weekdayNames.map((name) => `<div class="weekday-name">${name}</div>`).join("");

  // 35 клеток = 5 недель
  for (let i = 0; i < 35; i++) {
    const day = addDays(gridStart, i);
    const key = dateKey(day);
    const isOtherMonth = day.getMonth() !== month;
    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    const holiday = HOLIDAYS[key.slice(5)];
    const taskCount = tasksOf(key).length;

    // Первое число соседнего месяца подписываем названием месяца
    const isFirstOfOther = isOtherMonth && day.getDate() === 1;
    const label = isFirstOfOther
      ? `${day.getDate()} ${formatDate(day, { month: "long" })}`
      : day.getDate();

    const classes = [
      "cell",
      isWeekend ? "weekend" : "",
      isOtherMonth ? "other" : "",
      key === dateKey(TODAY) ? "today" : "",
    ].join(" ");

    html += `
      <button class="${classes}" data-open-day="${key}"
              aria-label="${formatDate(day, { day: "numeric", month: "long" })}">
        ${label}
        ${holiday && !isOtherMonth ? `<small>${holiday}</small>` : ""}
        ${taskCount ? `<em class="count">${taskCount}</em>` : ""}
      </button>`;
  }

  const title = capitalize(formatDate(state.date, { month: "long", year: "numeric" }));
  return headerHtml(title) + `<section class="month-grid">${html}</section>`;
}

/* --- Экран Settings --- */
function settingsView() {
  const colors = [
    { hex: "#b7a8d6", name: "Фиолетовый", share: "40%" },
    { hex: "#f98080", name: "Коралловый", share: "35%" },
    { hex: "#a8d6e8", name: "Голубой", share: "25%" },
  ];

  // Текущий цвет для надписи в центре кольца
  const current = colors.find((color) => color.hex === state.prefs.accent)
    || { hex: "#ff9999", name: "Розовый", share: "—" };

  const swatches = colors.map((color) => swatchHtml(color.hex, color.name, color.share)).join("")
    + swatchHtml("#ff9999", "Розовый", "по умолчанию");

  return `
    <div class="top"><div class="title">Настройки</div></div>

    <section class="sheet">
      <h2>Colors</h2>
      <div class="colors">
        <div class="ring-wrap">
          <div class="ring"></div>
          <div class="ring-center">
            <span>${current.hex}</span>
            <b>${current.share}</b>
            <span class="color-name">${current.name}</span>
          </div>
        </div>
        <div>${swatches}</div>
      </div>
    </section>

    <section class="sheet row">
      <b id="labelNotify">Notification</b>
      <button class="toggle" role="switch" aria-labelledby="labelNotify"
              aria-checked="${state.prefs.notify}" data-toggle="notify"></button>
    </section>

    <section class="sheet row">
      <b id="labelDark">Dark Mode</b>
      <button class="toggle" role="switch" aria-labelledby="labelDark"
              aria-checked="${state.prefs.dark}" data-toggle="dark"></button>
    </section>`;
}

// Кнопка выбора цвета
function swatchHtml(hex, name, share) {
  const isActive = hex === state.prefs.accent;
  return `
    <button class="swatch ${isActive ? "on" : ""}" data-accent="${hex}">
      <i style="background:${hex}"></i>
      <span><b>${name}</b><small>${share}</small></span>
    </button>`;
}

/* --- Экран Results --- */

// Считаем задачи по статусам
function countResults() {
  const counts = { done: 0, fail: 0, later: 0, skipped: 0 };
  const todayKey = dateKey(TODAY);

  for (const key in state.tasks) {
    for (const task of state.tasks[key]) {
      if (task.status === "done") counts.done++;
      else if (task.status === "fail") counts.fail++;
      else if (task.status === "later") counts.later++;
      else if (key < todayKey) counts.skipped++;   // прошёл день, а задачу не отметили
    }
  }
  return counts;
}

function resultsView() {
  const counts = countResults();
  const total = counts.done + counts.fail + counts.later + counts.skipped;
  const percentOf = (value) => (total ? Math.round((value / total) * 100) : 0);

  const rows = [
    { name: "Выполнено", value: counts.done, color: "#1fb91f", icon: "✓" },
    { name: "Не выполнено", value: counts.fail, color: "#ea5f5f", icon: "✕" },
    { name: "Отсрочено", value: counts.later, color: "#9f92d0", icon: "◔" },
    { name: "Пропущено", value: counts.skipped, color: "#2ba6e0", icon: "−" },
  ];

  // Градиент для круговой диаграммы: "цвет от% до%, ..."
  let from = 0;
  const gradient = total
    ? rows.map((row) => {
        const start = from;
        from += (row.value / total) * 100;
        return `${row.color} ${start}% ${from}%`;
      }).join(", ")
    : "#dddddd 0 100%";

  const legend = rows.map((row) => `
    <span><i style="background:${row.color}"></i>${row.name} ${percentOf(row.value)}%</span>`).join("");

  const stats = rows.map((row) => `
    <div class="stat">
      <span class="badge" style="background:${row.color}">${row.icon}</span>
      <div class="label">${row.name}<small>${percentOf(row.value)}%</small></div>
      <span class="number">${row.value}</span>
    </div>`).join("");

  return `
    <div class="top"><div class="title"><b>Результаты</b></div></div>

    <section class="results-box">
      <div class="bar"><i style="width:${percentOf(counts.done)}%"></i></div>
      <p>Выполнено ${counts.done} из ${total}</p>

      <div class="results-grid">
        <div class="total">
          <b style="font-size:22px">Итого</b>
          <div class="donut-wrap">
            <div class="donut" style="background:conic-gradient(${gradient})"></div>
            <div class="ring-center">
              <b>${percentOf(counts.done)}%</b>
              <span>выполнено</span>
            </div>
          </div>
          <div class="legend">${legend}</div>
        </div>
        <div class="stats">${stats}</div>
      </div>
    </section>`;
}


/* ---------- 4. Полоса прокрутки недели ---------- */

// Связываем верхнюю полосу (scrollbar) с лентой карточек (weekScroll)
function setupWeekScrollbar() {
  const bar = $("#scrollbar");
  const scroller = $("#weekScroll");
  if (!bar || !scroller) return;   // мы не на экране Week

  const thumb = bar.querySelector(".thumb");

  // Ползунок повторяет положение ленты: ширина и сдвиг считаем в процентах
  function updateThumb() {
    const visible = scroller.clientWidth / scroller.scrollWidth;   // какая часть видна (0..1)
    const offset = scroller.scrollLeft / scroller.scrollWidth;     // насколько прокручено (0..1)
    thumb.style.width = visible * 100 + "%";
    thumb.style.left = offset * 100 + "%";
  }

  // Поставить ленту так, чтобы ползунок оказался под курсором
  function scrollToPointer(clientX) {
    const barBox = bar.getBoundingClientRect();
    const fraction = (clientX - barBox.left) / barBox.width;                  // 0..1 по полосе
    const target = fraction * scroller.scrollWidth - scroller.clientWidth / 2;
    scroller.scrollLeft = target;                                             // браузер сам ограничит края
  }

  scroller.addEventListener("scroll", updateThumb);
  window.addEventListener("resize", updateThumb);

  // Клик и перетаскивание по полосе
  bar.addEventListener("pointerdown", (event) => {
    bar.setPointerCapture(event.pointerId);
    scrollToPointer(event.clientX);
    bar.onpointermove = (moveEvent) => scrollToPointer(moveEvent.clientX);
  });
  bar.addEventListener("pointerup", () => {
    bar.onpointermove = null;
  });

  updateThumb();
}


/* ---------- 5. Показ экрана и обработка кликов ---------- */

// Применить тему и главный цвет
function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = state.prefs.dark ? "dark" : "light";
  root.style.setProperty("--btn", state.prefs.accent);
}

// Перерисовать текущий экран
function render() {
  applyTheme();

  const views = {
    day: dayView,
    week: weekView,
    month: monthView,
    settings: settingsView,
    results: resultsView,
  };
  $("#main").innerHTML = views[state.view]();

  setupWeekScrollbar();

  // Подсветить кнопку текущего экрана в меню
  document.querySelectorAll(".side [data-go]").forEach((button) => {
    button.classList.toggle("on", button.dataset.go === state.view);
  });
}

// Перейти на другой экран
function goTo(view) {
  state.view = view;
  history.replaceState(null, "", "#" + view);
  render();
}

// Стрелки в шапке: листаем день / неделю / месяц
function step(direction) {
  if (state.view === "week") {
    state.date = addDays(state.date, 7 * direction);
  } else if (state.view === "month") {
    state.date = new Date(state.date.getFullYear(), state.date.getMonth() + direction, 1);
  } else {
    state.date = addDays(state.date, direction);
  }
  render();
}

// Действия с задачей: done / fail / later / delete
function changeTask(key, id, action) {
  const list = tasksOf(key);
  const task = list.find((item) => String(item.id) === id);
  if (!task) return;

  if (action === "done") {
    task.status = task.status === "done" ? "todo" : "done";
  } else if (action === "fail") {
    task.status = task.status === "fail" ? "todo" : "fail";
  } else if (action === "delete") {
    state.tasks[key] = list.filter((item) => item !== task);
  } else if (action === "later") {
    // убираем из этого дня и переносим на завтра
    state.tasks[key] = list.filter((item) => item !== task);
    task.status = "later";
    tasksOf(dateKey(addDays(parseKey(key), 1))).push(task);
  }
  save();
  render();
}

// Включение и выключение переключателей
function toggle(name) {
  state.prefs[name] = !state.prefs[name];
  save();

  // Если включили уведомления — просим разрешение у браузера
  const canAsk = window.Notification && Notification.permission === "default";
  if (name === "notify" && state.prefs.notify && canAsk) {
    try { Notification.requestPermission(); } catch (error) { /* игнорируем */ }
  }
  render();
}

// Один обработчик на все клики (смотрим, какая кнопка нажата)
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;

  if (data.go) {
    goTo(data.go);
  } else if (data.step) {
    step(Number(data.step));
  } else if (data.openDay) {
    state.date = parseKey(data.openDay);
    goTo("day");
  } else if (data.accent) {
    state.prefs.accent = data.accent;
    save();
    render();
  } else if (data.toggle) {
    toggle(data.toggle);
  } else if (data.action) {
    changeTask(data.key, data.id, data.action);
  }
});

// Добавление новой задачи
document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-add]");
  if (!form) return;
  event.preventDefault();

  const text = form.elements.text.value.trim();
  if (text) {
    tasksOf(form.dataset.add).push({ id: Date.now() + Math.random(), text, status: "todo" });
    save();
    render();
    $(".add input").focus();
  }
});

// Старт: открываем экран из адреса (#week и т.п.)
const startView = location.hash.slice(1);
if (["day", "week", "month", "settings", "results"].includes(startView)) {
  state.view = startView;
}
render();
