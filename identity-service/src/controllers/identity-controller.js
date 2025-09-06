
const logger = require('../utils/logger');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const {validateRegistration,validateLogin} = require('../utils/validation');
const generateTokens = require('../utils/generatetoken');
const { date } = require('joi');


//user registration

const registerUser = async (req, res) => {
    logger.info("Registration Endpoint hit..");
    
    try {
        // validate schema
        const { error } = validateRegistration(req.body);
        if (error) {
            logger.warn("Validation failed: " + error.details[0].message);
            return res.status(400).json({ 
                success: false, 
                errors: error.details[0].message 
            });
        }

        const { username, email, password, age, role, bio } = req.body;

        // check if user already exists
        let user = await User.findOne({ $or: [{ email }, { username }] });
        if (user) {
            logger.warn("User already exists: ",email);
            return res.status(400).json({ success: false, message: "User already exists" });
        }

        // create new user (password hashing is handled in User.js pre-save hook)
        user = new User({ username, email, password, age, role, bio });
        await user.save();

        logger.info("User registered successfully: " ,user._id);

        // generate tokens
        const { accessToken, refreshToken } = await generateTokens(user);

        return res.status(201).json({ 
            success: true, 
            message: "User registered successfully",
            accessToken,
            refreshToken
        });

    } catch (e) {
        logger.error("Registration failed: ", e);
        return res.status(500).json({ success: false, message: "Internal Server Error" });
    }
};

//user login

const loginUser = async (req, res) => {
    logger.info("Login Endpoint hit..");

    try {
        // validate schema
        const { error } = validateLogin(req.body);
        if (error) {
            logger.warn("Validation failed: " + error.details[0].message);
            return res.status(400).json({
                success: false,
                errors: error.details[0].message
            });
        }

        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) {
            logger.warn("Login failed: User not found");
            return res.status(401).json({
                success: false,
                message: "Invalid credentials"
            });
        }

        // check password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            logger.warn("Login failed: Incorrect password");
            return res.status(401).json({
                success: false,
                message: "Invalid credentials"
            });
        }

        // generate tokens
        const { accessToken, refreshToken } = await generateTokens(user);

        logger.info("User logged in successfully: " + user._id);

        return res.status(200).json({
            success: true,
            message: "Login successful",
            accessToken,
            refreshToken
        });

    } catch (e) {
        logger.error("Login failed: ", e);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};
//refresh token
const refreshToken = async (req, res) => {
    logger.info("Refresh Token Endpoint hit..");

    try {
        const { token } = req.body;
        if (!token) {
            logger.warn("Token missing");
            return res.status(400).json({ success: false, message: "Refresh token required" });
        }

        // check if token exists in DB
        const storedToken = await RefreshToken.findOne({ token });
        if (!storedToken || storedToken.expiresAt < new Date()) {
            logger.warn("Invalid or expired refresh token");
            return res.status(403).json({ success: false, message: "Invalid refresh token" });
        }


        // find user
        const user = await User.findById(storedToken.user);
        if (!user) {
            logger.warn("Refresh token user not found");
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // generate new tokens
        const { accessToken: newAccessToken, refreshToken: newRefreshToken } = await generateTokens(user);

        // replace old refresh token in DB
        await RefreshToken.deleteOne({ _id : storedToken._id });
        await RefreshToken.create({ user: user._id, token: newRefreshToken });

        logger.info("Refresh token rotated successfully for user: " + user._id);

        return res.status(200).json({
            success: true,
            accessToken:newAccessToken,
            refreshToken: newRefreshToken
        });

    } catch (e) {
        logger.error("Refresh token failed: ", e);
        return res.status(500).json({ success: false, message: "Internal Server Error" });
    }
};


//logout

const logoutUser = async (req, res) => {
    logger.info("Logout Endpoint hit..");

    try {
        const { token } = req.body;
        if (!token) {
            return res.status(400).json({ success: false, message: "Refresh token required" });
        }

        await RefreshToken.deleteOne({ token });

        logger.info("User logged out successfully");
        return res.status(200).json({
            success: true,
            message: "Logged out successfully"
        });

    } catch (e) {
        logger.error("Logout failed: ", e);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};


module.exports = { registerUser ,loginUser,refreshToken,logoutUser};