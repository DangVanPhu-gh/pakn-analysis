import dotenv from "dotenv";
import OpenAI from "openai";
import { db } from "../../connectToMongo";
import { SIMPLE_SYSTEM_PROMPT, SYSTEM_PROMPT } from "./prompts";
import { dirname } from 'path';
import { fileURLToPath } from "url";
import { writeObjectsToExcel } from "./utils";
import z from "zod";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dbName = "HoChiMinh"

const apiKeys = Object.entries(process.env)
    .filter(([k]) => k.startsWith("GEMINI_API_KEY"))
    .map(([_, v]) => v)
    .filter(v => typeof v === 'string');

if (apiKeys.length === 0) {
    throw new Error("No GEMINI_API_KEYs found in .env");
}

let currentKeyIndex = 0;

const createClient = (key: string) =>
    new OpenAI({
        apiKey: key,
        baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    });

let openai = createClient(apiKeys[currentKeyIndex]);

const rotateApiKey = () => {
    currentKeyIndex = (currentKeyIndex + 1) % apiKeys.length;
    openai = createClient(apiKeys[currentKeyIndex]);
    console.log(`🔁 Switched to API key #${currentKeyIndex + 1}`);
};

const scoreTransform = z.union([z.string(), z.number()])
    .transform((val) => {
        if (typeof val === "string") {
            const parsed = parseInt(val, 10);
            if (isNaN(parsed)) throw new Error("Invalid number string");
            return parsed;
        }
        return val;
    })
    .pipe(z.number().int().min(1).max(10));

const evaluationSchema = z.object({
    id: z.string(),
    with_criteria: z.boolean(),

    q_polarity: scoreTransform,
    q_urgency: scoreTransform,
    q_seriousness: scoreTransform,
    q_meticulousness: scoreTransform,
    q_clarity: scoreTransform,
    q_respectfulness: scoreTransform,

    a_resolution_level: scoreTransform,
    a_effort_level: scoreTransform,
    a_respectfulness: scoreTransform,
    a_friendliness: scoreTransform,
});

const sleep = async (delay: number) =>
    new Promise((resolve) => setTimeout(resolve, delay * 1000));

const retryRequest = async <T>(
    requestFunc: () => Promise<T>,
    retries = 3,
    delay = 1
): Promise<T> => {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            return await requestFunc();
        } catch (error: any) {
            if (error.status === 429) {
                console.log(
                    `Rate limit (429) on key #${currentKeyIndex + 1}. Rotating key...`
                );
                rotateApiKey();
                await sleep(delay);
            } else if (attempt < retries) {
                console.log(`Error: ${error.message}. Retrying (${attempt}/${retries})...`);
                await sleep(delay);
            } else {
                throw error;
            }
        }
    }
    throw new Error("Max retries reached");
};

async function processInBatches() {
    const batchSize = 25;
    const totalLimit = 50;
    const MODEL = "gemini-2.5-flash";

    const pakn = await db.collection(dbName).aggregate([
        {
            $match: {
                "result.content": { $exists: true },
                description: { $exists: true, $not: /bus|buyt/i },
                createdDate: { $exists: true },
                status: 3,
                ai_response: { $exists: false },
            },
        },
        {
            $project: {
                question: "$description",
                answer: "$result.content",
                id: "$id",
                _id: 0,
            },
        },
        { $sort: { createdDate: -1 } },
        { $limit: totalLimit },
    ]).toArray();

    const cleanedPAKN = pakn.map((doc) => ({
        id: doc.id,
        question: doc.question,
        answer: doc.answer,
    }));

    const batches: typeof cleanedPAKN[] = [];
    for (let i = 0; i < cleanedPAKN.length; i += batchSize) {
        batches.push(cleanedPAKN.slice(i, i + batchSize));
    }

    console.log(`Total ${batches.length} batches created.`);

    await Promise.all(
        batches.map(async (batch, index) => {
            const contents = batch.map((doc) => ({
                id: doc.id,
                question: doc.question,
                answer: doc.answer,
            }));

            try {
                const [withCriteria, noCriteria] = await Promise.all([
                    retryRequest(() =>
                        openai.chat.completions
                            .create({
                                model: MODEL,
                                messages: [
                                    { role: "system", content: SYSTEM_PROMPT },
                                    { role: "user", content: JSON.stringify(contents) },
                                ],
                                response_format: { type: "json_object" },
                            })
                            .then((res) =>
                                evaluationSchema
                                    .array()
                                    .parse(JSON.parse(res.choices[0].message!.content!))
                            )
                    ),
                    retryRequest(() =>
                        openai.chat.completions
                            .create({
                                model: MODEL,
                                messages: [
                                    { role: "system", content: SIMPLE_SYSTEM_PROMPT },
                                    { role: "user", content: JSON.stringify(contents) },
                                ],
                                response_format: { type: "json_object" },
                            })
                            .then((res) =>
                                evaluationSchema
                                    .array()
                                    .parse(JSON.parse(res.choices[0].message!.content!))
                            )
                    ),
                ]);

                const mapNoCriteria = new Map(noCriteria.map((obj) => [obj.id, obj]));

                const merged = withCriteria.map((a) => ({
                    id: a.id,
                    ai_response: [[a, mapNoCriteria.get(a.id)]],
                }));

                console.log(`Batch ${index + 1} merged results`, merged.length);

                const bulkOps = merged.map((item) => ({
                    updateOne: {
                        filter: { id: item.id },
                        update: { $set: { ai_response: item.ai_response } },
                        upsert: false,
                    },
                }));

                await db.collection(dbName).bulkWrite(bulkOps);
                console.log(`Batch ${index + 1} updated successfully`);
            } catch (error) {
                console.error(`Error processing batch ${index + 1}:`, error);
            }
        })
    );
}

const main = async () => {
    const delay = 0.5;
    for (let i = 0; i < 10000; i++) {
        console.log(`\n\n--- Iteration ${i + 1} ---`);
        console.log(
            `Using key #${currentKeyIndex + 1}...`
        );
        await processInBatches();
        await sleep(delay);
        console.log(`--End sleeping ${delay} seconds--`);
        
    }
};

await main().catch(console.error);
process.exit(0);
