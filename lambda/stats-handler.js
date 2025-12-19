// Lambda function: Stats Handler
// Handles GET /stats requests and returns aggregated QoE metrics

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.TABLE_NAME || 'qoe-beacons';

exports.handler = async (event) => {
    console.log('Stats request received');

    // CORS headers
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Content-Type': 'application/json'
    };

    // Handle OPTIONS preflight
    if (event.requestContext.http.method === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: ''
        };
    }

    try {
        // Get events from last 5 minutes
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

        // Scan table (for production, use GSI with timestamp for better performance)
        const result = await docClient.send(new ScanCommand({
            TableName: TABLE_NAME,
            FilterExpression: '#ts > :fiveMinutesAgo',
            ExpressionAttributeNames: {
                '#ts': 'timestamp'
            },
            ExpressionAttributeValues: {
                ':fiveMinutesAgo': fiveMinutesAgo
            }
        }));

        const items = result.Items || [];
        console.log(`Found ${items.length} events in last 5 minutes`);

        // Aggregate metrics
        const stats = {
            totalEvents: items.length,
            avgTTFF: 0,
            rebufferCount: 0,
            errorCount: 0,
            renditionDistribution: {}
        };

        let ttffSum = 0;
        let ttffCount = 0;

        items.forEach(item => {
            const eventType = item.event;
            const data = item.data || {};

            // TTFF
            if (eventType === 'first_frame' && data.ttffMs) {
                ttffSum += data.ttffMs;
                ttffCount++;
            }

            // Rebuffers
            if (eventType === 'rebuffer') {
                stats.rebufferCount++;
            }

            // Errors
            if (eventType === 'fatal_error') {
                stats.errorCount++;
            }

            // Rendition changes
            if (eventType === 'rendition_change' && data.to !== undefined) {
                const level = data.to.toString();
                stats.renditionDistribution[level] = (stats.renditionDistribution[level] || 0) + 1;
            }
        });

        // Calculate average TTFF
        if (ttffCount > 0) {
            stats.avgTTFF = Math.round(ttffSum / ttffCount);
        }

        console.log('Aggregated stats:', stats);

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify(stats)
        };

    } catch (error) {
        console.error('Error fetching stats:', error);

        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: error.message })
        };
    }
};
