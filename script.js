/* ==========================================================
   1. НАЧАЛО: переменные и загрузка сохранённых данных
   ========================================================== */

// Короткая запись для поиска элемента на странице
const $ = (selector) => document.querySelector(selector);

let view = 'week';   // текущий режим: 'day', 'week' или 'year'
let data = {};       // все заметки: { "week:2026-11-10": [ {id, text, done}, ... ] }

// Достаём сохранённое из памяти браузера (localStorage)
try {
  view = localStorage.getItem('todo-view') || 'week';
  data = JSON.parse(localStorage.getItem('todo-v1')) || {};
} catch (e) {
  // Если память недоступна — просто начинаем с пустого списка
}

// Сохраняем заметки и режим в память браузера
function save() {
  try {
    localStorage.setItem('todo-v1', JSON.stringify(data));
    localStorage.setItem('todo-view', view);
  } catch (e) {
    // Если сохранить нельзя — ничего не делаем
  }
}


/* ==========================================================
   2. ДАТЫ И КОЛОНКИ
   ========================================================== */

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS   = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Превращает дату в строку вида "2026-11-10"
function iso(date) {
  const year  = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day   = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

// Защита: заменяет опасные символы, чтобы текст заметки не сломал страницу
function esc(text) {
  const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  return text.replace(/[&<>"]/g, (char) => replacements[char]);
}

// Возвращает список колонок для текущего режима
function columns() {
  const today = new Date();

  // Режим «Day»: одна колонка — сегодня
  if (view === 'day') {
    return [{
      id: iso(today),
      label: WEEKDAYS[(today.getDay() + 6) % 7],
      sub: today.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
    }];
  }

  // Режим «Year»: 12 колонок — по одной на месяц
  if (view === 'year') {
    return MONTHS.map((name, i) => ({
      id: today.getFullYear() + '-m' + i,
      label: name,
      sub: String(today.getFullYear())
    }));
  }

  // Режим «Week»: 7 колонок — дни текущей недели
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  return WEEKDAYS.map((name, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return {
      id: iso(day),
      label: name,
      sub: day.getDate() + '.' + String(day.getMonth() + 1).padStart(2, '0')
    };
  });
}


/* ==========================================================
   3. ОТРИСОВКА (рисуем карточки на странице)
   ========================================================== */

// Иконки для квадратика: галочка и крестик
const CHECK = '<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>';

// openKey — ключ карточки, у которой нужно оставить открытым поле ввода
function render(openKey) {

  // Подсвечиваем кнопку выбранного режима
  document.querySelectorAll('.side .menu button').forEach((button) => {
    button.classList.toggle('on', button.dataset.v === view);
  });

  // Собираем HTML всех карточек
  $('#cols').innerHTML = columns().map((col) => {
    const key   = view + ':' + col.id;                       // ключ этой колонки
    const list  = data[key] || [];                           // заметки колонки
    const done  = list.filter((item) => item.done).length;   // сколько выполнено
    const pct   = list.length ? Math.round(done / list.length * 100) : 0;
    const full  = (pct === 100) || (list.length === 0);      // показывать «Результат»?

    // HTML списка заметок (или надпись, что их нет)
    const items = list.length
      ? list.map((item) => `
          <li class="${item.done ? 'done' : ''}" data-id="${item.id}">
            <button class="chk" aria-label="Отметить">${item.done ? CHECK : CROSS}</button>
            <span class="t" title="${esc(item.text)}">${esc(item.text)}</span>
            <button class="del" aria-label="Удалить">×</button>
          </li>`).join('')
      : '<li class="empty" style="display:block;min-height:0">Заметок пока нет</li>';

    // HTML всей карточки
    return `
      <section class="card" data-k="${key}">

        <header>
          <span>${col.label}</span>
          <button class="add" aria-label="Добавить заметку">+</button>
          <small>${col.sub}</small>
        </header>

        <div class="prog"><i style="width:${pct}%"></i></div>
        <hr>

        <form class="new" ${openKey === key ? '' : 'hidden'}>
          <input maxlength="200" placeholder="Новая заметка…" aria-label="Новая заметка">
        </form>

        <ul>${items}</ul>

        <div class="res ${full ? 'full' : ''}">
          <div style="width:${full ? 100 : pct}%">${full ? 'Результат' : pct + '%'}</div>
        </div>

      </section>`;
  }).join('');

  // Если нужно — ставим курсор в поле ввода
  if (openKey) {
    const input = document.querySelector(`[data-k="${openKey}"] input`);
    if (input) input.focus();
  }

  updateScrollbar();
}


/* ==========================================================
   4. ДЕЙСТВИЯ: добавить, отметить, удалить
   ========================================================== */

const cols = $('#cols');

// Клики внутри карточек
cols.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;

  const key  = card.dataset.k;
  const item = e.target.closest('li');

  // Нажали «+» — показываем или прячем поле ввода
  if (e.target.closest('.add')) {
    const form = card.querySelector('.new');
    form.hidden = !form.hidden;
    if (!form.hidden) form.querySelector('input').focus();
    return;
  }

  // Дальше работаем только с настоящими заметками
  if (!item || item.classList.contains('empty')) return;

  const id   = Number(item.dataset.id);
  const list = data[key] || [];

  if (e.target.closest('.chk')) {
    // Нажали на квадратик — меняем «выполнено / не выполнено»
    const task = list.find((t) => t.id === id);
    task.done = !task.done;
  } else if (e.target.closest('.del')) {
    // Нажали «×» — удаляем заметку
    data[key] = list.filter((t) => t.id !== id);
  } else {
    return;
  }

  save();
  render();
});

// Отправка формы (Enter) — добавляем новую заметку
cols.addEventListener('submit', (e) => {
  e.preventDefault();

  const card  = e.target.closest('.card');
  const input = e.target.querySelector('input');
  const text  = input.value.trim();
  if (!text) return;

  const key = card.dataset.k;
  if (!data[key]) data[key] = [];

  data[key].push({ id: Date.now(), text: text, done: false });

  save();
  render(key);   // оставляем поле открытым, чтобы можно было добавить ещё
});

// Клавиша Esc закрывает поле ввода
cols.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.target.matches('.new input')) {
    e.target.closest('.new').hidden = true;
  }
});

