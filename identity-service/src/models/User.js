const mongoose = require('mongoose');
const argon2 = require('argon2');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    password: {
        type: String,
        required: true,
    },
    age: {
        type: Number,
        min: 0,
        max: 120,
    },
    role: {
        type: String,
        enum: ["user", "admin", "moderator"],
        default: "user",
    },
    bio: {
        type: String,
        trim: true,
        maxlength: 300, // prevent huge bios
    }
}, { timestamps: true });  // adds createdAt & updatedAt automatically

userSchema.pre('save',async function(next){
    if(this.isModified('password')){
        try{
            this.password = await argon2.hash(this.password)
        }catch(e){
            return next(e);
        }
    }
    next();

})

userSchema.methods.comparePassword = async function(candidatePassword){
    try{
        return await argon2.verify(this.password,candidatePassword);

    }catch(e){
        throw e;
    }
}

userSchema.index({username : "text"});

const User=mongoose.model("User",userSchema);
module.exports=User;