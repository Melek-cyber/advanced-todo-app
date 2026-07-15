const Todo = require("../models/Todo");
const Subtask = require("../models/Subtask");

const PRIORITY_VALUES = [
    "Low",
    "Medium",
    "High",
    "Critical"
];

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

const calculateProgress = async todoId => {
    const subtasks = await Subtask.findAll({
        where: {
            todoId
        }
    });

    const todo = await Todo.findByPk(todoId);

    if (!todo) {
        return null;
    }

    if (subtasks.length === 0) {
        const progress = todo.status === "Completed" ? 100 : 0;

        await todo.update({
            progress
        });

        return progress;
    }

    const completedCount = subtasks.filter(
        subtask => subtask.isCompleted === true
    ).length;

    const progress = Math.round(
        (completedCount / subtasks.length) * 100
    );

    const updateData = {
        progress
    };

    if (progress === 100) {
        updateData.status = "Completed";
        updateData.completedAt = todo.completedAt || new Date();
    } else if (progress > 0) {
        updateData.status = "In_Progress";
        updateData.completedAt = null;
    } else {
        updateData.status = "Todo";
        updateData.completedAt = null;
    }

    if (todo.isArchived) {
        updateData.status = "Archived";
    }

    await todo.update(updateData);

    return progress;
};

const findAuthorizedTodo = async (todoId, userId) => {
    return Todo.findOne({
        where: {
            id: todoId,
            userId
        }
    });
};