// Кнопки Day / Year / Week
document.querySelectorAll('.side .menu button').forEach((button) => {
  button.onclick = () => {
    view = button.dataset.v;
    save();
    render();
    cols.scrollLeft = 0;
    updateScrollbar();
  };
});


/* ==========================================================
   5. ВЕРХНЯЯ ПОЛОСА ПРОКРУТКИ
   ========================================================== */

const thumb = $('#thumb');
const track = $('#track');

// Подгоняем размер и положение ползунка под прокрутку карточек
function updateScrollbar() {
  const ratio = cols.clientWidth / cols.scrollWidth;

  if (ratio >= 0.999) {
    // Всё помещается — ползунок на всю ширину
    thumb.style.width = '100%';
    thumb.style.left = '0';
    return;
  }

  thumb.style.width = (ratio * 100) + '%';
  thumb.style.left  = (cols.scrollLeft / cols.scrollWidth * 100) + '%';
}

cols.addEventListener('scroll', updateScrollbar);
addEventListener('resize', updateScrollbar);

// Перетаскивание ползунка мышкой или пальцем
let drag = null;

thumb.addEventListener('pointerdown', (e) => {
  drag = { startX: e.clientX, startScroll: cols.scrollLeft };
  thumb.setPointerCapture(e.pointerId);
});

thumb.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const shift = e.clientX - drag.startX;
  cols.scrollLeft = drag.startScroll + shift * cols.scrollWidth / track.clientWidth;
});

thumb.addEventListener('pointerup', () => {
  drag = null;
});

// Клик по пустому месту полосы — прыжок в это место
track.addEventListener('pointerdown', (e) => {
  if (e.target === track) {
    cols.scrollLeft = (e.offsetX / track.clientWidth) * cols.scrollWidth - cols.clientWidth / 2;
  }
});


/* ==========================================================
   6. НАСТРОЙКИ (шестерёнка)
   ========================================================== */

const overlay = $('#ov');
let sure = false;   // нажали ли уже «Очистить всё» один раз

// Открыть окно настроек
$('#gear').onclick = () => {
  overlay.classList.add('show');
};

// Закрыть окно настроек
$('#close').onclick = () => {
  overlay.classList.remove('show');
  sure = false;
  $('#clrAll').textContent = 'Очистить всё';
};

// Клик по тёмному фону тоже закрывает окно
overlay.onclick = (e) => {
  if (e.target === overlay) $('#close').click();
};

// Удалить только выполненные заметки
$('#clrDone').onclick = () => {
  Object.keys(data).forEach((key) => {
    data[key] = data[key].filter((item) => !item.done);
  });
  save();
  render();
  $('#close').click();
};

// Удалить всё (с подтверждением вторым нажатием)
$('#clrAll').onclick = function () {
  if (!sure) {
    sure = true;
    this.textContent = 'Точно удалить? Нажмите ещё раз';
    return;
  }
  data = {};
  save();
  render();
  $('#close').click();
};
/* ==========================================================
   ТЕМА (светлая / тёмная)
   ========================================================== */

// Включает выбранную тему и запоминает её
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);

  $('#themeLight').classList.toggle('on', theme === 'light');
  $('#themeDark').classList.toggle('on', theme === 'dark');

  try {
    localStorage.setItem('todo-theme', theme);
  } catch (e) {}
}

// Нажатия на кнопки
$('#themeLight').onclick = () => setTheme('light');
$('#themeDark').onclick = () => setTheme('dark');

// При запуске сайта достаём сохранённую тему
let savedTheme = null;
try {
  savedTheme = localStorage.getItem('todo-theme');
} catch (e) {}

if (savedTheme) setTheme(savedTheme);

/* ==========================================================
   7. ЗАПУСК
   ========================================================== */
render();
