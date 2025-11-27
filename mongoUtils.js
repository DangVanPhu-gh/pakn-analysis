import { client } from "./connectToMongo.js";


export const dropAllDocuments = async (input) => {
  const { dbName, collectionName } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for dropAllDocuments. Please provide dbName and collectionName."
    );
    return;
  }

  await createDBAndCollectionIfNotExists({ dbName, collectionName });

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const result = await collection.deleteMany({});
    console.log(
      `Deleted ${result.deletedCount} documents from ${collectionName} in ${dbName} database.`
    );
  } catch (error) {
    console.error("Error dropping documents:", error);
  }
};

export const addManyDocuments = async (input) => {
  const { dbName, collectionName, documents } = input;

  if (!dbName || !collectionName || !documents || documents.length === 0) {
    console.error(
      "Invalid input for addManyDocuments. Please provide dbName, collectionName, and documents."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const result = await collection.insertMany(documents, { ordered: false });

    console.log(
      `Inserted ${result.insertedCount} documents into ${collectionName} in ${dbName} database.`
    );
  } catch (error) {
    logErrorDetails("inserting documents", error);
  }
};

export const filterDocuments = async (input) => {
  const { dbName, collectionName, filter, limit } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for filterDocuments. Please provide dbName, collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const documents = await collection
      .find(filter, { projection: { _id: 0, id: 1 } })
      .limit(limit)
      .toArray();

    return documents;
  } catch (error) {
    console.error("Error filtering documents:", error);
  }
};

export const upsertDocument = async (input) => {
  const { dbName, collectionName, filter, newDoc } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for upsertDocument. Please provide dbName, collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    console.log({ dbName, collectionName, filter, newDoc });
    await collection.replaceOne(filter, newDoc, { upsert: true });

    console.log(
      `Upserted document in ${collectionName} in ${dbName} database.`
    );
  } catch (error) {
    console.error("Error upserting document:", error);
  }
};

export const upsertMultupleDocuments = async (input) => {
  const { dbName, collectionName, uniqueField, newDocs } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for upsertDocument. Please provide dbName, collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const bulkOps = newDocs.map(doc => ({
      updateOne: {
        filter: { [uniqueField]: doc[uniqueField] },
        update: { $set: doc },
        upsert: true
      }
    }));

    await collection.bulkWrite(bulkOps, { ordered: false, forceServerObjectId: false });

    console.log(
      `Upserted document in ${collectionName} in ${dbName} database.`
    );

  } catch (error) {
    console.error("Error upserting document:", error);
  }
}

export const updateOneDocument = async (input) => {
  const { dbName, collectionName, filter, update, needLog } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for updateOneDocument. Please provide dbName, collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    await collection.updateOne(filter, { $set: update });

    if (needLog) {
      console.log(
        `Updated one document in ${collectionName} in ${dbName} database.`
      );
    }

  } catch (error) {
    console.error("Error updating document:", error);
  }
};

export const stashedAllSynchedDocuments = async (input) => {
  const { dbName, collectionName } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for stashedAllSynchedDocuments. Please provide dbName and collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const result = await collection.updateMany(
      { synched: true },
      { $set: { synched: false } }
    );

    console.log(
      `Stashed ${result.modifiedCount} documents in ${collectionName} in ${dbName} database.`
    );
  } catch (error) {
    console.error("Error stashing documents:", error);
  }
};

export const getTotalDocuments = async (input) => {
  const { dbName, collectionName, filter } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for getTotalDocuments. Please provide dbName and collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const count = await collection.countDocuments(filter || {});
    console.log(`Total documents in ${collectionName}: ${count}`);
    return count;
  } catch (error) {
    console.error("Error getting total documents:", error);
  }
};

export const createDBAndCollectionIfNotExists = async (input) => {
  const { dbName, collectionName } = input;

  if (!dbName || !collectionName) {
    console.error(
      "Invalid input for createDBAndCollectionIfNotExists. Please provide dbName and collectionName."
    );
    return;
  }

  try {
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    // Check if the collection exists
    const collections = await db.listCollections({ name: collectionName }).toArray();
    if (collections.length === 0) {
      await collection.createIndex({ id: 1 }, { unique: true });
      console.log(`Collection ${collectionName} created in ${dbName} database.`);
    } else {
      console.log(`Collection ${collectionName} already exists in ${dbName} database.`);
    }
  } catch (error) {
    console.error("Error creating database and collection:", error);
  }
}

const logErrorDetails = (operation, error, result = {}) => {
  console.error(`Error during ${operation}:`);
  console.error(`Message: ${error.message}`);
  if (error.code) console.error(`Error Code: ${error.code}`);
  if (result.insertedCount !== undefined)
    console.error(`Inserted Count: ${result.insertedCount}`);
  if (result.matchedCount !== undefined)
    console.error(`Matched Count: ${result.matchedCount}`);
  if (result.deletedCount !== undefined)
    console.error(`Deleted Count: ${result.deletedCount}`);
  if (result.upsertedCount !== undefined)
    console.error(`Upserted Count: ${result.upsertedCount}`);
};