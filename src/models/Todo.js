const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const User = require("./User");

const Todo = sequelize.define("Todo", {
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

    status: {
        type: DataTypes.ENUM(
            "Todo",
            "In_Progress",
            "Completed",
            "Archived"
        ),
        defaultValue: "Todo"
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

    startDate: {
        type: DataTypes.DATE,
        allowNull: true
    },

    dueDate: {
        type: DataTypes.DATE,
        allowNull: true
    },

    reminderTime: {
        type: DataTypes.DATE,
        allowNull: true
    },

    completedAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    progress: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
        validate: {
            min: 0,
            max: 100
        }
    },

    isArchived: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },

    tags: {
        type: DataTypes.TEXT,
        defaultValue: ""
    },

    metadata: {
        type: DataTypes.JSON,
        allowNull: true
    },

    note: {
        type: DataTypes.TEXT,
        defaultValue: ""
    },

    url: {
        type: DataTypes.STRING,
        defaultValue: ""
    },

    color: {
        type: DataTypes.STRING,
        defaultValue: "#0d6efd"
    },

    folderName: {
        type: DataTypes.STRING,
        defaultValue: "Genel"
    },

    tagColor: {
        type: DataTypes.STRING,
        defaultValue: "#3498db"
    }

});

User.hasMany(Todo, {
    foreignKey: "userId",
    onDelete: "CASCADE"
});

Todo.belongsTo(User, {
    foreignKey: "userId"
});

module.exports = Todo;