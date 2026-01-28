"use client";

import React, { useState, useEffect, useCallback } from "react";
import type { ApplicationContext, PagesContext } from "@sitecore-marketplace-sdk/client";
import { useMarketplaceClient } from "../../utils/hooks/useMarketplaceClient";
import {
  getItemPublishingDetails,
  publishItem,
  getPublishingStatus,
  getItemVersions,
  getSitecoreContextId,
  ItemPublishingDetails,
  PublishingStatusResult,
} from "../../utils/graphql/authoringApi";

// Styles
const styles = {
  container: {
    padding: "1.5rem",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    maxWidth: "900px",
    margin: "0 auto",
    backgroundColor: "#f8f9fa",
    minHeight: "100vh",
  },
  header: {
    marginBottom: "1.5rem",
  },
  title: {
    fontSize: "1.75rem",
    fontWeight: 600,
    color: "#1a1a2e",
    marginBottom: "0.5rem",
  },
  subtitle: {
    fontSize: "0.9rem",
    color: "#6c757d",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: "8px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
    padding: "1.25rem",
    marginBottom: "1rem",
  },
  cardTitle: {
    fontSize: "1.1rem",
    fontWeight: 600,
    color: "#333",
    marginBottom: "1rem",
    paddingBottom: "0.5rem",
    borderBottom: "1px solid #e9ecef",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "1rem",
  },
  field: {
    marginBottom: "0.75rem",
  },
  fieldLabel: {
    fontSize: "0.75rem",
    fontWeight: 600,
    color: "#6c757d",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    marginBottom: "0.25rem",
  },
  fieldValue: {
    fontSize: "0.95rem",
    color: "#212529",
    wordBreak: "break-word" as const,
  },
  badge: (color: string) => ({
    display: "inline-block",
    padding: "0.25rem 0.75rem",
    borderRadius: "20px",
    fontSize: "0.8rem",
    fontWeight: 500,
    backgroundColor: color,
    color: "#fff",
  }),
  button: (variant: "primary" | "secondary" | "success") => ({
    padding: "0.5rem 1rem",
    borderRadius: "6px",
    border: "none",
    cursor: "pointer",
    fontWeight: 500,
    fontSize: "0.9rem",
    marginRight: "0.5rem",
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
    padding: "1rem",
    borderRadius: "8px",
    marginBottom: "1rem",
  },
  loading: {
    textAlign: "center" as const,
    padding: "2rem",
    color: "#6c757d",
  },
  statusIndicator: (isDone: boolean, isFailed: boolean) => ({
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.75rem",
    borderRadius: "6px",
    backgroundColor: isFailed ? "#fee2e2" : isDone ? "#d4edda" : "#fff3cd",
    color: isFailed ? "#b91c1c" : isDone ? "#155724" : "#856404",
    marginTop: "1rem",
  }),
  versionTable: {
    width: "100%",
    borderCollapse: "collapse" as const,
    fontSize: "0.9rem",
  },
  tableHeader: {
    backgroundColor: "#f8f9fa",
    textAlign: "left" as const,
    padding: "0.75rem",
    borderBottom: "2px solid #dee2e6",
    fontWeight: 600,
    color: "#495057",
  },
  tableCell: {
    padding: "0.75rem",
    borderBottom: "1px solid #e9ecef",
    color: "#212529",
  },
  inputGroup: {
    marginBottom: "1rem",
  },
  input: {
    width: "100%",
    padding: "0.5rem 0.75rem",
    border: "1px solid #ced4da",
    borderRadius: "6px",
    fontSize: "0.9rem",
    boxSizing: "border-box" as const,
  },
  label: {
    display: "block",
    marginBottom: "0.25rem",
    fontWeight: 500,
    color: "#495057",
    fontSize: "0.9rem",
  },
};

function formatDate(dateString: string): string {
  if (!dateString) return "N/A";
  try {
    // Handle Sitecore date format (yyyyMMddTHHmmssZ or ISO)
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      // Try Sitecore format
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

function ItemPublishingExtension() {
  const { client, error: clientError, isInitialized } = useMarketplaceClient();
  const [appContext, setAppContext] = useState<ApplicationContext>();
  const [pagesContext, setPagesContext] = useState<PagesContext>();
  const [itemPath, setItemPath] = useState<string>("");
  const [manualPath, setManualPath] = useState<string>("");
  const [language, setLanguage] = useState<string>("en");
  
  const [publishingDetails, setPublishingDetails] = useState<ItemPublishingDetails | null>(null);
  const [versions, setVersions] = useState<Array<{
    version: number;
    updated: string;
    updatedBy: string;
    validFrom: string;
    validTo: string;
  }>>([]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [publishingOperationId, setPublishingOperationId] = useState<string | null>(null);
  const [publishingStatus, setPublishingStatus] = useState<PublishingStatusResult | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Initialize and get contexts
  useEffect(() => {
    if (!clientError && isInitialized && client) {
      // Get application context
      client.query("application.context")
        .then((res) => {
          console.log("Application context:", res.data);
          setAppContext(res.data);
        })
        .catch((err) => {
          console.error("Error retrieving application.context:", err);
        });

      // Subscribe to pages context for current page info
      client.query("pages.context", {
        subscribe: true,
        onSuccess: (res) => {
          console.log("Pages context:", res);
          setPagesContext(res);
          // Auto-set the path from current page
          if (res?.pageInfo?.path) {
            setItemPath(res.pageInfo.path);
            setLanguage(res.pageInfo.language || "en");
          }
        },
      }).catch((err) => {
        console.error("Error retrieving pages.context:", err);
      });
    }
  }, [client, clientError, isInitialized]);

  // Fetch item publishing details
  const fetchPublishingDetails = useCallback(async () => {
    if (!client || !appContext || !itemPath) {
      return;
    }

    const sitecoreContextId = getSitecoreContextId(appContext);
    if (!sitecoreContextId) {
      setError("Could not retrieve Sitecore context ID");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [details, itemVersions] = await Promise.all([
        getItemPublishingDetails(client, sitecoreContextId, itemPath, language),
        getItemVersions(client, sitecoreContextId, itemPath, language),
      ]);

      setPublishingDetails(details);
      setVersions(itemVersions);
    } catch (err) {
      console.error("Error fetching publishing details:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch publishing details");
    } finally {
      setIsLoading(false);
    }
  }, [client, appContext, itemPath, language]);

  // Fetch when path changes
  useEffect(() => {
    if (itemPath && client && appContext) {
      fetchPublishingDetails();
    }
  }, [itemPath, fetchPublishingDetails]);

  // Handle publish action
  const handlePublish = async (includeSubItems: boolean = false) => {
    if (!client || !appContext || !publishingDetails) {
      return;
    }

    const sitecoreContextId = getSitecoreContextId(appContext);
    if (!sitecoreContextId) {
      setError("Could not retrieve Sitecore context ID");
      return;
    }

    setIsPublishing(true);
    setError(null);
    setPublishingStatus(null);

    try {
      const result = await publishItem(client, sitecoreContextId, {
        itemId: publishingDetails.itemId,
        publishSubItems: includeSubItems,
        languages: [language],
        displayName: `Publish ${publishingDetails.name}`,
      });

      setPublishingOperationId(result.operationId);
      
      // Start polling for status
      pollPublishingStatus(result.operationId);
    } catch (err) {
      console.error("Error publishing item:", err);
      setError(err instanceof Error ? err.message : "Failed to publish item");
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
        // Continue polling
        setTimeout(() => pollPublishingStatus(operationId), 2000);
      } else {
        setIsPublishing(false);
        // Refresh details after publish completes
        if (status.isDone && !status.isFailed) {
          fetchPublishingDetails();
        }
      }
    } catch (err) {
      console.error("Error polling publishing status:", err);
      setIsPublishing(false);
    }
  };

  // Handle manual path input
  const handleManualPathSubmit = () => {
    if (manualPath.trim()) {
      setItemPath(manualPath.trim());
    }
  };

  if (clientError) {
    return (
      <div style={styles.container}>
        <div style={styles.error}>
          Error initializing Marketplace client: {String(clientError)}
        </div>
      </div>
    );
  }

  if (!isInitialized) {
    return (
      <div style={styles.container}>
        <div style={styles.loading}>Initializing extension...</div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.title}>Item Publishing Details</h1>
        <p style={styles.subtitle}>
          View and manage publishing information for Sitecore items
        </p>
      </header>

      {/* Path Input */}
      <div style={styles.card}>
        <h2 style={styles.cardTitle}>Item Selection</h2>
        <div style={styles.grid}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Item Path</label>
            <input
              type="text"
              style={styles.input}
              value={manualPath || itemPath}
              onChange={(e) => setManualPath(e.target.value)}
              placeholder="/sitecore/content/..."
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Language</label>
            <input
              type="text"
              style={styles.input}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="en"
            />
          </div>
        </div>
        <button
          style={styles.button("primary")}
          onClick={handleManualPathSubmit}
          disabled={isLoading}
        >
          Load Item Details
        </button>
        {pagesContext?.pageInfo?.path && (
          <button
            style={styles.button("secondary")}
            onClick={() => {
              setManualPath("");
              setItemPath(pagesContext.pageInfo?.path || "");
              setLanguage(pagesContext.pageInfo?.language || "en");
            }}
          >
            Use Current Page
          </button>
        )}
      </div>

      {error && (
        <div style={styles.error}>
          {error}
        </div>
      )}

      {isLoading && (
        <div style={styles.loading}>Loading publishing details...</div>
      )}

      {publishingDetails && !isLoading && (
        <>
          {/* Item Overview */}
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>Item Overview</h2>
            <div style={styles.grid}>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Name</div>
                <div style={styles.fieldValue}>{publishingDetails.name}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Item ID</div>
                <div style={styles.fieldValue}>{publishingDetails.itemId}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Path</div>
                <div style={styles.fieldValue}>{publishingDetails.path}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Version</div>
                <div style={styles.fieldValue}>{publishingDetails.version}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Language</div>
                <div style={styles.fieldValue}>{publishingDetails.language}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Can Publish</div>
                <span style={styles.badge(publishingDetails.canPublish ? "#28a745" : "#dc3545")}>
                  {publishingDetails.canPublish ? "Yes" : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* Timestamps */}
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>Timestamps</h2>
            <div style={styles.grid}>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Created</div>
                <div style={styles.fieldValue}>{formatDate(publishingDetails.created)}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Created By</div>
                <div style={styles.fieldValue}>{publishingDetails.createdBy || "N/A"}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Last Updated</div>
                <div style={styles.fieldValue}>{formatDate(publishingDetails.updated)}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Updated By</div>
                <div style={styles.fieldValue}>{publishingDetails.updatedBy || "N/A"}</div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Last Published</div>
                <div style={styles.fieldValue}>
                  {publishingDetails.published 
                    ? formatDate(publishingDetails.published) 
                    : "Never published"}
                </div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Published By</div>
                <div style={styles.fieldValue}>{publishingDetails.publishedBy || "N/A"}</div>
              </div>
            </div>
          </div>

          {/* Publishing Restrictions */}
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>Publishing Restrictions</h2>
            <div style={styles.grid}>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Valid From</div>
                <div style={styles.fieldValue}>
                  {publishingDetails.publishingRestrictions?.validFrom 
                    ? formatDate(publishingDetails.publishingRestrictions.validFrom) 
                    : "No restriction"}
                </div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Valid To</div>
                <div style={styles.fieldValue}>
                  {publishingDetails.publishingRestrictions?.validTo 
                    ? formatDate(publishingDetails.publishingRestrictions.validTo) 
                    : "No restriction"}
                </div>
              </div>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Hidden Version</div>
                <span style={styles.badge(publishingDetails.publishingRestrictions?.hideVersion ? "#dc3545" : "#6c757d")}>
                  {publishingDetails.publishingRestrictions?.hideVersion ? "Yes" : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* Lock Status */}
          {publishingDetails.lock && (
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>Lock Status</h2>
              <div style={styles.grid}>
                <div style={styles.field}>
                  <div style={styles.fieldLabel}>Is Locked</div>
                  <span style={styles.badge(publishingDetails.lock.isLocked ? "#ffc107" : "#28a745")}>
                    {publishingDetails.lock.isLocked ? "Locked" : "Unlocked"}
                  </span>
                </div>
                {publishingDetails.lock.isLocked && (
                  <div style={styles.field}>
                    <div style={styles.fieldLabel}>Locked By</div>
                    <div style={styles.fieldValue}>{publishingDetails.lock.lockedBy}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Workflow */}
          {publishingDetails.workflow && (
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>Workflow</h2>
              <div style={styles.field}>
                <div style={styles.fieldLabel}>Current State</div>
                <div style={styles.fieldValue}>{publishingDetails.workflow.state}</div>
              </div>
            </div>
          )}

          {/* Version History */}
          {versions.length > 0 && (
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>Version History</h2>
              <table style={styles.versionTable}>
                <thead>
                  <tr>
                    <th style={styles.tableHeader}>Version</th>
                    <th style={styles.tableHeader}>Last Updated</th>
                    <th style={styles.tableHeader}>Updated By</th>
                    <th style={styles.tableHeader}>Valid From</th>
                    <th style={styles.tableHeader}>Valid To</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v) => (
                    <tr key={v.version}>
                      <td style={styles.tableCell}>{v.version}</td>
                      <td style={styles.tableCell}>{formatDate(v.updated)}</td>
                      <td style={styles.tableCell}>{v.updatedBy || "N/A"}</td>
                      <td style={styles.tableCell}>{v.validFrom ? formatDate(v.validFrom) : "-"}</td>
                      <td style={styles.tableCell}>{v.validTo ? formatDate(v.validTo) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Publish Actions */}
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>Publish Actions</h2>
            <button
              style={{
                ...styles.button("success"),
                ...(isPublishing || !publishingDetails.canPublish ? styles.disabledButton : {}),
              }}
              onClick={() => handlePublish(false)}
              disabled={isPublishing || !publishingDetails.canPublish}
            >
              {isPublishing ? "Publishing..." : "Publish Item"}
            </button>
            <button
              style={{
                ...styles.button("primary"),
                ...(isPublishing || !publishingDetails.canPublish ? styles.disabledButton : {}),
              }}
              onClick={() => handlePublish(true)}
              disabled={isPublishing || !publishingDetails.canPublish}
            >
              {isPublishing ? "Publishing..." : "Publish with Subitems"}
            </button>
            <button
              style={styles.button("secondary")}
              onClick={fetchPublishingDetails}
              disabled={isLoading}
            >
              Refresh
            </button>

            {/* Publishing Status */}
            {publishingStatus && (
              <div style={styles.statusIndicator(publishingStatus.isDone, publishingStatus.isFailed)}>
                <span>
                  {publishingStatus.isFailed
                    ? "Publishing failed"
                    : publishingStatus.isDone
                    ? "Publishing completed successfully"
                    : `Publishing in progress... (${publishingStatus.processed} items processed)`}
                </span>
              </div>
            )}
          </div>
        </>
      )}

      {!publishingDetails && !isLoading && itemPath && (
        <div style={styles.card}>
          <p style={{ color: "#6c757d", textAlign: "center" }}>
            No item found at the specified path.
          </p>
        </div>
      )}

      {!itemPath && !isLoading && (
        <div style={styles.card}>
          <p style={{ color: "#6c757d", textAlign: "center" }}>
            Enter an item path or navigate to a page in Pages to view publishing details.
          </p>
        </div>
      )}
    </div>
  );
}

export default ItemPublishingExtension;
