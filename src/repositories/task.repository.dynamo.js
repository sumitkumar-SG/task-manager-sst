import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  DeleteCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import { Resource } from "sst";

import { encodeCursor, decodeCursor } from "../lib/cursor.js";

/**
 * DynamoDB-backed task repository (the deployed / Lambda path).
 *
 * Exposes the same interface as the in-memory repository:
 *   list({ limit, cursor }) -> { items, nextCursor }
 *   getById(id)             -> task | null
 *   create(task)            -> task
 *   update(task)            -> task        (full replace; existence pre-checked by service)
 *   remove(id)              -> task | null (deleted task, or null if it did not exist)
 *
 * The table name is resolved at runtime from the SST-linked resource, so this
 * module is only ever imported inside a Lambda (never in tests / local server).
 */
export function createDynamoTaskRepository() {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });

  // Resolved lazily: accessing Resource.* requires the SST link env vars to be
  // present, which is only guaranteed inside the deployed function.
  const tableName = () => Resource.Tasks.name;

  return {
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

    async listAll() {
      // Full scan, following pagination until the whole table is read. Used by
      // the service for status/search/stats/by-developer filtering. Fine at this
      // scale; a production app would use GSIs + Query instead of scanning.
      const items = [];
      let ExclusiveStartKey;
      do {
        const result = await doc.send(
          new ScanCommand({ TableName: tableName(), ExclusiveStartKey }),
        );
        items.push(...(result.Items ?? []));
        ExclusiveStartKey = result.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return items;
    },

    async getById(id) {
      const result = await doc.send(
        new GetCommand({ TableName: tableName(), Key: { id } }),
      );
      return result.Item ?? null;
    },

    async create(task) {
      await doc.send(new PutCommand({ TableName: tableName(), Item: task }));
      return task;
    },

    async update(task) {
      // Full replace. The service has already confirmed the record exists and
      // built the merged object (preserving id + createdAt).
      await doc.send(new PutCommand({ TableName: tableName(), Item: task }));
      return task;
    },

    async remove(id) {
      const result = await doc.send(
        new DeleteCommand({
          TableName: tableName(),
          Key: { id },
          ReturnValues: "ALL_OLD",
        }),
      );
      return result.Attributes ?? null;
    },
  };
}
