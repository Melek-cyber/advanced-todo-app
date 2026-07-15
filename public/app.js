const API_URL = "http://localhost:5000/api/v1";

let TOKEN = localStorage.getItem("token") || "";
let USER = JSON.parse(localStorage.getItem("user") || "null");
let currentPage = 1;
let totalPages = 1;
let currentTodos = [];
let currentSearch = "";
let currentStatus = "";
let currentPriority = "";
let currentTag = "";
let currentArchive = false;
let searchTimer = null;
let draggedTodoId = null;
let authMode = "login";

document.addEventListener("DOMContentLoaded", () => {
    bindElements();
    bindKeyboardShortcuts();
    checkAuthState();
});

function bindElements() {
    document
        .getElementById("auth-form")
        ?.addEventListener("submit", handleAuthSubmit);

    document
        .getElementById("todo-form")
        ?.addEventListener("submit", handleTodoSubmit);

    document
        .getElementById("avatar-input")
        ?.addEventListener("change", handleAvatarUpload);

    document
        .getElementById("logout-btn")
        ?.addEventListener("click", logout);

    document
        .getElementById("toggle-auth-btn")
        ?.addEventListener("click", toggleAuthMode);

    document
        .getElementById("add-subtask-field-btn")
        ?.addEventListener("click", addSubtaskField);

    document
        .getElementById("search-input")
        ?.addEventListener("input", event => {
            clearTimeout(searchTimer);

            searchTimer = setTimeout(() => {
                currentSearch = event.target.value.trim();
                currentPage = 1;
                fetchTodos();
            }, 300);
        });

    document
        .getElementById("filter-status")
        ?.addEventListener("change", event => {
            currentStatus = normalizeStatus(event.target.value);
            currentArchive = currentStatus === "Archived";
            currentPage = 1;
            fetchTodos();
        });

    document
        .getElementById("filter-priority")
        ?.addEventListener("change", event => {
            currentPriority = normalizePriority(event.target.value);
            currentPage = 1;
            fetchTodos();
        });

    document
        .getElementById("filter-tag")
        ?.addEventListener("input", event => {
            currentTag = event.target.value.trim();
            currentPage = 1;
            fetchTodos();
        });

    document
        .getElementById("previous-page-btn")
        ?.addEventListener("click", () => {
            if (currentPage > 1) {
                currentPage -= 1;
                fetchTodos();
            }
        });

    document
        .getElementById("next-page-btn")
        ?.addEventListener("click", () => {
            if (currentPage < totalPages) {
                currentPage += 1;
                fetchTodos();
            }
        });
}

function bindKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        const activeTag = document.activeElement?.tagName;
        const isTyping =
            activeTag === "INPUT" ||
            activeTag === "TEXTAREA" ||
            activeTag === "SELECT";

        if (event.key === "Escape") {
            toggleModal(false);
            return;
        }

        if (isTyping) {
            return;
        }

        if (event.key.toLowerCase() === "n") {
            event.preventDefault();
            toggleModal(true);

            setTimeout(() => {
                document.getElementById("todo-title")?.focus();
            }, 50);
        }

        if (event.key.toLowerCase() === "f") {
            event.preventDefault();
            document.getElementById("search-input")?.focus();
        }

        if (event.key === "ArrowRight" && currentPage < totalPages) {
            currentPage += 1;
            fetchTodos();
        }

        if (event.key === "ArrowLeft" && currentPage > 1) {
            currentPage -= 1;
            fetchTodos();
        }
    });
}

async function apiRequest(path, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (!(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    if (TOKEN) {
        headers.Authorization = `Bearer ${TOKEN}`;
    }

    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers
    });

    let data = null;

    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (response.status === 401) {
        logout();
        throw new Error("Oturum süresi doldu.");
    }

    if (!response.ok) {
        throw new Error(
            data?.message ||
            data?.error ||
            "İşlem sırasında bir hata oluştu."
        );
    }

    return data;
}

function checkAuthState() {
    if (TOKEN && USER) {
        showDashboard();
        fetchTodos();
        loadStatistics();
        updateUserInterface();
    } else {
        showAuth();
    }
}

function showDashboard() {
    document
        .getElementById("auth-container")
        ?.classList.add("hidden");

    document
        .getElementById("dashboard-container")
        ?.classList.remove("hidden");
}

function showAuth() {
    document
        .getElementById("dashboard-container")
        ?.classList.add("hidden");

    document
        .getElementById("auth-container")
        ?.classList.remove("hidden");
}

function updateUserInterface() {
    const displayName = document.getElementById("user-display-name");
    const avatar = document.getElementById("user-avatar");

    if (displayName) {
        displayName.textContent =
            USER?.username ||
            USER?.email ||
            "Kullanıcı";
    }

    if (avatar && USER?.profileImage) {
        avatar.src = normalizeImageUrl(USER.profileImage);
    }
}

function normalizeImageUrl(value) {
    if (!value) {
        return "";
    }

    if (
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }

    return `http://localhost:5000/${value.replace(/\\/g, "/")}`;
}

function toggleAuthMode() {
    authMode = authMode === "login" ? "register" : "login";

    const usernameGroup =
        document.getElementById("username-group");

    const submitButton =
        document.getElementById("auth-submit-btn");

    const toggleText =
        document.getElementById("toggle-text");

    const toggleButton =
        document.getElementById("toggle-auth-btn");

    const subtitle =
        document.getElementById("auth-subtitle");

    if (authMode === "register") {
        usernameGroup?.classList.remove("hidden");

        if (submitButton) {
            submitButton.textContent = "Hesap Oluştur";
        }

        if (toggleText) {
            toggleText.textContent = "Zaten hesabınız var mı?";
        }

        if (toggleButton) {
            toggleButton.textContent = "Giriş Yap";
        }

        if (subtitle) {
            subtitle.textContent =
                "Yeni kullanıcı hesabı oluşturun";
        }
    } else {
        usernameGroup?.classList.add("hidden");

        if (submitButton) {
            submitButton.textContent = "Giriş Yap";
        }

        if (toggleText) {
            toggleText.textContent =
                "Henüz üye değil misiniz?";
        }

        if (toggleButton) {
            toggleButton.textContent = "Hesap Oluştur";
        }

        if (subtitle) {
            subtitle.textContent =
                "Gelişmiş Görev ve Proje Yönetim Portalı";
        }
    }
}

