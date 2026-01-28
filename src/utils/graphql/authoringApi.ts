// utils/graphql/authoringApi.ts

import { ClientSDK, ApplicationContext } from "@sitecore-marketplace-sdk/client";

export interface ItemPublishingDetails {
  itemId: string;
  name: string;
  path: string;
  version: number;
  language: string;
  created: string;
  createdBy: string;
  updated: string;
  updatedBy: string;
  published?: string;
  publishedBy?: string;
  workflow?: {
    state: string;
    stateId: string;
  };
  publishingRestrictions?: {
    validFrom: string;
    validTo: string;
    hideVersion: boolean;
  };
  canPublish: boolean;
  lock?: {
    isLocked: boolean;
    lockedBy: string;
  };
}

export interface PublishingStatusResult {
  state: string;
  isDone: boolean;
  isFailed: boolean;
  processed: number;
  languages: { name: string }[];
  targetDatabase: { name: string };
}

export interface PublishItemResult {
  operationId: string;
}

/**
 * Get the Sitecore Context ID from the application context
 */
export function getSitecoreContextId(appContext: ApplicationContext): string | undefined {
  return (appContext as any).resourceAccess?.[0]?.context?.preview;
}

/**
 * Execute a GraphQL query/mutation against the Sitecore Authoring API
 */
export async function executeAuthoringGraphQL<T>(
  client: ClientSDK,
  sitecoreContextId: string,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const graphqlQuery = {
    query,
    variables,
  };

  const response = await (client as any).mutate("xmc.authoring.graphql", {
    params: {
      query: {
        sitecoreContextId,
      },
      body: graphqlQuery,
    },
  });

  if (response?.data?.errors) {
    throw new Error(response.data.errors[0]?.message || "GraphQL error");
  }

  return response?.data?.data as T;
}

/**
 * Get detailed publishing information for a Sitecore item
 */
export async function getItemPublishingDetails(
  client: ClientSDK,
  sitecoreContextId: string,
  itemPath: string,
  language: string = "en"
): Promise<ItemPublishingDetails | null> {
  const query = `
    query GetItemPublishingDetails($path: String!, $language: String!) {
      item(
        where: {
          database: "master",
          path: $path,
          language: $language
        }
      ) {
        itemId
        name
        path
        version
        language {
          name
        }
        created: field(name: "__created") {
          value
        }
        createdBy: field(name: "__created by") {
          value
        }
        updated: field(name: "__updated") {
          value
        }
        updatedBy: field(name: "__updated by") {
          value
        }
        published: field(name: "__published") {
          value
        }
        publishedBy: field(name: "__published by") {
          value
        }
        validFrom: field(name: "__valid from") {
          value
        }
        validTo: field(name: "__valid to") {
          value
        }
        hideVersion: field(name: "__hide version") {
          value
        }
        workflow: field(name: "__workflow state") {
          value
        }
        lock {
          isLocked
          lockedBy
        }
      }
    }
  `;

  try {
    const result = await executeAuthoringGraphQL<{ item: any }>(
      client,
      sitecoreContextId,
      query,
      { path: itemPath, language }
    );

    if (!result?.item) {
      return null;
    }

    const item = result.item;
    return {
      itemId: item.itemId,
      name: item.name,
      path: item.path,
      version: item.version,
      language: item.language?.name || language,
      created: item.created?.value || "",
      createdBy: item.createdBy?.value || "",
      updated: item.updated?.value || "",
      updatedBy: item.updatedBy?.value || "",
      published: item.published?.value || "",
      publishedBy: item.publishedBy?.value || "",
      workflow: item.workflow?.value ? {
        state: item.workflow.value,
        stateId: item.workflow.value,
      } : undefined,
      publishingRestrictions: {
        validFrom: item.validFrom?.value || "",
        validTo: item.validTo?.value || "",
        hideVersion: item.hideVersion?.value === "1",
      },
      canPublish: true, // Default to true since we can't reliably query this field
      lock: item.lock ? {
        isLocked: item.lock.isLocked,
        lockedBy: item.lock.lockedBy || "",
      } : undefined,
    };
  } catch (error) {
    console.error("Error fetching item publishing details:", error);
    throw error;
  }
}

/**
 * Publish an item to Experience Edge
 */
