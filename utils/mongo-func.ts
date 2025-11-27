
import { ObjectId } from "mongodb";
import { db } from "../connectToMongo.js";
import { convertDatesInObject } from "./date-func.js";

export const checkLatestCreatedDateFromId = async ({
    dbName
}: { dbName: string }): Promise<Date | null> => {
    const collection = db.collection(dbName);

    if (!collection) {
        throw new Error(`Collection ${dbName} not found`);
    }

    // find the latest record by _id
    const latestDoc = await collection.find().sort({ _id: -1 }).limit(1).next();

    if (!latestDoc || !latestDoc._id) {
        return null;
    }

    // extract timestamp from ObjectId
    const objectId = latestDoc._id as ObjectId;
    return objectId.getTimestamp(); // Date object
};


export const checkLatestCreatedDate = async ({
    dbName
}: { dbName: string }): Promise<Date | null> => {
    const collection = db.collection(dbName);

    if (!collection) {
        throw new Error(`Collection ${dbName} not found`);
    }

    // find the latest record by _id
    const latestDoc = await collection.find().sort({ createdDate: -1 }).limit(1).next();

    if (!latestDoc || !latestDoc._id) {
        return null;
    }

    // extract timestamp from ObjectId
    const objectId = latestDoc._id as ObjectId;
    return objectId.getTimestamp(); // Date object
};


export const convertStringDateToDate = async ({ dbName }: { dbName: string }) => {
    const collection = db.collection(`${dbName}`);

    const allDocuments = await collection.find().limit(100).toArray();

    const processedData = allDocuments.map((doc) => {
        const { _id, id, ...rest } = convertDatesInObject(doc); // Exclude `_id` from the update
        return { _id, id, updateData: rest }; // Separate `_id` and the rest of the data
    });

    const batchSize = 1000;
    for (let i = 0; i < processedData.length; i += batchSize) {
        const batch = processedData.slice(i, i + batchSize);
        console.log(`Processing ${dbName} batch ${i / batchSize + 1}`);

        console.dir(batch, { depth: null });
        // await collection
        //     .bulkWrite(
        //         batch.map((operation) => ({
        //             updateOne: {
        //                 filter: { id: operation.id }, // Use `_id` to find the document
        //                 update: { $set: operation.updateData }, // Update only the other fields
        //             },
        //         }))
        //     )
        //     .catch((error) => {
        //         console.error(`Error processing ${dbName} batch ${i / batchSize + 1}:`, error);
        //     });
    }
};

export const getOrCreateCollection = async (dbName: string) => {
    const collections = await db.listCollections({name: dbName}).toArray();
    let collection;
    if (collections.length === 0) {
        await db.createCollection(dbName);
        await db.collection(dbName).createIndex({ id: 1 }, { unique: true });
        console.log(`Collection ${dbName} created.`);
    } else {
        console.log(`Collection ${dbName} already exists.`);
    }
    
    return collection = db.collection(dbName);
}