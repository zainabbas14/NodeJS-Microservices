
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Redis = require('ioredis');
const logger = require('./utils/logger');
const helmet = require('helmet');
const {rateLimit} =require('express-rate-limit');
const {RedisStore}=require('rate-limit-redis');
const proxy = require('express-http-proxy');
const errorhandler = require('./middleware/errorhandler');
const validateToken = require('./middleware/authMiddleware');



const app = express();
const PORT = process.env.PORT || 3000;
const redisClient = new Redis(process.env.REDIS_URL)

app.use(helmet());
app.use(cors());
app.use(express.json());

//rate-limiting
const ratelimit = rateLimit({
    windowMs: 15 *60 * 1000, 
    max: 100,            // limit each IP to 100 requests per window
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

app.use(ratelimit);

app.use((req,res,next)=>{
    logger.info(`recieved ${req.method} to ${req.url}`)
    logger.info(`Req body'${req.body}`);
    next();
})

/////////////////////////////////////////////
//api-gateway -> /v1/auth/register -> 3000
//identity -> /api/auth/register -> 3001
//localhost:3000/v1/auth/register  -> localhost:3001/api/auth/register
/////////////////////////////////////////////


const proxyOptions = {
    proxyReqPathResolver: (req) => {   
        return req.originalUrl.replace(/^\/v1/, "/api");
    },
    proxyErrorHandler: (err, res, next) => {
        logger.error(`Proxy error: ${err.message}`);
        res.status(500).json({
            success: false,
            message: 'Internal proxy error'
        });
    }
};

app.get('/ping', (req, res) => {
  res.json({ success: true, message: 'API Gateway is alive' });
});


//setting up proxy for our identity service
app.use('/v1/auth', proxy(process.env.IDENTITY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator : (proxyReqOpts,srcReq) => {
        proxyReqOpts.headers["Content-Type"] = "application/json"
        return proxyReqOpts;
    },
    userResDecorator : (proxyRes,proxyResData,userReq,userRes)=>{
        logger.info(`responce recieved from identity service ${proxyRes.statusCode}`)

        return proxyResData;
    }
}));

//Setting Up proxy for Post service
app.use('/v1/post',validateToken ,proxy(process.env.POST_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator : (proxyReqOpts,srcReq) => {
        proxyReqOpts.headers["Content-Type"] = "application/json";
        proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
        //proxyReqOpts.headers["authorization"] = srcReq.headers["authorization"];
        return proxyReqOpts;
    },
    userResDecorator : (proxyRes,proxyResData,userReq,userRes)=>{
        logger.info(`responce recieved from post service ${proxyRes.statusCode}`)

        return proxyResData;
    }
}));

//setting up proxy for our media service
app.use("/v1/media",validateToken,proxy(process.env.MEDIA_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
      if (!srcReq.headers["content-type"].startsWith("multipart/form-data")) {
        proxyReqOpts.headers["Content-Type"] = "application/json";
      }

      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData, userReq, userRes) => {
      logger.info(
        `Response received from media service: ${proxyRes.statusCode}`
      );

      return proxyResData;
    },
    parseReqBody: false,
  })
);


//setting up proxy for our search service
app.use(
  "/v1/search",
  validateToken,
  proxy(process.env.SEARCH_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;

      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData, userReq, userRes) => {
      logger.info(
        `Response received from Search service: ${proxyRes.statusCode}`
      );

      return proxyResData;
    },
  })
);


app.use(errorhandler);

app.listen(PORT, () => {
  logger.info(`API Gateway is running on port ${PORT}`);
  logger.info(
    `Identity service is running on port ${process.env.IDENTITY_SERVICE_URL}`
  );
  logger.info(
    `Post service is running on port ${process.env.POST_SERVICE_URL}`
  );
  logger.info(
    `Media service is running on port ${process.env.MEDIA_SERVICE_URL}`
  );
  logger.info(
    `Search service is running on port ${process.env.SEARCH_SERVICE_URL}`
  );
  logger.info(`Redis Url ${process.env.REDIS_URL}`);
});