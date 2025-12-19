// Lambda function: Beacon Handler
// Handles POST /beacon requests and stores QoE events in DynamoDB

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.TABLE_NAME || 'qoe-beacons';

exports.handler = async (event) => {
  console.log('Received beacon:', event.body);
  
  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
    // Parse beacon
    const beacon = JSON.parse(event.body);
    
    // Validate required fields
    if (!beacon.event || !beacon.timestamp || !beacon.sessionId) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing required fields: event, timestamp, sessionId' })
      };
    }
    
    // Add TTL (expire after 7 days)
    const ttl = Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60);
    
    // Store in DynamoDB
    const item = {
      id: `${beacon.sessionId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: beacon.timestamp,
      sessionId: beacon.sessionId,
      event: beacon.event,
      data: beacon,
      ttl
    };
    
    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: item
    }));
    
    console.log('Stored beacon:', item.id);
    
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, id: item.id })
    };
    
  } catch (error) {
    console.error('Error storing beacon:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message })
    };
  }
};
