import {Redis} from "ioredis";
import { env } from "./env.js";


function redisConnection () {
  return new Redis(env.AIVEN_REDIS_URL);
}


export const redis = redisConnection();

export const publisher = redisConnection();

export const subscriber = redisConnection();



redis.on("connect", () => {
  console.log("Redis is Connected");
})

redis.on("close", () => {
  console.log("Redis is Disconnected");
})
