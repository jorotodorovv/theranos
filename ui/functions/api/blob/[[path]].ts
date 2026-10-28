/**
 * Cloudflare Pages Function: /api/blob/*
 *
 * Encapsulates and acts as a secure reverse proxy/wrapper around trial exhibit blob storage
 * (Cloudflare R2), hiding the real storage origin URL from clients.
 */
import { handleBlobRequest, type BlobFunctionContext } from "../../../src/server/blob";

export const onRequestGet = (ctx: BlobFunctionContext): Promise<Response> => handleBlobRequest(ctx);
export const onRequestHead = (ctx: BlobFunctionContext): Promise<Response> => handleBlobRequest(ctx);
export const onRequestOptions = (ctx: BlobFunctionContext): Promise<Response> => handleBlobRequest(ctx);
export const onRequest = (ctx: BlobFunctionContext): Promise<Response> => handleBlobRequest(ctx);