export async function publishItem(
  client: ClientSDK,
  sitecoreContextId: string,
  options: {
    itemId?: string;
    itemPath?: string;
    publishSubItems?: boolean;
    publishRelatedItems?: boolean;
    publishMode?: "FULL" | "SMART";
    languages?: string[];
    displayName?: string;
  }
): Promise<PublishItemResult> {
  const {
    itemId,
    itemPath,
    publishSubItems = false,
    publishRelatedItems = false,
    publishMode = "SMART",
    languages = ["en"],
    displayName = "Publish from Marketplace Extension",
  } = options;

  const mutation = `
    mutation PublishItem($input: PublishItemInput!) {
      publishItem(input: $input) {
        operationId
      }
    }
  `;

  const input: Record<string, unknown> = {
    sourceDatabase: "master",
    targetDatabases: ["experienceedge"],
    publishSubItems,
    publishRelatedItems,
    publishItemMode: publishMode,
    languages,
    displayName,
  };

  if (itemId) {
    input.rootItemIds = [itemId];
  } else if (itemPath) {
    input.rootItemPaths = [itemPath];
  }

  const result = await executeAuthoringGraphQL<{ publishItem: PublishItemResult }>(
    client,
    sitecoreContextId,
    mutation,
    { input }
  );

  return result.publishItem;
}

/**
 * Check the status of a publishing operation
 */
export async function getPublishingStatus(
  client: ClientSDK,
  sitecoreContextId: string,
  operationId: string
): Promise<PublishingStatusResult> {
  const query = `
    query GetPublishingStatus($operationId: String!) {
      publishingStatus(publishingOperationId: $operationId) {
        state
        isDone
        isFailed
        processed
        languages {
          name
        }
        targetDatabase {
          name
        }
      }
    }
  `;

  const result = await executeAuthoringGraphQL<{ publishingStatus: PublishingStatusResult }>(
    client,
    sitecoreContextId,
    query,
    { operationId }
  );

  return result.publishingStatus;
}

/**
 * Get item versions with their publishing details
 */
export async function getItemVersions(
  client: ClientSDK,
  sitecoreContextId: string,
  itemPath: string,
  language: string = "en"
): Promise<Array<{
  version: number;
  updated: string;
  updatedBy: string;
  validFrom: string;
  validTo: string;
}>> {
  const query = `
    query GetItemVersions($path: String!, $language: String!) {
      item(
        where: {
          database: "master",
          path: $path,
          language: $language
        }
      ) {
        versions {
          path
          version
          updated: field(name: "__updated") {
            value
          }
          updatedBy: field(name: "__updated by") {
            value
          }
          validFrom: field(name: "__valid from") {
            value
          }
          validTo: field(name: "__valid to") {
            value
          }
        }
      }
    }
  `;

  try {
    const result = await executeAuthoringGraphQL<{ item: { versions: any[] } }>(
      client,
      sitecoreContextId,
      query,
      { path: itemPath, language }
    );

    if (!result?.item?.versions) {
      return [];
    }

    return result.item.versions.map((v: any) => ({
      version: v.version,
      updated: v.updated?.value || "",
      updatedBy: v.updatedBy?.value || "",
      validFrom: v.validFrom?.value || "",
      validTo: v.validTo?.value || "",
    }));
  } catch (error) {
    console.error("Error fetching item versions:", error);
    throw error;
  }
}

/**
 * Check if the current user can publish a specific item
 * Note: This requires proper access control setup in Sitecore
 */
export async function checkCanPublish(
  client: ClientSDK,
  sitecoreContextId: string,
  itemPath: string
): Promise<boolean> {
  const query = `
    query CheckCanPublish($path: String!) {
      item(where: { path: $path }) {
        access {
          canPublish
        }
      }
    }
  `;

  try {
    const result = await executeAuthoringGraphQL<{ item: { access: { canPublish: boolean } } }>(
      client,
      sitecoreContextId,
      query,
      { path: itemPath }
    );

    return result?.item?.access?.canPublish ?? true;
  } catch (error) {
    // If the query fails, default to allowing publish attempts
    // The actual publish operation will fail if permissions are insufficient
    console.warn("Could not check publish permissions, defaulting to true:", error);
    return true;
  }
}
