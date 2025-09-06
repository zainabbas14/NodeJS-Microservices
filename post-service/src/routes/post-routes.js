
const express = require('express');
const {createPost,getAllPosts,getPost,deletePost} = require("../controllers/post-controller");
const {authenticateRequest} = require('../middleware/authmiddleware');


const router = express.Router();
//middleware - >user is in auth-user or not

router.use(authenticateRequest);

router.post('/create-post',createPost);
router.get('/get-all',getAllPosts);
router.get('/:id',getPost);
router.delete('/:id',deletePost);

module.exports = router;
