const express = require("express");
const router = express.Router();

const todoController = require("../controllers/todoController");
const authMiddleware = require("../middleware/auth");

router.use(authMiddleware);

router.post("/", todoController.createTodo);

router.get("/", todoController.getTodos);

router.get("/calendar", todoController.getCalendarTodos);

router.get("/search", todoController.searchTodos);

router.get("/filter", todoController.filterTodos);

router.get("/reminders/upcoming", todoController.getUpcomingReminders);

router.get("/overdue", todoController.getOverdueTodos);

router.get("/statistics", todoController.getTodoStatistics);

router.get("/export", todoController.exportTodos);

router.get("/:id", todoController.getTodoById);

router.get("/:id/progress", todoController.getProgress);

router.put("/:id", todoController.updateTodo);

router.patch("/:id/archive", todoController.archiveTodo);

router.patch("/:id/unarchive", todoController.unarchiveTodo);

router.patch("/:id/recalculate-progress", todoController.recalculateProgress);

router.delete("/:id", todoController.deleteTodo);

module.exports = router;