"use client";

import { useState, useEffect, useCallback } from "react";
import type { ApplicationContext, PagesContext } from "@sitecore-marketplace-sdk/client";
import { useMarketplaceClient } from "@/src/utils/hooks/useMarketplaceClient";
import {
  getItemPublishingDetails,
  publishItem,
  getPublishingStatus,
  getSitecoreContextId,
  ItemPublishingDetails,
  PublishingStatusResult,
} from "@/src/utils/graphql/authoringApi";

// Styles for the context panel
const styles = {
  container: {
    padding: "1rem",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    fontSize: "0.875rem",
    backgroundColor: "#ffffff",
  },
  section: {
    marginBottom: "1rem",
    paddingBottom: "1rem",
    borderBottom: "1px solid #e9ecef",
  },
  sectionTitle: {
    fontSize: "0.75rem",
    fontWeight: 600,
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    color: "#6c757d",
    marginBottom: "0.75rem",
  },
  field: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "0.5rem",
    gap: "0.5rem",
  },
  fieldLabel: {
    color: "#495057",
    fontWeight: 500,
    flexShrink: 0,
  },
  fieldValue: {
    color: "#212529",
    textAlign: "right" as const,
    wordBreak: "break-word" as const,
    maxWidth: "60%",
  },
  badge: (color: string) => ({
    display: "inline-block",
    padding: "0.15rem 0.5rem",
    borderRadius: "12px",
    fontSize: "0.75rem",
    fontWeight: 500,
    backgroundColor: color,
    color: "#fff",
  }),
  button: (variant: "primary" | "secondary" | "success") => ({
    padding: "0.4rem 0.75rem",
    borderRadius: "4px",
    border: "none",
    cursor: "pointer",
    fontWeight: 500,
    fontSize: "0.8rem",
    marginRight: "0.5rem",
    marginBottom: "0.5rem",
    transition: "all 0.2s",
    ...(variant === "primary" && {
      backgroundColor: "#0066cc",
      color: "#fff",
    }),
    ...(variant === "secondary" && {
      backgroundColor: "#e9ecef",
      color: "#495057",
    }),
    ...(variant === "success" && {
      backgroundColor: "#28a745",
      color: "#fff",
    }),
  }),
  disabledButton: {
    opacity: 0.6,
    cursor: "not-allowed",
  },
  error: {
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
    padding: "0.5rem",
    borderRadius: "4px",
    fontSize: "0.8rem",
    marginBottom: "0.5rem",
  },
  loading: {
    color: "#6c757d",
    fontSize: "0.85rem",
    padding: "0.5rem 0",
  },
  statusMessage: (isDone: boolean, isFailed: boolean) => ({
    padding: "0.5rem",
    borderRadius: "4px",
    fontSize: "0.8rem",
    backgroundColor: isFailed ? "#fee2e2" : isDone ? "#d4edda" : "#fff3cd",
    color: isFailed ? "#b91c1c" : isDone ? "#155724" : "#856404",
    marginTop: "0.5rem",
  }),
  title: {
    fontSize: "1rem",
    fontWeight: 600,
    color: "#1a1a2e",
    marginBottom: "0.25rem",
  },
};

function formatDate(dateString: string): string {
  if (!dateString) return "N/A";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      // Try Sitecore format yyyyMMddTHHmmssZ
      const match = dateString.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/);
      if (match) {
        const [, year, month, day, hour, min, sec] = match;
        return new Date(`${year}-${month}-${day}T${hour}:${min}:${sec}Z`).toLocaleString();
      }
      return dateString;
    }
    return date.toLocaleString();
  } catch {
    return dateString;
  }
}

