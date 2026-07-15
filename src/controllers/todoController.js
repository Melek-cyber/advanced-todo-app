const Todo = require("../models/Todo");
const Subtask = require("../models/Subtask");
const { Op } = require("sequelize");

const STATUS_VALUES = [
    "Todo",
    "In_Progress",
    "Completed",
    "Archived"
];

const PRIORITY_VALUES = [
    "Low",
    "Medium",
    "High",
    "Critical"
];

const parsePositiveInteger = (value, fallback, maximum = 100) => {
    const parsedValue = Number.parseInt(value, 10);

    if (!Number.isInteger(parsedValue) || parsedValue < 1) {
        return fallback;
    }

    return Math.min(parsedValue, maximum);
};

const normalizeDate = value => {
    if (value === undefined) {
        return undefined;
    }

    if (value === null || value === "") {
        return null;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return undefined;
    }

    return date;
};

const normalizeMetadata = value => {
    if (value === undefined) {
        return undefined;
    }

    if (value === null || value === "") {
        return null;
    }

    if (typeof value === "object" && !Array.isArray(value)) {
        return value;
    }

    if (typeof value === "string") {
        try {
            const parsedValue = JSON.parse(value);

            if (
                parsedValue &&
                typeof parsedValue === "object" &&
                !Array.isArray(parsedValue)
            ) {
                return parsedValue;
            }
        } catch {
            return null;
        }
    }

    return null;
};

const normalizeTags = value => {
    if (value === undefined) {
        return undefined;
    }

    if (Array.isArray(value)) {
        return value
            .map(tag => String(tag).trim())
            .filter(Boolean)
            .join(",");
    }

    return String(value)
        .split(",")
        .map(tag => tag.trim())
        .filter(Boolean)
        .join(",");
};

const calculateProgressValue = subtasks => {
    if (!Array.isArray(subtasks) || subtasks.length === 0) {
        return 0;
    }

    const completedCount = subtasks.filter(
        subtask => subtask.isCompleted === true
    ).length;

    return Math.round((completedCount / subtasks.length) * 100);
};

const recalculateTodoProgress = async todoId => {
    const subtasks = await Subtask.findAll({
        where: {
            todoId
        }
    });

    const progress = calculateProgressValue(subtasks);

    const todo = await Todo.findByPk(todoId);

    if (!todo) {
        return null;
    }

    const updateData = {
        progress
    };

    if (subtasks.length > 0 && progress === 100) {
        updateData.status = "Completed";
        updateData.completedAt = todo.completedAt || new Date();
    } else if (todo.status === "Completed" && progress < 100) {
        updateData.status = progress > 0 ? "In_Progress" : "Todo";
        updateData.completedAt = null;
    }

    await todo.update(updateData);

    return progress;
};

const buildTodoResponse = todo => {
    const plainTodo = todo.toJSON();
    const subtasks = plainTodo.Subtasks || plainTodo.Subtasks || [];
    const calculatedProgress =
        subtasks.length > 0
            ? calculateProgressValue(subtasks)
            : plainTodo.status === "Completed"
              ? 100
              : Number(plainTodo.progress || 0);

    return {
        ...plainTodo,
        progress: calculatedProgress,
        Subtasks: subtasks
    };
};

