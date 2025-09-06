
require('dotenv').config();
const mongoose = require('mongoose')
const express = require('express');
const logger = require('./utils/logger');
const helmet = require('helmet');
const cors = require('cors');
const Redis = require('ioredis');
const errorhandler = require('./middleware/errorhandler');
const postRoutes = require('./routes/post-routes');
const { connectToRabbitMQ } = require("./utils/rabbitmq");



const app = express();
const PORT = process.env.PORT || 3002;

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

///implement ip based rate limiting for sensitive endpoints

//routes
app.use('/api/post',(req,res,next)=>{
    req.redisClient = redisClient
    next();
},postRoutes
)

app.use(errorhandler);

async function startServer() {
  try {
    await connectToRabbitMQ();
    app.listen(PORT, () => {
      logger.info(`Post service running on port ${PORT}`);
    });
  } catch (error) {
    logger.error("Failed to connect to server", error);
    process.exit(1);
  }
}

startServer();

//unhandled promise rejection:

process.on('unhandledRejection',(reason,promise)=>{
    logger.error("unhandled rejection at ",promise," reason = ",reason)
})