function PagesContextPanel() {
  const { client, error: clientError, isInitialized } = useMarketplaceClient();
  const [pagesContext, setPagesContext] = useState<PagesContext>();
  const [appContext, setAppContext] = useState<ApplicationContext>();
  
  const [publishingDetails, setPublishingDetails] = useState<ItemPublishingDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  
  const [publishingOperationId, setPublishingOperationId] = useState<string | null>(null);
  const [publishingStatus, setPublishingStatus] = useState<PublishingStatusResult | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Initialize and get contexts
  useEffect(() => {
    if (!clientError && isInitialized && client) {
      client.query("application.context")
        .then((res) => {
          console.log("Success retrieving application.context:", res.data);
          setAppContext(res.data);
        })
        .catch((error) => {
          console.error("Error retrieving application.context:", error);
        });
      
      client.query("pages.context", {
        subscribe: true,
        onSuccess: (res) => {
          console.log("Success retrieving pages.context:", res);
          setPagesContext(res);
        },
      }).catch((error) => {
        console.error("Error retrieving pages.context:", error);
      });
    } else if (clientError) {
      console.error("Error initializing Marketplace client:", clientError);
    }
  }, [client, clientError, isInitialized]);

  // Fetch publishing details when page context changes
  const fetchPublishingDetails = useCallback(async () => {
    if (!client || !appContext || !pagesContext?.pageInfo?.path) {
      return;
    }

    const sitecoreContextId = getSitecoreContextId(appContext);
    if (!sitecoreContextId) {
      setDetailsError("Could not retrieve Sitecore context ID");
      return;
    }

    setIsLoadingDetails(true);
    setDetailsError(null);

    try {
      const details = await getItemPublishingDetails(
        client,
        sitecoreContextId,
        pagesContext.pageInfo.path,
        pagesContext.pageInfo.language || "en"
      );
      setPublishingDetails(details);
    } catch (err) {
      console.error("Error fetching publishing details:", err);
      setDetailsError(err instanceof Error ? err.message : "Failed to fetch details");
    } finally {
      setIsLoadingDetails(false);
    }
  }, [client, appContext, pagesContext]);

  useEffect(() => {
    if (pagesContext?.pageInfo?.path && client && appContext) {
      fetchPublishingDetails();
    }
  }, [pagesContext?.pageInfo?.path, pagesContext?.pageInfo?.language, fetchPublishingDetails]);

  // Handle publish action
  const handlePublish = async () => {
    if (!client || !appContext || !publishingDetails) {
      return;
    }

    const sitecoreContextId = getSitecoreContextId(appContext);
    if (!sitecoreContextId) {
      setDetailsError("Could not retrieve Sitecore context ID");
      return;
    }

    setIsPublishing(true);
    setDetailsError(null);
    setPublishingStatus(null);

    try {
      const result = await publishItem(client, sitecoreContextId, {
        itemId: publishingDetails.itemId,
        publishSubItems: false,
        languages: [publishingDetails.language],
        displayName: `Publish ${publishingDetails.name}`,
      });

      setPublishingOperationId(result.operationId);
      pollPublishingStatus(result.operationId);
    } catch (err) {
      console.error("Error publishing item:", err);
      setDetailsError(err instanceof Error ? err.message : "Failed to publish");
      setIsPublishing(false);
    }
  };

  // Poll for publishing status
  const pollPublishingStatus = async (operationId: string) => {
    if (!client || !appContext) return;

    const sitecoreContextId = getSitecoreContextId(appContext);
    if (!sitecoreContextId) return;

    try {
      const status = await getPublishingStatus(client, sitecoreContextId, operationId);
      setPublishingStatus(status);

      if (!status.isDone && !status.isFailed) {
        setTimeout(() => pollPublishingStatus(operationId), 2000);
      } else {
        setIsPublishing(false);
        if (status.isDone && !status.isFailed) {
          fetchPublishingDetails();
        }
      }
    } catch (err) {
      console.error("Error polling publishing status:", err);
      setIsPublishing(false);
    }
  };

  if (clientError) {
    return (
      <div style={styles.container}>
        <div style={styles.error}>
          Error: {String(clientError)}
        </div>
      </div>
    );
  }

  if (!isInitialized) {
    return (
      <div style={styles.container}>
        <div style={styles.loading}>Initializing...</div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {pagesContext?.pageInfo ? (
        <>
          {/* Page Info Section */}
          <div style={styles.section}>
            <h2 style={styles.title}>{pagesContext.pageInfo.name}</h2>
            <div style={styles.sectionTitle}>Page Context</div>
            <div style={styles.field}>
              <span style={styles.fieldLabel}>Path</span>
              <span style={styles.fieldValue}>{pagesContext.pageInfo.path}</span>
            </div>
            <div style={styles.field}>
              <span style={styles.fieldLabel}>Language</span>
              <span style={styles.fieldValue}>{pagesContext.pageInfo.language}</span>
            </div>
            <div style={styles.field}>
              <span style={styles.fieldLabel}>ID</span>
              <span style={styles.fieldValue}>{pagesContext.pageInfo.id}</span>
            </div>
          </div>

          {/* Publishing Details Section */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>Publishing Details</div>
            
            {isLoadingDetails && (
              <div style={styles.loading}>Loading publishing details...</div>
            )}
            
            {detailsError && (
              <div style={styles.error}>{detailsError}</div>
            )}
            
            {publishingDetails && !isLoadingDetails && (
              <>
                <div style={styles.field}>
                  <span style={styles.fieldLabel}>Version</span>
                  <span style={styles.fieldValue}>{publishingDetails.version}</span>
                </div>
                <div style={styles.field}>
                  <span style={styles.fieldLabel}>Can Publish</span>
                  <span style={styles.badge(publishingDetails.canPublish ? "#28a745" : "#dc3545")}>
                    {publishingDetails.canPublish ? "Yes" : "No"}
                  </span>
                </div>
                <div style={styles.field}>
                  <span style={styles.fieldLabel}>Last Updated</span>
                  <span style={styles.fieldValue}>{formatDate(publishingDetails.updated)}</span>
                </div>
                <div style={styles.field}>
                  <span style={styles.fieldLabel}>Updated By</span>
                  <span style={styles.fieldValue}>{publishingDetails.updatedBy || "N/A"}</span>
                </div>
                <div style={styles.field}>
                  <span style={styles.fieldLabel}>Created</span>
                  <span style={styles.fieldValue}>{formatDate(publishingDetails.created)}</span>
                </div>
                {publishingDetails.lock?.isLocked && (
                  <div style={styles.field}>
                    <span style={styles.fieldLabel}>Lock Status</span>
                    <span style={styles.badge("#ffc107")}>
                      Locked by {publishingDetails.lock.lockedBy}
                    </span>
                  </div>
                )}
                {publishingDetails.publishingRestrictions?.validFrom && (
                  <div style={styles.field}>
                    <span style={styles.fieldLabel}>Valid From</span>
                    <span style={styles.fieldValue}>
                      {formatDate(publishingDetails.publishingRestrictions.validFrom)}
                    </span>
                  </div>
                )}
                {publishingDetails.publishingRestrictions?.validTo && (
                  <div style={styles.field}>
                    <span style={styles.fieldLabel}>Valid To</span>
                    <span style={styles.fieldValue}>
                      {formatDate(publishingDetails.publishingRestrictions.validTo)}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Actions Section */}
          {publishingDetails && (
            <div>
              <div style={styles.sectionTitle}>Actions</div>
              <button
                style={{
                  ...styles.button("success"),
                  ...(isPublishing || !publishingDetails.canPublish ? styles.disabledButton : {}),
                }}
                onClick={handlePublish}
                disabled={isPublishing || !publishingDetails.canPublish}
              >
                {isPublishing ? "Publishing..." : "Publish"}
              </button>
              <button
                style={styles.button("secondary")}
                onClick={fetchPublishingDetails}
                disabled={isLoadingDetails}
              >
                Refresh
              </button>

              {publishingStatus && (
                <div style={styles.statusMessage(publishingStatus.isDone, publishingStatus.isFailed)}>
                  {publishingStatus.isFailed
                    ? "Publishing failed"
                    : publishingStatus.isDone
                    ? "Published successfully!"
                    : `Publishing... (${publishingStatus.processed} items)`}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div style={styles.loading}>
          No page context available. Navigate to a page in Pages to see details.
        </div>
      )}
    </div>
  );
}

export default PagesContextPanel;
