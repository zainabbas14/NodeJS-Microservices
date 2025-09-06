const Joi = require('joi');

const validateRegistration = (data) => {
    const schema = Joi.object({
        username: Joi.string().min(3).max(50).required(),
        email: Joi.string().email().required(),
        password: Joi.string().min(6).required(),
        age: Joi.number().min(0).max(120).optional(),
        role: Joi.string().valid("user", "admin", "moderator").optional(),
        bio: Joi.string().max(300).optional(),
    });

    return schema.validate(data); 
    // abortEarly:false -> returns all errors, not just first one
};

const validateLogin = (data) => {
    const schema = Joi.object({
        email: Joi.string().email().required(),
        password: Joi.string().min(6).required(),
    });

    return schema.validate(data); 
    // abortEarly:false -> returns all errors, not just first one
};

module.exports = {validateRegistration,validateLogin}
