const express = require("express");
const cors = require("cors");
const path = require("path");

const todoRoutes = require("./routes/todoRoutes");
const subtaskRoutes = require("./routes/subtaskRoutes");
const authRoutes = require("./routes/authRoutes");
const sequelize = require("./config/database");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const publicPath = path.join(__dirname, "../public");
const uploadsPath = path.join(__dirname, "../uploads");

app.use("/uploads", express.static(uploadsPath));
app.use(express.static(publicPath));

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/todos", todoRoutes);
app.use("/api/v1/subtasks", subtaskRoutes);

app.get("/", (req, res) => {
    res.sendFile(path.join(publicPath, "index.html"));
});

app.use((req, res) => {
    res.status(404).json({
        message: "İstenen endpoint bulunamadı."
    });
});

app.use((error, req, res, next) => {
    res.status(500).json({
        message: "Sunucuda beklenmeyen bir hata oluştu.",
        error: error.message
    });
});

const PORT = process.env.PORT || 5000;

sequelize
    .sync()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Sunucu ${PORT} portunda çalışıyor.`);
        });
    })
    .catch(error => {
        console.error("Veritabanı bağlantı hatası:", error.message);
        process.exit(1);
    });