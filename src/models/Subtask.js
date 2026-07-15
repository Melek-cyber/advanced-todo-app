const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const Todo = require("./Todo");

const Subtask = sequelize.define("Subtask", {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },

    title: {
        type: DataTypes.STRING,
        allowNull: false
    },

    description: {
        type: DataTypes.TEXT,
        defaultValue: ""
    },

    isCompleted: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },

    progress: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },

    priority: {
        type: DataTypes.ENUM(
            "Low",
            "Medium",
            "High",
            "Critical"
        ),
        defaultValue: "Medium"
    },

    dueDate: {
        type: DataTypes.DATE,
        allowNull: true
    },

    order: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    }
});

Todo.hasMany(Subtask, {
    foreignKey: "todoId",
    onDelete: "CASCADE"
});

Subtask.belongsTo(Todo, {
    foreignKey: "todoId"
});

module.exports = Subtask;