exports.getSubtasks = async (req, res) => {
    try {
        const todo = await findAuthorizedTodo(
            req.params.todoId,
            req.userData.userId
        );

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        const subtasks = await Subtask.findAll({
            where: {
                todoId: todo.id
            },
            order: [
                ["order", "ASC"],
                ["createdAt", "ASC"]
            ]
        });

        const progress = await calculateProgress(todo.id);

        return res.status(200).json({
            subtasks,
            progress,
            totalItems: subtasks.length,
            completedItems: subtasks.filter(
                subtask => subtask.isCompleted === true
            ).length
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görevler getirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.createSubtask = async (req, res) => {
    try {
        const {
            title,
            description,
            priority,
            dueDate,
            order,
            isCompleted
        } = req.body;

        if (!title || !String(title).trim()) {
            return res.status(400).json({
                message: "Alt görev başlığı zorunludur."
            });
        }

        if (
            priority !== undefined &&
            !PRIORITY_VALUES.includes(priority)
        ) {
            return res.status(400).json({
                message: "Geçersiz alt görev önceliği."
            });
        }

        const normalizedDueDate = normalizeDate(dueDate);

        if (
            dueDate !== undefined &&
            normalizedDueDate === undefined
        ) {
            return res.status(400).json({
                message: "Alt görev bitiş tarihi geçersiz."
            });
        }

        const todo = await findAuthorizedTodo(
            req.params.todoId,
            req.userData.userId
        );

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        const subtaskCount = await Subtask.count({
            where: {
                todoId: todo.id
            }
        });

        const parsedOrder = Number.parseInt(order, 10);

        const subtask = await Subtask.create({
            title: String(title).trim(),
            description: description
                ? String(description).trim()
                : "",
            priority: priority || "Medium",
            dueDate: normalizedDueDate,
            order: Number.isInteger(parsedOrder)
                ? parsedOrder
                : subtaskCount,
            isCompleted: Boolean(isCompleted),
            progress: Boolean(isCompleted) ? 100 : 0,
            todoId: todo.id
        });

        const progress = await calculateProgress(todo.id);

        return res.status(201).json({
            message: "Alt görev başarıyla oluşturuldu.",
            subtask,
            progress
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görev oluşturulurken hata oluştu.",
            error: error.message
        });
    }
};

exports.updateSubtask = async (req, res) => {
    try {
        const {
            title,
            description,
            priority,
            dueDate,
            order,
            isCompleted
        } = req.body;

        const subtask = await Subtask.findOne({
            where: {
                id: req.params.id
            },
            include: [
                {
                    model: Todo,
                    where: {
                        userId: req.userData.userId
                    }
                }
            ]
        });

        if (!subtask) {
            return res.status(404).json({
                message: "Alt görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        if (
            title !== undefined &&
            !String(title).trim()
        ) {
            return res.status(400).json({
                message: "Alt görev başlığı boş bırakılamaz."
            });
        }

        if (
            priority !== undefined &&
            !PRIORITY_VALUES.includes(priority)
        ) {
            return res.status(400).json({
                message: "Geçersiz alt görev önceliği."
            });
        }

        const normalizedDueDate = normalizeDate(dueDate);

        if (
            dueDate !== undefined &&
            normalizedDueDate === undefined
        ) {
            return res.status(400).json({
                message: "Alt görev bitiş tarihi geçersiz."
            });
        }

        const updateData = {};

        if (title !== undefined) {
            updateData.title = String(title).trim();
        }

        if (description !== undefined) {
            updateData.description = String(description).trim();
        }

        if (priority !== undefined) {
            updateData.priority = priority;
        }

        if (dueDate !== undefined) {
            updateData.dueDate = normalizedDueDate;
        }

        if (order !== undefined) {
            const parsedOrder = Number.parseInt(order, 10);

            if (!Number.isInteger(parsedOrder)) {
                return res.status(400).json({
                    message: "Alt görev sırası geçersiz."
                });
            }

            updateData.order = parsedOrder;
        }

        if (isCompleted !== undefined) {
            updateData.isCompleted = Boolean(isCompleted);
            updateData.progress = Boolean(isCompleted) ? 100 : 0;
        }

        await subtask.update(updateData);

        const progress = await calculateProgress(subtask.todoId);

        return res.status(200).json({
            message: "Alt görev başarıyla güncellendi.",
            subtask,
            progress
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görev güncellenirken hata oluştu.",
            error: error.message
        });
    }
};

exports.toggleSubtask = async (req, res) => {
    try {
        const subtask = await Subtask.findOne({
            where: {
                id: req.params.id
            },
            include: [
                {
                    model: Todo,
                    where: {
                        userId: req.userData.userId
                    }
                }
            ]
        });

        if (!subtask) {
            return res.status(404).json({
                message: "Alt görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        const nextCompletedState = !subtask.isCompleted;

        await subtask.update({
            isCompleted: nextCompletedState,
            progress: nextCompletedState ? 100 : 0
        });

        const progress = await calculateProgress(subtask.todoId);

        return res.status(200).json({
            message: nextCompletedState
                ? "Alt görev tamamlandı."
                : "Alt görev yeniden açıldı.",
            subtask,
            progress
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görev durumu değiştirilirken hata oluştu.",
            error: error.message
        });
    }
};

exports.deleteSubtask = async (req, res) => {
    try {
        const subtask = await Subtask.findOne({
            where: {
                id: req.params.id
            },
            include: [
                {
                    model: Todo,
                    where: {
                        userId: req.userData.userId
                    }
                }
            ]
        });

        if (!subtask) {
            return res.status(404).json({
                message: "Alt görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        const todoId = subtask.todoId;

        await subtask.destroy();

        const progress = await calculateProgress(todoId);

        return res.status(200).json({
            message: "Alt görev başarıyla silindi.",
            success: true,
            id: req.params.id,
            progress
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görev silinirken hata oluştu.",
            error: error.message
        });
    }
};

exports.reorderSubtasks = async (req, res) => {
    try {
        const { subtasks } = req.body;

        if (!Array.isArray(subtasks)) {
            return res.status(400).json({
                message: "Alt görev sıralama verisi dizi olmalıdır."
            });
        }

        const todo = await findAuthorizedTodo(
            req.params.todoId,
            req.userData.userId
        );

        if (!todo) {
            return res.status(404).json({
                message: "Görev bulunamadı veya erişim yetkiniz yok."
            });
        }

        const existingSubtasks = await Subtask.findAll({
            where: {
                todoId: todo.id
            }
        });

        const existingIds = new Set(
            existingSubtasks.map(subtask => subtask.id)
        );

        const invalidSubtask = subtasks.find(
            item => !item.id || !existingIds.has(item.id)
        );

        if (invalidSubtask) {
            return res.status(400).json({
                message: "Geçersiz alt görev sıralama verisi."
            });
        }

        await Promise.all(
            subtasks.map((item, index) => {
                const parsedOrder = Number.parseInt(
                    item.order,
                    10
                );

                return Subtask.update(
                    {
                        order: Number.isInteger(parsedOrder)
                            ? parsedOrder
                            : index
                    },
                    {
                        where: {
                            id: item.id,
                            todoId: todo.id
                        }
                    }
                );
            })
        );

        const orderedSubtasks = await Subtask.findAll({
            where: {
                todoId: todo.id
            },
            order: [
                ["order", "ASC"],
                ["createdAt", "ASC"]
            ]
        });

        return res.status(200).json({
            message: "Alt görev sırası güncellendi.",
            subtasks: orderedSubtasks
        });
    } catch (error) {
        return res.status(500).json({
            message: "Alt görev sırası güncellenirken hata oluştu.",
            error: error.message
        });
    }
};