import { createDocsController } from "../controllers/docs.controller.js";
import { toLambdaResponse } from "../lib/lambda.js";

/**
 * Lambda entrypoints for the documentation routes. Thin adapters, same pattern
 * as the task handlers, but no body/params to parse.
 */
const controller = createDocsController();

export const ui = async () => toLambdaResponse(await controller.ui());
export const spec = async () => toLambdaResponse(await controller.spec());
