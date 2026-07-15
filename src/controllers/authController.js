const User = require('../models/User');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');


const uploadDir = 'uploads/';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}


const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Benzersiz dosya isimleri üretiyoruz (Örn: profile-1718292839.jpg)
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});


const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Sadece resim dosyası yükleyebilirsiniz!'), false);
  }
};

exports.upload = multer({ storage, fileFilter });


exports.register = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Email zaten var mı kontrol et
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: 'Bu e-posta adresi zaten kullanımda!' });
    }

    
    const newUser = await User.create({ username, email, password });

    res.status(201).json({ message: 'Kullanıcı başarıyla oluşturuldu! 🎉' });
  } catch (error) {
    res.status(500).json({ message: 'Kayıt esnasında bir hata oluştu.', error: error.message });
  }
};


exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Kullanıcıyı bul
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(404).json({ message: 'Kullanıcı bulunamadı!' });
    }

    
    const isPasswordValid = await user.validPassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Hatalı şifre girdiniz!' });
    }

    
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || 'GIZLI_ANAHTAR_123',
      { expiresIn: '7d' }
    );

    res.status(200).json({
      message: 'Giriş başarılı! 🚀',
      token,
      user: { id: user.id, username: user.username, email: user.email, profileImage: user.profileImage }
    });
  } catch (error) {
    res.status(500).json({ message: 'Giriş esnasında bir hata oluştu.', error: error.message });
  }
};


exports.uploadProfileImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Lütfen bir resim dosyası seçin.' });
    }

    const userId = req.userData.userId; // JWT'den gelen kullanıcı ID'si
    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ message: 'Kullanıcı bulunamadı.' });
    }

    
    if (user.profileImage && fs.existsSync(user.profileImage)) {
      try {
        fs.unlinkSync(user.profileImage);
      } catch (err) {
        console.log('Eski dosya silinirken hata oluştu (belki zaten yoktu):', err.message);
      }
    }

    
    const imageUrl = req.file.path.replace(/\\/g, '/'); // Windows dosya yollarını "/" formatına düzeltir
    await user.update({ profileImage: imageUrl });

    res.status(200).json({
      message: 'Profil resmi başarıyla güncellendi! 📸',
      profileImage: imageUrl
    });
  } catch (error) {
    res.status(500).json({ message: 'Profil resmi yüklenirken hata oluştu.', error: error.message });
  }
};