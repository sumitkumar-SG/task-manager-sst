import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import { Resource } from "sst";

import { encodeCursor, decodeCursor } from "../lib/cursor.js";

/**
 * DynamoDB-backed developer repository. Same interface as the in-memory one:
 *   create(dev)          -> dev
 *   getById(id)          -> dev | null
 *   findByEmail(email)   -> dev | null   (via the EmailIndex GSI)
 *   list({ limit, cursor }) -> { items, nextCursor }
 *
 * Stored items include `passwordHash`; the service strips it before responding.
 * Only imported inside a Lambda (needs the SST-linked resource name).
 */
export function createDynamoDeveloperRepository() {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const tableName = () => Resource.Developers.name;

  return {
    async create(developer) {
      await doc.send(new PutCommand({ TableName: tableName(), Item: developer }));
      return developer;
    },

    async getById(id) {
      const result = await doc.send(new GetCommand({ TableName: tableName(), Key: { id } }));
      return result.Item ?? null;
    },

    async findByEmail(email) {
      const result = await doc.send(
        new QueryCommand({
          TableName: tableName(),
          IndexName: "EmailIndex",
          KeyConditionExpression: "email = :email",
          ExpressionAttributeValues: { ":email": email },
          Limit: 1,
        }),
      );
      return result.Items?.[0] ?? null;
    },

    async list({ limit, cursor }) {
      const result = await doc.send(
        new ScanCommand({
          TableName: tableName(),
          Limit: limit,
          ExclusiveStartKey: decodeCursor(cursor) ?? undefined,
        }),
      );
      return {
        items: result.Items ?? [],
        nextCursor: result.LastEvaluatedKey ? encodeCursor(result.LastEvaluatedKey) : null,
      };
    },
  };
}