async function handleAuthSubmit(event) {
    event.preventDefault();

    const email =
        document.getElementById("auth-email")?.value.trim();

    const password =
        document.getElementById("auth-password")?.value;

    const username =
        document.getElementById("auth-username")?.value.trim();

    if (!email || !password) {
        showToast(
            "E-posta ve şifre alanları zorunludur.",
            "error"
        );
        return;
    }

    if (authMode === "register" && !username) {
        showToast(
            "Kullanıcı adı zorunludur.",
            "error"
        );
        return;
    }

    const submitButton =
        document.getElementById("auth-submit-btn");

    setButtonLoading(submitButton, true);

    try {
        if (authMode === "register") {
            await apiRequest("/auth/register", {
                method: "POST",
                body: JSON.stringify({
                    username,
                    email,
                    password
                })
            });

            showToast(
                "Kayıt başarılı. Şimdi giriş yapabilirsiniz.",
                "success"
            );

            authMode = "login";
            toggleAuthFormToLogin();
        } else {
            const data = await apiRequest("/auth/login", {
                method: "POST",
                body: JSON.stringify({
                    email,
                    password
                })
            });

            TOKEN = data.token;
            USER = data.user;

            localStorage.setItem("token", TOKEN);
            localStorage.setItem(
                "user",
                JSON.stringify(USER)
            );

            showDashboard();
            updateUserInterface();
            await fetchTodos();
            await loadStatistics();

            showToast(
                "Giriş başarılı.",
                "success"
            );
        }
    } catch (error) {
        showToast(error.message, "error");
    } finally {
        setButtonLoading(submitButton, false);
    }
}

function toggleAuthFormToLogin() {
    document
        .getElementById("username-group")
        ?.classList.add("hidden");

    const submitButton =
        document.getElementById("auth-submit-btn");

    const toggleText =
        document.getElementById("toggle-text");

    const toggleButton =
        document.getElementById("toggle-auth-btn");

    if (submitButton) {
        submitButton.textContent = "Giriş Yap";
    }

    if (toggleText) {
        toggleText.textContent =
            "Henüz üye değil misiniz?";
    }

    if (toggleButton) {
        toggleButton.textContent = "Hesap Oluştur";
    }
}

async function handleAvatarUpload(event) {
    const file = event.target.files?.[0];

    if (!file) {
        return;
    }

    const formData = new FormData();
    formData.append("profileImage", file);

    try {
        const data = await apiRequest(
            "/auth/profile-image",
            {
                method: "POST",
                body: formData
            }
        );

        USER = {
            ...USER,
            profileImage: data.profileImage
        };

        localStorage.setItem(
            "user",
            JSON.stringify(USER)
        );

        updateUserInterface();

        showToast(
            "Profil resmi güncellendi.",
            "success"
        );
    } catch (error) {
        showToast(error.message, "error");
    } finally {
        event.target.value = "";
    }
}

async function fetchTodos() {
    const params = new URLSearchParams({
        page: String(currentPage),
        limit: "12"
    });

    if (currentSearch) {
        params.set("search", currentSearch);
    }

    if (currentStatus) {
        params.set("status", currentStatus);
    }

    if (currentPriority) {
        params.set("priority", currentPriority);
    }

    if (currentTag) {
        params.set("tag", currentTag);
    }

    params.set(
        "archive",
        currentArchive ? "true" : "false"
    );

    setKanbanLoading(true);

    try {
        const data = await apiRequest(
            `/todos?${params.toString()}`
        );

        currentTodos = Array.isArray(data.todos)
            ? data.todos
            : Array.isArray(data)
              ? data
              : [];

        const pagination = data.pagination || {};

        currentPage =
            Number(pagination.currentPage) ||
            Number(data.page) ||
            currentPage;

        totalPages =
            Number(pagination.totalPages) ||
            Number(data.pages) ||
            1;

        renderKanban(currentTodos);
        updateStats(currentTodos);
        updatePagination();
    } catch (error) {
        currentTodos = [];
        renderKanban([]);
        updateStats([]);
        showToast(error.message, "error");
    } finally {
        setKanbanLoading(false);
    }
}

function normalizeStatus(value) {
    const statusMap = {
        "": "",
        "Yapılacak": "Todo",
        "Yapılıyor": "In_Progress",
        "Tamamlandı": "Completed",
        "Arşivlendi": "Archived",
        Todo: "Todo",
        In_Progress: "In_Progress",
        Completed: "Completed",
        Archived: "Archived"
    };

    return statusMap[value] || "";
}

function normalizePriority(value) {
    const priorityMap = {
        "": "",
        Düşük: "Low",
        Orta: "Medium",
        Yüksek: "High",
        Kritik: "Critical",
        Low: "Low",
        Medium: "Medium",
        High: "High",
        Critical: "Critical"
    };

    return priorityMap[value] || "";
}

function statusLabel(value) {
    const labels = {
        Todo: "Yapılacak",
        In_Progress: "Yapılıyor",
        Completed: "Tamamlandı",
        Archived: "Arşivlendi"
    };

    return labels[value] || value;
}

function priorityLabel(value) {
    const labels = {
        Low: "Düşük",
        Medium: "Orta",
        High: "Yüksek",
        Critical: "Kritik"
    };

    return labels[value] || value;
}

function logout() {
    TOKEN = "";
    USER = null;
    currentTodos = [];

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    showAuth();

    document.getElementById("auth-form")?.reset();
    document.getElementById("todo-form")?.reset();
}

function renderKanban(todos) {
    const columns = {
        Todo: document.getElementById("col-todo"),
        In_Progress: document.getElementById("col-progress"),
        Completed: document.getElementById("col-done")
    };

    Object.values(columns).forEach(column => {
        if (column) {
            column.innerHTML = "";
        }
    });

    const counts = {
        Todo: 0,
        In_Progress: 0,
        Completed: 0
    };

    const visibleTodos = todos.filter(todo => !todo.isArchived);

    if (visibleTodos.length === 0) {
        Object.values(columns).forEach(column => {
            if (column) {
                column.innerHTML = `
                    <div class="border border-dashed border-slate-800 rounded-xl p-6 text-center text-slate-500 text-sm">
                        Bu bölümde görev bulunmuyor.
                    </div>
                `;
            }
        });
    }

    visibleTodos.forEach(todo => {
        const status = normalizeStatus(todo.status) || "Todo";
        const column = columns[status];

        if (!column) {
            return;
        }

        counts[status] += 1;
        column.appendChild(createTodoCard(todo));
    });

    const todoCount = document.getElementById("count-todo");
    const progressCount = document.getElementById("count-progress");
    const completedCount = document.getElementById("count-done");

    if (todoCount) {
        todoCount.textContent = counts.Todo;
    }

    if (progressCount) {
        progressCount.textContent = counts.In_Progress;
    }

    if (completedCount) {
        completedCount.textContent = counts.Completed;
    }
}

