import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { apiConfig } from "@/config/api";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import {
  normalizeAboutPage,
  normalizeArticle,
  normalizeArticleList,
  normalizeBlogConfig,
  normalizeContactPage,
  normalizeContactResult,
  normalizeLegalDocument,
} from "@/features/editorial/adapter";
import {
  EditorialApiError,
  type BlogQuery,
  type ContactResult,
  type ContactSubmission,
  type EditorialApi,
  type LegalKind,
} from "@/types/editorial";

const notConnected = () =>
  Promise.reject(
    new EditorialApiError(
      "unavailable",
      "این بخش هنوز به سرویس روانچک متصل نشده است و محتوای آن پس از اتصال نمایش داده می‌شود.",
    ),
  );
// Production fails closed until the owner wires Django. Preview fixtures are never imported here.
export const unconnectedEditorialApi: EditorialApi = {
  getAboutPage: notConnected,
  getContactPage: notConnected,
  submitContact: notConnected,
  getBlog: notConnected,
  listArticles: notConnected,
  getArticle: notConnected,
  getLegalDocument: notConnected,
};
const editorialRequest = async (path: string, init?: RequestInit): Promise<unknown> => {
  try {
    return await djangoRequest(path, init);
  } catch (error) {
    if (error instanceof DjangoHttpError && error.status === 404)
      throw new EditorialApiError("notFound", "این صفحه منتشر نشده یا در دسترس نیست.");
    if (error instanceof DjangoHttpError && error.status === 503)
      throw new EditorialApiError("unavailable", "این بخش موقتاً در دسترس نیست.");
    if (error instanceof TypeError)
      throw new EditorialApiError("network", "ارتباط با سرویس برقرار نشد.");
    throw new EditorialApiError("server", "دریافت اطلاعات ممکن نشد.");
  }
};
export const djangoEditorialApi: EditorialApi = {
  getAboutPage: () => editorialRequest("/api/v1/public/about/"),
  getContactPage: () => editorialRequest("/api/v1/public/contact/"),
  submitContact: (request) => editorialRequest("/api/v1/public/contact/submit/", { method: "POST", body: JSON.stringify(request) }),
  getBlog: () => editorialRequest("/api/v1/public/blog/"),
  listArticles: (query) => {
    const params = new URLSearchParams({ page: String(query.page) });
    if (query.search) params.set("search", query.search);
    if (query.category) params.set("category", query.category);
    if (query.featured) params.set("featured", "true");
    return editorialRequest(`/api/v1/public/articles/?${params.toString()}`);
  },
  getArticle: (slug) => editorialRequest(`/api/v1/public/articles/${encodeURIComponent(slug)}/`),
  getLegalDocument: (kind) => editorialRequest(`/api/v1/public/legal/${kind}/`),
};
export async function editorialApi(preview = apiConfig.useMocks): Promise<EditorialApi> {
  if (!import.meta.env.DEV || !preview) return djangoEditorialApi;
  const { previewEditorialApi } = await import("@/mocks/editorial");
  return previewEditorialApi;
}

/** A response that cannot be read is an error state, never a reason to show other content. */
async function read<T>(load: Promise<unknown>, normalize: (raw: unknown) => T): Promise<T> {
  const raw = await load;
  try {
    return normalize(raw);
  } catch {
    throw new EditorialApiError("server", "اطلاعات دریافتی قابل نمایش نیست.");
  }
}
const base = { retry: false, staleTime: 300_000 } as const;
export function createEditorialQueries(api: () => Promise<EditorialApi>) {
  const root = ["editorial"] as const;
  return {
    root,
    about: () =>
      queryOptions({
        ...base,
        queryKey: [...root, "about"],
        queryFn: async () => read((await api()).getAboutPage(), normalizeAboutPage),
      }),
    contact: () =>
      queryOptions({
        ...base,
        queryKey: [...root, "contact"],
        queryFn: async () => read((await api()).getContactPage(), normalizeContactPage),
      }),
    blog: () =>
      queryOptions({
        ...base,
        queryKey: [...root, "blog"],
        queryFn: async () => read((await api()).getBlog(), normalizeBlogConfig),
      }),
    articles: (query: BlogQuery) =>
      queryOptions({
        ...base,
        queryKey: [...root, "articles", query],
        queryFn: async () => read((await api()).listArticles(query), normalizeArticleList),
        placeholderData: keepPreviousData,
      }),
    article: (slug: string) =>
      queryOptions({
        ...base,
        queryKey: [...root, "article", slug],
        queryFn: async () => read((await api()).getArticle(slug), normalizeArticle),
      }),
    legal: (kind: LegalKind) =>
      queryOptions({
        ...base,
        queryKey: [...root, "legal", kind],
        queryFn: async () => read((await api()).getLegalDocument(kind), normalizeLegalDocument),
      }),
  };
}
export const editorialQueries = createEditorialQueries(() => editorialApi());

/** Contact submission: Django validates, stores and notifies; this only reports its answer. */
export async function submitContact(
  request: ContactSubmission,
  api: () => Promise<EditorialApi> = () => editorialApi(),
): Promise<ContactResult> {
  return read((await api()).submitContact(request), normalizeContactResult);
}