exports.createTodo = async (req, res) => {
    try {
        const {
            title,
            description,
            status,
            priority,
            startDate,
            dueDate,
            reminderTime,
            tags,
            metadata,
            note,
            url,
            color,
            tagColor,
            folderName,
            subtasks
        } = req.body;

        if (!title || !String(title).trim()) {
            return res.status(400).json({
                message: "Görev başlığı zorunludur."
            });
        }

        if (status && !STATUS_VALUES.includes(status)) {
            return res.status(400).json({
                message: "Geçersiz görev durumu."
            });
        }

        if (priority && !PRIORITY_VALUES.includes(priority)) {
            return res.status(400).json({
                message: "Geçersiz öncelik değeri."
            });
        }

        const normalizedStartDate = normalizeDate(startDate);
        const normalizedDueDate = normalizeDate(dueDate);
        const normalizedReminderTime = normalizeDate(reminderTime);

        if (startDate && normalizedStartDate === undefined) {
            return res.status(400).json({
                message: "Başlangıç tarihi geçersiz."
            });
        }

        if (dueDate && normalizedDueDate === undefined) {
            return res.status(400).json({
                message: "Bitiş tarihi geçersiz."
            });
        }

        if (reminderTime && normalizedReminderTime === undefined) {
            return res.status(400).json({
                message: "Hatırlatıcı zamanı geçersiz."
            });
        }

        if (
            normalizedStartDate &&
            normalizedDueDate &&
            normalizedStartDate > normalizedDueDate
        ) {
            return res.status(400).json({
                message: "Başlangıç tarihi bitiş tarihinden sonra olamaz."
            });
        }

        const todo = await Todo.create({
            title: String(title).trim(),
            description: description ? String(description).trim() : "",
            status: status || "Todo",
            priority: priority || "Medium",
            startDate: normalizedStartDate,
            dueDate: normalizedDueDate,
            reminderTime: normalizedReminderTime,
            completedAt: status === "Completed" ? new Date() : null,
            progress: status === "Completed" ? 100 : 0,
            isArchived: status === "Archived",
            tags: normalizeTags(tags) || "",
            metadata: normalizeMetadata(metadata),
            note: note ? String(note).trim() : "",
            url: url ? String(url).trim() : "",
            color: color || "#0d6efd",
            tagColor: tagColor || "#3498db",
            folderName: folderName || "Genel",
            userId: req.userData.userId
        });

        let createdSubtasks = [];

        if (Array.isArray(subtasks) && subtasks.length > 0) {
            const validSubtasks = subtasks
                .map((subtask, index) => ({
                    title:
                        typeof subtask === "string"
                            ? subtask.trim()
                            : String(subtask.title || "").trim(),
                    description:
                        typeof subtask === "object" && subtask.description
                            ? String(subtask.description).trim()
                            : "",
                    isCompleted:
                        typeof subtask === "object"
                            ? Boolean(subtask.isCompleted)
                            : false,
                    priority:
                        typeof subtask === "object" &&
                        PRIORITY_VALUES.includes(subtask.priority)
                            ? subtask.priority
                            : "Medium",
                    dueDate:
                        typeof subtask === "object"
                            ? normalizeDate(subtask.dueDate)
                            : null,
                    order:
                        typeof subtask === "object" &&
                        Number.isInteger(Number(subtask.order))
                            ? Number(subtask.order)
                            : index,
                    todoId: todo.id
                }))
                .filter(subtask => subtask.title);

            if (validSubtasks.length > 0) {
                createdSubtasks = await Subtask.bulkCreate(validSubtasks);
                await recalculateTodoProgress(todo.id);
            }
        }

        const createdTodo = await Todo.findOne({
            where: {
                id: todo.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        return res.status(201).json({
            message: "Görev başarıyla oluşturuldu.",
            todo: buildTodoResponse(createdTodo),
            createdSubtasks: createdSubtasks.length
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev oluşturulurken hata oluştu.",
            error: error.message
        });
    }
};

exports.getTodos = async (req, res) => {
    try {
        const page = parsePositiveInteger(req.query.page, 1);
        const limit = parsePositiveInteger(req.query.limit, 10, 50);
        const offset = (page - 1) * limit;

        const {
            search,
            status,
            priority,
            tag,
            folderName,
            archive,
            startDate,
            dueDate,
            dueDateFrom,
            dueDateTo,
            sortBy = "createdAt",
            sortOrder = "DESC"
        } = req.query;

        const where = {
            userId: req.userData.userId
        };

        if (search && String(search).trim()) {
            const searchText = `%${String(search).trim()}%`;

            where[Op.or] = [
                {
                    title: {
                        [Op.like]: searchText
                    }
                },
                {
                    description: {
                        [Op.like]: searchText
                    }
                },
                {
                    note: {
                        [Op.like]: searchText
                    }
                },
                {
                    tags: {
                        [Op.like]: searchText
                    }
                },
                {
                    folderName: {
                        [Op.like]: searchText
                    }
                }
            ];
        }

        if (status) {
            if (!STATUS_VALUES.includes(status)) {
                return res.status(400).json({
                    message: "Geçersiz görev durumu."
                });
            }

            where.status = status;
        }

        if (priority) {
            if (!PRIORITY_VALUES.includes(priority)) {
                return res.status(400).json({
                    message: "Geçersiz öncelik değeri."
                });
            }

            where.priority = priority;
        }

        if (tag && String(tag).trim()) {
            where.tags = {
                [Op.like]: `%${String(tag).trim()}%`
            };
        }

        if (folderName && String(folderName).trim()) {
            where.folderName = {
                [Op.like]: `%${String(folderName).trim()}%`
            };
        }

        if (archive !== undefined) {
            where.isArchived = String(archive) === "true";
        } else if (!status) {
            where.isArchived = false;
        }

        if (startDate) {
            const normalizedStartDate = normalizeDate(startDate);

            if (normalizedStartDate === undefined) {
                return res.status(400).json({
                    message: "Başlangıç tarihi filtresi geçersiz."
                });
            }

            where.startDate = {
                [Op.gte]: normalizedStartDate
            };
        }

        if (dueDate) {
            const normalizedDueDate = normalizeDate(dueDate);

            if (normalizedDueDate === undefined) {
                return res.status(400).json({
                    message: "Bitiş tarihi filtresi geçersiz."
                });
            }

            const endOfDay = new Date(normalizedDueDate);
            endOfDay.setHours(23, 59, 59, 999);

            where.dueDate = {
                [Op.lte]: endOfDay
            };
        }

        if (dueDateFrom || dueDateTo) {
            const dateConditions = {};

            if (dueDateFrom) {
                const normalizedFromDate = normalizeDate(dueDateFrom);

                if (normalizedFromDate === undefined) {
                    return res.status(400).json({
                        message: "Başlangıç bitiş tarihi filtresi geçersiz."
                    });
                }

                dateConditions[Op.gte] = normalizedFromDate;
            }

            if (dueDateTo) {
                const normalizedToDate = normalizeDate(dueDateTo);

                if (normalizedToDate === undefined) {
                    return res.status(400).json({
                        message: "Son bitiş tarihi filtresi geçersiz."
                    });
                }

                normalizedToDate.setHours(23, 59, 59, 999);
                dateConditions[Op.lte] = normalizedToDate;
            }

            where.dueDate = dateConditions;
        }

        const allowedSortFields = [
            "createdAt",
            "updatedAt",
            "title",
            "priority",
            "status",
            "startDate",
            "dueDate",
            "progress"
        ];

        const selectedSortField = allowedSortFields.includes(sortBy)
            ? sortBy
            : "createdAt";

        const selectedSortOrder =
            String(sortOrder).toUpperCase() === "ASC" ? "ASC" : "DESC";

        const result = await Todo.findAndCountAll({
            where,
            include: [
                {
                    model: Subtask,
                    separate: true,
                    order: [
                        ["order", "ASC"],
                        ["createdAt", "ASC"]
                    ]
                }
            ],
            distinct: true,
            limit,
            offset,
            order: [[selectedSortField, selectedSortOrder]]
        });

        const todos = result.rows.map(buildTodoResponse);
        const totalPages = Math.max(1, Math.ceil(result.count / limit));

        return res.status(200).json({
            todos,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems: result.count,
                limit,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1
            }
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görevler getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.getTodoById = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        return res.status(200).json({
            todo: buildTodoResponse(todo)
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.updateTodo = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            }
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        const {
            title,
            description,
            status,
            priority,
            startDate,
            dueDate,
            reminderTime,
            tags,
            metadata,
            note,
            url,
            color,
            tagColor,
            folderName
        } = req.body;

        if (title !== undefined && !String(title).trim()) {
            return res.status(400).json({
                message: "Görev başlığı boş bırakılamaz."
            });
        }

        if (status !== undefined && !STATUS_VALUES.includes(status)) {
            return res.status(400).json({
                message: "Geçersiz görev durumu."
            });
        }

        if (priority !== undefined && !PRIORITY_VALUES.includes(priority)) {
            return res.status(400).json({
                message: "Geçersiz öncelik değeri."
            });
        }

        const normalizedStartDate = normalizeDate(startDate);
        const normalizedDueDate = normalizeDate(dueDate);
        const normalizedReminderTime = normalizeDate(reminderTime);

        if (startDate !== undefined && normalizedStartDate === undefined) {
            return res.status(400).json({
                message: "Başlangıç tarihi geçersiz."
            });
        }

        if (dueDate !== undefined && normalizedDueDate === undefined) {
            return res.status(400).json({
                message: "Bitiş tarihi geçersiz."
            });
        }

        if (
            reminderTime !== undefined &&
            normalizedReminderTime === undefined
        ) {
            return res.status(400).json({
                message: "Hatırlatıcı zamanı geçersiz."
            });
        }

        const finalStartDate =
            normalizedStartDate !== undefined
                ? normalizedStartDate
                : todo.startDate;

        const finalDueDate =
            normalizedDueDate !== undefined
                ? normalizedDueDate
                : todo.dueDate;

        if (
            finalStartDate &&
            finalDueDate &&
            new Date(finalStartDate) > new Date(finalDueDate)
        ) {
            return res.status(400).json({
                message: "Başlangıç tarihi bitiş tarihinden sonra olamaz."
            });
        }

        const updateData = {};

        if (title !== undefined) {
            updateData.title = String(title).trim();
        }

        if (description !== undefined) {
            updateData.description = String(description).trim();
        }

        if (status !== undefined) {
            updateData.status = status;
            updateData.isArchived = status === "Archived";

            if (status === "Completed") {
                updateData.completedAt = todo.completedAt || new Date();
                updateData.progress = 100;
            } else {
                updateData.completedAt = null;
            }
        }

        if (priority !== undefined) {
            updateData.priority = priority;
        }

        if (startDate !== undefined) {
            updateData.startDate = normalizedStartDate;
        }

        if (dueDate !== undefined) {
            updateData.dueDate = normalizedDueDate;
        }

        if (reminderTime !== undefined) {
            updateData.reminderTime = normalizedReminderTime;
        }

        if (tags !== undefined) {
            updateData.tags = normalizeTags(tags) || "";
        }

        if (metadata !== undefined) {
            const normalizedMetadata = normalizeMetadata(metadata);

            if (
                metadata !== null &&
                metadata !== "" &&
                normalizedMetadata === null
            ) {
                return res.status(400).json({
                    message: "Metadata geçerli bir JSON nesnesi olmalıdır."
                });
            }

            updateData.metadata = normalizedMetadata;
        }

        if (note !== undefined) {
            updateData.note = String(note).trim();
        }

        if (url !== undefined) {
            updateData.url = String(url).trim();
        }

        if (color !== undefined) {
            updateData.color = String(color).trim() || "#0d6efd";
        }

        if (tagColor !== undefined) {
            updateData.tagColor = String(tagColor).trim() || "#3498db";
        }

        if (folderName !== undefined) {
            updateData.folderName = String(folderName).trim() || "Genel";
        }

        await todo.update(updateData);

        const updatedTodo = await Todo.findOne({
            where: {
                id: todo.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        return res.status(200).json({
            message: "Görev başarıyla güncellendi.",
            todo: buildTodoResponse(updatedTodo)
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev güncellenirken hata oluştu.",
            error: error.message
        });
    }
};

exports.deleteTodo = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            }
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        await todo.destroy();

        return res.status(200).json({
            message: "Görev başarıyla silindi.",
            success: true,
            id: req.params.id
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev silinirken hata oluştu.",
            error: error.message
        });
    }
};

exports.archiveTodo = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            }
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        await todo.update({
            status: "Archived",
            isArchived: true
        });

        const archivedTodo = await Todo.findOne({
            where: {
                id: todo.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        return res.status(200).json({
            message: "Görev arşive taşındı.",
            todo: buildTodoResponse(archivedTodo)
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev arşivlenirken hata oluştu.",
            error: error.message
        });
    }
};

exports.unarchiveTodo = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        let nextStatus = "Todo";

        if (todo.Subtasks && todo.Subtasks.length > 0) {
            const progress = calculateProgressValue(todo.Subtasks);

            if (progress === 100) {
                nextStatus = "Completed";
            } else if (progress > 0) {
                nextStatus = "In_Progress";
            }
        }

        await todo.update({
            status: nextStatus,
            isArchived: false
        });

        const restoredTodo = await Todo.findOne({
            where: {
                id: todo.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        return res.status(200).json({
            message: "Görev arşivden çıkarıldı.",
            todo: buildTodoResponse(restoredTodo)
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev arşivden çıkarılırken hata oluştu.",
            error: error.message
        });
    }
};

exports.getProgress = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        const subtasks = todo.Subtasks || [];
        let progress = Number(todo.progress || 0);

        if (subtasks.length > 0) {
            progress = calculateProgressValue(subtasks);

            if (progress !== todo.progress) {
                await recalculateTodoProgress(todo.id);
            }
        } else if (todo.status === "Completed") {
            progress = 100;
        }

        return res.status(200).json({
            todoId: todo.id,
            progress,
            completedSubtasks: subtasks.filter(
                subtask => subtask.isCompleted === true
            ).length,
            totalSubtasks: subtasks.length
        });
    } catch (error) {
        return res.status(500).json({
            message: "İlerleme bilgisi alınırken hata oluştu.",
            error: error.message
        });
    }
};

exports.getCalendarTodos = async (req, res) => {
    try {
        const where = {
            userId: req.userData.userId,
            isArchived: false,
            dueDate: {
                [Op.ne]: null
            }
        };

        if (req.query.start || req.query.end) {
            const dateConditions = {
                [Op.ne]: null
            };

            if (req.query.start) {
                const normalizedStart = normalizeDate(req.query.start);

                if (normalizedStart === undefined) {
                    return res.status(400).json({
                        message: "Takvim başlangıç tarihi geçersiz."
                    });
                }

                dateConditions[Op.gte] = normalizedStart;
            }

            if (req.query.end) {
                const normalizedEnd = normalizeDate(req.query.end);

                if (normalizedEnd === undefined) {
                    return res.status(400).json({
                        message: "Takvim bitiş tarihi geçersiz."
                    });
                }

                dateConditions[Op.lte] = normalizedEnd;
            }

            where.dueDate = dateConditions;
        }

        const todos = await Todo.findAll({
            where,
            order: [["dueDate", "ASC"]]
        });

        const calendarEvents = todos.map(todo => ({
            id: todo.id,
            title: todo.title,
            start: todo.startDate || todo.dueDate,
            end: todo.dueDate,
            allDay: false,
            backgroundColor: todo.color || todo.tagColor || "#0d6efd",
            borderColor: todo.tagColor || todo.color || "#0d6efd",
            extendedProps: {
                description: todo.description,
                status: todo.status,
                priority: todo.priority,
                progress: todo.progress,
                tags: todo.tags,
                note: todo.note,
                url: todo.url,
                folderName: todo.folderName,
                reminderTime: todo.reminderTime
            }
        }));

        return res.status(200).json(calendarEvents);
    } catch (error) {
        return res.status(500).json({
            message: "Takvim görevleri getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.searchTodos = async (req, res) => {
    try {
        const searchText = String(req.query.q || req.query.search || "").trim();

        if (!searchText) {
            return res.status(400).json({
                message: "Arama metni gereklidir."
            });
        }

        const todos = await Todo.findAll({
            where: {
                userId: req.userData.userId,
                [Op.or]: [
                    {
                        title: {
                            [Op.like]: `%${searchText}%`
                        }
                    },
                    {
                        description: {
                            [Op.like]: `%${searchText}%`
                        }
                    },
                    {
                        note: {
                            [Op.like]: `%${searchText}%`
                        }
                    },
                    {
                        tags: {
                            [Op.like]: `%${searchText}%`
                        }
                    },
                    {
                        folderName: {
                            [Op.like]: `%${searchText}%`
                        }
                    }
                ]
            },
            include: [
                {
                    model: Subtask
                }
            ],
            order: [["createdAt", "DESC"]]
        });

        return res.status(200).json({
            todos: todos.map(buildTodoResponse),
            totalItems: todos.length
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görev araması yapılırken hata oluştu.",
            error: error.message
        });
    }
};

exports.filterTodos = async (req, res) => {
    try {
        const {
            status,
            priority,
            tag,
            folderName,
            startDate,
            dueDateFrom,
            dueDateTo,
            archive
        } = req.query;

        const where = {
            userId: req.userData.userId
        };

        if (status) {
            if (!STATUS_VALUES.includes(status)) {
                return res.status(400).json({
                    message: "Geçersiz görev durumu."
                });
            }

            where.status = status;
        }

        if (priority) {
            if (!PRIORITY_VALUES.includes(priority)) {
                return res.status(400).json({
                    message: "Geçersiz öncelik değeri."
                });
            }

            where.priority = priority;
        }

        if (tag && String(tag).trim()) {
            where.tags = {
                [Op.like]: `%${String(tag).trim()}%`
            };
        }

        if (folderName && String(folderName).trim()) {
            where.folderName = {
                [Op.like]: `%${String(folderName).trim()}%`
            };
        }

        if (archive !== undefined) {
            where.isArchived = String(archive) === "true";
        }

        if (startDate) {
            const normalizedStartDate = normalizeDate(startDate);

            if (normalizedStartDate === undefined) {
                return res.status(400).json({
                    message: "Başlangıç tarihi geçersiz."
                });
            }

            where.startDate = {
                [Op.gte]: normalizedStartDate
            };
        }

        if (dueDateFrom || dueDateTo) {
            const dueDateConditions = {};

            if (dueDateFrom) {
                const normalizedFromDate = normalizeDate(dueDateFrom);

                if (normalizedFromDate === undefined) {
                    return res.status(400).json({
                        message: "Bitiş tarihi başlangıç filtresi geçersiz."
                    });
                }

                dueDateConditions[Op.gte] = normalizedFromDate;
            }

            if (dueDateTo) {
                const normalizedToDate = normalizeDate(dueDateTo);

                if (normalizedToDate === undefined) {
                    return res.status(400).json({
                        message: "Bitiş tarihi son filtresi geçersiz."
                    });
                }

                normalizedToDate.setHours(23, 59, 59, 999);
                dueDateConditions[Op.lte] = normalizedToDate;
            }

            where.dueDate = dueDateConditions;
        }

        const todos = await Todo.findAll({
            where,
            include: [
                {
                    model: Subtask
                }
            ],
            order: [
                ["dueDate", "ASC"],
                ["createdAt", "DESC"]
            ]
        });

        return res.status(200).json({
            todos: todos.map(buildTodoResponse),
            totalItems: todos.length
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görevler filtrelenirken hata oluştu.",
            error: error.message
        });
    }
};

exports.getUpcomingReminders = async (req, res) => {
    try {
        const hours = parsePositiveInteger(req.query.hours, 24, 168);
        const now = new Date();
        const endDate = new Date(now.getTime() + hours * 60 * 60 * 1000);

        const todos = await Todo.findAll({
            where: {
                userId: req.userData.userId,
                isArchived: false,
                status: {
                    [Op.ne]: "Completed"
                },
                reminderTime: {
                    [Op.between]: [now, endDate]
                }
            },
            include: [
                {
                    model: Subtask
                }
            ],
            order: [["reminderTime", "ASC"]]
        });

        return res.status(200).json({
            reminders: todos.map(buildTodoResponse),
            totalItems: todos.length,
            timeRange: {
                start: now,
                end: endDate,
                hours
            }
        });
    } catch (error) {
        return res.status(500).json({
            message: "Yaklaşan hatırlatıcılar getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.getOverdueTodos = async (req, res) => {
    try {
        const now = new Date();

        const todos = await Todo.findAll({
            where: {
                userId: req.userData.userId,
                isArchived: false,
                status: {
                    [Op.notIn]: ["Completed", "Archived"]
                },
                dueDate: {
                    [Op.lt]: now
                }
            },
            include: [
                {
                    model: Subtask
                }
            ],
            order: [["dueDate", "ASC"]]
        });

        return res.status(200).json({
            todos: todos.map(buildTodoResponse),
            totalItems: todos.length
        });
    } catch (error) {
        return res.status(500).json({
            message: "Geciken görevler getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.getTodoStatistics = async (req, res) => {
    try {
        const todos = await Todo.findAll({
            where: {
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        const statistics = {
            total: todos.length,
            todo: 0,
            inProgress: 0,
            completed: 0,
            archived: 0,
            overdue: 0,
            critical: 0,
            averageProgress: 0
        };

        let totalProgress = 0;
        const now = new Date();

        todos.forEach(todo => {
            const responseTodo = buildTodoResponse(todo);
            const progress = Number(responseTodo.progress || 0);

            totalProgress += progress;

            if (todo.status === "Todo") {
                statistics.todo += 1;
            }

            if (todo.status === "In_Progress") {
                statistics.inProgress += 1;
            }

            if (todo.status === "Completed") {
                statistics.completed += 1;
            }

            if (todo.status === "Archived" || todo.isArchived) {
                statistics.archived += 1;
            }

            if (todo.priority === "Critical") {
                statistics.critical += 1;
            }

            if (
                todo.dueDate &&
                new Date(todo.dueDate) < now &&
                todo.status !== "Completed" &&
                todo.status !== "Archived" &&
                !todo.isArchived
            ) {
                statistics.overdue += 1;
            }
        });

        if (todos.length > 0) {
            statistics.averageProgress = Math.round(
                totalProgress / todos.length
            );
        }

        return res.status(200).json(statistics);
    } catch (error) {
        return res.status(500).json({
            message: "Görev istatistikleri getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.exportTodos = async (req, res) => {
    try {
        const todos = await Todo.findAll({
            where: {
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ],
            order: [["createdAt", "DESC"]]
        });

        const exportedTodos = todos.map(todo => {
            const responseTodo = buildTodoResponse(todo);

            return {
                id: responseTodo.id,
                title: responseTodo.title,
                description: responseTodo.description,
                status: responseTodo.status,
                priority: responseTodo.priority,
                progress: responseTodo.progress,
                startDate: responseTodo.startDate,
                dueDate: responseTodo.dueDate,
                reminderTime: responseTodo.reminderTime,
                completedAt: responseTodo.completedAt,
                isArchived: responseTodo.isArchived,
                tags: responseTodo.tags,
                metadata: responseTodo.metadata,
                note: responseTodo.note,
                url: responseTodo.url,
                color: responseTodo.color,
                tagColor: responseTodo.tagColor,
                folderName: responseTodo.folderName,
                subtasks: responseTodo.Subtasks,
                createdAt: responseTodo.createdAt,
                updatedAt: responseTodo.updatedAt
            };
        });

        return res.status(200).json({
            exportedAt: new Date(),
            totalItems: exportedTodos.length,
            todos: exportedTodos
        });
    } catch (error) {
        return res.status(500).json({
            message: "Görevler dışa aktarılırken hata oluştu.",
            error: error.message
        });
    }
};

exports.recalculateProgress = async (req, res) => {
    try {
        const todo = await Todo.findOne({
            where: {
                id: req.params.id,
                userId: req.userData.userId
            }
        });

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya bu göreve erişim yetkiniz yok."
            });
        }

        const progress = await recalculateTodoProgress(todo.id);

        const updatedTodo = await Todo.findOne({
            where: {
                id: todo.id,
                userId: req.userData.userId
            },
            include: [
                {
                    model: Subtask
                }
            ]
        });

        return res.status(200).json({
            message: "Görev ilerleme yüzdesi yeniden hesaplandı.",
            progress,
            todo: buildTodoResponse(updatedTodo)
        });
    } catch (error) {
        return res.status(500).json({
            message: "İlerleme yüzdesi hesaplanırken hata oluştu.",
            error: error.message
        });
    }
};