function createTodoCard(todo) {
    const card = document.createElement("div");
    const todoId = todo.id;
    const progress = getTodoProgress(todo);
    const subtasks = getTodoSubtasks(todo);
    const metadata = getTodoMetadata(todo);
    const overdue = isTodoOverdue(todo);
    const priority = normalizePriority(todo.priority) || "Medium";

    card.id = `todo-${todoId}`;
    card.draggable = true;
    card.dataset.todoId = todoId;
    card.className = `bg-slate-900 border ${
        overdue ? "border-red-500" : "border-slate-800"
    } p-4 rounded-xl shadow-md cursor-grab active:cursor-grabbing hover:border-indigo-500 transition-all relative group`;

    card.addEventListener("dragstart", event => {
        drag(event, todoId);
    });

    const priorityClasses = {
        Low: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        Medium: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        High: "bg-orange-500/10 text-orange-400 border-orange-500/20",
        Critical: "bg-red-500/10 text-red-400 border-red-500/20"
    };

    const subtaskHtml = subtasks.length
        ? `
            <div class="mt-3 space-y-2">
                ${subtasks
                    .slice(0, 4)
                    .map(
                        subtask => `
                            <label class="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                                <input
                                    type="checkbox"
                                    ${subtask.isCompleted ? "checked" : ""}
                                    onchange="toggleSubtask('${subtask.id}')"
                                    class="rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                                >
                                <span class="${
                                    subtask.isCompleted
                                        ? "line-through text-slate-600"
                                        : ""
                                }">${escapeHtml(subtask.title)}</span>
                            </label>
                        `
                    )
                    .join("")}
                ${
                    subtasks.length > 4
                        ? `<div class="text-[10px] text-slate-500">+${
                              subtasks.length - 4
                          } alt görev daha</div>`
                        : ""
                }
            </div>
        `
        : "";

    const metadataHtml = metadata.professor
        ? `
            <span>
                <i class="fa-solid fa-graduation-cap mr-1"></i>
                ${escapeHtml(metadata.professor)}
            </span>
        `
        : "";

    const tagsHtml = todo.tags
        ? `
            <div class="mt-3 flex flex-wrap gap-1">
                ${String(todo.tags)
                    .split(",")
                    .map(tag => tag.trim())
                    .filter(Boolean)
                    .map(
                        tag => `
                            <span
                                class="text-[10px] px-2 py-1 rounded-full border"
                                style="border-color: ${
                                    todo.tagColor || "#3498db"
                                }; color: ${todo.tagColor || "#3498db"}"
                            >
                                ${escapeHtml(tag)}
                            </span>
                        `
                    )
                    .join("")}
            </div>
        `
        : "";

    card.innerHTML = `
        <div class="flex justify-between items-start gap-3">
            <div class="flex flex-wrap gap-2">
                <span class="text-[10px] uppercase font-bold px-2 py-1 rounded border ${
                    priorityClasses[priority]
                }">
                    ${priorityLabel(priority)}
                </span>
                ${
                    todo.folderName
                        ? `
                            <span class="text-[10px] px-2 py-1 rounded bg-slate-800 text-slate-400">
                                <i class="fa-solid fa-folder mr-1"></i>
                                ${escapeHtml(todo.folderName)}
                            </span>
                        `
                        : ""
                }
            </div>

            <div class="flex items-center gap-1">
                <button
                    type="button"
                    onclick="openTodoDetails('${todoId}')"
                    class="text-slate-500 hover:text-indigo-400 p-1"
                    title="Detay"
                >
                    <i class="fa-solid fa-eye"></i>
                </button>

                <button
                    type="button"
                    onclick="archiveTodo('${todoId}')"
                    class="text-slate-500 hover:text-amber-400 p-1"
                    title="Arşivle"
                >
                    <i class="fa-solid fa-box-archive"></i>
                </button>

                <button
                    type="button"
                    onclick="deleteTodo('${todoId}')"
                    class="text-slate-500 hover:text-red-400 p-1"
                    title="Sil"
                >
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>

        <h4 class="font-bold text-white text-sm mt-3">
            ${escapeHtml(todo.title)}
        </h4>

        ${
            todo.description
                ? `
                    <p class="text-xs text-slate-500 mt-2 line-clamp-2">
                        ${escapeHtml(todo.description)}
                    </p>
                `
                : ""
        }

        <div class="mt-4">
            <div class="flex justify-between text-[10px] font-semibold text-slate-400 mb-1">
                <span>İlerleme</span>
                <span>%${progress}</span>
            </div>

            <div class="w-full bg-slate-950 rounded-full h-2 border border-slate-800 overflow-hidden">
                <div
                    class="bg-indigo-500 h-full rounded-full transition-all duration-300"
                    style="width: ${progress}%"
                ></div>
            </div>
        </div>

        ${subtaskHtml}

        ${tagsHtml}

        <div class="mt-4 text-[10px] text-slate-500 flex flex-wrap justify-between gap-2">
            ${
                todo.startDate
                    ? `
                        <span>
                            <i class="fa-solid fa-play mr-1"></i>
                            ${formatDate(todo.startDate)}
                        </span>
                    `
                    : ""
            }

            ${
                todo.dueDate
                    ? `
                        <span class="${
                            overdue ? "text-red-400 font-bold" : ""
                        }">
                            <i class="fa-solid fa-calendar-days mr-1"></i>
                            ${formatDate(todo.dueDate)}
                        </span>
                    `
                    : ""
            }

            ${metadataHtml}
        </div>

        ${
            todo.reminderTime
                ? `
                    <div class="mt-3 text-[10px] text-violet-400">
                        <i class="fa-solid fa-bell mr-1"></i>
                        ${formatDateTime(todo.reminderTime)}
                    </div>
                `
                : ""
        }
    `;

    return card;
}

function getTodoProgress(todo) {
    const numericProgress = Number(todo.progress);

    if (Number.isFinite(numericProgress)) {
        return Math.max(0, Math.min(100, numericProgress));
    }

    const subtasks = getTodoSubtasks(todo);

    if (subtasks.length > 0) {
        const completedCount = subtasks.filter(
            subtask => subtask.isCompleted
        ).length;

        return Math.round(
            (completedCount / subtasks.length) * 100
        );
    }

    return todo.status === "Completed" ? 100 : 0;
}

function getTodoSubtasks(todo) {
    const value =
        todo.Subtasks ||
        todo.subtasks ||
        [];

    if (Array.isArray(value)) {
        return value;
    }

    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    return [];
}

