import { notFound } from "@tanstack/react-router";
import { EditorialApiError } from "@/types/editorial";

/** Preserve Django's published-content 404 as a real TanStack router not-found result. */
export async function requirePublished<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof EditorialApiError && error.kind === "notFound") throw notFound();
    throw error;
  }
}
