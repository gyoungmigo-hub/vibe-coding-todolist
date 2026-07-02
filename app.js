const firebaseConfig = {
  apiKey: "AIzaSyAEvVFtYoPMOYDF2g80g3LnXn9jhn6IQ2M",
  authDomain: "miyago-todo-backend.firebaseapp.com",
  projectId: "miyago-todo-backend",
  storageBucket: "miyago-todo-backend.firebasestorage.app",
  messagingSenderId: "535412857872",
  appId: "1:535412857872:web:ab27f6cb32d7203475fe95",
  measurementId: "G-Y5NYGLK9ZS",
  databaseURL: "https://miyago-todo-backend-default-rtdb.firebaseio.com/",
};

firebase.initializeApp(firebaseConfig);
const todosRef = firebase.database().ref("todos");

const app = document.getElementById("app");
const viewTabs = document.getElementById("viewTabs");
const listPanel = document.getElementById("listPanel");
const calendarPanel = document.getElementById("calendarPanel");
const calendarContainer = document.getElementById("calendarContainer");
const calTitle = document.getElementById("calTitle");
const calPrev = document.getElementById("calPrev");
const calNext = document.getElementById("calNext");
const calToday = document.getElementById("calToday");
const todoForm = document.getElementById("todoForm");
const todoInput = document.getElementById("todoInput");
const todoDateTime = document.getElementById("todoDateTime");
const todoList = document.getElementById("todoList");
const emptyMessage = document.getElementById("emptyMessage");
const totalCount = document.getElementById("totalCount");
const doneCount = document.getElementById("doneCount");
const alarmBanner = document.getElementById("alarmBanner");
const alarmPermissionBtn = document.getElementById("alarmPermissionBtn");

const ALARM_HOUR = 6;
const ALARM_MINUTE = 0;
const ALARM_STORAGE_PREFIX = "alarm_notified_";
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

let todos = [];
let editingId = null;
let alarmTimerId = null;
let currentView = "list";
let focusDate = new Date();
let selectedDate = startOfDay(new Date());

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDatetimeLocalValue(timestamp) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseDatetimeLocal(value) {
  if (!value) return Date.now();
  return new Date(value).getTime();
}

function timestampAtDate(date, hours = 9, minutes = 0) {
  const d = new Date(date);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}

function formatDateTime(timestamp) {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMonthTitle(date) {
  return date.toLocaleDateString("ko-KR", { year: "numeric", month: "long" });
}

function formatWeekTitle(weekStart) {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const startStr = weekStart.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  const endStr = weekEnd.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  return `${weekStart.getFullYear()}년 ${startStr} ~ ${endStr}`;
}

function formatDayTitle(date) {
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

function setDefaultDateTime(date = selectedDate) {
  todoDateTime.value = toDatetimeLocalValue(timestampAtDate(date, 9, 0));
}

function getTodoDate(todo) {
  return todo.dueAt || todo.createdAt;
}

function getDateKey(timestamp) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getTodosForDate(date) {
  const key = getDateKey(date.getTime());
  return todos
    .filter((todo) => getDateKey(getTodoDate(todo)) === key)
    .sort((a, b) => getTodoDate(a) - getTodoDate(b));
}

function isSameDay(ts1, ts2) {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function isToday(date) {
  return isSameDay(date.getTime(), Date.now());
}

function isSameDate(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getWeekStart(date) {
  const d = startOfDay(date);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function getMonthGridDays(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(start.getDate() - start.getDay());

  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  return days;
}

function isPastAlarmTime(now) {
  return (
    now.getHours() > ALARM_HOUR ||
    (now.getHours() === ALARM_HOUR && now.getMinutes() >= ALARM_MINUTE)
  );
}

function wasAlarmSent(todoId, dateKey) {
  return localStorage.getItem(`${ALARM_STORAGE_PREFIX}${todoId}_${dateKey}`) === "1";
}

function markAlarmSent(todoId, dateKey) {
  localStorage.setItem(`${ALARM_STORAGE_PREFIX}${todoId}_${dateKey}`, "1");
}

function playAlarmSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const playBeep = (startTime, frequency) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.25, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.45);
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.45);
    };

    const t = ctx.currentTime;
    playBeep(t, 880);
    playBeep(t + 0.55, 880);
    playBeep(t + 1.1, 1100);
  } catch {
    // ignore audio errors
  }
}

