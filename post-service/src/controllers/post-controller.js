
const logger = require("../utils/logger")
const Post = require('../models/post');
const { validateCreatePost } = require("../utils/validation");
const { publishEvent } = require("../utils/rabbitmq");


async function invalidatePostCache(req, input) {

    const cachedKey = `post:${input}`;
    await req.redisClient.del(cachedKey);
    const keys = await req.redisClient.keys("posts:*");
    if (keys.length > 0) {
        await req.redisClient.del(keys);
    }
}

const createPost = async (req, res) => {
    logger.info("createpost endpoint hit")

    try {
        const { error } = validateCreatePost(req.body);
        if (error) {
            logger.warn("Validation failed: " + error.details[0].message);
            return res.status(400).json({ 
                success: false, 
                errors: error.details[0].message 
            });
        }

        const {content , mediaIds} = req.body;
        const newlyCreatedPost = new Post({
            user : req.user.userId,
            content,
            mediaIds : mediaIds || [] 
        });

        await newlyCreatedPost.save();
        logger.info("post created successfully");
        res.status(201).json({
            success:true,
            message:"post created Succesfully",
            post:newlyCreatedPost
        })
    } catch (e) {
        logger.error('Error creating post', e)
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        })
    }
}

//get All posts
const getAllPosts = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const limit = parseInt(req.query.limit, 10) || 10;
        const startIndex = (page - 1) * limit;

        const cacheKey = `posts:${page}:${limit}`;
        const cachedPosts = await req.redisClient.get(cacheKey);

        if (cachedPosts) {
            return res.json(JSON.parse(cachedPosts));
        }

        const posts = await Post.find({})
            .sort({ createdAt: -1 })
            .skip(startIndex)
            .limit(limit);

        const totalPosts = await Post.countDocuments();

        const response = {
            success: true,
            count: posts.length,
            total: totalPosts,
            page,
            totalPages: Math.ceil(totalPosts / limit),
            data: posts
        };

        // Cache the response for 1 hour
        await req.redisClient.setex(cacheKey, 3600, JSON.stringify(response));

        res.json(response);
    } catch (error) {
        console.error("Error fetching posts:", error);
        res.status(500).json({ message: "Server error" });
    }
};

//get single-post
const getPost = async (req, res) => {
    try {
        const postId = req.params.id;
        const cacheKey = `post:${postId}`;
        const cachedPost = await req.redisClient.get(cacheKey);

        if (cachedPost) {
            return res.json(JSON.parse(cachedPost));
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({ message: "Post not found" });
        }

        const response = {
            success: true,
            data: post
        };

        // Cache the post for 1 hour
        await req.redisClient.setex(cacheKey, 3600, JSON.stringify(response));

        res.json(response);
    } catch (error) {
        console.error("Error fetching post:", error);
        res.status(500).json({ message: "Server error while fetching post" });
    }
};




//delete post
const deletePost = async (req, res) => {
    try {
        const post = await Post.findOneAndDelete({
            _id: req.params.id,
            user: req.user.userId
        });

        if (!post) {
            return res.status(404).json({
                success: false,
                message: 'Post not found or you are not authorized to delete this post'
            });
        }

        await publishEvent('post.deleted',{
            postId : post._id.toString(),
            userID: req.user.userId,
            mediaIds:post.mediaIds
        })
        await invalidatePostCache(req, { postId: req.params.id });

        res.status(200).json({
            success: true,
            message: 'Post deleted successfully',
            data: post
        });
    } catch (error) {
        logger.error('Error deleting post:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

module.exports = {createPost,getAllPosts,getPost,deletePost};