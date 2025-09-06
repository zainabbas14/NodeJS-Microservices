
require('dotenv').config();
const mongoose = require('mongoose')
const express = require('express');
const logger = require('./utils/logger');
const helmet = require('helmet');
const cors = require('cors')
const {RateLimiterRedis}=require('rate-limiter-flexible');
const Redis = require('ioredis');
const {rateLimit}=require('express-rate-limit');
const {RedisStore}=require('rate-limit-redis')
const routes = require('./routes/identity-service')
const errorhandler = require('./middleware/errorhandler');

const app = express();
const PORT = process.env.PORT || 3001;

mongoose
.connect(process.env.MONGODB_URI)
.then(()=>logger.info("Connected To MongoDB"))
.catch((e)=>logger.error("Mongo connection error",e));

const redisClient = new Redis(process.env.REDIS_URL);


app.use(helmet());
app.use(cors());
app.use(express.json());

app.use((req,res,next)=>{
    logger.info(`recieved ${req.method} to ${req.url}`)
    logger.info(`Req body'${req.body}`);
    next();
})


// ====== DDoS protection and rate limiting ======
const rateLimiter = new RateLimiterRedis({
    storeClient: redisClient,
    keyPrefix: 'middleware',
    points: 10,              // Number of requests
    duration: 1,             // Per 1 second (20 req/sec per IP)
    blockDuration: 60,       // If consumed more than points, block for 60s
});

app.use(async (req, res, next) => {
    try {
        await rateLimiter.consume(req.ip);
        next();
    } catch (rejRes) {
        // Too many requests
        logger.warn(`rate limit exceeded ${req.ip}`)
        res.status(429).json({
            success: false,
            message: 'Too many requests, please try again later.',
        });
    }
});

//ip based rate limiting for sensitive endpoints

const SensitiveEndpointsLimiter = rateLimit({
    windowMs: 15 *60 * 1000, 
    max: 50,            // limit each IP to 100 requests per window
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        logger.warn(`Sensitive endpoin rate limit exceeded: ${req.ip}`);
        res.status(429).json({
            success: false,
            message: 'Too many requests, please try again later.'
        });
    },
    store: new RedisStore({
        sendCommand: (...args) => redisClient.call(...args),
    }),
});



// ===== Apply SensitiveEndpointsLimiter only on auth routes =====
app.use(
  "/api/auth/register",
  SensitiveEndpointsLimiter);

app.use("/api/auth",routes);

app.use(errorhandler);

app.listen(PORT, ()=>{
    logger.info(`Identity server running on port ${3001}`);
})

//unhandled promise rejection:

process.on('unhandledRejection',(reason,promise)=>{
    logger.error("unhandled rejection at ",promise," reason = ",reason)
})