function showInAppAlarm(todosToAlert) {
  const items = todosToAlert.map((todo) => `• ${todo.text}`).join("<br>");
  alarmBanner.innerHTML = `
    <strong>⏰ 오늘 할 일 알람 (새벽 6시)</strong>
    <p>${items}</p>
    <button type="button" class="alarm-dismiss">확인</button>
  `;
  alarmBanner.classList.remove("hidden");
  alarmBanner.querySelector(".alarm-dismiss").addEventListener("click", () => {
    alarmBanner.classList.add("hidden");
  });
}

function showBrowserNotification(todosToAlert) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const body = todosToAlert.map((todo) => todo.text).join("\n");
  new Notification("오늘 할 일 알람 (06:00)", {
    body,
    tag: `todo-alarm-${getDateKey(Date.now())}`,
  });
}

function triggerAlarm(todosToAlert) {
  if (todosToAlert.length === 0) return;

  playAlarmSound();
  showInAppAlarm(todosToAlert);
  showBrowserNotification(todosToAlert);

  const todayKey = getDateKey(Date.now());
  todosToAlert.forEach((todo) => markAlarmSent(todo.id, todayKey));
}

function getTodayTodosForAlarm() {
  const now = Date.now();
  return todos.filter((todo) => {
    if (todo.done) return false;
    const dueAt = getTodoDate(todo);
    if (!isSameDay(dueAt, now)) return false;
    return !wasAlarmSent(todo.id, getDateKey(now));
  });
}

function checkAlarms() {
  const now = new Date();
  if (!isPastAlarmTime(now)) return;
  triggerAlarm(getTodayTodosForAlarm());
}

function scheduleNextAlarmCheck() {
  if (alarmTimerId) clearTimeout(alarmTimerId);

  const now = new Date();
  const next = new Date(now);
  next.setHours(ALARM_HOUR, ALARM_MINUTE, 0, 0);

  if (now >= next) {
    next.setDate(next.getDate() + 1);
  }

  alarmTimerId = setTimeout(() => {
    checkAlarms();
    scheduleNextAlarmCheck();
  }, next.getTime() - now.getTime());
}

function updateAlarmPermissionButton() {
  if (!("Notification" in window)) {
    alarmPermissionBtn.classList.add("hidden");
    return;
  }

  alarmPermissionBtn.classList.toggle(
    "hidden",
    Notification.permission !== "default"
  );
}

async function requestAlarmPermission() {
  if (!("Notification" in window)) return;
  await Notification.requestPermission();
  updateAlarmPermissionButton();
  checkAlarms();
}

function startAlarmScheduler() {
  checkAlarms();
  scheduleNextAlarmCheck();
  setInterval(checkAlarms, 60 * 1000);
}

todosRef.on("value", (snapshot) => {
  const data = snapshot.val();
  if (!data) {
    todos = [];
  } else {
    todos = Object.entries(data)
      .map(([id, todo]) => ({ id, ...todo }))
      .sort((a, b) => getTodoDate(b) - getTodoDate(a));
  }
  render();
  checkAlarms();
});

function addTodo(text, dueAt) {
  const trimmed = text.trim();
  if (!trimmed) return;

  todosRef.push({
    text: trimmed,
    done: false,
    createdAt: Date.now(),
    dueAt,
  });
}

function deleteTodo(id) {
  if (editingId === id) editingId = null;
  todosRef.child(id).remove();
}

function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (todo) {
    todosRef.child(id).update({ done: !todo.done });
  }
}

