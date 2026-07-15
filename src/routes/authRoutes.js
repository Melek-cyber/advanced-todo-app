const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const checkAuth = require('../middleware/auth'); // 'checkAuth' yerine 'auth' yaptık

// /api/v1/auth/register -> Kayıt Olma Endpoint'i
router.post('/register', authController.register);

// /api/v1/auth/login -> Giriş Yapma Endpoint'i
router.post('/login', authController.login);

// /api/v1/auth/profile-image -> Profil Resmi Yükleme
router.post(
  '/profile-image', 
  checkAuth, 
  authController.upload.single('profileImage'), 
  authController.uploadProfileImage
);

module.exports = router;