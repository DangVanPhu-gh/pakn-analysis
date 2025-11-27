const isValidDate = (dateString: string): boolean => {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$|^\d{2}\/\d{2}\/\d{4}$/;
    const dateRegex2 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+\d{4}$/;
    if (!dateRegex.test(dateString) && !dateRegex2.test(dateString)) {
        return false;
    }

    const date = new Date(dateString);
    return !isNaN(date.getTime());
};

function isISODateString(value) {
    // Checks for ISO 8601 format (e.g., 2025-09-16T17:00:00.000Z)
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value);
}

export const convertDatesInObject = (obj: any): any => {
    if (Array.isArray(obj)) {
        // If the value is an array, map through its elements
        return obj.map((item) => convertDatesInObject(item));
    } else if (typeof obj === 'object' && obj !== null) {
        // If the value is an object, recursively process its keys
        const result: Record<string, any> = {};
        Object.keys(obj).forEach((key) => {
            const value = obj[key];
            if (typeof value === 'string' && isValidDate(value)) {
                result[key] = new Date(value); // Convert to Date object
            } else {
                result[key] = convertDatesInObject(value); // Recursively process
            }
        });
        return result;
    } else {
        // If it's neither an array nor an object, return the value as is
        return obj;
    }
};

export const parseDateWithMidnight = (dateString: string): Date | string => {
    // Parse the date string in the format "DD/MM/YYYY"
    const [day, month, year] = dateString.split('/').map((part) => parseInt(part, 10));

    // Validate the parsed values
    if (!day || !month || !year) {
        return ""; // Return null if the input is invalid
    }

    // Create a new Date object and set the time to 00:00:00
    const date = new Date(year, month - 1, day); // Month is 0-based in JavaScript
    date.setHours(0, 0, 0, 0);

    return date;
};

export const convertRelativeTimeToDate = (relativeTime: string): string | Date => {
    const match = relativeTime.match(/(\d+)\s+ngày\s+trước/); // Match "X ngày trước"
    if (match) {
        const currentDate = new Date();
        currentDate.setHours(0, 0, 0, 0);
        const daysAgo = parseInt(match[1], 10); // Extract the number of days
        currentDate.setDate(currentDate.getDate() - daysAgo); // Subtract the days
        return currentDate // Return the date in ISO format
    }

    return parseDateWithMidnight(relativeTime); // Return an empty string if the format doesn't match
};


export function formatDateToYYYYMMDD(timestamp: Date): string {
    const date = new Date(timestamp.getTime());

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-based
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}