function startEdit(id) {
  editingId = id;
  render();
  const input = document.querySelector(`[data-edit-id="${id}"]`);
  if (input) {
    input.focus();
    input.select();
  }
}

function saveEdit(id, newText, newDueAt) {
  const trimmed = newText.trim();
  if (!trimmed) {
    deleteTodo(id);
    return;
  }

  todosRef
    .child(id)
    .update({
      text: trimmed,
      dueAt: parseDatetimeLocal(newDueAt),
    })
    .then(() => {
      editingId = null;
      render();
    });
}

function cancelEdit() {
  editingId = null;
  render();
}

function selectDate(date) {
  selectedDate = startOfDay(date);
  focusDate = new Date(selectedDate);
  setDefaultDateTime(selectedDate);
  render();
}

function switchView(view) {
  currentView = view;
  if (view !== "list") {
    focusDate = new Date(selectedDate);
  }
  render();
}

function navigateCalendar(direction) {
  const step = direction === "prev" ? -1 : 1;

  if (currentView === "month") {
    focusDate.setMonth(focusDate.getMonth() + step);
  } else if (currentView === "week") {
    focusDate.setDate(focusDate.getDate() + step * 7);
  } else if (currentView === "day") {
    focusDate.setDate(focusDate.getDate() + step);
    selectedDate = startOfDay(focusDate);
    setDefaultDateTime(selectedDate);
  }

  render();
}

function goToToday() {
  focusDate = new Date();
  selectedDate = startOfDay(new Date());
  setDefaultDateTime(selectedDate);
  render();
}

function updateStats() {
  const total = todos.length;
  const done = todos.filter((t) => t.done).length;
  totalCount.textContent = `전체 ${total}`;
  doneCount.textContent = `완료 ${done}`;
}

