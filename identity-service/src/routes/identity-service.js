
const express = require('express');
const router = express.Router();

const { registerUser,loginUser,refreshToken,logoutUser } = require('../controllers/identity-controller');


router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/refresh', refreshToken);
router.post('/login', logoutUser);


module.exports = router;