function getTodoMetadata(todo) {
    if (!todo.metadata) {
        return {};
    }

    if (typeof todo.metadata === "object") {
        return todo.metadata;
    }

    try {
        return JSON.parse(todo.metadata);
    } catch {
        return {};
    }
}

function isTodoOverdue(todo) {
    if (!todo.dueDate) {
        return false;
    }

    if (
        todo.status === "Completed" ||
        todo.status === "Archived"
    ) {
        return false;
    }

    return new Date(todo.dueDate) < new Date();
}

function formatDate(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleDateString("tr-TR");
}

function formatDateTime(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString("tr-TR", {
        dateStyle: "short",
        timeStyle: "short"
    });
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function setupSubtaskFieldManager() {
    const container =
        document.getElementById("subtasks-inputs-container");

    if (container && container.children.length === 0) {
        addSubtaskField();
    }
}

function addSubtaskField(value = "") {
    const container =
        document.getElementById("subtasks-inputs-container");

    if (!container) {
        return;
    }

    const row = document.createElement("div");
    row.className = "flex gap-2 subtask-input-row";

    row.innerHTML = `
        <input
            type="text"
            value="${escapeHtml(value)}"
            placeholder="Alt görev başlığı"
            class="subtask-title-input flex-1 bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-indigo-500"
        >

        <button
            type="button"
            class="text-slate-500 hover:text-red-400 px-3"
            onclick="removeSubtaskField(this)"
        >
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;

    container.appendChild(row);
}

function removeSubtaskField(button) {
    const row = button.closest(".subtask-input-row");
    const container =
        document.getElementById("subtasks-inputs-container");

    row?.remove();

    if (container && container.children.length === 0) {
        addSubtaskField();
    }
}

function collectSubtasks() {
    return Array.from(
        document.querySelectorAll(".subtask-title-input")
    )
        .map((input, index) => ({
            title: input.value.trim(),
            order: index
        }))
        .filter(subtask => subtask.title);
}

async function handleTodoSubmit(event) {
    event.preventDefault();

    const title =
        document.getElementById("todo-title")?.value.trim();

    if (!title) {
        showToast(
            "Görev başlığı zorunludur.",
            "error"
        );
        return;
    }

    const form = event.currentTarget;
    const submitButton =
        form.querySelector('button[type="submit"]');

    const rawPriority =
        document.getElementById("todo-priority")?.value;

    const metadata = {
        professor:
            document.getElementById("meta-prof")?.value.trim() ||
            "",
        difficulty:
            document.getElementById("meta-difficulty")?.value ||
            ""
    };

    const payload = {
        title,
        description:
            document.getElementById("todo-desc")?.value.trim() ||
            "",
        status: "Todo",
        priority:
            normalizePriority(rawPriority) ||
            "Medium",
        startDate:
            getInputValue("todo-startdate"),
        dueDate:
            getInputValue("todo-duedate"),
        reminderTime:
            getInputValue("todo-reminder"),
        tags:
            getInputValue("todo-tags"),
        folderName:
            getInputValue("todo-folder") ||
            "Genel",
        note:
            getInputValue("todo-note"),
        url:
            getInputValue("todo-url"),
        color:
            getInputValue("todo-color") ||
            "#0d6efd",
        tagColor:
            getInputValue("todo-tag-color") ||
            "#3498db",
        metadata,
        subtasks: collectSubtasks()
    };

if (
    payload.reminderTime &&
    payload.startDate &&
    new Date(payload.reminderTime) < new Date(payload.startDate)
) {
    showToast(
        "Hatırlatıcı zamanı başlangıç tarihinden önce olamaz.",
        "error"
    );

    return;
}

    const optimisticTodo = {
        id: `temp-${Date.now()}`,
        ...payload,
        progress: 0,
        isArchived: false,
        Subtasks: payload.subtasks.map((subtask, index) => ({
            id: `temp-subtask-${index}`,
            ...subtask,
            isCompleted: false
        }))
    };

    currentTodos.unshift(optimisticTodo);
    renderKanban(currentTodos);
    updateStats(currentTodos);
    toggleModal(false);
    setButtonLoading(submitButton, true);

    try {
        const data = await apiRequest("/todos", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        currentTodos = currentTodos.filter(
            todo => todo.id !== optimisticTodo.id
        );

        if (data.todo) {
            currentTodos.unshift(data.todo);
        }

        form.reset();
        resetSubtaskFields();
        renderKanban(currentTodos);
        updateStats(currentTodos);
        loadStatistics();

        showToast(
            "Görev başarıyla oluşturuldu.",
            "success"
        );
    } catch (error) {
        currentTodos = currentTodos.filter(
            todo => todo.id !== optimisticTodo.id
        );

        renderKanban(currentTodos);
        updateStats(currentTodos);
        toggleModal(true);

        showToast(error.message, "error");
    } finally {
        setButtonLoading(submitButton, false);
    }
}

function getInputValue(id) {
    return document.getElementById(id)?.value || "";
}

function resetSubtaskFields() {
    const container =
        document.getElementById("subtasks-inputs-container");

    if (!container) {
        return;
    }

    container.innerHTML = "";
    addSubtaskField();
}

async function deleteTodo(id) {
    const existingTodo = currentTodos.find(
        todo => todo.id === id
    );

    if (!existingTodo) {
        return;
    }

    const oldTodos = [...currentTodos];

    currentTodos = currentTodos.filter(
        todo => todo.id !== id
    );

    renderKanban(currentTodos);
    updateStats(currentTodos);

    try {
        await apiRequest(`/todos/${id}`, {
            method: "DELETE"
        });

        showToast(
            "Görev silindi.",
            "success"
        );

        loadStatistics();
    } catch (error) {
        currentTodos = oldTodos;
        renderKanban(currentTodos);
        updateStats(currentTodos);

        showToast(error.message, "error");
    }
}

async function archiveTodo(id) {
    const todo = currentTodos.find(
        item => item.id === id
    );

    if (!todo) {
        return;
    }

    const previousTodo = {
        ...todo
    };

    todo.status = "Archived";
    todo.isArchived = true;

    currentTodos = currentTodos.filter(
        item => item.id !== id
    );

    renderKanban(currentTodos);
    updateStats(currentTodos);

    try {
        await apiRequest(`/todos/${id}/archive`, {
            method: "PATCH"
        });

        showToast(
            "Görev arşivlendi.",
            "success"
        );

        loadStatistics();
    } catch (error) {
        currentTodos.unshift(previousTodo);
        renderKanban(currentTodos);
        updateStats(currentTodos);

        showToast(error.message, "error");
    }
}

async function unarchiveTodo(id) {
    try {
        await apiRequest(`/todos/${id}/unarchive`, {
            method: "PATCH"
        });

        showToast(
            "Görev arşivden çıkarıldı.",
            "success"
        );

        await fetchTodos();
        await loadStatistics();
    } catch (error) {
        showToast(error.message, "error");
    }
}

function drag(event, id) {
    draggedTodoId = id;
    event.dataTransfer.setData("text/plain", id);
    event.dataTransfer.effectAllowed = "move";
}

function allowDrop(event) {
    event.preventDefault();
    event.currentTarget.classList.add("drag-over");
}

function dragLeave(event) {
    event.currentTarget.classList.remove("drag-over");
}

async function drop(event, newStatusValue) {
    event.preventDefault();
    event.currentTarget.classList.remove("drag-over");

    const id =
        event.dataTransfer.getData("text/plain") ||
        draggedTodoId;

    const newStatus =
        normalizeStatus(newStatusValue) ||
        newStatusValue;

    const todo = currentTodos.find(
        item => item.id === id
    );

    if (!todo || todo.status === newStatus) {
        draggedTodoId = null;
        return;
    }

    const previousStatus = todo.status;
    const previousProgress = todo.progress;

    todo.status = newStatus;

    if (newStatus === "Completed") {
        todo.progress = 100;
    }

    renderKanban(currentTodos);
    updateStats(currentTodos);

    try {
        const data = await apiRequest(`/todos/${id}`, {
            method: "PUT",
            body: JSON.stringify({
                status: newStatus
            })
        });

        if (data.todo) {
            const index = currentTodos.findIndex(
                item => item.id === id
            );

            if (index !== -1) {
                currentTodos[index] = data.todo;
            }
        }

        renderKanban(currentTodos);
        updateStats(currentTodos);
        loadStatistics();
    } catch (error) {
        todo.status = previousStatus;
        todo.progress = previousProgress;

        renderKanban(currentTodos);
        updateStats(currentTodos);

        showToast(error.message, "error");
    } finally {
        draggedTodoId = null;
    }
}

async function toggleSubtask(id) {
    const todo = currentTodos.find(item =>
        getTodoSubtasks(item).some(
            subtask => subtask.id === id
        )
    );

    if (!todo) {
        return;
    }

    const subtask = getTodoSubtasks(todo).find(
        item => item.id === id
    );

    if (!subtask) {
        return;
    }

    const previousCompleted = subtask.isCompleted;
    subtask.isCompleted = !subtask.isCompleted;
    todo.progress = calculateLocalProgress(todo);

    renderKanban(currentTodos);
    updateStats(currentTodos);

    try {
        const data = await apiRequest(
            `/subtasks/${id}/toggle`,
            {
                method: "PATCH"
            }
        );

        if (data.subtask) {
            Object.assign(subtask, data.subtask);
        }

        if (Number.isFinite(Number(data.progress))) {
            todo.progress = Number(data.progress);
        }

        renderKanban(currentTodos);
        updateStats(currentTodos);
        loadStatistics();
    } catch (error) {
        subtask.isCompleted = previousCompleted;
        todo.progress = calculateLocalProgress(todo);

        renderKanban(currentTodos);
        updateStats(currentTodos);

        showToast(error.message, "error");
    }
}

function calculateLocalProgress(todo) {
    const subtasks = getTodoSubtasks(todo);

    if (subtasks.length === 0) {
        return todo.status === "Completed" ? 100 : 0;
    }

    const completedCount = subtasks.filter(
        subtask => subtask.isCompleted
    ).length;

    return Math.round(
        (completedCount / subtasks.length) * 100
    );
}

function updateStats(todos) {
    const activeTodos = todos.filter(
        todo => !todo.isArchived
    );

    const totalElement =
        document.getElementById("stat-total");

    const progressElement =
        document.getElementById("stat-progress");

    const completedElement =
        document.getElementById("stat-completed");

    if (totalElement) {
        totalElement.textContent = activeTodos.length;
    }

    if (progressElement) {
        progressElement.textContent =
            activeTodos.filter(
                todo =>
                    normalizeStatus(todo.status) ===
                    "In_Progress"
            ).length;
    }

    if (completedElement) {
        completedElement.textContent =
            activeTodos.filter(
                todo =>
                    normalizeStatus(todo.status) ===
                    "Completed"
            ).length;
    }
}

async function loadStatistics() {
    try {
        const data = await apiRequest(
            "/todos/statistics"
        );

        const totalElement =
            document.getElementById("stat-total");

        const progressElement =
            document.getElementById("stat-progress");

        const completedElement =
            document.getElementById("stat-completed");

        if (totalElement) {
            totalElement.textContent =
                Number(data.total) || 0;
        }

        if (progressElement) {
            progressElement.textContent =
                Number(data.inProgress) || 0;
        }

        if (completedElement) {
            completedElement.textContent =
                Number(data.completed) || 0;
        }
    } catch {
        updateStats(currentTodos);
    }
}
function updatePagination() {
    const pageInfo =
        document.getElementById("page-info");

    const previousButton =
        document.getElementById("previous-page-btn");

    const nextButton =
        document.getElementById("next-page-btn");

    if (pageInfo) {
        pageInfo.textContent =
            `${currentPage} / ${totalPages}`;
    }

    if (previousButton) {
        previousButton.disabled = currentPage <= 1;
        previousButton.classList.toggle(
            "opacity-40",
            currentPage <= 1
        );
        previousButton.classList.toggle(
            "cursor-not-allowed",
            currentPage <= 1
        );
    }

    if (nextButton) {
        nextButton.disabled =
            currentPage >= totalPages;

        nextButton.classList.toggle(
            "opacity-40",
            currentPage >= totalPages
        );

        nextButton.classList.toggle(
            "cursor-not-allowed",
            currentPage >= totalPages
        );
    }
}

function setKanbanLoading(loading) {
    const columns = [
        document.getElementById("col-todo"),
        document.getElementById("col-progress"),
        document.getElementById("col-done")
    ];

    if (!loading) {
        return;
    }

    columns.forEach(column => {
        if (!column) {
            return;
        }

        column.innerHTML = `
            <div class="flex justify-center items-center py-12 text-indigo-400">
                <i class="fa-solid fa-circle-notch fa-spin text-xl"></i>
            </div>
        `;
    });
}

function setButtonLoading(button, loading) {
    if (!button) {
        return;
    }

    if (loading) {
        button.dataset.originalText =
            button.innerHTML;

        button.disabled = true;
        button.innerHTML = `
            <i class="fa-solid fa-circle-notch fa-spin mr-2"></i>
            Bekleyiniz
        `;
    } else {
        button.disabled = false;

        if (button.dataset.originalText) {
            button.innerHTML =
                button.dataset.originalText;

            delete button.dataset.originalText;
        }
    }
}

function toggleModal(open) {
    const modal =
        document.getElementById("todo-modal");

    if (!modal) {
        return;
    }

    modal.classList.toggle("hidden", !open);

    if (open) {
        setupSubtaskFieldManager();

        setTimeout(() => {
            document
                .getElementById("todo-title")
                ?.focus();
        }, 50);
    }
}

function showToast(message, type = "info") {
    let container =
        document.getElementById("toast-container");

    if (!container) {
        container = document.createElement("div");
        container.id = "toast-container";
        container.className =
            "fixed top-5 right-5 z-[100] space-y-3";

        document.body.appendChild(container);
    }

    const toast =
        document.createElement("div");

    const styles = {
        success:
            "border-emerald-500/30 bg-emerald-950/95 text-emerald-300",
        error:
            "border-red-500/30 bg-red-950/95 text-red-300",
        warning:
            "border-amber-500/30 bg-amber-950/95 text-amber-300",
        info:
            "border-indigo-500/30 bg-slate-950/95 text-indigo-300"
    };

    const icons = {
        success: "fa-circle-check",
        error: "fa-circle-exclamation",
        warning: "fa-triangle-exclamation",
        info: "fa-circle-info"
    };

    toast.className = `
        min-w-[280px]
        max-w-sm
        border
        rounded-xl
        px-4
        py-3
        shadow-2xl
        backdrop-blur-xl
        flex
        items-start
        gap-3
        transition-all
        duration-300
        translate-x-full
        opacity-0
        ${styles[type] || styles.info}
    `;

    toast.innerHTML = `
        <i class="fa-solid ${icons[type] || icons.info} mt-0.5"></i>
        <span class="text-sm flex-1">${escapeHtml(message)}</span>
        <button
            type="button"
            class="opacity-60 hover:opacity-100"
        >
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;

    container.appendChild(toast);

    const removeToast = () => {
        toast.classList.add(
            "translate-x-full",
            "opacity-0"
        );

        setTimeout(() => {
            toast.remove();
        }, 300);
    };

    toast
        .querySelector("button")
        ?.addEventListener(
            "click",
            removeToast
        );

    requestAnimationFrame(() => {
        toast.classList.remove(
            "translate-x-full",
            "opacity-0"
        );
    });

    setTimeout(removeToast, 4000);
}

async function openTodoDetails(id) {
    try {
        const data =
            await apiRequest(`/todos/${id}`);

        const todo = data.todo || data;
        showTodoDetailsModal(todo);
    } catch (error) {
        showToast(error.message, "error");
    }
}

function showTodoDetailsModal(todo) {
    let modal =
        document.getElementById(
            "todo-details-modal"
        );

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "todo-details-modal";
        modal.className =
            "hidden fixed inset-0 bg-black/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4";

        document.body.appendChild(modal);
    }

    const subtasks = getTodoSubtasks(todo);
    const metadata = getTodoMetadata(todo);
    const progress = getTodoProgress(todo);

    modal.innerHTML = `
        <div class="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div class="sticky top-0 bg-slate-900 border-b border-slate-800 px-6 py-5 flex justify-between items-start z-10">
                <div>
                    <div class="flex flex-wrap gap-2 mb-2">
                        <span class="text-xs px-2 py-1 rounded-lg bg-indigo-500/10 text-indigo-400">
                            ${escapeHtml(statusLabel(todo.status))}
                        </span>
                        <span class="text-xs px-2 py-1 rounded-lg bg-slate-800 text-slate-300">
                            ${escapeHtml(priorityLabel(todo.priority))}
                        </span>
                    </div>
                    <h3 class="text-xl font-bold text-white">
                        ${escapeHtml(todo.title)}
                    </h3>
                </div>

                <button
                    type="button"
                    id="close-details-btn"
                    class="text-slate-500 hover:text-white p-2"
                >
                    <i class="fa-solid fa-xmark text-xl"></i>
                </button>
            </div>

            <div class="p-6 space-y-6">
                ${
                    todo.description
                        ? `
                            <section>
                                <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">
                                    Açıklama
                                </h4>
                                <p class="text-sm text-slate-300 whitespace-pre-wrap">
                                    ${escapeHtml(todo.description)}
                                </p>
                            </section>
                        `
                        : ""
                }

                <section>
                    <div class="flex justify-between text-sm text-slate-400 mb-2">
                        <span>İlerleme</span>
                        <span>%${progress}</span>
                    </div>
                    <div class="h-3 bg-slate-950 border border-slate-800 rounded-full overflow-hidden">
                        <div
                            class="h-full bg-indigo-500 rounded-full"
                            style="width:${progress}%"
                        ></div>
                    </div>
                </section>

                <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${createDetailItem(
                        "Başlangıç",
                        todo.startDate
                            ? formatDateTime(todo.startDate)
                            : "Belirtilmedi",
                        "fa-play"
                    )}

                    ${createDetailItem(
                        "Bitiş",
                        todo.dueDate
                            ? formatDateTime(todo.dueDate)
                            : "Belirtilmedi",
                        "fa-calendar-days"
                    )}

                    ${createDetailItem(
                        "Hatırlatıcı",
                        todo.reminderTime
                            ? formatDateTime(todo.reminderTime)
                            : "Belirtilmedi",
                        "fa-bell"
                    )}

                    ${createDetailItem(
                        "Klasör",
                        todo.folderName || "Genel",
                        "fa-folder"
                    )}
                </section>

                ${
                    todo.tags
                        ? `
                            <section>
                                <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
                                    Etiketler
                                </h4>
                                <div class="flex flex-wrap gap-2">
                                    ${String(todo.tags)
                                        .split(",")
                                        .map(tag => tag.trim())
                                        .filter(Boolean)
                                        .map(
                                            tag => `
                                                <span
                                                    class="text-xs px-3 py-1.5 rounded-full border"
                                                    style="border-color:${
                                                        todo.tagColor ||
                                                        "#3498db"
                                                    };color:${
                                                        todo.tagColor ||
                                                        "#3498db"
                                                    }"
                                                >
                                                    ${escapeHtml(tag)}
                                                </span>
                                            `
                                        )
                                        .join("")}
                                </div>
                            </section>
                        `
                        : ""
                }

                <section>
                    <div class="flex justify-between items-center mb-3">
                        <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500">
                            Alt Görevler
                        </h4>
                        <button
                            type="button"
                            id="detail-add-subtask-btn"
                            class="text-xs text-indigo-400 hover:text-indigo-300"
                        >
                            <i class="fa-solid fa-plus mr-1"></i>
                            Alt Görev Ekle
                        </button>
                    </div>

                    <div id="detail-subtasks-list" class="space-y-2">
                        ${
                            subtasks.length
                                ? subtasks
                                    .map(
                                        subtask => `
                                            <div class="flex items-center gap-3 bg-slate-950 border border-slate-800 rounded-xl p-3">
                                                <input
                                                    type="checkbox"
                                                    ${
                                                        subtask.isCompleted
                                                            ? "checked"
                                                            : ""
                                                    }
                                                    onchange="toggleSubtask('${subtask.id}').then(() => openTodoDetails('${todo.id}'))"
                                                    class="rounded border-slate-700 bg-slate-900 text-indigo-500"
                                                >
                                                <div class="flex-1">
                                                    <p class="text-sm ${
                                                        subtask.isCompleted
                                                            ? "line-through text-slate-600"
                                                            : "text-slate-300"
                                                    }">
                                                        ${escapeHtml(subtask.title)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onclick="deleteSubtask('${subtask.id}', '${todo.id}')"
                                                    class="text-slate-600 hover:text-red-400"
                                                >
                                                    <i class="fa-solid fa-trash-can"></i>
                                                </button>
                                            </div>
                                        `
                                    )
                                    .join("")
                                : `
                                    <div class="text-sm text-slate-600 border border-dashed border-slate-800 rounded-xl p-5 text-center">
                                        Alt görev bulunmuyor.
                                    </div>
                                `
                        }
                    </div>
                </section>

                ${
                    todo.note
                        ? `
                            <section>
                                <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">
                                    Not
                                </h4>
                                <p class="text-sm text-slate-300 whitespace-pre-wrap bg-slate-950 border border-slate-800 rounded-xl p-4">
                                    ${escapeHtml(todo.note)}
                                </p>
                            </section>
                        `
                        : ""
                }

                ${
                    todo.url
                        ? `
                            <section>
                                <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">
                                    Bağlantı
                                </h4>
                                <a
                                    href="${escapeHtml(todo.url)}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="text-sm text-indigo-400 hover:text-indigo-300 break-all"
                                >
                                    <i class="fa-solid fa-link mr-1"></i>
                                    ${escapeHtml(todo.url)}
                                </a>
                            </section>
                        `
                        : ""
                }

               ${
    metadata.professor || metadata.difficulty
        ? `
            <section>
                <h4 class="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
                    Ek Bilgiler
                </h4>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${
                        metadata.professor
                            ? createDetailItem(
                                "Sorumlu Hoca",
                                metadata.professor,
                                "fa-user-graduate"
                            )
                            : ""
                    }

                    ${
                        metadata.difficulty
                            ? createDetailItem(
                                "Zorluk",
                                metadata.difficulty,
                                "fa-chart-simple"
                            )
                            : ""
                    }
                </div>
            </section>
        `
        : ""
}

                <div class="flex flex-wrap justify-end gap-3 border-t border-slate-800 pt-5">
                    ${
                        todo.isArchived
                            ? `
                                <button
                                    type="button"
                                    id="detail-unarchive-btn"
                                    class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm"
                                >
                                    <i class="fa-solid fa-box-open mr-2"></i>
                                    Arşivden Çıkar
                                </button>
                            `
                            : `
                                <button
                                    type="button"
                                    id="detail-archive-btn"
                                    class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm"
                                >
                                    <i class="fa-solid fa-box-archive mr-2"></i>
                                    Arşivle
                                </button>
                            `
                    }

                    <button
                        type="button"
                        id="detail-delete-btn"
                        class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm"
                    >
                        <i class="fa-solid fa-trash-can mr-2"></i>
                        Sil
                    </button>
                </div>
            </div>
        </div>
    `;

    modal.classList.remove("hidden");

    document
        .getElementById("close-details-btn")
        ?.addEventListener("click", closeTodoDetails);

    document
        .getElementById("detail-add-subtask-btn")
        ?.addEventListener("click", () => {
            openSubtaskPrompt(todo.id);
        });

    document
        .getElementById("detail-archive-btn")
        ?.addEventListener("click", async () => {
            closeTodoDetails();
            await archiveTodo(todo.id);
        });

    document
        .getElementById("detail-unarchive-btn")
        ?.addEventListener("click", async () => {
            closeTodoDetails();
            await unarchiveTodo(todo.id);
        });

    document
        .getElementById("detail-delete-btn")
        ?.addEventListener("click", async () => {
            closeTodoDetails();
            await deleteTodo(todo.id);
        });

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeTodoDetails();
        }
    });
}