function createTodoElement(todo) {
  const li = document.createElement("li");
  li.className = "todo-item";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "todo-checkbox";
  checkbox.checked = todo.done;
  checkbox.addEventListener("change", () => toggleTodo(todo.id));

  const actions = document.createElement("div");
  actions.className = "todo-actions";

  if (editingId === todo.id) {
    const editFields = document.createElement("div");
    editFields.className = "todo-edit-fields";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "todo-text-input";
    input.value = todo.text;
    input.dataset.editId = todo.id;
    input.maxLength = 200;

    const dateInput = document.createElement("input");
    dateInput.type = "datetime-local";
    dateInput.className = "todo-datetime-input-edit";
    dateInput.value = toDatetimeLocalValue(getTodoDate(todo));

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") saveEdit(todo.id, input.value, dateInput.value);
      if (e.key === "Escape") cancelEdit();
    });

    const saveBtn = document.createElement("button");
    saveBtn.className = "btn-icon save";
    saveBtn.title = "저장";
    saveBtn.textContent = "✓";
    saveBtn.addEventListener("click", () =>
      saveEdit(todo.id, input.value, dateInput.value)
    );

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "btn-icon cancel";
    cancelBtn.title = "취소";
    cancelBtn.textContent = "✕";
    cancelBtn.addEventListener("click", cancelEdit);

    editFields.append(input, dateInput);
    actions.append(saveBtn, cancelBtn);
    li.append(checkbox, editFields, actions);
  } else {
    const content = document.createElement("div");
    content.className = "todo-content";

    const span = document.createElement("span");
    span.className = "todo-text" + (todo.done ? " done" : "");
    span.textContent = todo.text;

    const dateSpan = document.createElement("span");
    const dueAt = getTodoDate(todo);
    const isOverdue = !todo.done && dueAt < Date.now();
    const isTodayTodo = isSameDay(dueAt, Date.now());
    dateSpan.className = "todo-date" + (isOverdue ? " overdue" : "");
    dateSpan.innerHTML =
      formatDateTime(dueAt) +
      (isTodayTodo && !todo.done ? ' <span class="alarm-tag">· 오늘 06:00 알람</span>' : "");

    const editBtn = document.createElement("button");
    editBtn.className = "btn-icon";
    editBtn.title = "수정";
    editBtn.textContent = "✎";
    editBtn.addEventListener("click", () => startEdit(todo.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn-icon delete";
    deleteBtn.title = "삭제";
    deleteBtn.textContent = "🗑";
    deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

    content.append(span, dateSpan);
    actions.append(editBtn, deleteBtn);
    li.append(checkbox, content, actions);
  }

  return li;
}

function renderListView() {
  todoList.innerHTML = "";

  todos.forEach((todo) => {
    todoList.appendChild(createTodoElement(todo));
  });

  emptyMessage.classList.toggle("hidden", todos.length > 0);
}

function renderMonthView() {
  calTitle.textContent = formatMonthTitle(focusDate);
  calendarContainer.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "month-grid";

  WEEKDAYS.forEach((name, index) => {
    const label = document.createElement("div");
    label.className = "month-weekday";
    if (index === 0) label.classList.add("sun");
    if (index === 6) label.classList.add("sat");
    label.textContent = name;
    grid.appendChild(label);
  });

  const days = getMonthGridDays(focusDate.getFullYear(), focusDate.getMonth());

  days.forEach((date) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "month-cell";

    if (date.getMonth() !== focusDate.getMonth()) {
      cell.classList.add("other-month");
    }
    if (isToday(date)) cell.classList.add("today");
    if (isSameDate(date, selectedDate)) cell.classList.add("selected");

    const dayNum = document.createElement("div");
    dayNum.className = "month-cell-date";
    const dayIndex = date.getDay();
    if (dayIndex === 0) dayNum.classList.add("sun");
    if (dayIndex === 6) dayNum.classList.add("sat");
    dayNum.textContent = date.getDate();

    const todosWrap = document.createElement("div");
    todosWrap.className = "month-cell-todos";
    const dayTodos = getTodosForDate(date);
    todosWrap.dataset.count = dayTodos.length > 0 ? `${dayTodos.length}개` : "";

    dayTodos.slice(0, 2).forEach((todo) => {
      const chip = document.createElement("span");
      chip.className = "month-todo-chip" + (todo.done ? " done" : "");
      chip.textContent = todo.text;
      todosWrap.appendChild(chip);
    });

    if (dayTodos.length > 2) {
      const more = document.createElement("span");
      more.className = "month-more";
      more.textContent = `+${dayTodos.length - 2}개 더`;
      todosWrap.appendChild(more);
    }

    cell.append(dayNum, todosWrap);
    cell.addEventListener("click", () => {
      selectDate(date);
      switchView("day");
    });

    grid.appendChild(cell);
  });

  calendarContainer.appendChild(grid);
}

function createDayMiniForm(date) {
  const form = document.createElement("form");
  form.className = "day-mini-form";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "day-mini-input";
  input.placeholder = "할 일";
  input.maxLength = 200;

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.className = "day-mini-btn";
  btn.textContent = "+";

  form.append(input, btn);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    addTodo(input.value, timestampAtDate(date, 9, 0));
    input.value = "";
  });

  return form;
}

function renderWeekView() {
  const weekStart = getWeekStart(focusDate);
  calTitle.textContent = formatWeekTitle(weekStart);
  calendarContainer.innerHTML = "";

  const grid = document.createElement("div");
  grid.className = "week-grid";

  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + i);

    const col = document.createElement("div");
    col.className = "week-col";
    if (isToday(date)) col.classList.add("today");
    if (isSameDate(date, selectedDate)) col.classList.add("selected");

    const header = document.createElement("button");
    header.type = "button";
    header.className = "week-col-header";

    const dayLabel = document.createElement("div");
    dayLabel.className = "week-col-day";
    dayLabel.textContent = WEEKDAYS[i];

    const dateLabel = document.createElement("div");
    dateLabel.className = "week-col-date";
    dateLabel.textContent = date.getDate();

    header.append(dayLabel, dateLabel);
    header.addEventListener("click", () => {
      selectDate(date);
      switchView("day");
    });

    const body = document.createElement("div");
    body.className = "week-col-body";

    getTodosForDate(date).forEach((todo) => {
      const item = document.createElement("div");
      item.className = "week-todo-item" + (todo.done ? " done" : "");
      item.textContent = todo.text;
      body.appendChild(item);
    });

    body.appendChild(createDayMiniForm(date));
    col.append(header, body);
    grid.appendChild(col);
  }

  calendarContainer.appendChild(grid);
}

