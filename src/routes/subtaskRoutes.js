const express = require("express");
const router = express.Router();

const subtaskController = require("../controllers/subtaskController");
const authMiddleware = require("../middleware/auth");

router.use(authMiddleware);

router.get("/todo/:todoId", subtaskController.getSubtasks);

router.post("/todo/:todoId", subtaskController.createSubtask);

router.put("/:id", subtaskController.updateSubtask);

router.patch("/:id/toggle", subtaskController.toggleSubtask);

router.patch("/todo/:todoId/reorder", subtaskController.reorderSubtasks);

router.delete("/:id", subtaskController.deleteSubtask);

module.exports = router;