function createDetailItem(title, value, icon) {
    return `
        <div class="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div class="text-xs text-slate-500 mb-1">
                <i class="fa-solid ${icon} mr-1"></i>
                ${escapeHtml(title)}
            </div>
            <div class="text-sm text-slate-300">
                ${escapeHtml(value)}
            </div>
        </div>
    `;
}

function closeTodoDetails() {
    document
        .getElementById("todo-details-modal")
        ?.classList.add("hidden");
}

async function openSubtaskPrompt(todoId) {
    const title = window.prompt(
        "Alt görev başlığını yazın:"
    );

    if (!title || !title.trim()) {
        return;
    }

    try {
        const data = await apiRequest(
            `/subtasks/todo/${todoId}`,
            {
                method: "POST",
                body: JSON.stringify({
                    title: title.trim()
                })
            }
        );

        const todo = currentTodos.find(
            item => item.id === todoId
        );

        if (todo && data.subtask) {
            const subtasks = getTodoSubtasks(todo);

            if (!todo.Subtasks) {
                todo.Subtasks = subtasks;
            }

            todo.Subtasks.push(data.subtask);
            todo.progress = Number(data.progress) || 0;
        }

        renderKanban(currentTodos);
        updateStats(currentTodos);

        showToast(
            "Alt görev eklendi.",
            "success"
        );

        await openTodoDetails(todoId);
        await loadStatistics();
    } catch (error) {
        showToast(error.message, "error");
    }
}