function renderDayView() {
  calTitle.textContent = formatDayTitle(selectedDate);
  calendarContainer.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "day-view";

  const header = document.createElement("div");
  header.className = "day-view-header";
  const dayTodos = getTodosForDate(selectedDate);
  header.innerHTML = `
    <h3>${selectedDate.getDate()}일</h3>
    <p>할 일 ${dayTodos.length}개 · 완료 ${dayTodos.filter((t) => t.done).length}개</p>
  `;

  const addForm = document.createElement("form");
  addForm.className = "day-add-form";

  const addRow = document.createElement("div");
  addRow.className = "day-add-row";

  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.className = "todo-input";
  textInput.placeholder = "이 날짜에 할 일 추가...";
  textInput.maxLength = 200;

  const addBtn = document.createElement("button");
  addBtn.type = "submit";
  addBtn.className = "btn btn-add";
  addBtn.textContent = "추가";

  const timeInput = document.createElement("input");
  timeInput.type = "datetime-local";
  timeInput.className = "todo-datetime-input";
  timeInput.value = toDatetimeLocalValue(timestampAtDate(selectedDate, 9, 0));

  addRow.append(textInput, addBtn);
  addForm.append(addRow, timeInput);

  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!textInput.value.trim()) return;
    addTodo(textInput.value, parseDatetimeLocal(timeInput.value));
    textInput.value = "";
    timeInput.value = toDatetimeLocalValue(timestampAtDate(selectedDate, 9, 0));
    textInput.focus();
  });

  const list = document.createElement("ul");
  list.className = "day-todo-list";

  if (dayTodos.length === 0) {
    const empty = document.createElement("p");
    empty.className = "day-empty";
    empty.textContent = "이 날짜에 등록된 할 일이 없습니다.";
    wrap.append(header, addForm, empty);
  } else {
    dayTodos.forEach((todo) => {
      list.appendChild(createTodoElement(todo));
    });
    wrap.append(header, addForm, list);
  }

  calendarContainer.appendChild(wrap);
}

function renderCalendarView() {
  if (currentView === "month") renderMonthView();
  else if (currentView === "week") renderWeekView();
  else if (currentView === "day") renderDayView();
}

function render() {
  viewTabs.querySelectorAll(".view-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === currentView);
  });

  const isList = currentView === "list";
  listPanel.classList.toggle("hidden", !isList);
  calendarPanel.classList.toggle("hidden", isList);
  app.classList.toggle("calendar-mode", !isList);

  if (isList) {
    renderListView();
  } else {
    renderCalendarView();
  }

  updateStats();
}

viewTabs.addEventListener("click", (e) => {
  const tab = e.target.closest(".view-tab");
  if (!tab) return;
  switchView(tab.dataset.view);
});

calPrev.addEventListener("click", () => navigateCalendar("prev"));
calNext.addEventListener("click", () => navigateCalendar("next"));
calToday.addEventListener("click", goToToday);

todoForm.addEventListener("submit", (e) => {
  e.preventDefault();
  addTodo(todoInput.value, parseDatetimeLocal(todoDateTime.value));
  todoInput.value = "";
  setDefaultDateTime();
  todoInput.focus();
});

setDefaultDateTime();
updateAlarmPermissionButton();
startAlarmScheduler();

alarmPermissionBtn.addEventListener("click", requestAlarmPermission);
