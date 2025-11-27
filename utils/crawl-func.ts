import { de } from "zod/v4/locales";
import { convertDatesInObject } from "./date-func";
import { headerMap } from "./header-map";
import { getOrCreateCollection } from "./mongo-func";
import { IDocument } from "./type";
import { urlsMap } from "./url-map";

export const crawlerGeneral = async (input: { dbName: string, startDate: Date, endDate: Date }) => {
    console.log(`Crawling general for ${input.dbName} from ${input.startDate.toISOString()} to ${input.endDate.toISOString()}`);
    const limit = 2000; // Adjust the limit as needed
    const dbCollection = await getOrCreateCollection(input.dbName);
    let currentStartDate = new Date(input.startDate); // Create a copy to avoid modifying the original

    while (currentStartDate <= input.endDate) {
        let currentEndDate = new Date(currentStartDate);
        currentEndDate.setMonth(currentEndDate.getMonth() + 1);
        currentEndDate.setDate(0); // Last day of current month


        if (currentEndDate > input.endDate) {
            currentEndDate = new Date(input.endDate);
        }

        const totalPage = await fetchTotalPage({ dbName: input.dbName, startDate: currentStartDate, endDate: currentEndDate, limit: limit });

        for (let i = 0; i < totalPage; i += 1) {
            const fetchedData = await fetchGeneralPetitions({
                dbName: input.dbName,
                page: i,
                limit: limit,
                startDate: currentStartDate,
                endDate: currentEndDate,
            });

            if (fetchedData.content && fetchedData.content.length > 0) {
                const documents = fetchedData.content.map(item => ({ id: item.id }));

                const startTime = new Date().getTime();

                try {
                    await dbCollection.insertMany(documents, { ordered: false });
                    console.log(`Inserted ${fetchedData.content.length} documents for page ${i + 1} of ${totalPage} in ${new Date().getTime() - startTime} ms`);
                } catch (error: any) {
                    if (error.code === 11000) {
                        // Duplicate key error
                        console.warn(`Duplicate key error on page ${i + 1}, skipping duplicates.`);
                    } else {
                        // Other errors
                        console.error(`Error inserting documents on page ${i + 1}:`, error);
                    }
                }
            }
        }

        console.log(`Inserted documents from ${currentStartDate.getDate()}/${currentStartDate.getMonth() + 1}/${currentStartDate.getFullYear()} to ${currentEndDate.getDate()}/${currentEndDate.getMonth() + 1}/${currentEndDate.getFullYear()}`)

        // Move to the next month
        currentStartDate.setMonth(currentStartDate.getMonth() + 1);
        currentStartDate.setDate(1); // First day of next month
    }
}

export const crawlDetail = async (input: { dbName: string }) => {
    const headers = headerMap[input.dbName];

    const dbCollection = await getOrCreateCollection(input.dbName);

    while (true) {
        // Get 100 documents where synced: false or synced does not exist
        const docs = await dbCollection.find({
            $and: [
                { $or: [{ synced: false }, { synced: { $exists: false } }] },
                { $or: [{ notFound: { $exists: false } }, { notFound: { $ne: true } }] }
            ]
        }).limit(20).toArray();

        if (docs.length === 0) {
            console.log("No more documents to sync.");
            break;
        }

        // Fetch all details in parallel
        const detailResults = await Promise.allSettled(
            docs.map(doc => fetchDetail({ url: urlsMap[input.dbName].detail.url({ id: doc.id }), headers: headers, id: doc.id }))
        );

        const successfulDetails = detailResults
            .filter(result => result.status === 'fulfilled')
            .map(result => (result as PromiseFulfilledResult<IDocument>).value)

        // Prepare bulk operations
        const bulkOps = successfulDetails.map((doc, idx) => {
            const result = successfulDetails[idx];
            return {
                updateOne: {
                    filter: { id: doc.id },
                    update: {
                        $set: {
                            ...result, synced: true
                        }
                    }
                }
            };
        }).filter(Boolean);

        if (bulkOps.length > 0) {
            try {
                await dbCollection.bulkWrite(bulkOps);
                console.log(`Bulk updated ${bulkOps.length} documents as synched in collection ${input.dbName}.`);
            } catch (error) {
                console.error(`Error during bulk write operation for collection ${input.dbName}:`, error);
                // Optionally, log more details about the failed operations
                console.error(`Failed operations:`, JSON.stringify(bulkOps, null, 2));
            }
        }
    }
};

async function fetchGeneralPetitions(input: { dbName: string, page: number; limit: number, startDate: Date, endDate: Date, }) {
    try {

        const url = urlsMap[input.dbName].general.url({
            startDate: input.startDate,
            endDate: input.endDate,
            page: input.page,
            limit: input.limit,
        })

        console.log(url)

        const headers = headerMap[input.dbName];

        const response = await fetch(url, {
            method: "GET",
            headers: headers,
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("Error:", error);
        throw error;
    }
}

async function fetchDetail({ url, headers, id }: { url: string, headers: Record<string, string>, id: string }) {
    try {
        const response = await fetch(url, {
            method: "GET",
            headers: headers,
        });

        let data = {}
        if (!response.ok) {
            if (response.status === 404) {
                console.error("Not Found:", url);
                data = { id, notFound: true }
            }
        } else {
            data = await response.json()
            data = convertDatesInObject(data)
        }

        data["id"] = id;

        return data as unknown as IDocument;
    } catch (error) {
        console.error("Error at url:", url, error.message);
        throw error;
    }
}

async function fetchTotalPage({ dbName, startDate, endDate, limit }: { dbName: string, startDate: Date, endDate: Date, limit?: number }) {
    try {
        const url = urlsMap[dbName].general.url({
            startDate: startDate,
            endDate: endDate,
            page: 0,
            limit: limit || 2000,
        });

        const headers = headerMap[dbName];

        const response = await fetch(url, {
            method: "GET",
            headers: headers,
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return data.totalPages;
    } catch (error) {
        console.error("Error:", error);
        throw error;
    }

}