async function deleteSubtask(id, todoId) {
    const todo = currentTodos.find(
        item => item.id === todoId
    );

    const oldSubtasks = todo
        ? [...getTodoSubtasks(todo)]
        : [];

    if (todo) {
        todo.Subtasks = oldSubtasks.filter(
            subtask => subtask.id !== id
        );

        todo.progress =
            calculateLocalProgress(todo);

        renderKanban(currentTodos);
        updateStats(currentTodos);
    }

    try {
        const data = await apiRequest(
            `/subtasks/${id}`,
            {
                method: "DELETE"
            }
        );

        if (todo) {
            todo.progress =
                Number(data.progress) || 0;
        }

        renderKanban(currentTodos);

        showToast(
            "Alt görev silindi.",
            "success"
        );

        await openTodoDetails(todoId);
        await loadStatistics();
    } catch (error) {
        if (todo) {
            todo.Subtasks = oldSubtasks;
            todo.progress =
                calculateLocalProgress(todo);

            renderKanban(currentTodos);
        }

        showToast(error.message, "error");
    }
}

async function showArchiveView() {
    currentArchive = true;
    currentStatus = "Archived";
    currentPage = 1;

    const statusFilter =
        document.getElementById("filter-status");

    if (statusFilter) {
        const archivedOption =
            Array.from(statusFilter.options)
                .find(option =>
                    normalizeStatus(option.value) ===
                    "Archived"
                );

        if (archivedOption) {
            statusFilter.value =
                archivedOption.value;
        }
    }

    await fetchArchiveTodos();
}

