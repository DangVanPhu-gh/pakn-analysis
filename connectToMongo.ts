// Import MongoClient
import dotenv from "dotenv";
import { MongoClient } from "mongodb";

// MongoDB URI (adjust this to your setup)
dotenv.config();
const uri = process.env.LOCAL_MONGO_CONNECTION; 

// Create a new client
export const db = (() => {
    const client = new MongoClient(uri!);
    return client.db("PAKN");
})();

export const dbBidding = (() => {
    const client = new MongoClient(uri!);
    return client.db("BID");
})();

export type DB_BIDDING_TYPE = typeof dbBidding;