async function showActiveView() {
    currentArchive = false;
    currentStatus = "";
    currentPage = 1;

    const statusFilter =
        document.getElementById("filter-status");

    if (statusFilter) {
        statusFilter.value = "";
    }

    await fetchTodos();
}

async function fetchArchiveTodos() {
    const params = new URLSearchParams({
        page: String(currentPage),
        limit: "12",
        archive: "true",
        status: "Archived"
    });

    if (currentSearch) {
        params.set("search", currentSearch);
    }

    if (currentPriority) {
        params.set(
            "priority",
            currentPriority
        );
    }

    if (currentTag) {
        params.set("tag", currentTag);
    }

    try {
        const data = await apiRequest(
            `/todos?${params.toString()}`
        );

        currentTodos = Array.isArray(data.todos)
            ? data.todos
            : [];

        const pagination =
            data.pagination || {};

        currentPage =
            Number(pagination.currentPage) || 1;

        totalPages =
            Number(pagination.totalPages) || 1;

        renderArchiveTodos(currentTodos);
        updatePagination();
    } catch (error) {
        showToast(error.message, "error");
    }
}

function renderArchiveTodos(todos) {
    const todoColumn =
        document.getElementById("col-todo");

    const progressColumn =
        document.getElementById("col-progress");

    const completedColumn =
        document.getElementById("col-done");

    if (progressColumn) {
        progressColumn.innerHTML = `
            <div class="text-center text-slate-600 py-10">
                Arşiv görünümündesiniz.
            </div>
        `;
    }

    if (completedColumn) {
        completedColumn.innerHTML = `
            <div class="text-center text-slate-600 py-10">
                Arşiv görünümündesiniz.
            </div>
        `;
    }

    if (!todoColumn) {
        return;
    }

    todoColumn.innerHTML = "";

    if (todos.length === 0) {
        todoColumn.innerHTML = `
            <div class="border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-500">
                Arşivlenmiş görev bulunmuyor.
            </div>
        `;
        return;
    }

    todos.forEach(todo => {
        const card =
            createArchiveCard(todo);

        todoColumn.appendChild(card);
    });

    const todoCount =
        document.getElementById("count-todo");

    const progressCount =
        document.getElementById("count-progress");

    const completedCount =
        document.getElementById("count-done");

    if (todoCount) {
        todoCount.textContent = todos.length;
    }

    if (progressCount) {
        progressCount.textContent = "0";
    }

    if (completedCount) {
        completedCount.textContent = "0";
    }
}

function createArchiveCard(todo) {
    const card =
        document.createElement("div");

    card.className =
        "bg-slate-900 border border-amber-500/20 p-4 rounded-xl shadow-md";

    card.innerHTML = `
        <div class="flex justify-between items-start gap-3">
            <div>
                <span class="text-[10px] px-2 py-1 rounded bg-amber-500/10 text-amber-400">
                    Arşivlendi
                </span>
                <h4 class="font-bold text-white text-sm mt-3">
                    ${escapeHtml(todo.title)}
                </h4>
            </div>

            <div class="flex gap-2">
                <button
                    type="button"
                    class="text-slate-500 hover:text-indigo-400"
                    onclick="openTodoDetails('${todo.id}')"
                >
                    <i class="fa-solid fa-eye"></i>
                </button>

                <button
                    type="button"
                    class="text-slate-500 hover:text-emerald-400"
                    onclick="unarchiveTodo('${todo.id}')"
                >
                    <i class="fa-solid fa-box-open"></i>
                </button>

                <button
                    type="button"
                    class="text-slate-500 hover:text-red-400"
                    onclick="deleteTodo('${todo.id}')"
                >
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>

        ${
            todo.description
                ? `
                    <p class="text-xs text-slate-500 mt-3">
                        ${escapeHtml(todo.description)}
                    </p>
                `
                : ""
        }

        <div class="mt-4 text-[10px] text-slate-500">
            <i class="fa-solid fa-folder mr-1"></i>
            ${escapeHtml(todo.folderName || "Genel")}
        </div>
    `;

    return card;
}

async function loadCalendarEvents() {
    try {
        return await apiRequest(
            "/todos/calendar"
        );
    } catch (error) {
        showToast(error.message, "error");
        return [];
    }
}

async function loadUpcomingReminders() {
    try {
        const data = await apiRequest(
            "/todos/reminders/upcoming?hours=24"
        );

        return Array.isArray(data.reminders)
            ? data.reminders
            : [];
    } catch {
        return [];
    }
}

async function checkUpcomingReminders() {
    const reminders =
        await loadUpcomingReminders();

    reminders.forEach(todo => {
        showToast(
            `${todo.title} için hatırlatıcı: ${formatDateTime(
                todo.reminderTime
            )}`,
            "warning"
        );
    });
}

window.toggleModal = toggleModal;
window.drag = drag;
window.allowDrop = allowDrop;
window.dragLeave = dragLeave;
window.drop = drop;
window.deleteTodo = deleteTodo;
window.archiveTodo = archiveTodo;
window.unarchiveTodo = unarchiveTodo;
window.toggleSubtask = toggleSubtask;
window.deleteSubtask = deleteSubtask;
window.openTodoDetails = openTodoDetails;
window.removeSubtaskField = removeSubtaskField;
window.showArchiveView = showArchiveView;
window.showActiveView = showActiveView;
window.loadCalendarEvents = loadCalendarEvents;

setInterval(() => {
    if (TOKEN && USER) {
        checkUpcomingReminders();
    }
}, 60000);